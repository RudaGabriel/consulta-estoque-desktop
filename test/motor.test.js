"use strict";
// Testes do motor (modos, auto-correção, cache em disco) e da cópia por gbak.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const zlib = require("zlib");
const FB = require("../src/firebird.js");
const Config = require("../src/config.js");
const { criarMotor } = require("../src/motor.js");
const { criarCopiaGbak, RE_COPIA } = require("../src/copia-gbak.js");
const { criarFbFalso, bancoExemplo } = require("./fb-falso.js");

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "ced-motor-"));
const esperar = (cond, ms) => new Promise((res, rej) => {
    const fim = Date.now() + (ms || 5000);
    (function v() { if (cond()) return res(); if (Date.now() > fim) return rej(new Error("tempo esgotado esperando")); setTimeout(v, 20); })();
});
const logMudo = { info() {}, aviso() {}, erro() {}, busca() {}, copia() {} };

function montar(bancos, cfgInicial, extra) {
    const pasta = tmp();
    const arquivoConfig = path.join(pasta, "config.json");
    if (cfgInicial) Config.salvar(arquivoConfig, Config.normalizar(cfgInicial));
    const falso = criarFbFalso(bancos);
    const status = [];
    const motor = criarMotor(Object.assign({
        pastaDados: pasta, arquivoConfig, log: logMudo, Firebird: FB.blindar(falso, 2),
        localizarGbak: async () => "", portaAberta: async () => false,
        aoStatus: s => status.push(s)
    }, extra || {}));
    return { motor, pasta, arquivoConfig, falso, status };
}

test("motor: banco configurado → carrega, busca e auto-abre o item lido pelo leitor (Enter)", async () => {
    const { motor } = montar({ "10.0.0.5|C:\\SC\\SMALL.FDB": bancoExemplo() }, { fbHost: "10.0.0.5", fdbPath: "C:\\SC\\SMALL.FDB" });
    await motor.iniciar();
    await esperar(() => motor.status().estado === "pronto" && motor.status().itens === 15);
    assert.strictEqual(motor.status().metodoEfetivo, "instantaneo", "sem gbak/Firebird local, o modo cópia usa a leitura instantânea");
    const r = motor.pesquisar({ q: "7891234567895", enter: true });
    assert.strictEqual(r.total, 1);
    assert.strictEqual(r.abrir.descricao, "RAÇÃO GATO 1KG");
    const r2 = motor.pesquisar({ q: "racao", enter: true });
    assert.strictEqual(r2.total, 2);
    assert.strictEqual(r2.abrir, null, "dois resultados sem correspondência exata: não abre automaticamente");
    const r3 = motor.pesquisar({ q: "123", enter: true });
    assert.strictEqual(r3.abrir && r3.abrir.codigo, "00123", "código sem os zeros à esquerda abre o item");
    const r4 = motor.pesquisar({ q: "00125", enter: true, ativos: true });
    assert.strictEqual(r4.total, 0, "item inativo fica fora da lista com \"Só ativos\"");
    assert.ok(r4.abrir && r4.abrir.codigo === "00125" && r4.abrir.foraDoFiltro, "mas a leitura do código mostra o produto");
    assert.strictEqual(motor.pesquisar({ q: "naoexiste123", enter: true, ativos: true }).abrir, null);
    const det = await motor.item({ i: r.abrir.i, versao: r.abrir.versao });
    assert.ok(det.ok);
    assert.ok(det.campos.some(c => c.nome === "FORNECEDOR"));
    motor.encerrar();
});

test("motor: sem configuração → procura o banco automaticamente e grava no config.json", async () => {
    let chamadas = 0;
    const { motor, arquivoConfig } = montar({ "192.168.0.9|D:\\SMALL.FDB": bancoExemplo() }, null, {
        localizar: async dep => {
            chamadas++;
            const v = await dep.validar("192.168.0.9", "D:\\SMALL.FDB");
            assert.ok(v.ok, "a validação abre o banco e confere a tabela de produtos");
            return { achado: { host: "192.168.0.9", caminho: "D:\\SMALL.FDB" }, falhas: [] };
        }
    });
    await motor.iniciar();
    await esperar(() => motor.status().itens === 15);
    assert.strictEqual(chamadas, 1);
    const c = Config.carregar(arquivoConfig).cfg;
    assert.strictEqual(c.fbHost, "192.168.0.9");
    assert.strictEqual(c.fdbPath, "D:\\SMALL.FDB");
    assert.strictEqual(c.fbHostAuto, true);
    motor.encerrar();
});

test("motor: a validação do banco devolve a data da última venda (frescor) para a busca preferir o banco em uso", async () => {
    const cols = require("./fb-falso.js").COLS.concat([{ n: "ULT_VENDA", tp: 35, tam: 8 }]);
    const emUso = bancoExemplo({ cols });
    emUso.linhas[0].ULT_VENDA = new Date(Date.now() - 3600000);
    const parado = bancoExemplo({ cols });
    parado.linhas[0].ULT_VENDA = new Date(Date.now() - 47 * 86400000);
    const resultados = {};
    const { motor } = montar({ "10.0.0.5|C:\\NOVO\\SMALL.FDB": emUso, "10.0.0.5|C:\\VELHO\\SMALL.FDB": parado, "10.0.0.5|C:\\SEM\\SMALL.FDB": bancoExemplo() }, null, {
        localizar: async dep => {
            for (const c of ["C:\\NOVO\\SMALL.FDB", "C:\\VELHO\\SMALL.FDB", "C:\\SEM\\SMALL.FDB", "C:\\FALTA\\SMALL.FDB"]) resultados[c] = await dep.validar("10.0.0.5", c);
            return { achado: { host: "10.0.0.5", caminho: "C:\\NOVO\\SMALL.FDB" }, falhas: [] };
        }
    });
    await motor.iniciar();
    await esperar(() => motor.status().itens === 15);
    assert.strictEqual(resultados["C:\\NOVO\\SMALL.FDB"].frescor, emUso.linhas[0].ULT_VENDA.getTime());
    assert.strictEqual(resultados["C:\\NOVO\\SMALL.FDB"].frescorColuna, "ULT_VENDA", "a coluna usada vai para o registro da busca");
    assert.strictEqual(resultados["C:\\VELHO\\SMALL.FDB"].frescor, parado.linhas[0].ULT_VENDA.getTime());
    assert.strictEqual(resultados["C:\\SEM\\SMALL.FDB"].frescor, 0, "banco sem coluna de venda: 0 (sem como comparar)");
    assert.strictEqual(resultados["C:\\FALTA\\SMALL.FDB"].ok, false, "banco que não existe continua recusado");
    motor.encerrar();
});

test("motor: servidor configurado errado → procura, SOBRESCREVE a configuração e carrega", async () => {
    const { motor, arquivoConfig } = montar({ "192.168.0.9|D:\\SMALL.FDB": bancoExemplo() }, { fbHost: "192.168.1.50", fdbPath: "C:\\SMALL.FDB" }, {
        localizar: async () => ({ achado: { host: "192.168.0.9", caminho: "D:\\SMALL.FDB" }, falhas: [] })
    });
    await motor.iniciar();
    await esperar(() => motor.status().itens === 15);
    assert.strictEqual(Config.carregar(arquivoConfig).cfg.fbHost, "192.168.0.9");
    motor.encerrar();
});

test("motor: fbHostFixo=true nunca troca o servidor automaticamente", async () => {
    let chamadas = 0;
    const { motor } = montar({}, { fbHost: "192.168.1.50", fdbPath: "C:\\SMALL.FDB", fbHostFixo: true }, {
        localizar: async () => { chamadas++; return { achado: null, falhas: [], mensagem: "x" }; }
    });
    await motor.iniciar();
    await esperar(() => motor.status().estado === "erro");
    assert.strictEqual(chamadas, 0);
    assert.match(motor.status().erro, /servidor/i);
    motor.encerrar();
});

test("motor: senha errada não dispara busca (o banco está certo) e mostra o motivo", async () => {
    let chamadas = 0;
    const { motor } = montar({ "10.0.0.5|C:\\SMALL.FDB": bancoExemplo({ authErro: true }) }, { fbHost: "10.0.0.5", fdbPath: "C:\\SMALL.FDB" }, {
        localizar: async () => { chamadas++; return { achado: null, falhas: [] }; }
    });
    await motor.iniciar();
    await esperar(() => motor.status().estado === "erro");
    assert.strictEqual(chamadas, 0);
    assert.match(motor.status().erro, /senha/i);
    motor.encerrar();
});

test("motor: estoque salvo em disco aparece imediatamente ao reabrir, mesmo com o banco fora do ar", async () => {
    const m1 = montar({ "10.0.0.5|C:\\SMALL.FDB": bancoExemplo() }, { fbHost: "10.0.0.5", fdbPath: "C:\\SMALL.FDB", fbHostFixo: true });
    await m1.motor.iniciar();
    await esperar(() => m1.motor.status().itens === 15 && fs.existsSync(path.join(m1.pasta, "estoque-cache.json.gz")));
    m1.motor.encerrar();
    const falso = criarFbFalso({});
    const m2 = criarMotor({ pastaDados: m1.pasta, arquivoConfig: m1.arquivoConfig, log: logMudo, Firebird: FB.blindar(falso, 2), localizarGbak: async () => "", portaAberta: async () => false });
    await m2.iniciar();
    assert.strictEqual(m2.status().itens, 15);
    assert.strictEqual(m2.status().dadosDoDisco, true);
    assert.strictEqual(m2.pesquisar({ q: "areia" }).total, 1);
    // Estoque salvo há menos de 1 minuto (reinícios seguidos): abrir não lê o banco novamente.
    await new Promise(r => setTimeout(r, 1800));
    assert.strictEqual(falso.attaches.length, 0, "abrir com o estoque recém-salvo não toca no banco");
    assert.ok(m2.status().proximaEm - Date.now() > 60 * 60000, "próxima cópia agendada para o fim do prazo");
    m2.atualizarAgora();
    await esperar(() => m2.status().erro);
    assert.strictEqual(m2.status().estado, "pronto", "com dados salvos, uma falha não derruba a consulta");
    m2.encerrar();
});

test("motor: modo direto relê o item ao vivo ao abrir o detalhe", async () => {
    const banco = bancoExemplo();
    const { motor } = montar({ "10.0.0.5|C:\\SMALL.FDB": banco }, { fbHost: "10.0.0.5", fdbPath: "C:\\SMALL.FDB", modo: "direto" });
    await motor.iniciar();
    await esperar(() => motor.status().itens === 15);
    assert.strictEqual(motor.status().metodoEfetivo, "direto");
    banco.linhas[0].QTD_ATUAL = 7; // venda no caixa
    const r = motor.pesquisar({ q: "00123", enter: true });
    assert.strictEqual(r.abrir.qtd, 12, "a lista ainda mostra o valor da última leitura");
    const det = await motor.item({ i: r.abrir.i, versao: r.abrir.versao, codigo: r.abrir.codigo });
    assert.strictEqual(det.aoVivo, true);
    assert.strictEqual(det.resumo.qtd, 7);
    assert.strictEqual(motor.pesquisar({ q: "00123" }).itens[0].qtd, 7, "a lista passa a mostrar o valor ao vivo");
    motor.encerrar();
});

// ── Estoque desatualizado: abertura do aplicativo e cartão de preço ─────────
const ARQ_CACHE_TESTE = "estoque-cache.json.gz";
const CFG_BANCO = { fbHost: "10.0.0.5", fdbPath: "C:\\SMALL.FDB", fbHostFixo: true };
const CHAVE_BANCO = "10.0.0.5|C:\\SMALL.FDB";

/** Reescreve o estoque salvo em disco como se tivesse sido gravado há `minutos` minutos, pelo `modo` dado. */
function envelhecerCache(pasta, minutos, modo) {
    const arq = path.join(pasta, ARQ_CACHE_TESTE);
    const obj = JSON.parse(zlib.gunzipSync(fs.readFileSync(arq)).toString("utf8"));
    obj.carregadoEm = Date.now() - minutos * 60000;
    obj.modo = modo;
    fs.writeFileSync(arq, zlib.gzipSync(Buffer.from(JSON.stringify(obj))));
}

/** Primeira abertura (grava o estoque em disco) e encerramento; devolve a pasta de dados. */
async function prepararEstoqueSalvo(banco, cfgExtra) {
    const m1 = montar({ [CHAVE_BANCO]: banco }, Object.assign({}, CFG_BANCO, cfgExtra || {}));
    await m1.motor.iniciar();
    await esperar(() => m1.motor.status().itens === 15 && fs.existsSync(path.join(m1.pasta, ARQ_CACHE_TESTE)));
    m1.motor.encerrar();
    return m1;
}

/** Reabre o aplicativo com a mesma pasta de dados (e a configuração dada), sobre um banco no ar. */
function reabrir(m1, bancos, cfgExtra) {
    if (cfgExtra) Config.salvar(m1.arquivoConfig, Config.normalizar(Object.assign({}, CFG_BANCO, cfgExtra)));
    const falso = criarFbFalso(bancos);
    const motor = criarMotor({ pastaDados: m1.pasta, arquivoConfig: m1.arquivoConfig, log: logMudo, Firebird: FB.blindar(falso, 2), localizarGbak: async () => "", portaAberta: async () => false });
    return { motor, falso };
}

test("motor: Instantâneo lê o banco ao abrir o aplicativo mesmo com o estoque salvo dentro do intervalo", async () => {
    const banco = bancoExemplo();
    const m1 = await prepararEstoqueSalvo(banco);
    envelhecerCache(m1.pasta, 10, "instantaneo"); // salvo há 10 min (o intervalo padrão é de 3 h)
    banco.linhas[0].QTD_ATUAL = 3; // venda depois da última leitura
    const { motor } = reabrir(m1, { [CHAVE_BANCO]: banco });
    await motor.iniciar();
    assert.strictEqual(motor.pesquisar({ q: "00123" }).itens[0].qtd, 12, "ao abrir, o estoque salvo aparece imediatamente");
    await esperar(() => motor.pesquisar({ q: "00123" }).itens[0].qtd === 3, 6000);
    assert.strictEqual(motor.status().dadosDoDisco, false, "o estoque salvo foi trocado pela leitura nova");
    motor.encerrar();
});

test("motor: Instantâneo com estoque salvo há menos de 1 minuto não lê novamente (reinícios seguidos)", async () => {
    const banco = bancoExemplo();
    const m1 = await prepararEstoqueSalvo(banco);
    const { motor, falso } = reabrir(m1, { [CHAVE_BANCO]: banco });
    await motor.iniciar();
    await new Promise(r => setTimeout(r, 1800));
    assert.strictEqual(falso.attaches.length, 0);
    assert.ok(motor.status().proximaEm - Date.now() > 60 * 60000, "próxima leitura no fim do intervalo");
    motor.encerrar();
});

test("motor: Cópia do banco (gbak) com a cópia salva dentro do prazo não é refeita ao abrir", async () => {
    const banco = bancoExemplo();
    const m1 = await prepararEstoqueSalvo(banco);
    envelhecerCache(m1.pasta, 10, "gbak");
    const { motor, falso } = reabrir(m1, { [CHAVE_BANCO]: banco }, { metodoCopia: "gbak" });
    await motor.iniciar();
    await new Promise(r => setTimeout(r, 1800));
    assert.strictEqual(falso.attaches.length, 0, "a cópia é pesada: só é refeita no prazo");
    assert.ok(motor.status().proximaEm - Date.now() > 60 * 60000);
    // E o cartão de preço não toca no banco do servidor nesse modo.
    const r = motor.pesquisar({ q: "00123", enter: true });
    const det = await motor.item({ i: r.abrir.i, versao: r.abrir.versao, codigo: r.abrir.codigo });
    assert.strictEqual(det.aoVivo, false);
    assert.strictEqual(falso.attaches.length, 0);
    motor.encerrar();
});

test("motor: Instantâneo relê o produto aberto ao vivo (a lista também passa a mostrar o valor novo)", async () => {
    const banco = bancoExemplo();
    const { motor, falso } = montar({ [CHAVE_BANCO]: banco }, CFG_BANCO);
    await motor.iniciar();
    await esperar(() => motor.status().metodoEfetivo === "instantaneo" && motor.status().itens === 15);
    banco.linhas[0].QTD_ATUAL = 7; banco.linhas[0].PRECO = 29.9; // venda e reajuste no caixa
    const r = motor.pesquisar({ q: "00123", enter: true });
    assert.strictEqual(r.abrir.qtd, 12, "a lista ainda mostra a última leitura");
    const det = await motor.item({ i: r.abrir.i, versao: r.abrir.versao, codigo: r.abrir.codigo });
    assert.strictEqual(det.aoVivo, true);
    assert.strictEqual(det.resumo.qtd, 7);
    assert.strictEqual(det.resumo.preco, 29.9);
    assert.strictEqual(motor.pesquisar({ q: "00123" }).itens[0].qtd, 7);
    assert.ok(falso.sql.some(q => /WHERE "CODIGO" = \?/.test(q)), "uma consulta pequena, só deste produto");
    assert.ok(falso.transacoes.every(t => t.readOnly), "toda transação é somente leitura");
    motor.encerrar();
});

test("motor: Instantâneo respeita a opção de não reler o produto ao vivo", async () => {
    const banco = bancoExemplo();
    const { motor, falso } = montar({ [CHAVE_BANCO]: banco }, Object.assign({ diretoItemAoVivo: false }, CFG_BANCO));
    await motor.iniciar();
    await esperar(() => motor.status().metodoEfetivo === "instantaneo" && motor.status().itens === 15);
    banco.linhas[0].QTD_ATUAL = 7;
    const r = motor.pesquisar({ q: "00123", enter: true });
    const det = await motor.item({ i: r.abrir.i, versao: r.abrir.versao, codigo: r.abrir.codigo });
    assert.strictEqual(det.aoVivo, false);
    assert.strictEqual(det.resumo.qtd, 12);
    assert.ok(!falso.sql.some(q => /WHERE "CODIGO" = \?/.test(q)));
    motor.encerrar();
});

test("motor: Instantâneo com o servidor fora do ar mostra o valor salvo, sem aviso técnico e sem insistir a cada leitura", async () => {
    const banco = bancoExemplo();
    const bancos = { [CHAVE_BANCO]: banco };
    const { motor, falso } = montar(bancos, CFG_BANCO);
    await motor.iniciar();
    await esperar(() => motor.status().metodoEfetivo === "instantaneo" && motor.status().itens === 15);
    delete bancos[CHAVE_BANCO]; // servidor desligado
    const r = motor.pesquisar({ q: "00123", enter: true });
    const antes = falso.attaches.length;
    const t0 = Date.now();
    const det = await motor.item({ i: r.abrir.i, versao: r.abrir.versao, codigo: r.abrir.codigo });
    assert.ok(Date.now() - t0 < 5000, "não trava a tela");
    assert.strictEqual(det.ok, true);
    assert.strictEqual(det.aoVivo, false);
    assert.strictEqual(det.resumo.qtd, 12, "mostra o valor da última leitura");
    assert.strictEqual(det.avisoAoVivo, undefined, "a tela pública não recebe mensagem técnica");
    assert.strictEqual(falso.attaches.length, antes + 1, "uma tentativa de conexão");
    await motor.item({ i: r.abrir.i, versao: r.abrir.versao, codigo: r.abrir.codigo });
    assert.strictEqual(falso.attaches.length, antes + 1, "leituras seguidas não repetem a tentativa enquanto o servidor não responde");
    motor.encerrar();
});

test("motor: trocar o modo nas configurações recarrega", async () => {
    const { motor } = montar({ "10.0.0.5|C:\\SMALL.FDB": bancoExemplo() }, { fbHost: "10.0.0.5", fdbPath: "C:\\SMALL.FDB", fbHostAuto: true });
    await motor.iniciar();
    await esperar(() => motor.status().metodoEfetivo === "instantaneo" && motor.status().estado === "pronto");
    const c = motor.salvarConfig({ modo: "direto", fbHostAuto: false, campoInexistente: 1 });
    assert.strictEqual(c.fbHostAuto, true, "a tela não consegue desmarcar o automático sem trocar o endereço");
    assert.strictEqual(c.modo, "direto");
    await esperar(() => motor.status().metodoEfetivo === "direto" && motor.status().estado === "pronto");
    motor.salvarConfig({ fbHost: "10.0.0.5 " });
    assert.strictEqual(motor.config().fbHostAuto, true, "mesmo endereço (só espaço) não é troca manual");
    motor.salvarConfig({ fdbPath: "C:\\OUTRO.FDB" });
    assert.strictEqual(motor.config().fbHostAuto, false, "endereço digitado pelo usuário deixa de ser automático");
    motor.encerrar();
});

test("motor: método gbak sem gbak instalado → mensagem clara", async () => {
    const { motor } = montar({ "10.0.0.5|C:\\SMALL.FDB": bancoExemplo() }, { fbHost: "10.0.0.5", fdbPath: "C:\\SMALL.FDB", metodoCopia: "gbak" });
    await motor.iniciar();
    await esperar(() => motor.status().estado === "erro");
    assert.match(motor.status().erro, /gbak não foi encontrado/);
    motor.encerrar();
});

// ── Cópia por gbak (com gbak simulado) ──────────────────────────────────────
const MOCK = path.join(__dirname, "mock-gbak.js");

test("gbak: backup + restauração somente leitura, senha por variável de ambiente, manifesto e limpeza", async () => {
    const d = tmp();
    const origem = path.join(d, "SMALL.FDB");
    fs.writeFileSync(origem, "BANCO-1");
    const pasta = path.join(d, "copias");
    const logGbak = path.join(d, "gbak.log");
    process.env.MOCK_GBAK_LOG = logGbak;
    try {
        const c = criarCopiaGbak({ pasta, gbak: MOCK, usuario: "SYSDBA", senha: "segredo" });
        assert.strictEqual(c.status().estimativaMs, null, "primeira cópia: sem estimativa");
        const r1 = await c.executar({ host: "127.0.0.1", caminho: origem });
        const st = c.status();
        assert.ok(st.estimativaMs > 0 && st.estimativaBackupMs > 0 && st.estimativaRestauracaoMs > 0, "depois da cópia: estimativa pela duração de cada etapa");
        const man = JSON.parse(fs.readFileSync(path.join(pasta, "copia.json"), "utf8"));
        assert.strictEqual(man.duracaoBackupMs + man.duracaoRestauracaoMs, man.duracaoMs);
        assert.ok(RE_COPIA.test(path.basename(r1.arquivo)));
        assert.strictEqual(fs.readFileSync(r1.arquivo, "utf8"), "BANCO-1");
        assert.strictEqual(c.ativa(), r1.arquivo);
        const chamadas = fs.readFileSync(logGbak, "utf8").trim().split("\n").map(JSON.parse);
        assert.ok(chamadas.every(x => x.senhaPorAmbiente && !x.args.includes("segredo")), "senha nunca na linha de comando");
        assert.ok(chamadas[0].args.includes("-g") && chamadas[1].args.includes("read_only"));
        await new Promise(r => setTimeout(r, 1100));
        fs.writeFileSync(origem, "BANCO-2");
        const r2 = await c.executar({ host: "127.0.0.1", caminho: origem });
        assert.notStrictEqual(r2.arquivo, r1.arquivo);
        assert.ok(!fs.existsSync(r1.arquivo), "cópia antiga apagada");
        assert.deepStrictEqual(fs.readdirSync(pasta).sort(), [path.basename(r2.arquivo), "copia.json"].sort());
        // arquivo alheio na pasta nunca é apagado
        fs.writeFileSync(path.join(pasta, "IMPORTANTE.FDB"), "x");
        c.limpar();
        assert.ok(fs.existsSync(path.join(pasta, "IMPORTANTE.FDB")));
        // falha mantém a cópia anterior
        process.env.MOCK_GBAK_FALHAR = "backup";
        await assert.rejects(c.executar({ host: "127.0.0.1", caminho: origem }), /backup/);
        assert.strictEqual(c.ativa(), r2.arquivo);
        assert.ok(!fs.readdirSync(pasta).some(n => /\.tmp$/i.test(n)), "sem temporários esquecidos");
    } finally {
        delete process.env.MOCK_GBAK_LOG;
        delete process.env.MOCK_GBAK_FALHAR;
    }
});

test("gbak: cancelar encerra o processo e devolve CANCELADA", async () => {
    const d = tmp();
    const origem = path.join(d, "SMALL.FDB");
    fs.writeFileSync(origem, "X");
    process.env.MOCK_GBAK_ATRASO_MS = "3000";
    try {
        const c = criarCopiaGbak({ pasta: path.join(d, "copias"), gbak: MOCK });
        const p = c.executar({ host: "127.0.0.1", caminho: origem });
        await new Promise(r => setTimeout(r, 300));
        assert.strictEqual(c.cancelar(), true);
        await assert.rejects(p, e => e.codigo === "CANCELADA");
        assert.strictEqual(c.status().emAndamento, false);
    } finally { delete process.env.MOCK_GBAK_ATRASO_MS; }
});

test("motor: servidor informado sem caminho → o SMALL.FDB é procurado nesse servidor", async () => {
    let buscaGeral = 0;
    const { motor, arquivoConfig } = montar({ "10.0.0.7|D:\\DADOS\\SMALL.FDB": bancoExemplo() }, { fbHost: "10.0.0.7", fbHostFixo: true }, {
        portaAberta: async h => h === "10.0.0.7",
        localizar: async () => { buscaGeral++; return { achado: null, falhas: [], mensagem: "x" }; }
    });
    await motor.iniciar();
    await esperar(() => motor.status().itens === 15, 8000);
    assert.strictEqual(buscaGeral, 0, "não precisou da busca geral (nem com fbHostFixo)");
    const c = Config.carregar(arquivoConfig).cfg;
    assert.strictEqual(c.fbHost, "10.0.0.7");
    assert.strictEqual(c.fdbPath.toUpperCase(), "D:\\DADOS\\SMALL.FDB");
    motor.encerrar();
});

test("motor: trocar só o servidor nas configurações apaga o caminho antigo e procura no novo", async () => {
    const { motor } = montar({
        "10.0.0.5|C:\\SMALL.FDB": bancoExemplo(),
        "10.0.0.9|E:\\BANCO\\SMALL.FDB": bancoExemplo()
    }, { fbHost: "10.0.0.5", fdbPath: "C:\\SMALL.FDB" }, { portaAberta: async h => h === "10.0.0.5" || h === "10.0.0.9" });
    await motor.iniciar();
    await esperar(() => motor.status().itens === 15);
    const c = motor.salvarConfig({ fbHost: "10.0.0.9", fdbPath: "C:\\SMALL.FDB" });
    assert.strictEqual(c.fdbPath, "", "caminho antigo não vale para o servidor novo");
    await esperar(() => /10\.0\.0\.9/.test(String(motor.status().fonte && motor.status().fonte.host)) && motor.status().estado === "pronto" && motor.config().fdbPath, 8000);
    assert.match(motor.config().fdbPath, /^E:\\Banco\\SMALL\.FDB$/i);
    assert.strictEqual(motor.salvarConfig({ senhaAdmin: "pbkdf2$1$" }).senhaAdmin, "", "a senha não muda por salvarConfig");
    motor.encerrar();
});

test("motor: sem SMALL.FDB em lugar nenhum → status avisa, outros .FDB são testados e o escolhido é adotado", async () => {
    const { motor, arquivoConfig } = montar({ "SRV|C:\\DADOS\\LOJA.FDB": bancoExemplo() }, null, {
        portaAberta: async h => h === "SRV",
        localizar: async () => ({ achado: null, falhas: [], mensagem: "O SMALL.FDB não foi encontrado em lugar nenhum.",
            outros: [{ origem: "rede", host: "SRV", caminhos: ["D:\\DADOS\\LOJA.FDB", "C:\\DADOS\\LOJA.FDB"], exibir: "\\\\SRV\\DADOS\\LOJA.FDB" }] })
    });
    await motor.iniciar();
    await esperar(() => motor.status().buscaSemSmall);
    assert.strictEqual(motor.status().buscaSemSmall.outros, 1);
    const lista = await motor.outrosFdb();
    assert.deepStrictEqual(lista.map(x => [x.ok, x.host, x.caminho]), [[true, "SRV", "C:\\DADOS\\LOJA.FDB"]]);
    assert.strictEqual((await motor.usarBanco({ host: "SRV", caminho: "C:\\DADOS\\NAO.FDB" })).ok, false, "banco que não abre não é adotado");
    assert.strictEqual((await motor.usarBanco({ host: "SRV", caminho: "C:\\x.txt" })).ok, false);
    assert.strictEqual((await motor.usarBanco({ host: "SRV", caminho: "C:\\DADOS\\LOJA.FDB" })).ok, true);
    await esperar(() => motor.status().estado === "pronto" && motor.status().itens === 15);
    const cfg = Config.carregar(arquivoConfig).cfg;
    assert.strictEqual(cfg.fbHost, "SRV");
    assert.strictEqual(cfg.fdbPath, "C:\\DADOS\\LOJA.FDB");
    assert.strictEqual(cfg.fbHostAuto, false, "escolha do usuário não é trocada automaticamente");
    assert.strictEqual(motor.status().buscaSemSmall, null);
    motor.encerrar();
});

test("motor: busca usa as opções de coringa e preço do config", async () => {
    const { motor } = montar({ "10.0.0.5|C:\\SC\\SMALL.FDB": bancoExemplo() }, { fbHost: "10.0.0.5", fdbPath: "C:\\SC\\SMALL.FDB" });
    await motor.iniciar();
    await esperar(() => motor.status().estado === "pronto");
    assert.strictEqual(motor.pesquisar({ q: "racao*15" }).total, 1);
    assert.strictEqual(motor.pesquisar({ q: "racao >100" }).total, 1);
    motor.salvarConfig({ buscaCoringa: false, buscaPreco: false });
    assert.strictEqual(motor.pesquisar({ q: "racao*15" }).total, 0);
    assert.strictEqual(motor.pesquisar({ q: "racao >100" }).total, 0);
    motor.encerrar();
});

test("motor: estimativa da última cópia gbak no status, mesmo antes de copiar nesta abertura", async () => {
    const pastaCopias = tmp();
    fs.writeFileSync(path.join(pastaCopias, "copia.json"), JSON.stringify({ arquivo: "x", duracaoMs: 240000 }));
    const { motor } = montar({}, { pastaCopias });
    assert.strictEqual(motor.status().copia.estimativaMs, 240000);
    const sem = montar({}, { pastaCopias: tmp() });
    assert.strictEqual(sem.motor.status().copia.estimativaMs, null, "sem cópia anterior: sem estimativa");
    motor.encerrar(); sem.motor.encerrar();
});

test("motor: Firebird daqui mais antigo que o do servidor → leitura instantânea e aviso para trocar", async () => {
    const banco = Object.assign(bancoExemplo(), { versao: "4.0.4" });
    const { motor } = montar({ "10.0.0.5|C:\\SMALL.FDB": banco }, { fbHost: "10.0.0.5", fdbPath: "C:\\SMALL.FDB", metodoCopia: "auto", versaoConfig: 3 }, {
        localizarGbak: async () => "C:\\Firebird_3_0\\gbak.exe",
        portaAberta: async () => true,
        versaoGbak: async () => ({ maior: 3, menor: 0, texto: "3.0.13" })
    });
    await motor.iniciar();
    await esperar(() => motor.status().estado === "pronto" && motor.status().itens === 15);
    assert.strictEqual(motor.status().metodoEfetivo, "instantaneo", "gbak mais antigo que o servidor não é usado");
    const fb = motor.status().firebird;
    assert.deepStrictEqual([fb.servidor, fb.local, fb.pacote, fb.localMaisAntiga], ["4.0.4", "3.0.13", "4.0", true]);
    motor.encerrar();
});

test("motor: pedido do relógio durante uma atualização não faz outra em seguida; Atualizar e troca de banco fazem", async () => {
    const pasta = tmp();
    const arquivoConfig = path.join(pasta, "config.json");
    Config.salvar(arquivoConfig, Config.normalizar({ fbHost: "10.0.0.5", fdbPath: "C:\\SMALL.FDB", fbHostAuto: true, versaoConfig: 3 }));
    const falso = criarFbFalso({ "10.0.0.5|C:\\SMALL.FDB": bancoExemplo() });
    // Banco "lento": cada conexão leva 300 ms.
    const lento = Object.assign({}, falso, { attach(o, cb) { setTimeout(() => falso.attach(o, cb), 300); } });
    const motor = criarMotor({ pastaDados: pasta, arquivoConfig, log: logMudo, Firebird: FB.blindar(lento, 2), localizarGbak: async () => "", portaAberta: async () => false,
        localizar: async () => ({ achado: null, falhas: [], outros: [], mensagem: "nada" }) });
    await motor.iniciar();
    await esperar(() => motor.status().ocupado, 5000);
    motor.salvarConfig({ metaBusca: "local" }); // pede uma rodada pelo relógio no meio da atual
    await esperar(() => motor.status().estado === "pronto" && !motor.status().ocupado && motor.status().itens === 15, 5000);
    await new Promise(r => setTimeout(r, 900));
    assert.strictEqual(falso.attaches.length, 1, "uma leitura só (sem repetir na sequência)");
    // Atualizar pedido pelo usuário durante uma rodada: refaz depois.
    motor.atualizarAgora();
    await esperar(() => motor.status().ocupado, 3000);
    motor.atualizarAgora();
    await esperar(() => falso.attaches.length === 3 && !motor.status().ocupado, 5000);
    motor.encerrar();
});

test("motor: seleção manual do banco → sem busca automática; com servidor e caminho informados, carrega normalmente", async () => {
    let buscas = 0;
    const loc = async () => { buscas++; return { achado: null, falhas: [], mensagem: "x" }; };
    const sem = montar({}, { metaBusca: "manual" }, { portaAberta: async () => false, localizar: loc });
    await sem.motor.iniciar();
    await esperar(() => sem.motor.status().estado === "erro", 8000);
    assert.strictEqual(buscas, 0, "nenhuma busca automática");
    assert.match(String(sem.motor.status().erro || sem.motor.status().mensagem), /Configurações → Banco de dados/);
    sem.motor.encerrar();
    const com = montar({ "10.0.0.7|D:\\DADOS\\SMALL.FDB": bancoExemplo() }, { metaBusca: "manual", fbHost: "10.0.0.7", fdbPath: "D:\\DADOS\\SMALL.FDB" },
        { portaAberta: async h => h === "10.0.0.7", localizar: loc });
    await com.motor.iniciar();
    await esperar(() => com.motor.status().itens === 15, 8000);
    assert.strictEqual(buscas, 0);
    com.motor.encerrar();
});

test("motor: Cópia do banco uma vez ao dia → próxima no horário escolhido, nunca menos de 1 hora depois de uma cópia", async () => {
    const hhmm = ms => { const d = new Date(Date.now() + ms); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
    const base = { fbHost: "10.0.0.7", fdbPath: "D:\\DADOS\\SMALL.FDB", metodoCopia: "auto", copiaAgenda: "diaria", versaoConfig: 3 };
    const bancos = () => ({ "10.0.0.7|D:\\DADOS\\SMALL.FDB": bancoExemplo() });
    // Horário daqui a 5 horas (intervalo padrão é 3 h, para não passar por coincidência).
    const a = montar(bancos(), Object.assign({ copiaHorario: hhmm(5 * 3600000) }, base), { portaAberta: async h => h === "10.0.0.7" });
    await a.motor.iniciar();
    // Espera o agendamento feito depois da carga (antes dele, proximaEm ainda é o da abertura).
    await esperar(() => a.motor.status().itens === 15 && a.motor.status().proximaEm > Date.now() + 10 * 60000, 8000);
    const fa = a.motor.status().proximaEm - Date.now();
    assert.ok(fa > 4.9 * 3600000 && fa <= 5 * 3600000 + 60000, "próxima em ~5 h: " + Math.round(fa / 60000) + " min");
    a.motor.encerrar();
    // Horário daqui a 20 min, logo depois de uma cópia: fica para o dia seguinte.
    const b = montar(bancos(), Object.assign({ copiaHorario: hhmm(20 * 60000) }, base), { portaAberta: async h => h === "10.0.0.7" });
    await b.motor.iniciar();
    // Espera o agendamento feito depois da carga (antes dele, proximaEm ainda é o da abertura).
    await esperar(() => b.motor.status().itens === 15 && b.motor.status().proximaEm > Date.now() + 10 * 60000, 8000);
    const fb = b.motor.status().proximaEm - Date.now();
    assert.ok(fb > 23 * 3600000, "duas cópias seguidas evitadas: " + Math.round(fb / 60000) + " min");
    // Voltar para intervalos usa o intervalo novamente.
    b.motor.salvarConfig({ copiaAgenda: "intervalo", copiaACadaMin: 120 });
    await esperar(() => Math.abs(b.motor.status().proximaEm - Date.now() - 120 * 60000) < 120000, 4000);
    b.motor.encerrar();
});

test("motor: agenda persistente — falha tenta novamente até concluir (30 s a 10 min; cancelada pelo tempo máximo: 30 min)", async () => {
    const { esperaAposFalha } = require("../src/motor.js");
    assert.deepStrictEqual([1, 2, 3, 4, 5, 6, 9].map(n => esperaAposFalha(null, n) / 1000), [30, 60, 120, 240, 480, 600, 600]);
    assert.strictEqual(esperaAposFalha("CANCELADA", 1), 30 * 60000, "cancelada: 30 min, não o dia seguinte nem o intervalo inteiro");
    // Uma vez ao dia com o servidor fora do ar: tenta novamente em minutos, não no dia seguinte.
    const hhmm = ms => { const d = new Date(Date.now() + ms); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
    let ligado = false;
    const bancos = {}; // servidor "desligado": o banco ainda não responde
    const m = montar(bancos,
        { fbHost: "10.0.0.7", fdbPath: "D:\\DADOS\\SMALL.FDB", fbHostFixo: true, metodoCopia: "auto", copiaAgenda: "diaria", copiaHorario: hhmm(5 * 3600000), versaoConfig: 3 },
        { portaAberta: async h => ligado && h === "10.0.0.7" });
    await m.motor.iniciar();
    await esperar(() => m.motor.status().erro && m.motor.status().proximaEm > Date.now(), 8000);
    const falta = m.motor.status().proximaEm - Date.now();
    assert.ok(falta <= 60000, "servidor desligado: nova tentativa em até 1 min (" + Math.round(falta / 1000) + " s)");
    ligado = true;
    bancos["10.0.0.7|D:\\DADOS\\SMALL.FDB"] = bancoExemplo(); // servidor volta
    m.motor.atualizarAgora();
    await esperar(() => m.motor.status().itens === 15 && m.motor.status().proximaEm > Date.now() + 3600000, 8000);
    assert.ok(m.motor.status().proximaEm - Date.now() > 4 * 3600000, "concluída: volta ao horário diário");
    m.motor.encerrar();
});

test("motor: banco informado pelo usuário durante a busca automática não é sobrescrito pelo resultado dela", async () => {
    let cancelada = false;
    let motor = null;
    const m = montar({ "10.0.0.5|C:\\SC\\SMALL.FDB": bancoExemplo() }, null, {
        localizar: async dep => {
            motor.salvarConfig({ metaBusca: "manual", fbHost: "10.0.0.5", fdbPath: "C:\\SC\\SMALL.FDB" });
            cancelada = dep.cancelado();
            return { achado: { host: "192.168.0.9", caminho: "D:\\SMALL.FDB" }, falhas: [] };
        }
    });
    motor = m.motor;
    await motor.iniciar();
    await esperar(() => motor.status().itens === 15);
    const c = Config.carregar(m.arquivoConfig).cfg;
    assert.ok(cancelada, "a busca é avisada para parar");
    assert.strictEqual(c.fbHost, "10.0.0.5");
    assert.strictEqual(c.fdbPath, "C:\\SC\\SMALL.FDB");
    motor.encerrar();
});
