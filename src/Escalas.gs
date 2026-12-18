/**
 * Colaboradores (importação da planilha do DP) e escalas.
 */

function achaColab_(u, mat) {
  const c = ler_('Colaboradores').filter(function (x) { return x.matricula === String(mat); })[0];
  if (!c || c.ativo === 'N') throw new Error('Colaborador ' + mat + ' não encontrado.');
  if (!podeVer_(u, c)) throw new Error('Você não tem acesso a este colaborador.');
  return c;
}
function limpaDias_(dias) {
  if (!Array.isArray(dias) || dias.length !== 7) throw new Error('Escala inválida.');
  return dias.map(function (d) {
    return d && d.tipo === 'T'
      ? limpaPausas_({ tipo: 'T', ent: String(d.ent || ''), sai: String(d.sai || ''), int: Math.max(0, parseInt(d.int, 10) || 0) }, d)
      : { tipo: 'F' };
  });
}
/** Horário do intervalo e das pausas (teleatendimento), quando informados. */
function limpaPausas_(o, d) {
  const hm = function (v) { v = String(v || '').trim(); return /^\d{2}:\d{2}$/.test(v) ? v : ''; };
  if (hm(d.intIni)) o.intIni = hm(d.intIni);
  if (hm(d.p1)) o.p1 = hm(d.p1);
  if (hm(d.p2)) o.p2 = hm(d.p2);
  return o;
}
function vigenciaOk_(v) {
  v = String(v || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error('Data de vigência inválida.');
  return v;
}

function ateOk_(v, vig) {
  v = String(v || '').trim();
  if (!v) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error('Data final inválida.');
  if (v < vig) throw new Error('A data final não pode ser antes do início.');
  return v;
}
/**
 * Trava da escala por ciclo de 2 meses. Supervisor só altera datas cuja janela está aberta (Regras: podeEditarEscala).
 * Livre: administrador, colaborador novo (ainda sem escala) e colaborador liberado pelo admin/DP.
 * Retorna '' se pode; senão o motivo.
 */
function travaEscala_(u, c, datas, todas, cfg) {
  if (u.perfil === 'ADMIN') return '';
  cfg = cfg || cfg_();
  if (!(todas || ler_('Escalas')).some(function (r) { return r.matricula === c.matricula; })) return '';
  if (c.preAdmissao === 'S') return ''; // pré-admissão: escala aberta até virar matrícula
  const h = hoje_(), lib = parse_(cfg.ESCALA_LIBERACOES, {})[c.matricula];
  if (lib && lib.ate >= h) return '';
  for (let i = 0; i < datas.length; i++) {
    if (!datas[i]) continue;
    const r = podeEditarEscala(datas[i], h, cfg);
    if (!r.ok) return r.motivo + ' Fora da janela, só colaborador novo ou com liberação do administrador/DP.';
  }
  return '';
}
function exigeJanela_(u, c, datas, todas, cfg) { const m = travaEscala_(u, c, datas, todas, cfg); if (m) throw new Error(m); }

/** Administrador/DP libera colaboradores para o supervisor alterar fora da janela. d = {matriculas, dias} (dias 0 = tira a liberação). */
function liberarEdicao_(u, d) {
  const mats = (d.matriculas || []).map(String), dias = Math.min(30, Math.max(0, parseInt(d.dias, 10) || 0));
  if (!mats.length) throw new Error('Selecione ao menos um colaborador.');
  return comLock_(function () {
    const cfgL = ler_('Config'), l = cfgL.filter(function (x) { return x.chave === 'ESCALA_LIBERACOES'; })[0];
    const o = parse_(l && l.valor, {}), h = hoje_(), ate = isoMaisDias(h, Math.max(0, dias - 1));
    Object.keys(o).forEach(function (k) { if (!o[k] || o[k].ate < h) delete o[k]; });
    mats.forEach(function (m) { if (dias) o[m] = { ate: ate, por: u.nome }; else delete o[m]; });
    if (dias) {
      const pl = pedidos_(cfg_()); let mud = false;
      pl.forEach(function (p) { if (p.status === 'PENDENTE' && mats.indexOf(p.matricula) >= 0) { Object.assign(p, { status: 'LIBERADO', decididoPor: u.nome, decididoEm: agora_() }); mud = true; } });
      if (mud) gravaPedidos_(pl);
    }
    const v = JSON.stringify(o);
    if (l) { l.valor = v; gravarLinha_('Config', l); }
    else gravarLinha_('Config', { chave: 'ESCALA_LIBERACOES', valor: v, descricao: 'Liberações para alterar a escala fora da janela' });
    log_(u, mats.length === 1 ? mats[0] : '', dias ? 'liberou alteração da escala' : 'tirou liberação da escala', mats.join(',') + (dias ? ' · até ' + ate : ''));
    return { liberacoes: o };
  });
}

/* ---- pedidos de liberação (supervisor pede; admin/DP decidem) ---- */
function pedidos_(cfg) { const l = parse_((cfg || cfg_()).ESCALA_PEDIDOS, []); return Array.isArray(l) ? l : []; }
function gravaPedidos_(lst) {
  const lim = isoMaisDias(hoje_(), -60);
  lst = lst.filter(function (p) { return p.status === 'PENDENTE' || String(p.em).slice(0, 10) >= lim; });
  const cfgL = ler_('Config'), l = cfgL.filter(function (x) { return x.chave === 'ESCALA_PEDIDOS'; })[0], v = JSON.stringify(lst);
  if (l) { l.valor = v; gravarLinha_('Config', l); } else gravarLinha_('Config', { chave: 'ESCALA_PEDIDOS', valor: v, descricao: 'Pedidos de liberação da escala' });
  return lst;
}
/** Admin/DP: pendentes + decididos nos últimos 7 dias. Supervisor: os dele. */
function pedidosVisiveis_(u, cfg) {
  const lim = isoMaisDias(hoje_(), -7);
  return pedidos_(cfg).filter(function (p) { return veTudo_(u) ? (p.status === 'PENDENTE' || String(p.decididoEm || '').slice(0, 10) >= lim) : p.porId === u.id; });
}
function emailsGestao_() {
  return ler_('Usuarios').filter(function (x) { return x.status === 'ATIVO' && (x.perfil === 'ADMIN' || x.perfil === 'DP'); }).map(emailDe_).filter(String);
}
function pedirLiberacao_(u, d) {
  if (u.perfil !== 'SUPERVISOR') throw new Error('Só o supervisor pede liberação (administrador já pode alterar).');
  const c = achaColab_(u, d.matricula), motivo = String(d.motivo || '').trim().slice(0, 500);
  if (motivo.length < 5) throw new Error('Explique o motivo da alteração.');
  const cfg = cfg_();
  if (!travaEscala_(u, c, [String(d.data || hoje_())], null, cfg) && !travaEscala_(u, c, [hoje_()], null, cfg)) throw new Error('A escala de ' + c.nome + ' não está travada para você: pode alterar direto.');
  const p = comLock_(function () {
    const lst = pedidos_(cfg_());
    let p = lst.filter(function (x) { return x.status === 'PENDENTE' && x.matricula === c.matricula; })[0];
    if (!p) { p = { id: Utilities.getUuid().slice(0, 8), matricula: c.matricula, nome: c.nome, revenda: c.revenda, status: 'PENDENTE' }; lst.push(p); }
    Object.assign(p, { porId: u.id, por: u.nome, motivo: motivo, em: agora_() });
    gravaPedidos_(lst);
    log_(u, c.matricula, 'pediu liberação da escala', motivo);
    return p;
  });
  const para = emailsGestao_(), cf = cfg_(), link = cf.LINK_SISTEMA || '';
  if (para.length) try {
    MailApp.sendEmail({ to: para.join(','), subject: 'GEF · pedido de liberação da escala: ' + c.nome, name: 'GEF · ' + (cf.EMPRESA || 'Revalle'),
      htmlBody: '<p><b>' + h_(u.nome) + '</b> pediu liberação para alterar a escala de <b>' + h_(c.nome) + '</b> (' + h_(c.revenda) + ', ' + h_(c.funcao) + ').</p>' +
        '<p style="background:#fff7e6;border-left:4px solid #e8a317;padding:8px 12px;border-radius:6px"><b>Motivo:</b> ' + h_(motivo) + '</p>' +
        '<p>Para liberar ou recusar, entre no <a href="' + h_(link) + '">GEF</a> → <b>Escalas</b> → aviso <b>Pedidos de liberação</b>.</p>' });
  } catch (e) { /* e-mail não impede o pedido */ }
  return p;
}
/** d = {id, aprovar, dias?, obs?} */
function decidirLiberacao_(u, d) {
  const aprovar = !!d.aprovar, dias = Math.min(30, Math.max(1, parseInt(d.dias, 10) || 7));
  const p = comLock_(function () {
    const lst = pedidos_(cfg_()), p = lst.filter(function (x) { return x.id === String(d.id); })[0];
    if (!p) throw new Error('Pedido não encontrado.');
    if (p.status !== 'PENDENTE') throw new Error('Esse pedido já foi decidido por ' + p.decididoPor + '.');
    Object.assign(p, { status: aprovar ? 'LIBERADO' : 'RECUSADO', decididoPor: u.nome, decididoEm: agora_(), obs: String(d.obs || '').slice(0, 300) });
    gravaPedidos_(lst);
    log_(u, p.matricula, aprovar ? 'liberou pedido de escala' : 'recusou pedido de escala', p.por + (p.obs ? ' · ' + p.obs : ''));
    return p;
  });
  const r = aprovar ? liberarEdicao_(u, { matriculas: [p.matricula], dias: dias }) : { liberacoes: parse_(cfg_().ESCALA_LIBERACOES, {}) };
  if (aprovar) p.ate = r.liberacoes[p.matricula] && r.liberacoes[p.matricula].ate;
  const sup = ler_('Usuarios').filter(function (x) { return x.id === p.porId; })[0], para = emailDe_(sup), cf = cfg_();
  if (para) try {
    MailApp.sendEmail({ to: para, subject: 'GEF · escala de ' + p.nome + ': ' + (aprovar ? 'liberada' : 'pedido recusado'), name: 'GEF · ' + (cf.EMPRESA || 'Revalle'),
      htmlBody: aprovar ? '<p>' + h_(u.nome) + ' liberou você para alterar a escala de <b>' + h_(p.nome) + '</b> até <b>' + brData_(p.ate) + '</b>.</p>' + (p.obs ? '<p>Obs.: ' + h_(p.obs) + '</p>' : '')
        : '<p>' + h_(u.nome) + ' recusou o pedido para alterar a escala de <b>' + h_(p.nome) + '</b>.</p>' + (p.obs ? '<p>Motivo: ' + h_(p.obs) + '</p>' : '') });
  } catch (e) { /* segue */ }
  return { pedido: p, liberacoes: r.liberacoes };
}

/**
 * Grava (ou recusa) um período de escala já validado. todas = todas as linhas da aba Escalas (alterada aqui).
 * O período novo vale inteiro de vigencia até ate; períodos da pessoa que se sobrepõem são cortados.
 * vigOrig: ao editar um período existente, ele sai antes de gravar o novo.
 */
function gravaEscala_(u, c, esc, cfg, todas, vigOrig) {
  const val = validarEscala({ vigencia: esc.vigencia, ate: esc.ate || '', dias: esc.dias }, { tele: c.teleatendimento === 'S', cfg: cfg, entrega: ehEntregaCampo(c), ferias: ferias_(c.matricula), feriados: ler_('Feriados').filter(function (f) { return f.revenda === c.revenda; }), hoje: hoje_() });
  if (val.status === 'ERRO' && String(cfg.BLOQUEAR_ERRO).toUpperCase() === 'S') return { gravou: false, val: val };
  const o = {
    matricula: c.matricula, vigencia: esc.vigencia, ate: esc.ate || '', dias: JSON.stringify(esc.dias),
    status: val.status, total: val.total, msgs: JSON.stringify(val.msgs), atualizadoPor: u.nome, atualizadoEm: agora_()
  };
  let minhas = todas.filter(function (r) { return r.matricula === c.matricula; });
  if (vigOrig) minhas = minhas.filter(function (r) { return r.vigencia !== vigOrig; });
  const novas = aplicarPeriodo(minhas, o);
  for (let i = todas.length - 1; i >= 0; i--) if (todas[i].matricula === c.matricula) todas.splice(i, 1);
  novas.forEach(function (r) { todas.push(r); });
  return { gravou: true, val: val, linha: o, linhas: novas };
}

function salvarEscala_(u, d) {
  return comLock_(function () {
    const c = achaColab_(u, d.matricula), cfg = cfg_(), vig = vigenciaOk_(d.vigencia);
    const esc = { vigencia: vig, ate: ateOk_(d.ate, vig), dias: limpaDias_(d.dias) };
    const todas = ler_('Escalas');
    exigeJanela_(u, c, [esc.vigencia, d.vigOrig && String(d.vigOrig) !== esc.vigencia ? String(d.vigOrig) : ''], todas, cfg);
    const r = gravaEscala_(u, c, esc, cfg, todas, d.vigOrig ? String(d.vigOrig) : '');
    if (!r.gravou) {
      const e = new Error('A escala não foi salva porque tem erro legal: ' + r.val.msgs.filter(function (m) { return m.nivel === 'erro'; }).map(function (m) { return m.texto; }).join(' '));
      throw e;
    }
    gravarTudo_('Escalas', todas);
    log_(u, c.matricula, 'salvou escala', esc.vigencia + (esc.ate ? ' a ' + esc.ate : ' (sem data final)') + ' · ' + r.val.status + ' · ' + minParaHm(r.val.total));
    return { escala: escalaObj_(r.linhas, esc.vigencia), val: r.val };
  });
}
/** Remove um período da escala de uma pessoa. */
function removerPeriodo_(u, d) {
  return comLock_(function () {
    const c = achaColab_(u, d.matricula), todas = ler_('Escalas');
    exigeJanela_(u, c, [String(d.vigencia)], todas);
    const resto = todas.filter(function (r) { return !(r.matricula === c.matricula && r.vigencia === String(d.vigencia)); });
    if (resto.length === todas.length) throw new Error('Período não encontrado.');
    gravarTudo_('Escalas', resto);
    log_(u, c.matricula, 'removeu período da escala', String(d.vigencia));
    return { escala: escalaObj_(resto.filter(function (r) { return r.matricula === c.matricula; }), String(d.vigencia)) };
  });
}

/** Aplica um mesmo horário a vários colaboradores. d = {matriculas, vigencia, ate?, folga1?, folga2, ent, sai, int} */
function salvarLote_(u, d) {
  const mats = (d.matriculas || []).map(String);
  if (!mats.length) throw new Error('Selecione ao menos um colaborador.');
  return comLock_(function () {
    const cfg = cfg_(), vig = vigenciaOk_(d.vigencia), ate = ateOk_(d.ate, vig);
    const dias = limpaDias_(semanaModelo(+d.folga2, d.ent, d.sai, d.int, d.folga1));
    const cols = {};
    ler_('Colaboradores').forEach(function (c) { cols[c.matricula] = c; });
    const todas = ler_('Escalas');
    const res = { salvos: 0, falhas: [] };
    mats.forEach(function (m) {
      const c = cols[m];
      if (!c || c.ativo === 'N' || !podeVer_(u, c)) { res.falhas.push({ matricula: m, nome: c ? c.nome : m, motivo: 'Sem acesso ou inativo.' }); return; }
      const tv = travaEscala_(u, c, [vig], todas, cfg);
      if (tv) { res.falhas.push({ matricula: m, nome: c.nome, motivo: tv }); return; }
      const r = gravaEscala_(u, c, { vigencia: vig, ate: ate, dias: dias }, cfg, todas, '');
      if (r.gravou) res.salvos++;
      else res.falhas.push({ matricula: m, nome: c.nome, motivo: r.val.msgs.filter(function (x) { return x.nivel === 'erro'; }).map(function (x) { return x.texto; }).join(' ') });
    });
    gravarTudo_('Escalas', todas);
    log_(u, '', 'escala em lote', res.salvos + ' salvos · ' + res.falhas.length + ' não salvos · ' + vig + (ate ? ' a ' + ate : '') + ' · folgas ' + DIAS_CURTO[d.folga1 === undefined || d.folga1 === '' ? 6 : +d.folga1] + '/' + DIAS_CURTO[+d.folga2] + ' ' + d.ent + '-' + d.sai);
    return res;
  });
}

/**
 * Janela aberta: confirma a escala atual para o próximo ciclo, sem alterar (conta como revisada).
 * Se já existe período começando no ciclo, só marca a revisão; senão cria o período a partir do início do ciclo com os mesmos dias.
 */
function confirmarCiclo_(u, d) {
  const mats = (d.matriculas || []).map(String);
  if (!mats.length) throw new Error('Selecione ao menos um colaborador.');
  return comLock_(function () {
    const cfg = cfg_(), h = hoje_(), j = janelaEscala(h, cfg);
    if (!j.aberta && u.perfil !== 'ADMIN') throw new Error('A janela de revisão não está aberta agora.');
    const ini = j.prox.ini, cols = {}, todas = ler_('Escalas'), res = { salvos: 0, falhas: [], ciclo: j.prox.nome };
    ler_('Colaboradores').forEach(function (c) { cols[c.matricula] = c; });
    mats.forEach(function (m) {
      const c = cols[m];
      if (!c || c.ativo === 'N' || !podeVer_(u, c)) { res.falhas.push({ matricula: m, nome: c ? c.nome : m, motivo: 'Sem acesso ou inativo.' }); return; }
      const tv = travaEscala_(u, c, [ini], todas, cfg);
      if (tv) { res.falhas.push({ matricula: m, nome: c.nome, motivo: tv }); return; }
      const cov = todas.filter(function (r) { return r.matricula === m && r.vigencia <= ini && (!r.ate || r.ate >= ini); })[0];
      if (!cov) { res.falhas.push({ matricula: m, nome: c.nome, motivo: 'Sem escala para repetir: monte a escala.' }); return; }
      if (cov.vigencia === ini) { cov.atualizadoPor = u.nome; cov.atualizadoEm = agora_(); res.salvos++; log_(u, m, 'confirmou escala sem alteração', j.prox.nome); return; }
      const r = gravaEscala_(u, c, { vigencia: ini, ate: cov.ate || '', dias: parse_(cov.dias, []) }, cfg, todas, '');
      if (r.gravou) { res.salvos++; log_(u, m, 'confirmou escala sem alteração', j.prox.nome + ' · período a partir de ' + ini); }
      else res.falhas.push({ matricula: m, nome: c.nome, motivo: r.val.msgs.filter(function (x) { return x.nivel === 'erro'; }).map(function (x) { return x.texto; }).join(' ') });
    });
    gravarTudo_('Escalas', todas);
    if (mats.length > 1) log_(u, '', 'confirmou escala sem alteração (lote)', j.prox.nome + ' · ' + res.salvos + ' confirmados · ' + res.falhas.length + ' não');
    return res;
  });
}
/** Cobertura mínima por revenda + turno + função. d.regras = [{revenda, turno, funcao, min}] */
function salvarCobertura_(u, d) {
  if (u.perfil !== 'ADMIN' && u.perfil !== 'SUPERVISOR') throw new Error('Só administrador ou supervisor.');
  const regras = (d.regras || []).map(function (r) { return { revenda: String(r.revenda || '').trim(), turno: String(r.turno || '').trim(), funcao: String(r.funcao || '').trim(), min: Math.max(1, Math.min(99, parseInt(r.min, 10) || 1)) }; })
    .filter(function (r) { return r.revenda && r.funcao; });
  return comLock_(function () {
    const cfgL = ler_('Config'), l = cfgL.filter(function (x) { return x.chave === 'COBERTURA_MIN'; })[0], v = JSON.stringify(regras);
    if (l) { l.valor = v; gravarLinha_('Config', l); } else gravarLinha_('Config', { chave: 'COBERTURA_MIN', valor: v, descricao: 'Cobertura mínima por turno e função' });
    log_(u, '', 'alterou cobertura mínima', regras.length + ' regras');
    return { regras: regras };
  });
}
/** Histórico de alterações de um colaborador (mais recente primeiro). */
function historicoColab_(u, d) {
  const c = achaColab_(u, d.matricula), us = {};
  ler_('Usuarios').forEach(function (x) { us[String(x.login).toLowerCase()] = x.nome; });
  return { itens: ler_('Historico').filter(function (h) { return h.matricula === c.matricula; })
    .sort(function (a, b) { return a.quando < b.quando ? 1 : -1; }).slice(0, 60)
    .map(function (h) { return { quando: h.quando, quem: us[String(h.usuario).toLowerCase()] || h.usuario || 'sistema', acao: h.acao, detalhe: h.detalhe }; }) };
}

/** Marca/desmarca o colaborador como teleatendimento (6h/dia). */
function setTele_(u, d) {
  return comLock_(function () {
    const c = achaColab_(u, d.matricula);
    c.teleatendimento = d.valor ? 'S' : 'N';
    gravarLinha_('Colaboradores', c);
    log_(u, c.matricula, d.valor ? 'marcou teleatendimento' : 'desmarcou teleatendimento', '');
    return true;
  });
}

/**
 * Importa o relatório do DP já lido no navegador.
 * d.rows = [{matricula, nome, funcao, revenda, setor, departamento, situacao, admissao}]
 * INCLUI colaboradores novos e DESLIGA quem já está no sistema, veio demitido no relatório e foi confirmado (d.desligar = matrículas).
 * Outras mudanças de quem já existe (cargo, departamento, área) vão para "Mudanças no DP".
 * A exclusão é manual, na tela Cadastro.
 */
function importar_(u, d) {
  const rows = d.rows || [];
  if (!rows.length) throw new Error('Nenhum colaborador no arquivo.');
  return comLock_(function () {
    const atual = ler_('Colaboradores'), mapa = {};
    atual.forEach(function (c) { mapa[c.matricula] = c; });
    const grupos = uniq_(rows.map(function (r) { return String(r.revenda || '').trim() + '|' + areaSetor(r.setor); }));
    const vistos = {}, res = { novos: 0, jaExistiam: 0, desligados: 0, removidos: [], demitidos: [] };
    const quando = agora_(), conf = {};
    (d.desligar || []).forEach(function (x) { conf[String(x)] = true; });
    const pres = {}; atual.forEach(function (c) { if (c.preAdmissao === 'S' && c.ativo !== 'N' && c.cpf) pres[c.cpf] = c; });
    const vinc = [];
    rows.forEach(function (r) {
      const m = String(r.matricula || '').trim();
      if (!m || !String(r.nome || '').trim() || vistos[m]) return;
      const cpf = soDigitos_(r.cpf);
      if (cpf && pres[cpf] && !/demit|deslig|rescis/i.test(String(r.situacao || ''))) { vinc.push({ pre: pres[cpf], m: m }); delete pres[cpf]; }
      vistos[m] = true;
      if (mapa[m]) { // já importado antes: só a demissão é aplicada na hora; o resto vai para "Mudanças no DP"
        res.jaExistiam++;
        const c = mapa[m];
        if (c.ativo !== 'N' && /demit|deslig|rescis/i.test(String(r.situacao || '')) && conf[m]) {
          c.ativo = 'N'; c.situacao = String(r.situacao).trim(); c.atualizadoEm = quando;
          res.demitidos.push({ matricula: m, nome: c.nome, revenda: c.revenda });
          log_(u, m, 'demitido no DP', c.situacao + ' · desligado automaticamente na importação');
          return;
        }
        if (c.ativo === 'N' && !/demit|deslig|rescis/i.test(String(r.situacao || ''))) res.removidos.push({ matricula: m, nome: c.nome, funcao: c.funcao, revenda: c.revenda, setor: c.setor, quando: c.atualizadoEm });
        return;
      }
      if (/demit|deslig|rescis/i.test(String(r.situacao || ''))) { res.desligados++; return; }
      mapa[m] = {
        matricula: m, nome: String(r.nome).trim(), funcao: String(r.funcao || '').trim(), revenda: String(r.revenda || '').trim(),
        setor: String(r.setor || '').trim(), departamento: String(r.departamento || '').trim(), admissao: String(r.admissao || '').trim(),
        situacao: String(r.situacao || '').trim(), lotacao: '', turno: '', tipoMot: '', supervisor: '', teleatendimento: 'N', ativo: 'S', atualizadoEm: quando
      };
      res.novos++;
    });
    res.vinculados = vinc.map(function (v) { return transferePre_(u, v.pre, mapa[v.m], quando); }).filter(Boolean);
    const tudo = Object.keys(mapa).map(function (k) { return mapa[k]; })
      .sort(function (a, b) { return (a.revenda + a.setor + a.nome).localeCompare(b.revenda + b.setor + b.nome); });
    gravarTudo_('Colaboradores', tudo);
    log_(u, '', 'importou relatório do DP', grupos.join(', ') + ' · ' + JSON.stringify(res));
    res.revendas = uniq_(rows.map(function (r) { return r.revenda; }));
    return res;
  });
}

/* ---------------- pré-admissão: escala antes da matrícula ---------------- */
function soDigitos_(v) { return String(v == null ? '' : v).replace(/\D/g, ''); }
function fmtCpf_(c) { c = soDigitos_(c); return c.length === 11 ? c.slice(0, 3) + '.' + c.slice(3, 6) + '.' + c.slice(6, 9) + '-' + c.slice(9) : c; }
function mascaraCpf_(c) { c = soDigitos_(c); return c.length === 11 ? '***.' + c.slice(3, 6) + '.***-' + c.slice(9) : ''; }
function cpfValido_(c) {
  c = soDigitos_(c);
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  for (let t = 9; t < 11; t++) {
    let s = 0; for (let i = 0; i < t; i++) s += +c[i] * (t + 1 - i);
    if (((s * 10) % 11) % 10 !== +c[t]) return false;
  }
  return true;
}
/**
 * Supervisor cadastra quem ainda não foi admitido, para montar a escala antes da matrícula.
 * d = {nome, cpf, funcao, revenda, setor, departamento, admissao (prevista), supervisor (admin)}.
 * Quando o relatório do DP trouxer o mesmo CPF, a escala passa sozinha para a matrícula nova.
 */
function criarPreAdmissao_(u, d) {
  const nome = String(d.nome || '').trim().replace(/\s+/g, ' ').toUpperCase(), cpf = soDigitos_(d.cpf);
  if (nome.length < 5) throw new Error('Informe o nome completo.');
  if (!cpfValido_(cpf)) throw new Error('CPF inválido.');
  const revenda = String(d.revenda || '').trim(), setor = String(d.setor || '').trim();
  if (!revenda || !setor) throw new Error('Escolha a equipe (revenda e departamento).');
  const adm = String(d.admissao || '');
  if (adm && !/^\d{4}-\d{2}-\d{2}$/.test(adm)) throw new Error('Data de admissão prevista inválida.');
  const sup = u.perfil === 'ADMIN' ? String(d.supervisor || '') : u.id;
  if (u.perfil !== 'ADMIN' && u.perfil !== 'SUPERVISOR') throw new Error('Só o supervisor cadastra pré-admissão.');
  return comLock_(function () {
    const todos = ler_('Colaboradores');
    const dup = todos.filter(function (c) { return c.ativo !== 'N' && c.preAdmissao === 'S' && c.cpf === cpf; })[0];
    if (dup) throw new Error('Esse CPF já está em pré-admissão: ' + dup.nome + '.');
    const quando = agora_(), mat = 'PRE-' + Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase();
    const c = { matricula: mat, nome: nome, funcao: String(d.funcao || '').trim().toUpperCase(), revenda: revenda, setor: setor, departamento: String(d.departamento || '').trim(),
      admissao: adm ? adm.split('-').reverse().join('/') : '', situacao: 'Pré-admissão', lotacao: String(d.lotacao || ''), turno: String(d.turno || ''), tipoMot: '',
      supervisor: sup, teleatendimento: 'N', ativo: 'S', atualizadoEm: quando, sexo: '', cpf: cpf, preAdmissao: 'S' };
    todos.push(c);
    gravarTudo_('Colaboradores', todos);
    log_(u, mat, 'criou pré-admissão', nome + ' · ' + revenda + ' · ' + setor + (adm ? ' · admissão prevista ' + c.admissao : ''));
    return { matricula: mat, nome: nome, funcao: c.funcao, revenda: revenda, setor: setor, departamento: c.departamento, lotacao: c.lotacao, turno: c.turno, tipoMot: '',
      supervisor: sup, sexo: '', pre: true, cpf: u.perfil === 'ADMIN' ? fmtCpf_(cpf) : mascaraCpf_(cpf), situacao: c.situacao, admissao: c.admissao, tele: false, escala: null };
  });
}
/** Passa escala, trocas de dia, férias e liberação do DP da pré-admissão para a matrícula real. Chamada dentro do lock. */
function transferePre_(u, pre, real, quando) {
  if (!pre || !real) return null;
  const de = pre.matricula, para = real.matricula;
  const esc = ler_('Escalas'), jaTem = esc.some(function (r) { return r.matricula === para; });
  if (!jaTem && esc.some(function (r) { return r.matricula === de; })) { esc.forEach(function (r) { if (r.matricula === de) r.matricula = para; }); gravarTudo_('Escalas', esc); }
  ['Ajustes', 'Ferias', 'LiberacoesDP'].forEach(function (aba) {
    const L = ler_(aba); let mud = false;
    L.forEach(function (r) { if (r.matricula === de) { r.matricula = para; mud = true; } });
    if (mud) gravarTudo_(aba, L);
  });
  const cfgL = ler_('Config'), l = cfgL.filter(function (x) { return x.chave === 'ESCALA_LIBERACOES'; })[0];
  const o = parse_(l && l.valor, {});
  if (o[de]) { o[para] = o[de]; delete o[de]; l.valor = JSON.stringify(o); gravarLinha_('Config', l); }
  ['supervisor', 'lotacao', 'turno', 'tipoMot', 'sexo'].forEach(function (k) { if (!real[k] && pre[k]) real[k] = pre[k]; });
  real.atualizadoEm = quando;
  pre.ativo = 'N'; pre.situacao = 'Vinculado à matrícula ' + codigoMatricula(para); pre.cpf = ''; pre.atualizadoEm = quando;
  log_(u, para, 'pré-admissão vinculada', pre.nome + ' · escala ' + (jaTem ? 'da matrícula mantida (já existia)' : 'transferida da pré-admissão'));
  return { nome: real.nome, matricula: para, escala: !jaTem };
}
/** DP ou admin liga a pré-admissão a uma matrícula que já entrou (ex.: CPF não veio no relatório). d = {pre, matricula}. */
function vincularPre_(u, d) {
  return comLock_(function () {
    const todos = ler_('Colaboradores');
    const pre = todos.filter(function (c) { return c.matricula === String(d.pre) && c.preAdmissao === 'S' && c.ativo !== 'N'; })[0];
    const real = todos.filter(function (c) { return c.matricula === String(d.matricula) && c.preAdmissao !== 'S' && c.ativo !== 'N'; })[0];
    if (!pre) throw new Error('Pré-admissão não encontrada.');
    if (!real) throw new Error('Matrícula não encontrada.');
    const r = transferePre_(u, pre, real, agora_());
    gravarTudo_('Colaboradores', todos);
    return r;
  });
}
/** Desiste da pré-admissão (pessoa não foi contratada). */
function removerPre_(u, d) {
  return comLock_(function () {
    const todos = ler_('Colaboradores');
    const pre = todos.filter(function (c) { return c.matricula === String(d.matricula) && c.preAdmissao === 'S' && c.ativo !== 'N'; })[0];
    if (!pre || !podeVer_(u, pre)) throw new Error('Pré-admissão não encontrada.');
    pre.ativo = 'N'; pre.situacao = 'Pré-admissão cancelada'; pre.cpf = ''; pre.atualizadoEm = agora_();
    gravarTudo_('Colaboradores', todos);
    log_(u, pre.matricula, 'cancelou pré-admissão', pre.nome);
    return { ok: true };
  });
}

/** Remove (inativa) colaboradores manualmente. A escala e o histórico ficam guardados. */
/** Traz de volta colaboradores removidos (escalas, férias e cadastro continuam guardados). */
function reativarColaboradores_(u, d) {
  const mats = (d.matriculas || []).map(String);
  if (!mats.length) throw new Error('Selecione ao menos um colaborador.');
  return comLock_(function () {
    const todos = ler_('Colaboradores'), quando = agora_();
    let n = 0;
    todos.forEach(function (c) { if (mats.indexOf(c.matricula) >= 0 && c.ativo === 'N') { c.ativo = 'S'; c.atualizadoEm = quando; n++; } });
    gravarTudo_('Colaboradores', todos);
    log_(u, mats.length === 1 ? mats[0] : '', 'reativou colaboradores', n + ': ' + mats.join(', '));
    return { reativados: n };
  });
}
function removerColaboradores_(u, d) {
  const mats = (d.matriculas || []).map(String);
  if (!mats.length) throw new Error('Selecione ao menos um colaborador.');
  return comLock_(function () {
    const todos = ler_('Colaboradores'), quando = agora_();
    let n = 0;
    todos.forEach(function (c) { if (mats.indexOf(c.matricula) >= 0 && c.ativo !== 'N') { c.ativo = 'N'; c.atualizadoEm = quando; n++; } });
    gravarTudo_('Colaboradores', todos);
    log_(u, mats.length === 1 ? mats[0] : '', 'removeu colaboradores', n + ': ' + mats.join(', '));
    return { removidos: n };
  });
}

/* ---------------- férias e feriados ---------------- */
function dataOk_(v, nome) { v = String(v || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error('Data inválida: ' + nome + '.'); return v; }
function salvarFerias_(u, d) {
  const c = achaColab_(u, d.matricula), ini = dataOk_(d.inicio, 'início'), fim = dataOk_(d.fim, 'fim');
  if (fim < ini) throw new Error('O fim das férias é antes do início.');
  // quem tem período no módulo Férias para esse ano programa por lá (senão a escala e o módulo ficam diferentes)
  const ch = pfChaveCol_(c.revenda, codigoMatricula(c.matricula)), ano = ini.slice(0, 4);
  if (pfLista_().some(function (p) { return pfChaveCol_(p.revenda, p.codigo) === ch && p.ano === ano && p.origem !== 'gozado'; }))
    throw new Error('Esta pessoa tem férias de ' + ano + ' no módulo Férias. Programe por lá (menu Férias → Programar) para a escala e o módulo ficarem iguais.');
  for (let k = 0; k < 3; k++) {
    const dt = isoMaisDias(ini, k), fr = ler_('Feriados').filter(function (f) { return f.revenda === c.revenda && f.data === dt && feriadoConta(f); })[0];
    if (fr) throw new Error('As férias não podem começar ' + (k ? (k === 1 ? 'na véspera' : '2 dias antes') + ' do feriado ' : 'no feriado ') + fr.descricao + ' (' + dataBr_(dt) + '), CLT art. 134, §3º. Escolha outro dia de início.');
  }
  return comLock_(function () {
    const choque = ler_('Ferias').filter(function (f) { return f.matricula === c.matricula && f.inicio <= fim && ini <= f.fim; })[0];
    if (choque) throw new Error('Já existe férias nesse período (' + dataBr_(choque.inicio) + ' a ' + dataBr_(choque.fim) + ').');
    const f = { id: Utilities.getUuid(), matricula: c.matricula, inicio: ini, fim: fim, obs: String(d.obs || '').trim().slice(0, 120), criadoPor: u.nome, criadoEm: agora_() };
    gravarLinha_('Ferias', f);
    log_(u, c.matricula, 'cadastrou férias', ini + ' a ' + fim);
    return { id: f.id, matricula: f.matricula, inicio: ini, fim: fim, obs: f.obs };
  });
}
function removerFerias_(u, d) {
  return comLock_(function () {
    const lst = ler_('Ferias'), f = lst.filter(function (x) { return x.id === d.id; })[0];
    if (!f) throw new Error('Férias não encontradas.');
    achaColab_(u, f.matricula);
    if (/^PF\|/.test(String(f.id))) throw new Error('Estas férias foram programadas no módulo Férias. Altere por lá (botão "Alterar em Férias") para a programação e a escala ficarem iguais.');
    gravarTudo_('Ferias', lst.filter(function (x) { return x.id !== d.id; }));
    log_(u, f.matricula, 'removeu férias', f.inicio + ' a ' + f.fim);
    return true;
  });
}
/** Importa a planilha de programação de férias do DP: inclui os períodos novos, ignora os já cadastrados e avisa os que se sobrepõem. */
function importarFerias_(u, d) {
  const itens = d.itens || [];
  if (!itens.length) throw new Error('Nenhum período de férias com data na planilha.');
  const cols = {}; ler_('Colaboradores').forEach(function (c) { if (c.ativo !== 'N') cols[c.matricula] = c; });
  return comLock_(function () {
    const lst = ler_('Ferias'), res = { novos: 0, iguais: 0, conflitos: [] }, quando = agora_();
    itens.forEach(function (it) {
      const c = cols[String(it.matricula)];
      if (!c) { res.conflitos.push(it.matricula + ': colaborador não encontrado'); return; }
      const ini = dataOk_(it.inicio, 'início'), fim = dataOk_(it.fim, 'fim');
      if (fim < ini) { res.conflitos.push(c.nome + ': fim antes do início'); return; }
      if (lst.some(function (f) { return f.matricula === c.matricula && f.inicio === ini && f.fim === fim; })) { res.iguais++; return; }
      const choque = lst.filter(function (f) { return f.matricula === c.matricula && f.inicio <= fim && ini <= f.fim; })[0];
      if (choque) { res.conflitos.push(c.nome + ': choca com ' + dataBr_(choque.inicio) + ' a ' + dataBr_(choque.fim)); return; }
      lst.push({ id: Utilities.getUuid(), matricula: c.matricula, inicio: ini, fim: fim, obs: String(it.obs || '').trim().slice(0, 120), criadoPor: u.nome, criadoEm: quando });
      res.novos++;
    });
    if (res.novos) gravarTudo_('Ferias', lst);
    log_(u, '', 'importou férias', JSON.stringify({ novos: res.novos, iguais: res.iguais, conflitos: res.conflitos.length }));
    return res;
  });
}
function feriadoLimpo_(d) {
  const data = dataOk_(d.data, 'feriado'), desc = String(d.descricao || '').trim().slice(0, 80);
  if (!desc) throw new Error('Informe o nome do feriado de ' + dataBr_(data) + '.');
  return { data: data, descricao: desc, tipo: String(d.tipo || '').trim().slice(0, 20), validacao: String(d.validacao || '').trim().slice(0, 40),
    contaAlerta: /^n/i.test(String(d.contaAlerta || 'S').trim()) ? 'N' : 'S', obs: String(d.obs || '').trim().slice(0, 120) };
}
function salvarFeriado_(u, d) {
  const rev = String(d.revenda || '').trim(), f0 = feriadoLimpo_(d);
  if (!rev) throw new Error('Informe a unidade.');
  return comLock_(function () {
    if (ler_('Feriados').some(function (f) { return f.revenda === rev && f.data === f0.data; })) throw new Error('Já existe feriado nessa data para ' + rev + '.');
    const f = Object.assign({ id: Utilities.getUuid(), revenda: rev, criadoPor: u.nome, criadoEm: agora_(), origem: 'manual' }, f0);
    gravarLinha_('Feriados', f);
    log_(u, '', 'cadastrou feriado', rev + ' ' + f.data + ' ' + f.descricao);
    return { id: f.id, revenda: rev, data: f.data, descricao: f.descricao, tipo: f.tipo, validacao: f.validacao, contaAlerta: f.contaAlerta, obs: f.obs, origem: f.origem };
  });
}
/** Importa a planilha de feriados de uma unidade: inclui datas novas e atualiza as que já existem. */
function importarFeriados_(u, d) {
  const rev = String(d.revenda || '').trim(), itens = (d.itens || []).map(feriadoLimpo_);
  if (!rev) throw new Error('Informe a unidade.');
  if (!itens.length) throw new Error('Nenhum feriado na planilha.');
  return comLock_(function () {
    const lst = ler_('Feriados'), res = { novos: 0, atualizados: 0 }, quando = agora_();
    itens.forEach(function (it) {
      const f = lst.filter(function (x) { return x.revenda === rev && x.data === it.data; })[0];
      if (f) { Object.assign(f, it); f.origem = 'importado'; res.atualizados++; }
      else { lst.push(Object.assign({ id: Utilities.getUuid(), revenda: rev, criadoPor: u.nome, criadoEm: quando, origem: 'importado' }, it)); res.novos++; }
    });
    gravarTudo_('Feriados', lst);
    log_(u, '', 'importou feriados', rev + ' · ' + JSON.stringify(res));
    return res;
  });
}
/** Troca só um dia do colaborador (trabalho/folga/horário). tipo vazio = volta ao padrão. */
function salvarAjuste_(u, d, conferido) {
  const c = achaColab_(u, d.matricula), data = dataOk_(d.data, 'dia'), tipo = String(d.tipo || '');
  if (tipo && tipo !== 'T' && tipo !== 'F') throw new Error('Tipo de dia inválido.');
  if (tipo === 'T' && (hmParaMin(d.ent) == null || hmParaMin(d.sai) == null)) throw new Error('Informe entrada e saída.');
  if (!conferido) exigeJanela_(u, c, [data]);
  return comLock_(function () {
    const lst = ler_('Ajustes').filter(function (a) { return !(a.matricula === c.matricula && a.data === data); });
    let novo = null;
    if (tipo) {
      novo = { matricula: c.matricula, data: data, tipo: tipo, ent: tipo === 'T' ? d.ent : '', sai: tipo === 'T' ? d.sai : '', int: tipo === 'T' ? Math.max(0, parseInt(d.int, 10) || 0) : '', por: u.nome, em: agora_() };
      lst.push(novo);
    }
    gravarTudo_('Ajustes', lst);
    log_(u, c.matricula, tipo ? 'ajustou dia' : 'voltou dia ao padrão', data + (tipo ? ' · ' + tipo + (tipo === 'T' ? ' ' + d.ent + '-' + d.sai : '') : ''));
    return novo ? { matricula: novo.matricula, data: data, tipo: tipo, ent: novo.ent, sai: novo.sai, int: +novo.int || 0 } : null;
  });
}
function removerFeriado_(u, d) {
  return comLock_(function () {
    const lst = ler_('Feriados'), f = lst.filter(function (x) { return x.id === d.id; })[0];
    if (!f) throw new Error('Feriado não encontrado.');
    gravarTudo_('Feriados', lst.filter(function (x) { return x.id !== d.id; }));
    log_(u, '', 'removeu feriado', f.revenda + ' ' + f.data);
    return true;
  });
}

/** Preenche os campos de cadastro em lote. d = {matriculas:[...], campos:{turno?, lotacao?, tipoMot?, supervisor?}} */
function classificar_(u, d) {
  const mats = (d.matriculas || []).map(String), campos = d.campos || {};
  if (Object.prototype.hasOwnProperty.call(campos, 'sexo')) { campos.sexo = String(campos.sexo || '').trim().toUpperCase().slice(0, 1); if (campos.sexo && campos.sexo !== 'M' && campos.sexo !== 'F') throw new Error('Sexo inválido.'); }
  const ok = ['turno', 'lotacao', 'tipoMot', 'supervisor', 'sexo'].filter(function (k) { return Object.prototype.hasOwnProperty.call(campos, k); });
  if (!mats.length || !ok.length) throw new Error('Nada para salvar.');
  const adm = veTudo_(u);
  if (!adm && ok.indexOf('supervisor') >= 0) throw new Error('Só o administrador ou o DP vinculam o supervisor ao colaborador.');
  if (campos.supervisor) {
    const s = ler_('Usuarios').filter(function (x) { return x.id === campos.supervisor && x.status === 'ATIVO'; })[0];
    if (!s) throw new Error('Supervisor não encontrado ou sem acesso ativo.');
  }
  return comLock_(function () {
    const todos = ler_('Colaboradores');
    let n = 0;
    todos.forEach(function (c) {
      if (mats.indexOf(c.matricula) < 0 || !podeVer_(u, c)) return;
      ok.forEach(function (k) { c[k] = String(campos[k] == null ? '' : campos[k]).trim(); });
      n++;
    });
    gravarTudo_('Colaboradores', todos);
    log_(u, mats.length === 1 ? mats[0] : '', 'cadastro em lote', n + ' colaboradores · ' + JSON.stringify(campos));
    return { atualizados: n };
  });
}

/** Lista de pontos de apoio de uma revenda. Admin: qualquer revenda; supervisor: revendas dos seus colaboradores. */
function salvarPontos_(u, d) {
  const rev = String(d.revenda || '').trim(), lista = (d.lista || []).map(function (x) { return String(x).trim().slice(0, 40); }).filter(String);
  if (!rev) throw new Error('Informe a revenda.');
  if (!veTudo_(u) && !ler_('Colaboradores').some(function (c) { return c.revenda === rev && c.ativo !== 'N' && podeVer_(u, c); }))
    throw new Error('Você não tem colaboradores nesta revenda.');
  return comLock_(function () {
    const l = ler_('Config').filter(function (x) { return x.chave === 'PONTOS_APOIO'; })[0];
    let o = {}; try { o = JSON.parse((l && l.valor) || '{}'); } catch (e) { o = {}; }
    o[rev] = lista;
    if (l) { l.valor = JSON.stringify(o); gravarLinha_('Config', l); }
    log_(u, '', 'pontos de apoio', rev + ': ' + lista.join(', '));
    return o;
  });
}
/**
 * Aplica as mudanças do DP que o admin marcou na prévia da importação (cargo, departamento, situação, demissão).
 * Supervisor e escala ficam. Se a pessoa mudar de área (ex.: Armazém -> Entrega), turno/ponto/rota voltam a ficar pendentes.
 */
function atualizarDoDP_(u, d) {
  const itens = d.itens || [];
  if (!itens.length) throw new Error('Nenhuma mudança marcada.');
  return comLock_(function () {
    const todos = ler_('Colaboradores'), mapa = {}, res = { atualizados: 0, desligados: 0, mudouArea: 0 }, quando = agora_();
    todos.forEach(function (c) { mapa[c.matricula] = c; });
    itens.forEach(function (it) {
      const c = mapa[String(it.matricula)];
      if (!c) return;
      if (it.desligar) { c.ativo = 'N'; c.situacao = String(it.situacao || c.situacao); c.atualizadoEm = quando; res.desligados++; log_(u, c.matricula, 'demitido no DP', c.situacao); return; }
      const antes = c.funcao + ' / ' + c.departamento;
      if (it.setor && areaSetor(it.setor) !== areaSetor(c.setor)) { c.turno = ''; c.lotacao = ''; c.tipoMot = ''; res.mudouArea++; }
      ['funcao', 'departamento', 'setor', 'situacao'].forEach(function (k) { if (it[k] != null && String(it[k]).trim()) c[k] = String(it[k]).trim(); });
      c.atualizadoEm = quando; res.atualizados++;
      log_(u, c.matricula, 'mudança do DP', antes + ' -> ' + c.funcao + ' / ' + c.departamento);
    });
    gravarTudo_('Colaboradores', todos);
    return res;
  });
}
/**
 * Converte um .xls/.xlsx que o navegador não conseguiu ler (o relatório do sistema de folha sai num .xls
 * que alguns leitores não abrem). Usa o conversor do Google Drive e devolve as células como texto.
 * Requer o serviço avançado "Drive API" (v3) ativado no projeto.
 */
function converterPlanilha_(u, d) {
  if (!d.base64) throw new Error('Arquivo vazio.');
  const blob = Utilities.newBlob(Utilities.base64Decode(d.base64), d.tipo || 'application/vnd.ms-excel', d.nome || 'planilha.xls');
  const f = Drive.Files.create({ name: 'tmp-escala-5x2-' + Date.now(), mimeType: 'application/vnd.google-apps.spreadsheet' }, blob);
  try {
    const ss = SpreadsheetApp.openById(f.id);
    return ss.getSheets().map(function (sh) { return { nome: sh.getName(), valores: sh.getDataRange().getDisplayValues() }; });
  } finally {
    try { Drive.Files.remove(f.id); } catch (e) { DriveApp.getFileById(f.id).setTrashed(true); }
  }
}

function salvarConfig_(u, d) {
  // o DP só ajusta como os departamentos do relatório entram na importação
  if (u.perfil === 'DP' && Object.keys(d || {}).some(function (k) { return ['DEPARTAMENTOS', 'REVENDAS_SIGLAS', 'PRAZO_LIBERACAO_DP', 'PRAZO_DIA_MES', 'FERIAS_TRAVA', 'FERIAS_ANTECEDENCIA'].indexOf(k) < 0; }))
    throw new Error('O perfil DP só altera os departamentos da importação e os prazos de liberação ao DP.');
  return comLock_(function () {
    const linhas = ler_('Config');
    Object.keys(d || {}).forEach(function (k) {
      let l = linhas.filter(function (x) { return x.chave === k; })[0];
      if (!l) {
        const pad = CFG_PADRAO.filter(function (x) { return x[0] === k; })[0];
        if (!pad) return;
        l = { chave: k, valor: '', descricao: pad[2] }; linhas.push(l);
      }
      l.valor = String(d[k]).trim();
      gravarLinha_('Config', l);
    });
    log_(u, '', 'alterou regras', JSON.stringify(d));
    return cfg_();
  });
}

/* ---------------- link individual do colaborador (só leitura) ---------------- */
/** Supervisor do colaborador ou admin: devolve o link ativo (ou cria). novo=true cancela o anterior e gera outro. */
function gerarLink_(u, d) {
  const c = achaColab_(u, d.matricula), cfg = cfg_();
  return comLock_(function () {
    const lst = ler_('Links'), quando = agora_();
    let at = lst.filter(function (l) { return l.matricula === c.matricula && l.ativo === 'S'; });
    if (d.cancelar) {
      at.forEach(function (l) { l.ativo = 'N'; gravarLinha_('Links', l); });
      log_(u, c.matricula, 'cancelou link do colaborador', '');
      return { cancelado: true };
    }
    if (d.novo) { at.forEach(function (l) { l.ativo = 'N'; gravarLinha_('Links', l); }); at = []; log_(u, c.matricula, 'cancelou link do colaborador', ''); }
    let l = at[0];
    if (!l) {
      l = { token: (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''), matricula: c.matricula, ativo: 'S', criadoPor: u.nome, criadoEm: quando, acessos: '0', ultimoAcesso: '' };
      gravarLinha_('Links', l);
      log_(u, c.matricula, 'gerou link do colaborador', '');
    }
    const base = String(cfg.LINK_SISTEMA || '').replace(/[?#].*$/, '');
    return { token: l.token, link: base + (base.indexOf('?') < 0 ? '?' : '&') + 'e=' + l.token, criadoEm: l.criadoEm, criadoPor: l.criadoPor, acessos: +l.acessos || 0, ultimoAcesso: l.ultimoAcesso };
  });
}
/** Links de vários colaboradores de uma vez: reaproveita o link ativo de cada um e cria para quem não tem. */
function gerarLinksLote_(u, d) {
  const mats = (d.matriculas || []).map(String);
  if (!mats.length) throw new Error('Nenhum colaborador na lista.');
  if (mats.length > 600) throw new Error('Muitos de uma vez (máximo 600). Filtre a lista.');
  const cs = mats.map(function (m) { return achaColab_(u, m); }), cfg = cfg_();
  const base = String(cfg.LINK_SISTEMA || '').replace(/[?#].*$/, ''), sep = base.indexOf('?') < 0 ? '?' : '&';
  return comLock_(function () {
    const lst = ler_('Links'), quando = agora_(), at = {}, out = [];
    let novos = 0;
    lst.forEach(function (l) { if (l.ativo === 'S') at[l.matricula] = l; });
    cs.forEach(function (c) {
      let l = at[c.matricula];
      if (!l) { l = { token: (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''), matricula: c.matricula, ativo: 'S', criadoPor: u.nome, criadoEm: quando, acessos: '0', ultimoAcesso: '' }; lst.push(l); at[c.matricula] = l; novos++; }
      out.push({ matricula: c.matricula, nome: c.nome, funcao: c.funcao, token: l.token, link: base + sep + 'e=' + l.token, criadoEm: l.criadoEm, criadoPor: l.criadoPor, acessos: +l.acessos || 0, ultimoAcesso: l.ultimoAcesso, novo: l.criadoEm === quando && l.criadoPor === u.nome });
    });
    if (novos) { gravarTudo_('Links', lst); log_(u, '', 'gerou links em lote', novos + ' novo(s) · ' + out.length + ' na lista'); }
    return out;
  });
}
/** Público: a escala de um colaborador a partir do link (sem login, só leitura). */
function minhaEscala_(d) {
  let c;
  if (d.token) {
    const tk = String(d.token || '');
    if (!/^[0-9a-f]{64}$/.test(tk)) throw new Error('Link inválido.');
    const l = ler_('Links').filter(function (x) { return x.token === tk; })[0];
    if (!l || l.ativo !== 'S') throw new Error('Este link não está mais ativo. Peça um novo ao seu supervisor.');
    c = ler_('Colaboradores').filter(function (x) { return x.matricula === l.matricula; })[0];
    if (!c || c.ativo === 'N') throw new Error('Este link não está mais ativo. Peça um novo ao seu supervisor.');
    try { l.acessos = String((+l.acessos || 0) + 1); l.ultimoAcesso = agora_(); gravarLinha_('Links', l); } catch (e) { /* contador é só informativo */ }
  } else {
    c = colabPorMatricula_(d.revenda, d.matricula);
  }
  return dadosMinha_(c);
}
/** Link único: revenda + matrícula (só o número, ex.: 131, ou a matrícula completa). */
function colabPorMatricula_(rev, mat) {
  rev = String(rev || '').trim(); mat = String(mat || '').trim().toUpperCase();
  if (!rev) throw new Error('Escolha a sua revenda.');
  if (!mat) throw new Error('Informe a sua matrícula.');
  const num = mat.replace(/\D/g, '').replace(/^0+/, '');
  const L = ler_('Colaboradores').filter(function (x) {
    if (x.ativo === 'N' || x.revenda !== rev) return false;
    if (String(x.matricula).toUpperCase() === mat) return true;
    const n = String(x.matricula).split('-').pop().replace(/^0+/, '');
    return !!num && n === num;
  });
  if (!L.length) throw new Error('Não encontramos essa matrícula em ' + rev + '. Confira o número no seu contracheque ou fale com o seu supervisor.');
  if (L.length > 1) throw new Error('Há mais de um colaborador com esse número em ' + rev + '. Fale com o seu supervisor.');
  return L[0];
}
function revendasEscala_() {
  const o = {};
  ler_('Colaboradores').forEach(function (x) { if (x.ativo !== 'N' && x.revenda) o[x.revenda] = 1; });
  return { revendas: Object.keys(o).sort(), empresa: cfg_().EMPRESA };
}
function dadosMinha_(c) {
  const e = escalaObj_(ler_('Escalas').filter(function (x) { return x.matricula === c.matricula; }), Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'));
  const desde = Utilities.formatDate(new Date(Date.now() - 70 * 864e5), TZ, 'yyyy-MM-dd');
  return {
    nome: c.nome, funcao: c.funcao, revenda: c.revenda, empresa: cfg_().EMPRESA, publicadaAte: escalaPublicadaAte(hoje_(), cfg_()),
    escala: e,
    ferias: ler_('Ferias').filter(function (f) { return f.matricula === c.matricula; }).map(function (f) { return { inicio: f.inicio, fim: f.fim }; }),
    feriados: ler_('Feriados').filter(function (f) { return f.revenda === c.revenda; }).map(function (f) { return { data: f.data, descricao: f.descricao, tipo: f.tipo, contaAlerta: f.contaAlerta }; }),
    ajustes: ler_('Ajustes').filter(function (a) { return a.matricula === c.matricula && a.data >= desde; }).map(function (a) { return { data: a.data, tipo: a.tipo, ent: a.ent, sai: a.sai, int: a.int }; })
,
    pesquisa: statusPesquisa_(c.matricula)
  };
}

/* ---------------- sincronização com o sistema de programação de férias ---------------- */
const SIGLAS_PADRAO = { AL: 'Alagoinhas', SE: 'Serrinha', PA: 'Paulo Afonso', RP: 'Ribeira do Pombal', JZ: 'Juazeiro', BF: 'Bonfim', PE: 'Petrolina', PT: 'Petrolina', BR: 'Beira Rio' };
const ORIGEM_SINC = 'Sincronização (sistema de férias)';
/**
 * Traz as férias CONFIRMADAS do sistema de programação de férias: inclui as novas, ignora as que já existem e
 * tira as que vieram dele e deixaram de estar confirmadas (ou mudaram de data). Férias lançadas à mão ou por
 * planilha não são tocadas. Não grava nada no sistema de férias.
 */
function sincFerias_(quem) {
  const cfg = cfg_(), urlSis = String(cfg.FERIAS_SISTEMA_URL || '').trim(), urlApi = String(cfg.FERIAS_API_URL || '').trim();
  if (!urlSis || !urlApi) throw new Error('Informe os endereços do sistema de férias em Regras > Parâmetros.');
  const html = UrlFetchApp.fetch(urlSis, { muteHttpExceptions: true }).getContentText();
  const mb = html.match(/<script[^>]*id=["']base["'][^>]*>([\s\S]*?)<\/script>/);
  if (!mb) throw new Error('Não encontrei a base de colaboradores no sistema de férias.');
  const BASE = JSON.parse(mb[1]);
  const EDITS = JSON.parse(UrlFetchApp.fetch(urlApi + (urlApi.indexOf('?') < 0 ? '?' : '&') + 'api=get&t=' + Date.now(), { muteHttpExceptions: true }).getContentText() || '{}');
  if (EDITS && EDITS.erro) throw new Error('Sistema de férias: ' + EDITS.erro);
  const ano = String(BASE.ano || '').trim() || anoDoSistema_(html);
  let sig = {}; try { sig = JSON.parse(cfg.REVENDAS_SIGLAS || '{}') || {}; } catch (e) { sig = {}; }
  const SIG = {}; Object.keys(SIGLAS_PADRAO).forEach(function (k) { SIG[k] = SIGLAS_PADRAO[k]; }); Object.keys(sig).forEach(function (k) { if (sig[k]) SIG[k.toUpperCase()] = sig[k]; });
  const cols = {}; ler_('Colaboradores').forEach(function (c) { if (c.ativo !== 'N') cols[c.revenda + '|' + codigoMatricula(c.matricula)] = c; });
  const dim = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], dois = function (n) { return String(n).padStart(2, '0'); };
  const desejados = {}, res = { em: agora_(), por: quem || 'automática', confirmadas: 0, novos: 0, iguais: 0, removidos: 0, conflitos: [], naoAchados: 0, ano: ano };
  (BASE.units || []).forEach(function (un) {
    const rev = SIG[String(un.sig || '').toUpperCase()] || un.nome;
    (un.rows || []).forEach(function (r) {
      const E = EDITS[r.id];
      if (!E || !E.c) return;
      res.confirmadas++;
      const c = cols[rev + '|' + String(r.cod)];
      if (!c) { res.naoAchados++; return; }
      const pl = E.p !== undefined ? E.p : r.p;
      (pl || []).forEach(function (p) {
        if (!p || !p.m || !p.dias) return;
        const ini = ano + '-' + dois(p.m) + '-' + dois(Math.min(p.d || 1, dim[p.m - 1]));
        const fim = isoMaisDias(ini, +p.dias - 1);
        desejados[c.matricula + '|' + ini + '|' + fim] = { matricula: c.matricula, inicio: ini, fim: fim, por: E.por || '' };
      });
    });
  });
  return comLock_(function () {
    let lst = ler_('Ferias');
    const antes = lst.length;
    lst = lst.filter(function (f) { return f.criadoPor !== ORIGEM_SINC || desejados[f.matricula + '|' + f.inicio + '|' + f.fim]; });
    res.removidos = antes - lst.length;
    Object.keys(desejados).forEach(function (k) {
      const it = desejados[k];
      if (lst.some(function (f) { return f.matricula === it.matricula && f.inicio === it.inicio && f.fim === it.fim; })) { res.iguais++; return; }
      const choque = lst.filter(function (f) { return f.matricula === it.matricula && f.inicio <= it.fim && it.inicio <= f.fim; })[0];
      if (choque) { res.conflitos.push(it.matricula + ': ' + dataBr_(it.inicio) + ' a ' + dataBr_(it.fim) + ' choca com ' + dataBr_(choque.inicio) + ' a ' + dataBr_(choque.fim)); return; }
      lst.push({ id: Utilities.getUuid(), matricula: it.matricula, inicio: it.inicio, fim: it.fim, obs: 'Programação de férias' + (it.por ? ' · confirmada por ' + it.por : ''), criadoPor: ORIGEM_SINC, criadoEm: res.em });
      res.novos++;
    });
    if (res.novos || res.removidos) gravarTudo_('Ferias', lst);
    res.conflitos = res.conflitos.slice(0, 30);
    PropertiesService.getScriptProperties().setProperty('FERIAS_SINC', JSON.stringify(res));
    log_({ login: res.por }, '', 'sincronizou férias', JSON.stringify({ novos: res.novos, removidos: res.removidos, conflitos: res.conflitos.length }));
    return res;
  });
}
/** O sistema de férias monta as datas com o ano fixo no código ("2027-..."): lê de lá. */
function anoDoSistema_(html) { const m = html.match(/function isoOf\(m,d\)\{return '(20\d\d)-'/); return m ? m[1] : String(new Date().getFullYear() + 1); }
/** Gatilho de hora em hora (instalado por configurarSincronizacao). */
function sincFeriasAuto() { try { sincFerias_('automática'); } catch (e) { PropertiesService.getScriptProperties().setProperty('FERIAS_SINC', JSON.stringify({ em: agora_(), por: 'automática', erro: e.message })); } }
/** Rode UMA vez no editor: autoriza o acesso ao sistema de férias, liga a sincronização de hora em hora e já sincroniza. */
function configurarSincronizacao() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'sincFeriasAuto') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sincFeriasAuto').timeBased().everyHours(1).create();
  const r = sincFerias_('configuração');
  Logger.log('Sincronização ligada. ' + JSON.stringify(r));
}

/* ---------------- liberação da escala para o DP ---------------- */
/** Supervisor (ou admin) libera para o DP a escala como está agora. Escalas com erro não são liberadas. */
function liberarDP_(u, d) {
  const mats = (d.matriculas || []).map(String);
  if (!mats.length) throw new Error('Escolha quem liberar.');
  return comLock_(function () {
    const cols = {}; ler_('Colaboradores').forEach(function (c) { cols[c.matricula] = c; });
    const esc = escalasPorMatricula_(), regs = ler_('Escalas'), stEsc = {};
    regs.forEach(function (r) { if (r.status === 'ERRO') stEsc[r.matricula] = 'ERRO'; });
    const libs = ler_('LiberacoesDP'), idx = {}; libs.forEach(function (l, i) { idx[l.matricula] = i; });
    const quando = agora_(), res = { liberados: 0, comErro: 0, semEscala: 0, domingo: [] };
    const dom = errosDomingo_(mats.filter(function (m) { return esc[m]; }), cols, esc);
    mats.forEach(function (m) {
      const c = cols[m]; if (!c || c.ativo === 'N' || !podeVer_(u, c)) return;
      if (!esc[m]) { res.semEscala++; return; }
      if (stEsc[m]) { res.comErro++; return; }
      if (dom[m]) { res.comErro++; res.domingo.push(c.nome); return; }
      const o = idx[m] != null ? libs[idx[m]] : null, ass = assinaturaEscala(esc[m]);
      const novo = { matricula: m, assinatura: ass, liberadoPor: u.nome, liberadoEm: quando, vistoAssinatura: o ? o.vistoAssinatura : '', vistoPor: o ? o.vistoPor : '', vistoEm: o ? o.vistoEm : '', escala: JSON.stringify(esc[m].periodos || []) };
      if (o) libs[idx[m]] = novo; else { idx[m] = libs.length; libs.push(novo); }
      res.liberados++;
    });
    if (res.liberados) { gravarTudo_('LiberacoesDP', libs); log_(u, '', 'liberarDP', res.liberados + ' escala(s)'); }
    // Liberação de alteração marcada "fecha ao liberar p/ DP": some assim que a escala é liberada ao DP (trava volta).
    const lc = ler_('Config').filter(function (x) { return x.chave === 'ESCALA_LIBERACOES'; })[0];
    if (lc) {
      const ol = parse_(lc.valor, {}), fechou = [];
      mats.forEach(function (m) { if (ol[m] && ol[m].fechaNoDP && idx[m] != null && libs[idx[m]].liberadoEm === quando) { delete ol[m]; fechou.push(m); } });
      if (fechou.length) { lc.valor = JSON.stringify(ol); gravarLinha_('Config', lc); log_(u, '', 'trava da escala voltou', fechou.length + ' colaborador(es) liberado(s) ao DP'); }
    }
    res.libs = {}; mats.forEach(function (m) { const o = idx[m] != null ? libs[idx[m]] : null; if (o) res.libs[m] = { assinatura: o.assinatura, por: o.liberadoPor, em: o.liberadoEm, visto: o.vistoAssinatura, vistoPor: o.vistoPor, vistoEm: o.vistoEm }; });
    return res;
  });
}
/** Quem estoura o revezamento de domingo na janela conferida (hoje até DOMINGO_SEMANAS à frente). Retorna {matricula: [erros]}. */
function errosDomingo_(mats, cols, esc) {
  const out = {}; if (!mats.length) return out;
  const cfg = cfg_(), jn = janelaDomingo(hoje_(), cfg), quer = {};
  mats.forEach(function (m) { quer[m] = 1; });
  const aj = {}, fer = {}, fds = {};
  ler_('Ajustes').forEach(function (a) { if (quer[a.matricula]) (aj[a.matricula] = aj[a.matricula] || {})[a.data] = { tipo: a.tipo, ent: a.ent, sai: a.sai, int: +a.int || 0 }; });
  ler_('Ferias').forEach(function (f) { if (quer[f.matricula]) (fer[f.matricula] = fer[f.matricula] || []).push({ inicio: String(f.inicio || ''), fim: String(f.fim || '') }); });
  ler_('Feriados').forEach(function (f) { (fds[f.revenda] = fds[f.revenda] || []).push(f); });
  mats.forEach(function (m) {
    const c = cols[m]; if (!c || !esc[m]) return;
    const r = revezamentoDomingo(esc[m], jn.ini, jn.fim, fer[m] || [], fds[c.revenda] || [], aj[m] || {}, c.sexo, { tele: c.teleatendimento === 'S', cfg: cfg, entrega: ehEntregaCampo(c) }, false);
    if (r.erros.length) out[m] = r.erros;
  });
  return out;
}
/**
 * Monta o revezamento de domingo: o domingo que estoura vira folga e uma folga da mesma semana (segunda a sábado) vira trabalho.
 * d = {matriculas, ini, fim}. Grava as trocas de dia e devolve {ajustes:[...], feitos, falhas:[{nome, datas}]}.
 */
function revezamentoDomingo_(u, d) {
  const mats = (d.matriculas || []).map(String), ini = dataOk_(d.ini, 'início'), fim = dataOk_(d.fim, 'fim');
  if (!mats.length) throw new Error('Selecione ao menos um colaborador.');
  if (fim < ini) throw new Error('O fim vem antes do início.');
  if (fim > isoMaisDias(ini, 7 * 26)) throw new Error('Monte no máximo 6 meses por vez.');
  return comLock_(function () {
    const cfg = cfg_(), cols = {}; ler_('Colaboradores').forEach(function (c) { cols[c.matricula] = c; });
    const todas = ler_('Escalas'), esc = escalasPorMatricula_(), lst = ler_('Ajustes'), fer = {}, fds = {};
    ler_('Ferias').forEach(function (f) { (fer[f.matricula] = fer[f.matricula] || []).push({ inicio: String(f.inicio || ''), fim: String(f.fim || '') }); });
    ler_('Feriados').forEach(function (f) { (fds[f.revenda] = fds[f.revenda] || []).push(f); });
    const res = { ajustes: [], feitos: 0, domingos: 0, falhas: [] }, quando = agora_();
    let novos = lst;
    mats.forEach(function (m) {
      const c = cols[m];
      if (!c || c.ativo === 'N' || !podeVer_(u, c)) { res.falhas.push({ nome: c ? c.nome : m, motivo: 'Sem acesso ou inativo.' }); return; }
      if (!esc[m]) { res.falhas.push({ nome: c.nome, motivo: 'Sem escala cadastrada.' }); return; }
      const aj = {}; novos.forEach(function (a) { if (a.matricula === m) aj[a.data] = { tipo: a.tipo, ent: a.ent, sai: a.sai, int: +a.int || 0 }; });
      const r = revezamentoDomingo(esc[m], ini, fim, fer[m] || [], fds[c.revenda] || [], aj, c.sexo, { tele: c.teleatendimento === 'S', cfg: cfg, entrega: ehEntregaCampo(c) }, true);
      if (r.trocas.length) {
        const tv = travaEscala_(u, c, r.trocas.map(function (t) { return t.data; }), todas, cfg);
        if (tv) { res.falhas.push({ nome: c.nome, motivo: tv }); return; }
        const datas = {}; r.trocas.forEach(function (t) { datas[t.data] = 1; });
        novos = novos.filter(function (a) { return !(a.matricula === m && datas[a.data]); });
        r.trocas.forEach(function (t) {
          novos.push({ matricula: m, data: t.data, tipo: t.tipo, ent: t.ent || '', sai: t.sai || '', int: t.tipo === 'T' ? t.int : '', por: u.nome, em: quando });
          res.ajustes.push({ matricula: m, data: t.data, tipo: t.tipo, ent: t.ent || '', sai: t.sai || '', int: +t.int || 0 });
        });
        res.feitos++; res.domingos += r.trocas.length / 2;
        log_(u, m, 'revezamento de domingo', ini + ' a ' + fim + ' · ' + (r.trocas.length / 2) + ' domingo(s) de folga');
      }
      if (r.falhas.length) res.falhas.push({ nome: c.nome, motivo: 'Não deu para trocar ' + r.falhas.map(function (f) { return f.data.split('-').reverse().slice(0, 2).join('/'); }).join(', ') + ': ' + r.falhas[0].motivo + '. Ajuste esses dias à mão.' });
    });
    if (res.ajustes.length) gravarTudo_('Ajustes', novos);
    return res;
  });
}
/** DP (ou admin) marca que viu a versão atual da escala: some o aviso de alteração. */
function vistoDP_(u, d) {
  const mats = (d.matriculas || []).map(String);
  return comLock_(function () {
    const esc = escalasPorMatricula_(), libs = ler_('LiberacoesDP'), quando = agora_(), out = {};
    let n = 0;
    libs.forEach(function (l) {
      if (mats.indexOf(l.matricula) < 0 || !l.assinatura) return;
      l.vistoAssinatura = l.assinatura; l.vistoPor = u.nome; l.vistoEm = quando; n++;
      out[l.matricula] = { assinatura: l.assinatura, por: l.liberadoPor, em: l.liberadoEm, visto: l.vistoAssinatura, vistoPor: l.vistoPor, vistoEm: l.vistoEm };
    });
    if (n) gravarTudo_('LiberacoesDP', libs);
    return { vistos: n, libs: out };
  });
}

/**
 * Rodar uma vez no editor (Executar ▸ anteciparInicioInterno): as escalas que começam no início oficial
 * (DATA_INICIO_5X2) passam a começar no início interno (DATA_INICIO_INTERNO). Dias e horários não mudam.
 * As liberações para o DP acompanham a nova data, para não aparecerem como "alteradas".
 */
function anteciparInicioInterno() {
  const cfg = cfg_(), de = String(cfg.DATA_INICIO_5X2 || ''), para = String(cfg.DATA_INICIO_INTERNO || '');
  if (!de || !para || para >= de) throw new Error('DATA_INICIO_INTERNO precisa ser antes de DATA_INICIO_5X2.');
  return comLock_(function () {
    const antes = escalasPorMatricula_(para), linhas = ler_('Escalas');
    const ocupado = {};
    linhas.forEach(function (e) { if (e.vigencia >= para && e.vigencia < de) ocupado[e.matricula] = true; });
    let n = 0, pulados = 0;
    linhas.forEach(function (e) {
      if (e.vigencia !== de) return;
      if (ocupado[e.matricula]) { pulados++; return; }
      e.vigencia = para; n++;
    });
    if (!n) return 'Nenhuma escala começando em ' + de + '.';
    gravarTudo_('Escalas', linhas);
    const depois = escalasPorMatricula_(para), libs = ler_('LiberacoesDP');
    let nl = 0;
    libs.forEach(function (l) {
      const a = antes[l.matricula], d = depois[l.matricula]; if (!a || !d) return;
      const sa = assinaturaEscala(a), sd = assinaturaEscala(d);
      if (sa === sd) return;
      if (l.assinatura === sa) { l.assinatura = sd; l.escala = JSON.stringify(d.periodos || []); nl++; }
      if (l.vistoAssinatura === sa) l.vistoAssinatura = sd;
    });
    if (nl) gravarTudo_('LiberacoesDP', libs);
    log_({ login: 'sistema' }, '', 'anteciparInicio', n + ' escala(s) de ' + de + ' para ' + para);
    const msg = n + ' escala(s) passaram a começar em ' + para + ' (' + nl + ' liberação(ões) para o DP acompanharam)' + (pulados ? '; ' + pulados + ' ficaram como estavam porque já tinham escala nesses dias.' : '.');
    Logger.log(msg);
    return msg;
  });
}


/**
 * Muda o início de todas as escalas para uma nova data, sem mexer nos dias montados.
 * Só roda quando liberado por quem administra o banco (propriedade AJUSTE_INICIO_PARA = aaaa-mm-dd); roda uma vez.
 * - o 1º período de cada colaborador que começa perto do início (até 20 dias antes / 7 depois) passa a começar na data nova;
 * - quem já tem outro período até a data nova fica como está;
 * - liberações ao DP que estavam em dia continuam em dia (assinatura atualizada junto);
 * - DATA_INICIO_INTERNO passa a ser a data nova.
 */
function ajusteInicioEscala_() {
  const props = PropertiesService.getScriptProperties(), para = String(props.getProperty('AJUSTE_INICIO_PARA') || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(para)) throw new Error('Ajuste de início não liberado.');
  props.deleteProperty('AJUSTE_INICIO_PARA');
  const antes = escalasPorMatricula_(para), linhas = ler_('Escalas'), g = {};
  linhas.forEach(function (e) { (g[e.matricula] = g[e.matricula] || []).push(e); });
  const ini = isoMaisDias(para, -20), fim = isoMaisDias(para, 7);
  let n = 0, pulados = 0, ja = 0;
  Object.keys(g).forEach(function (m) {
    const P = g[m].sort(function (a, b) { return a.vigencia < b.vigencia ? -1 : 1; }), p1 = P[0];
    if (p1.vigencia === para) { ja++; return; }
    if (p1.vigencia < ini || p1.vigencia > fim) return;
    if (P[1] && P[1].vigencia <= para) { pulados++; return; }
    if (p1.ate && p1.ate < para) { pulados++; return; }
    p1.vigencia = para; n++;
  });
  if (n) gravarTudo_('Escalas', linhas);
  const depois = escalasPorMatricula_(para), libs = ler_('LiberacoesDP');
  let nl = 0;
  libs.forEach(function (l) {
    const a = antes[l.matricula], d = depois[l.matricula]; if (!a || !d) return;
    const sa = assinaturaEscala(a), sd = assinaturaEscala(d);
    if (sa === sd) return;
    if (l.assinatura === sa) { l.assinatura = sd; l.escala = JSON.stringify(d.periodos || []); nl++; }
    if (l.vistoAssinatura === sa) l.vistoAssinatura = sd;
  });
  if (nl) gravarTudo_('LiberacoesDP', libs);
  const cfgL = ler_('Config'), c = cfgL.filter(function (x) { return x.chave === 'DATA_INICIO_INTERNO'; })[0];
  if (c) { c.valor = para; gravarLinha_('Config', c); }
  else gravarLinha_('Config', { chave: 'DATA_INICIO_INTERNO', valor: para, descricao: 'Início da escala 5x2 na Revalle' });
  const msg = n + ' escala(s) passaram a começar em ' + para + '; ' + ja + ' já começavam nessa data; ' + nl + ' liberação(ões) ao DP acompanharam' + (pulados ? '; ' + pulados + ' ficaram como estavam (já tinham outro período até essa data).' : '.');
  log_({ login: 'sistema' }, '', 'ajuste do início da escala', msg);
  return msg;
}


/** Troca de dias em lote (tela Mês): os mesmos dias, para várias pessoas. tipo 'F' folga, 'T' trabalho (ent/sai/int) ou '' volta ao padrão. */
function salvarAjustesLote_(u, d) {
  const mats = (d.matriculas || []).map(String), datas = (d.datas || []).map(String);
  if (!mats.length) throw new Error('Selecione ao menos um colaborador.');
  if (!datas.length) throw new Error('Escolha ao menos um dia.');
  if (mats.length * datas.length > 600) throw new Error('Muitas trocas de uma vez (máximo 600). Divida em partes.');
  const cfg = cfg_(), todas = ler_('Escalas'), bloq = [];
  let motivo = '';
  mats.forEach(function (m) { const c = achaColab_(u, m), tv = travaEscala_(u, c, datas, todas, cfg); if (tv) { bloq.push(c.nome); motivo = motivo || tv; } });
  if (bloq.length) throw new Error('Nada foi alterado. ' + motivo + ' Travados: ' + bloq.slice(0, 5).join(', ') + (bloq.length > 5 ? ' e mais ' + (bloq.length - 5) : '') + '.');
  const out = [];
  mats.forEach(function (m) {
    datas.forEach(function (dt) {
      const r = salvarAjuste_(u, { matricula: m, data: dt, tipo: d.tipo, ent: d.ent, sai: d.sai, int: d.int }, true);
      out.push({ matricula: m, data: dt, ajuste: r || null });
    });
  });
  return out;
}


/**
 * Repete a semana escolhida de cada colaborador para o período todo: a semana como ela está (padrão + trocas de dia)
 * vira o padrão semanal da pessoa a partir dessa semana, e as trocas de dia dali em diante são apagadas.
 * Cada pessoa fica com a SUA semana (não copia de uma pessoa para outra). d = {matriculas, semana}
 */
function replicarSemana_(u, d) {
  const mats = (d.matriculas || []).map(String), sem = dataOk_(d.semana, 'semana');
  if (!mats.length) throw new Error('Selecione ao menos um colaborador.');
  return comLock_(function () {
    const cfg = cfg_(), cols = {};
    ler_('Colaboradores').forEach(function (c) { cols[c.matricula] = c; });
    const todas = ler_('Escalas'), ajs = ler_('Ajustes'), res = { salvos: 0, falhas: [], trocasApagadas: 0 }, limpar = {};
    mats.forEach(function (m) {
      const c = cols[m];
      if (!c || c.ativo === 'N' || !podeVer_(u, c)) { res.falhas.push({ matricula: m, nome: c ? c.nome : m, motivo: 'Sem acesso ou inativo.' }); return; }
      const esc = escalaObj_(todas.filter(function (r) { return r.matricula === m; }), sem);
      const aj = {}; ajs.forEach(function (a) { if (a.matricula === m) aj[a.data] = a; });
      const dias = [], datas = [];
      for (let i = 0; i < 7; i++) {
        const dt = isoMaisDias(sem, i);
        let x = diaEfetivo(esc, dt, [], [], aj);
        if (x.tipo !== 'N') datas.push(dt);
        // escala que começa no meio da semana (ex.: segunda 14/12): o dia que falta vem da semana seguinte
        for (let k = 1; x.tipo === 'N' && k <= 2; k++) x = diaEfetivo(esc, isoMaisDias(dt, 7 * k), [], [], aj);
        if (x.tipo === 'N') continue;
        dias[diaSemanaIso(dt)] = x.tipo === 'T' ? { tipo: 'T', ent: x.ent, sai: x.sai, int: x.int } : { tipo: 'F' };
      }
      const tv = travaEscala_(u, c, [datas[0]], todas, cfg);
      if (tv) { res.falhas.push({ matricula: m, nome: c.nome, motivo: tv }); return; }
      if (!datas.length || dias.filter(Boolean).length < 7) { res.falhas.push({ matricula: m, nome: c.nome, motivo: datas.length ? 'A semana escolhida não está completa na escala.' : 'Sem escala nessa semana.' }); return; }
      for (let i = 0; i < 7; i++) if (!dias[i]) dias[i] = { tipo: 'F' };
      const r = gravaEscala_(u, c, { vigencia: datas[0], ate: '', dias: limpaDias_(dias) }, cfg, todas, '');
      if (!r.gravou) { res.falhas.push({ matricula: m, nome: c.nome, motivo: r.val.msgs.filter(function (x) { return x.nivel === 'erro'; }).map(function (x) { return x.texto; }).join(' ') }); return; }
      limpar[m] = datas[0]; res.salvos++;
    });
    const resto = ajs.filter(function (a) { const ini = limpar[a.matricula]; if (ini && a.data >= ini) { res.trocasApagadas++; return false; } return true; });
    gravarTudo_('Escalas', todas);
    if (res.trocasApagadas) gravarTudo_('Ajustes', resto);
    log_(u, '', 'repetiu a semana', sem + ' · ' + res.salvos + ' colaborador(es) · ' + res.trocasApagadas + ' troca(s) de dia apagada(s) · ' + res.falhas.length + ' não feito(s)');
    return res;
  });
}

/** Férias da pessoa na aba Ferias (inclui as vindas do módulo de programação), para as regras da escala. */
function ferias_(mat) {
  return ler_('Ferias').filter(function (f) { return String(f.matricula) === String(mat); }).map(function (f) { return { inicio: String(f.inicio || ''), fim: String(f.fim || '') }; });
}

/* ---------------- pesquisa da 1ª semana da 5x2 ---------------- */
function statusPesquisa_(chave) {
  const P = pesquisaAtual(cfg_(), hoje_());
  if (!P.ativa) return null;
  return { id: P.id, titulo: P.titulo, respondeu: ler_('Pesquisa').some(function (r) { return r.pesquisa === P.id && r.matricula === chave; }) };
}
function gravaPesquisa_(linha) {
  return comLock_(function () {
    const L = ler_('Pesquisa').filter(function (r) { return !(r.pesquisa === linha.pesquisa && r.matricula === linha.matricula); });
    L.push(linha); gravarTudo_('Pesquisa', L);
    return { ok: true };
  });
}
/** Colaborador responde pelo link da escala (token ou revenda + matrícula). Uma resposta por pessoa; responder de novo substitui. */
function responderPesquisaColab_(d) {
  const P = pesquisaAtual(cfg_(), hoje_());
  if (!P.ativa) throw new Error('A pesquisa já foi encerrada. Obrigado!');
  if (!d.matricula && !d.token) { // link público: só a revenda, sem identificação
    const rev = String(d.revenda || '').trim(), lid = d.perfil === 'SUPERVISOR';
    if (!ler_('Colaboradores').some(function (x) { return x.ativo !== 'N' && x.revenda === rev; })) throw new Error('Escolha a sua revenda.');
    const r0 = limpaRespostas(lid ? P.perguntas.sup : P.perguntas.colab, d.respostas);
    return gravaPesquisa_({ pesquisa: P.id, matricula: 'A:' + Utilities.getUuid(), nome: lid ? 'Liderança (sem identificação)' : 'Sem identificação', revenda: rev, setor: '', departamento: '', funcao: lid ? 'LIDERANÇA' : '', perfil: lid ? 'SUPERVISOR' : 'COLABORADOR', respostas: JSON.stringify(r0), em: agora_() });
  }
  let c;
  if (d.token) {
    const l = ler_('Links').filter(function (x) { return x.token === String(d.token) && x.ativo === 'S'; })[0];
    c = l && ler_('Colaboradores').filter(function (x) { return x.matricula === l.matricula && x.ativo !== 'N'; })[0];
    if (!c) throw new Error('Link inválido.');
  } else c = colabPorMatricula_(d.revenda, d.matricula);
  const lider = d.perfil === 'SUPERVISOR';
  const r = limpaRespostas(lider ? P.perguntas.sup : P.perguntas.colab, d.respostas);
  return gravaPesquisa_({ pesquisa: P.id, matricula: (lider ? 'L:' : '') + c.matricula, nome: c.nome, revenda: c.revenda, setor: c.setor, departamento: c.departamento, funcao: c.funcao, perfil: lider ? 'SUPERVISOR' : 'COLABORADOR', respostas: JSON.stringify(r), em: agora_() });
}
/** Supervisor (ou analista) responde dentro do GEF. */
function responderPesquisaSup_(u, d) {
  const P = pesquisaAtual(cfg_(), hoje_());
  if (!P.ativa) throw new Error('A pesquisa já foi encerrada.');
  const r = limpaRespostas(P.perguntas.sup, d.respostas);
  const meus = ler_('Colaboradores').filter(function (c) { return c.ativo !== 'N' && c.supervisor === u.id; });
  const rv = {}, st = {}; meus.forEach(function (c) { rv[c.revenda] = 1; st[c.setor] = 1; });
  return gravaPesquisa_({ pesquisa: P.id, matricula: 'U:' + u.id, nome: u.nome, revenda: Object.keys(rv).join(', ') || String(u.revendas || ''), setor: Object.keys(st).join(', '), departamento: '', funcao: u.perfil, perfil: 'SUPERVISOR', respostas: JSON.stringify(r), em: agora_() });
}
/** Admin: todas as respostas + o total de pessoas por revenda/setor para a taxa de resposta. */
function resultadosPesquisa_(u) {
  const P = pesquisaAtual(cfg_(), hoje_());
  const resp = ler_('Pesquisa').filter(function (r) { return r.pesquisa === P.id; }).map(function (r) { return { matricula: r.matricula, nome: r.nome, revenda: r.revenda, setor: r.setor, departamento: r.departamento, funcao: r.funcao, perfil: r.perfil, respostas: parse_(r.respostas, {}), em: r.em }; });
  const base = {}; ler_('Colaboradores').forEach(function (c) { if (c.ativo !== 'N' && c.preAdmissao !== 'S') { const k = c.revenda + '|' + c.setor; base[k] = (base[k] || 0) + 1; } });
  const sups = ler_('Usuarios').filter(function (x) { return x.perfil === 'SUPERVISOR' && x.status === 'ATIVO'; }).length;
  return { pesquisa: P, respostas: resp, base: base, supervisores: sups };
}
