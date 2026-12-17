"use strict";
// Testes do log de leitura compacto (src/leituras.js), do diagnóstico de leitura (src/diagnostico.js)
// e da integração com o motor (uma linha por produto aberto: via=vivo ou via=lista e o motivo).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const FB = require("../src/firebird.js");
const Config = require("../src/config.js");
const Registro = require("../src/registro.js");
const Atualizacoes = require("../src/atualizacoes.js");
const Leituras = require("../src/leituras.js");
const Diagnostico = require("../src/diagnostico.js");
const { criarMotor } = require("../src/motor.js");
const { criarFbFalso, bancoExemplo, COLS } = require("./fb-falso.js");

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "ced-leit-"));
const esperar = (cond, ms) => new Promise((res, rej) => {
    const fim = Date.now() + (ms || 5000);
    (function v() { if (cond()) return res(); if (Date.now() > fim) return rej(new Error("tempo esgotado esperando")); setTimeout(v, 20); })();
});
const dormir = ms => new Promise(r => setTimeout(r, ms));
const AGORA = new Date(2026, 11, 17, 10, 32, 5);

// ── formatarLinha ────────────────────────────────────────────────────────────
test("formatarLinha: produto aberto ao vivo, da lista (com idade e motivo), carga da lista, erro e nota", () => {
    const f = ev => Leituras.formatarLinha(ev, AGORA);
    assert.strictEqual(f({ tipo: "item", codigo: "10754", descricao: "PRODUTO EXEMPLO 15KG", preco: 155, qtd: 6, via: "vivo", ms: 38.4 }),
        '17/12/2026 10:32:05 item cod=10754 "PRODUTO EXEMPLO 15KG" R$155,00 qtd=6 via=vivo ms=38');
    // Rastro completo: o que foi lido, o que a lista tinha, a carga da lista, o que mudou, repetidos, datas e o texto lido.
    assert.strictEqual(f({ tipo: "item", codigo: "10754", barras: "7891234567895", referencia: "R-1", descricao: "PRODUTO EXEMPLO 15KG", preco: 155, precoLista: 133, qtd: 6, qtdLista: 12.5,
        via: "vivo", lista: 3, modo: "instantaneo", mudou: ["PRECO", "QTD_ATUAL"], rep: 2, repBarras: 3, alterado: "2026-12-16 10:00", ultVenda: "2026-12-16", q: "7891234567895", encontrados: 1, ms: 38 }),
        '17/12/2026 10:32:05 item cod=10754 barras=7891234567895 ref=R-1 "PRODUTO EXEMPLO 15KG" R$155,00 (lista R$133,00) qtd=6 (lista 12,5) via=vivo lista=#3 modo=instantaneo ' +
        'mudou=PRECO,QTD_ATUAL rep=2 repBarras=3 alt=2026-12-16 10:00 venda=2026-12-16 q="7891234567895" encontrados=1 ms=38');
    assert.strictEqual(f({ tipo: "item", codigo: "10754", descricao: "X", preco: 133, qtd: 1.5, via: "lista", idadeMin: 12.4, motivo: "releitura desligada", ms: 1 }),
        '17/12/2026 10:32:05 item cod=10754 "X" R$133,00 qtd=1,5 via=lista (releitura desligada) idade=12min ms=1');
    assert.match(f({ tipo: "item", codigo: "1", via: "lista", idadeMin: 0.2 }), /idade=<1min/);
    assert.match(f({ tipo: "item", codigo: "1", via: "vivo", mudou: [] }), /mudou=nada/);
    assert.match(f({ tipo: "item", codigo: "1", via: "vivo", mudou: ["A", "B", "C", "D", "E", "F", "G"] }), /mudou=A,B,C,D,E,\+2$/);
    assert.ok(!/rep=|repBarras=|alt=|venda=|q=|mudou=|lista=#/.test(f({ tipo: "item", codigo: "1", via: "lista", rep: 1, repBarras: 1 })), "campos sem informação ficam de fora");
    assert.strictEqual(f({ tipo: "lista", seq: 3, itens: 9193, origem: "leitura instantânea", tabela: "ESTOQUE", precoColuna: "PRECO", banco: "srv:C:\\A\\SMALL.FDB",
        carregadoEm: AGORA.getTime() - 5 * 60000, ignorados: 2, ms: 1520 }),
        "17/12/2026 10:32:05 lista #3 9193 itens (leitura instantânea) tabela=ESTOQUE preço=PRECO banco=srv:C:\\A\\SMALL.FDB dados=17/12/2026 10:27:05 (há 5 min) ignorados=2 ms=1520");
    assert.match(f({ tipo: "lista", itens: 5, carregadoEm: AGORA.getTime() - 20000 }), /^17\/12\/2026 10:32:05 lista 5 itens dados=17\/12\/2026 10:31:45$/, "dado recente não leva \"há N min\"");
    assert.strictEqual(f({ tipo: "erro", mensagem: "O servidor não respondeu" }), "17/12/2026 10:32:05 erro O servidor não respondeu");
    assert.strictEqual(f({ mensagem: "algo" }), "17/12/2026 10:32:05 nota algo");
});

test("formatarLinha: valores ausentes, estranhos e enormes nunca quebram e a linha fica curta", () => {
    for (const ev of [null, undefined, 5, "texto", [], {}, { tipo: "item" }, { tipo: "item", preco: NaN, qtd: Infinity, ms: "x", idadeMin: NaN }, { tipo: "lista", itens: "?" }]) {
        const l = Leituras.formatarLinha(ev, AGORA);
        assert.strictEqual(typeof l, "string");
        assert.ok(l.length > 0 && l.length <= 300, l);
    }
    const longa = Leituras.formatarLinha({ tipo: "item", codigo: "C".repeat(500), barras: "B".repeat(500), referencia: "R".repeat(500), descricao: "D".repeat(500), motivo: "M".repeat(500), via: "lista", mudou: Array(50).fill("COLUNA_MUITO_LONGA_DEMAIS"), q: "Q".repeat(500), alterado: "A".repeat(500) }, AGORA);
    assert.ok(longa.length <= 300);
    const suja = Leituras.formatarLinha({ tipo: "erro", mensagem: "linha 1\r\nlinha 2\u0000\tfim" }, AGORA);
    assert.ok(!/[\r\n\u0000\t]/.test(suja), "uma linha só, sem caracteres de controle");
    assert.match(Leituras.formatarLinha({ tipo: "item", via: "qualquer" }, AGORA), /via=lista/, "via desconhecida vale como lista");
    assert.ok(Leituras.formatarLinha({ tipo: "item", descricao: 'DIZ "OI"' }, AGORA).includes(` "DIZ 'OI'" `), "aspas da descrição viram apóstrofos e não quebram o formato");
});

// ── criarLeituras ────────────────────────────────────────────────────────────
test("criarLeituras: guarda só as últimas linhas, conta e devolve as últimas n", () => {
    const l = Leituras.criarLeituras(null, { maxLinhas: 5, agora: () => AGORA });
    for (let i = 0; i < 8; i++) l.registrar({ tipo: "item", codigo: String(i), via: i % 2 ? "vivo" : "lista" });
    l.registrar({ tipo: "erro", mensagem: "x" });
    assert.strictEqual(l.ultimas().length, 5);
    assert.match(l.ultimas()[0], /cod=4 /, "as mais antigas saem");
    assert.match(l.ultimas()[4], /erro x/);
    assert.strictEqual(l.ultimas(2).length, 2);
    assert.strictEqual(l.ultimas(0).length, 5, "sem n, devolve todas");
    const r = l.resumo();
    assert.deepStrictEqual([r.total, r.vivo, r.lista, r.erros], [9, 4, 4, 1]);
    assert.strictEqual(l.arquivo, null);
    l.gravar(); l.encerrar(); // sem pasta: nada a gravar, sem erro
});

test("criarLeituras: grava em leituras.log (CRLF), retoma no uso seguinte e nunca passa do limite", () => {
    const pasta = tmp();
    const l = Leituras.criarLeituras(pasta, { maxLinhas: 150, agora: () => AGORA, esperaMs: 60000 });
    assert.ok(!fs.existsSync(path.join(pasta, "leituras.log")), "nada é criado sem leituras");
    l.gravar();
    assert.ok(!fs.existsSync(path.join(pasta, "leituras.log")), "gravar sem mudanças não cria arquivo");
    for (let i = 0; i < 400; i++) l.registrar({ tipo: "item", codigo: String(i), descricao: "PRODUTO " + i, preco: i, qtd: i, via: "vivo", ms: i });
    l.encerrar();
    const texto = fs.readFileSync(path.join(pasta, "leituras.log"), "utf8");
    const linhas = texto.split("\r\n").filter(Boolean);
    assert.strictEqual(linhas.length, 150);
    assert.ok(texto.length < 150 * 300 + 400, "o arquivo é pequeno (" + texto.length + " bytes)");
    assert.match(linhas[149], /cod=399 /);
    assert.ok(!fs.existsSync(path.join(pasta, "leituras.log.tmp")), "sem sobras");
    // Novo uso do aplicativo: retoma as linhas e continua o limite.
    const l2 = Leituras.criarLeituras(pasta, { maxLinhas: 150, agora: () => AGORA });
    assert.strictEqual(l2.ultimas().length, 150);
    assert.match(l2.ultimas(1)[0], /cod=399 /);
    l2.registrar({ tipo: "erro", mensagem: "novo" });
    assert.strictEqual(l2.ultimas().length, 150);
    assert.match(l2.ultimas(1)[0], /erro novo/);
});

test("criarLeituras: a gravação é adiada (no máximo uma por intervalo) e o encerramento grava o que falta", async () => {
    const pasta = tmp();
    const l = Leituras.criarLeituras(pasta, { agora: () => AGORA, esperaMs: 60 });
    l.registrar({ tipo: "erro", mensagem: "a" });
    l.registrar({ tipo: "erro", mensagem: "b" });
    assert.ok(!fs.existsSync(path.join(pasta, "leituras.log")), "ainda não gravou (adiada)");
    await esperar(() => fs.existsSync(path.join(pasta, "leituras.log")), 2000);
    assert.strictEqual(fs.readFileSync(path.join(pasta, "leituras.log"), "utf8").split("\r\n").filter(Boolean).length, 2);
    l.registrar({ tipo: "erro", mensagem: "c" });
    l.encerrar();
    assert.strictEqual(fs.readFileSync(path.join(pasta, "leituras.log"), "utf8").split("\r\n").filter(Boolean).length, 3);
    fs.unlinkSync(path.join(pasta, "leituras.log"));
    await dormir(150); // o temporizador cancelado não regrava
    assert.ok(!fs.existsSync(path.join(pasta, "leituras.log")), "depois do encerramento nada é gravado novamente");
});

test("criarLeituras: disco indisponível e eventos estranhos nunca derrubam; arquivo estragado é ignorado", () => {
    const pasta = tmp();
    const arquivoNoLugarDaPasta = path.join(pasta, "arquivo");
    fs.writeFileSync(arquivoNoLugarDaPasta, "x");
    const l = Leituras.criarLeituras(path.join(arquivoNoLugarDaPasta, "dados"), { agora: () => AGORA, esperaMs: 0 });
    assert.doesNotThrow(() => { l.registrar({ tipo: "erro", mensagem: "x" }); l.registrar(null); l.registrar(undefined); l.registrar(42); l.encerrar(); });
    assert.strictEqual(l.ultimas().length, 4, "a memória segue funcionando");
    const p2 = tmp();
    fs.writeFileSync(path.join(p2, "leituras.log"), Buffer.from([0xff, 0xfe, 0x00, 0x01, 0x02, 0x0a, 0x0a]));
    assert.doesNotThrow(() => Leituras.criarLeituras(p2));
    const dir = tmp();
    fs.mkdirSync(path.join(dir, "leituras.log")); // um diretório com o nome do arquivo
    assert.doesNotThrow(() => { const x = Leituras.criarLeituras(dir, { esperaMs: 0 }); x.registrar({ tipo: "erro", mensagem: "y" }); x.encerrar(); });
});

// ── Diagnóstico ──────────────────────────────────────────────────────────────
function dadosDiagnostico(extra) {
    const cfg = Object.assign(Config.padrao(), { modo: "copia", metodoCopia: "instantaneo", fbHost: "srv", fdbPath: "C:\\A\\SMALL.FDB", fbUser: "SYSDBA", fbPass: "s3gr3d0!", senhaAdmin: "hash-da-senha", diretoItemAoVivo: true });
    return Object.assign({
        app: { versao: "1.10.0", variante: "instalador x64", sistema: "Windows_NT 10.0 (x64)", electron: "44.0.0", chrome: "140", node: "22", demo: false, portatil: false, quiosque: true },
        config: cfg,
        status: { estado: "pronto", mensagem: "Estoque em dia.", metodoEfetivo: "instantaneo", fonte: { host: "srv", caminho: "C:\\A\\SMALL.FDB" }, itens: 9193, tabela: "ESTOQUE", carregadoEm: AGORA.getTime() - 25 * 60000, dadosDoDisco: false, erro: null, firebird: { servidor: "2.5.2", local: null } },
        leitura: { papeis: { codigo: "CODIGO", descricao: "DESCRICAO", barras: "REFERENCIA", qtd: "QTD_ATUAL", preco: "PRECO" }, itemAoVivo: true, motivoSemAoVivo: "", falhasSeguidas: 0 },
        leituras: ["17/12/2026 10:31:00 item 10754 PRODUTO EXEMPLO R$155,00 qtd=6 via=vivo 40ms"],
        resumoLeituras: { total: 7, vivo: 5, lista: 2, erros: 0 },
        log: ["[17-12-2026] [10:00:00] [INFO] Estoque carregado (instantâneo): 9193 itens", "[17-12-2026] [10:00:01] [INFO] ruído sem importância"],
        agora: AGORA, segredos: ["s3gr3d0!"]
    }, extra || {});
}

test("montarDiagnostico: traz as seções, o modo, o banco e as colunas — e nunca senha nem pasta de dados", () => {
    const d = dadosDiagnostico({ log: [
        "[17-12-2026] [10:00:00] [INFO] Estoque carregado (instantâneo): 9193 itens",
        "[17-12-2026] [10:00:01] [INFO] ruído sem importância",
        '[17-12-2026] [10:00:02] [INFO] Configuração salva: {"fbPass":"s3gr3d0!","fbUser":"SYSDBA"}',
        "[17-12-2026] [10:00:03] [ERRO] Falha: senha s3gr3d0! recusada",
        "[17-12-2026] [10:00:04] [INFO] Consulta Estoque 1.10.0 (instalador x64) iniciado — Electron 44.0.0, Windows_NT 10.0 x64. Dados em C:\\Users\\usuario1\\AppData\\Roaming\\Consulta Estoque",
        "[17-12-2026] [10:00:05] [ERRO] Falha ao abrir C:\\Users\\usuario1\\Desktop\\a.fdb"
    ] });
    const t = Diagnostico.montarDiagnostico(d);
    for (const parte of ["DIAGNÓSTICO DE LEITURA — Consulta Estoque 1.10.0 (instalador x64)", "1. APLICATIVO", "2. MODO E BANCO", "3. ESTOQUE EM MEMÓRIA", "4. COLUNAS LIDAS", "5. LEITURAS RECENTES", "6. LOG"]) assert.ok(t.includes(parte), parte);
    assert.match(t, /Modo: Instantâneo \(leitura efetiva: instantaneo\)/);
    assert.match(t, /Banco: srv:3050 C:\\A\\SMALL\.FDB \| Usuário do Firebird: SYSDBA/);
    assert.match(t, /Itens: 9193 da tabela ESTOQUE \| Carregado: 17\/12\/2026 10:07:05 \(há 25 min\)/);
    assert.match(t, /código: CODIGO \| descrição: DESCRICAO \| barras: REFERENCIA \| estoque: QTD_ATUAL \| preço: PRECO/);
    assert.match(t, /desde a abertura: 7 \| ao vivo: 5 \| da lista: 2 \| erros: 0/);
    assert.match(t, /Releitura do produto aberto: disponível/);
    assert.match(t, /item 10754 PRODUTO EXEMPLO R\$155,00 qtd=6 via=vivo 40ms/);
    assert.match(t, /Estoque carregado \(instantâneo\)/);
    assert.ok(!/ruído sem importância/.test(t), "só linhas úteis do log");
    assert.ok(!t.includes("s3gr3d0!") && !t.includes("hash-da-senha"), "nenhuma senha");
    assert.match(t, /"fbPass":"\*\*\*"/);
    assert.ok(!/AppData|ConsultaEstoque-dados|pastaDados|usuario1/i.test(t), "sem a pasta de dados nem o nome do usuário do Windows");
    assert.match(t, /iniciado — Electron 44\.0\.0, Windows_NT 10\.0 x64\.\r\n/, "a linha de início do log segue útil, sem a pasta de dados");
    assert.match(t, /Falha ao abrir C:\\Users\\\*\*\*\\Desktop\\a\.fdb/, "caminho de perfil com o nome oculto");
    assert.ok(t.includes("\r\n"));
});

test("montarDiagnostico: modos, releitura indisponível com o motivo, estoque do disco, sem banco e entrada vazia", () => {
    const base = dadosDiagnostico();
    assert.match(Diagnostico.montarDiagnostico(dadosDiagnostico({ config: Object.assign({}, base.config, { modo: "direto", diretoRecarregarSeg: 90 }) })), /Modo: Leitura direta[\s\S]*Intervalo: 90 s/);
    assert.match(Diagnostico.montarDiagnostico(dadosDiagnostico({ config: Object.assign({}, base.config, { metodoCopia: "auto" }) })), /Modo: Cópia do banco/);
    const sem = Diagnostico.montarDiagnostico(dadosDiagnostico({ leitura: { papeis: null, itemAoVivo: false, motivoSemAoVivo: "releitura desligada", falhasSeguidas: 2 },
        status: { estado: "erro", mensagem: "Sem banco", itens: 0, fonte: null, erro: "O servidor não respondeu", carregadoEm: 0, dadosDoDisco: true } }));
    assert.match(sem, /Releitura do produto aberto: indisponível \(releitura desligada\) \| Falhas seguidas: 2/);
    assert.match(sem, /Banco: \(nenhum configurado\)/);
    assert.match(sem, /Último erro: O servidor não respondeu/);
    assert.match(sem, /\(estoque ainda não carregado\)/);
    assert.match(sem, /Carregado: nunca/);
    const vazio = Diagnostico.montarDiagnostico();
    assert.match(vazio, /DIAGNÓSTICO DE LEITURA/);
    assert.match(vazio, /Nenhuma leitura registrada/);
    assert.doesNotThrow(() => Diagnostico.montarDiagnostico({ app: null, config: null, status: null, leitura: null, leituras: "x", log: 5, segredos: "x" }));
});

test("montarDiagnostico: limita as leituras (40) e o log (25 linhas úteis) para o texto não crescer", () => {
    const leituras = []; for (let i = 0; i < 100; i++) leituras.push("17/12/2026 10:00:00 item " + i + " X R$1,00 qtd=1 via=vivo");
    const log = []; for (let i = 0; i < 80; i++) log.push("[17-12-2026] [10:00:00] [AVISO] aviso " + i + " " + "z".repeat(500));
    const t = Diagnostico.montarDiagnostico(dadosDiagnostico({ leituras, log }));
    assert.ok(t.includes("item 99 ") && t.includes("item 60 ") && !t.includes("item 59 "), "só as 40 últimas leituras");
    assert.ok(t.includes("aviso 79") && t.includes("aviso 55") && !t.includes("aviso 54 "), "só as 25 últimas linhas do log");
    assert.ok(t.length < 14000, "texto pequeno: " + t.length);
});

test("montarIssue: endereço curto da página de novo relato do projeto, sem dados do diagnóstico", () => {
    const i = Diagnostico.montarIssue({ versao: "1.10.0", variante: "instalador x64" });
    assert.ok(i.url.startsWith("https://github.com/RudaGabriel/consulta-estoque-desktop/issues/new?title="));
    assert.ok(i.url.length < 2000, "cabe no limite de endereço dos navegadores e do Windows: " + i.url.length);
    const q = new URL(i.url).searchParams;
    assert.strictEqual(q.get("title"), "Diagnóstico de leitura — versão 1.10.0");
    assert.match(q.get("body"), /cole abaixo com Ctrl\+V/);
    assert.match(q.get("body"), /```\n\n```/);
    assert.ok(!/SMALL\.FDB|SYSDBA/.test(i.url), "o diagnóstico não vai no endereço");
    assert.ok(Atualizacoes.URL_SOMAS.includes(Diagnostico.REPOSITORIO), "o repositório é o mesmo das atualizações");
    assert.doesNotThrow(() => Diagnostico.montarIssue());
});

test("haQuanto e semSegredos", () => {
    assert.strictEqual(Diagnostico.haQuanto(0, AGORA), "nunca");
    assert.strictEqual(Diagnostico.haQuanto(AGORA.getTime() - 20000, AGORA), "agora há pouco");
    assert.strictEqual(Diagnostico.haQuanto(AGORA.getTime() - 5 * 3600000, AGORA), "há 5 h");
    assert.strictEqual(Diagnostico.haQuanto(AGORA.getTime() - 5 * 86400000, AGORA), "há 5 dias");
    assert.strictEqual(Diagnostico.semSegredos('fbPass: abc senhaAdmin="xyz" ok', []), 'fbPass: "***" senhaAdmin="***" ok');
    assert.strictEqual(Diagnostico.semSegredos("a minhasenha b", ["minhasenha"]), "a *** b");
    assert.strictEqual(Diagnostico.semSegredos("ab", ["ab"]), "ab", "segredo curto demais não é trocado (evitaria apagar texto comum)");
    assert.strictEqual(Diagnostico.semSegredos("cod 1234 e 12345 e a1234", ["1234"]), "cod *** e 12345 e a1234", "segredo curto só como palavra inteira: não estraga códigos e datas");
    assert.strictEqual(Diagnostico.semSegredos("x 1234567890 y", ["1234567890"]), "x *** y");
    assert.doesNotThrow(() => Diagnostico.semSegredos("a.b*c", ["a.b*c(+)"]), "caracteres de expressão regular na senha não quebram");
    assert.strictEqual(Diagnostico.semSegredos("a+b(c) ok", ["a+b(c)"]), "*** ok");
});

// ── Retenção: no máximo 7 dias em disco ─────────────────────────────────────
const DIA = 86400000;

test("retenção: as duas peças usam 7 dias e o instante da linha é lido com data completa", () => {
    assert.strictEqual(Leituras.RETENCAO_DIAS, 7);
    assert.strictEqual(Registro.RETENCAO_DIAS, 7);
    assert.strictEqual(Leituras.instanteDaLinha("17/12/2026 10:32:05 item cod=1"), new Date(2026, 11, 17, 10, 32, 5).getTime());
    for (const ruim of ["17/12 10:32:05 item", "32/12/2026 10:32:05 x", "17/13/2026 10:32:05 x", "17/12/2026 25:00:00 x", "", null, undefined, 5]) assert.ok(isNaN(Leituras.instanteDaLinha(ruim)), String(ruim));
    assert.strictEqual(Registro.instanteDaLinha("[17-12-2026] [10:32:05] [INFO] x"), new Date(2026, 11, 17, 10, 32, 5).getTime());
    for (const ruim of ["17-12-2026 10:32:05 x", "[17-12-2026] 10:32:05", "[17-13-2026] [10:32:05] x", "[17-12-2026] [10:61:05] x", ""]) assert.ok(isNaN(Registro.instanteDaLinha(ruim)), ruim);
});

test("leituras: linhas com mais de 7 dias saem ao registrar, por podar() e na conferência periódica", async () => {
    let agora = new Date(2026, 11, 1, 12, 0, 0);
    const pasta = tmp();
    const l = Leituras.criarLeituras(pasta, { agora: () => agora, esperaMs: 0, podarACadaMs: 40 });
    l.registrar({ tipo: "erro", mensagem: "dia 1" });
    agora = new Date(agora.getTime() + 3 * DIA);
    l.registrar({ tipo: "erro", mensagem: "dia 4" });
    agora = new Date(agora.getTime() + 3 * DIA);
    l.registrar({ tipo: "erro", mensagem: "dia 7" });
    assert.strictEqual(l.ultimas().length, 3, "6 dias de intervalo: tudo dentro do prazo");
    // Passam mais 2 dias (8 dias desde a primeira): ao registrar, a primeira sai.
    agora = new Date(agora.getTime() + 2 * DIA);
    l.registrar({ tipo: "erro", mensagem: "dia 9" });
    assert.deepStrictEqual(l.ultimas().map(x => x.replace(/^.* erro /, "")), ["dia 4", "dia 7", "dia 9"]);
    // Sem nenhum registro novo, a conferência periódica também apaga (aplicativo aberto por semanas).
    agora = new Date(agora.getTime() + 4 * DIA);      // "dia 4" passa de 7 dias
    await esperar(() => l.ultimas().length === 2, 3000);
    assert.deepStrictEqual(l.ultimas().map(x => x.replace(/^.* erro /, "")), ["dia 7", "dia 9"]);
    agora = new Date(agora.getTime() + 30 * DIA);     // tudo passa de 7 dias
    assert.strictEqual(l.podar(), 2);
    assert.strictEqual(l.ultimas().length, 0);
    l.encerrar();
    assert.ok(!fs.existsSync(path.join(pasta, "leituras.log")), "sem nenhuma linha guardada, não sobra arquivo");
});

test("leituras: ao abrir, descarta do arquivo o que passou de 7 dias, o ilegível e o formato sem ano", () => {
    const pasta = tmp();
    const agora = new Date(2026, 11, 17, 12, 0, 0);
    const em = dias => Leituras.formatarLinha({ tipo: "erro", mensagem: "há " + dias + " dias" }, new Date(agora.getTime() - dias * DIA));
    fs.writeFileSync(path.join(pasta, "leituras.log"), [em(30), em(10), em(8), "17/12 10:32:05 nota sem o ano", "texto solto", em(6), em(1), em(0)].join("\r\n") + "\r\n");
    const l = Leituras.criarLeituras(pasta, { agora: () => agora, esperaMs: 60000 });
    assert.deepStrictEqual(l.ultimas().map(x => x.replace(/^.* erro /, "")), ["há 6 dias", "há 1 dias", "há 0 dias"]);
    l.encerrar();   // o arquivo é regravado sem as linhas antigas
    const texto = fs.readFileSync(path.join(pasta, "leituras.log"), "utf8").split("\r\n").filter(Boolean);
    assert.strictEqual(texto.length, 3);
    assert.ok(!/há (30|10|8) dias|sem o ano|texto solto/.test(texto.join("\n")));
    // Arquivo só com linhas antigas: é apagado.
    const pasta2 = tmp();
    fs.writeFileSync(path.join(pasta2, "leituras.log"), em(40) + "\r\n" + em(20) + "\r\n");
    const l2 = Leituras.criarLeituras(pasta2, { agora: () => agora, esperaMs: 60000 });
    assert.strictEqual(l2.ultimas().length, 0);
    l2.encerrar();
    assert.ok(!fs.existsSync(path.join(pasta2, "leituras.log")));
    // Mais linhas recentes que o limite: ficam as últimas.
    const pasta3 = tmp();
    fs.writeFileSync(path.join(pasta3, "leituras.log"), [0, 0, 0, 1, 1].map(em).join("\r\n") + "\r\n");
    assert.strictEqual(Leituras.criarLeituras(pasta3, { agora: () => agora, maxLinhas: 2, esperaMs: 60000 }).ultimas().length, 2);
});

test("leituras: o limite padrão é de 1000 linhas, cerca de 170 KB, e o arquivo nunca passa de 300 KB", () => {
    assert.strictEqual(Leituras.MAX_LINHAS, 1000);
    const pasta = tmp();
    const l = Leituras.criarLeituras(pasta, { agora: () => AGORA, esperaMs: 60000 });
    for (let i = 0; i < 1500; i++) l.registrar({ tipo: "item", codigo: String(i), barras: "7891234567895", descricao: "PRODUTO EXEMPLO " + i, preco: 12.5, precoLista: 10, qtd: 3, via: "vivo", lista: 7, modo: "instantaneo", mudou: ["PRECO", "QTD_ATUAL"], alterado: "2026-12-16 10:00", q: "7891234567895", encontrados: 1, ms: 40 });
    assert.strictEqual(l.ultimas().length, 1000);
    l.encerrar();
    const tamanho = fs.statSync(path.join(pasta, "leituras.log")).size;
    assert.ok(tamanho < 300 * 1024, "arquivo de " + tamanho + " bytes");
});

test("registro: podarPorIdade apaga as linhas com mais de 7 dias, mantém as continuações e grava com CRLF", () => {
    const pasta = tmp();
    const arq = path.join(pasta, "consulta-estoque.log");
    const agora = Date.now();
    const L = (dias, msg) => Registro.carimbo(new Date(agora - dias * DIA)) + " [INFO] " + msg;
    fs.writeFileSync(arq, [L(20, "antiga A"), "continuação da A", L(9, "antiga B"), "", "\u0000\u0000\u0000", L(6, "recente C"), "continuação da C", L(0.1, "recente D")].join("\r\n") + "\r\n");
    const r = Registro.podarPorIdade(arq, { agora });
    assert.deepStrictEqual(r, { removidas: 5, apagado: false });
    const texto = fs.readFileSync(arq, "utf8");
    assert.ok(texto.endsWith("\r\n"));
    const linhas = texto.split("\r\n").filter(Boolean);
    assert.deepStrictEqual(linhas.map(x => x.replace(/^\[[^\]]+\] \[[^\]]+\] (\[INFO\] )?/, "")), ["recente C", "continuação da C", "recente D"]);
    assert.ok(!fs.existsSync(arq + ".podando"));
    // Nada a apagar: o arquivo nem é tocado.
    const antes = fs.statSync(arq);
    assert.deepStrictEqual(Registro.podarPorIdade(arq, { agora }), { removidas: 0, apagado: false });
    assert.strictEqual(fs.statSync(arq).mtimeMs, antes.mtimeMs);
    // Só linhas antigas: o arquivo é apagado.
    fs.writeFileSync(arq, L(30, "x") + "\r\n" + L(12, "y") + "\r\n");
    assert.deepStrictEqual(Registro.podarPorIdade(arq, { agora }), { removidas: 2, apagado: true });
    assert.ok(!fs.existsSync(arq));
    // Prazo informado e arquivo inexistente, vazio ou binário nunca lançam erro.
    fs.writeFileSync(arq, L(3, "a") + "\r\n" + L(1, "b") + "\r\n");
    assert.strictEqual(Registro.podarPorIdade(arq, { agora, dias: 2 }).removidas, 1);
    assert.deepStrictEqual(Registro.podarPorIdade(path.join(pasta, "nao-existe.log"), { agora }), { removidas: 0, apagado: false });
    fs.writeFileSync(arq, "");
    assert.doesNotThrow(() => Registro.podarPorIdade(arq));
    fs.writeFileSync(arq, Buffer.from([0xff, 0xfe, 0x00, 0x0a, 0x01]));
    assert.doesNotThrow(() => Registro.podarPorIdade(arq));
    assert.doesNotThrow(() => Registro.podarPorIdade(pasta));   // uma pasta no lugar do arquivo
});

test("registro: linha gravada por outro processo (o vigia) durante a poda nunca se perde", () => {
    const pasta = tmp();
    const arq = path.join(pasta, "consulta-estoque.log");
    const agora = Date.now();
    const L = (dias, msg) => Registro.carimbo(new Date(agora - dias * DIA)) + " [INFO] " + msg;
    fs.writeFileSync(arq, L(20, "antiga") + "\r\n" + L(0.1, "recente") + "\r\n");
    const r = Registro.podarPorIdade(arq, { agora, depoisDeLer: () => fs.appendFileSync(arq, Registro.carimbo() + " [VIGIA] gravada no meio da poda\r\n") });
    assert.deepStrictEqual(r, { removidas: 0, apagado: false }, "poda adiada para a próxima conferência");
    const texto = fs.readFileSync(arq, "utf8");
    assert.ok(/antiga/.test(texto) && /gravada no meio da poda/.test(texto), "nada foi perdido");
    assert.ok(!fs.existsSync(arq + ".podando"), "sem sobras");
    // Arquivo que só tinha linhas antigas e recebeu uma linha nova durante a poda também fica como está.
    fs.writeFileSync(arq, L(20, "antiga") + "\r\n");
    Registro.podarPorIdade(arq, { agora, depoisDeLer: () => fs.appendFileSync(arq, Registro.carimbo() + " [VIGIA] nova\r\n") });
    assert.ok(fs.existsSync(arq) && /nova/.test(fs.readFileSync(arq, "utf8")));
});

test("registro: ao abrir, poda o log atual e o rotacionado; depois continua gravando e poda de tempos em tempos", async () => {
    const pasta = tmp();
    const arq = path.join(pasta, "consulta-estoque.log");
    const agora = Date.now();
    const L = (dias, msg) => Registro.carimbo(new Date(agora - dias * DIA)) + " [INFO] " + msg;
    fs.writeFileSync(arq, L(15, "velha") + "\r\n" + L(2, "boa") + "\r\n");
    fs.writeFileSync(arq + ".1", L(40, "rotacionada velha") + "\r\n" + L(30, "outra") + "\r\n");
    let relogio = agora;
    const reg = Registro.criarRegistro(pasta, { agora: () => relogio, podarACadaMs: 40 });
    assert.ok(!fs.existsSync(arq + ".1"), "o arquivo rotacionado só tinha linhas antigas: apagado");
    let texto = fs.readFileSync(arq, "utf8");
    assert.ok(/boa/.test(texto) && !/velha/.test(texto));
    reg.info("nova linha");
    assert.ok(/nova linha/.test(fs.readFileSync(arq, "utf8")), "continua gravando depois da poda");
    // Aplicativo aberto por semanas: a conferência periódica apaga o que passou de 7 dias.
    relogio = agora + 6 * DIA;                         // "boa" (2 dias atrás) passa de 8 dias
    await esperar(() => !/boa/.test(fs.readFileSync(arq, "utf8")), 3000);
    texto = fs.readFileSync(arq, "utf8");
    assert.ok(/nova linha/.test(texto), "a linha recente fica");
    // Sem pasta: nada a podar, nada quebra.
    assert.doesNotThrow(() => Registro.criarRegistro(null, { podarACadaMs: 10 }).info("só em memória"));
});

// ── Motor: uma linha por produto aberto ──────────────────────────────────────
const CFG_BANCO = { fbHost: "10.0.0.5", fdbPath: "C:\\SMALL.FDB", fbHostFixo: true };
const CHAVE_BANCO = "10.0.0.5|C:\\SMALL.FDB";
const logMudo = { info() {}, aviso() {}, erro() {}, busca() {}, copia() {} };

function montarMotor(bancos, cfgInicial) {
    const pasta = tmp();
    const arquivoConfig = path.join(pasta, "config.json");
    Config.salvar(arquivoConfig, Config.normalizar(cfgInicial));
    const leituras = Leituras.criarLeituras(null);
    const falso = criarFbFalso(bancos);
    const motor = criarMotor({
        pastaDados: pasta, arquivoConfig, log: logMudo, leituras, Firebird: FB.blindar(falso, 2),
        localizarGbak: async () => "", portaAberta: async () => false
    });
    return { motor, leituras, falso, pasta };
}
const abrir = (motor, q) => { const r = motor.pesquisar({ q, enter: true }); return motor.item({ i: r.abrir.i, versao: r.abrir.versao, codigo: r.abrir.codigo }); };

test("motor: a carga da lista e o produto aberto ao vivo geram linhas do log de leitura", async () => {
    const banco = bancoExemplo();
    const { motor, leituras } = montarMotor({ [CHAVE_BANCO]: banco }, CFG_BANCO);
    await motor.iniciar();
    await esperar(() => motor.status().metodoEfetivo === "instantaneo" && motor.status().itens === 15);
    assert.ok(leituras.ultimas().some(l => /lista #1 15 itens \(leitura instantânea\) tabela=ESTOQUE preço=PRECO banco=10\.0\.0\.5:C:\\SMALL\.FDB dados=\d\d\/\d\d\/\d{4} [\d:]+ ms=\d+$/.test(l)), leituras.ultimas().join("\n"));
    banco.linhas[0].PRECO = 29.9;
    const det = await abrir(motor, "00123");
    assert.strictEqual(det.aoVivo, true);
    const ultima = leituras.ultimas(1)[0];
    assert.match(ultima, /item cod=00123 barras=\d+ ".+" R\$29,90 \(lista R\$25,90\) qtd=12 via=vivo lista=#1 modo=instantaneo mudou=PRECO q="00123" encontrados=1 ms=\d+$/);
    const r = motor.resumoLeitura();
    assert.strictEqual(r.itemAoVivo, true);
    assert.strictEqual(r.papeis.preco, "PRECO");
    assert.strictEqual(r.falhasSeguidas, 0);
    assert.strictEqual(leituras.resumo().vivo, 1);
    motor.encerrar();
});

test("motor: releitura desligada, servidor fora do ar e item repetido viram via=lista com o motivo", async () => {
    // Desligada pela opção.
    let m = montarMotor({ [CHAVE_BANCO]: bancoExemplo() }, Object.assign({ diretoItemAoVivo: false }, CFG_BANCO));
    await m.motor.iniciar();
    await esperar(() => m.motor.status().itens === 15);
    let det = await abrir(m.motor, "00123");
    assert.strictEqual(det.aoVivo, false);
    assert.match(m.leituras.ultimas(1)[0], /item cod=00123 .* R\$25,90 qtd=12 via=lista \(releitura desligada\) lista=#1 modo=instantaneo idade=<1min /);
    assert.strictEqual(m.motor.resumoLeitura().itemAoVivo, false);
    assert.strictEqual(m.motor.resumoLeitura().motivoSemAoVivo, "releitura desligada");
    m.motor.encerrar();

    // Servidor some depois da carga: a releitura falha, o cartão mostra a última leitura e a linha diz por quê.
    const bancos = { [CHAVE_BANCO]: bancoExemplo() };
    m = montarMotor(bancos, CFG_BANCO);
    await m.motor.iniciar();
    await esperar(() => m.motor.status().itens === 15);
    delete bancos[CHAVE_BANCO];
    det = await abrir(m.motor, "00123");
    assert.strictEqual(det.aoVivo, false);
    assert.match(m.leituras.ultimas(1)[0], /via=lista .*\(releitura falhou: .+\)/);
    // Depois da falha, fica em pausa por 1 minuto: o motivo muda e o servidor não é tentado novamente.
    const tentativas = m.falso.attaches.length;
    det = await abrir(m.motor, "00123");
    assert.match(m.leituras.ultimas(1)[0], /via=lista .*\(releitura em pausa após falha\)/);
    assert.strictEqual(m.falso.attaches.length, tentativas);
    assert.strictEqual(m.motor.resumoLeitura().motivoSemAoVivo, "releitura em pausa após falha");
    m.motor.encerrar();
});

test("motor: código repetido no banco → via=lista com o motivo; sem o log de leitura o motor funciona igual", async () => {
    const banco = bancoExemplo();
    const { motor, leituras } = montarMotor({ [CHAVE_BANCO]: banco }, CFG_BANCO);
    await motor.iniciar();
    await esperar(() => motor.status().itens === 15);
    // Outro cadastro com o mesmo código e a mesma descrição surge no banco: não há como saber qual vale,
    // então a releitura não é aplicada ao item aberto (continua valendo a última leitura da lista).
    banco.linhas.push(Object.assign({}, banco.linhas[0], { PRECO: 1 }));
    const det = await abrir(motor, "00123");
    assert.strictEqual(det.aoVivo, false);
    assert.match(leituras.ultimas(1)[0], /via=lista .*\(item não encontrado no banco ou com código repetido\)/);
    motor.encerrar();
    // Sem `leituras` na configuração do motor (testes antigos e modo demonstração).
    const pasta = tmp();
    const arquivoConfig = path.join(pasta, "config.json");
    Config.salvar(arquivoConfig, Config.normalizar(CFG_BANCO));
    const sem = criarMotor({ pastaDados: pasta, arquivoConfig, log: logMudo, Firebird: FB.blindar(criarFbFalso({ [CHAVE_BANCO]: bancoExemplo() }), 2), localizarGbak: async () => "", portaAberta: async () => false });
    await sem.iniciar();
    await esperar(() => sem.status().itens === 15);
    assert.strictEqual((await abrir(sem, "00123")).aoVivo, true);
    assert.strictEqual(sem.resumoLeitura().itemAoVivo, true);
    sem.encerrar();
});

test("motor: o rastro do item traz o texto lido, repetidos, colunas que mudaram e as notas de abertura e de troca de modo", async () => {
    const banco = bancoExemplo();
    const pasta = tmp();
    const arquivoConfig = path.join(pasta, "config.json");
    Config.salvar(arquivoConfig, Config.normalizar(CFG_BANCO));
    const leituras = Leituras.criarLeituras(null);
    const motor = criarMotor({ pastaDados: pasta, arquivoConfig, log: logMudo, leituras, versaoApp: "1.10.0 (instalador x64)", Firebird: FB.blindar(criarFbFalso({ [CHAVE_BANCO]: banco }), 2),
        localizarGbak: async () => "", portaAberta: async () => false });
    await motor.iniciar();
    await esperar(() => motor.status().itens === 15);
    const todas = () => leituras.ultimas().join("\n");
    assert.match(leituras.ultimas()[0], /nota aplicativo aberto 1\.10\.0 \(instalador x64\): modo=instantaneo banco=10\.0\.0\.5:C:\\SMALL\.FDB releitura=sim intervalo=\d+min$/);
    assert.ok(!/senha|masterkey|fbPass/i.test(todas()), "o log de leitura não tem senhas");

    // Leitura pelo leitor (Enter): o texto lido e a quantidade de produtos encontrados acompanham a linha do produto.
    const r = motor.pesquisar({ q: "7891234567895", enter: true });
    assert.ok(r.abrir, "o código de barras abre o produto");
    await motor.item({ i: r.abrir.i, versao: r.abrir.versao, codigo: r.abrir.codigo });
    assert.match(leituras.ultimas(1)[0], /q="7891234567895" encontrados=1 ms=\d+$/);
    // Abrir outro produto sem passar pelo leitor: sem o texto lido (não herda o da leitura anterior).
    const r2 = motor.pesquisar({ q: "00124" });
    await motor.item({ i: r2.itens[0].i, versao: r2.versao, codigo: r2.itens[0].codigo });
    assert.ok(!/ q=/.test(leituras.ultimas(1)[0]), leituras.ultimas(1)[0]);

    // Preço e estoque iguais aos da lista: mudou=nada (a releitura confirmou o valor).
    await abrir(motor, "00124");
    assert.match(leituras.ultimas(1)[0], /item cod=00124 .*via=vivo lista=#1 modo=instantaneo mudou=nada /);
    assert.ok(!/ rep=/.test(leituras.ultimas(1)[0]), "sem repetidos, o campo rep= não aparece");

    // Troca de modo: nota com o antes e o depois (sem senhas).
    motor.salvarConfig({ diretoItemAoVivo: false });
    assert.match(leituras.ultimas(1)[0], /nota configuração alterada: modo=instantaneo banco=10\.0\.0\.5:C:\\SMALL\.FDB releitura=sim → modo=instantaneo banco=10\.0\.0\.5:C:\\SMALL\.FDB releitura=não$/);
    const n = leituras.ultimas().length;
    motor.salvarConfig({ tema: "claro" });
    assert.strictEqual(leituras.ultimas().length, n, "mudança que não altera de onde vêm os valores não gera nota");
    motor.encerrar();
});

test("motor: cadastros repetidos (mesmo código e mesmo código de barras) aparecem como rep= e repBarras=", async () => {
    const banco = bancoExemplo();
    banco.linhas.push(Object.assign({}, banco.linhas[0], { DESCRICAO: "OUTRO CADASTRO", PRECO: 1 }));
    const { motor, leituras } = montarMotor({ [CHAVE_BANCO]: banco }, CFG_BANCO);
    await motor.iniciar();
    await esperar(() => motor.status().itens === 16);
    // Com o código repetido o leitor não abre nenhum dos dois (ambíguo): o produto é aberto pelo clique na lista.
    const lista = motor.pesquisar({ q: "00123" });
    const alvo = lista.itens.find(x => x.descricao !== "OUTRO CADASTRO");
    assert.ok(alvo && lista.itens.length === 2);
    const det = await motor.item({ i: alvo.i, versao: lista.versao, codigo: alvo.codigo });
    assert.strictEqual(det.aoVivo, true, "a releitura escolhe o cadastro de mesma descrição");
    assert.match(leituras.ultimas(1)[0], /via=vivo .* rep=2 repBarras=2 /);
    assert.ok(!/OUTRO CADASTRO/.test(leituras.ultimas(1)[0]));
    motor.encerrar();
});

test("motor: o estoque salvo em disco aparece como carga da lista (dados antigos ficam rastreáveis)", async () => {
    const banco = bancoExemplo();
    const pasta = tmp();
    const arquivoConfig = path.join(pasta, "config.json");
    Config.salvar(arquivoConfig, Config.normalizar(CFG_BANCO));
    const abrirMotor = leituras => criarMotor({ pastaDados: pasta, arquivoConfig, log: logMudo, leituras, Firebird: FB.blindar(criarFbFalso({ [CHAVE_BANCO]: banco }), 2),
        localizarGbak: async () => "", portaAberta: async () => false });
    const m1 = abrirMotor(Leituras.criarLeituras(null));
    await m1.iniciar();
    await esperar(() => m1.status().itens === 15);
    await esperar(() => fs.existsSync(path.join(pasta, "estoque-cache.json.gz")));
    m1.encerrar();
    // Nova abertura com o servidor fora do ar: só existe o estoque salvo em disco.
    const leituras = Leituras.criarLeituras(null);
    const m2 = criarMotor({ pastaDados: pasta, arquivoConfig, log: logMudo, leituras, Firebird: FB.blindar(criarFbFalso({}), 2), localizarGbak: async () => "", portaAberta: async () => false });
    await m2.iniciar();
    await esperar(() => leituras.ultimas().some(l => /lista #1 15 itens \(estoque salvo em disco\)/.test(l)), 3000);
    const linha = leituras.ultimas().find(l => /estoque salvo em disco/.test(l));
    assert.match(linha, /tabela=ESTOQUE preço=PRECO banco=10\.0\.0\.5:C:\\SMALL\.FDB dados=\d\d\/\d\d\/\d{4} [\d:]+$/);
    const det = await abrir(m2, "00123");
    assert.ok(det);
    assert.match(leituras.ultimas().filter(l => /item cod=00123/.test(l)).pop(), /via=lista .*lista=#1 /);
    m2.encerrar();
});

test("motor: erro de leitura entra no log de leitura e um estoque ainda não carregado não quebra o resumo", async () => {
    const pasta = tmp();
    const arquivoConfig = path.join(pasta, "config.json");
    Config.salvar(arquivoConfig, Config.normalizar(CFG_BANCO));
    const leituras = Leituras.criarLeituras(null);
    const motor = criarMotor({ pastaDados: pasta, arquivoConfig, log: logMudo, leituras, Firebird: FB.blindar(criarFbFalso({}), 2), localizarGbak: async () => "", portaAberta: async () => false });
    assert.deepStrictEqual(motor.resumoLeitura(), { papeis: null, itemAoVivo: false, motivoSemAoVivo: "estoque não carregado", falhasSeguidas: 0 });
    await motor.iniciar();
    await esperar(() => leituras.ultimas().some(l => /erro /.test(l)), 8000);
    assert.ok(leituras.resumo().erros >= 1);
    motor.encerrar();
});

// ── Correções da revisão: erros repetidos, gravação que falha, poda interrompida, filtros do diagnóstico ──
test("criarLeituras: erros idênticos em sequência viram uma linha só, com o contador", () => {
    let t = AGORA.getTime();
    const l = Leituras.criarLeituras(null, { agora: () => new Date(t) });
    for (let i = 0; i < 5; i++) { t += 30000; l.registrar({ tipo: "erro", mensagem: "O servidor não respondeu" }); }
    assert.strictEqual(l.ultimas().length, 1);
    assert.match(l.ultimas(1)[0], /^17\/12\/2026 10:32:35 erro O servidor não respondeu \(×5, última 17\/12\/2026 10:34:35\)$/);
    l.registrar({ tipo: "erro", mensagem: "Outro erro" });
    l.registrar({ tipo: "erro", mensagem: "O servidor não respondeu" });
    assert.strictEqual(l.ultimas().length, 3, "mensagem diferente começa outra linha, e a repetição não seguida também");
    assert.strictEqual(l.resumo().erros, 7, "a contagem do resumo conta cada ocorrência");
    l.registrar({ tipo: "item", codigo: "1" });
    l.registrar({ tipo: "erro", mensagem: "O servidor não respondeu" });
    assert.strictEqual(l.ultimas().length, 5, "um produto no meio separa as sequências");
    // Mensagem enorme: o contador nunca é cortado e a linha continua curta.
    const g = Leituras.criarLeituras(null, { agora: () => AGORA });
    for (let i = 0; i < 3; i++) g.registrar({ tipo: "erro", mensagem: "E".repeat(900) });
    assert.ok(g.ultimas(1)[0].length <= 300 && /\(×3, última .+\)$/.test(g.ultimas(1)[0]), g.ultimas(1)[0]);
    // A linha agrupada é a que vai para o disco.
    const pasta = tmp();
    const d = Leituras.criarLeituras(pasta, { agora: () => AGORA, esperaMs: 100000 });
    for (let i = 0; i < 4; i++) d.registrar({ tipo: "erro", mensagem: "sem rede" });
    d.encerrar();
    const linhas = fs.readFileSync(path.join(pasta, "leituras.log"), "utf8").split("\r\n").filter(Boolean);
    assert.strictEqual(linhas.length, 1);
    assert.match(linhas[0], /\(×4, última /);
});

test("criarLeituras: gravação que falha mantém a pendência, não deixa temporário e a próxima tentativa grava", () => {
    const pasta = tmp();
    const l = Leituras.criarLeituras(pasta, { agora: () => AGORA, esperaMs: 100000 });
    const temporario = path.join(pasta, "leituras.log.tmp");
    fs.mkdirSync(temporario);                        // o temporário não pode ser criado: a gravação falha
    l.registrar({ tipo: "erro", mensagem: "a" });
    assert.doesNotThrow(() => l.gravar());
    assert.ok(!fs.existsSync(path.join(pasta, "leituras.log")), "a primeira gravação falhou");
    fs.rmdirSync(temporario);
    l.gravar();
    assert.strictEqual(fs.readFileSync(path.join(pasta, "leituras.log"), "utf8").split("\r\n").filter(Boolean).length, 1, "a pendência não foi perdida");
    assert.ok(!fs.existsSync(temporario));
    // Sobra de uma gravação interrompida é apagada ao abrir.
    fs.writeFileSync(temporario, "sobra");
    Leituras.criarLeituras(pasta, { agora: () => AGORA });
    assert.ok(!fs.existsSync(temporario));
    l.encerrar();
});

test("registro: sobra de poda interrompida some; falha no meio da poda não deixa temporário; a segunda instância não poda", () => {
    const pasta = tmp();
    const arq = path.join(pasta, "consulta-estoque.log");
    const agora = Date.now();
    const L = (dias, msg) => Registro.carimbo(new Date(agora - dias * DIA)) + " [INFO] " + msg;
    fs.writeFileSync(arq, L(20, "antiga") + "\r\n" + L(0.1, "recente") + "\r\n");
    fs.writeFileSync(arq + ".podando", "sobra de uma queda de energia");
    Registro.podarPorIdade(arq, { agora });
    assert.ok(!fs.existsSync(arq + ".podando"), "a sobra foi apagada");
    assert.ok(/recente/.test(fs.readFileSync(arq, "utf8")) && !/antiga/.test(fs.readFileSync(arq, "utf8")));
    // O log some (rotação, limpeza manual) durante a poda: nada fica para trás e nada lança erro.
    fs.writeFileSync(arq, L(20, "antiga") + "\r\n" + L(0.1, "recente") + "\r\n");
    assert.doesNotThrow(() => Registro.podarPorIdade(arq, { agora, depoisDeLer: () => fs.unlinkSync(arq) }));
    assert.ok(!fs.existsSync(arq + ".podando"), "sem temporário");
    // Segunda cópia do aplicativo (podar: false): abre sem mexer no arquivo, nem periodicamente.
    fs.writeFileSync(arq, L(20, "antiga") + "\r\n");
    Registro.criarRegistro(pasta, { podar: false, podarACadaMs: 10 });
    assert.ok(/antiga/.test(fs.readFileSync(arq, "utf8")), "a segunda instância não poda");
});

test("montarDiagnostico: o nome do usuário do Windows também some do banco, da situação, do último erro e das leituras", () => {
    const perfil = "C:\\Users\\usuario1\\Documentos\\SMALL.FDB";
    const base = dadosDiagnostico();
    const t = Diagnostico.montarDiagnostico(dadosDiagnostico({
        status: Object.assign({}, base.status, { mensagem: "Banco em " + perfil, erro: "Falha ao abrir " + perfil, fonte: { host: "127.0.0.1", caminho: perfil } }),
        leituras: ["17/12/2026 10:31:00 lista #1 5 itens banco=127.0.0.1:" + perfil, "17/12/2026 10:31:01 erro sem acesso a /home/usuario1/banco.fdb"]
    }));
    assert.ok(!/usuario1/.test(t), "nenhum nome de usuário em nenhuma seção");
    assert.match(t, /Banco: 127\.0\.0\.1:3050 C:\\Users\\\*\*\*\\Documentos\\SMALL\.FDB/);
    assert.match(t, /Último erro: Falha ao abrir C:\\Users\\\*\*\*\\Documentos\\SMALL\.FDB/);
    assert.match(t, /banco=127\.0\.0\.1:C:\\Users\\\*\*\*\\Documentos\\SMALL\.FDB/);
    assert.match(t, /\/home\/\*\*\*\/banco\.fdb/);
    assert.match(t, /\r\n6\. LOG/, "o texto segue com todas as seções");
});

test("motor: as datas do cadastro (alterado e última venda) aparecem como alt= e venda= no rastro do item", async () => {
    const cols = COLS.concat([{ n: "ALTERADO", tp: 35, tam: 8 }, { n: "ULT_VENDA", tp: 35, tam: 8 }]);
    const banco = bancoExemplo({ cols });
    banco.linhas[0].ALTERADO = new Date("2026-12-16T10:00:00Z");
    banco.linhas[0].ULT_VENDA = new Date("2026-12-15T09:30:00Z");
    const { motor, leituras } = montarMotor({ [CHAVE_BANCO]: banco }, CFG_BANCO);
    await motor.iniciar();
    await esperar(() => motor.status().itens === 15);
    await abrir(motor, "00123");
    assert.match(leituras.ultimas(1)[0], / alt=2026-12-16 10:00 venda=2026-12-15 /);
    motor.encerrar();
});

test("motor: na Leitura direta, a releitura que falha avisa na tela e registra o motivo", async () => {
    const bancos = { [CHAVE_BANCO]: bancoExemplo() };
    const m = montarMotor(bancos, Object.assign({ modo: "direto" }, CFG_BANCO));
    await m.motor.iniciar();
    await esperar(() => m.motor.status().itens === 15);
    delete bancos[CHAVE_BANCO];
    const det = await abrir(m.motor, "00123");
    assert.strictEqual(det.aoVivo, false);
    assert.ok(det.avisoAoVivo && /reler este item ao vivo/.test(det.avisoAoVivo), String(det.avisoAoVivo));
    assert.match(m.leituras.ultimas(1)[0], /via=lista .*\(releitura falhou: .+\)/);
    m.motor.encerrar();
});

test("motor: a troca automática do banco gera uma nota com o antes e o depois", async () => {
    const pasta = tmp();
    const arquivoConfig = path.join(pasta, "config.json");
    Config.salvar(arquivoConfig, Config.normalizar({ fbHost: "10.0.0.9", fdbPath: "C:\\ANTIGO\\SMALL.FDB" }));
    const leituras = Leituras.criarLeituras(null);
    const motor = criarMotor({
        pastaDados: pasta, arquivoConfig, log: logMudo, leituras, Firebird: FB.blindar(criarFbFalso({ [CHAVE_BANCO]: bancoExemplo() }), 2),
        localizarGbak: async () => "", portaAberta: async () => false,
        localizar: async () => ({ achado: { host: "10.0.0.5", caminho: "C:\\SMALL.FDB" }, falhas: [] })
    });
    await motor.iniciar();
    await esperar(() => leituras.ultimas().some(l => /nota banco trocado automaticamente: 10\.0\.0\.9:C:\\ANTIGO\\SMALL\.FDB → 10\.0\.0\.5:C:\\SMALL\.FDB$/.test(l)), 8000);
    motor.encerrar();
});
