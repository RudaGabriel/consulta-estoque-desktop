// Consulta Estoque — ferramentas/descobrir-preco.js
// @version 1.2.2
// @author Ruda Gabriel
// Histórico completo das versões: CHANGELOG.md no repositório.
//
// Diagnóstico de preço desatualizado (SOMENTE LEITURA). Lê o mesmo banco que o aplicativo usa,
// pela conexão blindada de src/firebird.js (só SELECT, transação somente leitura), e responde:
//   1. De qual banco o aplicativo está lendo e quão recente é o conteúdo dele (datas da tabela
//      e últimas linhas do log do aplicativo).
//   2. Em qual coluna está o preço novo de um produto (compara o preço informado com todas as
//      colunas numéricas) e em qual coluna o aplicativo lê o preço hoje.
//   3. Qual coluna usar como principal e qual como reserva (fallback), com um relatório em texto
//      para enviar a quem mantém o código.
//   4. Se o banco que o aplicativo usa (config.json) é o mesmo que foi lido aqui e, se for outro,
//      qual preço ele traz para o mesmo produto; e se há cadastros duplicados (mesmo código de
//      barras ou mesma descrição) com preços diferentes.
// A senha do Firebird nunca é exibida nem gravada no relatório.
//
// Uso (Node.js 20 ou posterior, na pasta do projeto; `npm install --omit=dev` uma vez):
//   node ferramentas/descobrir-preco.js --produto "arroz 5kg" --preco 25,90
//   node ferramentas/descobrir-preco.js --produto 00123 --preco 25,90 --saida relatorio.txt
// Sem --caminho, o banco é PROCURADO automaticamente, com o mesmo método do aplicativo: primeiro na rede,
// depois neste computador. Porta, administrador e senha não informados valem os padrões do
// Firebird (3050, SYSDBA e masterkey). Para informar o banco: --caminho (SERVIDOR:C:\pasta\SMALL.FDB),
// --porta, --usuario e --senha. O config.json do aplicativo é procurado em todos os usuários do
// Windows (veja --ajuda e --config).
// No Windows, o arquivo descobrir-preco.bat faz as perguntas (dois cliques) e passa as respostas
// pelas variáveis DP_CAMINHO, DP_PORTA, DP_USUARIO, DP_SENHA, DP_PRODUTO, DP_PRECO,
// DP_PRECO_ANTIGO e DP_CONFIG (as opções da linha de comando vencem as variáveis).
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const FB = require('../src/firebird.js');
const Dados = require('../src/estoque-dados.js');
const Busca = require('../src/estoque-busca.js');
const Config = require('../src/config.js');
const Localizar = require('../src/localizar-banco.js');

const VERSAO = '1.2.2';
const MAX_PRODUTOS = 3;             // produtos detalhados no relatório
const MAX_ANALISADOS = 10;          // produtos considerados na comparação das colunas
const MAX_DUPLICADOS = 10;          // cadastros parecidos listados por produto
const TOLERANCIA = 0.005;           // diferença aceita entre o preço informado e o do banco
const DICA_PRECO = /PRE|VAL|VENDA|CUSTO|TAB|PROM|ATAC|VAREJ|MARKUP|MARGEM|LUCRO/i;
const DICA_TABELA = /PRE|PROM|TABELA|ALTERA|HIST|REAJ|PLANO/i;
const NOME_RELATORIO = 'relatorio-preco.txt';

// ── Funções puras (testadas em test/descobrir-preco.test.js) ─────────────────

/** "25,90", "25.90", "R$ 1.234,56" → número; texto inválido → null. */
function lerNumero(texto) {
    if (typeof texto === 'number') return Number.isFinite(texto) ? texto : null;
    let s = String(texto == null ? '' : texto).replace(/[^\d.,-]/g, '');
    if (!/\d/.test(s)) return null;
    const ponto = s.lastIndexOf('.');
    const virgula = s.lastIndexOf(',');
    if (virgula >= 0 && ponto >= 0) {
        // O último separador é o decimal; o outro separa os milhares.
        s = virgula > ponto ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    } else if (virgula >= 0) {
        s = s.replace(/,/g, '.');
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
}

/**
 * Caminho do banco como o usuário digita: "SERVIDOR:C:\pasta\SMALL.FDB", "192.168.0.10/3051:C:\pasta\SMALL.FDB"
 * ou só "C:\pasta\SMALL.FDB". Devolve { host, porta, caminho } (host e porta só quando informados) ou { erro }.
 * Pasta compartilhada (\\servidor\pasta) é recusada: o banco é aberto pelo Firebird do servidor.
 */
function lerCaminhoBanco(texto) {
    const t = String(texto == null ? '' : texto).trim().replace(/^"+|"+$/g, '').trim();
    if (!t) return { erro: 'O caminho do banco está vazio.' };
    if (/^\\\\/.test(t) || /^\/\/[^/]/.test(t)) {
        return { erro: 'Informe o caminho no formato do Firebird, como SERVIDOR:C:\\pasta\\SMALL.FDB: o banco não é aberto por pasta compartilhada (\\\\servidor\\pasta).' };
    }
    // O nome do servidor tem 2 caracteres ou mais (assim "C:\..." e "C:/..." são caminhos locais, não servidores).
    const m = /^([^\s:\\/]{2,})(?:\/(\d{1,5}))?:((?:[A-Za-z]:[\\/]|\/).+)$/.exec(t);
    if (!m) return { caminho: t };
    const porta = m[2] ? Number(m[2]) : undefined;
    if (porta !== undefined && !(porta >= 1 && porta <= 65535)) return { erro: 'A porta informada no caminho do banco não é válida: ' + m[2] };
    return { host: m[1], porta, caminho: m[3] };
}

// Variáveis de ambiente que completam as opções não dadas na linha de comando (o .bat as usa para
// não ter problema com aspas e caracteres especiais, e para a senha não ir para a linha de comando).
const ENV_OPCOES = { caminho: 'DP_CAMINHO', porta: 'DP_PORTA', usuario: 'DP_USUARIO', senha: 'DP_SENHA',
    produto: 'DP_PRODUTO', preco: 'DP_PRECO', precoAntigo: 'DP_PRECO_ANTIGO', config: 'DP_CONFIG' };

/**
 * Argumentos da linha de comando (e variáveis DP_*) → opções. Texto em branco vale como "não informado":
 * assim, Enter em qualquer pergunta do .bat usa o padrão. Devolve { opcoes, erro, ajuda }.
 */
function lerArgumentos(argv, env) {
    const opcoes = {};
    const lista = Array.isArray(argv) ? argv : [];
    const chaves = { '--produto': 'produto', '--preco': 'preco', '--preco-antigo': 'precoAntigo', '--config': 'config', '--host': 'host',
        '--porta': 'porta', '--caminho': 'caminho', '--usuario': 'usuario', '--senha': 'senha', '--saida': 'saida' };
    for (let i = 0; i < lista.length; i++) {
        const a = String(lista[i]);
        if (a === '--ajuda' || a === '-h' || a === '/?') return { opcoes, erro: null, ajuda: true };
        const eq = a.indexOf('=');
        const nome = eq > 0 ? a.slice(0, eq) : a;
        if (!chaves[nome]) return { opcoes, erro: 'Opção desconhecida: ' + a + ' (use --ajuda).', ajuda: false };
        let valor;
        if (eq > 0) valor = a.slice(eq + 1);
        else if (i + 1 < lista.length && !String(lista[i + 1]).startsWith('--')) valor = String(lista[++i]);
        else return { opcoes, erro: 'Falta o valor de ' + nome + '.', ajuda: false };
        opcoes[chaves[nome]] = valor;
    }
    const amb = env && typeof env === 'object' ? env : {};
    Object.keys(ENV_OPCOES).forEach(k => {
        const v = amb[ENV_OPCOES[k]];
        if (opcoes[k] !== undefined || typeof v !== 'string') return;
        if (k === 'senha' ? v !== '' : v.trim() !== '') opcoes[k] = k === 'senha' ? v : v.trim();
    });
    ['caminho', 'porta', 'usuario'].forEach(k => { if (typeof opcoes[k] === 'string' && opcoes[k].trim() === '') delete opcoes[k]; });
    if (opcoes.caminho !== undefined) {
        const c = lerCaminhoBanco(opcoes.caminho);
        if (c.erro) return { opcoes, erro: c.erro, ajuda: false };
        opcoes.caminho = c.caminho;
        if (c.host && opcoes.host === undefined) opcoes.host = c.host;
        if (c.porta !== undefined && opcoes.porta === undefined) opcoes.porta = String(c.porta);
    }
    if (opcoes.preco !== undefined && lerNumero(opcoes.preco) === null) {
        return { opcoes, erro: 'O preço informado não é um número válido: ' + opcoes.preco, ajuda: false };
    }
    if (opcoes.precoAntigo !== undefined && lerNumero(opcoes.precoAntigo) === null) {
        return { opcoes, erro: 'O preço que o aplicativo mostra não é um número válido: ' + opcoes.precoAntigo, ajuda: false };
    }
    if (opcoes.porta !== undefined && !(Number(opcoes.porta) >= 1 && Number(opcoes.porta) <= 65535)) {
        return { opcoes, erro: 'A porta informada não é válida: ' + opcoes.porta, ajuda: false };
    }
    return { opcoes, erro: null, ajuda: false };
}

/**
 * Caminhos prováveis do config.json do aplicativo, em ordem de prioridade (o primeiro que existir vale):
 * a pasta de dados do ambiente, a do usuário atual, a de TODOS os outros usuários do Windows (o quiosque
 * pode rodar em outra conta) e a pasta "ConsultaEstoque-dados" da versão portátil (ao lado do .exe, que
 * costuma ficar na Área de Trabalho, em Downloads, em Documentos ou na raiz do disco).
 * `sistema` (para testes): { listar(pasta) → nomes, usuarioAtual, pastaAtual }.
 */
function caminhosDeConfig(ambiente, plataforma, sistema) {
    const env = ambiente || {};
    const sis = sistema || {};
    const listar = typeof sis.listar === 'function' ? sis.listar : (p => { try { return fs.readdirSync(p); } catch (_) { return []; } });
    const lista = [];
    const add = (...partes) => { const c = path.join(...partes); if (!lista.includes(c)) lista.push(c); };
    if (env.CONSULTA_DESKTOP_DADOS) add(env.CONSULTA_DESKTOP_DADOS, 'config.json');
    const eWin = plataforma === 'win32';
    const dados = env.APPDATA || (plataforma === 'darwin' ? path.join(os.homedir(), 'Library', 'Application Support')
        : path.join(os.homedir(), '.config'));
    add(dados, 'Consulta Estoque', 'config.json');
    add(dados, 'consulta-estoque', 'config.json');
    if (!eWin) return lista;
    // Outros usuários do Windows: C:\Users\*\AppData\Roaming\Consulta Estoque.
    const perfil = env.USERPROFILE || sis.usuarioAtual || '';
    const pastaUsuarios = perfil ? path.win32.dirname(perfil) : (env.SystemDrive ? env.SystemDrive + '\\Users' : 'C:\\Users');
    const perfis = [];
    listar(pastaUsuarios).slice(0, 60).forEach(n => { if (n && !/^(All Users|Default|Default User|Public|desktop\.ini)$/i.test(n)) perfis.push(path.win32.join(pastaUsuarios, n)); });
    if (perfil && !perfis.some(x => x.toLowerCase() === perfil.toLowerCase())) perfis.unshift(perfil);
    perfis.forEach(u => {
        add(u, 'AppData', 'Roaming', 'Consulta Estoque', 'config.json');
        add(u, 'AppData', 'Roaming', 'consulta-estoque', 'config.json');
    });
    // Versão portátil: "ConsultaEstoque-dados" ao lado do .exe (na pasta e em suas subpastas diretas).
    const raizes = [];
    perfis.forEach(u => ['Desktop', 'Downloads', 'Documents', ''].forEach(sub => raizes.push(sub ? path.win32.join(u, sub) : u)));
    const sistemaDrive = env.SystemDrive || 'C:';
    [sistemaDrive + '\\', 'D:\\'].forEach(r => raizes.push(r));
    if (sis.pastaAtual) { raizes.push(sis.pastaAtual); raizes.push(path.win32.dirname(sis.pastaAtual)); }
    raizes.forEach(r => {
        add(r, 'ConsultaEstoque-dados', 'config.json');
        listar(r).slice(0, 80).forEach(n => { if (n && !/\.(lnk|exe|zip|7z|rar|msi|txt|pdf|docx?|xlsx?|csv|png|jpe?g|ini|url|bat|log)$/i.test(n)) add(r, n, 'ConsultaEstoque-dados', 'config.json'); });
    });
    return lista;
}

/** Alvo de conexão a partir das opções (têm prioridade) e do config do aplicativo. */
function montarAlvo(opcoes, cfg) {
    const o = opcoes || {};
    const c = cfg || {};
    return {
        host: o.host || c.fbHost || '127.0.0.1',
        porta: Number(o.porta) || Number(c.fbPorta) || 3050,
        caminho: o.caminho || c.fdbPath || '',
        usuario: o.usuario || c.fbUser || 'SYSDBA',
        senha: o.senha !== undefined ? o.senha : (c.fbPass == null ? 'masterkey' : c.fbPass)
    };
}

const ehNumerica = c => c.tipo === 'NUM';
const ehData = c => c.tipo === 'TIMESTAMP' || c.tipo === 'DATE';
const iguais = (a, b) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < TOLERANCIA;

/** Produtos do retrato que combinam com o termo (código, código de barras ou palavras da descrição). */
function acharProdutos(r, termo) {
    const t = String(termo == null ? '' : termo).trim();
    if (!t || !r || !Array.isArray(r.linhas)) return [];
    const ip = r.idxPapel || {};
    const exato = t.toUpperCase();
    const soNumero = /^\d+$/.test(t);
    const semZeros = v => String(v).trim().replace(/^0+(?=\d)/, '');
    const doCodigo = [];
    r.linhas.forEach((lin, i) => {
        for (const p of ['codigo', 'barras', 'referencia']) {
            const k = ip[p];
            if (!(k >= 0) || lin[k] == null) continue;
            const v = String(lin[k]).trim();
            // Código, código de barras ou referência; números valem com ou sem zeros à esquerda (123 = 00123).
            if (v.toUpperCase() === exato || (soNumero && /^\d+$/.test(v) && semZeros(v) === semZeros(t))) { doCodigo.push(i); break; }
        }
    });
    if (doCodigo.length) return doCodigo;
    if (!(ip.descricao >= 0)) return [];
    const palavras = Busca.normalizar(t).split(/\s+/).filter(Boolean);
    if (!palavras.length) return [];
    const achados = [];
    r.linhas.forEach((lin, i) => {
        const d = Busca.normalizar(lin[ip.descricao] == null ? '' : lin[ip.descricao]);
        if (palavras.every(p => d.indexOf(p) >= 0)) achados.push(i);
    });
    return achados;
}

/** Os dois endereços apontam para o mesmo banco? ("localhost" = "127.0.0.1"; sem diferença de caixa). */
function mesmoBanco(a, b) {
    const host = h => { const x = String(h || '').trim().toLowerCase(); return !x || x === 'localhost' || x === '::1' ? '127.0.0.1' : x; };
    const caminho = c => String(c || '').trim().replace(/\//g, '\\').toUpperCase();
    return !!a && !!b && !!caminho(a.caminho) && host(a.host) === host(b.host) && caminho(a.caminho) === caminho(b.caminho);
}

/**
 * Cadastros parecidos com cada produto: mesmo código de barras (só números, 6 dígitos ou mais, com ou sem
 * zeros à esquerda) ou mesma descrição. Um produto cadastrado duas vezes, com preços diferentes, faz o
 * aplicativo mostrar o preço do outro cadastro. `indices`: linhas dos produtos; `precoAntigo`: valor que o
 * aplicativo mostra (marca os cadastros que o têm).
 */
function acharDuplicados(r, indices, precoAntigo) {
    if (!r || !Array.isArray(r.linhas)) return [];
    const ip = r.idxPapel || {};
    const linhas = r.linhas;
    const norm = v => String(v == null ? '' : v).trim().toUpperCase().replace(/^0+(?=\d)/, '');
    const chavesBarras = lin => {
        const out = [];
        ['barras', 'referencia'].forEach(papel => {
            const k = ip[papel];
            if (!(k >= 0) || lin[k] == null) return;
            const v = norm(lin[k]);
            if (/^\d{6,}$/.test(v) && !out.includes(v)) out.push(v);
        });
        return out;
    };
    const descricao = lin => (ip.descricao >= 0 && lin[ip.descricao] != null ? Busca.normalizar(lin[ip.descricao]).replace(/\s+/g, ' ').trim() : '');
    const todas = linhas.map(l => ({ b: chavesBarras(l), d: descricao(l) }));
    return (indices || []).filter(i => todas[i]).map(i => {
        const base = todas[i];
        const parecidos = [];
        let total = 0;
        todas.forEach((x, j) => {
            if (j === i) return;
            let motivo = null;
            if (base.b.length && x.b.some(b => base.b.includes(b))) motivo = 'mesmo código de barras';
            else if (base.d && x.d === base.d) motivo = 'mesma descrição';
            if (!motivo) return;
            total++;
            if (parecidos.length >= MAX_DUPLICADOS) return;
            const lin = linhas[j];
            const preco = ip.preco >= 0 ? lin[ip.preco] : null;
            parecidos.push({
                motivo, codigo: ip.codigo >= 0 ? lin[ip.codigo] : null, descricao: ip.descricao >= 0 ? lin[ip.descricao] : null,
                preco, ativo: ip.ativo >= 0 ? lin[ip.ativo] : null, temAntigo: iguais(preco, precoAntigo)
            });
        });
        return { codigo: ip.codigo >= 0 ? linhas[i][ip.codigo] : null, total, parecidos };
    });
}

/**
 * Compara as colunas numéricas com o preço informado e resume o conteúdo da tabela.
 * r: retrato (Dados.carregarTabela + montarRetrato); opcoes: { termo, preco, precoAntigo }.
 * precoAntigo: o valor que o aplicativo mostra hoje (opcional); serve para achar de onde ele vem.
 */
function analisar(r, opcoes) {
    const o = opcoes || {};
    const preco = o.preco == null ? null : lerNumero(o.preco);
    const precoAntigo = o.precoAntigo == null ? null : lerNumero(o.precoAntigo);
    const colunas = (r && r.colunas) || [];
    const linhas = (r && r.linhas) || [];
    const ip = (r && r.idxPapel) || {};
    const colApp = r && r.papeis && r.papeis.preco ? r.papeis.preco : null;
    const numericas = colunas.map((c, k) => ({ c, k })).filter(x => ehNumerica(x.c));
    const datas = colunas.map((c, k) => ({ c, k })).filter(x => ehData(x.c));

    const achados = o.termo ? acharProdutos(r, o.termo) : [];
    const analisados = achados.slice(0, MAX_ANALISADOS);

    // Por coluna numérica: em quantos dos produtos analisados o valor é igual ao preço informado.
    const candidatas = numericas.map(({ c, k }) => {
        let acertos = 0;
        analisados.forEach(i => { if (preco !== null && iguais(linhas[i][k], preco)) acertos++; });
        return { nome: c.nome, acertos, total: analisados.length, dicaPreco: DICA_PRECO.test(c.nome), ehDoApp: c.nome === colApp };
    }).filter(x => x.acertos > 0).sort((a, b) => (b.acertos - a.acertos) || (Number(b.dicaPreco) - Number(a.dicaPreco)) || a.nome.localeCompare(b.nome));

    // Estatística das colunas de preço (e das numéricas com nome de preço) na tabela inteira.
    const kApp = ip.preco >= 0 ? ip.preco : -1;
    const estatistica = numericas.filter(x => DICA_PRECO.test(x.c.nome) || x.c.nome === colApp).map(({ c, k }) => {
        let preenchidos = 0, diferentesDoApp = 0, min = null, max = null;
        for (const lin of linhas) {
            const v = lin[k];
            if (typeof v !== 'number' || v === 0) continue;
            preenchidos++;
            if (min === null || v < min) min = v;
            if (max === null || v > max) max = v;
            if (kApp >= 0 && k !== kApp && !iguais(v, lin[kApp])) diferentesDoApp++;
        }
        return { nome: c.nome, preenchidos, diferentesDoApp, min, max, ehDoApp: c.nome === colApp };
    });

    // Datas mais recentes de cada coluna de data (mostram a idade do conteúdo do banco).
    const recencia = datas.map(({ c, k }) => {
        let maior = null;
        for (const lin of linhas) { const v = lin[k]; if (typeof v === 'string' && v && (maior === null || v > maior)) maior = v; }
        return { nome: c.nome, maisRecente: maior };
    }).filter(x => x.maisRecente);

    const produtos = analisados.slice(0, MAX_PRODUTOS).map(i => {
        const lin = linhas[i];
        return {
            codigo: ip.codigo >= 0 ? lin[ip.codigo] : null,
            descricao: ip.descricao >= 0 ? lin[ip.descricao] : null,
            precoApp: ip.preco >= 0 ? lin[ip.preco] : null,
            numericas: numericas.map(({ c, k }) => ({ nome: c.nome, valor: lin[k], bate: preco !== null && iguais(lin[k], preco), antigo: precoAntigo !== null && iguais(lin[k], precoAntigo), dicaPreco: DICA_PRECO.test(c.nome) })),
            datas: datas.map(({ c, k }) => ({ nome: c.nome, valor: lin[k] })).filter(x => x.valor)
        };
    });

    const duplicados = acharDuplicados(r, analisados.slice(0, MAX_PRODUTOS), precoAntigo);
    // De onde vem o valor que o aplicativo mostra: colunas do produto ou cadastros parecidos.
    let antigo = null;
    if (precoAntigo !== null && analisados.length) {
        const nasColunas = [];
        produtos.forEach(p => p.numericas.forEach(n => { if (n.antigo) nasColunas.push({ codigo: p.codigo, coluna: n.nome }); }));
        const nosParecidos = [];
        duplicados.forEach(dp => dp.parecidos.forEach(x => { if (x.temAntigo) nosParecidos.push({ codigo: x.codigo, motivo: x.motivo }); }));
        antigo = { valor: precoAntigo, nasColunas, nosParecidos };
    }

    const appBate = preco !== null && candidatas.some(x => x.ehDoApp && x.acertos === x.total);
    let conclusao;
    if (!o.termo) conclusao = 'sem-produto';
    else if (!achados.length) conclusao = 'produto-nao-achado';
    else if (preco === null) conclusao = 'sem-preco';
    else if (appBate) conclusao = 'app-ja-le-o-novo';
    else if (candidatas.length) conclusao = 'outra-coluna';
    else conclusao = 'nenhuma-coluna';

    const principal = candidatas.find(x => !x.ehDoApp) || null;
    return {
        tabela: r ? r.tabela : null, itens: linhas.length, colunaDoApp: colApp, preco, precoAntigo, termo: o.termo || '',
        achados: achados.length, produtos, duplicados, antigo, candidatas, estatistica, recencia, conclusao,
        sugestao: conclusao === 'outra-coluna' && principal ? { principal: principal.nome, reserva: colApp } : null
    };
}

const f2 = v => (typeof v === 'number' ? v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : (v == null ? '(vazio)' : String(v)));
const dataBr = iso => { const d = new Date(iso); return isNaN(d.getTime()) ? String(iso) : d.toLocaleString('pt-BR'); };

/**
 * Texto do relatório (sem senha). ctx: { alvo, origemBanco, buscados, config, app, versaoFb, bancoMon, tabelas, log, agora }
 *   config: { arquivo, outros[], cfg } do config.json do aplicativo (arquivo nulo = não encontrado);
 *   app: { banco: {host, porta, caminho}, mesmo, leitura } — o banco do aplicativo e, se diferente, o que ele traz.
 */
function montarRelatorio(a, ctx) {
    const c = ctx || {};
    const L = [];
    const agora = c.agora instanceof Date ? c.agora : new Date();
    const cfgApp = c.config && c.config.arquivo ? c.config.cfg : null;
    const app = c.app || null;
    L.push('RELATÓRIO DE PREÇO — Consulta Estoque (ferramentas/descobrir-preco.js ' + VERSAO + ')');
    L.push('Gerado em ' + agora.toLocaleString('pt-BR') + '. Somente leitura: nada foi alterado no banco.');
    L.push('');

    // Resumo: as conclusões que mais importam, no topo.
    const R = [];
    const prod = a.produtos[0] || null;
    if (prod && prod.precoApp !== null && prod.precoApp !== undefined) {
        R.push('No banco lido (seção 1), o produto ' + f2(prod.codigo) + ' está com R$ ' + f2(prod.precoApp) + ' na coluna ' + (a.colunaDoApp || 'de preço') + ', que é a que o aplicativo lê.');
    }
    if (app && app.banco && !app.mesmo && app.leitura && app.leitura.ok) {
        const pa = app.leitura.produtos[0];
        R.push('O banco configurado no aplicativo tem OUTRO endereço (' + app.banco.host + ':' + app.banco.caminho + ')' +
            (pa ? ' e traz R$ ' + f2(pa.preco) + ' para o produto ' + f2(pa.codigo) + '.' : ' e não tem o produto pesquisado.'));
    } else if (app && app.banco && !app.mesmo && app.leitura && !app.leitura.ok) {
        R.push('O banco configurado no aplicativo tem OUTRO endereço e não pôde ser lido aqui: ' + app.leitura.erro);
    } else if (app && app.mesmo) {
        R.push('O banco configurado no aplicativo é o mesmo que foi lido aqui.');
    } else if (!cfgApp) {
        R.push('O config.json do aplicativo não foi encontrado neste computador: rode o diagnóstico no computador do quiosque para comparar com o banco que o aplicativo usa.');
    }
    if (a.antigo) {
        const onde = a.antigo.nasColunas.map(x => 'coluna ' + x.coluna).concat(a.antigo.nosParecidos.map(x => 'cadastro ' + f2(x.codigo) + ' (' + x.motivo + ')'));
        if (onde.length) R.push('O valor R$ ' + f2(a.antigo.valor) + ' (o que o aplicativo mostra) EXISTE no banco lido: ' + onde.join('; ') + '.');
        else R.push('O valor R$ ' + f2(a.antigo.valor) + ' (o que o aplicativo mostra) NÃO existe no banco lido para este produto: o aplicativo está lendo outro banco ou uma cópia antiga.');
    }
    const dups = a.duplicados.reduce((n, x) => n + x.total, 0);
    if (dups) R.push('Há ' + dups + ' cadastro(s) com o mesmo código de barras ou a mesma descrição do produto pesquisado (seção 5): confira se o aplicativo não abre o outro.');
    if (R.length) {
        L.push('RESUMO');
        R.forEach(x => L.push('   • ' + x));
        L.push('');
    }

    L.push('1. BANCO LIDO');
    if (c.alvo) L.push('   Servidor: ' + c.alvo.host + ':' + c.alvo.porta + ' | Caminho: ' + c.alvo.caminho + ' | Usuário: ' + c.alvo.usuario);
    if (c.origemBanco) L.push('   Como o banco foi escolhido: ' + c.origemBanco);
    if (Array.isArray(c.buscados) && c.buscados.length) {
        L.push('   Bancos testados na busca: ' + c.buscados.map(x => x.host + ':' + x.caminho + (x.ok ? ' (abriu)' : ' (não abriu: ' + (x.motivo || 'sem motivo') + ')')).join(' | '));
    }
    if (c.versaoFb) L.push('   Versão do Firebird: ' + c.versaoFb);
    if (c.bancoMon) L.push('   Arquivo informado pelo servidor: ' + c.bancoMon);
    L.push('   Tabela de produtos: ' + a.tabela + ' (' + a.itens + ' itens)');
    L.push('   Coluna de preço que o aplicativo lê hoje: ' + (a.colunaDoApp || '(nenhuma encontrada)'));
    L.push('');

    L.push('2. BANCO CONFIGURADO NO APLICATIVO');
    if (!cfgApp) {
        L.push('   config.json do aplicativo não encontrado neste computador (procurado na pasta de dados de todos os usuários do Windows');
        L.push('   e na pasta "ConsultaEstoque-dados" da versão portátil). Rode este diagnóstico no computador do quiosque ou informe o');
        L.push('   arquivo com DP_CONFIG (variável) ou --config.');
    } else {
        L.push('   config.json: ' + c.config.arquivo + (c.config.outros && c.config.outros.length ? ' (também existem: ' + c.config.outros.join(' | ') + ')' : ''));
        L.push('   Modo do aplicativo: ' + cfgApp.modo + (cfgApp.modo === 'copia' ? ' (método ' + cfgApp.metodoCopia + ')' : '') +
            ' | Servidor fixo: ' + (cfgApp.fbHostFixo ? 'sim' : 'não') + ' | Endereço encontrado automaticamente: ' + (cfgApp.fbHostAuto ? 'sim' : 'não'));
        if (!app || !app.banco) L.push('   O aplicativo ainda não tem banco configurado.');
        else {
            L.push('   Banco do aplicativo: ' + app.banco.host + ':' + app.banco.porta + ' ' + app.banco.caminho);
            if (app.mesmo) L.push('   É o MESMO endereço do banco lido na seção 1.');
            else {
                L.push('   ATENÇÃO: o endereço é DIFERENTE do banco lido na seção 1. O que o aplicativo mostra vem DESTE banco.');
                const l = app.leitura;
                if (!l) L.push('   (não foi lido)');
                else if (!l.ok) L.push('   Não foi possível ler este banco aqui: ' + l.erro);
                else {
                    L.push('   Itens: ' + l.itens + ' | Coluna de preço lida: ' + (l.colunaPreco || '(nenhuma)'));
                    l.recencia.forEach(x => L.push('   ' + x.nome + ' mais recente: ' + dataBr(x.maisRecente)));
                    if (!l.produtos.length) L.push('   O produto pesquisado não foi encontrado neste banco.');
                    l.produtos.forEach(pr => L.push('   Produto ' + f2(pr.codigo) + ' — ' + f2(pr.descricao) + ': ' + (l.colunaPreco || 'PRECO') + ' = ' + f2(pr.preco) + (pr.antigo ? '  ☆ (é o valor que o aplicativo mostra)' : '')));
                }
            }
        }
    }
    L.push('');

    L.push('3. IDADE DO CONTEÚDO DO BANCO LIDO (data mais recente em cada coluna de data da tabela)');
    if (!a.recencia.length) L.push('   Nenhuma coluna de data preenchida na tabela de produtos.');
    a.recencia.forEach(x => L.push('   ' + x.nome + ': ' + dataBr(x.maisRecente)));
    L.push('   Se a data mais recente for antiga (semanas), o banco lido pode ser uma CÓPIA ANTIGA.');
    L.push('');

    L.push('4. PRODUTO PESQUISADO' + (a.termo ? ': "' + a.termo + '" — ' + a.achados + ' encontrado(s)' + (a.preco !== null ? ', preço informado R$ ' + f2(a.preco) : '') + (a.precoAntigo !== null ? ', o aplicativo mostra R$ ' + f2(a.precoAntigo) : '') : ''));
    if (a.conclusao === 'sem-produto') L.push('   Nenhum produto informado (use --produto).');
    if (a.conclusao === 'produto-nao-achado') L.push('   Nenhum produto combina com o texto. Tente o código, o código de barras ou menos palavras.');
    a.produtos.forEach(p => {
        L.push('   ── Código ' + f2(p.codigo) + ' — ' + f2(p.descricao));
        p.numericas.forEach(n => L.push('      ' + (n.bate ? '★' : (n.antigo ? '☆' : ' ')) + ' ' + n.nome + ' = ' + f2(n.valor) + (n.dicaPreco ? '   (nome de preço/custo)' : '')));
        p.datas.forEach(d => L.push('        ' + d.nome + ' = ' + dataBr(d.valor)));
    });
    L.push('   (★ = coluna com o mesmo valor do preço informado; ☆ = coluna com o valor que o aplicativo mostra)');
    L.push('');

    L.push('5. CADASTROS COM O MESMO CÓDIGO DE BARRAS OU A MESMA DESCRIÇÃO');
    if (!a.duplicados.length) L.push('   Nenhum produto para conferir.');
    a.duplicados.forEach(dp => {
        if (!dp.total) { L.push('   Código ' + f2(dp.codigo) + ': nenhum outro cadastro parecido.'); return; }
        L.push('   Código ' + f2(dp.codigo) + ': ' + dp.total + ' outro(s) cadastro(s) parecido(s)' + (dp.total > dp.parecidos.length ? ' (mostrando ' + dp.parecidos.length + ')' : '') + ':');
        dp.parecidos.forEach(x => L.push('      Código ' + f2(x.codigo) + ' — ' + f2(x.descricao) + ' | preço ' + f2(x.preco) + ' | ativo ' + f2(x.ativo) + ' | ' + x.motivo + (x.temAntigo ? '  ☆ (tem o valor que o aplicativo mostra)' : '')));
    });
    L.push('');

    L.push('6. RESULTADO');
    if (a.conclusao === 'app-ja-le-o-novo') {
        L.push('   O aplicativo JÁ lê o preço novo na coluna ' + a.colunaDoApp + ' deste banco. Se a tela mostra outro valor, o aplicativo está lendo');
        L.push('   OUTRO banco (seção 2) ou outro cadastro do mesmo produto (seção 5).');
    } else if (a.conclusao === 'outra-coluna' && a.sugestao) {
        L.push('   O preço novo está na coluna ' + a.sugestao.principal + ' e o aplicativo lê ' + (a.sugestao.reserva || '(nenhuma)') + '.');
        L.push('   Sugestão: coluna principal = ' + a.sugestao.principal + '; reserva (quando a principal estiver vazia ou zerada) = ' + (a.sugestao.reserva || '(nenhuma)') + '.');
    } else if (a.conclusao === 'nenhuma-coluna') {
        L.push('   Nenhuma coluna da tabela ' + a.tabela + ' tem o preço informado para esse produto. Possibilidades: o preço novo está em outra tabela');
        L.push('   (veja a seção 8), a alteração ainda não foi gravada (confirmada) no banco, ou este banco é uma cópia antiga (veja a seção 3).');
    } else if (a.conclusao === 'sem-preco') {
        L.push('   Informe o preço novo (--preco) para comparar as colunas.');
    }
    a.candidatas.forEach(x => L.push('   Coluna ' + x.nome + ': igual ao preço informado em ' + x.acertos + ' de ' + x.total + ' produto(s)' + (x.ehDoApp ? ' (é a que o aplicativo lê)' : '')));
    L.push('');

    L.push('7. COLUNAS COM NOME DE PREÇO NA TABELA INTEIRA');
    if (!a.estatistica.length) L.push('   Nenhuma coluna numérica com nome de preço.');
    a.estatistica.forEach(x => L.push('   ' + x.nome + ': ' + x.preenchidos + ' preenchidos, ' + x.diferentesDoApp + ' diferentes da coluna do aplicativo' +
        (x.min !== null ? ', de ' + f2(x.min) + ' a ' + f2(x.max) : '') + (x.ehDoApp ? '  (lida pelo aplicativo)' : '')));
    L.push('');

    L.push('8. OUTRAS TABELAS COM NOME PARECIDO COM PREÇO/PROMOÇÃO/ALTERAÇÃO');
    const tabelas = Array.isArray(c.tabelas) ? c.tabelas : [];
    if (!tabelas.length) L.push('   Nenhuma encontrada (ou o banco não permitiu listar).');
    tabelas.forEach(t => L.push('   ' + t.nome + (t.colunas && t.colunas.length ? ': ' + t.colunas.join(', ') : '')));
    L.push('');

    L.push('9. ÚLTIMAS LINHAS DO LOG DO APLICATIVO (busca do banco e carga do estoque)');
    const log = Array.isArray(c.log) ? c.log : [];
    if (!log.length) L.push('   Log não encontrado.');
    log.forEach(x => L.push('   ' + x));
    return L.join('\r\n') + '\r\n';
}

// ── Leitura do banco, do config e do log ─────────────────────────────────────

/**
 * config.json do aplicativo → { cfg, arquivo, aviso, outros }. O primeiro que existir vale (veja
 * caminhosDeConfig); `outros` lista os demais achados. Sem arquivo, `cfg` é o padrão e `arquivo` é nulo.
 */
function lerConfigDoAplicativo(opcoes, ambiente, plataforma, sistema) {
    const lista = opcoes && opcoes.config ? [opcoes.config] : caminhosDeConfig(ambiente, plataforma, sistema);
    let achado = null;
    const outros = [];
    for (const arq of lista) {
        try {
            if (!fs.existsSync(arq)) continue;
            if (achado) { outros.push(arq); continue; }
            const { cfg, aviso } = Config.carregar(arq);
            achado = { cfg, arquivo: arq, aviso };
        } catch (_) { /* tenta o próximo */ }
    }
    return achado ? Object.assign(achado, { outros: outros.slice(0, 5) }) : { cfg: Config.padrao(), arquivo: null, aviso: null, outros: [] };
}

/** Últimas linhas do log do aplicativo que ajudam no diagnóstico (nunca com senha). */
function lerLog(arquivoConfig) {
    if (!arquivoConfig) return [];
    try {
        const arq = path.join(path.dirname(arquivoConfig), 'consulta-estoque.log');
        const texto = fs.readFileSync(arq, 'utf8');
        const linhas = texto.split(/\r?\n/).filter(l => /\[BUSCA\]|Estoque carregado|Banco encontrado|\[ERRO\]|\[AVISO\]/.test(l));
        return linhas.slice(-25).map(l => l.slice(0, 300));
    } catch (_) { return []; }
}

async function consultarSeguro(db, sql, prazo) {
    try { return await FB.consultar(db, sql, [], prazo || 15000); } catch (_) { return null; }
}
const campo = (row, nome) => (row ? (row[nome] !== undefined ? row[nome] : row[String(nome).toLowerCase()]) : undefined);
const comoTexto = v => (Buffer.isBuffer(v) ? FB.decodificarTexto(v) : (v == null ? '' : String(v))).trim();

/** Informações do servidor e tabelas com nome de preço (cada consulta é opcional). */
async function lerContexto(db) {
    const ctx = { versaoFb: '', bancoMon: '', tabelas: [] };
    const v = await consultarSeguro(db, "SELECT rdb$get_context('SYSTEM', 'ENGINE_VERSION') AS V FROM RDB$DATABASE");
    if (v && v[0]) ctx.versaoFb = comoTexto(campo(v[0], 'V'));
    const m = await consultarSeguro(db, 'SELECT MON$DATABASE_NAME AS N FROM MON$DATABASE');
    if (m && m[0]) ctx.bancoMon = comoTexto(campo(m[0], 'N'));
    const t = await consultarSeguro(db, "SELECT TRIM(RDB$RELATION_NAME) AS T FROM RDB$RELATIONS WHERE COALESCE(RDB$SYSTEM_FLAG, 0) = 0 AND RDB$VIEW_BLR IS NULL");
    const nomes = (t || []).map(x => comoTexto(campo(x, 'T')).toUpperCase()).filter(n => n && DICA_TABELA.test(n)).slice(0, 12);
    for (const nome of nomes) {
        const cols = await consultarSeguro(db, "SELECT TRIM(RDB$FIELD_NAME) AS C FROM RDB$RELATION_FIELDS WHERE TRIM(RDB$RELATION_NAME) = '" + nome.replace(/'/g, '') + "' ORDER BY RDB$FIELD_POSITION");
        ctx.tabelas.push({ nome, colunas: (cols || []).map(x => comoTexto(campo(x, 'C'))).filter(Boolean).slice(0, 40) });
    }
    return ctx;
}

/**
 * Procura o banco como o aplicativo: primeiro na rede, depois neste computador (disco, pastas
 * compartilhadas e rede, sempre com prazo). Cada candidato é aberto SÓ para leitura, com a porta, o
 * administrador e a senha de `base`, e precisa ter a tabela de produtos.
 * A busca não recebe o endereço do config.json: ela mostra onde o banco atual realmente está.
 * Havendo mais de um banco que abre, vale o de atividade mais recente (como no aplicativo).
 * Devolve { achado, mensagem, outros, buscados[] } (buscados: candidatos testados, para o relatório).
 */
async function procurarBanco(driver, base, d, escrever) {
    const buscados = [];
    const validar = async (host, caminho) => {
        let db = null;
        let res;
        try {
            db = await FB.conectar(driver, { host, porta: base.porta, caminho, usuario: base.usuario, senha: base.senha }, 12000);
            if (await Dados.temTabelaProduto(db)) {
                // Data da atividade mais recente: com vários bancos que abrem, a busca escolhe o em uso, como o aplicativo.
                const fr = await Dados.lerFrescorDetalhe(db);
                res = { ok: true, frescor: fr.ms, frescorColuna: fr.coluna, frescorFalhou: !!fr.falhou };
            } else res = { ok: false, motivo: 'o banco abriu, mas não tem a tabela de produtos' };
        } catch (e) {
            const t = FB.tipoErro(e);
            res = { ok: false, auth: t === 'auth', inacessivel: t === 'inacessivel', motivo: String(FB.mensagemDe(e)).slice(0, 160) };
        } finally {
            if (db) FB.matarConexao(db);
        }
        if (buscados.length < 20) buscados.push({ host, caminho, ok: !!res.ok, motivo: res.motivo || '' });
        return res;
    };
    const localizar = typeof d.localizar === 'function' ? d.localizar : Localizar.localizar;
    const r = await localizar({
        cfg: { fbHost: '', fbPorta: base.porta, fdbPath: '', metaBusca: 'rede', varrerRede: true },
        validar, portaAberta: typeof d.portaAberta === 'function' ? d.portaAberta : FB.portaAberta,
        log: m => escrever('   ' + m), cancelado: () => false
    });
    return Object.assign({ achado: null, mensagem: '', outros: [] }, r || {}, { buscados });
}

/** Alvo do banco configurado no aplicativo (com o acesso dele), ou null se o aplicativo não tem banco. */
function bancoDoApp(config) {
    if (!config || !config.arquivo || !config.cfg || !config.cfg.fdbPath) return null;
    return montarAlvo({}, config.cfg);
}

/** Lê o banco do aplicativo e devolve o que ele traz para o mesmo produto. Nunca lança erro. */
async function lerBancoDoApp(driver, alvo, opcoes, esperaMs) {
    let db = null;
    try {
        db = await FB.conectar(driver, alvo, esperaMs || 15000);
        const r = await Dados.carregarTabela(db, { origem: alvo.host + ':' + alvo.caminho });
        const a = analisar(r, { termo: opcoes.produto || '', preco: opcoes.preco, precoAntigo: opcoes.precoAntigo });
        const ip = r.idxPapel || {};
        const antigo = a.precoAntigo;
        return {
            ok: true, itens: a.itens, colunaPreco: a.colunaDoApp, recencia: a.recencia,
            produtos: a.produtos.map(p => ({ codigo: p.codigo, descricao: p.descricao, preco: p.precoApp, antigo: antigo !== null && iguais(p.precoApp, antigo) })),
            temPreco: ip.preco >= 0
        };
    } catch (e) {
        return { ok: false, erro: FB.explicarErro(e) };
    } finally {
        FB.desconectar(db);
    }
}

const AJUDA = [
    'Diagnóstico de preço do Consulta Estoque (somente leitura).',
    '',
    'Uso: node ferramentas/descobrir-preco.js --produto "<código, código de barras ou nome>" --preco <preço novo>',
    'Sem --caminho, o banco é procurado automaticamente: primeiro na rede, depois neste computador.',
    '',
    'Opções:',
    '  --produto       código, código de barras ou nome (palavras da descrição), ex.: "arroz 5kg"',
    '  --preco         preço novo que o produto deveria mostrar (ex.: 25,90)',
    '  --preco-antigo  preço que o aplicativo mostra hoje (opcional; ajuda a achar de onde ele vem)',
    '  --caminho       banco, como SERVIDOR:C:\\pasta\\SMALL.FDB (ou só C:\\pasta\\SMALL.FDB); sem ele, o banco é procurado',
    '  --porta         porta do Firebird (padrão 3050)',
    '  --usuario       administrador do Firebird (padrão SYSDBA)',
    '  --senha         senha do Firebird (padrão masterkey)',
    '  --host          servidor do banco (vence o servidor do --caminho)',
    '  --config        config.json do aplicativo, para comparar o banco dele (padrão: procurado nas pastas de todos os usuários)',
    '  --saida         arquivo do relatório (padrão: ' + NOME_RELATORIO + ' na pasta atual)',
    '',
    'As variáveis DP_CAMINHO, DP_PORTA, DP_USUARIO, DP_SENHA, DP_PRODUTO, DP_PRECO, DP_PRECO_ANTIGO e DP_CONFIG valem quando',
    'a opção correspondente não é dada (texto em branco = não informado).',
    'O relatório não contém a senha do Firebird. Envie o arquivo gerado a quem mantém o aplicativo.'
].join('\n');

/**
 * Executa o diagnóstico. deps (para testes): { Firebird, escrever, ambiente, plataforma, agora, sistema,
 * localizar, portaAberta }. Devolve o código de saída (0 = relatório gerado; 1 = banco não lido;
 * 2 = uso incorreto; 3 = falta o módulo node-firebird).
 */
async function principal(argv, deps) {
    const d = deps || {};
    const escrever = typeof d.escrever === 'function' ? d.escrever : (t => process.stdout.write(t + '\n'));
    const ambiente = d.ambiente || process.env;
    const plataforma = d.plataforma || process.platform;
    const { opcoes, erro, ajuda } = lerArgumentos(argv, ambiente);
    if (ajuda) { escrever(AJUDA); return 0; }
    if (erro) { escrever('Erro: ' + erro); return 2; }

    // O config.json do aplicativo serve para comparar o banco dele com o lido (e de reserva se a busca falhar).
    const config = lerConfigDoAplicativo(opcoes, ambiente, plataforma, d.sistema || { pastaAtual: process.cwd() });
    if (opcoes.config && !config.arquivo) { escrever('Erro: não consegui ler o config.json informado: ' + opcoes.config); return 2; }
    if (config.aviso) escrever('Aviso: ' + config.aviso);
    escrever(config.arquivo ? 'Configuração do aplicativo: ' + config.arquivo : 'Configuração do aplicativo: não encontrada neste computador.');

    const Firebird = d.Firebird || FB.carregarDriver();
    if (!Firebird) { escrever('Erro: o módulo node-firebird não está instalado. Rode "npm install --omit=dev" na pasta do projeto.'); return 3; }
    const driver = Firebird.__somenteLeitura ? Firebird : FB.blindar(Firebird);

    // Porta, administrador e senha não informados: padrões do Firebird (3050, SYSDBA, masterkey).
    const base = montarAlvo(opcoes, null);
    let alvo = null;
    let origemBanco = '';
    let buscados = [];
    if (opcoes.caminho) {
        alvo = base;
        origemBanco = 'informado por quem rodou o diagnóstico';
    } else {
        escrever('Procurando o banco: primeiro na rede, depois neste computador (pode levar alguns minutos)...');
        escrever('Acesso usado na busca: porta ' + base.porta + ', usuário ' + base.usuario + (opcoes.senha === undefined ? ' e a senha padrão.' : ' e a senha informada.'));
        let r = null;
        try { r = await procurarBanco(driver, base, d, escrever); } catch (e) { escrever('Erro na busca do banco: ' + (e && e.message ? e.message : e)); }
        buscados = (r && r.buscados) || [];
        if (r && r.achado) {
            alvo = Object.assign({}, base, { host: r.achado.host, caminho: r.achado.caminho });
            origemBanco = 'busca automática (primeiro na rede, depois neste computador)';
            escrever('Banco encontrado: ' + alvo.host + ':' + alvo.caminho);
        } else {
            const doApp = bancoDoApp(config);
            escrever('');
            escrever((r && r.mensagem) || 'O banco não foi encontrado pela busca automática.');
            ((r && r.outros) || []).forEach(o => escrever('   Outro arquivo .FDB encontrado: ' + (o.exibir || (o.host + ':' + o.caminho))));
            if (!doApp) {
                escrever('Rode novamente informando o caminho do banco (SERVIDOR:C:\\pasta\\SMALL.FDB) e, se necessário, a porta, o administrador e a senha.');
                return 1;
            }
            alvo = doApp;
            origemBanco = 'o banco configurado no aplicativo (a busca automática não encontrou outro)';
            escrever('Usando o banco configurado no aplicativo: ' + alvo.host + ':' + alvo.caminho);
        }
    }
    escrever('Banco: ' + alvo.host + ':' + alvo.porta + ' ' + alvo.caminho + ' (somente leitura)');

    let db = null;
    try {
        db = await FB.conectar(driver, alvo, 15000);
        escrever('Conectado. Lendo a tabela de produtos...');
        const tabela = await Dados.carregarTabela(db, { origem: alvo.host + ':' + alvo.caminho });
        const contexto = await lerContexto(db);
        const analise = analisar(tabela, { termo: opcoes.produto || '', preco: opcoes.preco, precoAntigo: opcoes.precoAntigo });

        // Banco do aplicativo: se o endereço for outro, lê o mesmo produto nele (com o acesso do próprio aplicativo).
        const bancoApp = bancoDoApp(config);
        let app = null;
        if (bancoApp) {
            const mesmo = mesmoBanco(alvo, bancoApp);
            app = { banco: bancoApp, mesmo, leitura: null };
            if (!mesmo) {
                escrever('O banco do aplicativo tem outro endereço (' + bancoApp.host + ':' + bancoApp.caminho + '); lendo o mesmo produto nele...');
                app.leitura = await lerBancoDoApp(driver, bancoApp, opcoes, 15000);
            }
        }

        const relatorio = montarRelatorio(analise, Object.assign(contexto, {
            alvo, origemBanco, buscados, config, app, log: lerLog(config.arquivo), agora: d.agora || new Date()
        }));
        const saida = path.resolve(opcoes.saida || NOME_RELATORIO);
        try { fs.writeFileSync(saida, '\ufeff' + relatorio, 'utf8'); } catch (e) { escrever('Aviso: não consegui gravar ' + saida + ' (' + e.message + ').'); }
        escrever('');
        escrever(relatorio);
        escrever('Relatório gravado em: ' + saida);
        return 0;
    } catch (e) {
        escrever('Erro ao ler o banco: ' + FB.explicarErro(e));
        return 1;
    } finally {
        FB.desconectar(db);
    }
}

module.exports = {
    VERSAO, lerNumero, lerCaminhoBanco, lerArgumentos, caminhosDeConfig, montarAlvo, mesmoBanco, acharProdutos, acharDuplicados,
    analisar, montarRelatorio, lerConfigDoAplicativo, lerLog, procurarBanco, bancoDoApp, lerBancoDoApp, principal
};

if (require.main === module) {
    principal(process.argv.slice(2)).then(codigo => { process.exitCode = codigo; }, e => {
        process.stdout.write('Erro inesperado: ' + (e && e.message ? e.message : e) + '\n');
        process.exitCode = 1;
    });
}
