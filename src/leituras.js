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
 *              texto lido pelo leitor). Guarda só as últimas 150 linhas (cerca de 25 KB; no máximo 45 KB), em
 *              memória e no arquivo leituras.log da pasta de dados, gravado no máximo a cada 8
 *              segundos. Nunca recebe nem grava senhas e nunca lança erro.
 *
 * @changelog
 *   (Histórico completo das versões: CHANGELOG.md no repositório.)
 *   1.0.0 — Primeira versão.
 */

const fs = require("fs");
const path = require("path");

const VERSAO = "1.0.0";
const ARQUIVO = "leituras.log";
const MAX_LINHAS = 150;
const MAX_CARACTERES = 300;      // por linha
const ESPERA_GRAVAR_MS = 8000;

const p2 = n => String(n).padStart(2, "0");

/** "17/12 10:32:05" (hora local). */
function quando(d) {
    return p2(d.getDate()) + "/" + p2(d.getMonth() + 1) + " " + p2(d.getHours()) + ":" + p2(d.getMinutes()) + ":" + p2(d.getSeconds());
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
 *           mesmo código / código de barras), alterado, ultVenda, q, achados, ms }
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
        if (e.q) p.push("q=" + aspas(e.q, 30) + (finito(e.achados) ? " achados=" + Math.round(e.achados) : ""));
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
    const espera = o.esperaMs != null ? Math.max(0, Number(o.esperaMs)) : ESPERA_GRAVAR_MS;
    const arquivo = pasta ? path.join(pasta, ARQUIVO) : null;
    let linhas = [];
    let sujo = false;
    let timer = null;
    const contagem = { total: 0, vivo: 0, lista: 0, erros: 0, desde: agora().getTime() };

    // Retoma as linhas do uso anterior (o quiosque reabre todo dia).
    if (arquivo) {
        try {
            linhas = fs.readFileSync(arquivo, "utf8").split(/\r?\n/).map(l => limpar(l, MAX_CARACTERES)).filter(Boolean).slice(-max);
        } catch (_) { linhas = []; }
    }

    function gravar() {
        if (timer) { clearTimeout(timer); timer = null; }
        if (!arquivo || !sujo) return;
        sujo = false;
        const texto = linhas.join("\r\n") + "\r\n";
        try {
            fs.mkdirSync(pasta, { recursive: true });
            const tmp = arquivo + ".tmp";
            fs.writeFileSync(tmp, texto, "utf8");
            try { fs.renameSync(tmp, arquivo); }
            catch (_) { fs.writeFileSync(arquivo, texto, "utf8"); try { fs.unlinkSync(tmp); } catch (__) {} }
        } catch (_) { /* disco cheio ou sem permissão: o registro em memória continua */ }
    }

    function registrar(ev) {
        try {
            const e = ev && typeof ev === "object" ? ev : {};
            linhas.push(formatarLinha(e, agora()));
            if (linhas.length > max) linhas.splice(0, linhas.length - max);
            contagem.total++;
            if (e.tipo === "item") contagem[e.via === "vivo" ? "vivo" : "lista"]++;
            if (e.tipo === "erro") contagem.erros++;
            if (arquivo) {
                sujo = true;
                if (!timer) {
                    timer = setTimeout(gravar, espera);
                    if (timer.unref) timer.unref();
                }
            }
        } catch (_) { /* o registro nunca pode atrapalhar a consulta */ }
    }

    return {
        arquivo,
        registrar,
        /** Últimas `n` linhas (mais antiga primeiro). */
        ultimas: n => (n > 0 ? linhas.slice(-Math.floor(n)) : linhas.slice()),
        /** Contagem desde que o aplicativo abriu. */
        resumo: () => Object.assign({}, contagem),
        gravar,
        encerrar: gravar
    };
}

module.exports = { VERSAO, ARQUIVO, MAX_LINHAS, criarLeituras, formatarLinha, quando };
