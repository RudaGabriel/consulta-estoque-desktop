"use strict";
/**
 * diagnostico.js
 * @version 1.0.0
 * @author Ruda Gabriel
 * @description Monta o diagnóstico de leitura em texto (aplicativo, modo e banco, estoque em memória,
 *              colunas lidas, leituras recentes e linhas úteis do log) para o administrador copiar ou
 *              enviar ao GitHub, e o endereço da página de novo relato (issue) do projeto.
 *              Funções puras: não leem arquivos nem a rede. Nunca inclui senhas (a do Firebird e a
 *              do administrador nem entram na seleção de campos; qualquer trecho parecido no log é
 *              coberto) nem a pasta de dados (traz o nome do usuário do Windows).
 *
 * @changelog
 *   (Histórico completo das versões: CHANGELOG.md no repositório.)
 *   1.0.0 — Primeira versão.
 */

const VERSAO = "1.0.0";
const REPOSITORIO = "RudaGabriel/consulta-estoque-desktop";
const MAX_LINHAS_LEITURAS = 40;
const MAX_LINHAS_LOG = 25;
const MAX_LINHA_LOG = 220;
// Linhas do log que ajudam a localizar o erro (o resto é ruído).
const LOG_UTIL = /\[BUSCA\]|\[ERRO\]|\[AVISO\]|Estoque carregado|Banco encontrado|iniciado|Configuração salva/;

const p2 = n => String(n).padStart(2, "0");
const dataHora = d => p2(d.getDate()) + "/" + p2(d.getMonth() + 1) + "/" + d.getFullYear() + " " + p2(d.getHours()) + ":" + p2(d.getMinutes()) + ":" + p2(d.getSeconds());
const sim = v => (v ? "sim" : "não");

/** Nome do modo como aparece na tela. */
function nomeDoModo(cfg) {
    const c = cfg || {};
    if (c.modo === "direto") return "Leitura direta";
    return c.metodoCopia === "instantaneo" ? "Instantâneo" : "Cópia do banco";
}

/** Há quanto tempo (em português) o instante `quando` ocorreu, em relação a `agora`. */
function haQuanto(quando, agora) {
    const t = Number(quando);
    if (!t) return "nunca";
    const min = Math.max(0, Math.round((agora.getTime() - t) / 60000));
    if (min < 1) return "agora há pouco";
    if (min < 90) return "há " + min + " min";
    const h = Math.round(min / 60);
    return h < 48 ? "há " + h + " h" : "há " + Math.round(h / 24) + " dias";
}

const escaparRegex = t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Troca por "***" qualquer senha conhecida e trechos "fbPass: ..." / "senhaAdmin: ..." do texto.
 * Senha com 8 caracteres ou mais é trocada em qualquer lugar; as mais curtas (4 a 7) só quando
 * aparecem como palavra inteira, para não transformar pedaços de códigos e datas em "***" (o que
 * permitiria deduzir a senha). Senha com menos de 4 caracteres não é procurada no texto: só o
 * trecho "fbPass: ..." é coberto (a senha nunca é gravada no log nem entra na seleção de campos).
 */
function semSegredos(texto, segredos) {
    let t = String(texto == null ? "" : texto);
    t = t.replace(/("?(?:fbPass|senhaAdmin|password|senha)"?\s*[:=]\s*)("[^"]*"|[^\s,;}|]+)/gi, '$1"***"');
    (Array.isArray(segredos) ? segredos : []).forEach(s => {
        const v = String(s == null ? "" : s);
        if (v.length >= 8) t = t.split(v).join("***");
        else if (v.length >= 4) t = t.replace(new RegExp("(^|[^A-Za-z0-9_])" + escaparRegex(v) + "(?![A-Za-z0-9_])", "g"), "$1***");
    });
    return t;
}

/**
 * Tira de uma linha o que identifica a pessoa: o trecho "Dados em <pasta>" (a pasta de dados
 * fica no perfil do usuário do Windows) e o nome do usuário em qualquer caminho de perfil.
 * Vale para UMA linha (o primeiro filtro corta até o fim dela).
 */
function semCaminhoPessoal(texto) {
    return String(texto == null ? "" : texto)
        .replace(/[\s—-]*Dados em .*$/i, "")
        .replace(/([A-Za-z]:[\\/]+Users[\\/]+)[^\\/"',;)]+/gi, "$1***")
        .replace(/(\/(?:home|Users)\/)[^\/"',;)]+/g, "$1***");
}

/**
 * Texto do diagnóstico.
 * d: { app, config, status, leitura, leituras[], resumoLeituras, log[], agora, segredos[] }
 *   app: { versao, variante, sistema, electron, chrome, node, demo, portatil, quiosque }
 *   config: configuração do aplicativo (só campos de modo e conexão são lidos)
 *   status: motor.status();  leitura: motor.resumoLeitura()
 */
function montarDiagnostico(d) {
    const x = d || {};
    const app = x.app || {};
    const cfg = x.config || {};
    const st = x.status || {};
    const lt = x.leitura || {};
    const agora = x.agora instanceof Date ? x.agora : new Date();
    const L = [];
    L.push("DIAGNÓSTICO DE LEITURA — Consulta Estoque " + (app.versao || "?") + " (" + (app.variante || "?") + ")");
    L.push("Gerado em " + dataHora(agora) + ". Sem senhas.");
    L.push("");
    L.push("1. APLICATIVO");
    L.push("   Sistema: " + (app.sistema || "?") + " | Electron " + (app.electron || "?") + " | Chromium " + (app.chrome || "?") + " | Node " + (app.node || "?"));
    L.push("   Portátil: " + sim(app.portatil) + " | Quiosque: " + sim(app.quiosque) + " | Demonstração: " + sim(app.demo));
    L.push("");
    L.push("2. MODO E BANCO");
    L.push("   Modo: " + nomeDoModo(cfg) + (st.metodoEfetivo ? " (leitura efetiva: " + st.metodoEfetivo + ")" : ""));
    if (st.fonte) L.push("   Banco: " + st.fonte.host + ":" + (cfg.fbPorta || 3050) + " " + st.fonte.caminho + " | Usuário do Firebird: " + (cfg.fbUser || "?"));
    else L.push("   Banco: (nenhum configurado)");
    L.push("   Endereço encontrado automaticamente: " + sim(cfg.fbHostAuto) + " | Servidor fixo: " + sim(cfg.fbHostFixo) + " | Meta da busca: " + (cfg.metaBusca || "rede"));
    L.push("   Reler o produto ao abrir: " + sim(cfg.diretoItemAoVivo) + " | Intervalo: " + (cfg.modo === "direto" ? (cfg.diretoRecarregarSeg || "?") + " s" : (cfg.copiaACadaMin || "?") + " min"));
    if (st.firebird && (st.firebird.servidor || st.firebird.local)) L.push("   Firebird do servidor: " + (st.firebird.servidor || "?") + " | deste computador: " + (st.firebird.local || "não instalado"));
    L.push("");
    L.push("3. ESTOQUE EM MEMÓRIA");
    L.push("   Situação: " + (st.estado || "?") + (st.mensagem ? " — " + st.mensagem : ""));
    L.push("   Itens: " + (st.itens || 0) + (st.tabela ? " da tabela " + st.tabela : "") + " | Carregado: " + (st.carregadoEm ? dataHora(new Date(st.carregadoEm)) + " (" + haQuanto(st.carregadoEm, agora) + ")" : "nunca") +
        (st.dadosDoDisco ? " | veio do disco (ainda não atualizado)" : ""));
    if (st.erro) L.push("   Último erro: " + st.erro);
    L.push("   Releitura do produto aberto: " + (lt.itemAoVivo ? "disponível" : "indisponível" + (lt.motivoSemAoVivo ? " (" + lt.motivoSemAoVivo + ")" : "")) + " | Falhas seguidas: " + (lt.falhasSeguidas || 0));
    L.push("");
    L.push("4. COLUNAS LIDAS");
    const p = lt.papeis || null;
    if (!p) L.push("   (estoque ainda não carregado)");
    else L.push("   código: " + (p.codigo || "—") + " | descrição: " + (p.descricao || "—") + " | barras: " + (p.barras || "—") + " | estoque: " + (p.qtd || "—") + " | preço: " + (p.preco || "—"));
    L.push("");
    const r = x.resumoLeituras || {};
    L.push("5. LEITURAS RECENTES (desde a abertura: " + (r.total || 0) + " | ao vivo: " + (r.vivo || 0) + " | da lista: " + (r.lista || 0) + " | erros: " + (r.erros || 0) + ")");
    L.push("   via=vivo: valor relido do banco naquele instante; via=lista: valor da última leitura (o motivo vem entre parênteses).");
    L.push("   lista=#N: carga da lista usada (veja a linha \"lista #N\"); mudou=: colunas que diferiam entre a lista e o banco; rep=: cadastros com o mesmo código;");
    L.push("   q=: texto lido pelo leitor; alt= e venda=: datas do cadastro, como o banco as entrega; idade=: há quanto tempo a lista foi lida.");
    L.push("   O registro guarda no máximo 7 dias (as últimas 1000 leituras); aqui constam as 40 mais recentes.");
    const leit = (Array.isArray(x.leituras) ? x.leituras : []).slice(-MAX_LINHAS_LEITURAS);
    if (!leit.length) L.push("   Nenhuma leitura registrada.");
    leit.forEach(l => L.push("   " + l));
    L.push("");
    L.push("6. LOG (linhas úteis)");
    const log = (Array.isArray(x.log) ? x.log : []).filter(l => LOG_UTIL.test(String(l))).slice(-MAX_LINHAS_LOG);
    if (!log.length) L.push("   Nenhuma linha.");
    log.forEach(l => L.push("   " + String(l).slice(0, MAX_LINHA_LOG)));
    // Todas as linhas (banco, situação, último erro, leituras e log) passam pelos dois filtros:
    // um .FDB em C:\Users\<nome>\... não pode expor o nome do usuário do Windows.
    return semSegredos(L.join("\r\n").split(/\r?\n/).map(semCaminhoPessoal).join("\r\n") + "\r\n", x.segredos);
}

/**
 * Página de novo relato (issue) do projeto. O endereço leva só um modelo curto (o diagnóstico
 * completo vai para a área de transferência, para o endereço não passar de ~2 mil caracteres, o
 * limite que alguns navegadores e o Windows aceitam). Devolve { titulo, corpo, url }.
 */
function montarIssue(dados) {
    const v = dados || {};
    const titulo = "Diagnóstico de leitura — versão " + (v.versao || "?");
    const corpo = [
        "Diagnóstico gerado pelo aplicativo (versão " + (v.versao || "?") + ", " + (v.variante || "?") + ").",
        "",
        "**O que aconteceu** (informe o código do produto, o preço que o aplicativo mostra e o preço correto):",
        "",
        "",
        "**Diagnóstico completo** (já copiado pelo aplicativo: cole abaixo com Ctrl+V):",
        "",
        "```",
        "",
        "```",
        ""
    ].join("\n");
    const url = "https://github.com/" + REPOSITORIO + "/issues/new?title=" + encodeURIComponent(titulo) + "&body=" + encodeURIComponent(corpo);
    return { titulo, corpo, url };
}

module.exports = { VERSAO, REPOSITORIO, montarDiagnostico, montarIssue, nomeDoModo, haQuanto, semSegredos, semCaminhoPessoal };
