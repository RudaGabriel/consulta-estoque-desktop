"use strict";
/**
 * limpeza.js
 * @version 1.0.0
 * @author Ruda Gabriel
 * @description Apaga os instaladores baixados há mais de 7 dias nas pastas temporárias do
 *              aplicativo (atualizações do aplicativo e instalador do Firebird), para não
 *              ocuparem o espaço do disco do usuário: cada arquivo tem dezenas de megabytes e
 *              não é mais usado depois da instalação. Só remove arquivos comuns (nunca pastas
 *              nem atalhos) com extensão de instalador ou de download incompleto, só dentro de
 *              pasta cujo nome começa por "ConsultaEstoque-" e nunca lança erro.
 *
 * @changelog
 *   (Histórico completo das versões: CHANGELOG.md no repositório.)
 *   1.0.0 — Primeira versão.
 */

const fs = require("fs");
const path = require("path");

const VERSAO = "1.0.0";
const RETENCAO_DIAS = 7;
const DIA_MS = 86400000;
const NOME_PASTA = /^ConsultaEstoque-[A-Za-z0-9._-]+$/;
const NOME_ARQUIVO = /^[A-Za-z0-9._() -]+\.(exe|msi|zip|baixando|tmp)$/i;

/**
 * Apaga de `pasta` os arquivos de instalador com mais de `dias` dias (padrão 7, pela data de
 * modificação) e, se a pasta ficar vazia, a própria pasta.
 * opcoes: { dias, agora (ms) }. Devolve { removidos, bytes }.
 */
function limparPastaAntiga(pasta, opcoes) {
    const o = opcoes || {};
    const resultado = { removidos: 0, bytes: 0 };
    try {
        if (typeof pasta !== "string" || !NOME_PASTA.test(path.basename(pasta))) return resultado;
        const dias = o.dias > 0 ? o.dias : RETENCAO_DIAS;
        const corte = (o.agora != null ? Number(o.agora) : Date.now()) - dias * DIA_MS;
        let entradas;
        try { entradas = fs.readdirSync(pasta, { withFileTypes: true }); } catch (_) { return resultado; }
        for (const e of entradas) {
            try {
                if (!e.isFile() || !NOME_ARQUIVO.test(e.name)) continue;      // só arquivos comuns de instalador
                const arq = path.join(pasta, e.name);
                const st = fs.lstatSync(arq);
                if (!st.isFile() || !(st.mtimeMs < corte)) continue;           // recente (ou em andamento): fica
                fs.unlinkSync(arq);
                resultado.removidos++;
                resultado.bytes += st.size;
            } catch (_) { /* em uso ou sem permissão: fica para a próxima conferência */ }
        }
        if (resultado.removidos) { try { if (!fs.readdirSync(pasta).length) fs.rmdirSync(pasta); } catch (_) {} }
    } catch (_) {}
    return resultado;
}

module.exports = { VERSAO, RETENCAO_DIAS, limparPastaAntiga };
