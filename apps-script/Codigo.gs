// GERADO por tools/build.js a partir de src/. Edite em src/ e rode o build.

// ===================== Code.gs =====================
/**
 * Gestão de Férias e Escala — férias e escalas 5x2 da Revalle.
 * Web app em Apps Script. A base de dados é uma Planilha Google criada automaticamente
 * no primeiro acesso (o ID fica em Propriedades do script: DB_ID).
 * Publicar como: Executar como "Eu" · Acesso "Qualquer pessoa".
 * O acesso ao sistema é por login e senha próprios, aprovados pelo administrador.
 */

/** Rode no editor se aparecer "não tem permissão para chamar UrlFetchApp": pede ao Google a autorização de acesso externo. */
function autorizarAcessoExterno() {
  const r = UrlFetchApp.fetch(String(cfg_().FERIAS_SISTEMA_URL || 'https://www.google.com'), { muteHttpExceptions: true });
  Logger.log('Acesso externo autorizado. Resposta: ' + r.getResponseCode());
}

const ABAS = {
  Config: ['chave', 'valor', 'descricao'],
  Usuarios: ['id', 'nome', 'login', 'telefone', 'senhaHash', 'salt', 'perfil', 'status', 'revendas', 'setores', 'criadoEm', 'aprovadoPor', 'aprovadoEm', 'ultimoAcesso', 'email'],
  FeriasSolic: ['id', 'periodo', 'matricula', 'nome', 'revenda', 'de', 'para', 'motivo', 'chamado', 'status', 'pedidoPor', 'pedidoPorLogin', 'pedidoEm', 'decididoPor', 'decididoEm', 'obsDecisao'],
  Propostas: ['id', 'matricula', 'tipo', 'dados', 'obs', 'status', 'criadoPor', 'criadoPorNome', 'criadoEm', 'decididoPor', 'decididoEm', 'motivo'],
  Colaboradores: ['matricula', 'nome', 'funcao', 'revenda', 'setor', 'lotacao', 'turno', 'situacao', 'teleatendimento', 'ativo', 'atualizadoEm', 'tipoMot', 'supervisor', 'departamento', 'admissao', 'sexo', 'cpf', 'preAdmissao'],
  Escalas: ['matricula', 'vigencia', 'dias', 'status', 'total', 'msgs', 'atualizadoPor', 'atualizadoEm', 'ate'],
  Ferias: ['id', 'matricula', 'inicio', 'fim', 'obs', 'criadoPor', 'criadoEm'],
  Feriados: ['id', 'revenda', 'data', 'descricao', 'criadoPor', 'criadoEm', 'tipo', 'validacao', 'contaAlerta', 'obs', 'origem'],
  Ajustes: ['matricula', 'data', 'tipo', 'ent', 'sai', 'int', 'por', 'em'],
  Pesquisa: ['pesquisa', 'matricula', 'nome', 'revenda', 'setor', 'departamento', 'funcao', 'perfil', 'respostas', 'em'],
  Links: ['token', 'matricula', 'ativo', 'criadoPor', 'criadoEm', 'acessos', 'ultimoAcesso'],
  FeriasPeriodos: ['id', 'revenda', 'sig', 'codigo', 'nome', 'depto', 'setorF', 'grupo', 'cargo', 'admissao', 'ativoDP', 'situacao', 'local', 'turno',
    'iniAq', 'fimAq', 'prazo', 'direito', 'abono', 'gozados', 'saldo', 'origem', 'ano', 'sugestao', 'plano', 'conf', 'por', 'em',
    'acomp', 'acompPor', 'acompEm', 'fonte', 'editadoGestao'],
  QLP: ['id', 'revenda', 'area', 'grupo', 'funcao', 'faixas', 'excecoes', 'obs', 'por', 'em'],
  LiberacoesDP: ['matricula', 'assinatura', 'liberadoPor', 'liberadoEm', 'vistoAssinatura', 'vistoPor', 'vistoEm', 'escala'],
  Historico: ['quando', 'usuario', 'matricula', 'acao', 'detalhe']
};

const CFG_PADRAO = [
  ['EMPRESA', 'Revalle', 'Nome no cabeçalho dos PDFs'],
  ['LINK_SISTEMA', 'https://revalle-logistica.github.io/gef/', 'Link enviado no e-mail de aprovação'],
  ['TURNOS_ARMAZEM', 'Turno 1,Turno 2,Turno 3,Administrativo', 'Opções de turno do armazém (separadas por vírgula)'],
  ['TIPOS_MOTORISTA', 'Rota,Puxador', 'Opções de tipo de motorista (separadas por vírgula)'],
  ['PONTOS_APOIO', '{}', 'Pontos de apoio por revenda (editados na tela Cadastro)'],
  ['DEPARTAMENTOS', '{}', 'Departamentos do relatório do DP e a visão de cada um (editado em Regras)'],
  ['REVENDAS_SIGLAS', '{}', 'Sigla do departamento no DP e o nome da revenda (editado em Regras)'],
  ['FUNCOES_GRUPO', '{}', 'Cargos do DP agrupados para os filtros (editado em Regras)'],
  ['FERIAS_SISTEMA_URL', 'https://ferias27-revalle.netlify.app/', 'Endereço do sistema de programação de férias (aba Férias)'],
  ['VOLUME_FERIAS', '{}', 'Volume OBZ por mês e revenda, usado no painel de férias (vem do sistema anterior)'],
  ['FERIAS_API_URL', 'https://script.google.com/macros/s/AKfycbz-weII57gIVYlcJOdiJeQXV3Zei_n-xqAaATOLKxxViKO_R50csjZ8IDXPqLlR34s24w/exec', 'Endereço de dados do sistema de férias (sincronização)'],
  ['DATA_INICIO_5X2', '2026-12-15', 'Início da nova jornada (EC 141/2026)'],
  ['DATA_INICIO_INTERNO', '2026-12-13', 'Início da escala 5x2 na Revalle (antecipado em relação ao oficial)'],
  ['PRAZO_LIBERACAO_DP', '', 'Data limite para liberar ao DP as escalas do início (largada). Alertas por e-mail 15, 7 e 1 dia antes'],
  ['FERIAS_TRAVA', '', 'A partir desta data, férias confirmadas só mudam por solicitação aprovada pelo DP (vazio = sem trava)'],
  ['FERIAS_ANTECEDENCIA', '45', 'Dias mínimos de antecedência do início das férias para pedir alteração'],
  ['TRAVA_ESCALA', 'S', 'Escala em ciclos de 2 meses (dez–jan, fev–mar…): o supervisor só altera o próximo ciclo, do dia 1 ao dia-limite do último mês do ciclo atual (S/N)'],
  ['TRAVA_CICLO_INICIO', '2027-03', 'Mês em que começam os ciclos de 2 meses da escala (antes disso, o primeiro bloco já fechado)'],
  ['TRAVA_ESCALA_DIA', '10', 'Dia-limite do mês para alterar a escala do próximo ciclo'],
  ['COBERTURA_MIN', '[]', 'Cobertura mínima por turno e função (editada no Painel)'],
  ['ESCALA_PEDIDOS', '[]', 'Pedidos dos supervisores para liberar a alteração da escala fora da janela'],
  ['ESCALA_LIBERACOES', '{}', 'Colaboradores liberados pelo administrador/DP para alterar a escala fora da janela (por matrícula, com data final)'],
  ['PRAZO_DIA_MES', '', 'Todo mês, até este dia, as escalas do mês seguinte devem estar liberadas ao DP (1 a 28; vazio = sem prazo mensal)'],
  ['LIMITE_SEMANAL_TRANSICAO', '42', 'Horas semanais máximas na transição'],
  ['DIARIO_MAX_TRANSICAO', '10:24', 'Jornada diária máxima na transição (hh:mm)'],
  ['DIARIO_MAX_ENTREGA', '12:24', 'Jornada diária máxima de motoristas e ajudantes de entrega (hh:mm)'],
  ['DATA_40H', '2027-12-15', 'A partir desta data valem 40h semanais e 8h diárias (confirmar com DP/jurídico)'],
  ['LIMITE_SEMANAL_FINAL', '40', 'Horas semanais máximas após a transição'],
  ['DIARIO_MAX_FINAL', '8', 'Horas diárias máximas após a transição'],
  ['DOMINGO_FOLGA', 'S', 'Domingo é folga fixa (S/N)'],
  ['TELE_DIARIO', '7:12', 'Teleatendimento: limite por dia (NR-17, Anexo II; Portaria MTE 2.141/2026: até 7h12 com acordo ou convenção coletiva)'],
  ['INTERVALO_MINIMO', '60', 'Intervalo mínimo (minutos) para jornada acima de 6h: 60 pela CLT (art. 71) ou menos se houver acordo coletivo (mínimo 30, art. 611-A, III)'],
  ['TELE_PAUSAS', '2', 'Teleatendimento: quantidade de pausas por dia (NR-17, Anexo II)'],
  ['TELE_PAUSA_MIN', '10', 'Teleatendimento: minutos de cada pausa (contam na jornada)'],
  ['TELE_SEMANAL', '36', 'Teleatendimento: horas por semana (Portaria MTE 2.141/2026: até 36h)'],
  ['BLOQUEAR_ERRO', 'S', 'Não salva escala com erro legal (S/N)'],
  ['PADRAO_ENTRADA', '07:00', 'Horário padrão sugerido: entrada'],
  ['PADRAO_SAIDA', '16:24', 'Horário padrão sugerido: saída'],
  ['PADRAO_INTERVALO', '60', 'Horário padrão sugerido: intervalo (min)']
];

const TZ = 'America/Bahia';

/* ---------------- web app ---------------- */
/**
 * GET normal: abre a tela direto no Apps Script.
 * GET ?raw=1: devolve o HTML puro para a página do GitHub Pages (index.html do repositório).
 * POST {token, acao, dados}: API usada pela página do GitHub Pages.
 */
function doGet(e) {
  const t = HtmlService.createTemplateFromFile('Index').evaluate();
  if (e && e.parameter && e.parameter.raw) return ContentService.createTextOutput(t.getContent()).setMimeType(ContentService.MimeType.TEXT);
  return t.setTitle('GEF - Gestão de Férias e Escala').setFaviconUrl('https://revalle-logistica.github.io/gef/favicon-32.png').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
function doPost(e) {
  let r;
  try {
    const b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    r = api(b.token, b.acao, b.dados);
  } catch (err) { r = { ok: false, erro: 'Requisição inválida.' }; }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}
function include(nome) { return HtmlService.createHtmlOutputFromFile(nome).getContent(); }
/** Envia as regras de Regras.gs para o navegador (mesma validação nos dois lados). */
function regrasFonte() {
  return 'var DIAS_SEMANA=' + JSON.stringify(DIAS_SEMANA) + ';var DIAS_CURTO=' + JSON.stringify(DIAS_CURTO) +
    ';var VISOES=' + JSON.stringify(VISOES) + ';var PREFIXO_DEPTO=' + JSON.stringify(PREFIXO_DEPTO) + ';var TURNOS_ORDEM=' + JSON.stringify(TURNOS_ORDEM) + ';var ORDEM_SEMANA=' + JSON.stringify(ORDEM_SEMANA) + ';var MESES_NOME=' + JSON.stringify(MESES_NOME) + ';\n' +
    [inicioSemana, diaDoOffset, inicioEscala, assinaturaEscala, prontidaoColab, contaNaProntidao, nomeMesAno, prazosLiberacao, prazoAtual, situacaoLiberacao, hmParaMin, minParaHm, calcDia, minutosCfg, ehEntregaCampo, parametrosRegra, limiteFerias, bloqueiosFerias, cicloEscala, podeEditarEscala, janelaEscala, escalaPublicadaAte, horasCfgMin, validarEscala, semanaModelo, periodosDe, periodoNaData, aplicarPeriodo, normTxt, turnoTag, deptoProprio, areaDeptoProprio, areaSetor, papelEntrega, ehSede, pendenciasCadastro, visaoColaborador, codigoMatricula, isoMaisDias, diaSemanaIso, segundaDaSemana, diasDoMes, feriadoConta, diaEfetivo, semanaEfetiva, avisosSemana, validarSemanaReal, semanaConferencia, maxDomingosSeguidos, janelaDomingo, domingoDe, revezamentoDomingo, domingoNoturnoDescansa, msgsDomingo, pesquisaAtual, limpaRespostas].map(function (f) { return f.toString(); }).join('\n');
}

/** Rode uma vez no editor para criar a base e ver o link da planilha. */
function setup() { Logger.log('Base de dados: ' + ss_().getUrl()); }

/* ---------------- roteador ---------------- */
// rotas montadas na chamada (as funções ficam em outros arquivos .gs)
function rotas_() {
  return { PUBLICAS: { registrar: registrar_, login: login_, minhaEscala: minhaEscala_, responderPesquisa: responderPesquisaColab_, revendasEscala: revendasEscala_, centralFeed: centralFeed_, alertaPrazo: alertasDiarios_, ajusteInicio: ajusteInicioEscala_, diagProntidao: diagProntidao_, ajusteFeriasManuais: ajusteFeriasManuais_, abrirAnoFerias: feriasAbrirAnoAuto_ }, PRIVADAS: {
  gerarLink: { f: gerarLink_ },
  gerarLinksLote: { f: gerarLinksLote_ },
  carregar: { f: carregar_ },
  logout: { f: logout_ },
  trocarSenha: { f: trocarSenha_ },
  salvarEscala: { f: salvarEscala_ },
  salvarLote: { f: salvarLote_ },
  removerPeriodo: { f: removerPeriodo_ },
  setTele: { f: setTele_ },
  exportPdf: { f: exportPdf_ },
  usuarios: { f: usuarios_, admin: true },
  aprovarUsuario: { f: aprovarUsuario_, admin: true },
  statusUsuario: { f: statusUsuario_, admin: true },
  resetSenha: { f: resetSenha_, admin: true },
  liberarDP: { f: liberarDP_ },
  vistoDP: { f: vistoDP_, admin: true, dp: true },
  importar: { f: importar_, admin: true, dp: true },
  criarPreAdmissao: { f: criarPreAdmissao_ },
  responderPesquisaSup: { f: responderPesquisaSup_ },
  resultadosPesquisa: { f: resultadosPesquisa_, admin: true },
  vincularPre: { f: vincularPre_, admin: true, dp: true },
  removerPre: { f: removerPre_ },
  atualizarDoDP: { f: atualizarDoDP_, admin: true, dp: true },
  sincFerias: { f: function (u) { return sincFerias_(u.nome); }, admin: true, dp: true },
  feriasDados: { f: feriasDados_ },
  feriasSalvar: { f: feriasSalvar_ },
  feriasLote: { f: feriasLote_ },
  feriasAcomp: { f: feriasAcomp_ },
  feriasMigrar: { f: feriasMigrar_, admin: true },
  feriasImportarDP: { f: feriasImportarDP_, admin: true, dp: true },
  feriasAbrirAno: { f: feriasAbrirAno_, admin: true, dp: true },
  feriasSolicitar: { f: feriasSolicitar_ },
  feriasCancelarSolic: { f: feriasCancelarSolic_ },
  feriasDecidir: { f: feriasDecidir_ },
  classificar: { f: classificar_ },
  salvarPontos: { f: salvarPontos_ },
  salvarQlp: { f: salvarQlp_ },
  removerQlp: { f: removerQlp_ },
  removerColaboradores: { f: removerColaboradores_, admin: true, dp: true },
  reativarColaboradores: { f: reativarColaboradores_, admin: true, dp: true },
  salvarFerias: { f: salvarFerias_ },
  removerFerias: { f: removerFerias_ },
  salvarFeriado: { f: salvarFeriado_, admin: true },
  importarFeriados: { f: importarFeriados_, admin: true },
  importarFerias: { f: importarFerias_, admin: true, dp: true },
  salvarAjuste: { f: salvarAjuste_ },
  salvarAjustesLote: { f: salvarAjustesLote_ },
  revezamentoDomingo: { f: revezamentoDomingo_ },
  replicarSemana: { f: replicarSemana_ },
  liberarEdicao: { f: liberarEdicao_, admin: true, dp: true },
  pedirLiberacao: { f: pedirLiberacao_ },
  confirmarCiclo: { f: confirmarCiclo_ },
  salvarCobertura: { f: salvarCobertura_ },
  historicoColab: { f: historicoColab_ },
  decidirLiberacao: { f: decidirLiberacao_, admin: true, dp: true },
  removerFeriado: { f: removerFeriado_, admin: true },
  converterPlanilha: { f: converterPlanilha_, admin: true, dp: true },
  salvarConfig: { f: salvarConfig_, admin: true, dp: true },
  cobrarSupervisor: { f: cobrarSupervisor_, admin: true, dp: true },
  propor: { f: propor_ },
  cancelarProposta: { f: cancelarProposta_ },
  decidirProposta: { f: decidirProposta_ }
  } };
}

function api(token, acao, dados) {
  try {
    if (acao === '__enviarEmail' && typeof enviarEmailFila_ === 'function') return enviarEmailFila_(dados || {});
    if (typeof desvio_ === 'function') { const dv = desvio_(token, acao, dados); if (dv) return dv; }
    dados = dados || {};
    const R = rotas_(), PUBLICAS = R.PUBLICAS, PRIVADAS = R.PRIVADAS;
    if (PUBLICAS[acao]) return { ok: true, data: PUBLICAS[acao](dados) };
    const u = usuarioDaSessao_(token);
    if (!u) return { ok: false, sessao: true, erro: 'Sua sessão expirou. Entre novamente.' };
    u._token = token;
    const a = PRIVADAS[acao];
    if (!a) throw new Error('Ação inválida.');
    if (a.admin && u.perfil !== 'ADMIN' && !(a.dp && u.perfil === 'DP')) throw new Error('Somente o administrador pode fazer isso.');
    if (u.perfil === 'DP' && SO_ADMIN_SUP_[acao]) throw new Error('O perfil DP só consulta escalas e férias (não altera).');
    if (u.perfil === 'LEITURA' && !LEITURA_OK_[acao]) throw new Error('O perfil Leitura só consulta (não altera). Peça outro perfil no Painel Logística.');
    if (u.perfil === 'ANALISTA' && !ANALISTA_OK_[acao]) throw new Error('O perfil Assistente / Analista só consulta e propõe alterações ao supervisor.');
    return { ok: true, data: a.f(u, dados) };
  } catch (e) {
    return { ok: false, erro: e && e.message ? e.message : String(e) };
  }
}

/* ---------------- base de dados (planilha) ---------------- */
let SS_CACHE = null;
function ss_() {
  if (SS_CACHE) return SS_CACHE;
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('DB_ID');
  if (id) {
    let s = null;
    try { s = SpreadsheetApp.openById(id); } catch (e) { s = null; /* base apagada: recria abaixo */ }
    if (s) {
      SS_CACHE = s;
      // a estrutura só é conferida quando muda (versão nova do código), não a cada chamada
      const ver = JSON.stringify([ABAS, CFG_PADRAO.map(function (c) { return c[0]; })]);
      if (props.getProperty('DB_VER') !== ver) { prepararBase_(s); props.setProperty('DB_VER', ver); }
      return s;
    }
  }
  SS_CACHE = SpreadsheetApp.create('Escala 5x2 – Base do sistema');
  props.setProperty('DB_ID', SS_CACHE.getId());
  prepararBase_(SS_CACHE);
  return SS_CACHE;
}
function prepararBase_(s) {
  Object.keys(ABAS).forEach(function (n) {
    let sh = s.getSheetByName(n);
    if (!sh) {
      sh = s.insertSheet(n);
      sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).setNumberFormat('@');
      sh.getRange(1, 1, 1, ABAS[n].length).setValues([ABAS[n]]).setFontWeight('bold').setBackground('#0b2a6b').setFontColor('#ffffff');
      sh.setFrozenRows(1);
    } else if (sh.getLastColumn() < ABAS[n].length) {
      sh.getRange(1, 1, sh.getMaxRows(), ABAS[n].length).setNumberFormat('@');
      sh.getRange(1, 1, 1, ABAS[n].length).setValues([ABAS[n]]).setFontWeight('bold').setBackground('#0b2a6b').setFontColor('#ffffff');
    }
  });
  ['Sheet1', 'Página1', 'Planilha1'].forEach(function (n) { const d = s.getSheetByName(n); if (d && s.getSheets().length > 1) s.deleteSheet(d); });
  const c = s.getSheetByName('Config');
  const tem = c.getLastRow() > 1 ? c.getRange(2, 1, c.getLastRow() - 1, 1).getDisplayValues().map(function (r) { return r[0]; }) : [];
  const faltam = CFG_PADRAO.filter(function (x) { return tem.indexOf(x[0]) < 0; });
  if (faltam.length) c.getRange(c.getLastRow() + 1, 1, faltam.length, 3).setNumberFormat('@').setValues(faltam);
  // uma vez: máximo diário da transição passou de 10h para 10h24
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('MIG_1024')) {
    const lin = c.getRange(2, 1, Math.max(1, c.getLastRow() - 1), 2).getDisplayValues();
    lin.forEach(function (r, i) { if (r[0] === 'DIARIO_MAX_TRANSICAO' && String(r[1]).trim() === '10') c.getRange(i + 2, 2).setNumberFormat('@').setValue('10:24'); });
    props.setProperty('MIG_1024', '1');
  }
}
function aba_(n) { return ss_().getSheetByName(n); }
function ler_(n) {
  const sh = aba_(n), h = ABAS[n], lr = sh.getLastRow();
  if (lr < 2) return [];
  return sh.getRange(2, 1, lr - 1, h.length).getDisplayValues().map(function (r, i) {
    const o = { _row: i + 2 };
    h.forEach(function (k, j) { o[k] = r[j]; });
    return o;
  });
}
function linha_(n, o) { return ABAS[n].map(function (k) { return o[k] == null ? '' : String(o[k]); }); }
function gravarTudo_(n, objs) {
  const sh = aba_(n), h = ABAS[n], lr = sh.getLastRow();
  if (lr > 1) sh.getRange(2, 1, lr - 1, h.length).clearContent();
  if (!objs.length) return;
  sh.getRange(2, 1, objs.length, h.length).setNumberFormat('@').setValues(objs.map(function (o) { return linha_(n, o); }));
}
function gravarLinha_(n, o) {
  const sh = aba_(n);
  const row = o._row || sh.getLastRow() + 1;
  sh.getRange(row, 1, 1, ABAS[n].length).setNumberFormat('@').setValues([linha_(n, o)]);
  o._row = row;
}
function log_(u, mat, acao, det) {
  const sh = aba_('Historico');
  sh.getRange(sh.getLastRow() + 1, 1, 1, 5).setNumberFormat('@').setValues([[agora_(), u ? u.login : '', mat || '', acao, det || '']]);
}
function agora_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'); }
function cfg_() {
  const o = {};
  ler_('Config').forEach(function (r) { o[r.chave] = r.valor; });
  CFG_PADRAO.forEach(function (c) { if (o[c[0]] === undefined || o[c[0]] === '') o[c[0]] = c[1]; });
  return o;
}
function comLock_(fn) {
  const l = LockService.getScriptLock();
  l.waitLock(25000);
  try { return fn(); } finally { l.releaseLock(); }
}
function lista_(s) { return String(s || '').split(',').map(function (x) { return x.trim(); }).filter(String); }
function uniq_(a) { return Array.from(new Set(a.filter(String))).sort(); }
/** Administrador vê todos; supervisor vê só os colaboradores vinculados a ele na tela Cadastro. */
/** Administrador e DP veem todos os colaboradores. */
/** Perfil Leitura (dado pelo Painel a quem tem conta): só consulta, nas revendas liberadas. */
var LEITURA_OK_ = { historicoColab: 1, carregar: 1, logout: 1, trocarSenha: 1, exportPdf: 1, feriasDados: 1 };
function veTudo_(u) { return u.perfil === 'ADMIN' || u.perfil === 'DP'; }
/** Ações de escala/férias/QLP que o DP não faz (ele só consulta). */
var SO_ADMIN_SUP_ = { criarPreAdmissao: 1, removerPre: 1, confirmarCiclo: 1, liberarDP: 1, salvarEscala: 1, salvarLote: 1, removerPeriodo: 1, setTele: 1, gerarLinksLote: 1, salvarAjuste: 1, salvarAjustesLote: 1, revezamentoDomingo: 1, replicarSemana: 1, salvarQlp: 1, removerQlp: 1, salvarPontos: 1, salvarFerias: 1, removerFerias: 1, feriasSalvar: 1, feriasLote: 1, feriasAcomp: 1, feriasMigrar: 1 };
function podeVer_(u, c) {
  if (veTudo_(u)) return true;
  if (u.perfil === 'ANALISTA' || u.perfil === 'LEITURA') {
    const rv = lista_(u.revendas), dp = lista_(u.setores);
    return (rv.indexOf('*') >= 0 || rv.indexOf(c.revenda) >= 0) && (dp.indexOf('*') >= 0 || dp.indexOf(departamentoChave(c)) >= 0);
  }
  return !!c.supervisor && c.supervisor === u.id;
}
function parse_(s, def) { try { return s ? JSON.parse(s) : def; } catch (e) { return def; } }

/** Escalas de cada pessoa com todos os períodos; os campos de cima são do período que vale em ref (ou o mais próximo). */
function escalaObj_(rows, ref) {
  if (!rows || !rows.length) return null;
  const ps = rows.map(function (e) { return { vigencia: e.vigencia, ate: e.ate || '', dias: parse_(e.dias, []), por: e.atualizadoPor, em: e.atualizadoEm }; })
    .sort(function (a, b) { return a.vigencia < b.vigencia ? -1 : 1; });
  const o = { periodos: ps };
  const p = periodoNaData(o, ref) || ps.filter(function (x) { return x.vigencia > ref; })[0] || ps[ps.length - 1];
  return { vigencia: p.vigencia, ate: p.ate, dias: p.dias, por: p.por, em: p.em, atualizadoPor: p.por, atualizadoEm: p.em, periodos: ps };
}
/** O DP só enxerga a escala que foi liberada (a versão enviada); os demais veem a atual. */
function escalasParaUsuario_(u, ref) {
  const atual = escalasPorMatricula_(ref);
  if (!u || u.perfil !== 'DP') return atual;
  ref = ref || Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const out = {};
  ler_('LiberacoesDP').forEach(function (l) {
    if (!l.assinatura) return;
    const ps = parse_(l.escala, null);
    out[l.matricula] = ps && ps.length ? escalaObj_(ps.map(function (p) { return { vigencia: p.vigencia, ate: p.ate || '', dias: JSON.stringify(p.dias || []), atualizadoPor: p.por, atualizadoEm: p.em }; }), ref) : (atual[l.matricula] || null);
  });
  return out;
}
function escalasPorMatricula_(ref) {
  const g = {}, out = {};
  ler_('Escalas').forEach(function (e) { (g[e.matricula] = g[e.matricula] || []).push(e); });
  ref = ref || Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  Object.keys(g).forEach(function (m) { out[m] = escalaObj_(g[m], ref); });
  return out;
}

/* ---------------- carga inicial da tela ---------------- */
function carregar_(u) {
  const cfg = cfg_();
  const esc = escalasParaUsuario_(u);
  const todos = ler_('Colaboradores').filter(function (c) { return c.ativo !== 'N'; });
  const cols = todos.filter(function (c) { return podeVer_(u, c); }).map(function (c) {
    const e = esc[c.matricula];
    return {
      matricula: c.matricula, nome: c.nome, funcao: c.funcao, revenda: c.revenda, setor: c.setor,
      lotacao: c.lotacao, turno: c.turno, tipoMot: c.tipoMot, supervisor: c.supervisor, departamento: c.departamento, sexo: c.sexo || '', pre: c.preAdmissao === 'S', cpf: c.preAdmissao === 'S' ? (veTudo_(u) ? fmtCpf_(c.cpf) : mascaraCpf_(c.cpf)) : '',
      situacao: c.situacao, admissao: c.admissao, tele: c.teleatendimento === 'S',
      escala: e || null
    };
  });
  const vis = {}; cols.forEach(function (c) { vis[c.matricula] = true; });
  const comLink = {}; ler_('Links').forEach(function (l) { if (l.ativo === 'S' && vis[l.matricula]) comLink[l.matricula] = { token: l.token, criadoEm: l.criadoEm, criadoPor: l.criadoPor, acessos: +l.acessos || 0, ultimoAcesso: l.ultimoAcesso }; });
  cols.forEach(function (c) { c.link = comLink[c.matricula] || null; c.temLink = !!c.link; });
  const libs = {}; ler_('LiberacoesDP').forEach(function (l) { if (vis[l.matricula]) libs[l.matricula] = { assinatura: l.assinatura, por: l.liberadoPor, em: l.liberadoEm, visto: l.vistoAssinatura, vistoPor: l.vistoPor, vistoEm: l.vistoEm }; });
  cols.forEach(function (c) { c.lib = libs[c.matricula] || null; });
  if (u.perfil === 'DP') {
    const pa = prazoAtual(cfg, Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'));
    const real = escalasPorMatricula_(), ini = pa ? pa.ref : inicioEscala(cfg), porMat = {};
    todos.forEach(function (c) { porMat[c.matricula] = c; });
    cols.forEach(function (c) {
      const l = c.lib, o = porMat[c.matricula] || {};
      c.prt = prontidaoColab(real[c.matricula] || null, l ? { assinatura: l.assinatura, visto: l.visto } : null, ini, { tele: o.teleatendimento === 'S', cfg: cfg, entrega: ehEntregaCampo(o) });
    });
  }
  const ferias = ler_('Ferias').filter(function (f) { return vis[f.matricula]; }).map(function (f) { return { id: f.id, matricula: f.matricula, inicio: f.inicio, fim: f.fim, obs: f.obs }; });
  const feriados = ler_('Feriados').map(function (f) { return { id: f.id, revenda: f.revenda, data: f.data, descricao: f.descricao, tipo: f.tipo, validacao: f.validacao, contaAlerta: f.contaAlerta || 'S', obs: f.obs, origem: f.origem }; });
  const desde = Utilities.formatDate(new Date(Date.now() - 120 * 864e5), TZ, 'yyyy-MM-dd');
  const ajustes = ler_('Ajustes').filter(function (a) { return vis[a.matricula] && a.data >= desde; }).map(function (a) { return { matricula: a.matricula, data: a.data, tipo: a.tipo, ent: a.ent, sai: a.sai, int: +a.int || 0 }; });
  const revsU = uniq_(cols.map(function (c) { return c.revenda; }));
  const qlp = ler_('QLP').filter(function (q) { return veTudo_(u) || revsU.indexOf(q.revenda) >= 0; }).map(qlpPublico_);
  const cfgP = Object.assign({}, cfg); delete cfgP.ESCALA_PEDIDOS;
  const r = { usuario: publico_(u), cfg: cfgP, pedidosLib: pedidosVisiveis_(u, cfg), colaboradores: cols, ferias: ferias, feriados: feriados, ajustes: ajustes, qlp: qlp, propostas: propostasDoUsuario_(u, vis), pesquisa: u.perfil === 'SUPERVISOR' ? statusPesquisa_('U:' + u.id) : null };
  if (u.perfil === 'ANALISTA') { const ids = {}; cols.forEach(function (c) { if (c.supervisor) ids[c.supervisor] = 1; }); r.supervisores = ler_('Usuarios').filter(function (x) { return ids[x.id]; }).map(function (x) { return { id: x.id, nome: x.nome, perfil: x.perfil, revendas: [] }; }); }
  if (veTudo_(u)) {
    r.sincFerias = parse_(PropertiesService.getScriptProperties().getProperty('FERIAS_SINC'), null);
    r.pendentes = ler_('Usuarios').filter(function (x) { return x.status === 'PENDENTE'; }).length;
    r.todasRevendas = uniq_(todos.map(function (c) { return c.revenda; }));
    r.todosSetores = uniq_(todos.map(function (c) { return c.setor; }));
    r.supervisores = ler_('Usuarios').filter(function (x) { return x.status === 'ATIVO'; })
      .map(function (x) { return { id: x.id, nome: x.nome, perfil: x.perfil, revendas: lista_(x.revendas), telefone: x.telefone || '' }; })
      .sort(function (a, b) { return a.nome.localeCompare(b.nome); });
  }
  return r;
}


// ===================== Auth.gs =====================
/**
 * Acesso por login e senha próprios (sem conta Google).
 * - Qualquer pessoa cria o cadastro; ele fica PENDENTE até o administrador aprovar.
 * - O primeiro cadastro do sistema vira ADMINISTRADOR já aprovado.
 * - Senha guardada só como hash (SHA-256 com sal, repetido), nunca em texto.
 * - Sessão de 6h guardada no cache do script.
 */
const SESSAO_SEG = 6 * 60 * 60;

function hash_(senha, salt) {
  let v = salt + '|' + senha;
  for (let i = 0; i < 300; i++) {
    v = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, v + salt, Utilities.Charset.UTF_8));
  }
  return v;
}
function novoSalt_() { return Utilities.getUuid().replace(/-/g, ''); }
function normLogin_(l) { return String(l || '').trim().toLowerCase(); }
function publico_(u) {
  return { id: u.id, nome: u.nome, login: u.login, email: u.email, perfil: u.perfil, status: u.status, revendas: lista_(u.revendas), setores: lista_(u.setores), telefone: u.telefone, criadoEm: u.criadoEm, ultimoAcesso: u.ultimoAcesso };
}

function registrar_(d) {
  const nome = String(d.nome || '').trim(), senha = String(d.senha || '');
  const email = normLogin_(d.email || d.login), login = email; // o login é sempre o e-mail
  if (nome.length < 3) throw new Error('Informe seu nome completo.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Informe um e-mail válido: ele será o seu login.');
  if (senha.length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.');
  return comLock_(function () {
    const us = ler_('Usuarios');
    if (us.some(function (u) { return u.login === login; })) throw new Error('Esse e-mail já tem cadastro. Use Entrar ou peça uma nova senha ao administrador.');
    const primeiro = us.length === 0, salt = novoSalt_();
    const u = {
      id: Utilities.getUuid(), nome: nome, login: login, telefone: String(d.telefone || '').trim(), email: email,
      senhaHash: hash_(senha, salt), salt: salt,
      perfil: primeiro ? 'ADMIN' : 'SUPERVISOR', status: primeiro ? 'ATIVO' : 'PENDENTE',
      revendas: primeiro ? '*' : '', setores: primeiro ? '*' : '', criadoEm: agora_(),
      aprovadoPor: primeiro ? 'sistema' : '', aprovadoEm: primeiro ? agora_() : '', ultimoAcesso: ''
    };
    gravarLinha_('Usuarios', u);
    log_(u, '', 'cadastro', u.perfil);
    return { status: u.status, perfil: u.perfil, primeiro: primeiro };
  });
}

function login_(d) {
  const login = normLogin_(d.login), senha = String(d.senha || '');
  const cache = CacheService.getScriptCache(), kf = 'falha_' + login;
  const falhas = +(cache.get(kf) || 0);
  if (falhas >= 6) throw new Error('Muitas tentativas. Aguarde 15 minutos e tente de novo.');
  const u = ler_('Usuarios').filter(function (x) { return x.login === login; })[0];
  if (!u || hash_(senha, u.salt) !== u.senhaHash) {
    cache.put(kf, String(falhas + 1), 900);
    throw new Error('E-mail ou senha incorretos.');
  }
  cache.remove(kf);
  if (u.status === 'PENDENTE') throw new Error('Seu cadastro está aguardando a aprovação do administrador.');
  if (u.status !== 'ATIVO') throw new Error('Seu acesso está bloqueado. Fale com o administrador.');
  const token = Utilities.getUuid() + novoSalt_();
  cache.put('s_' + token, u.id, SESSAO_SEG);
  u.ultimoAcesso = agora_();
  gravarLinha_('Usuarios', u);
  return { token: token, usuario: publico_(u) };
}

function usuarioDaSessao_(token) {
  if (!token) return null;
  const cache = CacheService.getScriptCache();
  const id = cache.get('s_' + token);
  if (!id) return null;
  const u = ler_('Usuarios').filter(function (x) { return x.id === id; })[0];
  if (!u || u.status !== 'ATIVO') { cache.remove('s_' + token); return null; }
  cache.put('s_' + token, id, SESSAO_SEG); // renova a cada uso
  return u;
}

function logout_(u) { CacheService.getScriptCache().remove('s_' + u._token); return true; }

function trocarSenha_(u, d) {
  if (hash_(String(d.atual || ''), u.salt) !== u.senhaHash) throw new Error('A senha atual não confere.');
  if (String(d.nova || '').length < 6) throw new Error('A nova senha precisa ter pelo menos 6 caracteres.');
  u.salt = novoSalt_();
  u.senhaHash = hash_(String(d.nova), u.salt);
  gravarLinha_('Usuarios', u);
  log_(u, '', 'trocou senha', '');
  return true;
}

/* ---------------- administração de usuários ---------------- */
function usuarios_() {
  const ordem = { PENDENTE: 0, ATIVO: 1, BLOQUEADO: 2 };
  return ler_('Usuarios').map(publico_).sort(function (a, b) { return (ordem[a.status] - ordem[b.status]) || a.nome.localeCompare(b.nome); });
}
function achaUsuario_(id) {
  const u = ler_('Usuarios').filter(function (x) { return x.id === id; })[0];
  if (!u) throw new Error('Usuário não encontrado.');
  return u;
}
function aprovarUsuario_(adm, d) {
  throw new Error('O acesso ao GEF agora é dado no Painel Logística: logistica-revalle.vercel.app → Acessos.');
  return comLock_(function () {
    const u = achaUsuario_(d.id);
    const perfil = ['ADMIN', 'DP', 'ANALISTA'].indexOf(d.perfil) >= 0 ? d.perfil : 'SUPERVISOR';
    const rv = (d.revendas || []).map(String), dps = (d.departamentos || []).map(String);
    if ((perfil === 'SUPERVISOR' || perfil === 'ANALISTA') && !rv.length) throw new Error('Escolha ao menos uma revenda.');
    if (perfil === 'ANALISTA' && !dps.length) throw new Error('Escolha ao menos um departamento para o Assistente / Analista.');
    u.perfil = perfil;
    u.revendas = perfil === 'SUPERVISOR' || perfil === 'ANALISTA' ? rv.join(',') : '*';
    u.setores = perfil === 'ANALISTA' ? dps.join(',') : '*';
    const novo = u.status === 'PENDENTE';
    if (novo) { u.status = 'ATIVO'; u.aprovadoPor = adm.login; u.aprovadoEm = agora_(); }
    gravarLinha_('Usuarios', u);
    if (novo) u._email = avisarAprovacao_(u, adm);
    log_(adm, '', 'aprovou/editou usuário', u.login + ' · ' + u.perfil + ' · ' + u.revendas + ' · ' + u.setores);
    const r = publico_(u);
    r.emailEnviado = u._email || '';
    return r;
  });
}
/** E-mail ao supervisor quando o acesso é aprovado. Retorna o endereço usado ou '' se não enviou. */
function avisarAprovacao_(u, adm) {
  if (!u.email) return '';
  const cfg = cfg_(), link = cfg.LINK_SISTEMA, h = h_;
  const lst = s => { const a = lista_(s); return a.indexOf('*') >= 0 ? 'todas' : a.join(', '); };
  const html = '<div style="font-family:Arial,sans-serif;max-width:520px;color:#0c1a33">' +
    '<div style="background:#0b2a6b;color:#fff;padding:16px 20px;border-radius:12px 12px 0 0"><b style="font-size:18px">GEF - Gestão de Férias e Escala · ' + h(cfg.EMPRESA) + '</b></div>' +
    '<div style="border:1px solid #dbe2ee;border-top:0;border-radius:0 0 12px 12px;padding:20px">' +
    '<p>Olá, <b>' + h(u.nome.split(' ')[0]) + '</b>!</p>' +
    '<p>Seu acesso ao sistema GEF - Gestão de Férias e Escala foi <b style="color:#0f7b4a">aprovado</b>' + (adm && adm.nome ? ' por ' + h(adm.nome) : '') + '.</p>' +
    '<p style="background:#eef2f9;border-radius:8px;padding:10px 12px;font-size:14px">Login: <b>' + h(u.login) + '</b><br>' +
    (u.perfil === 'ADMIN' ? 'Perfil: <b>Administrador</b>' : u.perfil === 'DP' ? 'Perfil: <b>DP</b> (relatórios de férias e escalas, importação do DP, supervisor dos novatos e desligamentos)' : 'Revenda: <b>' + h(lst(u.revendas)) + '</b><br>Você vai ver os colaboradores vinculados a você.') + '</p>' +
    '<p style="text-align:center;margin:22px 0"><a href="' + h(link) + '" style="background:#1446c8;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold">Abrir o sistema</a></p>' +
    '<p style="font-size:12px;color:#44526b">Use a senha que você criou no cadastro. Se esqueceu, peça uma nova ao administrador.</p></div></div>';
  try {
    MailApp.sendEmail({ to: u.email, subject: 'Seu acesso ao GEF - Gestão de Férias e Escala foi aprovado', htmlBody: html, name: 'GEF · ' + cfg.EMPRESA });
    log_(adm, '', 'e-mail de aprovação', u.email);
    return u.email;
  } catch (e) {
    log_(adm, '', 'falha no e-mail de aprovação', u.email + ' · ' + e.message);
    return '';
  }
}
function statusUsuario_(adm, d) {
  throw new Error('O acesso ao GEF agora é dado no Painel Logística: logistica-revalle.vercel.app → Acessos.');
  if (d.id === adm.id) throw new Error('Você não pode bloquear o próprio acesso.');
  const u = achaUsuario_(d.id);
  if (['ATIVO', 'BLOQUEADO'].indexOf(d.status) < 0) throw new Error('Status inválido.');
  u.status = d.status;
  gravarLinha_('Usuarios', u);
  log_(adm, '', d.status === 'BLOQUEADO' ? 'bloqueou usuário' : 'reativou usuário', u.login);
  return publico_(u);
}
function resetSenha_(adm, d) {
  const u = achaUsuario_(d.id);
  const temp = String(Math.floor(100000 + Math.random() * 900000));
  u.salt = novoSalt_();
  u.senhaHash = hash_(temp, u.salt);
  gravarLinha_('Usuarios', u);
  log_(adm, '', 'redefiniu senha', u.login);
  return { login: u.login, senhaTemporaria: temp };
}


// ===================== Escalas.gs =====================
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


// ===================== Ferias.gs =====================
/**
 * Gestão de Férias: programação das férias por período aquisitivo, dentro da Gestão.
 *
 * Cada linha da aba FeriasPeriodos é um período aquisitivo de um empregado (chave: sigla-código-início aquisitivo).
 * Os períodos de TODOS os empregados ficam guardados; a tela só mostra os de quem está ativo na Gestão
 * (departamento ativado em Regras > Departamentos). Ao ativar um departamento, os períodos já aparecem.
 *
 * Plano e sugestão: JSON [{ini:'AAAA-MM-DD', dias:N}, ...] (até 2 períodos de gozo).
 * Férias confirmadas viram linhas na aba Ferias (id "PF|<período>|<n>") e entram nas escalas.
 */
const ORIGEM_PF = 'Programação de férias';

function pfLista_() { return ler_('FeriasPeriodos'); }
function pfChaveCol_(rev, cod) { return rev + '|' + String(cod).replace(/^0+/, ''); }
/** Colaboradores ativos da Gestão por revenda|código. */
function pfColsMapa_() {
  const m = {};
  ler_('Colaboradores').forEach(function (c) { if (c.ativo !== 'N') m[pfChaveCol_(c.revenda, codigoMatricula(c.matricula))] = c; });
  return m;
}
function pfPlano_(p) { const pl = parse_(p.plano, null); return pl === null || p.plano === '' ? parse_(p.sugestao, []) : pl; }
function pfVolume_() { return parse_(cfg_().VOLUME_FERIAS, {}); }

/** Dados da tela de férias: só os períodos de colaboradores que o usuário vê. */
function feriasDados_(u) {
  const cols = pfColsMapa_(), out = [], aguardando = {};
  pfLista_().forEach(function (p) {
    const c = cols[pfChaveCol_(p.revenda, p.codigo)];
    if (!c) { if (veTudo_(u) && p.origem !== 'gozado') { const k = p.revenda + ' · ' + (p.setorF || p.depto || 'Sem setor'); aguardando[k] = (aguardando[k] || 0) + 1; } return; }
    if (!podeVer_(u, c)) return;
    out.push({
      id: p.id, matricula: c.matricula, revenda: p.revenda, codigo: p.codigo, setorF: p.setorF, grupo: p.grupo, cargo: p.cargo,
      ativoDP: p.ativoDP, situacao: p.situacao, local: p.local, iniAq: p.iniAq, fimAq: p.fimAq, prazo: p.prazo,
      saldo: +p.saldo || 0, origem: p.origem, ano: p.ano, sugestao: parse_(p.sugestao, []), plano: p.plano === '' ? null : parse_(p.plano, null),
      conf: p.conf === 'S', por: p.por, em: p.em, acomp: parse_(p.acomp, null), ajuste: p.ajuste
    });
  });
  const anos = uniq_(pfLista_().map(function (p) { return p.ano; })), vis = {}; out.forEach(function (p) { vis[p.id] = 1; });
  const cfg = cfg_(), solic = ler_('FeriasSolic').filter(function (s) { return vis[s.periodo] && (s.status === 'PENDENTE' || s.decididoEm >= isoMaisDias(hoje_(), -30)); })
    .map(function (s) { return { id: s.id, periodo: s.periodo, matricula: s.matricula, nome: s.nome, de: parse_(s.de, []), para: parse_(s.para, []), motivo: s.motivo, chamado: s.chamado, status: s.status, pedidoPor: s.pedidoPor, pedidoEm: s.pedidoEm, decididoPor: s.decididoPor, decididoEm: s.decididoEm, obsDecisao: s.obsDecisao }; });
  return { trava: { desde: cfg.FERIAS_TRAVA || '', antecedencia: +cfg.FERIAS_ANTECEDENCIA || 45, ativa: !!cfg.FERIAS_TRAVA && hoje_() >= cfg.FERIAS_TRAVA }, solicitacoes: solic, periodos: out, volume: pfVolume_(), anos: anos, aguardando: aguardando, migracao: parse_(PropertiesService.getScriptProperties().getProperty('FERIAS_MIGRACAO'), null) };
}

function pfAcha_(u, id, lst) {
  const p = (lst || pfLista_()).filter(function (x) { return x.id === String(id); })[0];
  if (!p) throw new Error('Período de férias não encontrado.');
  const c = pfColsMapa_()[pfChaveCol_(p.revenda, p.codigo)];
  if (!c) throw new Error('Este colaborador não está ativo na Gestão.');
  if (!podeVer_(u, c)) throw new Error('Você não tem acesso a este colaborador.');
  return { p: p, c: c };
}
function pfPlanoLimpo_(pl) {
  if (pl === null || pl === undefined) return null;
  if (!Array.isArray(pl) || pl.length > 2) throw new Error('Programação inválida.');
  return pl.map(function (x) {
    const ini = dataOk_(x.ini, 'início'), dias = parseInt(x.dias, 10);
    if (!(dias >= 1 && dias <= 30)) throw new Error('Quantidade de dias inválida.');
    return { ini: ini, dias: dias };
  }).sort(function (a, b) { return a.ini < b.ini ? -1 : 1; });
}
/** Reescreve na aba Ferias (usada pelas escalas) as férias confirmadas destes períodos. */
function pfEntradas_(periodos, cols) {
  cols = cols || pfColsMapa_();
  const ids = {}; periodos.forEach(function (p) { ids[p.id] = true; });
  const quando = agora_();
  let lst = ler_('Ferias').filter(function (f) { const m = String(f.id).match(/^PF\|(.+)\|\d+$/); return !(m && ids[m[1]]); });
  periodos.forEach(function (p) {
    if (p.conf !== 'S' || p.origem === 'gozado') return;
    const c = cols[pfChaveCol_(p.revenda, p.codigo)]; if (!c) return;
    pfPlano_(p).forEach(function (x, k) {
      lst.push({ id: 'PF|' + p.id + '|' + k, matricula: c.matricula, inicio: x.ini, fim: isoMaisDias(x.ini, x.dias - 1), obs: ORIGEM_PF + (p.por ? ' · confirmada por ' + p.por : ''), criadoPor: ORIGEM_PF, criadoEm: quando });
    });
  });
  gravarTudo_('Ferias', lst);
}

/** Salvar um período: plano (null = volta à sugestão), confirmar/desconfirmar. */
function feriasSalvar_(u, d) {
  return comLock_(function () {
    const lst = pfLista_(), a = pfAcha_(u, d.id, lst), p = a.p;
    const tv = pfTrava_(u, p); if (tv) throw new Error(tv);
    if (d.reset) { p.plano = ''; p.conf = 'N'; }
    else {
      if (d.plano !== undefined) {
        const pl = pfPlanoLimpo_(d.plano);
        if (pl && !pl.length && String(p.prazo) <= p.ano + '-12-31') throw new Error('Não dá para deixar sem férias: o prazo (' + String(p.prazo).split('-').reverse().join('/') + ') vence em ' + p.ano + '.');
        p.plano = pl === null ? '' : JSON.stringify(pl);
      }
      if (d.conf !== undefined) p.conf = d.conf ? 'S' : 'N';
      if (d.saldo !== undefined) {
        if (u.perfil !== 'ADMIN') throw new Error('Só o administrador corrige o saldo de férias.');
        const s = Math.round(+d.saldo);
        if (!(s >= 0 && s <= 30)) throw new Error('Saldo deve ser de 0 a 30 dias.');
        p.saldo = String(s);
      }
    }
    p.por = u.nome; p.em = agora_(); p.editadoGestao = 'S';
    gravarLinha_('FeriasPeriodos', p);
    pfEntradas_([p]);
    log_(u, a.c.matricula, d.reset ? 'férias: voltou à sugestão' : 'férias: ' + (p.conf === 'S' ? 'confirmou' : 'ajustou'), p.plano || p.sugestao);
    return feriasUm_(p, a.c);
  });
}
function feriasUm_(p, c) {
  return { id: p.id, matricula: c.matricula, plano: p.plano === '' ? null : parse_(p.plano, null), conf: p.conf === 'S', por: p.por, em: p.em, acomp: parse_(p.acomp, null), saldo: +p.saldo || 0 };
}
/** Confirmar vários de uma vez, como estão. */
function feriasLote_(u, d) {
  const ids = d.ids || [];
  if (!ids.length) throw new Error('Nada selecionado.');
  return comLock_(function () {
    const lst = pfLista_(), cols = pfColsMapa_(), feitos = [], quando = agora_();
    lst.forEach(function (p) {
      if (ids.indexOf(p.id) < 0) return;
      const c = cols[pfChaveCol_(p.revenda, p.codigo)];
      if (!c || !podeVer_(u, c) || !pfPlano_(p).length) return;
      p.conf = 'S'; p.por = u.nome; p.em = quando; p.editadoGestao = 'S'; feitos.push(p);
    });
    if (feitos.length) { gravarTudo_('FeriasPeriodos', lst); pfEntradas_(feitos, cols); }
    log_(u, '', 'férias: confirmou em lote', String(feitos.length));
    return feitos.map(function (p) { return feriasUm_(p, cols[pfChaveCol_(p.revenda, p.codigo)]); });
  });
}
/** Acompanhamento: o que aconteceu com a férias planejada (saiu, trocou, desligado, afastado). */
function feriasAcomp_(u, d) {
  return comLock_(function () {
    const a = pfAcha_(u, d.id), p = a.p, s = String(d.s || ''), obs = String(d.obs || '').trim().slice(0, 200);
    if (['', 'ferias', 'trocou', 'deslig', 'afast'].indexOf(s) < 0) throw new Error('Situação inválida.');
    p.acomp = s || obs ? JSON.stringify({ s: s, obs: obs }) : ''; p.acompPor = u.nome; p.acompEm = agora_();
    gravarLinha_('FeriasPeriodos', p);
    return feriasUm_(p, a.c);
  });
}

/* ---------- migração do sistema anterior (Férias 2027) ---------- */
/**
 * Traz do sistema anterior todos os períodos (559 empregados), as confirmações, os ajustes, o acompanhamento,
 * os feriados e o volume. Pode rodar de novo: atualiza só o que ainda não foi mexido na Gestão.
 * Desliga a sincronização de hora em hora (a Gestão passa a ser a dona das férias).
 */
function feriasMigrar_(u) {
  const cfg = cfg_(), urlSis = String(cfg.FERIAS_SISTEMA_URL || '').trim(), urlApi = String(cfg.FERIAS_API_URL || '').trim();
  if (!urlSis || !urlApi) throw new Error('Informe os endereços do sistema anterior em Regras > Parâmetros.');
  const html = UrlFetchApp.fetch(urlSis, { muteHttpExceptions: true }).getContentText();
  const mb = html.match(/<script[^>]*id=["']base["'][^>]*>([\s\S]*?)<\/script>/);
  if (!mb) throw new Error('Não encontrei a base no sistema anterior.');
  const BASE = JSON.parse(mb[1]);
  const EDITS = JSON.parse(UrlFetchApp.fetch(urlApi + (urlApi.indexOf('?') < 0 ? '?' : '&') + 'api=get&t=' + Date.now(), { muteHttpExceptions: true }).getContentText() || '{}');
  const ano = anoDoSistema_(html), dim = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const dois = function (n) { return String(n).padStart(2, '0'); };
  const pIso = function (pl) { return (pl || []).filter(function (x) { return x && x.m && x.dias; }).map(function (x) { return { ini: ano + '-' + dois(x.m) + '-' + dois(Math.min(x.d || 1, dim[x.m - 1])), dias: +x.dias }; }); };
  const ORIG = { '2026': 'ref', sem_ref: 'sem_ref', '2028': 'opc', gozado: 'gozado' };
  // feriados por unidade (os da Gestão + os do sistema anterior) para ajustar as sugestões como o sistema anterior fazia na tela
  const FER = {}; ler_('Feriados').forEach(function (f) { if (f.contaAlerta === 'N') return; (FER[f.revenda] = FER[f.revenda] || {})[f.data] = f.descricao; });
  (BASE.units || []).forEach(function (un) { const F = (BASE.fer || {})[un.sig] || {}; FER[un.nome] = FER[un.nome] || {}; Object.keys(F).forEach(function (d) { if (!FER[un.nome][d]) FER[un.nome][d] = F[d]; }); });
  const ajusta = function (pl, rev, fimAq) {
    return pl.map(function (x) {
      let ini = diaBomPerto_(x.ini, FER[rev] || {});
      if (ini <= fimAq) { const t = inicioBom_(isoMaisDias(fimAq, 1), FER[rev] || {}); if (t.slice(0, 4) === ano) ini = t; }
      return { ini: ini, dias: x.dias };
    });
  };
  return comLock_(function () {
    const lst = pfLista_(), porId = {}, quando = agora_(), res = { novos: 0, atualizados: 0, preservados: 0, confirmadas: 0, feriados: 0, ano: ano };
    lst.forEach(function (p) { porId[p.id] = p; });
    (BASE.units || []).forEach(function (un) {
      const emp = {}; (un.emps || []).forEach(function (e) { emp[e.cod] = e; });
      (un.rows || []).forEach(function (r) {
        const e = emp[r.cod] || {}, id = un.sig + '-' + r.cod + '-' + r.ini_aq, E = EDITS[r.id] || {}, AC = EDITS['ac:' + r.id], LOC = EDITS['loc:' + un.sig + r.cod];
        let p = porId[id];
        if (p && p.editadoGestao === 'S') { res.preservados++; return; }
        const novo = !p;
        if (novo) { p = { id: id }; lst.push(p); porId[id] = p; }
        Object.assign(p, {
          revenda: un.nome, sig: un.sig, codigo: String(r.cod), nome: e.nome || '', depto: e.f || '', setorF: e.f || '', grupo: e.g || '', cargo: e.cargo || '',
          admissao: e.adm || '', ativoDP: e.ativo === false ? 'N' : 'S', situacao: e.sit || '', local: (LOC && typeof LOC.p === 'string') ? LOC.p : (e.pa || ''), turno: e.tu || '',
          iniAq: r.ini_aq, fimAq: r.fim_aq, prazo: r.prazo, direito: '30', abono: '', gozados: String(r.taken26 || ''), saldo: String(r.saldo), origem: ORIG[r.o] || r.o, ano: ano,
          sugestao: JSON.stringify(ajusta(pIso(r.p), un.nome, r.fim_aq)), plano: E.p !== undefined ? JSON.stringify(pIso(E.p)) : '', conf: E.c ? 'S' : 'N', por: E.por || '', em: E.em || '',
          acomp: AC && AC.p && typeof AC.p === 'object' ? JSON.stringify(AC.p) : '', acompPor: AC ? AC.por || '' : '', acompEm: AC ? AC.em || '' : '',
          fonte: 'sistema anterior', editadoGestao: ''
        });
        if (p.conf === 'S') res.confirmadas++;
        novo ? res.novos++ : res.atualizados++;
      });
    });
    gravarTudo_('FeriasPeriodos', lst);
    // feriados que o sistema anterior tinha e a Gestão ainda não
    const fer = ler_('Feriados'), tem = {}; fer.forEach(function (f) { tem[f.revenda + '|' + f.data] = true; });
    (BASE.units || []).forEach(function (un) {
      const F = (BASE.fer || {})[un.sig] || {};
      Object.keys(F).forEach(function (iso) {
        if (tem[un.nome + '|' + iso]) return;
        fer.push({ id: Utilities.getUuid(), revenda: un.nome, data: iso, descricao: F[iso], criadoPor: 'Sistema de férias', criadoEm: quando, tipo: '', validacao: '', contaAlerta: 'S', obs: '', origem: 'sistema anterior' });
        tem[un.nome + '|' + iso] = true; res.feriados++;
      });
    });
    if (res.feriados) gravarTudo_('Feriados', fer);
    // volume OBZ (ano programado) e do ano anterior, por revenda
    const vol = pfVolume_(); vol[ano] = vol[ano] || {};
    Object.keys(BASE.vol || {}).forEach(function (rev) { const v = BASE.vol[rev]; vol[ano][rev] = { obz: v.obz, ref: v.v26 }; });
    salvaCfg_('VOLUME_FERIAS', JSON.stringify(vol));
    // férias das escalas: tira as da sincronização antiga e grava as confirmadas
    const semSinc = ler_('Ferias').filter(function (f) { return f.criadoPor !== ORIGEM_SINC; });
    gravarTudo_('Ferias', semSinc);
    pfEntradas_(lst);
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'sincFeriasAuto') ScriptApp.deleteTrigger(t); });
    res.em = quando; res.por = u.nome;
    PropertiesService.getScriptProperties().setProperty('FERIAS_MIGRACAO', JSON.stringify(res));
    log_(u, '', 'férias: migrou do sistema anterior', JSON.stringify(res));
    return res;
  });
}
function salvaCfg_(k, v) {
  const l = ler_('Config').filter(function (x) { return x.chave === k; })[0];
  if (l) { l.valor = v; gravarLinha_('Config', l); }
  else gravarLinha_('Config', { chave: k, valor: v, descricao: '' });
}

/* ---------- planilha de programação do DP (um ano novo) ---------- */
/**
 * Recebe as linhas lidas da planilha "Programação de férias" de uma unidade e cria/atualiza os períodos do ano.
 * Sugestão: o mesmo período do ano anterior (se houver), senão logo que completar o aquisitivo.
 * O que o DP já programou na planilha entra como confirmado.
 */
function feriasImportarDP_(u, d) {
  const rev = String(d.revenda || ''), ano = String(d.ano || ''), linhas = d.linhas || [];
  if (!rev || !/^20\d\d$/.test(ano)) throw new Error('Informe a unidade e o ano.');
  if (!linhas.length) throw new Error('A planilha não tem linhas.');
  const fer = {}; ler_('Feriados').forEach(function (f) { if (f.revenda === rev && f.contaAlerta !== 'N') fer[f.data] = f.descricao; });
  const sig = (Object.keys(SIGLAS_PADRAO).filter(function (k) { return SIGLAS_PADRAO[k] === rev; })[0]) || rev.slice(0, 2).toUpperCase();
  return comLock_(function () {
    const lst = pfLista_(), porId = {}, quando = agora_(), res = { novos: 0, atualizados: 0, preservados: 0 };
    lst.forEach(function (p) { porId[p.id] = p; });
    // plano do ano anterior por código (para sugerir o mesmo período)
    const ant = {}; lst.forEach(function (p) { if (p.revenda === rev && String(+p.ano + 1) === ano) { const pl = pfPlano_(p); if (pl.length) ant[p.codigo] = pl; } });
    linhas.forEach(function (l) {
      const cod = String(l.codigo).replace(/^0+/, ''), iniAq = dataOk_(l.iniAq, 'início aquisitivo'), fimAq = dataOk_(l.fimAq, 'fim aquisitivo');
      const id = sig + '-' + cod + '-' + iniAq, prazo = l.prazo ? dataOk_(l.prazo, 'prazo') : isoMaisDias(fimAq, 365);
      const direito = +l.direito || 30, abono = /^s/i.test(l.abono || ''), gozados = +l.gozados || 0;
      const saldo = Math.max(0, direito - (abono ? Math.round(direito / 3) : 0) - gozados);
      let p = porId[id];
      if (p && p.editadoGestao === 'S') { res.preservados++; return; }
      const novo = !p; if (novo) { p = { id: id }; lst.push(p); porId[id] = p; }
      const origem = saldo <= 0 ? 'gozado' : prazo > ano + '-12-31' ? 'opc' : ant[cod] ? 'ref' : 'sem_ref';
      let sug = [];
      if (origem !== 'gozado') {
        if (ant[cod]) sug = ant[cod].map(function (x) { return { ini: inicioBom_(String(+x.ini.slice(0, 4) + 1) + x.ini.slice(4), fer), dias: x.dias }; });
        else { let ini = isoMaisDias(fimAq, 1); if (ini < ano + '-01-01') ini = ano + '-01-01'; sug = [{ ini: inicioBom_(ini, fer), dias: Math.min(30, Math.max(5, saldo)) }]; }
        sug = sug.map(function (x) { return x.ini <= fimAq ? { ini: inicioBom_(isoMaisDias(fimAq, 1), fer), dias: x.dias } : x; });
      }
      const dp = [l.p1, l.p2].filter(function (x) { return x && x.ini && x.dias; }).map(function (x) { return { ini: dataOk_(x.ini, 'início'), dias: +x.dias }; });
      Object.assign(p, {
        revenda: rev, sig: sig, codigo: cod, nome: String(l.nome || p.nome || ''), depto: String(l.depto || p.depto || ''), setorF: p.setorF || String(l.depto || ''),
        admissao: l.admissao || p.admissao || '', iniAq: iniAq, fimAq: fimAq, prazo: prazo, direito: String(direito), abono: abono ? 'S' : '', gozados: String(gozados),
        saldo: String(saldo), origem: origem, ano: ano, sugestao: JSON.stringify(sug), fonte: 'planilha do DP', editadoGestao: ''
      });
      if (dp.length) { p.plano = JSON.stringify(dp); p.conf = 'S'; p.por = 'Planilha do DP'; p.em = quando; }
      else if (novo) { p.plano = ''; p.conf = 'N'; }
      novo ? res.novos++ : res.atualizados++;
    });
    gravarTudo_('FeriasPeriodos', lst);
    pfEntradas_(lst.filter(function (p) { return p.revenda === rev; }));
    log_(u, '', 'férias: importou planilha do DP', rev + ' ' + ano + ' ' + JSON.stringify(res));
    return res;
  });
}
/** Primeiro dia a partir de iso em que as férias podem começar (não domingo, não sex/sáb, sem feriado no dia ou nos 2 seguintes). */
function inicioBom_(iso, fer) {
  for (let k = 0; k < 20; k++) {
    const d = isoMaisDias(iso, k), w = diaSemanaIso(d);
    if (w >= 4) continue; // sexta (4), sábado (5), domingo (6): a folga é no domingo
    if (fer[d] || fer[isoMaisDias(d, 1)] || fer[isoMaisDias(d, 2)]) continue;
    return d;
  }
  return iso;
}

/** Dia mais perto (no mesmo mês) em que as férias podem começar. */
function diaBomPerto_(iso, fer) {
  const ruim = function (d) { const w = diaSemanaIso(d); return w >= 4 || !!fer[d] || !!fer[isoMaisDias(d, 1)] || !!fer[isoMaisDias(d, 2)]; };
  if (!ruim(iso)) return iso;
  for (let k = 1; k < 31; k++) for (const s of [-k, k]) { const d = isoMaisDias(iso, s); if (d.slice(0, 7) === iso.slice(0, 7) && !ruim(d)) return d; }
  return iso;
}


/**
 * Correção pontual (rota liberada uma vez pela prop AJUSTE_FERIAS_MATS = 'MAT1,MAT2' ou '*2027' = todos daquele ano):
 * férias lançadas à mão pela escala passam para o módulo Férias. Regras:
 *  - só manual (sem férias do módulo no ano): as datas manuais viram o plano confirmado do período do módulo;
 *  - manual igual/sobreposta às do módulo: a manual sai (o módulo já tem);
 *  - manual diferente das do módulo, mais de um período no ano ou mais de 2 lançamentos: não mexe, vai para conferência.
 * Devolve uma linha por colaborador para a conferência dos supervisores.
 */
function ajusteFeriasManuais_() {
  const props = PropertiesService.getScriptProperties(), arg = String(props.getProperty('AJUSTE_FERIAS_MATS') || '').trim();
  if (!arg) throw new Error('Ajuste não liberado.');
  props.deleteProperty('AJUSTE_FERIAS_MATS');
  const todosAno = /^\*\d{4}$/.test(arg) ? arg.slice(1) : '';
  return comLock_(function () {
    const cols = pfColsMapa_(), porMat = {}; Object.keys(cols).forEach(function (k) { porMat[cols[k].matricula] = k; });
    const usu = {}; ler_('Usuarios').forEach(function (x) { usu[x.id] = x.nome; });
    const colM = {}; ler_('Colaboradores').forEach(function (c) { colM[c.matricula] = c; });
    const lst = pfLista_(), fer = ler_('Ferias'), feitos = [], out = [], tirar = {};
    const dd = function (iso) { return String(iso).split('-').reverse().join('/'); };
    const dias = function (f) { return Math.round((Date.parse(f.fim) - Date.parse(f.inicio)) / 864e5) + 1; };
    let alvo = [];
    if (todosAno) {
      const vistos = {}; fer.forEach(function (f) { if (!/^PF\|/.test(String(f.id)) && f.inicio.slice(0, 4) === todosAno && porMat[f.matricula] && !vistos[f.matricula]) { vistos[f.matricula] = 1; alvo.push([f.matricula, todosAno]); } });
    } else arg.split(',').map(function (x) { return x.trim(); }).filter(String).forEach(function (m) {
      const f = fer.filter(function (x) { return x.matricula === m && !/^PF\|/.test(String(x.id)); })[0]; if (f) alvo.push([m, f.inicio.slice(0, 4)]);
    });
    alvo.forEach(function (a) {
      const m = a[0], ano = a[1], c = colM[m] || {}, chave = porMat[m];
      const man = fer.filter(function (f) { return f.matricula === m && !/^PF\|/.test(String(f.id)) && f.inicio.slice(0, 4) === ano; }).sort(function (x, y) { return x.inicio < y.inicio ? -1 : 1; });
      const pf = fer.filter(function (f) { return f.matricula === m && /^PF\|/.test(String(f.id)) && f.inicio.slice(0, 4) === ano; });
      const pers = lst.filter(function (x) { return pfChaveCol_(x.revenda, x.codigo) === chave && x.ano === ano && x.origem !== 'gozado'; });
      const lin = { matricula: m, nome: c.nome || '', supervisor: usu[c.supervisor] || '', revenda: c.revenda || '', funcao: c.funcao || '',
        lancadoPor: man.map(function (f) { return f.criadoPor; }).filter(function (v, i, arr) { return v && arr.indexOf(v) === i; }).join(', '),
        escala: man.map(function (f) { return dd(f.inicio) + ' a ' + dd(f.fim); }).join(' + '),
        modulo: pf.map(function (f) { return dd(f.inicio) + ' a ' + dd(f.fim); }).join(' + '), ficou: '', acao: '', obs: '' };
      const sobre = function (f) { return pf.some(function (g) { return g.inicio <= f.fim && f.inicio <= g.fim; }); };
      if (!pers.length) { lin.acao = 'Não mexido'; lin.obs = 'sem período deste ano no módulo Férias'; lin.ficou = lin.escala; out.push(lin); return; }
      if (pf.length) {
        if (man.every(sobre)) { man.forEach(function (f) { tirar[f.id] = 1; }); lin.acao = 'Duplicada removida'; lin.ficou = lin.modulo; lin.obs = 'a escala tinha a mesma férias lançada duas vezes; ficou a do módulo'; }
        else { lin.acao = 'Conferir'; lin.ficou = lin.modulo + ' (módulo) e ' + lin.escala + ' (escala)'; lin.obs = 'datas da escala diferentes das do módulo: dizer qual vale'; }
        out.push(lin); return;
      }
      if (pers.length > 1 || man.length > 2) { lin.acao = 'Conferir'; lin.ficou = lin.escala; lin.obs = pers.length > 1 ? 'tem ' + pers.length + ' períodos aquisitivos no ano: dizer a qual pertence' : 'mais de 2 lançamentos no ano'; out.push(lin); return; }
      const p = pers[0], pl = man.map(function (f) { return { ini: f.inicio, dias: Math.min(30, dias(f)) }; });
      const tot = pl.reduce(function (t, x) { return t + x.dias; }, 0);
      p.plano = JSON.stringify(pl); p.conf = 'S'; p.por = man[0].criadoPor || p.por; p.em = man[0].criadoEm || agora_(); p.editadoGestao = 'S';
      man.forEach(function (f) { tirar[f.id] = 1; }); feitos.push(p);
      lin.acao = 'Passada para o módulo'; lin.ficou = pl.map(function (x) { return dd(x.ini) + ' a ' + dd(isoMaisDias(x.ini, x.dias - 1)); }).join(' + ');
      const obs = []; if (man.some(function (f) { return dias(f) > 30; })) obs.push('lançamento com mais de 30 dias: ficou com 30');
      if (tot !== (+p.saldo || 30)) obs.push('total ' + tot + ' dias, saldo do período ' + (+p.saldo || 30));
      lin.obs = obs.join('; '); out.push(lin);
    });
    if (feitos.length) gravarTudo_('FeriasPeriodos', lst);
    if (Object.keys(tirar).length) gravarTudo_('Ferias', fer.filter(function (f) { return !tirar[f.id]; }));
    if (feitos.length) pfEntradas_(feitos, cols);
    log_({ nome: 'ajuste', login: 'ajuste' }, '', 'férias: escala → módulo Férias', out.length + ' colaborador(es): ' + out.map(function (l) { return l.matricula + ' ' + l.acao; }).join(' · '));
    return out;
  });
}


/**
 * Abre um ano novo na programação: para cada empregado, cria o período aquisitivo seguinte ao último que existe
 * (aquisitivo = o ano seguinte ao último; prazo com a mesma folga do último), quando ele cai no ano pedido.
 * Sugestão: os mesmos meses do plano do último período; sem plano, logo que completar o aquisitivo.
 * Ninguém sai confirmado. Se o DP importar a planilha desse ano depois, os mesmos períodos são atualizados (mesmo id).
 */
function feriasAbrirAno_(u, d) {
  const ano = String(d.ano || '');
  if (!/^20\d\d$/.test(ano)) throw new Error('Informe o ano.');
  return comLock_(function () {
    const lst = pfLista_(), porId = {}, ult = {}, quando = agora_(), fer = {}, res = { ano: ano, novos: 0, jaTinha: 0 };
    ler_('Feriados').forEach(function (f) { if (f.contaAlerta !== 'N') (fer[f.revenda] = fer[f.revenda] || {})[f.data] = f.descricao; });
    lst.forEach(function (p) { porId[p.id] = p; const k = p.revenda + '|' + p.codigo; if (!ult[k] || p.fimAq > ult[k].fimAq) ult[k] = p; });
    const anoMais = function (iso, n) { const y = +iso.slice(0, 4) + n, md = iso.slice(5) === '02-29' ? '02-28' : iso.slice(5); return y + '-' + md; };
    Object.keys(ult).forEach(function (k) {
      let b = ult[k];
      if (b.ativoDP === 'N') return;
      const folga = Math.round((Date.parse(b.prazo) - Date.parse(b.fimAq)) / 864e5) || 335;
      let iniAq = isoMaisDias(b.fimAq, 1), fimAq = isoMaisDias(anoMais(iniAq, 1), -1);
      while (+fimAq.slice(0, 4) + 1 < +ano) { iniAq = isoMaisDias(fimAq, 1); fimAq = isoMaisDias(anoMais(iniAq, 1), -1); }
      if (String(+fimAq.slice(0, 4) + 1) !== ano) return;
      const id = b.sig + '-' + b.codigo + '-' + iniAq;
      if (porId[id]) { res.jaTinha++; return; }
      const prazo = isoMaisDias(fimAq, folga), F = fer[b.revenda] || {}, pl = pfPlano_(b);
      let sug = pl.length ? pl.map(function (x) { return { ini: inicioBom_(ano + x.ini.slice(4), F), dias: x.dias }; })
        : [{ ini: inicioBom_(isoMaisDias(fimAq, 1) < ano + '-01-01' ? ano + '-01-01' : isoMaisDias(fimAq, 1), F), dias: 30 }];
      sug = sug.map(function (x) { return x.ini <= fimAq ? { ini: inicioBom_(isoMaisDias(fimAq, 1), F), dias: x.dias } : x; });
      const p = {};
      Object.keys(b).forEach(function (c) { p[c] = ''; });
      Object.assign(p, { id: id, revenda: b.revenda, sig: b.sig, codigo: b.codigo, nome: b.nome, depto: b.depto, setorF: b.setorF, grupo: b.grupo, cargo: b.cargo,
        admissao: b.admissao, ativoDP: b.ativoDP, situacao: b.situacao, local: b.local, turno: b.turno, iniAq: iniAq, fimAq: fimAq, prazo: prazo,
        direito: '30', abono: '', gozados: '0', saldo: '30', origem: prazo > ano + '-12-31' ? 'opc' : pl.length ? 'ref' : 'sem_ref', ano: ano,
        sugestao: JSON.stringify(sug), plano: '', conf: 'N', fonte: 'projetado (ano aberto em ' + quando + ')', editadoGestao: '' });
      lst.push(p); porId[id] = p; res.novos++;
    });
    if (res.novos) gravarTudo_('FeriasPeriodos', lst);
    log_(u, '', 'férias: abriu o ano', JSON.stringify(res));
    return res;
  });
}
function feriasAbrirAnoAuto_() {
  const props = PropertiesService.getScriptProperties(), ano = String(props.getProperty('ABRIR_ANO_FERIAS') || '');
  if (!/^20\d\d$/.test(ano)) throw new Error('Não liberado.');
  props.deleteProperty('ABRIR_ANO_FERIAS');
  return feriasAbrirAno_({ nome: 'Sistema', login: 'sistema' }, { ano: ano });
}


/* ---------- trava da programação e solicitações de alteração ---------- */
function hoje_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
/** Mensagem de bloqueio (ou '') para mexer num período: depois da data da trava, férias confirmadas só mudam por solicitação. DP e administrador mudam direto. */
function pfTrava_(u, p) {
  if (u.perfil === 'ADMIN' || u.perfil === 'DP') return '';
  const cfg = cfg_(), dt = String(cfg.FERIAS_TRAVA || '');
  if (!dt || hoje_() < dt || p.conf !== 'S') return '';
  return 'A programação de férias está fechada desde ' + brData_(dt) + '. Para mudar férias já confirmadas, use "Solicitar alteração" e abra chamado no DP.';
}
/** Supervisor pede para mudar férias confirmadas depois da trava: precisa de N dias de antecedência do início (atual e novo). */
function feriasSolicitar_(u, d) {
  return comLock_(function () {
    const a = pfAcha_(u, d.id), p = a.p, cfg = cfg_(), ant = +cfg.FERIAS_ANTECEDENCIA || 45, hj = hoje_(), lim = isoMaisDias(hj, ant);
    if (p.conf !== 'S') throw new Error('Estas férias ainda não foram confirmadas: altere direto.');
    const de = pfPlano_(p), para = pfPlanoLimpo_(d.plano) || [], motivo = String(d.motivo || '').trim().slice(0, 300);
    if (!motivo) throw new Error('Informe o motivo da alteração.');

    if (!para.length && String(p.prazo) <= p.ano + '-12-31') throw new Error('Não dá para deixar sem férias: o prazo vence em ' + p.ano + '.');
    const mud = function (x) { return !para.some(function (y) { return y.ini === x.ini && y.dias === x.dias; }); };
    de.filter(mud).forEach(function (x) { if (x.ini < lim) throw new Error('As férias de ' + brData_(x.ini) + ' começam em menos de ' + ant + ' dias. Pelo prazo do DP não dá mais para alterar pelo sistema: fale com o DP.'); });
    para.filter(function (y) { return !de.some(function (x) { return x.ini === y.ini && x.dias === y.dias; }); }).forEach(function (y) {
      if (y.ini < lim) throw new Error('A nova data (' + brData_(y.ini) + ') precisa ser daqui a pelo menos ' + ant + ' dias (a partir de ' + brData_(lim) + ').');
    });
    if (JSON.stringify(de) === JSON.stringify(para)) throw new Error('As datas são as mesmas de hoje.');
    const chamado = String(d.chamado || '').trim().slice(0, 40);
    if (!chamado) throw new Error('Informe o número do chamado aberto no sistema do DP.');
    const lst = ler_('FeriasSolic'), quando = agora_();
    lst.forEach(function (s) { if (s.periodo === p.id && s.status === 'PENDENTE') { s.status = 'SUBSTITUIDA'; s.decididoEm = quando; } });
    const s = { id: Utilities.getUuid(), periodo: p.id, matricula: a.c.matricula, nome: a.c.nome, revenda: a.c.revenda, de: JSON.stringify(de), para: JSON.stringify(para), motivo: motivo, chamado: chamado,
      status: 'PENDENTE', pedidoPor: u.nome, pedidoPorLogin: u.login, pedidoEm: quando, decididoPor: '', decididoEm: '', obsDecisao: '' };
    lst.push(s); gravarTudo_('FeriasSolic', lst);
    log_(u, a.c.matricula, 'férias: pediu alteração', s.de + ' → ' + s.para + ' · chamado ' + chamado + ' · ' + motivo);
    // o DP é avisado pelo chamado aberto no sistema dele (não por e-mail do GEF)
    return { id: s.id, periodo: s.periodo, matricula: s.matricula, nome: s.nome, de: de, para: para, motivo: motivo, chamado: chamado, status: s.status, pedidoPor: s.pedidoPor, pedidoEm: s.pedidoEm };
  });
}
function feriasCancelarSolic_(u, d) {
  return comLock_(function () {
    const lst = ler_('FeriasSolic'), s = lst.filter(function (x) { return x.id === String(d.id); })[0];
    if (!s || s.status !== 'PENDENTE') throw new Error('Solicitação não encontrada ou já decidida.');
    pfAcha_(u, s.periodo);
    s.status = 'CANCELADA'; s.decididoPor = u.nome; s.decididoEm = agora_(); gravarTudo_('FeriasSolic', lst);
    log_(u, s.matricula, 'férias: cancelou pedido de alteração', '');
    return { ok: true };
  });
}
/** Fecha o pedido conforme o chamado do DP: concluído (aplica as novas datas) ou recusado. DP, administrador ou o supervisor do colaborador. */
function feriasDecidir_(u, d) {
  return comLock_(function () {
    const lst = ler_('FeriasSolic'), s = lst.filter(function (x) { return x.id === String(d.id); })[0];
    if (!s || s.status !== 'PENDENTE') throw new Error('Solicitação não encontrada ou já decidida.');
    if (['ADMIN', 'DP'].indexOf(u.perfil) < 0) { if (u.perfil === 'ANALISTA') throw new Error('Seu perfil não fecha pedidos.'); pfAcha_(u, s.periodo); }
    const obs = String(d.obs || '').trim().slice(0, 300), quando = agora_();
    let per = null;
    if (d.aprovar) {
      const pl = pfLista_(), a = pfAcha_(u, s.periodo, pl), p = a.p;
      p.plano = s.para; p.conf = 'S'; p.por = s.pedidoPor + ' (chamado ' + s.chamado + ', concluído por ' + u.nome + ')'; p.em = quando; p.editadoGestao = 'S';
      gravarLinha_('FeriasPeriodos', p); pfEntradas_([p]); per = feriasUm_(p, a.c);
    } else if (!obs) throw new Error('Diga o motivo da recusa (o que o DP respondeu).');
    s.status = d.aprovar ? 'APROVADA' : 'RECUSADA'; s.decididoPor = u.nome; s.decididoEm = quando; s.obsDecisao = obs;
    gravarTudo_('FeriasSolic', lst);
    log_(u, s.matricula, 'férias: chamado ' + s.chamado + ' ' + (d.aprovar ? 'concluído — aplicou alteração' : 'recusado'), s.para + (obs ? ' · ' + obs : ''));
    try { avisaSolic_(s, 'decisao'); } catch (e) { /* aviso é extra */ }
    return { status: s.status, periodo: per };
  });
}
function avisaSolic_(s, tipo) {
  const cfg = cfg_(), us = ler_('Usuarios'), link = cfg.LINK_SISTEMA || '';
  const fmt = function (j) { const a = parse_(j, []); return a.length ? a.map(function (x) { return brData_(x.ini) + ' (' + x.dias + ' dias)'; }).join(' + ') : 'sem férias no ano'; };
  const h = function (x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); };
  const corpo = '<p><b>' + h(s.nome) + '</b> (' + h(s.matricula) + ' · ' + h(s.revenda) + ')</p><p>Chamado no DP: <b>' + h(s.chamado) + '</b><br>Hoje: ' + h(fmt(s.de)) + '<br>Pedido: <b>' + h(fmt(s.para)) + '</b><br>Motivo: ' + h(s.motivo) + '</p>';
  if (tipo === 'nova') {
    const para = us.filter(function (x) { return x.status === 'ATIVO' && x.perfil === 'DP'; }).map(emailDe_).filter(String);
    if (!para.length) return;
    MailApp.sendEmail({ to: para.join(','), subject: 'GEF · alteração de férias (chamado ' + s.chamado + '): ' + s.nome, htmlBody: '<p>' + h(s.pedidoPor) + ' abriu o chamado <b>' + h(s.chamado) + '</b> para alterar férias já confirmadas:</p>' + corpo + '<p>Quando o chamado for concluído ou recusado, marque em <a href="' + h(link) + '">Férias → Programar</a>.</p>', name: 'GEF · ' + (cfg.EMPRESA || 'Revalle') });
  } else {
    const sup = us.filter(function (x) { return x.login === s.pedidoPorLogin; })[0], para = emailDe_(sup);
    if (!para || (sup && sup.nome === s.decididoPor)) return;
    MailApp.sendEmail({ to: para, subject: 'GEF · alteração de férias ' + (s.status === 'APROVADA' ? 'aprovada' : 'recusada') + ': ' + s.nome, htmlBody: '<p>O pedido de alteração foi <b>' + (s.status === 'APROVADA' ? 'aprovado' : 'recusado') + '</b> por ' + h(s.decididoPor) + ' (chamado ' + h(s.chamado) + ').</p>' + corpo + (s.obsDecisao ? '<p>Observação: ' + h(s.obsDecisao) + '</p>' : ''), name: 'GEF · ' + (cfg.EMPRESA || 'Revalle') });
  }
}


// ===================== Qlp.gs =====================
/**
 * Necessidade de QLP: quantas pessoas precisam estar trabalhando, por faixa de horário e dia da semana,
 * para cada revenda · departamento · ponto/turno/grupo · função. Datas especiais têm exceção.
 * faixas   = [{de:'06:00', ate:'08:00', q:[seg,ter,qua,qui,sex,sab,dom]}]
 * excecoes = [{data:'AAAA-MM-DD', q:[qtd por faixa], obs}]
 */
const QLP_AREAS = { entrega: 1, pux: 1, arm: 1, adm: 1 };

function qlpPublico_(r) {
  return { id: r.id, revenda: r.revenda, area: r.area, grupo: r.grupo, funcao: r.funcao,
    faixas: parse_(r.faixas, []), excecoes: parse_(r.excecoes, []), obs: r.obs, por: r.por, em: r.em };
}
/** Revendas em que o usuário tem colaboradores (admin: todas). */
function qlpRevendas_(u) {
  const cols = ler_('Colaboradores').filter(function (c) { return c.ativo !== 'N' && podeVer_(u, c); });
  return uniq_(cols.map(function (c) { return c.revenda; }));
}
function qlpLista_(u) {
  const revs = veTudo_(u) ? null : qlpRevendas_(u);
  return ler_('QLP').filter(function (r) { return !revs || revs.indexOf(r.revenda) >= 0; }).map(qlpPublico_);
}
function qlpLimpo_(d) {
  const hm = function (s) { const m = String(s || '').trim().match(/^(\d{1,2}):(\d{2})$/); return m && +m[1] < 24 && +m[2] < 60 ? String(m[1]).padStart(2, '0') + ':' + m[2] : null; };
  const n = function (v) { v = Math.round(+v || 0); return v < 0 ? 0 : v > 999 ? 999 : v; };
  const faixas = (d.faixas || []).map(function (f) {
    const de = hm(f.de), ate = hm(f.ate);
    if (!de || !ate) throw new Error('Informe o horário de início e fim de cada faixa (ex.: 06:00 e 08:00).');
    if (de === ate) throw new Error('A faixa ' + de + ' precisa ter fim diferente do início.');
    const q = []; for (let i = 0; i < 7; i++) q.push(n((f.q || [])[i]));
    return { de: de, ate: ate, q: q };
  });
  if (!faixas.length) throw new Error('Cadastre pelo menos uma faixa de horário.');
  const vistos = {};
  const excecoes = (d.excecoes || []).filter(function (x) { return x && x.data; }).map(function (x) {
    const data = String(x.data).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new Error('Data de exceção inválida.');
    if (vistos[data]) throw new Error('A data ' + data.split('-').reverse().join('/') + ' está repetida nas exceções.');
    vistos[data] = 1;
    return { data: data, q: faixas.map(function (f, i) { return n((x.q || [])[i]); }), obs: String(x.obs || '').trim().slice(0, 80) };
  }).sort(function (a, b) { return a.data < b.data ? -1 : 1; });
  return { faixas: faixas, excecoes: excecoes };
}
function salvarQlp_(u, d) {
  const rev = String(d.revenda || '').trim(), area = String(d.area || ''), grupo = String(d.grupo || '').trim() || '*', funcao = String(d.funcao || '').trim() || '*';
  if (!rev) throw new Error('Informe a revenda.');
  if (!QLP_AREAS[area] && !/^p_[a-z0-9]+$/.test(area)) throw new Error('Informe o departamento.');
  if (u.perfil !== 'ADMIN' && qlpRevendas_(u).indexOf(rev) < 0) throw new Error('Você não tem colaboradores nesta revenda.');
  const L = qlpLimpo_(d);
  return comLock_(function () {
    const lst = ler_('QLP');
    if (lst.some(function (r) { return r.id !== d.id && r.revenda === rev && r.area === area && r.grupo === grupo && r.funcao === funcao; }))
      throw new Error('Já existe necessidade cadastrada para essa combinação. Edite a que já existe.');
    let r = d.id ? lst.filter(function (x) { return x.id === d.id; })[0] : null;
    if (d.id && !r) throw new Error('Necessidade não encontrada (pode ter sido removida). Recarregue a página.');
    if (r && u.perfil !== 'ADMIN' && qlpRevendas_(u).indexOf(r.revenda) < 0) throw new Error('Sem permissão para editar esta necessidade.');
    r = Object.assign(r || { id: Utilities.getUuid() }, { revenda: rev, area: area, grupo: grupo, funcao: funcao,
      faixas: JSON.stringify(L.faixas), excecoes: JSON.stringify(L.excecoes), obs: String(d.obs || '').trim().slice(0, 120), por: u.nome, em: agora_() });
    gravarLinha_('QLP', r);
    log_(u, '', 'necessidade QLP', rev + ' · ' + area + ' · ' + grupo + ' · ' + funcao + ' (' + L.faixas.length + ' faixas)');
    return qlpPublico_(r);
  });
}
function removerQlp_(u, d) {
  return comLock_(function () {
    const lst = ler_('QLP'), r = lst.filter(function (x) { return x.id === d.id; })[0];
    if (!r) throw new Error('Necessidade não encontrada.');
    if (u.perfil !== 'ADMIN' && qlpRevendas_(u).indexOf(r.revenda) < 0) throw new Error('Sem permissão para remover esta necessidade.');
    gravarTudo_('QLP', lst.filter(function (x) { return x.id !== d.id; }));
    log_(u, '', 'removeu necessidade QLP', r.revenda + ' · ' + r.area + ' · ' + r.grupo + ' · ' + r.funcao);
    return true;
  });
}


// ===================== Export.gs =====================
/**
 * PDF das escalas (individual, lote com 1 página por colaborador, ou quadro geral).
 * O Excel é gerado no navegador.
 */
function h_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function dataBr_(iso) { return iso ? String(iso).split('-').reverse().join('/') : '—'; }
function dataHoraBr_(s) { const p = String(s || '').split(' '); return dataBr_(p[0]) + (p[1] ? ' ' + p[1] : ''); }
function slug_(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, ''); }

const CSS_PDF = 'body{font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#0c1a33;margin:0}' +
  '.pg{page-break-after:always;padding:6px 4px}.pg.ult{page-break-after:auto}' +
  '.top{background:#0b2a6b;color:#fff;padding:10px 12px}.top b{font-size:16px}.top span{float:right;font-size:11px}' +
  'table{border-collapse:collapse;width:100%}' +
  '.inf td{padding:5px 6px;border:1px solid #dbe2ee;font-size:11px}.inf td.k{background:#eef2f9;color:#44526b;font-weight:bold;width:16%}' +
  '.esc th{background:#1446c8;color:#fff;padding:6px;font-size:11px;text-align:center;border:1px solid #1446c8}' +
  '.esc td{padding:7px 6px;border:1px solid #dbe2ee;text-align:center;font-size:12px}' +
  '.esc td.d{text-align:left;font-weight:bold}.esc tr.f td{background:#fdf0d8;color:#9a5800;font-weight:bold}' +
  '.tot{margin-top:8px;font-size:12px}.tot b{font-size:14px}' +
  '.st{display:inline-block;padding:2px 8px;border-radius:8px;font-weight:bold}.OK{background:#e1f3ea;color:#0f7b4a}.ALERTA{background:#fdf0d8;color:#9a5800}.ERRO{background:#fde6e3;color:#b42318}' +
  '.msg{font-size:10px;color:#44526b;margin:2px 0}.leg{font-size:9.5px;color:#44526b;margin-top:10px;border-top:1px solid #dbe2ee;padding-top:6px}' +
  '.ass td{border:0;padding-top:46px;text-align:center;font-size:11px;width:50%}.ass span{display:block;border-top:1px solid #0c1a33;margin:0 18px;padding-top:4px}' +
  '.q th{background:#0b2a6b;color:#fff;font-size:8px;padding:4px 3px;border:1px solid #0b2a6b}.q td{font-size:8px;padding:3px;border:1px solid #dbe2ee;text-align:center}' +
  '.qm th,.qm td{font-size:6.5px;padding:2px 1px;line-height:1.25}.qm td{white-space:nowrap}.qm td.n{font-size:7px;min-width:120px}.q td.n{text-align:left}.q td.f{background:#fdf0d8;color:#9a5800;font-weight:bold}.q tr.g td{background:#e3eafb;color:#0b2a6b;font-weight:bold;text-align:left;font-size:9px}';

function textoDia_(d) {
  const c = calcDia(d);
  return c ? { ent: d.ent, sai: d.sai, int: d.int ? minParaHm(+d.int) : '—', horas: minParaHm(c.liquido) } : null;
}

function fichaPdf_(c, e, cfg, ultima, ctx) {
  const tele = c.teleatendimento === 'S';
  let corpo;
  if (!e) {
    corpo = '<p style="margin:30px 0;font-size:14px;color:#b42318"><b>Escala ainda não cadastrada.</b></p>';
  } else {
    const esc = e;
    const val = validarEscala(esc, { tele: tele, cfg: cfg, entrega: ehEntregaCampo(c) });
    const sem = ctx && ctx.semana ? semanaEfetiva(esc, ctx.semana, ctx.ferias[c.matricula], ctx.feriados[c.revenda], ctx.ajustes[c.matricula]) : null;
    const linhas = DIAS_SEMANA.map(function (nome, i) {
      const sd = sem ? sem[i] : null, rot = (sd ? DIAS_SEMANA[diaSemanaIso(sd.data)] : nome) + (sd ? ' ' + sd.data.split('-').reverse().slice(0, 2).join('/') : '') + (sd && sd.feriado ? '<br><small style="color:#b42318">Feriado: ' + h_(sd.feriado) + '</small>' : '');
      if (sd && sd.tipo === 'FER') return '<tr class="f"><td class="d">' + rot + '</td><td colspan="5" style="background:#ece6fd;color:#6d3fd8">FÉRIAS</td></tr>';
      const d = sd ? (sd.tipo === 'T' ? { tipo: 'T', ent: sd.ent, sai: sd.sai, int: sd.int } : { tipo: 'F' }) : (esc.dias[i] || { tipo: 'F' }), t = d.tipo === 'T' ? textoDia_(d) : null;
      return t ? '<tr><td class="d">' + rot + '</td><td>Trabalho</td><td>' + h_(t.ent) + '</td><td>' + h_(t.sai) + '</td><td>' + t.int + '</td><td><b>' + t.horas + '</b></td></tr>'
        : '<tr class="f"><td class="d">' + rot + '</td><td colspan="5">FOLGA</td></tr>';
    }).join('') + (sem ? avisosSemana(sem).map(function (a) { return '<tr><td colspan="6" style="color:#9a5800;font-size:10px;text-align:left">⚑ ' + h_(a) + '</td></tr>'; }).join('') : '');
    corpo = '<table class="esc" style="margin-top:12px"><tr><th style="text-align:left">Dia</th><th>Situação</th><th>Entrada</th><th>Saída</th><th>Intervalo</th><th>Horas</th></tr>' + linhas + '</table>' +
      '<p class="tot">Total semanal: <b>' + minParaHm(val.total) + '</b> de ' + minParaHm(val.limite) + ' permitidas &nbsp; <span class="st ' + val.status + '">' +
      ({ OK: 'Dentro das regras', ALERTA: 'Com alerta', ERRO: 'Com erro legal' })[val.status] + '</span></p>' +
      val.msgs.filter(function (m) { return m.nivel !== 'info'; }).map(function (m) { return '<p class="msg">• ' + h_(m.texto) + '</p>'; }).join('');
  }
  return '<div class="pg' + (ultima ? ' ult' : '') + '">' +
    '<div class="top"><span>' + (ctx && ctx.semana ? 'Semana de ' + dataBr_(ctx.semana) + ' a ' + dataBr_(isoMaisDias(ctx.semana, 6)) : 'Escala 5x2 · EC 141/2026') + '</span><b>' + h_(cfg.EMPRESA) + ' · Escala de trabalho</b></div>' +
    '<table class="inf" style="margin-top:10px">' +
    '<tr><td class="k">Colaborador</td><td colspan="3"><b>' + h_(c.nome) + '</b></td><td class="k">Matrícula</td><td>' + h_(codigoMatricula(c.matricula)) + '</td></tr>' +
    '<tr><td class="k">Função</td><td>' + h_(c.funcao) + (tele ? ' (teleatendimento)' : '') + '</td><td class="k">Revenda</td><td>' + h_(c.revenda) + '</td><td class="k">Setor</td><td>' + h_(c.setor) + '</td></tr>' +
    '<tr><td class="k">' + (areaSetor(c.setor) === 'arm' ? 'Turno' : 'Sede / ponto') + '</td><td>' + h_(areaSetor(c.setor) === 'arm' ? (c.turno || '—') : (c.lotacao || '—') + (c.tipoMot ? ' · ' + c.tipoMot : '')) + '</td><td class="k">Departamento</td><td>' + h_(c.departamento || '—') + '</td><td class="k">Vigência a partir de</td><td><b>' + dataBr_(e && e.vigencia) + '</b></td></tr>' +
    '</table>' + corpo +
    '<p class="leg">Escala 5x2: 5 dias de trabalho e 2 folgas por semana, com domingo de folga. Jornada conforme a Emenda Constitucional nº 141/2026 e a CLT. ' +
    (e ? 'Última alteração por ' + h_(e.atualizadoPor) + ' em ' + h_(dataHoraBr_(e.atualizadoEm)) + '.' : '') + '</p>' +
    '<table class="ass"><tr><td><span>Colaborador</span></td><td><span>Supervisor</span></td></tr></table>' +
    '<p style="text-align:center;font-size:10px;margin-top:14px">Data: ____/____/________</p></div>';
}

function ordemVisao_(a, b) {
  const va = visaoColaborador(a), vb = visaoColaborador(b);
  return (a.revenda || '').localeCompare(b.revenda || '') || va.ordem.localeCompare(vb.ordem) || va.fordem.localeCompare(vb.fordem) || a.nome.localeCompare(b.nome);
}
function quadroPdf_(cols, esc, cfg, ctx) {
  const grupos = {}, ordem = [];
  cols.forEach(function (c) {
    const v = visaoColaborador(c), k = c.revenda + ' · ' + v.areaNome + (v.area === 'adm' || v.proprio ? '' : ' · ' + v.grupo);
    if (!grupos[k]) { grupos[k] = []; ordem.push(k); }
    grupos[k].push(c);
  });
  let rows = '';
  ordem.forEach(function (g) {
    rows += '<tr class="g"><td colspan="12">' + h_(g) + ' (' + grupos[g].length + ')</td></tr>';
    grupos[g].forEach(function (c) {
      const e = esc[c.matricula], dias = e ? e.dias : [];
      const val = e ? validarEscala({ vigencia: e.vigencia, dias: dias }, { tele: c.teleatendimento === 'S', cfg: cfg, entrega: ehEntregaCampo(c) }) : null;
      rows += '<tr><td class="n"><b>' + h_(c.nome) + '</b><br>' + h_(codigoMatricula(c.matricula)) + '</td><td class="n">' + h_(c.funcao) + '</td><td class="n">' + h_(areaSetor(c.setor) === 'arm' ? (c.turno || '—') : (c.lotacao || '—') + (c.tipoMot ? ' · ' + c.tipoMot : '')) + '</td>' +
        (function () {
          const sem = ctx && ctx.semana ? semanaEfetiva(e || null, ctx.semana, ctx.ferias[c.matricula], ctx.feriados[c.revenda], ctx.ajustes[c.matricula]) : null;
          return DIAS_CURTO.map(function (_, i) {
            if (sem && sem[i].tipo === 'FER') return '<td style="background:#ece6fd;color:#6d3fd8;font-weight:bold">FÉRIAS</td>';
            if (!e || (sem && sem[i].tipo === 'N')) return '<td>—</td>';
            const d = sem ? sem[i] : (dias[i] || { tipo: 'F' }), fer = sem && sem[i].feriado;
            return d.tipo === 'T' ? '<td' + (fer ? ' style="background:#fde6e3"' : '') + '>' + h_(d.ent) + '<br>' + h_(d.sai) + (fer ? '<br><b>feriado</b>' : '') + '</td>' : '<td class="f">FOLGA</td>';
          }).join('');
        })() +
        '<td><b>' + (val ? minParaHm(val.total) : '—') + '</b></td><td>' + (val ? '<span class="st ' + val.status + '">' + val.status + '</span>' : 'SEM') + '</td></tr>';
    });
  });
  return '<div class="pg ult"><div class="top"><span>Gerado em ' + agora_().split(' ')[0].split('-').reverse().join('/') + '</span><b>' + h_(cfg.EMPRESA) + ' · Quadro de escalas 5x2</b></div>' +
    '<table class="q" style="margin-top:8px"><tr><th>Colaborador</th><th>Função</th><th>Turno / sede-ponto</th>' +
    DIAS_CURTO.map(function (d, i) {
      if (!(ctx && ctx.semana)) return '<th>' + d + '</th>';
      d = DIAS_CURTO[diaDoOffset(i)];
      const dt = isoMaisDias(ctx.semana, i), fs = Object.keys(ctx.feriados).filter(function (r) { return ctx.feriados[r].some(function (f) { return f.data === dt; }); });
      return '<th>' + d + '<br>' + dt.split('-').reverse().slice(0, 2).join('/') + (fs.length ? '<br>feriado' : '') + '</th>';
    }).join('') + '<th>Total</th><th>Status</th></tr>' + rows + '</table>' +
    (ctx && ctx.semana ? '<p style="font-size:9px;color:#44526b">Semana de ' + dataBr_(ctx.semana) + ' a ' + dataBr_(isoMaisDias(ctx.semana, 6)) + '. FÉRIAS conforme cadastro; células em vermelho = trabalho em feriado (folga compensatória ou pagamento em dobro).</p>' : '') + '</div>';
}

/** d = {matriculas:[...], modo:'fichas'|'quadro'} → {nome, base64} */
function exportPdf_(u, d) {
  const mats = (d.matriculas || []).map(String);
  if (!mats.length) throw new Error('Nenhum colaborador selecionado.');
  if (mats.length > 500) throw new Error('Gere no máximo 500 colaboradores por arquivo.');
  const cfg = cfg_(), esc = escalasParaUsuario_(u, /^\d{4}-\d{2}-\d{2}$/.test(String(d.semana || '')) ? d.semana : /^\d{4}-\d{2}$/.test(String(d.mes || '')) ? d.mes + '-01' : null);
  const cols = ler_('Colaboradores')
    .filter(function (c) { return mats.indexOf(c.matricula) >= 0 && c.ativo !== 'N' && podeVer_(u, c); })
    .sort(ordemVisao_);
  if (!cols.length) throw new Error('Nenhum colaborador disponível.');
  let ctx = null;
  const temSemana = /^\d{4}-\d{2}-\d{2}$/.test(String(d.semana || '')), temMes = /^\d{4}-\d{2}$/.test(String(d.mes || ''));
  if (temSemana || temMes) {
    ctx = { semana: temSemana ? inicioSemana(d.semana) : '', mes: temMes ? d.mes : '', ferias: {}, feriados: {}, ajustes: {} };
    ler_('Ferias').forEach(function (f) { (ctx.ferias[f.matricula] = ctx.ferias[f.matricula] || []).push(f); });
    ler_('Feriados').forEach(function (f) { (ctx.feriados[f.revenda] = ctx.feriados[f.revenda] || []).push(f); });
    ler_('Ajustes').forEach(function (a) { (ctx.ajustes[a.matricula] = ctx.ajustes[a.matricula] || {})[a.data] = a; });
  }
  const corpo = temMes ? (d.modo === 'quadro' ? quadroMesPdf_(cols, esc, cfg, ctx) : cols.map(function (c, i) { return fichaMesPdf_(c, esc[c.matricula], cfg, i === cols.length - 1, ctx); }).join(''))
    : d.modo === 'quadro' ? quadroPdf_(cols, esc, cfg, ctx)
    : cols.map(function (c, i) { return fichaPdf_(c, esc[c.matricula], cfg, i === cols.length - 1, ctx); }).join('');
  const html = '<html><head><meta charset="utf-8"><style>' + CSS_PDF + '</style></head><body>' + corpo + '</body></html>';
  const pdf = Utilities.newBlob(html, 'text/html', 'escala.html').getAs('application/pdf');
  const hoje = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const nome = temMes ? 'Escala_' + d.mes + '_' + (cols.length === 1 && d.modo !== 'quadro' ? slug_(codigoMatricula(cols[0].matricula)) + '_' + slug_(cols[0].nome) : (d.modo === 'quadro' ? 'Quadro_' : 'Fichas_') + cols.length + '_colab') + '.pdf'
    : cols.length === 1 && d.modo !== 'quadro'
    ? 'Escala_' + slug_(codigoMatricula(cols[0].matricula)) + '_' + slug_(cols[0].nome) + '.pdf'
    : 'Escalas_5x2_' + (d.modo === 'quadro' ? 'Quadro_' : 'Fichas_') + cols.length + '_colab_' + hoje + '.pdf';
  log_(u, cols.length === 1 ? cols[0].matricula : '', 'exportou PDF', (d.modo || 'fichas') + ' · ' + cols.length);
  // fora do Google (Supabase) o PDF é montado no navegador a partir do mesmo HTML
  if (pdf.__html) return { nome: nome, html: pdf.__html };
  return { nome: nome, base64: Utilities.base64Encode(pdf.getBytes()) };
}

/* ---------------- PDF do mês ---------------- */
const MESES_ = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function nomeMes_(ym) { const p = ym.split('-'); return MESES_[+p[1] - 1] + ' de ' + p[0]; }
function diasMesColab_(c, e, ctx) {
  const esc = e || null;
  return diasDoMes(ctx.mes).map(function (dt) { return diaEfetivo(esc, dt, ctx.ferias[c.matricula], ctx.feriados[c.revenda], ctx.ajustes[c.matricula]); });
}
function fichaMesPdf_(c, e, cfg, ultima, ctx) {
  const dias = diasMesColab_(c, e, ctx), cel = {};
  dias.forEach(function (d) { cel[d.data] = d; });
  const ini = inicioSemana(dias[0].data), fim = dias[dias.length - 1].data;
  let linhas = '', total = 0, avisos = [];
  for (let s = ini; s <= fim; s = isoMaisDias(s, 7)) {
    linhas += '<tr>' + [0, 1, 2, 3, 4, 5, 6].map(function (i) {
      const dt = isoMaisDias(s, i), d = cel[dt];
      if (!d) return '<td style="background:#f6f8fc"></td>';
      const dia = '<b>' + (+dt.slice(8)) + '</b>' + (d.feriado ? ' <span style="color:#b42318;font-size:8px">' + h_(d.feriado) + '</span>' : '');
      if (d.tipo === 'FER') return '<td style="background:#ece6fd;color:#6d3fd8">' + dia + '<br>FÉRIAS</td>';
      if (d.tipo === 'N') return '<td>' + dia + '<br>—</td>';
      if (d.tipo === 'F') return '<td style="background:#fdf0d8;color:#9a5800">' + dia + '<br>FOLGA' + (d.ajuste ? ' *' : '') + '</td>';
      const cd = calcDia(d); if (cd) total += cd.liquido;
      if (d.feriado && d.feriadoConta) avisos.push(dt);
      return '<td' + (d.feriado ? ' style="background:#fde6e3"' : '') + '>' + dia + '<br>' + h_(d.ent) + '–' + h_(d.sai) + (d.ajuste ? ' *' : '') + '</td>';
    }).join('') + '</tr>';
  }
  return '<div class="pg' + (ultima ? ' ult' : '') + '">' +
    '<div class="top"><span>' + h_(nomeMes_(ctx.mes)) + '</span><b>' + h_(cfg.EMPRESA) + ' · Escala do mês</b></div>' +
    '<table class="inf" style="margin-top:10px"><tr><td class="k">Colaborador</td><td colspan="3"><b>' + h_(c.nome) + '</b></td><td class="k">Matrícula</td><td>' + h_(codigoMatricula(c.matricula)) + '</td></tr>' +
    '<tr><td class="k">Função</td><td>' + h_(c.funcao) + '</td><td class="k">Revenda</td><td>' + h_(c.revenda) + '</td><td class="k">' + (areaSetor(c.setor) === 'arm' ? 'Turno' : 'Sede / ponto') + '</td><td>' + h_(areaSetor(c.setor) === 'arm' ? (c.turno || '—') : (c.lotacao || '—') + (c.tipoMot ? ' · ' + c.tipoMot : '')) + '</td></tr></table>' +
    '<table class="esc" style="margin-top:10px"><tr>' + ORDEM_SEMANA.map(function (i) { return '<th>' + DIAS_SEMANA[i] + '</th>'; }).join('') + '</tr>' + linhas + '</table>' +
    '<p class="tot">Horas no mês: <b>' + minParaHm(total) + '</b>' + (avisos.length ? ' &nbsp; <span class="st ALERTA">Feriado trabalhado: ' + avisos.map(function (x) { return x.split('-').reverse().slice(0, 2).join('/'); }).join(', ') + '</span>' : '') + '</p>' +
    '<p class="leg">* dia alterado em relação ao padrão semanal. Escala 5x2 conforme a EC nº 141/2026 e a CLT; feriado trabalhado exige folga compensatória na semana ou pagamento em dobro (Lei 605/49).</p>' +
    '<table class="ass"><tr><td><span>Colaborador</span></td><td><span>Supervisor</span></td></tr></table></div>';
}
function quadroMesPdf_(cols, esc, cfg, ctx) {
  const datas = diasDoMes(ctx.mes), ini = DIAS_CURTO.map(function (d) { return d.charAt(0); });
  const ferAll = {}; Object.keys(ctx.feriados).forEach(function (r) { ctx.feriados[r].forEach(function (f) { ferAll[f.data] = true; }); });
  const grupos = {}, ordem = [];
  cols.forEach(function (c) {
    const v = visaoColaborador(c), k = c.revenda + ' · ' + v.areaNome + (v.area === 'adm' || v.proprio ? '' : ' · ' + v.grupo);
    if (!grupos[k]) { grupos[k] = []; ordem.push(k); }
    grupos[k].push(c);
  });
  let rows = '';
  ordem.forEach(function (g) {
    rows += '<tr class="g"><td colspan="' + (datas.length + 2) + '">' + h_(g) + ' (' + grupos[g].length + ')</td></tr>';
    grupos[g].forEach(function (c) {
      const dias = diasMesColab_(c, esc[c.matricula], ctx);
      let tot = 0;
      rows += '<tr><td class="n"><b>' + h_(c.nome) + '</b><br>' + h_(codigoMatricula(c.matricula)) + ' · ' + h_(c.funcao) + '</td>' + dias.map(function (d) {
        if (d.tipo === 'FER') return '<td style="background:#ece6fd;color:#6d3fd8">V</td>';
        if (d.tipo === 'N') return '<td>·</td>';
        if (d.tipo === 'F') return '<td class="f">F</td>';
        const cd = calcDia(d); if (cd) tot += cd.liquido;
        return '<td' + (d.feriado ? ' style="background:#fde6e3"' : '') + '>' + h_(d.ent) + '<br>' + h_(d.sai) + '</td>';
      }).join('') + '<td><b>' + minParaHm(tot) + '</b></td></tr>';
    });
  });
  return '<div class="pg ult"><div class="top"><span>' + h_(nomeMes_(ctx.mes)) + '</span><b>' + h_(cfg.EMPRESA) + ' · Quadro de escalas do mês</b></div>' +
    '<table class="q qm" style="margin-top:8px"><tr><th>Colaborador</th>' + datas.map(function (dt) {
      return '<th' + (ferAll[dt] ? ' style="background:#b42318"' : '') + '>' + (+dt.slice(8)) + '<br>' + ini[diaSemanaIso(dt)] + '</th>';
    }).join('') + '<th>Horas</th></tr>' + rows + '</table>' +
    '<p style="font-size:8px;color:#44526b">Horário = entrada e saída · F = folga · V = férias · vermelho = feriado. Cada colaborador tem a ficha do mês com os horários completos.</p></div>';
}


// ===================== Central.gs =====================
/**
 * Integração com a Central de Demandas · Roteirização.
 * A Central consulta, com uma chave secreta, quem está de folga ou de férias em cada dia.
 * Só motoristas e ajudantes de entrega; só matrícula, nome, função e a situação de cada dia (sem outros dados pessoais).
 * Para ligar: rode configurarCentral() uma vez no editor e copie a chave do registro para a Central.
 */
function configurarCentral() {
  const p = PropertiesService.getScriptProperties();
  let k = p.getProperty('CENTRAL_CHAVE');
  if (!k) { k = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8); p.setProperty('CENTRAL_CHAVE', k); }
  Logger.log('Chave da Central (cole na Central de Demandas): ' + k);
  return k;
}
/**
 * Dados: {chave, revenda, de, ate} (datas yyyy-MM-dd, até 120 dias).
 * Resposta: {revenda, de, ate, em, pessoas:[{m, n, f, d}]}. Em d, um caractere por dia a partir de "de":
 * T trabalha, F folga, E férias, N sem escala cadastrada para o dia.
 */
function centralFeed_(d) {
  d = d || {};
  const chave = PropertiesService.getScriptProperties().getProperty('CENTRAL_CHAVE');
  if (!chave || String(d.chave || '') !== chave) throw new Error('Chave da Central inválida.');
  const rev = String(d.revenda || '').trim();
  const de = dataOk_(d.de, 'início'), ate = dataOk_(d.ate, 'fim');
  if (ate < de) throw new Error('Período inválido.');
  const n = Math.round((Date.parse(ate) - Date.parse(de)) / 864e5) + 1;
  if (n > 120) throw new Error('Período maior que 120 dias.');
  const cols = ler_('Colaboradores').filter(function (c) { return c.ativo !== 'N' && c.revenda === rev && ehEntregaCampo(c); });
  const vis = {}; cols.forEach(function (c) { vis[c.matricula] = true; });
  const esc = escalasPorMatricula_(de);
  const fer = {}; ler_('Ferias').forEach(function (f) { if (vis[f.matricula]) (fer[f.matricula] = fer[f.matricula] || []).push({ inicio: f.inicio, fim: f.fim }); });
  const aj = {}; ler_('Ajustes').forEach(function (a) { if (vis[a.matricula] && a.data >= de && a.data <= ate) (aj[a.matricula] = aj[a.matricula] || {})[a.data] = { tipo: a.tipo }; });
  const dias = []; for (let i = 0; i < n; i++) dias.push(isoMaisDias(de, i));
  const pessoas = cols.map(function (c) {
    const e = esc[c.matricula] || { periodos: [] };
    const s = dias.map(function (dt) { const x = diaEfetivo(e, dt, fer[c.matricula], [], aj[c.matricula]); return x.tipo === 'FER' ? 'E' : x.tipo === 'T' ? 'T' : x.tipo === 'F' ? 'F' : 'N'; }).join('');
    return { m: c.matricula, n: c.nome, f: papelEntrega(c.funcao), d: s };
  });
  return { revenda: rev, de: de, ate: ate, em: agora_(), pessoas: pessoas };
}


// ===================== Propostas.gs =====================
/**
 * Perfil Assistente / Analista: vê as escalas da(s) revenda(s) × departamento(s) a que está vinculado
 * e propõe alterações. A proposta só vale depois que o supervisor do colaborador (ou o administrador) aprova.
 */

/** O analista só consulta e propõe; estas são as únicas ações liberadas para ele. */
var ANALISTA_OK_ = { carregar: 1, logout: 1, trocarSenha: 1, exportPdf: 1, feriasDados: 1, propor: 1, cancelarProposta: 1 };

function propostaPublica_(p) {
  return { id: p.id, matricula: p.matricula, tipo: p.tipo, dados: parse_(p.dados, {}), obs: p.obs, status: p.status,
    criadoPor: p.criadoPor, criadoPorNome: p.criadoPorNome, criadoEm: p.criadoEm, decididoPor: p.decididoPor, decididoEm: p.decididoEm, motivo: p.motivo };
}
/** Propostas que o usuário enxerga: o analista vê as dele; supervisor/admin veem as dos colaboradores que acessam. */
function propostasDoUsuario_(u, vis) {
  const limite = Utilities.formatDate(new Date(Date.now() - 45 * 864e5), TZ, 'yyyy-MM-dd');
  return ler_('Propostas').filter(function (p) {
    if (!vis[p.matricula]) return false;
    if (p.status !== 'PENDENTE' && String(p.decididoEm || p.criadoEm) < limite) return false;
    if (u.perfil === 'ANALISTA') return p.criadoPor === u.id;
    return u.perfil !== 'DP';
  }).map(propostaPublica_);
}

/** d = {matricula, tipo:'escala', vigencia, ate?, vigOrig?, dias, obs} ou {matricula, tipo:'ajuste', data, tipo_dia, ent, sai, int, obs} */
function propor_(u, d) {
  if (u.perfil !== 'ANALISTA') throw new Error('Só o perfil Assistente / Analista envia propostas.');
  const c = achaColab_(u, d.matricula), tipo = d.tipo === 'ajuste' ? 'ajuste' : 'escala';
  let dados;
  if (tipo === 'escala') {
    const vig = vigenciaOk_(d.vigencia), esc = { vigencia: vig, ate: ateOk_(d.ate, vig), dias: limpaDias_(d.dias) };
    const val = validarEscala(esc, { tele: c.teleatendimento === 'S', cfg: cfg_(), entrega: ehEntregaCampo(c) });
    if (val.status === 'ERRO') throw new Error('A proposta tem erro legal: ' + val.msgs.filter(function (m) { return m.nivel === 'erro'; }).map(function (m) { return m.texto; }).join(' '));
    dados = { vigencia: esc.vigencia, ate: esc.ate, dias: esc.dias, vigOrig: d.vigOrig ? String(d.vigOrig) : '' };
  } else {
    const td = String(d.tipoDia || '');
    if (td && td !== 'T' && td !== 'F') throw new Error('Tipo de dia inválido.');
    if (td === 'T' && (hmParaMin(d.ent) == null || hmParaMin(d.sai) == null)) throw new Error('Informe entrada e saída.');
    dados = { data: dataOk_(d.data, 'dia'), tipoDia: td, ent: td === 'T' ? d.ent : '', sai: td === 'T' ? d.sai : '', int: td === 'T' ? Math.max(0, parseInt(d.int, 10) || 0) : 0 };
  }
  exigeJanela_(u, c, tipo === 'ajuste' ? [dados.data] : [dados.vigencia, dados.vigOrig && dados.vigOrig !== dados.vigencia ? dados.vigOrig : '']);
  return comLock_(function () {
    const lst = ler_('Propostas');
    // uma proposta pendente do mesmo tipo/alvo substitui a anterior do mesmo analista
    lst.forEach(function (p) {
      if (p.status === 'PENDENTE' && p.criadoPor === u.id && p.matricula === c.matricula && p.tipo === tipo &&
        (tipo === 'escala' || parse_(p.dados, {}).data === dados.data)) { p.status = 'SUBSTITUIDA'; p.decididoEm = agora_(); gravarLinha_('Propostas', p); }
    });
    const p = { id: Utilities.getUuid().slice(0, 8), matricula: c.matricula, tipo: tipo, dados: JSON.stringify(dados), obs: String(d.obs || '').slice(0, 500),
      status: 'PENDENTE', criadoPor: u.id, criadoPorNome: u.nome, criadoEm: agora_() };
    gravarLinha_('Propostas', p);
    log_(u, c.matricula, 'propôs alteração', tipo + (tipo === 'ajuste' ? ' ' + dados.data : ' a partir de ' + dados.vigencia));
    return propostaPublica_(p);
  });
}
function cancelarProposta_(u, d) {
  return comLock_(function () {
    const p = ler_('Propostas').filter(function (x) { return x.id === String(d.id); })[0];
    if (!p || p.criadoPor !== u.id) throw new Error('Proposta não encontrada.');
    if (p.status !== 'PENDENTE') throw new Error('Essa proposta já foi decidida.');
    p.status = 'CANCELADA'; p.decididoPor = u.nome; p.decididoEm = agora_(); gravarLinha_('Propostas', p);
    return propostaPublica_(p);
  });
}
/** Supervisor do colaborador (ou administrador) aprova: a alteração é gravada em nome de quem aprovou. */
function decidirProposta_(u, d) {
  if (u.perfil !== 'ADMIN' && u.perfil !== 'SUPERVISOR') throw new Error('Só o supervisor aprova propostas.');
  const p = ler_('Propostas').filter(function (x) { return x.id === String(d.id); })[0];
  if (!p) throw new Error('Proposta não encontrada.');
  if (p.status !== 'PENDENTE') throw new Error('Essa proposta já foi decidida.');
  achaColab_(u, p.matricula);
  const aprovar = !!d.aprovar, dd = parse_(p.dados, {});
  let resultado = null;
  if (aprovar) {
    if (p.tipo === 'escala') resultado = salvarEscala_(u, { matricula: p.matricula, vigencia: dd.vigencia, ate: dd.ate, dias: dd.dias, vigOrig: dd.vigOrig });
    else resultado = salvarAjuste_(u, { matricula: p.matricula, data: dd.data, tipo: dd.tipoDia, ent: dd.ent, sai: dd.sai, int: dd.int });
  } else if (!String(d.motivo || '').trim()) throw new Error('Informe o motivo da recusa.');
  return comLock_(function () {
    const q = ler_('Propostas').filter(function (x) { return x.id === p.id; })[0];
    q.status = aprovar ? 'APROVADA' : 'RECUSADA'; q.decididoPor = u.nome; q.decididoEm = agora_(); q.motivo = String(d.motivo || '').slice(0, 500);
    gravarLinha_('Propostas', q);
    log_(u, q.matricula, aprovar ? 'aprovou proposta' : 'recusou proposta', q.id + ' de ' + q.criadoPorNome + (q.motivo ? ' · ' + q.motivo : ''));
    return { proposta: propostaPublica_(q), resultado: resultado };
  });
}


// ===================== Alertas.gs =====================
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


// ===================== Migracao.gs =====================
/**
 * Mudança para o Supabase.
 * 1) entrarManutencao()  → o sistema avisa "em atualização" e não aceita alterações (nada se perde no meio da cópia).
 * 2) migrarParaSupabase() → copia TODAS as abas da planilha + propriedades para o Supabase.
 * 3) ligarEncaminhamento() → este Apps Script passa a só repassar as chamadas para o Supabase
 *    (o link antigo, a Central de Demandas e quem estiver com a tela antiga aberta continuam funcionando).
 * Voltar atrás: desligarEncaminhamento() + sairManutencao().
 */
const SUPABASE_GEF = 'https://krlkencgakuaisyrxeho.supabase.co/functions/v1/gef';

function entrarManutencao() { PropertiesService.getScriptProperties().setProperty('MANUTENCAO', '1'); Logger.log('Em manutenção.'); }
function sairManutencao() { PropertiesService.getScriptProperties().deleteProperty('MANUTENCAO'); Logger.log('Fora de manutenção.'); }
function ligarEncaminhamento() { PropertiesService.getScriptProperties().setProperty('ENCAMINHAR_PARA', SUPABASE_GEF); Logger.log('Encaminhando para ' + SUPABASE_GEF); }
function desligarEncaminhamento() { PropertiesService.getScriptProperties().deleteProperty('ENCAMINHAR_PARA'); Logger.log('Encaminhamento desligado.'); }

/** Chamado no começo de api(): devolve a resposta do Supabase, o aviso de manutenção, ou null (segue normal). */
function desvio_(token, acao, dados) {
  const p = PropertiesService.getScriptProperties();
  const alvo = p.getProperty('ENCAMINHAR_PARA');
  if (alvo) {
    const r = UrlFetchApp.fetch(alvo, { method: 'post', contentType: 'text/plain;charset=utf-8', payload: JSON.stringify({ token: token, acao: acao, dados: dados || {} }), muteHttpExceptions: true });
    try { return JSON.parse(r.getContentText()); } catch (e) { return { ok: false, erro: 'Falha ao falar com o servidor novo. Tente de novo.' }; }
  }
  if (p.getProperty('MANUTENCAO')) return { ok: false, erro: 'O GEF está sendo atualizado agora. Volte em alguns minutos — nada do que já foi salvo se perde.' };
  return null;
}

/**
 * E-mails do sistema novo: o Supabase avisa o id; este Apps Script busca o e-mail lá (cada id só pode ser retirado
 * uma vez) e envia pela conta Google dona do projeto — o mesmo remetente de antes.
 */
function enviarEmailFila_(d) {
  const id = String((d && d.id) || '');
  if (!/^[0-9a-f-]{36}$/.test(id)) return { ok: false, erro: 'id inválido' };
  const r = JSON.parse(UrlFetchApp.fetch(SUPABASE_GEF + '?email=' + encodeURIComponent(id), { muteHttpExceptions: true }).getContentText() || '{}');
  if (!r.ok || !r.email) return { ok: false, erro: 'e-mail não encontrado ou já enviado' };
  const e = r.email;
  const o = { to: e.para, subject: e.assunto, htmlBody: e.html, name: e.nome || 'GEF' };
  if (e.cc) o.cc = e.cc;
  if (e.responder) o.replyTo = e.responder;
  MailApp.sendEmail(o);
  return { ok: true };
}

function migrarParaSupabase() {
  const s = ss_(), abas = {};
  Object.keys(ABAS).forEach(function (n) {
    const sh = s.getSheetByName(n), h = ABAS[n];
    if (!sh || sh.getLastRow() < 2) { abas[n] = []; return; }
    abas[n] = sh.getRange(2, 1, sh.getLastRow() - 1, h.length).getDisplayValues()
      .filter(function (r) { return r.some(function (x) { return x !== ''; }); });
  });
  const props = PropertiesService.getScriptProperties().getProperties();
  ['MANUTENCAO', 'ENCAMINHAR_PARA'].forEach(function (k) { delete props[k]; });
  const r = UrlFetchApp.fetch(SUPABASE_GEF, { method: 'post', contentType: 'text/plain;charset=utf-8', payload: JSON.stringify({ acao: '__importar', abas: abas, props: props }), muteHttpExceptions: true });
  const resumo = {}; Object.keys(abas).forEach(function (n) { resumo[n] = abas[n].length; });
  Logger.log('Enviado: ' + JSON.stringify(resumo));
  Logger.log('Resposta: ' + r.getContentText());
  return r.getContentText();
}


// ===================== Regras.gs =====================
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
