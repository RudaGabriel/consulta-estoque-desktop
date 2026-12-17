"use strict";
/**
 * demo.js
 * @version 1.3.0
 * @author Ruda Gabriel
 * @description Firebird SIMULADO: usado pelos testes automáticos e pelo modo de
 *              demonstração (Consulta Estoque.exe --demo), que mostra a tela com
 *              produtos de exemplo sem precisar de banco nenhum.
 *
 * @changelog
 *   (Histórico completo das versões: CHANGELOG.md no repositório.)
 *   1.3.0 — Responde ao SELECT MAX(coluna de data) da tabela de produtos (frescor do banco);
 *           `erroMax: ["COLUNA"]` simula falha nessa consulta para a coluna indicada.
 */
// Firebird simulado (substitui o node-firebird).
// bancos: { "host|CAMINHO": { tabela, cols:[{n,tp,tam}], linhas:[{COL: valor}], semTabela, octetsRecusa, authErro, versao, erroMax } }
// Registra toda SQL recebida em `sql` e toda transação em `transacoes`.

function criarFbFalso(bancos) {
    const sql = [];
    const transacoes = [];
    const attaches = [];
    const chave = (h, c) => String(h) + "|" + String(c).toUpperCase();
    const enc = v => typeof v === "string" ? Buffer.from(v, "latin1") : v; // bytes Windows-1252/latin1

    function responder(banco, q, params) {
        const s = String(q).replace(/\s+/g, " ").trim();
        if (/ENGINE_VERSION/i.test(s)) return banco.versao ? [{ V: banco.versao }] : [];
        if (/^SELECT TRIM\(RDB\$RELATION_NAME\) AS T FROM RDB\$RELATIONS/i.test(s)) {
            return banco.semTabela ? [] : [{ T: banco.tabela || "ESTOQUE" }];
        }
        if (/FROM RDB\$RELATION_FIELDS/i.test(s)) {
            if (banco.semTabela) return [];
            return banco.cols.map((c, i) => ({ T: banco.tabela || "ESTOQUE", C: c.n, TP: c.tp, ST: c.st || 0, TAM: c.tam || 10, ESC: 0, POS: i }));
        }
        const mx = /^SELECT MAX\("([A-Z0-9_]+)"\) AS M FROM "ESTOQUE"/i.exec(s);
        if (mx) {
            if ((banco.erroMax || []).indexOf(mx[1].toUpperCase()) >= 0) throw new Error("falha simulada na consulta da data");
            const limite = Date.now() + 2 * 86400000;
            let melhor = null;
            for (const l of banco.linhas) {
                const t = l[mx[1]] instanceof Date ? l[mx[1]].getTime() : NaN;
                if (isFinite(t) && t <= limite && (melhor === null || t > melhor)) melhor = t;
            }
            return [{ M: melhor === null ? null : new Date(melhor) }];
        }
        if (/^SELECT .* FROM "ESTOQUE"/i.test(s)) {
            const comOct = /character set octets/i.test(s);
            if (comOct && banco.octetsRecusa) throw new Error("Cannot transliterate character between character sets");
            let linhas = banco.linhas;
            const w = /WHERE "([A-Z_]+)" = \?$/.exec(s);
            if (w) linhas = linhas.filter(l => String(l[w[1]]) === String(params[0]));
            const usadas = banco.cols.filter(c => !(c.tp === 261 && c.st !== 1));
            return linhas.map(l => {
                const o = {};
                usadas.forEach((c, i) => {
                    const v = l[c.n];
                    o["C" + i] = v == null ? null : ([14, 37, 40].indexOf(c.tp) >= 0 && comOct ? enc(String(v)) : v);
                });
                return o;
            });
        }
        return [];
    }

    const FB = {
        sql, transacoes, attaches,
        attach(opts, cb) {
            attaches.push({ host: opts.host, database: opts.database, user: opts.user });
            setImmediate(() => {
                const banco = bancos[chave(opts.host, opts.database)];
                if (!banco) {
                    const inacessivel = !Object.keys(bancos).some(k => k.split("|")[0] === opts.host);
                    return cb(new Error(inacessivel ? "connect ECONNREFUSED " + opts.host + ":3050" : "I/O error during \"CreateFile (open)\" operation for file \"" + opts.database + "\""));
                }
                if (banco.authErro) return cb(new Error("Your user name and password are not defined. Ask your database administrator to set up a Firebird login."));
                const connection = {
                    startTransaction(tx, cbt) {
                        transacoes.push(tx);
                        setImmediate(() => cbt(null, {
                            query(q, params, cbq) {
                                sql.push(q);
                                setImmediate(() => {
                                    if (banco.atrasoMs) return setTimeout(() => { try { cbq(null, responder(banco, q, params)); } catch (e) { cbq(e); } }, banco.atrasoMs);
                                    try { cbq(null, responder(banco, q, params)); } catch (e) { cbq(e); }
                                });
                            },
                            execute(q, params, cbq) { this.query(q, params, cbq); },
                            rollback(cbr) { if (cbr) setImmediate(cbr); }
                        }));
                    }
                };
                cb(null, {
                    connection,
                    detach(cbd) { if (cbd) setImmediate(cbd); },
                    query() { throw new Error("db.query original não deveria ser chamado (trava)"); }
                });
            });
        }
    };
    return FB;
}

// Tabela de produtos de exemplo (nomes neutros).
const COLS = [
    { n: "CODIGO", tp: 37, tam: 5 }, { n: "DESCRICAO", tp: 37, tam: 45 }, { n: "REFERENCIA", tp: 37, tam: 20 },
    { n: "QTD_ATUAL", tp: 27, tam: 8 }, { n: "PRECO", tp: 27, tam: 8 }, { n: "MEDIDA", tp: 37, tam: 3 },
    { n: "ATIVO", tp: 14, tam: 1 }, { n: "FORNECEDOR", tp: 37, tam: 30 }, { n: "FOTO", tp: 261, st: 0, tam: 8 }
];
function linhasExemplo() {
    const l = [
        { CODIGO: "00123", DESCRICAO: "RAÇÃO GATO 1KG", REFERENCIA: "7891234567895", QTD_ATUAL: 12, PRECO: 25.9, MEDIDA: "UN", ATIVO: "0", FORNECEDOR: "FORNECEDOR A" },
        { CODIGO: "00124", DESCRICAO: "RAÇÃO CÃO 15KG", REFERENCIA: "7891234567000", QTD_ATUAL: 0, PRECO: 149.9, MEDIDA: "UN", ATIVO: "0", FORNECEDOR: "FORNECEDOR B" },
        { CODIGO: "00125", DESCRICAO: "AREIA HIGIÊNICA 4KG", REFERENCIA: "7890000000017", QTD_ATUAL: -2, PRECO: 19.5, MEDIDA: "PC", ATIVO: "1", FORNECEDOR: "FORNECEDOR A" }
    ];
    for (let i = 0; i < 12; i++) l.push({ CODIGO: String(200 + i).padStart(5, "0"), DESCRICAO: "ITEM GENÉRICO " + i, REFERENCIA: "", QTD_ATUAL: i, PRECO: 1 + i, MEDIDA: "UN", ATIVO: "0", FORNECEDOR: "=CMD" });
    return l;
}
function bancoExemplo(extra) {
    return Object.assign({ tabela: "ESTOQUE", cols: COLS, linhas: linhasExemplo() }, extra || {});
}

// Catálogo de demonstração maior (produtos genéricos, com preços verossímeis), para ver a tela cheia.
const CATALOGO_DEMO = [
    ["ARROZ TIPO 1", [["1KG", 6.49], ["5KG", 25.9]]], ["FEIJÃO CARIOCA", [["500G", 4.99], ["1KG", 8.9]]],
    ["MACARRÃO ESPAGUETE", [["500G", 4.29]]], ["AÇÚCAR REFINADO", [["1KG", 4.79], ["5KG", 19.5]]],
    ["CAFÉ TORRADO", [["250G", 12.9], ["500G", 23.9]]], ["FARINHA DE TRIGO", [["1KG", 5.49], ["5KG", 24.9]]],
    ["ÓLEO DE SOJA", [["900ML", 7.99]]], ["DETERGENTE LÍQUIDO", [["500ML", 2.79]]], ["SABÃO EM PÓ", [["1KG", 11.9], ["2KG", 21.9]]],
    ["PAPEL HIGIÊNICO", [["4 ROLOS", 6.9], ["12 ROLOS", 17.9]]], ["CADERNO BROCHURA", [["96 FOLHAS", 9.9], ["200 FOLHAS", 18.9]]],
    ["CANETA ESFEROGRÁFICA AZUL", [["UN", 1.99], ["CX 50", 79.9]]], ["LÂMPADA LED", [["9W", 8.9], ["12W", 11.9]]],
    ["PILHA ALCALINA AA", [["2 UN", 7.9], ["4 UN", 13.9]]]
];
function bancoDemo() {
    // Os três primeiros mostram os estados do estoque: com saldo, zerado e negativo (e inativo).
    const linhas = [
        { CODIGO: "00123", DESCRICAO: "ARROZ TIPO 1 5KG", REFERENCIA: "7891234567895", QTD_ATUAL: 12, PRECO: 25.9, MEDIDA: "UN", ATIVO: "0", FORNECEDOR: "DISTRIBUIDORA 1" },
        { CODIGO: "00124", DESCRICAO: "FEIJÃO CARIOCA 1KG", REFERENCIA: "7891234567000", QTD_ATUAL: 0, PRECO: 8.9, MEDIDA: "UN", ATIVO: "0", FORNECEDOR: "DISTRIBUIDORA 2" },
        { CODIGO: "00125", DESCRICAO: "AÇÚCAR REFINADO 5KG", REFERENCIA: "7890000000017", QTD_ATUAL: -2, PRECO: 19.5, MEDIDA: "UN", ATIVO: "1", FORNECEDOR: "DISTRIBUIDORA 1" }
    ];
    const jaTem = new Set(linhas.map(l => l.DESCRICAO));
    let n = 0;
    for (const [nome, tamanhos] of CATALOGO_DEMO) for (const [t, preco] of tamanhos) {
        const descricao = nome + " " + t;
        if (jaTem.has(descricao)) continue;
        n++;
        const ean = "789" + String(1000000000 + n * 7919).slice(0, 9);
        let s = 0; for (let i = 0; i < 12; i++) s += Number(ean[i]) * (i % 2 ? 3 : 1);
        linhas.push({
            CODIGO: String(300 + n).padStart(5, "0"), DESCRICAO: descricao, REFERENCIA: ean + ((10 - s % 10) % 10),
            QTD_ATUAL: (n * 37) % 23 + 1, PRECO: preco, MEDIDA: "UN", ATIVO: "0", FORNECEDOR: "DISTRIBUIDORA " + (1 + n % 5)
        });
    }
    return { tabela: "ESTOQUE", cols: COLS, linhas };
}

module.exports = { criarFbFalso, bancoExemplo, linhasExemplo, bancoDemo, COLS };
