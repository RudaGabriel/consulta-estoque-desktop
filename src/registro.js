"use strict";
/**
 * registro.js
 * @version 1.1.0
 * @author Ruda Gabriel
 * @description Log do aplicativo (consulta-estoque.log, na pasta de dados), com
 *              rotação automática em 2 MB, retenção de no máximo 7 dias (linhas mais
 *              antigas são apagadas ao abrir e a cada 6 horas, no arquivo atual e no
 *              rotacionado) e as últimas linhas em memória para a tela de
 *              Diagnóstico. Nunca lança erro.
 *
 * @changelog
 *   (Histórico completo das versões: CHANGELOG.md no repositório.)
 *   1.1.0 — Retenção de no máximo 7 dias: podarPorIdade() apaga as linhas antigas do log (e o
 *           arquivo rotacionado, se ficar vazio) ao abrir e a cada 6 horas, sem perder linhas
 *           gravadas ao mesmo tempo por outro processo (o vigia).
 */

const fs = require("fs");
const path = require("path");

const VERSAO = "1.1.0";
const MAX_BYTES = 2 * 1024 * 1024;
const EM_MEMORIA = 400;
const RETENCAO_DIAS = 7;                       // idade máxima das linhas guardadas em disco
const PODAR_A_CADA_MS = 6 * 3600 * 1000;       // conferência periódica (aplicativo aberto por semanas)
const DIA_MS = 86400000;
const PREFIXO = /^\[(\d{2})-(\d{2})-(\d{4})\] \[(\d{2}):(\d{2}):(\d{2})\]/;

function carimbo(d) {
    d = d || new Date();
    const p = n => String(n).padStart(2, "0");
    return "[" + p(d.getDate()) + "-" + p(d.getMonth() + 1) + "-" + d.getFullYear() + "] [" +
        p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds()) + "]";
}

/** Instante (ms) da data e hora no começo da linha do log, ou NaN se a linha não começa por elas. */
function instanteDaLinha(linha) {
    const m = PREFIXO.exec(linha);
    if (!m) return NaN;
    const [d, mes, a, h, mi, se] = m.slice(1).map(Number);
    if (mes < 1 || mes > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || se > 59) return NaN;
    return new Date(a, mes - 1, d, h, mi, se).getTime();
}

/**
 * Apaga de `arquivo` as linhas mais antigas que `dias` (padrão 7). Linha sem data (continuação)
 * acompanha a anterior; linhas vazias ou só com caracteres nulos (queda de energia) são
 * descartadas. Arquivo que ficaria vazio é apagado. Não mexe no arquivo se outro processo
 * (o vigia) gravou nele durante a poda: tenta novamente na próxima conferência.
 * opcoes: { dias, agora (ms), depoisDeLer() (testes) }. Devolve { removidas, apagado }. Nunca lança erro.
 */
function podarPorIdade(arquivo, opcoes) {
    const o = opcoes || {};
    const vazio = { removidas: 0, apagado: false };
    try {
        try { fs.unlinkSync(arquivo + ".podando"); } catch (_) {}      // sobra de uma poda interrompida (queda de energia)
        const dias = o.dias > 0 ? o.dias : RETENCAO_DIAS;
        const corte = (o.agora != null ? Number(o.agora) : Date.now()) - dias * DIA_MS;
        const antes = fs.statSync(arquivo);
        const linhas = fs.readFileSync(arquivo, "utf8").split(/\r?\n/);
        if (linhas.length && linhas[linhas.length - 1] === "") linhas.pop();
        if (typeof o.depoisDeLer === "function") o.depoisDeLer();
        const manter = [];
        let acompanha = false;                 // a linha anterior (com data) está dentro do prazo?
        let removidas = 0;
        for (const l of linhas) {
            const t = instanteDaLinha(l);
            if (!isNaN(t)) acompanha = t >= corte;
            else if (!l.replace(/[\s\u0000]+/g, "")) { removidas++; continue; }
            if (acompanha) manter.push(l); else removidas++;
        }
        if (!removidas) return vazio;
        const igual = () => { const d = fs.statSync(arquivo); return d.size === antes.size && d.mtimeMs === antes.mtimeMs; };
        if (!manter.length) {
            if (!igual()) return vazio;
            fs.unlinkSync(arquivo);
            return { removidas, apagado: true };
        }
        const tmp = arquivo + ".podando";
        try {
            fs.writeFileSync(tmp, manter.join("\r\n") + "\r\n", "utf8");
            if (!igual()) return vazio;
            fs.renameSync(tmp, arquivo);
            return { removidas, apagado: false };
        } finally {
            // Qualquer falha (disco cheio, log rotacionado ou apagado durante a poda) não deixa o temporário.
            try { fs.unlinkSync(tmp); } catch (_) {}
        }
    } catch (_) { return vazio; }
}

function criarRegistro(pasta, opcoes) {
    const o = opcoes || {};
    const arquivo = pasta ? path.join(pasta, "consulta-estoque.log") : null;
    const ultimas = [];
    const ouvintes = new Set();
    let escritas = 0;
    if (pasta) { try { fs.mkdirSync(pasta, { recursive: true }); } catch (_) {} }

    /** Poda o arquivo atual e o rotacionado (linhas com mais de 7 dias). */
    const podar = () => {
        if (!arquivo) return;
        const op = { dias: o.retencaoDias, agora: o.agora ? o.agora() : undefined };
        podarPorIdade(arquivo, op);
        podarPorIdade(arquivo + ".1", op);
    };
    // Só a instância principal poda (a segunda cópia do aplicativo sai logo e nunca mexe nos arquivos).
    const podaAtiva = o.podar !== false;
    if (podaAtiva) podar();
    const intervalo = o.podarACadaMs != null ? Number(o.podarACadaMs) : PODAR_A_CADA_MS;
    if (podaAtiva && arquivo && intervalo > 0) {
        const t = setInterval(podar, intervalo);
        if (t.unref) t.unref();
    }

    const rotacionar = () => {
        try {
            if (fs.statSync(arquivo).size <= MAX_BYTES) return;
            try { fs.unlinkSync(arquivo + ".1"); } catch (_) {}
            fs.renameSync(arquivo, arquivo + ".1");
        } catch (_) {}
    };

    function escrever(categoria, msg) {
        const texto = String(msg == null ? "" : msg).replace(/[\r\n]+/g, " | ").slice(0, 4000);
        const linha = carimbo() + " [" + categoria + "] " + texto;
        ultimas.push(linha);
        if (ultimas.length > EM_MEMORIA) ultimas.splice(0, ultimas.length - EM_MEMORIA);
        if (arquivo) {
            if (escritas++ % 50 === 0) rotacionar();
            try { fs.appendFileSync(arquivo, linha + "\r\n"); } catch (_) {}
        }
        if (o.console) { try { process.stdout.write(linha + "\n"); } catch (_) {} }
        for (const f of ouvintes) { try { f(linha); } catch (_) {} }
        return linha;
    }

    return {
        arquivo,
        info: m => escrever("INFO", m),
        aviso: m => escrever("AVISO", m),
        erro: m => escrever("ERRO", m),
        busca: m => escrever("BUSCA", m),
        copia: m => escrever("COPIA", m),
        ultimas: () => ultimas.slice(),
        podar,
        aoEscrever(f) { ouvintes.add(f); return () => ouvintes.delete(f); }
    };
}

module.exports = { VERSAO, RETENCAO_DIAS, criarRegistro, carimbo, podarPorIdade, instanteDaLinha };
