/**
 * Alertas dos prazos de liberação ao DP: largada (PRAZO_LIBERACAO_DP) e mensal (todo dia PRAZO_DIA_MES, escalas do mês seguinte).
 * Roda uma vez por dia (agendado no Supabase). Faltando 15, 7 e 1 dia, manda a cada supervisor um e-mail com o que
 * ainda falta na equipe dele. Cada marco é enviado uma única vez (se um dia falhar, o próximo dia cobre).
 */
const PRT_TXT_ = { SEM: 'Sem escala montada', ERRO: 'Com erro nas regras', NAOLIB: 'Montada, mas não liberada ao DP', REENV: 'Alterada depois de liberada · falta reenviar ao DP' };

function alertasPrazoDP_() {
  const cfg = cfg_(), hoje = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), props = PropertiesService.getScriptProperties();
  const prazos = prazosLiberacao(cfg, hoje).filter(function (p) { return p.data >= hoje; });
  if (!prazos.length) return { enviado: 0, motivo: 'sem prazo a vencer' };
  const res = [];
  prazos.forEach(function (p) {
    const dias = Math.round((Date.parse(p.data) - Date.parse(hoje)) / 864e5);
    const devidos = [15, 7, 1].filter(function (m) { return dias >= 1 && dias <= m; });
    if (!devidos.length) { res.push({ prazo: p.data, dias: dias }); return; }
    const marco = Math.min.apply(null, devidos);
    if (props.getProperty('ALERTA_PRAZO_' + p.data + '_' + marco)) { res.push({ prazo: p.data, dias: dias, ja: true }); return; }
    const r = enviarAlertasPrazo_(cfg, p, dias);
    devidos.forEach(function (m) { props.setProperty('ALERTA_PRAZO_' + p.data + '_' + m, agora_()); });
    log_(null, '', 'alerta do prazo ao DP', p.rotulo + ' · prazo ' + p.data + ' · ' + dias + ' dias · ' + r.enviados + ' supervisores avisados');
    res.push({ prazo: p.data, dias: dias, enviado: r.enviados });
  });
  return { prazos: res, enviado: res.reduce(function (s, x) { return s + (x.enviado || 0); }, 0) };
}

/** Agrupa por supervisor a situação de cada colaborador ativo na data ref. {sid: {total, prontos, pend:{SEM:[..],..}}} */
function gruposPendencias_(cfg, ref) {
  const esc = escalasPorMatricula_(), libs = {}, grupos = {};
  ler_('LiberacoesDP').forEach(function (l) { libs[l.matricula] = { assinatura: l.assinatura, visto: l.vistoAssinatura }; });
  ler_('Colaboradores').filter(function (c) { return c.ativo !== 'N' && c.supervisor && contaNaProntidao(c.situacao); }).forEach(function (c) {
    const s = prontidaoColab(esc[c.matricula] || null, libs[c.matricula] || null, ref, { tele: c.teleatendimento === 'S', cfg: cfg, entrega: ehEntregaCampo(c) });
    const g = grupos[c.supervisor] = grupos[c.supervisor] || { total: 0, prontos: 0, pend: {} };
    g.total++;
    if (s === 'LIB' || s === 'VISTA') g.prontos++; else (g.pend[s] = g.pend[s] || []).push(c);
  });
  return grupos;
}
function emailDe_(u) { return u ? String(u.email || (/@/.test(u.login) ? u.login : '')).trim() : ''; }

/** HTML do e-mail de pendências. intro = parágrafo de abertura (HTML). */
function htmlPendencias_(cfg, u, g, intro) {
  const h = function (x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); };
  const link = cfg.LINK_SISTEMA || 'https://revalle-logistica.github.io/gef/';
  const nPend = g.total - g.prontos, pc = Math.round(g.prontos / g.total * 100);
  const blocos = ['SEM', 'ERRO', 'NAOLIB', 'REENV'].filter(function (k) { return g.pend[k]; }).map(function (k) {
    const L = g.pend[k].slice().sort(function (a, b) { return a.nome.localeCompare(b.nome); });
    return '<p style="margin:16px 0 6px;font-weight:bold;color:#0b2a6b">' + PRT_TXT_[k] + ' (' + L.length + ')</p><ul style="margin:0;padding-left:20px;font-size:13px;color:#0c1a33">' +
      L.map(function (c) { return '<li>' + h(c.nome) + ' <span style="color:#44526b">· ' + h(c.funcao) + '</span></li>'; }).join('') + '</ul>';
  }).join('');
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;color:#0c1a33">' +
    '<div style="background:#0b2a6b;color:#fff;padding:16px 20px;border-radius:12px 12px 0 0"><b style="font-size:18px">GEF · escalas a liberar ao DP</b></div>' +
    '<div style="border:1px solid #dbe2ee;border-top:0;border-radius:0 0 12px 12px;padding:20px">' +
    '<p>Olá, <b>' + h(String(u.nome || '').split(' ')[0]) + '</b>!</p>' + intro +
    '<div style="background:#eef2f9;border-radius:10px;padding:12px 14px;margin:14px 0"><b style="font-size:22px;color:#0b2a6b">' + pc + '%</b> da sua equipe pronta · ' + g.prontos + ' de ' + g.total + ' pessoas<br><span style="font-size:13px;color:#44526b">Falta resolver <b>' + nPend + '</b>:</span></div>' +
    blocos +
    '<p style="text-align:center;margin:24px 0 8px"><a href="' + h(link) + '" style="background:#1446c8;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold">Abrir o GEF e finalizar</a></p>' +
    '<p style="font-size:12px;color:#44526b">Pronto = escala montada, dentro das regras e liberada ao DP (botão "Liberar para o DP").</p></div></div>';
}
const brData_ = function (d) { return String(d).split('-').reverse().join('/'); };

function enviarAlertasPrazo_(cfg, pz, dias) {
  const grupos = gruposPendencias_(cfg, pz.ref), users = {};
  ler_('Usuarios').forEach(function (u) { users[u.id] = u; });
  let enviados = 0;
  Object.keys(grupos).forEach(function (sid) {
    const g = grupos[sid], u = users[sid], para = u && u.status === 'ATIVO' ? emailDe_(u) : '';
    if (!para || g.total === g.prontos) return;
    const intro = '<p>' + (dias === 1 ? '<b style="color:#b42318">Amanhã</b> termina' : 'Faltam <b>' + dias + ' dias</b> para terminar') + ' o prazo para liberar ao DP as <b>' + pz.rotulo + '</b>: <b>' + brData_(pz.data) + '</b>.</p>';
    try {
      MailApp.sendEmail({ to: para, subject: 'GEF · prazo ' + brData_(pz.data) + ': liberar ao DP as ' + pz.rotulo + ' · ' + (dias === 1 ? 'termina amanhã' : 'faltam ' + dias + ' dias'), htmlBody: htmlPendencias_(cfg, u, g, intro), name: 'GEF · ' + (cfg.EMPRESA || 'Revalle') });
      enviados++;
    } catch (e) { log_(null, '', 'falha no alerta de prazo', para + ' · ' + e.message); }
  });
  return { enviados: enviados };
}

/** Botão "Cobrar" (administrador ou DP): e-mail ao supervisor com as pendências, com cópia para quem cobrou. */
function cobrarSupervisor_(u, d) {
  const cfg = cfg_(), sid = String(d.supervisor || '');
  const sup = ler_('Usuarios').filter(function (x) { return x.id === sid; })[0];
  if (!sup || sup.status !== 'ATIVO') throw new Error('Supervisor não encontrado ou sem acesso ativo.');
  const para = emailDe_(sup), cc = emailDe_(u);
  if (!para) throw new Error(sup.nome + ' não tem e-mail no cadastro.');
  const hoje = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), pa = prazoAtual(cfg, hoje), ref = pa ? pa.ref : inicioEscala(cfg);
  const g = gruposPendencias_(cfg, ref)[sid];
  if (!g || g.total === g.prontos) throw new Error('A equipe de ' + sup.nome + ' já está com tudo liberado ao DP.');
  const h = function (x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); };
  const dias = pa ? Math.round((Date.parse(pa.data) - Date.parse(hoje)) / 864e5) : null;
  const quando = !pa ? '' : dias > 1 ? ' Faltam <b>' + dias + ' dias</b>.' : dias === 1 ? ' <b style="color:#b42318">Termina amanhã.</b>' : dias === 0 ? ' <b style="color:#b42318">Termina hoje.</b>' : ' <b style="color:#b42318">O prazo já venceu.</b>';
  const intro = '<p><b>' + h(u.nome) + '</b>' + (u.perfil === 'DP' ? ' (DP)' : '') + ' está cobrando a liberação das escalas da sua equipe ao DP' +
    (pa ? ': o prazo para as <b>' + pa.rotulo + '</b> é <b>' + brData_(pa.data) + '</b>.' + quando : ' (escala a partir de <b>' + brData_(ref) + '</b>).') + '</p>' +
    (d.obs ? '<p style="background:#fff7e6;border-left:4px solid #e8a317;padding:8px 12px;border-radius:6px"><b>Recado:</b> ' + h(String(d.obs).slice(0, 500)) + '</p>' : '');
  MailApp.sendEmail({ to: para, cc: cc && cc !== para ? cc : undefined, replyTo: cc || undefined, subject: 'GEF · cobrança: liberar ao DP as escalas da sua equipe' + (pa ? ' (prazo ' + brData_(pa.data) + ')' : ''), htmlBody: htmlPendencias_(cfg, sup, g, intro), name: 'GEF · ' + (cfg.EMPRESA || 'Revalle') });
  log_(u, '', 'cobrou supervisor', sup.nome + ' · ' + (g.total - g.prontos) + ' pendências' + (cc ? ' · cópia ' + cc : ''));
  return { para: para, cc: cc, pendencias: g.total - g.prontos };
}

/** Diagnóstico da prontidão de um supervisor (uso interno, liberado uma vez pela propriedade DIAG_SUP = parte do nome). */
function diagProntidao_() {
  const props = PropertiesService.getScriptProperties(), alvo = String(props.getProperty('DIAG_SUP') || '').toLowerCase();
  if (!alvo) throw new Error('Diagnóstico não liberado.');
  props.deleteProperty('DIAG_SUP');
  const cfg = cfg_(), hoje = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), pa = prazoAtual(cfg, hoje), ref = pa ? pa.ref : inicioEscala(cfg);
  const sup = ler_('Usuarios').filter(function (x) { return String(x.nome).toLowerCase().indexOf(alvo) >= 0; })[0];
  if (!sup) throw new Error('Supervisor não encontrado.');
  const esc = escalasPorMatricula_(), libs = {};
  ler_('LiberacoesDP').forEach(function (l) { libs[l.matricula] = l; });
  const out = { supervisor: sup.nome, ref: ref, prazo: pa, cat: {}, exemplos: {} };
  ler_('Colaboradores').filter(function (c) { return c.ativo !== 'N' && c.supervisor === sup.id && contaNaProntidao(c.situacao); }).forEach(function (c) {
    const l = libs[c.matricula], e = esc[c.matricula];
    const s = prontidaoColab(e || null, l ? { assinatura: l.assinatura, visto: l.vistoAssinatura } : null, ref, { tele: c.teleatendimento === 'S', cfg: cfg, entrega: ehEntregaCampo(c) });
    out.cat[s] = (out.cat[s] || 0) + 1;
    const ex = out.exemplos[s] = out.exemplos[s] || [];
    if (ex.length < 4) {
      const p = e ? periodoNaData(e, ref) : null;
      ex.push({ m: c.matricula, periodos: e ? e.periodos.map(function (x) { return x.vigencia + (x.ate ? '>' + x.ate : ''); }).join(' | ') : '',
        liberadoEm: l ? l.liberadoEm : '', snapshot: l ? parse_(l.escala, []).map(function (x) { return x.vigencia; }).join(' | ') : '',
        assinaturaAtual: e ? assinaturaEscala(e) : '', assinaturaLiberada: l ? l.assinatura : '',
        msgs: p ? validarEscala(p, { tele: c.teleatendimento === 'S', cfg: cfg, entrega: ehEntregaCampo(c) }).msgs.filter(function (x) { return x.nivel === 'erro'; }).map(function (x) { return x.texto; }) : [] });
    }
  });
  return out;
}

/** Rotina diária (pg_cron): prazos de liberação ao DP + avisos da janela de alteração da escala. */
function alertasDiarios_() {
  let a = {}, b = {};
  try { a = alertasPrazoDP_(); } catch (e) { a = { erro: String(e.message || e) }; }
  try { b = alertasJanela_(); } catch (e) { b = { erro: String(e.message || e) }; }
  return { prazoDP: a, janela: b };
}
/**
 * Avisos da janela de alteração da escala aos supervisores (cada um sai uma vez por ciclo; gef.props ALERTA_JANELA_<ciclo>_<tipo>):
 *  ABRE   dia 1 (até o dia 4): janela aberta, prazo e a lista da equipe a revisar
 *  LEMB   dia 5 (até a véspera do limite): lembrete só para quem ainda tem colaborador sem revisar
 *  ULT    dia-limite (10): último dia, só para quem ainda tem pendência
 *  FECHA  dia seguinte ao limite (até 5 dias): prazo encerrado; quem não foi revisado segue com a escala atual
 * Revisado = escala salva desde a abertura da janela cobrindo o novo ciclo (alterada ou salva de novo, sem mudança).
 */
function alertasJanela_() {
  const cfg = cfg_(), hoje = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), props = PropertiesService.getScriptProperties();
  if (String(cfg.TRAVA_ESCALA || 'S').toUpperCase() === 'N') return { motivo: 'trava desligada' };
  const c = cicloEscala(hoje, cfg), n = cicloEscala(isoMaisDias(c.fim, 1), cfg), r = podeEditarEscala(n.ini, hoje, cfg);
  if (!r.limite) return { motivo: 'sem janela' };
  const lim = r.limite, lemb = n.mesJanela + '-05';
  let tipo = '';
  if (hoje === lim) tipo = 'ULT';
  else if (r.ok && hoje >= lemb && lemb < lim) tipo = 'LEMB';
  else if (r.ok && hoje <= isoMaisDias(n.abre, 3)) tipo = 'ABRE';
  else if (!r.ok && hoje > lim && hoje <= isoMaisDias(lim, 5)) tipo = 'FECHA';
  if (!tipo) return { motivo: 'fora dos dias de aviso', proxima: n.nome, abre: n.abre, limite: lim };
  const chave = 'ALERTA_JANELA_' + n.ini + '_' + tipo;
  if (props.getProperty(chave)) return { ja: chave };

  // pendências por supervisor
  const revisado = {}, temEsc = {};
  ler_('Escalas').forEach(function (e) {
    temEsc[e.matricula] = 1;
    const cobre = e.vigencia <= n.fim && (!e.ate || e.ate >= n.ini);
    if (cobre && String(e.atualizadoEm || '').slice(0, 10) >= n.abre) revisado[e.matricula] = 1;
  });
  const pend = {}, total = {};
  ler_('Colaboradores').filter(function (x) { return x.ativo !== 'N' && x.supervisor && contaNaProntidao(x.situacao); }).forEach(function (x) {
    total[x.supervisor] = (total[x.supervisor] || 0) + 1;
    if (!revisado[x.matricula]) (pend[x.supervisor] = pend[x.supervisor] || []).push({ nome: x.nome, funcao: x.funcao, sem: !temEsc[x.matricula] });
  });
  const link = cfg.LINK_SISTEMA || 'https://revalle-logistica.github.io/gef/', br = function (d) { return brData_(d).slice(0, 5); }, nm = n.nome;
  const faltam = Math.round((Date.parse(lim) - Date.parse(hoje)) / 864e5) + 1;
  const sups = ler_('Usuarios').filter(function (u) { return u.status === 'ATIVO' && u.perfil === 'SUPERVISOR' && emailDe_(u); })
    .filter(function (u) { return tipo === 'ABRE' || tipo === 'FECHA' ? total[u.id] : (pend[u.id] || []).length; });
  const cores = { ABRE: ['#1f9d55', '#e7f6ec'], LEMB: ['#e8a317', '#fff7e6'], ULT: ['#c0392b', '#fdecea'], FECHA: ['#44526b', '#eef2f9'] };
  const titulo = { ABRE: 'janela aberta para revisar a escala', LEMB: 'lembrete: revise a escala', ULT: 'último dia para revisar a escala', FECHA: 'prazo de alteração encerrado' }[tipo];
  const assunto = {
    ABRE: 'GEF · escala de ' + nm + ': revise até ' + br(lim),
    LEMB: 'GEF · lembrete: faltam ' + faltam + ' dias para revisar a escala de ' + nm,
    ULT: 'GEF · HOJE é o último dia para revisar a escala de ' + nm,
    FECHA: 'GEF · escala de ' + nm + ': prazo de alteração encerrado' }[tipo];
  const lista = function (L) {
    if (!L || !L.length) return '<p style="color:#1f9d55"><b>✔ Toda a sua equipe já foi revisada.</b></p>';
    L = L.slice().sort(function (a, b) { return a.nome.localeCompare(b.nome); });
    return '<p style="margin:16px 0 6px;font-weight:bold;color:#0b2a6b">' + (tipo === 'FECHA' ? 'Não revisados — seguem com a escala atual' : 'A revisar') + ' (' + L.length + ')</p>' +
      '<ul style="margin:0;padding-left:20px;font-size:13px">' + L.map(function (x) { return '<li>' + h_(x.nome) + ' <span style="color:#44526b">· ' + h_(x.funcao) + (x.sem ? ' · <b style="color:#c0392b">sem escala</b>' : '') + '</span></li>'; }).join('') + '</ul>';
  };
  const como = '<p style="font-size:13px;color:#44526b;margin-top:16px"><b>Como revisar:</b> no GEF, abra o colaborador e toque em <b>"Alterar a partir de ' + br(n.ini) + '"</b>. Ajuste o que mudar e salve. ' +
    'Se nada mudar, <b>salve do mesmo jeito</b>: assim ele conta como revisado.</p>';
  const corpo = function (u) {
    const L = pend[u.id] || [], cor = cores[tipo];
    const caixa = function (t, sub) { return '<div style="background:' + cor[1] + ';border-left:4px solid ' + cor[0] + ';border-radius:8px;padding:12px 14px;margin:14px 0"><b style="font-size:18px;color:#0b2a6b">' + t + '</b><br>' + sub + '</div>'; };
    const meio = {
      ABRE: '<p>Está <b>aberta a janela</b> para revisar a escala de <b>' + nm + '</b> (' + br(n.ini) + ' a ' + br(n.fim) + ').</p>' +
        caixa('Prazo: até ' + br(lim) + ' · ' + faltam + ' dias', 'Depois disso a escala trava e vai para o DP lançar no ponto.') + lista(L) + como,
      LEMB: '<p>Lembrete: a janela para revisar a escala de <b>' + nm + '</b> fecha em <b>' + br(lim) + '</b>.</p>' +
        caixa('Faltam ' + faltam + ' dias', 'Ainda há colaboradores da sua equipe sem revisão.') + lista(L) + como,
      ULT: '<p><b>Hoje é o último dia</b> para revisar a escala de <b>' + nm + '</b>.</p>' +
        caixa('Prazo encerra hoje, ' + br(lim), 'Amanhã a escala trava e vai para o DP.') + lista(L) + como,
      FECHA: '<p>Foi <b>encerrado o prazo</b> para alterar a escala de <b>' + nm + '</b> (até ' + br(lim) + '). A escala está travada e o DP já pode lançar no ponto.</p>' +
        (L.length ? lista(L) : '<p style="color:#1f9d55"><b>✔ Toda a sua equipe foi revisada. Obrigado!</b></p>') +
        '<p style="font-size:13px;color:#44526b">Colaborador novo (sem escala) pode ser lançado a qualquer momento. Caso excepcional: abra o colaborador no GEF e toque em <b>"Pedir liberação"</b>.</p>'
    }[tipo];
    return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;color:#0c1a33">' +
      '<div style="background:#0b2a6b;color:#fff;padding:16px 20px;border-radius:12px 12px 0 0"><b style="font-size:18px">GEF · ' + titulo + '</b></div>' +
      '<div style="border:1px solid #dbe2ee;border-top:0;border-radius:0 0 12px 12px;padding:20px"><p>Olá, <b>' + h_(String(u.nome || '').split(' ')[0]) + '</b>!</p>' + meio +
      (tipo !== 'FECHA' ? '<p style="text-align:center;margin:24px 0 8px"><a href="' + h_(link) + '" style="background:#1446c8;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold">Abrir o GEF e revisar</a></p>' : '') + '</div></div>';
  };
  let env = 0;
  sups.forEach(function (u) { try { MailApp.sendEmail({ to: emailDe_(u), subject: assunto, htmlBody: corpo(u), name: 'GEF · ' + (cfg.EMPRESA || 'Revalle') }); env++; } catch (e) { /* segue */ } });
  props.setProperty(chave, agora_());
  // marca os avisos anteriores como passados (não reenvia um aviso atrasado depois de um mais novo)
  ({ LEMB: ['ABRE'], ULT: ['ABRE', 'LEMB'], FECHA: ['ABRE', 'LEMB', 'ULT'] }[tipo] || []).forEach(function (t) { const k = 'ALERTA_JANELA_' + n.ini + '_' + t; if (!props.getProperty(k)) props.setProperty(k, 'pulado ' + agora_()); });
  log_(null, '', 'aviso da janela da escala (' + tipo + ')', nm + ' · ' + env + ' supervisores');
  return { tipo: tipo, ciclo: nm, enviados: env };
}
