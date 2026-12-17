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

// ── Busca automática, padrões, banco do aplicativo e cadastros parecidos ─────

// Banco com um produto de código 10754 (preço informado) e, opcionalmente, um cadastro parecido.
function bancoComProduto(preco, extras) {
    const linhas = [
        { CODIGO: "10754", DESCRICAO: "PRODUTO EXEMPLO 15KG", REFERENCIA: "7890000000999", QTD_ATUAL: 6, PRECO: preco, MEDIDA: "UN", ATIVO: "0", FORNECEDOR: "F" },
        { CODIGO: "20001", DESCRICAO: "OUTRO ITEM", REFERENCIA: "7890000000111", QTD_ATUAL: 1, PRECO: 5, MEDIDA: "UN", ATIVO: "0", FORNECEDOR: "F" }
    ].concat(extras || []);
    return { tabela: "ESTOQUE", cols: COLS, linhas };
}

// Firebird simulado que também guarda as opções de conexão (para conferir porta, usuário e senha usados).
function fbComEspiao(bancos) {
    const falso = criarFbFalso(bancos);
    const opcoes = [];
    const original = falso.attach;
    falso.attach = function (o, cb) { opcoes.push(Object.assign({}, o)); return original.call(this, o, cb); };
    return { falso, opcoes, driver: FB.blindar(falso, 2) };
}

const SISTEMA_VAZIO = { listar: () => [], pastaAtual: "" };
const depsBase = (extra, linhas) => Object.assign({ escrever: t => linhas.push(t), ambiente: { APPDATA: tmp() }, plataforma: "win32", sistema: SISTEMA_VAZIO,
    agora: new Date(2026, 11, 16, 12, 0, 0) }, extra || {});

// localizar de mentira: testa os candidatos pelo `validar` recebido, como o real, e devolve o primeiro que abre.
const localizarCom = candidatos => async dep => {
    const falhas = [];
    for (const c of candidatos) {
        const r = await dep.validar(c.host, c.caminho);
        if (r.ok) return { achado: c, falhas, outros: [], mensagem: "Banco encontrado em " + c.host + ":" + c.caminho };
        falhas.push(Object.assign({ host: c.host, caminho: c.caminho }, r));
    }
    return { achado: null, falhas, outros: [], mensagem: "O SMALL.FDB não foi encontrado em lugar nenhum." };
};

function gravarConfigApp(pasta, dados) {
    const arq = path.join(pasta, "config.json");
    Config.salvar(arq, Config.normalizar(dados));
    return arq;
}

test("lerArgumentos: variáveis DP_* completam o que não veio na linha de comando; em branco = não informado", () => {
    const env = { DP_CAMINHO: "srv:C:\\A\\SMALL.FDB", DP_PORTA: " 3051 ", DP_USUARIO: "ADM", DP_SENHA: "se nha", DP_PRODUTO: "arroz", DP_PRECO: "25,90", DP_PRECO_ANTIGO: "20", DP_CONFIG: "C:\\c.json" };
    const r = Dp.lerArgumentos([], env);
    assert.strictEqual(r.erro, null);
    assert.deepStrictEqual(r.opcoes, { caminho: "C:\\A\\SMALL.FDB", host: "srv", porta: "3051", usuario: "ADM", senha: "se nha", produto: "arroz", preco: "25,90", precoAntigo: "20", config: "C:\\c.json" });
    // A linha de comando vence a variável.
    assert.strictEqual(Dp.lerArgumentos(["--porta", "3060", "--preco-antigo=19,5"], env).opcoes.porta, "3060");
    assert.strictEqual(Dp.lerArgumentos(["--preco-antigo=19,5"], env).opcoes.precoAntigo, "19,5");
    // Enter em branco (variáveis vazias ou só espaços) não informa nada: valem os padrões.
    const vazio = Dp.lerArgumentos([], { DP_CAMINHO: "", DP_PORTA: "  ", DP_USUARIO: "", DP_SENHA: "", DP_PRODUTO: " ", DP_PRECO: "", DP_PRECO_ANTIGO: "", DP_CONFIG: "" });
    assert.strictEqual(vazio.erro, null);
    assert.deepStrictEqual(vazio.opcoes, {});
    // Senha só com espaços é uma senha; valor ruim nas variáveis dá erro claro.
    assert.strictEqual(Dp.lerArgumentos([], { DP_SENHA: "  " }).opcoes.senha, "  ");
    assert.match(Dp.lerArgumentos([], { DP_PRECO_ANTIGO: "abc" }).erro, /aplicativo mostra/);
    assert.match(Dp.lerArgumentos([], { DP_PORTA: "99999" }).erro, /porta/);
    assert.match(Dp.lerArgumentos([], { DP_CAMINHO: "\\\\srv\\x" }).erro, /pasta compartilhada/);
    assert.match(Dp.lerArgumentos(["--preco-antigo", "x"]).erro, /aplicativo mostra/);
});

test("caminhosDeConfig: pasta de dados, todos os usuários do Windows e a versão portátil", () => {
    const arvore = {
        "C:\\Users": ["Administrador", "Caixa", "Public", "Default", "desktop.ini"],
        "C:\\Users\\Caixa\\Desktop": ["Consulta Estoque 1.9.1", "atalho.lnk"],
        "D:\\": ["ConsultaEstoque-dados"]
    };
    const listar = p => arvore[p] || [];
    const c = Dp.caminhosDeConfig({ USERPROFILE: "C:\\Users\\Administrador", APPDATA: "C:\\Users\\Administrador\\AppData\\Roaming", SystemDrive: "C:" }, "win32", { listar });
    const tem = (...partes) => c.includes(path.join(...partes));
    assert.ok(tem("C:\\Users\\Administrador\\AppData\\Roaming", "Consulta Estoque", "config.json"), "usuário atual");
    assert.ok(tem("C:\\Users\\Caixa", "AppData", "Roaming", "Consulta Estoque", "config.json"), "outro usuário do Windows");
    assert.ok(!c.some(x => /Public|Default|desktop\.ini/.test(x)), "contas de sistema não entram");
    assert.ok(tem("C:\\Users\\Caixa\\Desktop", "Consulta Estoque 1.9.1", "ConsultaEstoque-dados", "config.json"), "portátil numa subpasta da Área de Trabalho");
    assert.ok(tem("D:\\", "ConsultaEstoque-dados", "config.json"), "portátil na raiz do disco");
    assert.ok(!c.some(x => /atalho\.lnk/.test(x)), "arquivos com extensão não são pastas");
    assert.strictEqual(new Set(c).size, c.length, "sem repetição");
    // Fora do Windows só valem a pasta do ambiente e a do usuário.
    assert.ok(Dp.caminhosDeConfig({ HOME: "/h" }, "linux", { listar }).length <= 3);
});

test("mesmoBanco: localhost = 127.0.0.1, sem diferença de caixa nem de barra; servidor diferente não é o mesmo", () => {
    assert.ok(Dp.mesmoBanco({ host: "SRV", caminho: "C:\\A\\SMALL.FDB" }, { host: "srv", caminho: "c:/a/small.fdb" }));
    assert.ok(Dp.mesmoBanco({ host: "localhost", caminho: "C:\\A.FDB" }, { host: "127.0.0.1", caminho: "C:\\A.FDB" }));
    assert.ok(Dp.mesmoBanco({ host: "", caminho: "C:\\A.FDB" }, { host: "127.0.0.1", caminho: "C:\\A.FDB" }));
    assert.ok(!Dp.mesmoBanco({ host: "srv", caminho: "C:\\A.FDB" }, { host: "outro", caminho: "C:\\A.FDB" }));
    assert.ok(!Dp.mesmoBanco({ host: "srv", caminho: "C:\\A.FDB" }, { host: "srv", caminho: "C:\\B.FDB" }));
    assert.ok(!Dp.mesmoBanco(null, { host: "srv", caminho: "C:\\A.FDB" }));
    assert.ok(!Dp.mesmoBanco({ host: "srv", caminho: "" }, { host: "srv", caminho: "" }), "sem caminho nunca é o mesmo");
});

function retratoComDuplicados() {
    const col = (nome, tipo, tp) => ({ nome, tipo, tp: tp || 0, st: 0, tam: 10 });
    const colunas = [col("CODIGO", "VARCHAR", 37), col("DESCRICAO", "VARCHAR", 37), col("REFERENCIA", "VARCHAR", 37), col("PRECO", "NUM", 27), col("ATIVO", "VARCHAR", 37)];
    const linhas = [
        ["10754", "PRODUTO EXEMPLO 15KG", "7890000000999", 155, "0"],
        ["10755", "Produto  Exemplo 15kg", "0000", 133, "0"],          // mesma descrição (maiúsculas e espaços diferentes)
        ["10756", "OUTRO NOME", "07890000000999", 133, "1"],           // mesmo código de barras, com zero à esquerda
        ["10757", "ITEM SEM BARRAS", "0", 9, "0"],
        ["10758", "ITEM SEM BARRAS", "0", 9, "0"],                      // "0" não é código de barras; a descrição repete
        ["10759", "CURTO", "123", 1, "0"],
        ["10760", "CURTO 2", "123", 1, "0"]                             // código curto não conta como código de barras
    ];
    const papeis = { codigo: "CODIGO", descricao: "DESCRICAO", referencia: "REFERENCIA", preco: "PRECO", ativo: "ATIVO" };
    return Dados.montarRetrato({ origem: "h:X", tabela: "ESTOQUE", colunas, papeis, linhas, carregadoEm: 1 });
}

test("acharDuplicados: mesmo código de barras (com zeros) e mesma descrição; ignora código curto e '0'", () => {
    const r = retratoComDuplicados();
    const [d0, d3, d5] = Dp.acharDuplicados(r, [0, 3, 5], 133);
    assert.strictEqual(d0.total, 2);
    assert.deepStrictEqual(d0.parecidos.map(x => [x.codigo, x.motivo, x.preco, x.temAntigo]),
        [["10755", "mesma descrição", 133, true], ["10756", "mesmo código de barras", 133, true]]);
    assert.strictEqual(d0.parecidos[1].ativo, "1");
    assert.deepStrictEqual(d3.parecidos.map(x => [x.codigo, x.motivo]), [["10758", "mesma descrição"]]);
    assert.strictEqual(d5.total, 0, "código de barras curto não gera cadastro parecido");
    assert.deepStrictEqual(Dp.acharDuplicados(null, [0], 1), [], "sem retrato");
    assert.deepStrictEqual(Dp.acharDuplicados(r, [], 1), []);
});

test("acharDuplicados: no máximo 10 listados, mas todos contados", () => {
    const col = (nome, tipo, tp) => ({ nome, tipo, tp: tp || 0, st: 0, tam: 10 });
    const colunas = [col("CODIGO", "VARCHAR", 37), col("DESCRICAO", "VARCHAR", 37), col("PRECO", "NUM", 27)];
    const linhas = [];
    for (let i = 0; i < 25; i++) linhas.push([String(i), "ITEM REPETIDO", 1]);
    const r = Dados.montarRetrato({ origem: "h:X", tabela: "ESTOQUE", colunas, papeis: { codigo: "CODIGO", descricao: "DESCRICAO", preco: "PRECO" }, linhas, carregadoEm: 1 });
    const [d] = Dp.acharDuplicados(r, [0], null);
    assert.strictEqual(d.total, 24);
    assert.strictEqual(d.parecidos.length, 10);
});

test("analisar: de onde vem o valor que o aplicativo mostra (coluna, cadastro parecido ou nenhum)", () => {
    const r = retratoComDuplicados();
    let a = Dp.analisar(r, { termo: "10754", preco: "155", precoAntigo: "133" });
    assert.strictEqual(a.conclusao, "app-ja-le-o-novo");
    assert.strictEqual(a.produtos[0].precoApp, 155);
    assert.strictEqual(a.antigo.nasColunas.length, 0);
    assert.deepStrictEqual(a.antigo.nosParecidos.map(x => x.codigo), ["10755", "10756"]);
    // O valor está numa coluna do próprio produto.
    a = Dp.analisar(r, { termo: "10755", preco: "155", precoAntigo: "133" });
    assert.deepStrictEqual(a.antigo.nasColunas, [{ codigo: "10755", coluna: "PRECO" }]);
    // O valor não existe: nada achado.
    a = Dp.analisar(r, { termo: "10754", preco: "155", precoAntigo: "77" });
    assert.deepStrictEqual([a.antigo.nasColunas.length, a.antigo.nosParecidos.length], [0, 0]);
    // Sem o valor do aplicativo, nada a procurar.
    assert.strictEqual(Dp.analisar(r, { termo: "10754", preco: "155" }).antigo, null);
});

test("montarRelatorio: resumo, seções e nunca a senha", () => {
    const r = retratoComDuplicados();
    const a = Dp.analisar(r, { termo: "10754", preco: "155", precoAntigo: "133" });
    const cfg = Object.assign(Config.padrao(), { fbPass: "segredo123", fbHost: "velho", fdbPath: "C:\\V\\SMALL.FDB", modo: "direto" });
    const texto = Dp.montarRelatorio(a, {
        alvo: { host: "srv", porta: 3050, caminho: "C:\\A\\SMALL.FDB", usuario: "SYSDBA", senha: "segredo123" },
        origemBanco: "busca automática", buscados: [{ host: "srv", caminho: "C:\\A\\SMALL.FDB", ok: true, motivo: "" }, { host: "x", caminho: "C:\\X.FDB", ok: false, motivo: "servidor não respondeu" }],
        config: { arquivo: "C:\\Users\\Caixa\\AppData\\Roaming\\Consulta Estoque\\config.json", outros: [], cfg },
        app: { banco: { host: "velho", porta: 3050, caminho: "C:\\V\\SMALL.FDB" }, mesmo: false,
            leitura: { ok: true, itens: 50, colunaPreco: "PRECO", recencia: [{ nome: "ULT_VENDA", maisRecente: "2026-11-01T00:00:00.000Z" }], produtos: [{ codigo: "10754", descricao: "PRODUTO EXEMPLO 15KG", preco: 133, antigo: true }] } },
        versaoFb: "2.5.2", bancoMon: "C:\\A\\SMALL.FDB", tabelas: [{ nome: "PRECOS", colunas: ["CODIGO", "PRECO"] }],
        log: ["[16-12-2026] [10:00:00] [BUSCA] Banco encontrado em srv:C:\\A\\SMALL.FDB"], agora: new Date(2026, 11, 16, 12, 0, 0)
    });
    for (const parte of ["RESUMO", "1. BANCO LIDO", "2. BANCO CONFIGURADO NO APLICATIVO", "3. IDADE DO CONTEÚDO", "4. PRODUTO PESQUISADO", "5. CADASTROS COM O MESMO CÓDIGO",
        "6. RESULTADO", "7. COLUNAS COM NOME DE PREÇO", "8. OUTRAS TABELAS", "9. ÚLTIMAS LINHAS DO LOG"]) assert.ok(texto.includes(parte), parte);
    assert.match(texto, /OUTRO endereço \(velho:C:\\V\\SMALL\.FDB\) e traz R\$ 133,00/);
    assert.match(texto, /EXISTE no banco lido: cadastro 10755 \(mesma descrição\); cadastro 10756 \(mesmo código de barras\)/);
    assert.match(texto, /ATENÇÃO: o endereço é DIFERENTE/);
    assert.match(texto, /☆ \(é o valor que o aplicativo mostra\)/);
    assert.match(texto, /Bancos testados na busca: srv:C:\\A\\SMALL\.FDB \(abriu\) \| x:C:\\X\.FDB \(não abriu: servidor não respondeu\)/);
    assert.match(texto, /Modo do aplicativo: direto/);
    assert.ok(!texto.includes("segredo123"), "a senha nunca aparece");
    assert.ok(texto.includes("\r\n"), "quebras de linha do Windows");
});

test("montarRelatorio: sem config.json não finge dados do aplicativo; valor que não existe no banco aponta outro banco", () => {
    const a = Dp.analisar(retratoComDuplicados(), { termo: "10754", preco: "155", precoAntigo: "77" });
    const texto = Dp.montarRelatorio(a, { alvo: { host: "srv", porta: 3050, caminho: "C:\\A.FDB", usuario: "SYSDBA" }, config: { arquivo: null, outros: [], cfg: Config.padrao() }, app: null });
    assert.match(texto, /config\.json do aplicativo não encontrado/);
    assert.ok(!/Modo do aplicativo/.test(texto), "o modo padrão não é mostrado como se fosse do aplicativo");
    assert.match(texto, /NÃO existe no banco lido para este produto: o aplicativo está lendo outro banco/);
    assert.match(texto, /Log não encontrado/);
});

test("lerConfigDoAplicativo: o primeiro vale, os demais são listados; explícito inexistente = não achado", () => {
    const p1 = tmp(), p2 = tmp();
    const a1 = gravarConfigApp(p1, { fbHost: "um", fdbPath: "C:\\1.FDB" });
    const a2 = gravarConfigApp(p2, { fbHost: "dois", fdbPath: "C:\\2.FDB" });
    const r = Dp.lerConfigDoAplicativo({}, { CONSULTA_DESKTOP_DADOS: p1, APPDATA: p2 }, "win32", SISTEMA_VAZIO);
    assert.strictEqual(r.arquivo, a1);
    assert.strictEqual(r.cfg.fbHost, "um");
    assert.deepStrictEqual(r.outros, [path.join(p2, "Consulta Estoque", "config.json")].filter(x => fs.existsSync(x)), "só os que existem");
    assert.strictEqual(Dp.lerConfigDoAplicativo({ config: a2 }, {}, "win32", SISTEMA_VAZIO).arquivo, a2);
    const nada = Dp.lerConfigDoAplicativo({ config: path.join(p1, "nao-existe.json") }, {}, "win32", SISTEMA_VAZIO);
    assert.strictEqual(nada.arquivo, null);
    assert.strictEqual(Dp.lerConfigDoAplicativo({}, { APPDATA: tmp() }, "win32", SISTEMA_VAZIO).arquivo, null);
});

test("procurarBanco: a validação devolve a data da atividade (como o aplicativo), para escolher o banco em uso", async () => {
    const cols = COLS.concat([{ n: "ULT_VENDA", tp: 35, tam: 8 }]);
    const emUso = Object.assign(bancoComProduto(155), { cols });
    emUso.linhas[0].ULT_VENDA = new Date(Date.now() - 3600000);
    const { driver } = fbComEspiao({ "srv|C:\\A\\SMALL.FDB": emUso, "semdata|C:\\B\\SMALL.FDB": bancoComProduto(133) });
    const respostas = {};
    await Dp.procurarBanco(driver, { host: "", porta: 3050, caminho: "", usuario: "SYSDBA", senha: "masterkey" }, {
        localizar: async dep => {
            respostas.emUso = await dep.validar("srv", "C:\\A\\SMALL.FDB");
            respostas.semData = await dep.validar("semdata", "C:\\B\\SMALL.FDB");
            return { achado: { host: "srv", caminho: "C:\\A\\SMALL.FDB" }, outros: [], mensagem: "x" };
        }
    }, () => {});
    assert.strictEqual(respostas.emUso.ok, true);
    assert.strictEqual(respostas.emUso.frescor, emUso.linhas[0].ULT_VENDA.getTime());
    assert.strictEqual(respostas.emUso.frescorColuna, "ULT_VENDA");
    assert.strictEqual(respostas.semData.frescor, 0, "banco sem coluna de data: sem como comparar");
});

test("procurarBanco: abre cada candidato só para leitura com os padrões e registra o que foi testado", async () => {
    const { falso, opcoes, driver } = fbComEspiao({
        "srv|C:\\A\\SMALL.FDB": bancoComProduto(155),
        "semtab|C:\\B\\SMALL.FDB": Object.assign(bancoComProduto(1), { semTabela: true }),
        "auth|C:\\C\\SMALL.FDB": Object.assign(bancoComProduto(1), { authErro: true })
    });
    const linhas = [];
    const r = await Dp.procurarBanco(driver, { host: "", porta: 3050, caminho: "", usuario: "SYSDBA", senha: "masterkey" }, {
        localizar: localizarCom([{ host: "fora", caminho: "C:\\Z.FDB" }, { host: "auth", caminho: "C:\\C\\SMALL.FDB" }, { host: "semtab", caminho: "C:\\B\\SMALL.FDB" }, { host: "srv", caminho: "C:\\A\\SMALL.FDB" }])
    }, t => linhas.push(t));
    assert.deepStrictEqual(r.achado, { host: "srv", caminho: "C:\\A\\SMALL.FDB" });
    assert.deepStrictEqual(r.buscados.map(x => [x.host, x.ok]), [["fora", false], ["auth", false], ["semtab", false], ["srv", true]]);
    assert.match(r.buscados[2].motivo, /tabela de produtos|SELECT|Tabela/i);
    assert.ok(opcoes.every(o => o.user === "SYSDBA" && o.password === "masterkey" && o.port === 3050), JSON.stringify(opcoes));
    assert.ok(falso.sql.every(q => /^\s*(select|with)\b/i.test(q)), "só leitura");
    assert.ok(falso.transacoes.every(t => t.readOnly));
    // A busca não leva o endereço do aplicativo: começa do zero.
    let recebido;
    await Dp.procurarBanco(driver, { porta: 3055, usuario: "U", senha: "S" }, { localizar: async dep => { recebido = dep.cfg; return { achado: null, outros: [], mensagem: "x" }; } }, () => {});
    assert.deepStrictEqual([recebido.fbHost, recebido.fdbPath, recebido.fbPorta, recebido.metaBusca], ["", "", 3055, "rede"]);
});

test("principal: Enter no caminho = busca automática com os padrões 3050, SYSDBA e masterkey", async () => {
    const { falso, opcoes, driver } = fbComEspiao({ "srv|C:\\A\\SMALL.FDB": bancoComProduto(155) });
    const pasta = tmp();
    const saida = path.join(pasta, "r.txt");
    const linhas = [];
    const codigo = await Dp.principal(["--produto", "10754", "--preco", "155", "--saida", saida], depsBase({
        Firebird: driver, localizar: localizarCom([{ host: "outro", caminho: "C:\\X\\SMALL.FDB" }, { host: "srv", caminho: "C:\\A\\SMALL.FDB" }])
    }, linhas));
    assert.strictEqual(codigo, 0, linhas.join("\n"));
    assert.ok(opcoes.length >= 2 && opcoes.every(o => o.user === "SYSDBA" && o.password === "masterkey" && o.port === 3050), JSON.stringify(opcoes));
    const arquivo = fs.readFileSync(saida, "utf8");
    assert.match(arquivo, /Servidor: srv:3050 \| Caminho: C:\\A\\SMALL\.FDB \| Usuário: SYSDBA/);
    assert.match(arquivo, /busca automática \(primeiro na rede, depois neste computador\)/);
    assert.match(arquivo, /Bancos testados na busca: outro:C:\\X\\SMALL\.FDB \(não abriu/);
    assert.match(arquivo, /O aplicativo JÁ lê o preço novo/);
    assert.ok(!arquivo.includes("masterkey") && !linhas.join("\n").includes("masterkey"), "a senha padrão não aparece");
    assert.ok(falso.sql.every(q => /^\s*(select|with)\b/i.test(q)) && falso.transacoes.every(t => t.readOnly), "só leitura");
});

test("principal: porta, administrador e senha informados valem na busca; senha nunca aparece", async () => {
    const { opcoes, driver } = fbComEspiao({ "srv|C:\\A\\SMALL.FDB": bancoComProduto(155) });
    const linhas = [];
    const codigo = await Dp.principal(["--produto", "10754", "--preco", "155", "--saida", path.join(tmp(), "r.txt")], depsBase({
        Firebird: driver, ambiente: { APPDATA: tmp(), DP_PORTA: "3051", DP_USUARIO: "ADM", DP_SENHA: "s3gr3d0" },
        localizar: localizarCom([{ host: "srv", caminho: "C:\\A\\SMALL.FDB" }])
    }, linhas));
    assert.strictEqual(codigo, 0, linhas.join("\n"));
    assert.ok(opcoes.every(o => o.user === "ADM" && o.password === "s3gr3d0" && o.port === 3051), JSON.stringify(opcoes));
    assert.ok(!linhas.join("\n").includes("s3gr3d0"));
});

test("principal: busca sem resultado e sem config.json → erro claro; com config.json usa o banco do aplicativo", async () => {
    const { driver } = fbComEspiao({ "app|C:\\V\\SMALL.FDB": bancoComProduto(133) });
    const nada = localizarCom([{ host: "fora", caminho: "C:\\Z.FDB" }]);
    let linhas = [];
    let codigo = await Dp.principal(["--produto", "10754"], depsBase({ Firebird: driver, localizar: nada }, linhas));
    assert.strictEqual(codigo, 1);
    assert.match(linhas.join("\n"), /não foi encontrado em lugar nenhum/);
    assert.match(linhas.join("\n"), /informando o caminho do banco/);
    // Com o config.json do aplicativo, a reserva é o banco dele.
    const pasta = tmp();
    gravarConfigApp(pasta, { fbHost: "app", fdbPath: "C:\\V\\SMALL.FDB", fbUser: "SYSDBA", fbPass: "dolojista" });
    linhas = [];
    const saida = path.join(pasta, "r.txt");
    codigo = await Dp.principal(["--produto", "10754", "--preco", "155", "--saida", saida], depsBase({ Firebird: driver, localizar: nada, ambiente: { CONSULTA_DESKTOP_DADOS: pasta } }, linhas));
    assert.strictEqual(codigo, 0, linhas.join("\n"));
    const arquivo = fs.readFileSync(saida, "utf8");
    assert.match(arquivo, /o banco configurado no aplicativo \(a busca automática não encontrou outro\)/);
    assert.match(arquivo, /É o MESMO endereço/);
    assert.ok(!arquivo.includes("dolojista"));
});

test("principal: o banco do aplicativo tem outro endereço → lê o mesmo produto nele e compara", async () => {
    const { falso, opcoes, driver } = fbComEspiao({
        "srv|C:\\A\\SMALL.FDB": bancoComProduto(155),
        "velho|C:\\V\\SMALL.FDB": bancoComProduto(133)
    });
    const pasta = tmp();
    gravarConfigApp(pasta, { fbHost: "velho", fdbPath: "C:\\V\\SMALL.FDB", fbUser: "DONO", fbPass: "dolojista", fbPorta: 3055 });
    const saida = path.join(pasta, "r.txt");
    const linhas = [];
    const codigo = await Dp.principal(["--produto", "10754", "--preco", "155", "--preco-antigo", "133", "--saida", saida], depsBase({
        Firebird: driver, ambiente: { CONSULTA_DESKTOP_DADOS: pasta }, localizar: localizarCom([{ host: "srv", caminho: "C:\\A\\SMALL.FDB" }])
    }, linhas));
    assert.strictEqual(codigo, 0, linhas.join("\n"));
    const arquivo = fs.readFileSync(saida, "utf8");
    assert.match(arquivo, /OUTRO endereço \(velho:C:\\V\\SMALL\.FDB\) e traz R\$ 133,00 para o produto 10754/);
    assert.match(arquivo, /PRECO = 133,00  ☆/);
    assert.match(arquivo, /NÃO existe no banco lido para este produto/);
    // A busca usou os padrões; só a leitura do banco do aplicativo usou o acesso do aplicativo.
    assert.ok(opcoes.filter(o => o.host === "srv").every(o => o.user === "SYSDBA" && o.password === "masterkey" && o.port === 3050));
    const doApp = opcoes.filter(o => o.host === "velho");
    assert.ok(doApp.length >= 1 && doApp.every(o => o.user === "DONO" && o.password === "dolojista" && o.port === 3055), JSON.stringify(doApp));
    for (const t of [arquivo, linhas.join("\n")]) assert.ok(!t.includes("dolojista") && !t.includes("masterkey"), "nenhuma senha");
    assert.ok(falso.sql.every(q => /^\s*(select|with)\b/i.test(q)) && falso.transacoes.every(t => t.readOnly));
});

test("principal: banco do aplicativo fora do ar não derruba o relatório; mostra o motivo", async () => {
    const { driver } = fbComEspiao({ "srv|C:\\A\\SMALL.FDB": bancoComProduto(155) });
    const pasta = tmp();
    gravarConfigApp(pasta, { fbHost: "desligado", fdbPath: "C:\\V\\SMALL.FDB" });
    const saida = path.join(pasta, "r.txt");
    const linhas = [];
    const codigo = await Dp.principal(["--caminho", "srv:C:\\A\\SMALL.FDB", "--produto", "10754", "--preco", "155", "--saida", saida], depsBase({
        Firebird: driver, ambiente: { CONSULTA_DESKTOP_DADOS: pasta }
    }, linhas));
    assert.strictEqual(codigo, 0, linhas.join("\n"));
    assert.match(fs.readFileSync(saida, "utf8"), /Não foi possível ler este banco aqui: /);
});

test("principal: --caminho manual usa os padrões (não o acesso do aplicativo) e informa como o banco foi escolhido", async () => {
    const { opcoes, driver } = fbComEspiao({ "srv|C:\\A\\SMALL.FDB": bancoComProduto(155) });
    const pasta = tmp();
    gravarConfigApp(pasta, { fbHost: "srv", fdbPath: "C:\\A\\SMALL.FDB", fbUser: "DONO", fbPass: "dolojista" });
    const saida = path.join(pasta, "r.txt");
    const linhas = [];
    const codigo = await Dp.principal(["--caminho", "srv:C:\\A\\SMALL.FDB", "--produto", "10754", "--preco", "155", "--saida", saida], depsBase({
        Firebird: driver, ambiente: { CONSULTA_DESKTOP_DADOS: pasta },
        localizar: async () => { throw new Error("a busca automática não deveria rodar"); }
    }, linhas));
    assert.strictEqual(codigo, 0, linhas.join("\n"));
    assert.ok(opcoes.filter(o => o.host === "srv").every(o => o.user === "SYSDBA" && o.password === "masterkey"), JSON.stringify(opcoes));
    assert.match(fs.readFileSync(saida, "utf8"), /informado por quem rodou o diagnóstico/);
    assert.match(fs.readFileSync(saida, "utf8"), /É o MESMO endereço/);
});

test("principal: erros claros (config.json informado ausente, servidor fora do ar, ajuda, argumento ruim)", async () => {
    const { driver } = fbComEspiao({ "srv|C:\\A\\SMALL.FDB": bancoComProduto(155) });
    const rodar = async (argv, extra) => {
        const linhas = [];
        const codigo = await Dp.principal(argv, depsBase(Object.assign({ Firebird: driver, localizar: async () => { throw new Error("busca não esperada"); } }, extra || {}), linhas));
        return { codigo, texto: linhas.join("\n") };
    };
    let r = await rodar(["--config", path.join(tmp(), "nao-existe.json"), "--produto", "x"]);
    assert.strictEqual(r.codigo, 2);
    assert.match(r.texto, /não consegui ler o config\.json informado/);
    r = await rodar(["--host", "fora", "--caminho", "C:\\A\\SMALL.FDB", "--saida", path.join(tmp(), "r.txt")]);
    assert.strictEqual(r.codigo, 1);
    assert.match(r.texto, /Erro ao ler o banco/);
    r = await rodar(["--ajuda"]);
    assert.strictEqual(r.codigo, 0);
    assert.match(r.texto, /somente leitura/);
    assert.match(r.texto, /Sem --caminho, o banco é procurado/);
    r = await rodar(["--preco", "abc"]);
    assert.strictEqual(r.codigo, 2);
    // A busca que falha por erro inesperado não derruba: vira mensagem e código 1 (sem config.json).
    r = await rodar(["--produto", "x"], { localizar: async () => { throw new Error("rede indisponível"); } });
    assert.strictEqual(r.codigo, 1);
    assert.match(r.texto, /Erro na busca do banco: rede indisponível/);
    // Sem o módulo do Firebird.
    const linhas = [];
    const sem = await Dp.principal(["--produto", "x"], depsBase({ Firebird: null, localizar: async () => null }, linhas));
    assert.ok(sem === 3 || sem === 1);
});
