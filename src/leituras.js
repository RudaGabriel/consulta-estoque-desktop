"use strict";
/**
 * leituras.js
 * @version 1.0.0
 * @author Ruda Gabriel
 * @description Log de leitura COMPACTO do quiosque: cada produto aberto no cartão de preço e cada
 *              carga da lista viram UMA linha de pares chave=valor, fáceis de ler e de cruzar
 *              depois (código, código de barras, preço e estoque lidos, de qual carga da lista, se
 *              o valor foi relido do banco naquele instante ou veio da lista e por quê, quais
 *              colunas mudaram entre a lista e o banco, cadastros repetidos, datas do cadastro e o
 *              texto lido pelo leitor). Guarda só as últimas 1000 linhas E no máximo 7 dias (o que
 *              vier primeiro; cerca de 170 KB, no máximo 300 KB), em memória e no arquivo
 *              leituras.log da pasta de dados, gravado no máximo a cada 8 segundos. As linhas
 *              mais antigas que 7 dias são apagadas ao abrir, ao registrar e a cada 6 horas.
 *              Erros idênticos em sequência (servidor fora do ar) ocupam uma linha só, com o
 *              contador "(×N, última ...)". Nunca recebe nem grava senhas e nunca lança erro.
 *
 * @changelog
 *   (Histórico completo das versões: CHANGELOG.md no repositório.)
 *   1.0.0 — Primeira versão.
 */

const fs = require("fs");
const path = require("path");

const VERSAO = "1.0.0";
const ARQUIVO = "leituras.log";
const MAX_LINHAS = 1000;
const RETENCAO_DIAS = 7;         // idade máxima das linhas (também o limite do espaço em disco do usuário)
const PODAR_A_CADA_MS = 6 * 3600 * 1000;
const DIA_MS = 86400000;
const MAX_CARACTERES = 300;      // por linha
const ESPERA_GRAVAR_MS = 8000;

const p2 = n => String(n).padStart(2, "0");

/** "17/12/2026 10:32:05" (hora local; o ano permite apagar as linhas com mais de 7 dias). */
function quando(d) {
    return p2(d.getDate()) + "/" + p2(d.getMonth() + 1) + "/" + d.getFullYear() + " " + p2(d.getHours()) + ":" + p2(d.getMinutes()) + ":" + p2(d.getSeconds());
}

const PREFIXO = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2}) /;

/** Instante (ms) no começo de uma linha do registro, ou NaN se a linha não começa por data e hora válidas. */
function instanteDaLinha(linha) {
    const m = PREFIXO.exec(String(linha));
    if (!m) return NaN;
    const [d, mes, a, h, mi, se] = m.slice(1).map(Number);
    if (mes < 1 || mes > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || se > 59) return NaN;
    return new Date(a, mes - 1, d, h, mi, se).getTime();
}

/** Texto numa linha só, sem caracteres de controle, com tamanho máximo. */
function limpar(v, max) {
    const t = String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ").replace(/\s+/g, " ").trim();
    return t.length > max ? t.slice(0, Math.max(0, max - 1)) + "…" : t;
}

const numero = (n, casas) => (typeof n === "number" && isFinite(n) ? n.toFixed(casas).replace(".", ",") : "—");
const quantidade = n => (typeof n === "number" && isFinite(n) ? String(Math.round(n * 1000) / 1000).replace(".", ",") : "—");
const finito = n => typeof n === "number" && isFinite(n);
const aspas = (v, max) => '"' + limpar(v, max).replace(/"/g, "'") + '"';

/** Colunas que mudaram (até 5 nomes), "nada" quando a lista não tinha nenhuma diferença. */
function nomesMudados(lista) {
    if (!lista.length) return "nada";
    const nomes = lista.slice(0, 5).map(n => limpar(n, 20));
    return nomes.join(",") + (lista.length > 5 ? ",+" + (lista.length - 5) : "");
}

/**
 * Evento → linha. Tipos:
 *   item  { codigo, barras, referencia, descricao, preco, qtd, precoLista, qtdLista (só se diferentes
 *           dos da lista), via ("vivo"|"lista"), motivo, lista (nº da carga da lista), modo,
 *           idadeMin, mudou[] (nomes das colunas que diferiam), rep, repBarras (cadastros com o
 *           mesmo código / código de barras), alterado, ultVenda, q, encontrados, ms }
 *   lista { seq, itens, origem, tabela, banco, precoColuna, carregadoEm, ignorados, ms }
 *   erro  { mensagem }
 *   outro { mensagem }
 */
function formatarLinha(ev, quandoData) {
    const e = ev && typeof ev === "object" ? ev : {};
    const agora = quandoData instanceof Date ? quandoData : new Date();
    const hora = quando(agora);
    let corpo;
    if (e.tipo === "item") {
        const via = e.via === "vivo" ? "vivo" : "lista";
        const p = ["item", "cod=" + limpar(e.codigo, 20)];
        if (e.barras) p.push("barras=" + limpar(e.barras, 20));
        if (e.referencia) p.push("ref=" + limpar(e.referencia, 20));
        p.push(aspas(e.descricao, 32));
        p.push("R$" + numero(e.preco, 2) + (finito(e.precoLista) ? " (lista R$" + numero(e.precoLista, 2) + ")" : ""));
        p.push("qtd=" + quantidade(e.qtd) + (finito(e.qtdLista) ? " (lista " + quantidade(e.qtdLista) + ")" : ""));
        p.push("via=" + via);
        if (e.motivo) p.push("(" + limpar(e.motivo, 70) + ")");
        if (e.lista != null && e.lista !== "") p.push("lista=#" + limpar(e.lista, 6));
        if (e.modo) p.push("modo=" + limpar(e.modo, 12));
        if (via === "lista" && finito(e.idadeMin)) p.push("idade=" + (e.idadeMin < 1 ? "<1" : Math.round(e.idadeMin)) + "min");
        if (Array.isArray(e.mudou)) p.push("mudou=" + nomesMudados(e.mudou));
        if (finito(e.rep) && e.rep > 1) p.push("rep=" + Math.round(e.rep));
        if (finito(e.repBarras) && e.repBarras > 1) p.push("repBarras=" + Math.round(e.repBarras));
        if (e.alterado) p.push("alt=" + limpar(e.alterado, 16));
        if (e.ultVenda) p.push("venda=" + limpar(e.ultVenda, 10));
        if (e.q) p.push("q=" + aspas(e.q, 30) + (finito(e.encontrados) ? " encontrados=" + Math.round(e.encontrados) : ""));
        if (finito(e.ms)) p.push("ms=" + Math.max(0, Math.round(e.ms)));
        corpo = p.join(" ");
    } else if (e.tipo === "lista") {
        const p = ["lista"];
        if (e.seq != null && e.seq !== "") p.push("#" + limpar(e.seq, 6));
        p.push((finito(e.itens) ? e.itens : "?") + " itens");
        if (e.origem) p.push("(" + limpar(e.origem, 30) + ")");
        if (e.tabela) p.push("tabela=" + limpar(e.tabela, 24));
        if (e.precoColuna) p.push("preço=" + limpar(e.precoColuna, 30));
        if (e.banco) p.push("banco=" + limpar(e.banco, 90));
        if (finito(e.carregadoEm) && e.carregadoEm > 0) {
            const dt = new Date(e.carregadoEm);
            if (!isNaN(dt.getTime())) {
                const dif = Math.round((agora.getTime() - dt.getTime()) / 60000);
                p.push("dados=" + quando(dt) + (dif >= 2 ? " (há " + dif + " min)" : ""));
            }
        }
        if (finito(e.ignorados) && e.ignorados > 0) p.push("ignorados=" + Math.round(e.ignorados));
        if (finito(e.ms)) p.push("ms=" + Math.max(0, Math.round(e.ms)));
        corpo = p.join(" ");
    } else if (e.tipo === "erro") {
        corpo = "erro " + limpar(e.mensagem, 200);
    } else {
        corpo = "nota " + limpar(e.mensagem, 200);
    }
    return limpar(hora + " " + corpo, MAX_CARACTERES);
}

/**
 * Cria o registro de leituras. `pasta` (opcional): onde gravar leituras.log; sem ela, só em memória.
 * opcoes: { agora() → Date, maxLinhas, esperaMs } (para testes).
 */
function criarLeituras(pasta, opcoes) {
    const o = opcoes || {};
    const agora = typeof o.agora === "function" ? o.agora : () => new Date();
    const max = Number(o.maxLinhas) > 0 ? Math.floor(Number(o.maxLinhas)) : MAX_LINHAS;
    const dias = Number(o.retencaoDias) > 0 ? Number(o.retencaoDias) : RETENCAO_DIAS;
    const espera = o.esperaMs != null ? Math.max(0, Number(o.esperaMs)) : ESPERA_GRAVAR_MS;
    const intervaloPoda = o.podarACadaMs != null ? Number(o.podarACadaMs) : PODAR_A_CADA_MS;
    const arquivo = pasta ? path.join(pasta, ARQUIVO) : null;
    let linhas = [];
    let tempos = [];                 // instante de cada linha (mesma posição de `linhas`)
    let sujo = false;
    let timer = null;
    let timerPoda = null;
    const contagem = { total: 0, vivo: 0, lista: 0, erros: 0, desde: agora().getTime() };
    const corte = () => agora().getTime() - dias * DIA_MS;

    function agendarGravacao() {
        if (!arquivo) return;
        sujo = true;
        if (!timer) {
            timer = setTimeout(gravar, espera);
            if (timer.unref) timer.unref();
        }
    }

    /** Apaga as linhas com mais de `dias` dias. Devolve quantas saíram. */
    function podar() {
        const c = corte();
        if (!tempos.some(t => t < c)) return 0;
        const l2 = [], t2 = [];
        for (let k = 0; k < linhas.length; k++) if (tempos[k] >= c) { l2.push(linhas[k]); t2.push(tempos[k]); }
        const n = linhas.length - l2.length;
        linhas = l2; tempos = t2;
        if (n) agendarGravacao();
        return n;
    }

    // Retoma as linhas do uso anterior (o quiosque reabre todo dia), já sem as de mais de 7 dias.
    if (arquivo) {
        try { fs.unlinkSync(arquivo + ".tmp"); } catch (_) {}      // sobra de uma gravação interrompida
        try {
            const c = corte();
            const lidas = fs.readFileSync(arquivo, "utf8").split(/\r?\n/).map(l => limpar(l, MAX_CARACTERES)).filter(Boolean);
            for (const l of lidas) {
                const t = instanteDaLinha(l);
                if (!isNaN(t) && t >= c) { linhas.push(l); tempos.push(t); }
            }
            if (linhas.length > max) { linhas = linhas.slice(-max); tempos = tempos.slice(-max); }
            if (linhas.length !== lidas.length) agendarGravacao();   // o arquivo tinha linhas antigas ou ilegíveis
        } catch (_) { linhas = []; tempos = []; }
    }
    if (arquivo && intervaloPoda > 0) {
        timerPoda = setInterval(podar, intervaloPoda);
        if (timerPoda.unref) timerPoda.unref();
    }

    function gravar() {
        if (timer) { clearTimeout(timer); timer = null; }
        if (!arquivo || !sujo) return;
        const tmp = arquivo + ".tmp";
        try {
            if (!linhas.length) { try { fs.unlinkSync(arquivo); } catch (_) {} sujo = false; return; }   // nada a guardar: sem arquivo
            const texto = linhas.join("\r\n") + "\r\n";
            fs.mkdirSync(pasta, { recursive: true });
            fs.writeFileSync(tmp, texto, "utf8");
            try { fs.renameSync(tmp, arquivo); }
            catch (_) { fs.writeFileSync(arquivo, texto, "utf8"); try { fs.unlinkSync(tmp); } catch (__) {} }
            sujo = false;
        } catch (_) {
            // Disco cheio ou sem permissão: o registro em memória continua, a marca de pendência fica
            // (a próxima leitura registrada e o encerramento tentam gravar novamente) e o temporário sai.
            try { fs.unlinkSync(tmp); } catch (__) {}
        }
    }

    /**
     * Erro idêntico ao da última linha (ex.: servidor fora do ar, repetido a cada 30 s a 10 min):
     * em vez de encher o registro, a mesma linha ganha "(×N, última <data e hora>)".
     */
    let ultimoErro = null;          // { msg, base, linha, n }
    function juntarErro(e, quandoEv) {
        const msg = limpar(e.mensagem, 200);
        if (!ultimoErro || ultimoErro.msg !== msg || !linhas.length || linhas[linhas.length - 1] !== ultimoErro.linha) return false;
        ultimoErro.n++;
        const sufixo = " (×" + ultimoErro.n + ", última " + quando(quandoEv) + ")";
        const nova = limpar(ultimoErro.base, MAX_CARACTERES - sufixo.length) + sufixo;
        linhas[linhas.length - 1] = nova;     // o instante em `tempos` continua o da primeira ocorrência
        ultimoErro.linha = nova;
        return true;
    }

    function registrar(ev) {
        try {
            const e = ev && typeof ev === "object" ? ev : {};
            const quandoEv = agora();
            if (!(e.tipo === "erro" && juntarErro(e, quandoEv))) {
                const linha = formatarLinha(e, quandoEv);
                linhas.push(linha);
                tempos.push(quandoEv.getTime());
                ultimoErro = e.tipo === "erro" ? { msg: limpar(e.mensagem, 200), base: linha, linha, n: 1 } : null;
                if (linhas.length > max) { linhas.splice(0, linhas.length - max); tempos.splice(0, tempos.length - max); }
                if (tempos[0] < corte()) podar();
            }
            contagem.total++;
            if (e.tipo === "item") contagem[e.via === "vivo" ? "vivo" : "lista"]++;
            if (e.tipo === "erro") contagem.erros++;
            agendarGravacao();
        } catch (_) { /* o registro nunca pode atrapalhar a consulta */ }
    }

    return {
        arquivo,
        registrar,
        /** Últimas `n` linhas (mais antiga primeiro). */
        ultimas: n => (n > 0 ? linhas.slice(-Math.floor(n)) : linhas.slice()),
        /** Contagem desde que o aplicativo abriu. */
        resumo: () => Object.assign({}, contagem),
        podar,
        gravar,
        encerrar() { if (timerPoda) { clearInterval(timerPoda); timerPoda = null; } gravar(); }
    };
}

module.exports = { VERSAO, ARQUIVO, MAX_LINHAS, RETENCAO_DIAS, criarLeituras, formatarLinha, quando, instanteDaLinha };
