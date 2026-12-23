"use strict";
// Testes do núcleo: trava somente leitura, leitura da tabela, busca, configuração.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

const FB = require("../src/firebird.js");
const Dados = require("../src/estoque-dados.js");
const Busca = require("../src/estoque-busca.js");
const Config = require("../src/config.js");
const { criarFbFalso, bancoExemplo } = require("./fb-falso.js");

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "ced-"));

test("trava: recusa qualquer SQL que não seja SELECT/WITH antes de chegar ao banco", async () => {
    const falso = criarFbFalso({ "h|X.FDB": bancoExemplo() });
    const fb = FB.blindar(falso, 2);
    const db = await FB.conectar(fb, { host: "h", caminho: "X.FDB" }, 2000);
    for (const sql of ["UPDATE ESTOQUE SET PRECO=0", "delete from estoque", "  INSERT INTO X VALUES (1)", "EXECUTE PROCEDURE P", "ALTER TABLE X", ""]) {
        await assert.rejects(FB.consultar(db, sql, [], 2000), /somente leitura/);
    }
    assert.strictEqual(falso.sql.length, 0, "nenhum comando de escrita pode sair");
    await FB.consultar(db, "/* c */ -- x\n select 1 from rdb$database", [], 2000);
    await FB.consultar(db, "WITH a AS (SELECT 1 FROM RDB$DATABASE) SELECT * FROM a", [], 2000);
    assert.strictEqual(falso.sql.length, 2);
});

test("trava: transação somente leitura, read committed + rec_version, sem espera", async () => {
    const falso = criarFbFalso({ "h|X.FDB": bancoExemplo() });
    const db = await FB.conectar(FB.blindar(falso, 2), { host: "h", caminho: "X.FDB" }, 2000);
    await FB.consultar(db, "SELECT 1 FROM RDB$DATABASE", [], 2000);
    assert.deepStrictEqual(falso.transacoes[0], { isolation: [15, 17], readOnly: true, wait: false });
    const falso0 = criarFbFalso({ "h|X.FDB": bancoExemplo() });
    const db0 = await FB.conectar(FB.blindar(falso0, 0), { host: "h", caminho: "X.FDB" }, 2000);
    await FB.consultar(db0, "SELECT 1 FROM RDB$DATABASE", [], 2000);
    assert.deepStrictEqual(falso0.transacoes[0], [15, 17], "node-firebird 0.x recebe só a lista");
});

test("conexão: prazo esgotado rejeita e classifica como tempo", async () => {
    const lento = { attach() { /* nunca responde */ } };
    await assert.rejects(FB.conectar(lento, { host: "h", caminho: "x" }, 100), e => FB.tipoErro(e) === "tempo");
});

test("erros: classificação em linguagem simples", () => {
    assert.strictEqual(FB.tipoErro(new Error("connect ECONNREFUSED 10.0.0.1:3050")), "inacessivel");
    assert.strictEqual(FB.tipoErro(new Error("I/O error during \"CreateFile (open)\"")), "arquivo");
    assert.strictEqual(FB.tipoErro(new Error("Your user name and password are not defined")), "auth");
    assert.strictEqual(FB.tipoErro(Object.assign(new Error("x"), { codigo: "TABELA" })), "tabela");
    assert.match(FB.explicarErro(new Error("ECONNREFUSED")), /servidor/i);
});

test("texto: UTF-8 válido, senão Windows-1252", () => {
    assert.strictEqual(FB.decodificarTexto(Buffer.from("RAÇÃO", "utf8")), "RAÇÃO");
    assert.strictEqual(FB.decodificarTexto(Buffer.from([0x52, 0x41, 0xC7, 0xC3, 0x4F])), "RAÇÃO");
    assert.strictEqual(FB.decodificarTexto(Buffer.from([0x80])), "€");
});

test("dados: lê a tabela com acentos, papéis das colunas (EAN em REFERENCIA) e ignora BLOB binário", async () => {
    const falso = criarFbFalso({ "h|X.FDB": bancoExemplo() });
    const db = await FB.conectar(FB.blindar(falso, 2), { host: "h", caminho: "X.FDB" }, 2000);
    const r = await Dados.carregarTabela(db, { origem: "h:X.FDB" });
    assert.strictEqual(r.tabela, "ESTOQUE");
    assert.strictEqual(r.papeis.barras, "REFERENCIA");
    assert.strictEqual(r.papeis.referencia, null);
    assert.strictEqual(r.papeis.qtd, "QTD_ATUAL");
    assert.strictEqual(r.linhas.length, 15);
    assert.ok(!r.colunas.some(c => c.nome === "FOTO"), "BLOB binário fica fora");
    assert.strictEqual(Dados.resumo(r, 0).descricao, "RAÇÃO GATO 1KG");
    assert.strictEqual(r.inverterAtivo, true, "'0' = ativo na maioria");
    assert.strictEqual(Dados.resumo(r, 0).ativo, true);
    assert.strictEqual(Dados.resumo(r, 2).ativo, false);
    assert.ok(r.octets);
});

test("dados: Firebird que recusa OCTETS → repete sem e lê do mesmo jeito", async () => {
    const falso = criarFbFalso({ "h|X.FDB": bancoExemplo({ octetsRecusa: true }) });
    const db = await FB.conectar(FB.blindar(falso, 2), { host: "h", caminho: "X.FDB" }, 2000);
    const r = await Dados.carregarTabela(db, {});
    assert.strictEqual(r.octets, false);
    assert.strictEqual(r.linhas.length, 15);
});

test("dados: banco sem a tabela de produtos → erro TABELA", async () => {
    const falso = criarFbFalso({ "h|X.FDB": bancoExemplo({ semTabela: true }) });
    const db = await FB.conectar(FB.blindar(falso, 2), { host: "h", caminho: "X.FDB" }, 2000);
    await assert.rejects(Dados.carregarTabela(db, {}), e => FB.tipoErro(e) === "tabela");
    assert.strictEqual(await Dados.temTabelaProduto(db), false);
});

async function retratoExemplo() {
    const falso = criarFbFalso({ "h|X.FDB": bancoExemplo() });
    const db = await FB.conectar(FB.blindar(falso, 2), { host: "h", caminho: "X.FDB" }, 2000);
    return { r: await Dados.carregarTabela(db, { origem: "h:X.FDB" }), db, falso };
}

test("busca: sem acento, vários termos, EAN, código com zeros à esquerda, exclusão", async () => {
    const { r } = await retratoExemplo();
    const f = Dados.fonteDe(r);
    const desc = res => res.itens.map(i => i.descricao);
    assert.deepStrictEqual(desc(Busca.pesquisar(f, { q: "racao gato" }, i => Dados.resumo(r, i))), ["RAÇÃO GATO 1KG"]);
    assert.deepStrictEqual(desc(Busca.pesquisar(f, { q: "7891234567895" }, i => Dados.resumo(r, i))), ["RAÇÃO GATO 1KG"]);
    assert.strictEqual(Busca.pesquisar(f, { q: "123" }, i => Dados.resumo(r, i)).itens[0].codigo, "00123");
    assert.deepStrictEqual(desc(Busca.pesquisar(f, { q: "racao -gato" }, i => Dados.resumo(r, i))), ["RAÇÃO CÃO 15KG"]);
    assert.strictEqual(Busca.pesquisar(f, { q: "", estoque: "negativo" }, i => Dados.resumo(r, i)).total, 1);
    assert.strictEqual(Busca.pesquisar(f, { q: "", ativos: true }, i => Dados.resumo(r, i)).total, 14);
});

test("dados: disco ida e volta, achar item pelo código após recarga, CSV protegido", async () => {
    const { r } = await retratoExemplo();
    const volta = Dados.doDisco(JSON.parse(JSON.stringify(Dados.paraDisco(r))));
    assert.ok(volta && volta.doDisco);
    assert.strictEqual(volta.linhas.length, r.linhas.length);
    assert.strictEqual(volta.busca[0], r.busca[0], "índice de busca refeito igual");
    assert.strictEqual(Dados.doDisco({ formato: 99 }), null);
    assert.strictEqual(Dados.doDisco({ formato: 1, colunas: [{ nome: "A" }], papeis: {}, linhas: [[1, 2]] }), null, "linha com tamanho errado é recusada");
    assert.strictEqual(Dados.acharIndice(volta, { i: 0, versao: "outra", codigo: "00124" }), 1);
    assert.strictEqual(Dados.acharIndice(volta, { i: 99, versao: volta.versao }), -1);
    const csv = Dados.csv(r, [3]);
    assert.ok(csv.startsWith("﻿CODIGO;"));
    assert.match(csv, /;'=CMD/, "texto começando com = vira texto no Excel");
});

test("dados: lerItem relê um item ao vivo e aplicarLinha atualiza lista e busca", async () => {
    const { r, db, falso } = await retratoExemplo();
    const banco = falso;
    // muda o estoque "no banco"
    const novo = await Dados.lerItem(db, r, "00123");
    assert.ok(Array.isArray(novo));
    novo[r.idxPapel.qtd] = 99;
    assert.ok(Dados.aplicarLinha(r, 0, novo));
    assert.strictEqual(Dados.resumo(r, 0).qtd, 99);
    assert.ok(banco.sql.some(s => /WHERE "CODIGO" = \?/.test(s)));
    assert.strictEqual(await Dados.lerItem(db, r, "NAOEXISTE"), null);
});

test("dados: lerItem com código repetido só devolve a linha do mesmo produto (na dúvida, nenhuma)", async () => {
    const banco = bancoExemplo();
    banco.linhas.push({ CODIGO: "00123", DESCRICAO: "OUTRO PRODUTO DO MESMO CÓDIGO", REFERENCIA: "", QTD_ATUAL: 50, PRECO: 9, MEDIDA: "UN", ATIVO: "0", FORNECEDOR: "" });
    const falso = criarFbFalso({ "h|X.FDB": banco });
    const db = await FB.conectar(FB.blindar(falso, 2), { host: "h", caminho: "X.FDB" }, 2000);
    const r = await Dados.carregarTabela(db, { origem: "h:X.FDB" });
    const kd = r.idxPapel.descricao, kq = r.idxPapel.qtd;
    const i = r.linhas.findIndex(l => l[kd] === "RAÇÃO GATO 1KG");
    assert.ok(i >= 0);
    banco.linhas[0].QTD_ATUAL = 4;
    assert.strictEqual(await Dados.lerItem(db, r, "00123"), null, "sem referência, código repetido é ambíguo");
    const lin = await Dados.lerItem(db, r, "00123", r.linhas[i]);
    assert.ok(lin, "com a linha anterior, acha o mesmo produto pela descrição");
    assert.strictEqual(lin[kd], "RAÇÃO GATO 1KG");
    assert.strictEqual(lin[kq], 4, "e não o outro produto de mesmo código (50)");
    const outra = r.linhas[i].slice(); outra[kd] = "DESCRIÇÃO QUE MUDOU";
    assert.strictEqual(await Dados.lerItem(db, r, "00123", outra), null, "descrição que não confere: nenhuma linha é aplicada");
    const unico = await Dados.lerItem(db, r, "00124", r.linhas[0]);
    assert.ok(unico && unico[kd] === "RAÇÃO CÃO 15KG", "código único não depende da descrição");
});

test("config: valores inválidos voltam ao padrão, faixas respeitadas, chaves desconhecidas descartadas", () => {
    const c = Config.normalizar({ modo: "xyz", copiaACadaMin: 0, diretoRecarregarSeg: "999999", zoom: "1,5", fbHostFixo: "true", lixo: 1 });
    assert.strictEqual(c.modo, "copia");
    assert.strictEqual(c.copiaACadaMin, 1);
    assert.strictEqual(c.diretoRecarregarSeg, 3600);
    assert.strictEqual(c.zoom, 1.5);
    assert.strictEqual(c.fbHostFixo, true);
    assert.strictEqual(c.lixo, undefined);
    assert.strictEqual(Config.semSenha({ fbPass: "x" }).fbPass, "••••");
});

test("config: arquivo corrompido é guardado e o app abre com os padrões", () => {
    const d = tmp();
    const arq = path.join(d, "config.json");
    fs.writeFileSync(arq, "{ isto não é json");
    const r = Config.carregar(arq);
    assert.strictEqual(r.cfg.modo, "copia");
    assert.match(r.aviso, /corrompido/);
    assert.ok(fs.readdirSync(d).some(n => n.startsWith("config.json.corrompido-")));
    Config.salvar(arq, Object.assign(r.cfg, { fbHost: "10.0.0.5" }));
    assert.strictEqual(Config.carregar(arq).cfg.fbHost, "10.0.0.5");
    assert.strictEqual(Config.carregar(path.join(d, "nao-existe.json")).aviso, null);
});

test("admin: senha guardada só como hash (pbkdf2), conferência correta e chaves sensíveis", () => {
    const h = Config.gerarHashSenha("1234");
    assert.match(h, /^pbkdf2\$\d+\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    assert.ok(!h.includes("1234"));
    assert.strictEqual(Config.conferirSenha("1234", h), true);
    assert.strictEqual(Config.conferirSenha("12345", h), false);
    assert.strictEqual(Config.conferirSenha("", ""), false);
    assert.strictEqual(Config.conferirSenha(null, h), false);
    assert.notStrictEqual(Config.gerarHashSenha("1234"), h, "sal diferente a cada vez");
    assert.strictEqual(Config.validarValor("senhaAdmin", "texto-qualquer"), "", "registro inválido não é aceito");
    const atual = Config.padrao();
    assert.deepStrictEqual(Config.sensiveisAlteradas(atual, { tema: "escuro", zoom: 1.2, som: false }), [], "opções visuais são públicas");
    assert.deepStrictEqual(Config.sensiveisAlteradas(atual, { persistente: false, fbHost: "X", mostrarCusto: true }).sort(), ["fbHost", "mostrarCusto", "persistente"]);
    assert.deepStrictEqual(Config.sensiveisAlteradas(atual, { persistente: true, copiaACadaMin: "180" }), [], "valor igual ao atual não conta como mudança");
    assert.strictEqual(Config.semSenha({ senhaAdmin: h }).senhaAdmin, "(definida)");
});

test("config: padrões do quiosque e da cópia (3 horas), hora do reinício diário validada", () => {
    const c = Config.padrao();
    assert.strictEqual(c.copiaACadaMin, 180);
    assert.strictEqual(c.limparAposSeg, 60);
    assert.strictEqual(c.iniciarComWindows, true);
    assert.strictEqual(c.persistente, true);
    assert.strictEqual(c.sempreNoTopo, true);
    assert.strictEqual(c.telaCheia, undefined, "tela cheia não é mais opção: é permanente");
    assert.strictEqual(Config.validarValor("reiniciarDiario", "6:30"), "06:30");
    assert.strictEqual(Config.validarValor("reiniciarDiario", "24:00"), "");
    assert.strictEqual(Config.validarValor("reiniciarDiario", "abc"), "");
});

test("busca: coringa * no mesmo campo e filtro de preço >valor / <valor (o próprio valor entra)", async () => {
    const { r } = await retratoExemplo();
    const f = Dados.fonteDe(r);
    const desc = (q, o) => Busca.pesquisar(f, Object.assign({ q }, o || {}), i => Dados.resumo(r, i)).itens.map(i => i.descricao).sort();
    assert.deepStrictEqual(desc("racao*15"), ["RAÇÃO CÃO 15KG"]);
    assert.deepStrictEqual(desc("rac*kg"), ["RAÇÃO CÃO 15KG", "RAÇÃO GATO 1KG"]);
    assert.deepStrictEqual(desc("racao*15", { coringa: false }), [], "coringa desligado: * é texto");
    assert.deepStrictEqual(desc("rac*gato", { contem: false }), ["RAÇÃO GATO 1KG"], "sem \"Contém\": o campo começa pelo padrão");
    assert.deepStrictEqual(desc("racao >100"), ["RAÇÃO CÃO 15KG"]);
    assert.deepStrictEqual(desc("racao <25,90"), ["RAÇÃO GATO 1KG"], "valor igual entra");
    assert.deepStrictEqual(desc("racao <25,89"), []);
    assert.deepStrictEqual(desc("item >=5 <6"), ["ITEM GENÉRICO 4", "ITEM GENÉRICO 5"]);
    assert.strictEqual(Busca.pesquisar(f, { q: "racao >100", preco: false }, i => i).total, 0, "preço desligado: \">100\" é texto");
    assert.strictEqual(Busca.pesquisar(f, { q: "*" }, i => i).total, 15, "só * não filtra nada");
    assert.deepStrictEqual(Busca.separarPreco("racao >1.500,00 <R$ 2000"), { texto: "racao", min: 1500, max: 2000 });
    assert.deepStrictEqual(Busca.separarPreco("cabo >50kg"), { texto: "cabo >50kg", min: null, max: null }, "valor com letras grudadas não é preço");
    assert.strictEqual(Busca.lerValor("49.90"), 49.9);
    assert.strictEqual(Busca.lerValor("1.500"), 1500);
    assert.strictEqual(Busca.lerValor("abc"), null);
});

test("busca: filtro de peso >9kg / <500g pelo peso escrito na descrição (o próprio peso entra)", async () => {
    const { r } = await retratoExemplo();
    const f = Dados.fonteDe(r);
    const desc = (q, o) => Busca.pesquisar(f, Object.assign({ q }, o || {}), i => Dados.resumo(r, i)).itens.map(i => i.descricao).sort();
    assert.deepStrictEqual(desc("racao >9kg"), ["RAÇÃO CÃO 15KG"]);
    assert.deepStrictEqual(desc("racao >15kg"), ["RAÇÃO CÃO 15KG"], "peso igual entra");
    assert.deepStrictEqual(desc("racao >15,1kg"), []);
    assert.deepStrictEqual(desc("racao <1000g"), ["RAÇÃO GATO 1KG"], "gramas viram kg");
    assert.deepStrictEqual(desc("racao > 1 kg < 15 kg"), ["RAÇÃO CÃO 15KG", "RAÇÃO GATO 1KG"], "com espaços, os dois limites");
    assert.deepStrictEqual(desc("racao >9kg >100"), ["RAÇÃO CÃO 15KG"], "peso e preço juntos");
    assert.deepStrictEqual(desc("racao >9kg <100"), [], "15 kg, mas custa R$ 149,90");
    assert.strictEqual(Busca.pesquisar(f, { q: "item >1kg" }, i => i).total, 0, "produto sem peso na descrição fica de fora");
    assert.strictEqual(Busca.pesquisar(f, { q: "racao >9kg", preco: false }, i => i).total, 0, "opção desligada: \">9kg\" é texto");
    assert.deepStrictEqual(Busca.separarPeso("racao > 9 kg <=500g x"), { texto: "racao x", min: 9, max: 0.5 });
    assert.deepStrictEqual(Busca.separarPeso("racao >9"), { texto: "racao >9", min: null, max: null }, "sem unidade é preço, não peso");
    assert.deepStrictEqual(Busca.separarPeso("cabo >9kgx"), { texto: "cabo >9kgx", min: null, max: null });
    const p = Busca.pesoDaDescricao;
    assert.strictEqual(p("RAÇÃO GATO 10KG"), 10);
    assert.strictEqual(p("RACAO 10,1 KG"), 10.1);
    assert.strictEqual(p("RACAO 1.5KG"), 1.5);
    assert.strictEqual(p("SACHÊ 85G CX C/12"), 0.085);
    assert.strictEqual(p("KIT 2X500G"), 0.5);
    assert.strictEqual(p("PETISCO 80GR"), 0.08);
    assert.strictEqual(p("RACAO 15KG + 1KG BRINDE"), 15, "o primeiro peso da descrição");
    assert.strictEqual(p("ÁGUA 500ML"), null);
    assert.strictEqual(p("PRODUTO G10"), null);
    assert.strictEqual(p(null), null);
});

test("config: barra de tarefas oculta por padrão (também em config antigo, uma vez só), opções novas e chaves internas", () => {
    assert.strictEqual(Config.padrao().ocultarBarraTarefas, true);
    assert.strictEqual(Config.normalizar({ ocultarBarraTarefas: false }).ocultarBarraTarefas, true, "config.json antigo: passa a ocultar");
    const novo = Config.normalizar({ ocultarBarraTarefas: false, versaoConfig: 2 });
    assert.strictEqual(novo.ocultarBarraTarefas, false, "escolha feita depois da migração é mantida");
    assert.strictEqual(Config.mesclar(novo, {}).ocultarBarraTarefas, false);
    const c = Config.padrao();
    assert.strictEqual(c.buscaCoringa, true);
    assert.strictEqual(c.buscaPreco, true);
    assert.strictEqual(c.metaBusca, "");
    assert.strictEqual(Config.validarValor("metaBusca", "nuvem"), "");
    assert.strictEqual(Config.validarValor("metaBusca", "manual"), "manual", "seleção manual do banco");
    assert.strictEqual(c.perguntarFirebird, true);
    assert.ok(Config.SENSIVEIS.includes("metaBusca") && Config.SENSIVEIS.includes("buscaCoringa"));
    assert.ok(!Config.SENSIVEIS.includes("versaoConfig") && !Config.SENSIVEIS.includes("senhaAdmin"));
});

test("config 3: instantâneo e aceleração gráfica desligada por padrão (migrados uma vez), volume do bipe público; erro de conexão agrupado legível", () => {
    const c = Config.padrao();
    assert.strictEqual(c.metodoCopia, "instantaneo");
    assert.strictEqual(c.aceleracaoGrafica, false);
    assert.strictEqual(c.volumeSom, 100);
    assert.ok(Config.PUBLICAS.includes("volumeSom"));
    const antigo = Config.normalizar({ metodoCopia: "auto", aceleracaoGrafica: true, versaoConfig: 2 });
    assert.strictEqual(antigo.metodoCopia, "instantaneo", "auto antigo vira instantâneo");
    assert.strictEqual(antigo.aceleracaoGrafica, false);
    assert.strictEqual(Config.normalizar({ metodoCopia: "gbak", versaoConfig: 2 }).metodoCopia, "gbak", "escolha explícita do gbak é mantida");
    const novo = Config.normalizar({ metodoCopia: "auto", aceleracaoGrafica: true, versaoConfig: 3 });
    assert.strictEqual(novo.metodoCopia, "auto", "depois da migração a escolha vale");
    assert.strictEqual(novo.aceleracaoGrafica, true);
    assert.strictEqual(Config.validarValor("volumeSom", 300), 100);
    const ag = new AggregateError([Object.assign(new Error("connect ECONNREFUSED ::1:3050"), { code: "ECONNREFUSED" }), Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:3050"), { code: "ECONNREFUSED" })], "");
    assert.match(FB.mensagemDe(ag), /ECONNREFUSED ::1:3050 \| connect ECONNREFUSED 127\.0\.0\.1:3050/);
    assert.strictEqual(FB.tipoErro(ag), "inacessivel");
    assert.doesNotMatch(FB.explicarErro(new AggregateError([], "")), /AggregateError/);
});

test("gbak embutido: acha a pasta Firebird dentro de qualquer programa (um ou dois níveis), sem nomes fixos", async () => {
    const G = require("../src/copia-gbak.js");
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "ced-pf-"));
    fs.mkdirSync(path.join(raiz, "Sistema", "Loja", "Firebird", "bin"), { recursive: true });
    fs.mkdirSync(path.join(raiz, "Outro", "firebird"), { recursive: true });
    fs.mkdirSync(path.join(raiz, "Firebird", "Firebird_3_0"), { recursive: true }); // instalação comum: procurada à parte
    fs.mkdirSync(path.join(raiz, "Vazio"));
    const c = await G._gbakEmbutido([raiz, raiz], "gbak.exe");
    assert.ok(c.includes(path.join(raiz, "Sistema", "Loja", "Firebird", "bin", "gbak.exe")));
    assert.ok(c.includes(path.join(raiz, "Outro", "firebird", "bin", "gbak.exe")));
    assert.ok(!c.some(x => x.startsWith(path.join(raiz, "Firebird") + path.sep)), "a pasta Firebird da raiz fica para a procura comum");
    assert.ok(!c.some(x => x.includes("Vazio")));
    assert.strictEqual(new Set(c).size, c.length, "raiz repetida não duplica");
    assert.deepStrictEqual(await G._gbakEmbutido([path.join(raiz, "nao-existe")], "gbak.exe"), []);
    fs.rmSync(raiz, { recursive: true, force: true });
});

test("dados: itens sem descrição (cadastros vazios) são ignorados ao montar o estoque", async () => {
    const { linhasExemplo } = require("../src/demo.js");
    const linhas = linhasExemplo().concat([
        { CODIGO: "14441", DESCRICAO: "", REFERENCIA: "", QTD_ATUAL: 0, PRECO: 0.01, MEDIDA: "UND", ATIVO: "0", FORNECEDOR: "" },
        { CODIGO: "14417", DESCRICAO: "   ", REFERENCIA: "", QTD_ATUAL: 0, PRECO: 0.01, MEDIDA: "UND", ATIVO: "0", FORNECEDOR: "" },
        { CODIGO: "14418", DESCRICAO: null, REFERENCIA: "", QTD_ATUAL: 3, PRECO: 2, MEDIDA: "UND", ATIVO: "0", FORNECEDOR: "" }
    ]);
    const falso = criarFbFalso({ "h|X.FDB": bancoExemplo({ linhas }) });
    const db = await FB.conectar(FB.blindar(falso, 2), { host: "h", caminho: "X.FDB" }, 2000);
    const r = await Dados.carregarTabela(db, { origem: "h:X.FDB" });
    assert.strictEqual(r.linhas.length, 15, "só os 15 itens com descrição");
    assert.strictEqual(r.ignorados, 3);
    const f = Dados.fonteDe(r);
    assert.strictEqual(Busca.pesquisar(f, { q: "14441" }, i => i).total, 0, "item vazio não aparece nem pelo código");
    const volta = Dados.doDisco(JSON.parse(JSON.stringify(Dados.paraDisco(r))));
    assert.strictEqual(volta.linhas.length, 15, "estoque salvo em disco também sem os vazios");
});

test("config: agenda da Cópia do banco (intervalo ou uma vez ao dia) e cálculo do próximo horário", () => {
    const c = Config.padrao();
    assert.strictEqual(c.copiaAgenda, "", "ainda não escolhida");
    assert.strictEqual(c.copiaHorario, "");
    assert.strictEqual(c.copiaAgendaAdiada, false, "\"Decidir mais tarde\" ainda não usado");
    assert.strictEqual(c.atualizacoesFrequencia, "semanal", "atualizações: uma vez por semana");
    assert.ok(Config.PUBLICAS.includes("atualizacoesFrequencia") && !Config.SENSIVEIS.includes("atualizacoesFrequencia"), "frequência das atualizações: livre (área pública)");
    assert.strictEqual(Config.validarValor("atualizacoesFrequencia", "anual"), "semanal");
    assert.strictEqual(c.atualizacoesModo, "silencioso", "instalação silenciosa por padrão");
    assert.ok(Config.SENSIVEIS.includes("atualizacoesModo"), "forma de instalar: só com a senha");
    assert.strictEqual(Config.validarValor("copiaAgenda", "semanal"), "");
    assert.strictEqual(Config.validarValor("copiaHorario", "6:05"), "06:05");
    assert.strictEqual(Config.validarValor("copiaHorario", "25:00"), "");
    assert.ok(Config.SENSIVEIS.includes("copiaAgenda") && Config.SENSIVEIS.includes("copiaHorario"), "só com a senha do administrador");
    const gbak = { modo: "copia", metodoCopia: "auto", copiaAgenda: "diaria", copiaHorario: "06:00" };
    assert.strictEqual(Config.agendaDiaria(gbak), true);
    assert.strictEqual(Config.agendaDiaria(Object.assign({}, gbak, { metodoCopia: "instantaneo" })), false, "só na Cópia do banco");
    assert.strictEqual(Config.agendaDiaria(Object.assign({}, gbak, { modo: "direto" })), false);
    assert.strictEqual(Config.agendaDiaria(Object.assign({}, gbak, { copiaHorario: "" })), false, "sem horário vale o intervalo");
    const agora = new Date(2026, 10, 16, 2, 30).getTime();
    const h = n => n * 3600000;
    assert.strictEqual(Config.msAteHorario("03:00", agora), h(0.5), "ainda hoje");
    assert.strictEqual(Config.msAteHorario("02:00", agora), h(23.5), "já passou: amanhã");
    assert.strictEqual(Config.msAteHorario("02:30", agora), h(24), "o próprio minuto conta como passado");
    assert.strictEqual(Config.msAteHorario("03:00", agora, h(1)), h(24.5), "menos de 1 h depois de uma cópia: dia seguinte");
    assert.strictEqual(Config.msAteHorario("abc", agora), null);
    assert.strictEqual(Config.ultimaOcorrencia("03:00", agora), new Date(2026, 10, 15, 3, 0).getTime(), "ontem");
    assert.strictEqual(Config.ultimaOcorrencia("02:00", agora), new Date(2026, 10, 16, 2, 0).getTime(), "hoje");
});

// ---- Frescor do banco: data da atividade mais recente (usada para escolher o banco em uso) ----
const DIA_MS = 86400000;
const atras = dias => new Date(Date.now() - dias * DIA_MS);
const { COLS: COLS_BASE } = require("./fb-falso.js");
const comColunas = extras => COLS_BASE.concat(extras);
const COL_DATA = n => ({ n, tp: 35, tam: 8 });
async function abrirBancoFrescor(banco) {
    const falso = criarFbFalso({ "h|X.FDB": banco });
    const db = await FB.conectar(FB.blindar(falso, 2), { host: "h", caminho: "X.FDB" }, 2000);
    return { db, falso };
}

test("colunasDeFrescor: descobre as colunas de data pelo tipo e pelo nome, sem lista fixa (português, inglês, com e sem acento)", () => {
    const c = (nome, tp) => ({ nome, tp: tp === undefined ? 35 : tp });
    const cat = (cols, papeis) => ({ cols, papeis: papeis || {} });
    // Venda primeiro, depois alteração, depois compra/cadastro; vencimento fora; coluna numérica fora.
    assert.deepStrictEqual(Dados.colunasDeFrescor(cat([c("CODIGO", 37), c("ULT_COMPRA"), c("DT_VENCIMENTO"), c("ULT_VENDA"), c("ALTERADO", 8), c("DATA_ATUALIZACAO"), c("DATA_CADASTRO", 12)],
        { ultVenda: "ULT_VENDA", alteracao: "ALTERADO" })), ["ULT_VENDA", "DATA_ATUALIZACAO", "ULT_COMPRA"]);
    assert.deepStrictEqual(Dados.colunasDeFrescor(cat([c("last_updated"), c("sold_at"), c("Data_Emissão"), c("created_at"), c("valid_until")])), ["sold_at", "last_updated", "created_at"]);
    assert.deepStrictEqual(Dados.colunasDeFrescor(cat([c("Saída em"), c("Modificação")])), ["Saída em", "Modificação"]);
    // Só colunas de data (DATE 12 e TIMESTAMP 35); texto e número com nome de data não contam; TIME (13) também não.
    assert.deepStrictEqual(Dados.colunasDeFrescor(cat([c("ULT_VENDA", 37), c("DATA_ALTERACAO", 8), c("HORA_VENDA", 13), c("DT_VENDA", 12)])), ["DT_VENDA"]);
    // Sem pistas, sem colunas, catálogo nulo ou malformado: lista vazia, sem erro.
    assert.deepStrictEqual(Dados.colunasDeFrescor(cat([c("QTD", 8), c("DATA_VALIDADE"), c("NASCIMENTO"), c("OBSERVACAO", 37)])), []);
    assert.deepStrictEqual(Dados.colunasDeFrescor(null), []);
    assert.deepStrictEqual(Dados.colunasDeFrescor({}), []);
    assert.deepStrictEqual(Dados.colunasDeFrescor({ cols: [null, undefined, {}] }), []);
    // A coluna do papel conhecido tem preferência dentro do grupo, mesmo depois de outra do mesmo grupo.
    assert.deepStrictEqual(Dados.colunasDeFrescor(cat([c("DATA_VENDA_ANTERIOR"), c("ULTIMA_VENDA")], { ultVenda: "ULTIMA_VENDA" })), ["ULTIMA_VENDA"]);
    // Uma coluna só entra num grupo.
    assert.strictEqual(Dados.colunasDeFrescor(cat([c("ULT_COMPRA")])).length, 1);
});

test("lerFrescor: devolve a venda mais recente (em ms), a coluna usada, e só faz SELECT com a trava de datas futuras", async () => {
    const banco = bancoExemplo({ cols: comColunas([COL_DATA("ULT_VENDA")]) });
    banco.linhas[0].ULT_VENDA = atras(7);
    banco.linhas[1].ULT_VENDA = atras(1);
    banco.linhas[2].ULT_VENDA = atras(48);
    const { db, falso } = await abrirBancoFrescor(banco);
    const det = await Dados.lerFrescorDetalhe(db);
    assert.strictEqual(det.ms, banco.linhas[1].ULT_VENDA.getTime());
    assert.strictEqual(det.coluna, "ULT_VENDA");
    assert.strictEqual(await Dados.lerFrescor(db), det.ms);
    assert.ok(falso.sql.every(s => /^\s*SELECT/i.test(s)), "nada além de SELECT");
    const max = falso.sql.filter(s => /SELECT MAX/i.test(s));
    assert.ok(max.length >= 1 && max.every(s => /WHERE "ULT_VENDA" <= CURRENT_TIMESTAMP \+ 2$/.test(s.replace(/\s+/g, " ").trim())), max.join("\n"));
});

test("lerFrescor: datas futuras absurdas são ignoradas (relógio ou cadastro com erro não decide o banco)", async () => {
    const banco = bancoExemplo({ cols: comColunas([COL_DATA("ULT_VENDA")]) });
    banco.linhas[0].ULT_VENDA = new Date(2099, 0, 1);
    banco.linhas[1].ULT_VENDA = atras(10);
    const { db } = await abrirBancoFrescor(banco);
    assert.strictEqual(await Dados.lerFrescor(db), banco.linhas[1].ULT_VENDA.getTime());
});

test("lerFrescor: a venda tem preferência; sem coluna de venda (ou com a consulta dela falhando) vale a alteração; as duas falhando devolve 0", async () => {
    // A venda é mais antiga que a alteração: vale a venda (uma cópia parada pode ter alterações recentes por importação).
    const ambos = bancoExemplo({ cols: comColunas([COL_DATA("ULT_VENDA"), COL_DATA("ALTERADO")]) });
    ambos.linhas[0].ULT_VENDA = atras(30);
    ambos.linhas[0].ALTERADO = atras(1);
    assert.strictEqual(await Dados.lerFrescor((await abrirBancoFrescor(ambos)).db), ambos.linhas[0].ULT_VENDA.getTime());
    // Sem coluna de venda: a alteração (data) vale.
    const soAlt = bancoExemplo({ cols: comColunas([COL_DATA("DATA_ALTERACAO")]) });
    soAlt.linhas[1].DATA_ALTERACAO = atras(3);
    const r = await Dados.lerFrescorDetalhe((await abrirBancoFrescor(soAlt)).db);
    assert.deepStrictEqual([r.ms, r.coluna], [soAlt.linhas[1].DATA_ALTERACAO.getTime(), "DATA_ALTERACAO"]);
    // A consulta da venda falha: a seguinte ainda é tentada (a falha não descarta o resto).
    const falhaVenda = bancoExemplo({ cols: comColunas([COL_DATA("ULT_VENDA"), COL_DATA("ALTERADO")]), erroMax: ["ULT_VENDA"] });
    falhaVenda.linhas[0].ULT_VENDA = atras(1);
    falhaVenda.linhas[0].ALTERADO = atras(5);
    assert.strictEqual(await Dados.lerFrescor((await abrirBancoFrescor(falhaVenda)).db), falhaVenda.linhas[0].ALTERADO.getTime());
    // As duas falham: 0, sem lançar erro.
    const falhaTudo = bancoExemplo({ cols: comColunas([COL_DATA("ULT_VENDA"), COL_DATA("ALTERADO")]), erroMax: ["ULT_VENDA", "ALTERADO"] });
    assert.strictEqual(await Dados.lerFrescor((await abrirBancoFrescor(falhaTudo)).db), 0);
});

test("lerFrescor: colunas com outros nomes são descobertas; vencimento e coluna numérica não entram", async () => {
    const banco = bancoExemplo({ cols: comColunas([COL_DATA("DATA_SAIDA"), COL_DATA("DT_VENCIMENTO"), { n: "ULT_ALTERACAO", tp: 8, tam: 4 }]) });
    banco.linhas[0].DATA_SAIDA = atras(2);
    banco.linhas[0].DT_VENCIMENTO = atras(-1);   // amanhã: dentro da trava, mas não mede atividade
    banco.linhas[0].ULT_ALTERACAO = 5;
    const det = await Dados.lerFrescorDetalhe((await abrirBancoFrescor(banco)).db);
    assert.deepStrictEqual([det.ms, det.coluna], [banco.linhas[0].DATA_SAIDA.getTime(), "DATA_SAIDA"]);
});

test("lerFrescor: sem coluna de data, sem datas, tabela desconhecida, banco que falha ou conexão nula devolve 0 e nunca lança", async () => {
    assert.strictEqual(await Dados.lerFrescor((await abrirBancoFrescor(bancoExemplo())).db), 0, "sem coluna de data");
    assert.strictEqual(await Dados.lerFrescor((await abrirBancoFrescor(bancoExemplo({ cols: comColunas([COL_DATA("ULT_VENDA")]) }))).db), 0, "coluna sem nenhuma data");
    assert.strictEqual(await Dados.lerFrescor((await abrirBancoFrescor(bancoExemplo({ semTabela: true }))).db), 0, "sem a tabela de produtos");
    const quebrado = { query(sql, params, cb) { cb(new Error("conexão caiu")); } };
    assert.strictEqual(await Dados.lerFrescor(quebrado), 0, "banco que falha");
    assert.strictEqual(await Dados.lerFrescor(null), 0, "conexão nula");
    assert.deepStrictEqual(await Dados.lerFrescorDetalhe(null), { ms: 0, coluna: "", falhou: true }, "não foi possível ler");
    assert.deepStrictEqual(await Dados.lerFrescorDetalhe((await abrirBancoFrescor(bancoExemplo())).db), { ms: 0, coluna: "" }, "não há data: não é falha");
});

test("lerFrescor: coluna de alteração numérica (marcador) é ignorada", async () => {
    const banco = bancoExemplo({ cols: comColunas([{ n: "ALTERADO", tp: 8, tam: 4 }]) });
    banco.linhas[0].ALTERADO = 1;
    assert.strictEqual(await Dados.lerFrescor((await abrirBancoFrescor(banco)).db), 0);
});
