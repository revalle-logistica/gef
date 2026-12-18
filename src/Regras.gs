/**
 * Regras legais da escala 5x2.
 * Este arquivo roda no servidor (Apps Script) E no navegador: as funções abaixo
 * são enviadas para a tela via regrasFonte(), então a validação é a mesma nos dois lados.
 * Mantenha as funções "puras" (sem SpreadsheetApp, sem DOM).
 *
 * Base legal considerada:
 *  - EC 141/2026: 5 dias de trabalho e 2 folgas por semana; 42h semanais a partir de 15/12/2026
 *    (as 2h acima de 8h/dia distribuídas na semana) e 40h semanais / 8h diárias após a transição.
 *  - CLT art. 66: 11h entre duas jornadas.
 *  - CLT art. 67 + Súmula 110 TST: descanso semanal de 24h somado às 11h (35h seguidas).
 *  - CLT art. 71: intervalo de 1h (até 2h) acima de 6h; 15 min entre 4h e 6h.
 *  - CLT art. 73: trabalho entre 22h e 5h é noturno (hora reduzida e adicional — tratado pelo DP).
 *  - NR-17, Anexo II (Portaria MTE 2.141/2026): teleatendimento com até 7h12 por dia e 36h por semana, com acordo/convenção coletiva.
 */
var DIAS_SEMANA = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
var DIAS_CURTO = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

function hmParaMin(s) {
  var m = String(s == null ? '' : s).trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  var h = +m[1], mi = +m[2];
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}

function minParaHm(n) {
  if (n == null || isNaN(n)) return '–';
  n = Math.round(n);
  var neg = n < 0;
  n = Math.abs(n);
  var r = Math.floor(n / 60) + 'h' + (n % 60 ? String(n % 60).padStart(2, '0') : '');
  return (neg ? '-' : '') + r;
}

/** d = {tipo:'T'|'F', ent:'07:00', sai:'16:24', int:60} */
function calcDia(d) {
  if (!d || d.tipo !== 'T') return null;
  var e = hmParaMin(d.ent), s = hmParaMin(d.sai);
  if (e == null || s == null || e === s) return null;
  var bruto = s > e ? s - e : s + 1440 - e;
  var it = Math.max(0, parseInt(d.int, 10) || 0);
  return { inicio: e, bruto: bruto, intervalo: it, liquido: bruto - it };
}

/** Horas de um parâmetro em minutos: aceita "10:24", "10h24" ou "10" / "10,4". */
function minutosCfg(v) {
  var s = String(v == null ? '' : v).trim().toLowerCase(), m = s.match(/^(\d{1,2})\s*[:h]\s*(\d{1,2})?$/);
  if (m) return +m[1] * 60 + (+m[2] || 0);
  var n = parseFloat(s.replace(',', '.'));
  return isNaN(n) ? 0 : Math.round(n * 60);
}
/** Motorista ou ajudante de entrega (setor Entrega): podem ter jornada diária maior (parâmetro DIARIO_MAX_ENTREGA). */
function ehEntregaCampo(c) { return !!c && areaSetor(c.setor) === 'ent' && papelEntrega(c.funcao) !== 'adm'; }

/** Data em que a escala 5x2 começa na Revalle: a interna (antecipada) ou, se não houver, a oficial. */
function inicioEscala(cfg) { return String((cfg && (cfg.DATA_INICIO_INTERNO || cfg.DATA_INICIO_5X2)) || ''); }

function parametrosRegra(cfg, vigencia, entrega) {
  var final = !!(vigencia && cfg.DATA_40H && String(vigencia) >= String(cfg.DATA_40H));
  var normal = minutosCfg(final ? cfg.DIARIO_MAX_FINAL : cfg.DIARIO_MAX_TRANSICAO), ent = minutosCfg(cfg.DIARIO_MAX_ENTREGA);
  return {
    semanal: (final ? +cfg.LIMITE_SEMANAL_FINAL : +cfg.LIMITE_SEMANAL_TRANSICAO) * 60,
    diario: entrega && ent > normal ? ent : normal,
    entrega: !!(entrega && ent > normal),
    fase: final ? 'fase de 40h' : 'transição de 42h'
  };
}

/** Último dia do mês seguinte a hoje (YYYY-MM-DD): até onde a escala aberta precisa respeitar o início das férias. */
function limiteFerias(hoje) {
  var d = hoje ? String(hoje).slice(0, 10) : new Date().toISOString().slice(0, 10), p = d.split('-');
  var u = new Date(Date.UTC(+p[0], +p[1] + 1, 0));
  return u.toISOString().slice(0, 10);
}

/**
 * CLT art. 134, §3º: as férias não podem começar no dia de folga (DSR) nem nos 2 dias antes dele.
 * Para a escala: no período que contém o início das férias, os dias da semana do início e dos 2 dias seguintes
 * não podem ser folga. ferias = [{inicio, fim}]. limite (opcional): num período sem data final, só entram as férias que começam até essa data. Retorna [{inicio, dias:[índices 0=segunda..6=domingo]}].
 */
function bloqueiosFerias(esc, ferias, limite) {
  var out = [];
  if (!esc || !esc.vigencia || !ferias || !ferias.length) return out;
  var L = ferias.filter(function (f) { return f && f.inicio; });
  L.forEach(function (f) {
    var ini = String(f.inicio);
    if (ini < String(esc.vigencia) || (esc.ate && ini > String(esc.ate))) return;
    if (limite && !esc.ate && ini > String(limite)) return; // período sem fim: só cobra as férias até o fim do mês seguinte (a escala que está sendo fechada)
    var antes = isoMaisDias(ini, -1);
    if (L.some(function (g) { return g !== f && String(g.inicio) <= antes && String(g.fim || g.inicio) >= antes; })) return; // continuação de outro período
    var dias = [];
    for (var k = 0; k < 3; k++) dias.push(diaSemanaIso(isoMaisDias(ini, k)));
    out.push({ inicio: ini, dias: dias });
  });
  return out;
}

/**
 * esc = {vigencia:'2026-12-15', dias:[7 x {tipo, ent, sai, int}]}  (índice 0 = segunda, 6 = domingo)
 * ctx = {tele:boolean, cfg:{...}}
 * Retorna {status:'OK'|'ALERTA'|'ERRO', total, limite, trabalho, folgas, msgs:[{nivel,texto}]}
 */
function validarEscala(esc, ctx) {
  var cfg = ctx.cfg || {}, tele = !!ctx.tele, msgs = [];
  var add = function (n, t) { msgs.push({ nivel: n, texto: t }); };
  var artDia_ = function (i) { return (i >= 5 ? 'no ' : 'na ') + DIAS_SEMANA[i].toLowerCase(); };
  esc = esc || {};
  var dias = esc.dias || [];
  var P = parametrosRegra(cfg, esc.vigencia, ctx.entrega);
  var trab = 0, folgas = 0, total = 0, blocos = [], noturno = false;

  if (!esc.vigencia) add('erro', 'Informe a data de início da escala (vigência).');
  else if (inicioEscala(cfg) && String(esc.vigencia) < inicioEscala(cfg))
    add('alerta', 'A vigência começa antes de ' + inicioEscala(cfg).split('-').reverse().join('/') + ', data em que a escala 5x2 começa na Revalle.');
  if (dias.length !== 7) add('erro', 'A escala precisa ter os 7 dias da semana.');

  for (var i = 0; i < 7; i++) {
    var d = dias[i] || { tipo: 'F' }, nome = DIAS_SEMANA[i];
    if (d.tipo !== 'T') { folgas++; continue; }
    trab++;
    var c = calcDia(d);
    if (!c) { add('erro', nome + ': informe entrada e saída válidas (hh:mm).'); continue; }
    if (c.liquido <= 0) { add('erro', nome + ': o intervalo é maior que a jornada.'); continue; }
    total += c.liquido;
    blocos.push({ dia: i, ini: i * 1440 + c.inicio, fim: i * 1440 + c.inicio + c.bruto });
    var intMin = Math.max(0, parseInt(cfg.INTERVALO_MINIMO, 10) || 60);
    if (c.liquido > 360 && c.intervalo < intMin)
      add('erro', nome + ': jornada acima de 6h exige intervalo de no mínimo ' + (intMin >= 60 ? minParaHm(intMin).replace(/^0?(\d+):00$/, '$1h') : intMin + ' min') + (intMin < 60 ? ' (acordo coletivo, CLT art. 611-A, III).' : ' (CLT, art. 71).'));
    else if (c.liquido > 240 && c.liquido <= 360 && c.intervalo < 15)
      add('erro', nome + ': jornada entre 4h e 6h exige intervalo de 15 min (CLT, art. 71, §1º).');
    if (c.intervalo > 120) add('alerta', nome + ': intervalo acima de 2h só vale com acordo ou convenção coletiva.');
    var it = c.intervalo, iniInt = hmParaMin(d.intIni) == null ? null : (hmParaMin(d.intIni) - c.inicio + 1440) % 1440;
    if (iniInt != null && it && (iniInt < 1 || iniInt + it >= c.bruto)) add('erro', nome + ': o intervalo das ' + d.intIni + ' está fora do horário de trabalho.');
    if (tele) {
      var pz = Math.max(1, parseInt(cfg.TELE_PAUSA_MIN, 10) || 10), np = Math.max(0, parseInt(cfg.TELE_PAUSAS, 10) || 2);
      var ps = [d.p1, d.p2].filter(function (x) { return hmParaMin(x) != null; });
      if (ps.length < np) add('alerta', nome + ': informe o horário das ' + np + ' pausas de ' + pz + ' min do teleatendimento (contam na jornada, NR-17, Anexo II).');
      ps.forEach(function (x, k) {
        var o = (hmParaMin(x) - c.inicio + 1440) % 1440;
        if (o < 1 || o + pz > c.bruto) add('erro', nome + ': a pausa das ' + x + ' está fora do horário de trabalho.');
        else if (iniInt != null && it && o < iniInt + it && o + pz > iniInt) add('erro', nome + ': a pausa das ' + x + ' cai dentro do intervalo.');
        else if (k && ps[0] && Math.abs(o - ((hmParaMin(ps[0]) - c.inicio + 1440) % 1440)) < pz) add('erro', nome + ': as duas pausas estão no mesmo horário.');
      });
      var teleDia = horasCfgMin(cfg.TELE_DIARIO, 432);
      if (c.liquido > teleDia)
        add('erro', nome + ': teleatendimento tem limite de ' + minParaHm(teleDia) + ' por dia (NR-17, Anexo II).');
    } else if (c.liquido > P.diario) {
      add('erro', nome + ': ' + minParaHm(c.liquido) + ' passa do máximo diário de ' + minParaHm(P.diario) + (P.entrega ? ' (motorista/ajudante de entrega).' : ' (' + P.fase + ').'));
    }
    if (c.inicio < 300 || c.inicio + c.bruto > 1320) noturno = true;
  }

  if (dias.length === 7 && (trab !== 5 || folgas !== 2))
    add('erro', 'A escala 5x2 precisa de 5 dias de trabalho e 2 folgas. Hoje: ' + trab + ' de trabalho e ' + folgas + ' de folga.');
  if (dias[6] && dias[6].tipo === 'T')
    add('info', 'Trabalha no domingo: precisa de revezamento, com folga num domingo pelo menos 1 vez a cada 3 semanas (mulher: a cada 2 semanas). O GEF confere as datas.');

  var limite = tele ? Math.min(P.semanal, horasCfgMin(cfg.TELE_SEMANAL, 2160)) : P.semanal;
  if (total > limite) add('erro', 'Total semanal de ' + minParaHm(total) + ' passa do limite de ' + minParaHm(limite) + (tele ? ' (teleatendimento).' : ' (' + P.fase + ').'));

  if (blocos.length >= 2) {
    blocos.sort(function (a, b) { return a.ini - b.ini; });
    var maior = 0;
    for (var k = 0; k < blocos.length; k++) {
      var a = blocos[k], prox = blocos[(k + 1) % blocos.length];
      var iniProx = prox.ini + (k + 1 === blocos.length ? 7 * 1440 : 0);
      var gap = iniProx - a.fim;
      if (gap < 0) add('erro', DIAS_SEMANA[a.dia] + ' e ' + DIAS_SEMANA[prox.dia] + ': as jornadas se sobrepõem.');
      else if (gap < 660) add('erro', 'Entre ' + DIAS_SEMANA[a.dia] + ' e ' + DIAS_SEMANA[prox.dia] + ' há só ' + minParaHm(gap) + ' de descanso. O mínimo é 11h (CLT, art. 66).');
      if (gap > maior) maior = gap;
    }
    // Cada folga precisa de 35h seguidas de descanso (24h do dia + 11h entre jornadas): vale para as 2 folgas da 5x2.
    // A folga "pertence" ao descanso que cobre o meio-dia dela (um turno da noite que termina de manhã no dia da folga não é erro, se fecharem as 35h).
    var erroFolga = false, vistos = {};
    var cobre = function (m, a0, a1) { return (m >= a0 && m <= a1) || (m + 10080 >= a0 && m + 10080 <= a1) || (m - 10080 >= a0 && m - 10080 <= a1); };
    for (var f = 0; f < 7; f++) {
      if (dias[f] && dias[f].tipo === 'T') continue;
      var achou = false;
      for (var g = 0; g < blocos.length; g++) {
        var b1 = blocos[g], b2 = blocos[(g + 1) % blocos.length];
        var fim1 = b1.fim, ini2 = b2.ini + (g + 1 === blocos.length ? 10080 : 0);
        if (!cobre(f * 1440 + 720, fim1, ini2)) continue;
        achou = true;
        if (vistos[g]) break;
        vistos[g] = true;
        var gp = ini2 - fim1;
        if (gp < 2100) {
          erroFolga = true;
          var nf = [];
          for (var h = 0; h < 7; h++) if ((!dias[h] || dias[h].tipo !== 'T') && cobre(h * 1440 + 720, fim1, ini2)) nf.push(DIAS_SEMANA[h].toLowerCase());
          var volta = fim1 + 2100;
          add('erro', 'Folga de ' + nf.join(' e ') + ': só ' + minParaHm(gp) + ' de descanso entre a saída de ' + DIAS_SEMANA[b1.dia].toLowerCase() + ' (' + minParaHm(fim1 % 1440) +
            (Math.floor(fim1 / 1440) % 7 !== b1.dia ? ' do dia seguinte' : '') + ') e a entrada de ' + DIAS_SEMANA[b2.dia].toLowerCase() + ' (' + minParaHm(ini2 % 1440) +
            '). Cada folga precisa de 35h seguidas (24h + 11h, CLT art. 67 e Súmula 110 do TST): a volta tem que ser a partir das ' + minParaHm(volta % 1440) +
            ' de ' + DIAS_SEMANA[Math.floor(volta / 1440) % 7].toLowerCase() + '.');
        }
        break;
      }
      if (!achou) { erroFolga = true; add('erro', DIAS_SEMANA[f] + ' é folga, mas há trabalho no meio do dia. O dia de folga precisa ficar livre.'); }
    }
    if (maior < 2100 && !erroFolga) add('erro', 'Falta um descanso semanal de 35h seguidas (24h + 11h, CLT art. 67 e Súmula 110 do TST).');
  }
  bloqueiosFerias(esc, ctx.ferias, ctx.feriasAte || limiteFerias(ctx.hoje)).forEach(function (b) {
    var ruins = b.dias.filter(function (i) { return !dias[i] || dias[i].tipo !== 'T'; });
    if (!ruins.length) return;
    var p = b.inicio.split('-');
    add('erro', 'Férias começam em ' + p[2] + '/' + p[1] + ' (' + DIAS_SEMANA[b.dias[0]].toLowerCase() + '): neste período não pode haver folga ' +
      b.dias.map(function (i, k) { return (k === 2 ? 'nem ' : '') + artDia_(i); }).join(', ').replace(', nem', ' nem') +
      ', porque as férias não podem começar no dia da folga nem nos 2 dias antes dela (CLT, art. 134, §3º). Mude a folga ' +
      ruins.map(function (i) { return artDia_(i).replace(/^na /, 'da ').replace(/^no /, 'do '); }).join(' e ') + ' ou crie um período só para o mês das férias.');
  });
  // CLT, art. 134, §3º: também não podem começar no feriado nem nos 2 dias antes dele (feriados da revenda que contam no alerta).
  if (ctx.feriados && ctx.feriados.length) bloqueiosFerias(esc, ctx.ferias, ctx.feriasAte || limiteFerias(ctx.hoje)).forEach(function (b) {
    for (var k = 0; k < 3; k++) {
      var dt = isoMaisDias(b.inicio, k), fr = ctx.feriados.filter(function (f) { return f.data === dt && feriadoConta(f); })[0];
      if (!fr) continue;
      var p1 = b.inicio.split('-'), p2 = dt.split('-');
      add('alerta', 'Férias começam em ' + p1[2] + '/' + p1[1] + (k ? ', ' + (k === 1 ? 'véspera' : '2 dias antes') + ' do feriado ' : ', no feriado ') + (fr.descricao || '') + ' (' + p2[2] + '/' + p2[1] + '). As férias não podem começar no feriado nem nos 2 dias antes dele (CLT, art. 134, §3º): mude o início das férias na aba Férias.');
      break;
    }
  });
  if (noturno) add('info', 'Há trabalho entre 22h e 5h: hora noturna reduzida e adicional noturno são calculados pelo DP.');
  if (tele) add('info', 'Teleatendimento: garantir as pausas da NR-17 (Anexo II) dentro da jornada.');

  var temErro = msgs.some(function (m) { return m.nivel === 'erro'; });
  var temAlerta = msgs.some(function (m) { return m.nivel === 'alerta'; });
  return {
    status: temErro ? 'ERRO' : temAlerta ? 'ALERTA' : 'OK',
    total: total, limite: limite, trabalho: trab, folgas: folgas, msgs: msgs
  };
}

/** Assinatura curta da escala (todos os períodos): muda sempre que o supervisor altera algo. */
function assinaturaEscala(esc) {
  if (!esc) return '';
  var t = (esc.periodos || [esc]).map(function (p) {
    return [p.vigencia, p.ate || '', (p.dias || []).map(function (d) { return d && d.tipo === 'T' ? [d.ent, d.sai, +d.int || 0].join('-') : 'F'; }).join(',')].join('|');
  }).sort().join(';');
  var h = 2166136261;
  for (var i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619) >>> 0;
  return h.toString(36);
}

/** Situação da liberação para o DP: SEM (sem escala), NAO (não liberada), OK (liberada e igual), PEND (alterada depois de liberar). */
function situacaoLiberacao(esc, lib) {
  if (!esc) return 'SEM';
  if (!lib || !lib.assinatura) return 'NAO';
  return assinaturaEscala(esc) === lib.assinatura ? 'OK' : 'PEND';
}

var MESES_NOME = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function nomeMesAno(iso) { return MESES_NOME[+String(iso).slice(5, 7) - 1] + '/' + String(iso).slice(0, 4); }
/**
 * Prazos para liberar as escalas ao DP:
 *  - largada: data única (PRAZO_LIBERACAO_DP) para as escalas do início (ref = início da escala);
 *  - mensal: todo dia PRAZO_DIA_MES, as escalas do mês seguinte (ref = dia 1 do mês seguinte).
 * Devolve [{tipo, data, ref, rotulo}] (o mensal é sempre o próximo a partir de hoje).
 */
function prazosLiberacao(cfg, hoje) {
  var out = [], ini = inicioEscala(cfg), dois = function (n) { return (n < 10 ? '0' : '') + n; };
  var pz = String(cfg.PRAZO_LIBERACAO_DP || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(pz)) out.push({ tipo: 'largada', data: pz, ref: ini, rotulo: 'escalas da largada (' + ini.split('-').reverse().join('/') + ')' });
  var dia = parseInt(cfg.PRAZO_DIA_MES, 10);
  if (dia >= 1 && dia <= 28) {
    var y = +hoje.slice(0, 4), m = +hoje.slice(5, 7);
    if (+hoje.slice(8, 10) > dia) { m++; if (m > 12) { m = 1; y++; } }
    var y2 = m === 12 ? y + 1 : y, m2 = m === 12 ? 1 : m + 1, ref = y2 + '-' + dois(m2) + '-01';
    if (ref > ini) out.push({ tipo: 'mensal', data: y + '-' + dois(m) + '-' + dois(dia), ref: ref, rotulo: 'escalas de ' + nomeMesAno(ref) });
  }
  return out;
}
/** O prazo que vale agora: o próximo que ainda não venceu; se só sobrou a largada vencida (antes do início), ela. */
function prazoAtual(cfg, hoje) {
  var L = prazosLiberacao(cfg, hoje), fut = L.filter(function (p) { return p.data >= hoje; }).sort(function (a, b) { return a.data < b.data ? -1 : 1; });
  if (fut.length) return fut[0];
  return L.filter(function (p) { return p.tipo === 'largada' && hoje < p.ref; })[0] || null;
}

/**
 * Prontidão para o início da escala: VISTA (liberada e vista pelo DP), LIB (liberada), REENV (alterada, reenviar),
 * NAOLIB (montada, não liberada), ERRO (erro nas regras) ou SEM (sem escala na data de início).
 * lib = {assinatura, visto}; op = opções do validarEscala ({tele, cfg, entrega}).
 */
/** Entra no percentual de prontidão quem está trabalhando ou de férias; afastados (doença, acidente, licença...) ficam de fora. */
function contaNaProntidao(situacao) { var s = String(situacao || ''); return !s || /trabalhando|f[ée]rias/i.test(s); }
function prontidaoColab(esc, lib, ini, op) {
  var p = esc ? periodoNaData(esc, ini) : null;
  if (!p) return 'SEM';
  if (validarEscala(p, op || {}).status === 'ERRO') return 'ERRO';
  var l = situacaoLiberacao(esc, lib);
  return l === 'NAO' ? 'NAOLIB' : l === 'PEND' ? 'REENV' : (lib && lib.visto && lib.visto === lib.assinatura) ? 'VISTA' : 'LIB';
}

/** Monta uma semana padrão com 2 folgas (0 = segunda ... 6 = domingo). A 1ª folga é o domingo se não for informada. */
function semanaModelo(folga2, ent, sai, int, folga1) {
  var f1 = (folga1 === undefined || folga1 === null || folga1 === '') ? 6 : +folga1;
  var dias = [];
  for (var i = 0; i < 7; i++) {
    dias.push(i === f1 || i === +folga2 ? { tipo: 'F' } : { tipo: 'T', ent: ent, sai: sai, int: +int });
  }
  return dias;
}

/* ---------------- visões ----------------
 * Vêm dos campos preenchidos na tela Cadastro (parâmetros), não do relatório do DP:
 *  Armazém → Turno (Turno 1/2/3…); turno "Administrativo" vai para a lista Administrativo
 *  Entrega → papel pelo cargo: motorista, ajudante ou administrativo (qualquer outro cargo)
 *            motorista "Puxador" vai para Puxadores (da sede ou residente do ponto)
 *            motoristas de rota e ajudantes ficam em Entrega, por Sede / ponto de apoio
 */
var VISOES = [['entrega', 'Entrega'], ['pux', 'Puxadores'], ['arm', 'Armazém'], ['adm', 'Administrativo-Logística']];
var TURNOS_ORDEM = ['T1', 'T1/T2', 'T2', 'T2/T3', 'T3', 'T3/T1'];
function normTxt(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
function turnoTag(t) {
  var x = String(t || '').toUpperCase().replace(/\s+/g, '').replace(/-/g, '/');
  return /^T[123](\/T[123])?$/.test(x) ? x : '';
}
function areaSetor(setor) { var s = normTxt(setor); return s.indexOf('armaz') === 0 ? 'arm' : s.indexOf('entrega') === 0 ? 'ent' : 'outro'; }
/** Papel na entrega pelo cargo: 'mot' (motorista, exceto carreteiro), 'aj' (ajudante de entrega) ou 'adm'. */
function papelEntrega(cargo) {
  var n = normTxt(cargo);
  if (/^motorista/.test(n) && n.indexOf('carreteiro') < 0) return 'mot';
  if (/^(ajudante|auxiliar) de entrega/.test(n)) return 'aj';
  return 'adm';
}
function ehSede(lot) { var n = normTxt(lot); return !n || n === 'sede' || n === 'base'; }
/** O que falta preencher no cadastro do colaborador (lista vazia = completo). */
function pendenciasCadastro(c) {
  var p = [], a = areaSetor(c.setor);
  if (a === 'arm' && !String(c.turno || '').trim()) p.push('turno');
  if (a === 'ent') {
    var pe = papelEntrega(c.funcao);
    if (pe !== 'adm' && !String(c.lotacao || '').trim()) p.push('sede/ponto');
    if (pe === 'mot' && !String(c.tipoMot || '').trim()) p.push('rota/puxador');
  }
  if (!String(c.supervisor || '').trim()) p.push('supervisor');
  return p;
}
/** Departamento próprio (Regras > Departamentos): setor "Departamento · Nome" vira uma aba só dele. */
var PREFIXO_DEPTO = 'Departamento · ';
function deptoProprio(setor) { var s = String(setor || ''); return s.indexOf(PREFIXO_DEPTO) === 0 ? s.slice(PREFIXO_DEPTO.length).trim() || 'Outro' : ''; }
function areaDeptoProprio(nome) { return 'p_' + normTxt(nome).replace(/[^a-z0-9]+/g, ''); }
function visaoColaborador(c) {
  var dp = deptoProprio(c.setor);
  if (dp) { var ff = String(c.funcao || '').trim() || 'Sem função'; return { area: areaDeptoProprio(dp), areaNome: dp, grupo: dp, ordem: '4' + normTxt(dp), funcao: ff, fordem: '3' + normTxt(ff), proprio: true }; }
  var a = areaSetor(c.setor), f = String(c.funcao || '').trim() || 'Sem função', fn = normTxt(f);
  var lot = String(c.lotacao || '').trim(), sede = ehSede(lot);
  var fo = (/^motorista/.test(fn) ? '0' : /^(ajudante|auxiliar)/.test(fn) ? '1' : /^conferente/.test(fn) ? '2' : '3') + fn;
  var adm = { area: 'adm', areaNome: 'Administrativo-Logística', grupo: 'Administrativo-Logística', ordem: '3', funcao: f, fordem: fo };
  if (a === 'arm') {
    var t = String(c.turno || '').trim();
    if (normTxt(t) === 'administrativo') return adm;
    return { area: 'arm', areaNome: 'Armazém', grupo: t || 'Turno não informado', ordem: '2' + (t ? normTxt(t) : '~'), funcao: f, fordem: fo };
  }
  if (a === 'ent') {
    var pe = papelEntrega(f);
    if (pe === 'adm') return adm;
    if (pe === 'mot' && normTxt(c.tipoMot) === 'puxador')
      return { area: 'pux', areaNome: 'Puxadores', grupo: sede ? 'Puxadores da sede' : 'Residentes · ' + lot, ordem: '1' + (sede ? '0' : '1' + normTxt(lot)), funcao: f, fordem: fo };
    var g = !lot ? 'Sede/ponto não informado' : sede ? 'Sede' : lot;
    return { area: 'entrega', areaNome: 'Entrega', grupo: g, ordem: '0' + (!lot ? '9' : sede ? '0' : '1' + normTxt(lot)), funcao: f, fordem: fo };
  }
  return adm;
}

/** A chave interna é EMPRESA-CÓDIGO (as empresas do grupo repetem códigos). Para exibir, só o código. */
/** Chave do departamento (mesma do filtro em cascata): entrega, arm, adm ou p_<departamento próprio>. */
function departamentoChave(c) { var v = visaoColaborador(c); return v.proprio ? v.area : ({ arm: 'arm', ent: 'entrega' })[areaSetor(c.setor)] || 'adm'; }
function codigoMatricula(m) { var s = String(m == null ? '' : m); if (/^PRE-/.test(s)) return 'pré-admissão'; var i = s.lastIndexOf('-'); return i >= 0 ? s.slice(i + 1) : s; }

/* ---------------- dias reais: padrão + ajustes do dia + férias + feriados ---------------- */
function isoMaisDias(iso, n) {
  var p = String(iso).split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n));
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
}
/** 0 = segunda ... 6 = domingo */
function diaSemanaIso(iso) { var p = String(iso).split('-'); return (new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay() + 6) % 7; }
function segundaDaSemana(iso) { return isoMaisDias(iso, -diaSemanaIso(iso)); }
/** Na Revalle a semana vai de domingo (1º dia) a sábado (7º dia). */
function inicioSemana(iso) { return isoMaisDias(iso, -((diaSemanaIso(iso) + 1) % 7)); }
/** Dia da semana (0 = segunda … 6 = domingo) do i-ésimo dia de uma semana que começa no domingo. */
function diaDoOffset(i) { return (i + 6) % 7; }
/** Ordem de exibição dos dias do padrão semanal: domingo primeiro. */
var ORDEM_SEMANA = [6, 0, 1, 2, 3, 4, 5];
/** Datas ISO de um mês "AAAA-MM". */
function diasDoMes(ym) {
  var p = String(ym).split('-'), n = new Date(Date.UTC(+p[0], +p[1], 0)).getUTCDate(), out = [];
  for (var i = 1; i <= n; i++) out.push(p[0] + '-' + p[1] + '-' + String(i).padStart(2, '0'));
  return out;
}
/** Feriado conta no alerta, a não ser que "Conta no alerta" seja Não. */
function feriadoConta(f) { return !/^n/i.test(String(f && f.contaAlerta != null ? f.contaAlerta : 'S').trim()); }
/**
 * Um dia real do colaborador.
 * esc = padrão semanal {vigencia, dias}; ferias = [{inicio, fim}]; feriados = [{data, descricao, contaAlerta}];
 * ajustes = {"AAAA-MM-DD": {tipo:'T'|'F', ent, sai, int}} (troca só daquele dia).
 * tipo: 'T' trabalho, 'F' folga, 'FER' férias, 'N' sem escala vigente.
 */
/** Períodos da escala: [{vigencia, ate, dias}] (ate vazio = sem data final). Aceita o formato antigo {vigencia, dias}. */
function periodosDe(esc) {
  if (!esc) return [];
  if (esc.periodos && esc.periodos.length) return esc.periodos;
  return esc.vigencia ? [{ vigencia: esc.vigencia, ate: esc.ate || '', dias: esc.dias }] : [];
}
/** Período que vale numa data (o de vigência mais recente que cobre a data), ou null. */
function periodoNaData(esc, data) {
  var b = null;
  periodosDe(esc).forEach(function (p) { if (p.vigencia && p.vigencia <= data && (!p.ate || data <= p.ate) && (!b || p.vigencia > b.vigencia)) b = p; });
  return b;
}
/**
 * Encaixa um período novo {vigencia, ate} numa lista: o novo vale inteiro no seu intervalo.
 * Período anterior que invade é cortado na véspera; se ele ia além do fim do novo, continua no dia seguinte.
 */
function aplicarPeriodo(lista, novo) {
  var out = [], nv = novo.vigencia, na = novo.ate || '';
  (lista || []).forEach(function (p) {
    var pv = p.vigencia, pa = p.ate || '';
    if (!((!na || pv <= na) && (!pa || pa >= nv))) { out.push(p); return; }
    if (pv < nv) { var a = {}; for (var k in p) a[k] = p[k]; a.ate = isoMaisDias(nv, -1); out.push(a); }
    if (na && (!pa || pa > na)) { var c = {}; for (var k2 in p) c[k2] = p[k2]; c.vigencia = isoMaisDias(na, 1); c.ate = pa; delete c._row; out.push(c); }
  });
  out.push(novo);
  return out.sort(function (x, y) { return x.vigencia < y.vigencia ? -1 : x.vigencia > y.vigencia ? 1 : 0; });
}
function diaEfetivo(esc, data, ferias, feriados, ajustes) {
  var fer = (feriados || []).filter(function (f) { return f.data === data; })[0];
  var o = { data: data, feriado: fer ? (fer.descricao || 'Feriado') : '', feriadoConta: fer ? feriadoConta(fer) : false, ajuste: false };
  if ((ferias || []).some(function (f) { return f.inicio <= data && data <= f.fim; })) { o.tipo = 'FER'; return o; }
  var aj = ajustes && ajustes[data];
  if (aj) { o.ajuste = true; o.tipo = aj.tipo === 'T' ? 'T' : 'F'; if (o.tipo === 'T') { o.ent = aj.ent; o.sai = aj.sai; o.int = +aj.int || 0; } return o; }
  var per = periodoNaData(esc, data), base = per ? ((per.dias || [])[diaSemanaIso(data)] || { tipo: 'F' }) : null;
  if (!base) {
    o.tipo = 'N';
    var ps = periodosDe(esc), prox = ps.filter(function (p) { return p.vigencia > data; }).sort(function (a, b) { return a.vigencia < b.vigencia ? -1 : 1; })[0];
    if (prox) o.antes = prox.vigencia; else if (ps.length) o.depois = ps.reduce(function (m, p) { return p.ate > m ? p.ate : m; }, '');
    return o;
  }
  o.tipo = base.tipo === 'T' ? 'T' : 'F';
  if (o.tipo === 'T') { o.ent = base.ent; o.sai = base.sai; o.int = +base.int || 0; if (base.intIni) o.intIni = base.intIni; if (base.p1) o.p1 = base.p1; if (base.p2) o.p2 = base.p2; }
  return o;
}
function semanaEfetiva(esc, segunda, ferias, feriados, ajustes) {
  var out = [];
  for (var i = 0; i < 7; i++) out.push(diaEfetivo(esc, isoMaisDias(segunda, i), ferias, feriados, ajustes));
  return out;
}
/** Avisos da semana real (feriado trabalhado que conta no alerta). */
function avisosSemana(sem) {
  return sem.filter(function (d) { return d.tipo === 'T' && d.feriado && d.feriadoConta; }).map(function (d) {
    return 'Trabalha no feriado de ' + d.data.split('-').reverse().slice(0, 2).join('/') + ' (' + d.feriado + '): garantir folga compensatória na semana ou pagar em dobro (Lei 605/49).';
  });
}
/**
 * Confere uma semana real (já com ajustes) contra as regras. Semanas com férias ou sem escala não são
 * conferidas (retorna null). Feriado trabalhado entra como alerta.
 */
function validarSemanaReal(sem, ctx) {
  if (sem.some(function (d) { return d.tipo === 'FER' || d.tipo === 'N'; })) return null;
  var ord = sem.slice().sort(function (a, b) { return diaSemanaIso(a.data) - diaSemanaIso(b.data); });
  var esc = { vigencia: sem[0].data, dias: ord.map(function (d) { return d.tipo === 'T' ? { tipo: 'T', ent: d.ent, sai: d.sai, int: d.int } : { tipo: 'F' }; }) };
  var v = validarEscala(esc, { tele: ctx.tele, cfg: ctx.cfg, entrega: ctx.entrega });
  v.msgs = v.msgs.filter(function (m) { return m.texto.indexOf('vigência') < 0; })
    .concat(avisosSemana(sem).map(function (t) { return { nivel: 'alerta', texto: t }; }));
  var e = v.msgs.some(function (m) { return m.nivel === 'erro'; }), a = v.msgs.some(function (m) { return m.nivel === 'alerta'; });
  v.status = e ? 'ERRO' : a ? 'ALERTA' : 'OK';
  return v;
}

/* ---------------- pesquisa da 1ª semana da 5x2 ---------------- */
/** Perguntas da pesquisa (colaborador pelo link da escala; supervisor pelo GEF). Ativa até PESQUISA_ATE (padrão 30/12/2026). */
function pesquisaAtual(cfg, hoje) {
  var ate = String((cfg && cfg.PESQUISA_ATE) || '2026-12-30');
  var esc3 = [{ v: 'boa', t: '😀 Boa' }, { v: 'media', t: '😐 Mais ou menos' }, { v: 'dificil', t: '😟 Difícil' }];
  return { id: '5x2-semana1', titulo: 'Como foi a 1ª semana da escala 5x2?', ate: ate, ativa: !hoje || hoje <= ate, perguntas: {
    colab: [
      { id: 'geral', t: 'Como foi a sua primeira semana na escala 5x2?', tipo: 'um', op: esc3 },
      { id: 'folgas', t: 'Você conseguiu folgar os 2 dias da semana?', tipo: 'um', op: [{ v: 'sim', t: '✅ Sim, os 2' }, { v: 'um', t: '☝️ Só 1' }, { v: 'nao', t: '❌ Não folguei' }] },
      { id: 'horario', t: 'Seu horário de entrada e saída foi cumprido?', tipo: 'um', op: [{ v: 'sim', t: '✅ Sim' }, { v: 'as_vezes', t: '⏰ Às vezes passei do horário' }, { v: 'nao', t: '❌ Quase nunca' }] },
      { id: 'desafios', t: 'O que foi mais difícil? (pode marcar mais de um)', tipo: 'varios', op: [{ v: 'transporte', t: '🚌 Transporte / deslocamento' }, { v: 'entrada', t: '⏰ Horário de entrada' }, { v: 'saida', t: '🌙 Sair tarde / hora extra' }, { v: 'dia_folga', t: '📅 Dia da folga' }, { v: 'carga', t: '💪 Muito trabalho no dia' }, { v: 'comunicacao', t: '📢 Entender a escala' }, { v: 'familia', t: '🏠 Rotina com a família' }, { v: 'nada', t: '👍 Nada, foi tranquilo' }] },
      { id: 'comentario', t: 'Quer contar mais alguma coisa? (opcional)', tipo: 'texto' }
    ],
    sup: [
      { id: 'geral', t: 'Como foi a primeira semana da 5x2 na sua equipe?', tipo: 'um', op: esc3 },
      { id: 'cobertura', t: 'A equipe foi suficiente para atender a operação?', tipo: 'um', op: [{ v: 'sim', t: '✅ Sim, todos os dias' }, { v: 'alguns', t: '⚠️ Faltou gente em alguns dias' }, { v: 'maioria', t: '❌ Faltou na maioria dos dias' }] },
      { id: 'extra', t: 'Precisou de hora extra além do combinado?', tipo: 'um', op: [{ v: 'nao', t: '✅ Não' }, { v: 'pouca', t: '⏰ Pouca' }, { v: 'muita', t: '❌ Muita' }] },
      { id: 'desafios', t: 'Quais foram os maiores desafios? (pode marcar mais de um)', tipo: 'varios', op: [{ v: 'folgas', t: 'Cobrir as folgas' }, { v: 'faltas', t: 'Faltas / atestados' }, { v: 'extra', t: 'Hora extra / banco de horas' }, { v: 'entregas', t: 'Rotas e entregas atrasadas' }, { v: 'domingo', t: 'Domingo / revezamento' }, { v: 'pontos', t: 'Pontos de apoio / puxada' }, { v: 'gef', t: 'Usar o GEF' }, { v: 'comunicacao', t: 'Comunicação com o time' }] },
      { id: 'comentario', t: 'O que precisamos ajustar? (opcional)', tipo: 'texto' }
    ] } };
}
/** Confere e limpa as respostas conforme as perguntas. */
function limpaRespostas(pergs, r) {
  var o = {}; r = r || {};
  pergs.forEach(function (q) {
    var v = r[q.id], ok = (q.op || []).map(function (x) { return x.v; });
    if (q.tipo === 'um') { if (ok.indexOf(v) >= 0) o[q.id] = v; }
    else if (q.tipo === 'varios') { o[q.id] = (Array.isArray(v) ? v : []).filter(function (x, i, a) { return ok.indexOf(x) >= 0 && a.indexOf(x) === i; }); }
    else o[q.id] = String(v || '').trim().slice(0, 1000);
  });
  if (!o.geral) throw new Error('Responda pelo menos a primeira pergunta.');
  return o;
}

/* ---------------- revezamento de domingo ---------------- */
/** A semana de conferência das 2 folgas vai de segunda a domingo. */
function semanaConferencia(iso) { return segundaDaSemana(iso); }
/** Máximo de domingos seguidos de trabalho: homem 2 (folga no domingo 1 vez a cada 3 semanas, Lei 10.101/2000, art. 6º);
 *  mulher 1 (folga no domingo a cada 15 dias, CLT, art. 386). Sexo em branco segue a regra geral. */
function maxDomingosSeguidos(sexo) { return /^f/i.test(String(sexo || '').trim()) ? 1 : 2; }
/** Janela conferida a partir de hoje: da segunda desta semana até DOMINGO_SEMANAS semanas à frente (padrão 9). */
function janelaDomingo(hoje, cfg) {
  var ini = segundaDaSemana(hoje), n = Math.min(26, Math.max(3, parseInt(cfg && cfg.DOMINGO_SEMANAS, 10) || 9));
  return { ini: ini, fim: isoMaisDias(ini, 7 * n - 1) };
}
/** Primeiro domingo em ou depois de iso. */
function domingoDe(iso) { return isoMaisDias(iso, 6 - diaSemanaIso(iso)); }
/**
 * Confere (ou monta, se montar=true) o revezamento de domingo entre ini e fim.
 * Domingo de folga ou de férias zera a contagem; dia sem escala também.
 * Montar: o domingo que estoura vira folga e uma folga de segunda a sábado da mesma semana vira trabalho,
 * com o horário do domingo; só troca se a semana continuar dentro das regras.
 * Retorna {max, trabalha (domingos trabalhados), erros:[{data, seguidos}], trocas:[{data,tipo,ent,sai,int}], falhas:[{data, motivo}]}.
 */
function revezamentoDomingo(esc, ini, fim, ferias, feriados, ajustes, sexo, ctx, montar) {
  var max = maxDomingosSeguidos(sexo), aj = {}, k;
  for (k in (ajustes || {})) aj[k] = ajustes[k];
  var d0 = domingoDe(ini), seq = 0, r = { max: max, trabalha: 0, erros: [], trocas: [], falhas: [] };
  var cx = { tele: ctx && ctx.tele, cfg: (ctx && ctx.cfg) || {}, entrega: ctx && ctx.entrega };
  var stSem = function (seg, a) { var v = validarSemanaReal(semanaEfetiva(esc, seg, ferias, feriados, a), cx); return v ? v.status : ''; };
  for (var s = isoMaisDias(d0, -7 * max); s <= fim; s = isoMaisDias(s, 7)) {
    var x = diaEfetivo(esc, s, ferias, feriados, aj);
    if (x.tipo !== 'T' || domingoNoturnoDescansa(esc, s, x, ferias, feriados, aj, cx.cfg)) { seq = 0; continue; }
    if (s >= d0) r.trabalha++;
    if (seq < max || s < d0) { seq++; continue; }
    if (!montar) { seq++; r.erros.push({ data: s, seguidos: seq }); continue; }
    var seg = isoMaisDias(s, -6), prox = isoMaisDias(seg, 7), cands = [];
    for (var i = 5; i >= 0; i--) {
      var dt = isoMaisDias(seg, i);
      if (dt < ini) continue;
      var y = diaEfetivo(esc, dt, ferias, feriados, aj);
      if (y.tipo === 'F') cands.push({ dt: dt, fer: !!y.feriado });
    }
    cands.sort(function (a, b) { return (a.fer ? 1 : 0) - (b.fer ? 1 : 0); });
    var antesProx = stSem(prox, aj), feito = null;
    for (var j = 0; j < cands.length && !feito; j++) {
      var a2 = {}; for (k in aj) a2[k] = aj[k];
      a2[s] = { tipo: 'F' };
      a2[cands[j].dt] = { tipo: 'T', ent: x.ent, sai: x.sai, int: +x.int || 0 };
      if (stSem(seg, a2) === 'ERRO') continue;
      if (antesProx !== 'ERRO' && stSem(prox, a2) === 'ERRO') continue;
      feito = { dt: cands[j].dt, aj: a2 };
    }
    if (!feito) { seq++; r.falhas.push({ data: s, motivo: cands.length ? 'trocar a folga deixa a semana fora das regras' : 'não há folga de segunda a sábado nessa semana para trocar' }); r.erros.push({ data: s, seguidos: seq }); continue; }
    aj = feito.aj; seq = 0; r.trabalha--;
    r.trocas.push({ data: s, tipo: 'F', ent: '', sai: '', int: 0 }, { data: feito.dt, tipo: 'T', ent: x.ent, sai: x.sai, int: +x.int || 0 });
  }
  return r;
}
/** Turno da noite que só entra no domingo a partir das 22h (DOMINGO_NOTURNO_INICIO) conta como domingo de descanso,
 *  desde que o sábado não tenha turno que vire a madrugada de domingo: o descanso de 24h seguidas cai no domingo,
 *  no todo ou em parte (CLT, art. 67). */
function domingoNoturnoDescansa(esc, dom, x, ferias, feriados, aj, cfg) {
  var lim = hmParaMin(String((cfg && cfg.DOMINGO_NOTURNO_INICIO) || '22:00')), e = hmParaMin(x.ent);
  if (lim == null || e == null || e < lim) return false;
  var sab = diaEfetivo(esc, isoMaisDias(dom, -1), ferias, feriados, aj);
  if (sab.tipo !== 'T') return true;
  var se = hmParaMin(sab.ent), ss = hmParaMin(sab.sai);
  return !(se != null && ss != null && ss <= se) && (e + 24 * 60) - ss >= 24 * 60;
}
/** Mensagem do revezamento de domingo para a caixa de regras. */
function msgsDomingo(r, sexo) {
  var out = [], br = function (d) { return d.slice(8, 10) + '/' + d.slice(5, 7); };
  if (r.erros.length) {
    var mulher = r.max === 1;
    out.push({ nivel: 'erro', texto: 'Revezamento de domingo: ' + (r.erros.length === 1 ? 'no domingo ' : 'nos domingos ') + r.erros.map(function (e) { return br(e.data); }).join(', ') +
      ' passa de ' + r.max + (r.max === 1 ? ' domingo seguido' : ' domingos seguidos') + ' de trabalho. ' + (mulher ? 'Mulher precisa folgar no domingo a cada 15 dias (CLT, art. 386).' : 'A folga precisa cair num domingo pelo menos 1 vez a cada 3 semanas (Lei 10.101/2000, art. 6º).') +
      ' Use “Montar revezamento de domingo”.' });
  }
  if (r.trabalha && !String(sexo || '').trim())
    out.push({ nivel: 'alerta', texto: 'Trabalha no domingo e o sexo não está no Cadastro: para mulher o domingo de folga é a cada 15 dias (CLT, art. 386). Preencha em Cadastro.' });
  return out;
}

/* ---------------- trava da escala por ciclo de 2 meses ---------------- */
/** Ciclo de 2 meses da data, contado a partir de TRAVA_CICLO_INICIO (padrão 2027-03: mar–abr, mai–jun, jul–ago…).
 *  O que vem antes do início é o primeiro bloco (até fev/27), já fechado. */
function cicloEscala(iso, cfg) {
  var MC = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
  var a = String((cfg && cfg.TRAVA_CICLO_INICIO) || '2027-03'), ay0 = +a.slice(0, 4), am0 = +a.slice(5, 7);
  var y = +String(iso).slice(0, 4), m = +String(iso).slice(5, 7), d = (y * 12 + m) - (ay0 * 12 + am0);
  var ultDia = function (yy, mm) { return new Date(Date.UTC(yy, mm, 0)).getUTCDate(); };
  if (d < 0) {
    var fy = am0 === 1 ? ay0 - 1 : ay0, fm = am0 === 1 ? 12 : am0 - 1;
    return { ini: '0000-01-01', fim: fy + '-' + p2(fm) + '-' + p2(ultDia(fy, fm)), nome: 'dez–' + MC[fm - 1] + '/' + String(fy).slice(2), abre: '9999-12-01', mesJanela: '0000-01', inicial: true };
  }
  var k = ay0 * 12 + am0 - 1 + 2 * Math.floor(d / 2), sy = Math.floor(k / 12), sm = k % 12 + 1;
  var e = k + 1, ey = Math.floor(e / 12), em = e % 12 + 1, w = k - 1, wy = Math.floor(w / 12), wm = w % 12 + 1;
  return { ini: sy + '-' + p2(sm) + '-01', fim: ey + '-' + p2(em) + '-' + p2(ultDia(ey, em)), nome: MC[sm - 1] + '–' + MC[em - 1] + '/' + String(ey).slice(2),
    abre: wy + '-' + p2(wm) + '-01', mesJanela: wy + '-' + p2(wm) };
}
/** Diz se o supervisor pode alterar a escala (ou um dia) na data dt, hoje. cfg: TRAVA_ESCALA (S/N) e TRAVA_ESCALA_DIA. */
function podeEditarEscala(dt, hoje, cfg) {
  cfg = cfg || {};
  if (String(cfg.TRAVA_ESCALA == null || cfg.TRAVA_ESCALA === '' ? 'S' : cfg.TRAVA_ESCALA).toUpperCase() === 'N') return { ok: true };
  var dia = Math.min(28, Math.max(1, parseInt(cfg.TRAVA_ESCALA_DIA, 10) || 10));
  var c = cicloEscala(dt, cfg), lim = c.mesJanela + '-' + (dia < 10 ? '0' : '') + dia;
  var br = function (x) { return x.slice(8, 10) + '/' + x.slice(5, 7); };
  if (c.inicial) return { ok: false, ciclo: c, limite: '', motivo: 'A escala de ' + c.nome + ' está fechada.' };
  if (hoje >= c.abre && hoje <= lim) return { ok: true, ciclo: c, limite: lim };
  return { ok: false, ciclo: c, limite: lim, motivo: hoje < c.abre
    ? 'A escala de ' + c.nome + ' ainda não abriu: ela pode ser alterada de ' + br(c.abre) + ' a ' + br(lim) + '.'
    : 'A escala de ' + c.nome + ' está fechada.' };
}
/** Janela que está aberta agora (ou a próxima que vai abrir), para mostrar na tela. */
function janelaEscala(hoje, cfg) {
  var c = cicloEscala(hoje, cfg), prox = cicloEscala(isoMaisDias(c.fim, 1), cfg), r = podeEditarEscala(prox.ini, hoje, cfg);
  if (r.ok || hoje <= r.limite) return { atual: c, prox: prox, aberta: !!r.ok, abre: prox.abre, limite: r.limite || '' };
  var p2 = cicloEscala(isoMaisDias(prox.fim, 1), cfg), r2 = podeEditarEscala(p2.ini, hoje, cfg);
  return { atual: c, prox: p2, aberta: !!r2.ok, abre: p2.abre, limite: r2.limite || '' };
}

/** Até que dia a escala já está publicada para o colaborador: fim do último ciclo cujo prazo de alteração já fechou.
 *  '' = sem limite (trava desligada). */
function escalaPublicadaAte(hoje, cfg) {
  cfg = cfg || {};
  if (String(cfg.TRAVA_ESCALA == null || cfg.TRAVA_ESCALA === '' ? 'S' : cfg.TRAVA_ESCALA).toUpperCase() === 'N') return '';
  var c = cicloEscala(hoje, cfg), n = cicloEscala(isoMaisDias(c.fim, 1), cfg), r = podeEditarEscala(n.ini, hoje, cfg);
  return !r.ok && r.limite && hoje > r.limite ? n.fim : c.fim;
}

/** Horas de um parâmetro em minutos: aceita "7:12", "7h12", "7,2", "7.2" ou "36". */
function horasCfgMin(v, padrao) {
  var t = String(v == null ? '' : v).trim().toLowerCase();
  var m = t.match(/^(\d{1,2})\s*[:h]\s*(\d{1,2})?$/);
  if (m) return +m[1] * 60 + (+m[2] || 0);
  var n = parseFloat(t.replace(',', '.'));
  return isFinite(n) && n > 0 ? Math.round(n * 60) : padrao;
}
