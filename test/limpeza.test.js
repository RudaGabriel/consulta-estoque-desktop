"use strict";
// Testes da limpeza de instaladores antigos (src/limpeza.js).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const Limpeza = require("../src/limpeza.js");

const DIA = 86400000;
const novaPasta = (nome) => {
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "ced-limp-"));
    const pasta = path.join(raiz, nome || "ConsultaEstoque-atualizacao");
    fs.mkdirSync(pasta);
    return pasta;
};
const arquivo = (pasta, nome, diasAtras, conteudo) => {
    const a = path.join(pasta, nome);
    fs.writeFileSync(a, conteudo || "x".repeat(1000));
    const t = new Date(Date.now() - diasAtras * DIA);
    fs.utimesSync(a, t, t);
    return a;
};

test("limpeza: apaga instaladores e downloads incompletos com mais de 7 dias e mantém os recentes", () => {
    const pasta = novaPasta();
    const velho = arquivo(pasta, "ConsultaEstoque-1.8.0-win10-11-x64-instalador.exe", 30);
    const velho2 = arquivo(pasta, "ConsultaEstoque-1.9.0-win10-11-x64-instalador.exe.baixando", 9);
    const recente = arquivo(pasta, "ConsultaEstoque-1.10.0-win10-11-x64-instalador.exe", 2);
    const emAndamento = arquivo(pasta, "ConsultaEstoque-1.10.0-win10-11-x64-portatil.exe.baixando", 0);
    const r = Limpeza.limparPastaAntiga(pasta);
    assert.deepStrictEqual(r, { removidos: 2, bytes: 2000 });
    assert.ok(!fs.existsSync(velho) && !fs.existsSync(velho2));
    assert.ok(fs.existsSync(recente) && fs.existsSync(emAndamento));
    assert.ok(fs.existsSync(pasta), "pasta com arquivos recentes fica");
});

test("limpeza: só mexe em arquivos comuns de instalador — nunca em outros arquivos, pastas ou atalhos", () => {
    const pasta = novaPasta("ConsultaEstoque-firebird");
    const outros = ["notas.txt", "config.json", "Firebird-2.5.9-x64.exe.sha", "sem-extensao"].map(n => arquivo(pasta, n, 100));
    const subpasta = path.join(pasta, "pasta.exe");              // pasta com nome de instalador
    fs.mkdirSync(subpasta);
    arquivo(subpasta, "dentro.exe", 100);
    let atalho = null;
    try {
        const alvo = arquivo(pasta, "alvo.txt", 0);
        atalho = path.join(pasta, "atalho.exe");
        fs.symlinkSync(alvo, atalho);
        const t = new Date(Date.now() - 100 * DIA);
        try { fs.lutimesSync(atalho, t, t); } catch (_) {}
    } catch (_) { atalho = null; }                                // sem permissão para atalhos (Windows comum)
    const antigoExe = arquivo(pasta, "Firebird-2.5.9-x64.exe", 100);
    const r = Limpeza.limparPastaAntiga(pasta);
    assert.strictEqual(r.removidos, 1);
    assert.ok(!fs.existsSync(antigoExe));
    outros.forEach(a => assert.ok(fs.existsSync(a), a));
    assert.ok(fs.existsSync(path.join(subpasta, "dentro.exe")), "não entra em subpastas");
    if (atalho) assert.ok(fs.lstatSync(atalho).isSymbolicLink(), "o atalho continua");
});

test("limpeza: pasta que fica vazia é apagada; pasta com outro nome, inexistente ou arquivo nunca é tocada", () => {
    const pasta = novaPasta();
    arquivo(pasta, "ConsultaEstoque-1.0.0-x.exe", 50);
    assert.strictEqual(Limpeza.limparPastaAntiga(pasta).removidos, 1);
    assert.ok(!fs.existsSync(pasta), "pasta vazia removida");

    const alheia = novaPasta("Downloads");                          // nome fora do padrão do aplicativo
    const a = arquivo(alheia, "instalador-de-outro-programa.exe", 400);
    assert.deepStrictEqual(Limpeza.limparPastaAntiga(alheia), { removidos: 0, bytes: 0 });
    assert.ok(fs.existsSync(a));

    const semNome = novaPasta("ConsultaEstoque-atualizacao");
    const arq = arquivo(semNome, "ConsultaEstoque-x.exe", 50);
    assert.deepStrictEqual(Limpeza.limparPastaAntiga(arq), { removidos: 0, bytes: 0 }, "um arquivo no lugar da pasta");
    assert.deepStrictEqual(Limpeza.limparPastaAntiga(path.join(semNome, "ConsultaEstoque-inexistente")), { removidos: 0, bytes: 0 });
    for (const ruim of [null, undefined, 5, "", "/", "C:\\", {}]) assert.doesNotThrow(() => Limpeza.limparPastaAntiga(ruim));
    assert.ok(fs.existsSync(arq));
});

test("limpeza: prazo e relógio informados; arquivo em uso (erro ao apagar) não derruba a limpeza", () => {
    const pasta = novaPasta();
    const a = arquivo(pasta, "ConsultaEstoque-a.exe", 3);
    const b = arquivo(pasta, "ConsultaEstoque-b.exe", 1);
    assert.strictEqual(Limpeza.limparPastaAntiga(pasta, { dias: 2 }).removidos, 1, "prazo de 2 dias");
    assert.ok(!fs.existsSync(a) && fs.existsSync(b));
    assert.strictEqual(Limpeza.limparPastaAntiga(pasta, { agora: Date.now() + 10 * DIA }).removidos, 1, "relógio daqui a 10 dias");
    // Arquivo que não pode ser apagado: a limpeza segue e não lança erro.
    const p2 = novaPasta();
    arquivo(p2, "ConsultaEstoque-c.exe", 40);
    arquivo(p2, "ConsultaEstoque-d.exe", 40);
    const unlink = fs.unlinkSync;
    let chamadas = 0;
    fs.unlinkSync = (x) => { if (chamadas++ === 0) throw Object.assign(new Error("EBUSY"), { code: "EBUSY" }); return unlink(x); };
    try { assert.strictEqual(Limpeza.limparPastaAntiga(p2).removidos, 1); }
    finally { fs.unlinkSync = unlink; }
    assert.strictEqual(fs.readdirSync(p2).length, 1, "o que estava em uso fica");
    assert.strictEqual(Limpeza.RETENCAO_DIAS, 7);
});
