"use strict";
// Testes do diagnóstico de preço (ferramentas/descobrir-preco.js): leitura de argumentos e números,
// busca do produto, comparação das colunas, relatório sem senha e execução completa somente leitura.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

const FB = require("../src/firebird.js");
const Dados = require("../src/estoque-dados.js");
const Config = require("../src/config.js");
const Dp = require("../ferramentas/descobrir-preco.js");
const { criarFbFalso, COLS } = require("./fb-falso.js");

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "ced-preco-"));

// Retrato com duas colunas de preço: PRECO (a que o aplicativo lê) e PRECO_NOVO.
function retratoDuasColunas() {
    const col = (nome, tipo, tp) => ({ nome, tipo, tp: tp || 0, st: 0, tam: 10 });
    const colunas = [col("CODIGO", "VARCHAR", 37), col("DESCRICAO", "VARCHAR", 37), col("REFERENCIA", "VARCHAR", 37),
        col("QTD_ATUAL", "NUM", 27), col("PRECO", "NUM", 27), col("PRECO_NOVO", "NUM", 27), col("ALTERADO", "TIMESTAMP", 35)];
    const linhas = [
        ["00123", "ARROZ TIPO 1 5KG", "7891234567895", 12, 20, 25.9, "2026-12-10T10:00:00.000Z"],
        ["00124", "ARROZ INTEGRAL 5KG", "7891234567000", 3, 22, 27.5, "2026-12-14T09:30:00.000Z"],
        ["00125", "FEIJÃO CARIOCA 1KG", "7890000000017", 0, 8.9, 0, "2026-11-01T08:00:00.000Z"]
    ];
    const papeis = { codigo: "CODIGO", descricao: "DESCRICAO", referencia: "REFERENCIA", qtd: "QTD_ATUAL", preco: "PRECO" };
    return Dados.montarRetrato({ origem: "h:X", tabela: "ESTOQUE", colunas, papeis, linhas, carregadoEm: 1 });
}

test("lerNumero: vírgula, ponto, milhar e símbolo da moeda", () => {
    assert.strictEqual(Dp.lerNumero("25,90"), 25.9);
    assert.strictEqual(Dp.lerNumero("25.90"), 25.9);
    assert.strictEqual(Dp.lerNumero("R$ 1.234,56"), 1234.56);
    assert.strictEqual(Dp.lerNumero("1,234.56"), 1234.56);
    assert.strictEqual(Dp.lerNumero(7), 7);
    for (const ruim of ["", "abc", null, undefined, NaN, "--"]) assert.strictEqual(Dp.lerNumero(ruim), null, String(ruim));
});

test("lerArgumentos: opções, valores com = e erros claros", () => {
    const ok = Dp.lerArgumentos(["--produto", "arroz 5kg", "--preco=25,90", "--porta", "3051"]);
    assert.strictEqual(ok.erro, null);
    assert.deepStrictEqual(ok.opcoes, { produto: "arroz 5kg", preco: "25,90", porta: "3051" });
    assert.ok(Dp.lerArgumentos(["--ajuda"]).ajuda);
    assert.match(Dp.lerArgumentos(["--xyz"]).erro, /desconhecida/);
    assert.match(Dp.lerArgumentos(["--produto"]).erro, /Falta o valor/);
    assert.match(Dp.lerArgumentos(["--produto", "--preco", "1"]).erro, /Falta o valor/);
    assert.match(Dp.lerArgumentos(["--preco", "abc"]).erro, /preço informado/);
    assert.match(Dp.lerArgumentos(["--porta", "99999"]).erro, /porta/);
    assert.strictEqual(Dp.lerArgumentos(undefined).erro, null);
});

test("lerCaminhoBanco: servidor:caminho, porta, caminho local, aspas e pasta compartilhada recusada", () => {
    assert.deepStrictEqual(Dp.lerCaminhoBanco("SRV:C:\\Pasta\\SMALL.FDB"), { host: "SRV", porta: undefined, caminho: "C:\\Pasta\\SMALL.FDB" });
    assert.deepStrictEqual(Dp.lerCaminhoBanco("192.168.0.10/3051:D:/dados/small.fdb"), { host: "192.168.0.10", porta: 3051, caminho: "D:/dados/small.fdb" });
    assert.deepStrictEqual(Dp.lerCaminhoBanco("srv:/var/db/x.fdb"), { host: "srv", porta: undefined, caminho: "/var/db/x.fdb" });
    assert.deepStrictEqual(Dp.lerCaminhoBanco('  "C:\\Pasta\\SMALL.FDB" '), { caminho: "C:\\Pasta\\SMALL.FDB" }, "só o caminho, sem servidor");
    assert.deepStrictEqual(Dp.lerCaminhoBanco("C:/Pasta/SMALL.FDB"), { caminho: "C:/Pasta/SMALL.FDB" }, "C:/ é unidade, não servidor");
    assert.deepStrictEqual(Dp.lerCaminhoBanco("/var/db/x.fdb"), { caminho: "/var/db/x.fdb" });
    assert.match(Dp.lerCaminhoBanco("\\\\srv\\Pasta\\SMALL.FDB").erro, /pasta compartilhada/);
    assert.match(Dp.lerCaminhoBanco("srv/99999:C:\\x\\SMALL.FDB").erro, /porta/);
    assert.match(Dp.lerCaminhoBanco("   ").erro, /vazio/);
    assert.match(Dp.lerCaminhoBanco(undefined).erro, /vazio/);
});

test("lerArgumentos: --caminho no formato servidor:caminho preenche o servidor, e --host/--porta explícitos vencem", () => {
    let r = Dp.lerArgumentos(["--caminho", "SRV/3051:C:\\A\\SMALL.FDB", "--produto", "x"]);
    assert.strictEqual(r.erro, null);
    assert.deepStrictEqual(r.opcoes, { caminho: "C:\\A\\SMALL.FDB", host: "SRV", porta: "3051", produto: "x" });
    r = Dp.lerArgumentos(["--host", "outro", "--porta", "3060", "--caminho", "SRV/3051:C:\\A\\SMALL.FDB"]);
    assert.strictEqual(r.opcoes.host, "outro");
    assert.strictEqual(r.opcoes.porta, "3060");
    assert.strictEqual(r.opcoes.caminho, "C:\\A\\SMALL.FDB");
    assert.match(Dp.lerArgumentos(["--caminho", "\\\\srv\\x"]).erro, /pasta compartilhada/);
});

test("montarAlvo: opções vencem o config; padrões quando faltar", () => {
    const cfg = { fbHost: "srv", fbPorta: 3050, fdbPath: "C:\\A\\SMALL.FDB", fbUser: "SYSDBA", fbPass: "x" };
    assert.deepStrictEqual(Dp.montarAlvo({}, cfg), { host: "srv", porta: 3050, caminho: "C:\\A\\SMALL.FDB", usuario: "SYSDBA", senha: "x" });
    assert.strictEqual(Dp.montarAlvo({ host: "outro", porta: "3051", senha: "" }, cfg).host, "outro");
    assert.strictEqual(Dp.montarAlvo({ host: "outro", porta: "3051", senha: "" }, cfg).porta, 3051);
    assert.strictEqual(Dp.montarAlvo({ senha: "" }, cfg).senha, "", "senha vazia informada vale");
    const vazio = Dp.montarAlvo({}, {});
    assert.strictEqual(vazio.host, "127.0.0.1");
    assert.strictEqual(vazio.porta, 3050);
    assert.strictEqual(vazio.senha, "masterkey");
});

test("caminhosDeConfig: pasta de dados do ambiente primeiro, depois a do aplicativo", () => {
    const a = Dp.caminhosDeConfig({ CONSULTA_DESKTOP_DADOS: "/d", APPDATA: "/ap" }, "win32");
    assert.strictEqual(a[0], path.join("/d", "config.json"));
    assert.ok(a.includes(path.join("/ap", "Consulta Estoque", "config.json")));
    assert.ok(Dp.caminhosDeConfig({}, "linux").length >= 2, "sem variáveis, ainda há candidatos");
});

test("acharProdutos: código, código de barras, palavras sem acento e nada", () => {
    const r = retratoDuasColunas();
    assert.deepStrictEqual(Dp.acharProdutos(r, "00124"), [1]);
    assert.deepStrictEqual(Dp.acharProdutos(r, "7891234567895"), [0]);
    assert.deepStrictEqual(Dp.acharProdutos(r, "123"), [0], "código sem os zeros à esquerda");
    assert.deepStrictEqual(Dp.acharProdutos(r, "0007891234567895"), [0], "barras com zeros a mais");
    assert.deepStrictEqual(Dp.acharProdutos(r, "00123x"), [], "texto que não é número não perde o rigor");
    assert.deepStrictEqual(Dp.acharProdutos(r, "arroz"), [0, 1]);
    assert.deepStrictEqual(Dp.acharProdutos(r, "feijao carioca"), [2], "sem acento acha FEIJÃO");
    assert.deepStrictEqual(Dp.acharProdutos(r, "arroz integral"), [1]);
    assert.deepStrictEqual(Dp.acharProdutos(r, "inexistente"), []);
    assert.deepStrictEqual(Dp.acharProdutos(r, "   "), []);
    assert.deepStrictEqual(Dp.acharProdutos(null, "x"), []);
});

test("analisar: o preço novo está em outra coluna → principal e reserva", () => {
    const a = Dp.analisar(retratoDuasColunas(), { termo: "00123", preco: "25,90" });
    assert.strictEqual(a.conclusao, "outra-coluna");
    assert.strictEqual(a.colunaDoApp, "PRECO");
    assert.deepStrictEqual(a.sugestao, { principal: "PRECO_NOVO", reserva: "PRECO" });
    assert.strictEqual(a.candidatas[0].nome, "PRECO_NOVO");
    assert.strictEqual(a.candidatas[0].acertos, 1);
    assert.ok(a.produtos[0].numericas.find(n => n.nome === "PRECO_NOVO").bate);
    assert.ok(!a.produtos[0].numericas.find(n => n.nome === "PRECO").bate);
    // A coluna de preço novo é diferente do aplicativo em 2 linhas (a 3ª está zerada e não conta).
    const est = a.estatistica.find(x => x.nome === "PRECO_NOVO");
    assert.strictEqual(est.preenchidos, 2);
    assert.strictEqual(est.diferentesDoApp, 2);
    assert.strictEqual(a.recencia.find(x => x.nome === "ALTERADO").maisRecente, "2026-12-14T09:30:00.000Z");
});

test("analisar: o aplicativo já lê o valor novo, nenhuma coluna bate, sem preço, sem produto", () => {
    const r = retratoDuasColunas();
    assert.strictEqual(Dp.analisar(r, { termo: "00125", preco: "8,90" }).conclusao, "app-ja-le-o-novo");
    assert.strictEqual(Dp.analisar(r, { termo: "00123", preco: "99,99" }).conclusao, "nenhuma-coluna");
    assert.strictEqual(Dp.analisar(r, { termo: "00123" }).conclusao, "sem-preco");
    assert.strictEqual(Dp.analisar(r, { termo: "zzz", preco: "1" }).conclusao, "produto-nao-achado");
    assert.strictEqual(Dp.analisar(r, { preco: "1" }).conclusao, "sem-produto");
    assert.strictEqual(Dp.analisar(r, { termo: "00123", preco: "99,99" }).sugestao, null);
});

test("analisar: vários produtos — só vale a coluna que bate em todos; preço igual por coincidência não engana", () => {
    const r = retratoDuasColunas();
    // "arroz" acha 2 produtos; informar 25,90 bate em PRECO_NOVO só do primeiro.
    const a = Dp.analisar(r, { termo: "arroz", preco: "25,90" });
    assert.strictEqual(a.achados, 2);
    assert.strictEqual(a.candidatas[0].acertos, 1);
    assert.strictEqual(a.candidatas[0].total, 2);
    assert.strictEqual(a.conclusao, "outra-coluna");
});

test("montarRelatorio: traz as seções, a sugestão e nunca a senha", () => {
    const r = retratoDuasColunas();
    const a = Dp.analisar(r, { termo: "00123", preco: "25,90" });
    const texto = Dp.montarRelatorio(a, {
        alvo: { host: "srv", porta: 3050, caminho: "C:\\A\\SMALL.FDB", usuario: "SYSDBA", senha: "segredo123" },
        cfg: Object.assign(Config.padrao(), { fbPass: "segredo123" }),
        versaoFb: "3.0.13", bancoMon: "C:\\A\\SMALL.FDB",
        tabelas: [{ nome: "PRECOS", colunas: ["CODIGO", "PRECO"] }], log: ["[16-12-2026] [10:00:00] [BUSCA] Banco encontrado em srv:C:\\A\\SMALL.FDB"],
        agora: new Date(2026, 11, 16, 12, 0, 0)
    });
    for (const parte of ["1. BANCO LIDO", "2. IDADE DO CONTEÚDO", "3. PRODUTO PESQUISADO", "4. RESULTADO", "5. COLUNAS COM NOME DE PREÇO", "6. OUTRAS TABELAS", "7. ÚLTIMAS LINHAS DO LOG"]) {
        assert.ok(texto.includes(parte), parte);
    }
    assert.match(texto, /coluna principal = PRECO_NOVO; reserva .* = PRECO/);
    assert.match(texto, /★ PRECO_NOVO = 25,9/);
    assert.match(texto, /PRECOS: CODIGO, PRECO/);
    assert.ok(!texto.includes("segredo123"), "a senha nunca aparece");
    assert.ok(texto.includes("\r\n"), "quebras de linha do Windows");
});

test("lerLog: só linhas úteis, as últimas, e sem arquivo devolve vazio", () => {
    const pasta = tmp();
    const arq = path.join(pasta, "config.json");
    assert.deepStrictEqual(Dp.lerLog(null), []);
    assert.deepStrictEqual(Dp.lerLog(arq), []);
    const linhas = [];
    for (let i = 0; i < 40; i++) linhas.push("[16-12-2026] [10:00:" + String(i).padStart(2, "0") + "] [BUSCA] linha " + i);
    linhas.push("[16-12-2026] [10:01:00] [INFO] outra coisa");
    fs.writeFileSync(path.join(pasta, "consulta-estoque.log"), linhas.join("\n"));
    const l = Dp.lerLog(arq);
    assert.strictEqual(l.length, 25);
    assert.match(l[l.length - 1], /linha 39/);
    assert.ok(!l.some(x => /outra coisa/.test(x)));
});

// ── Execução completa com o Firebird simulado ────────────────────────────────
function bancoComDuasColunas() {
    const cols = COLS.concat([{ n: "PRECO_NOVO", tp: 27, tam: 8 }, { n: "ALTERADO", tp: 35, tam: 8 }]);
    const linhas = [
        { CODIGO: "00123", DESCRICAO: "ARROZ TIPO 1 5KG", REFERENCIA: "7891234567895", QTD_ATUAL: 12, PRECO: 20, PRECO_NOVO: 25.9, MEDIDA: "UN", ATIVO: "0", FORNECEDOR: "F", ALTERADO: new Date("2026-12-14T09:30:00Z") },
        { CODIGO: "00124", DESCRICAO: "FEIJÃO CARIOCA 1KG", REFERENCIA: "7891234567000", QTD_ATUAL: 0, PRECO: 8.9, PRECO_NOVO: 0, MEDIDA: "UN", ATIVO: "0", FORNECEDOR: "F", ALTERADO: new Date("2026-11-01T09:30:00Z") }
    ];
    return { tabela: "ESTOQUE", cols, linhas };
}

test("principal: leitura completa, relatório gravado, sem senha, só SELECT", async () => {
    const falso = criarFbFalso({ "srv|C:\\A\\SMALL.FDB": bancoComDuasColunas() });
    const pasta = tmp();
    const saida = path.join(pasta, "r.txt");
    const linhas = [];
    const codigo = await Dp.principal(["--host", "srv", "--caminho", "C:\\A\\SMALL.FDB", "--senha", "segredo123",
        "--produto", "00123", "--preco", "25,90", "--saida", saida], {
        Firebird: FB.blindar(falso, 2), escrever: t => linhas.push(t), ambiente: { APPDATA: pasta }, plataforma: "win32",
        agora: new Date(2026, 11, 16, 12, 0, 0)
    });
    assert.strictEqual(codigo, 0, linhas.join("\n"));
    const arquivo = fs.readFileSync(saida, "utf8");
    assert.ok(arquivo.startsWith("\ufeff"), "UTF-8 com BOM para abrir bem no Bloco de Notas");
    assert.match(arquivo, /coluna principal = PRECO_NOVO/);
    assert.match(arquivo, /ALTERADO: /);
    for (const saidaTexto of [arquivo, linhas.join("\n")]) assert.ok(!saidaTexto.includes("segredo123"), "a senha nunca aparece");
    assert.ok(falso.sql.length > 0);
    assert.ok(falso.sql.every(q => /^\s*(\/\*.*?\*\/\s*)?(select|with)\b/i.test(q)), "só consultas de leitura chegam ao banco: " + falso.sql.find(q => !/^\s*(select|with)\b/i.test(q)));
    assert.ok(falso.transacoes.length > 0 && falso.transacoes.every(t => t.readOnly), "toda transação é somente leitura");
});

test("principal: o caminho no formato SERVIDOR:caminho abre o banco certo", async () => {
    const falso = criarFbFalso({ "srv|C:\\A\\SMALL.FDB": bancoComDuasColunas() });
    const pasta = tmp();
    const linhas = [];
    const codigo = await Dp.principal(["--caminho", "srv:C:\\A\\SMALL.FDB", "--produto", "7891234567895", "--preco", "25,90", "--saida", path.join(pasta, "r.txt")],
        { Firebird: FB.blindar(falso, 2), escrever: t => linhas.push(t), ambiente: { APPDATA: pasta }, plataforma: "win32" });
    assert.strictEqual(codigo, 0, linhas.join("\n"));
    assert.strictEqual(falso.attaches[0].host, "srv");
    assert.strictEqual(falso.attaches[0].database, "C:\\A\\SMALL.FDB");
    assert.match(linhas.join("\n"), /coluna principal = PRECO_NOVO/);
});

test("principal: usa o config.json do aplicativo quando não há opções de banco", async () => {
    const falso = criarFbFalso({ "srv|C:\\B\\SMALL.FDB": bancoComDuasColunas() });
    const pasta = tmp();
    const arqConfig = path.join(pasta, "config.json");
    Config.salvar(arqConfig, Config.normalizar({ fbHost: "srv", fdbPath: "C:\\B\\SMALL.FDB", fbPass: "x" }));
    const linhas = [];
    const codigo = await Dp.principal(["--config", arqConfig, "--produto", "feijao", "--preco", "8,90", "--saida", path.join(pasta, "r.txt")],
        { Firebird: FB.blindar(falso, 2), escrever: t => linhas.push(t), ambiente: {}, plataforma: "win32" });
    assert.strictEqual(codigo, 0, linhas.join("\n"));
    assert.match(linhas.join("\n"), /O aplicativo JÁ lê o preço novo/);
});

test("principal: erros claros (sem caminho, servidor fora do ar, ajuda, argumento ruim)", async () => {
    const falso = criarFbFalso({ "srv|C:\\A\\SMALL.FDB": bancoComDuasColunas() });
    const fb = FB.blindar(falso, 2);
    const rodar = async (argv, extra) => {
        const linhas = [];
        const codigo = await Dp.principal(argv, Object.assign({ Firebird: fb, escrever: t => linhas.push(t), ambiente: { APPDATA: tmp() }, plataforma: "win32" }, extra || {}));
        return { codigo, texto: linhas.join("\n") };
    };
    let r = await rodar(["--produto", "x"]);
    assert.strictEqual(r.codigo, 2);
    assert.match(r.texto, /caminho do banco/);
    r = await rodar(["--host", "fora", "--caminho", "C:\\A\\SMALL.FDB", "--saida", path.join(tmp(), "r.txt")]);
    assert.strictEqual(r.codigo, 1);
    assert.match(r.texto, /Erro ao ler o banco/);
    r = await rodar(["--ajuda"]);
    assert.strictEqual(r.codigo, 0);
    assert.match(r.texto, /somente leitura/);
    r = await rodar(["--preco", "abc"]);
    assert.strictEqual(r.codigo, 2);
});
