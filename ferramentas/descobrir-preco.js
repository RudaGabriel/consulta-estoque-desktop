// Consulta Estoque — ferramentas/descobrir-preco.js
// @version 1.1.0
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
// A senha do Firebird nunca é exibida nem gravada no relatório.
//
// Uso (Node.js 20 ou posterior, na pasta do projeto; `npm install --omit=dev` uma vez):
//   node ferramentas/descobrir-preco.js --produto "arroz 5kg" --preco 25,90
//   node ferramentas/descobrir-preco.js --produto 00123 --preco 25,90 --saida relatorio.txt
// Sem --config, procura o config.json do aplicativo na pasta de dados (veja --ajuda). Para
// informar o banco manualmente: --host, --porta, --caminho, --usuario e --senha.
// No Windows, o arquivo descobrir-preco.bat pergunta o produto e o preço (dois cliques).
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const FB = require('../src/firebird.js');
const Dados = require('../src/estoque-dados.js');
const Busca = require('../src/estoque-busca.js');
const Config = require('../src/config.js');

const VERSAO = '1.1.0';
const MAX_PRODUTOS = 3;             // produtos detalhados no relatório
const MAX_ANALISADOS = 10;          // produtos considerados na comparação das colunas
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

/** Argumentos da linha de comando → opções. Devolve { opcoes, erro, ajuda }. */
function lerArgumentos(argv) {
    const opcoes = {};
    const lista = Array.isArray(argv) ? argv : [];
    const chaves = { '--produto': 'produto', '--preco': 'preco', '--config': 'config', '--host': 'host', '--porta': 'porta',
        '--caminho': 'caminho', '--usuario': 'usuario', '--senha': 'senha', '--saida': 'saida' };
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
    if (opcoes.porta !== undefined && !(Number(opcoes.porta) >= 1 && Number(opcoes.porta) <= 65535)) {
        return { opcoes, erro: 'A porta informada não é válida: ' + opcoes.porta, ajuda: false };
    }
    return { opcoes, erro: null, ajuda: false };
}

/** Caminhos prováveis do config.json do aplicativo (o primeiro que existir vale). */
function caminhosDeConfig(ambiente, plataforma) {
    const env = ambiente || {};
    const lista = [];
    if (env.CONSULTA_DESKTOP_DADOS) lista.push(path.join(env.CONSULTA_DESKTOP_DADOS, 'config.json'));
    const dados = env.APPDATA || (plataforma === 'darwin' ? path.join(os.homedir(), 'Library', 'Application Support')
        : path.join(os.homedir(), '.config'));
    lista.push(path.join(dados, 'Consulta Estoque', 'config.json'));
    lista.push(path.join(dados, 'consulta-estoque', 'config.json'));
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

/**
 * Compara as colunas numéricas com o preço informado e resume o conteúdo da tabela.
 * r: retrato (Dados.carregarTabela + montarRetrato); opcoes: { termo, preco }.
 */
function analisar(r, opcoes) {
    const o = opcoes || {};
    const preco = o.preco == null ? null : lerNumero(o.preco);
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
            numericas: numericas.map(({ c, k }) => ({ nome: c.nome, valor: lin[k], bate: preco !== null && iguais(lin[k], preco), dicaPreco: DICA_PRECO.test(c.nome) })),
            datas: datas.map(({ c, k }) => ({ nome: c.nome, valor: lin[k] })).filter(x => x.valor)
        };
    });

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
        tabela: r ? r.tabela : null, itens: linhas.length, colunaDoApp: colApp, preco, termo: o.termo || '',
        achados: achados.length, produtos, candidatas, estatistica, recencia, conclusao,
        sugestao: conclusao === 'outra-coluna' && principal ? { principal: principal.nome, reserva: colApp } : null
    };
}

const f2 = v => (typeof v === 'number' ? v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : (v == null ? '(vazio)' : String(v)));
const dataBr = iso => { const d = new Date(iso); return isNaN(d.getTime()) ? String(iso) : d.toLocaleString('pt-BR'); };

/** Texto do relatório (sem senha). ctx: { alvo, cfg, versaoFb, bancoMon, tabelas, log, agora }. */
function montarRelatorio(a, ctx) {
    const c = ctx || {};
    const L = [];
    const agora = c.agora instanceof Date ? c.agora : new Date();
    L.push('RELATÓRIO DE PREÇO — Consulta Estoque (ferramentas/descobrir-preco.js ' + VERSAO + ')');
    L.push('Gerado em ' + agora.toLocaleString('pt-BR') + '. Somente leitura: nada foi alterado no banco.');
    L.push('');
    L.push('1. BANCO LIDO');
    if (c.alvo) L.push('   Servidor: ' + c.alvo.host + ':' + c.alvo.porta + ' | Caminho: ' + c.alvo.caminho + ' | Usuário: ' + c.alvo.usuario);
    if (c.cfg) L.push('   Modo do aplicativo: ' + c.cfg.modo + (c.cfg.modo === 'copia' ? ' (método ' + c.cfg.metodoCopia + ')' : '') +
        ' | Servidor fixo: ' + (c.cfg.fbHostFixo ? 'sim' : 'não') + ' | Endereço achado automaticamente: ' + (c.cfg.fbHostAuto ? 'sim' : 'não'));
    if (c.versaoFb) L.push('   Versão do Firebird: ' + c.versaoFb);
    if (c.bancoMon) L.push('   Arquivo informado pelo servidor: ' + c.bancoMon);
    L.push('   Tabela de produtos: ' + a.tabela + ' (' + a.itens + ' itens)');
    L.push('   Coluna de preço que o aplicativo lê hoje: ' + (a.colunaDoApp || '(nenhuma encontrada)'));
    L.push('');
    L.push('2. IDADE DO CONTEÚDO (data mais recente em cada coluna de data da tabela)');
    if (!a.recencia.length) L.push('   Nenhuma coluna de data preenchida na tabela de produtos.');
    a.recencia.forEach(x => L.push('   ' + x.nome + ': ' + dataBr(x.maisRecente)));
    L.push('   Se a data mais recente for antiga (semanas), o aplicativo pode estar lendo uma CÓPIA ANTIGA do banco.');
    L.push('');
    L.push('3. PRODUTO PESQUISADO' + (a.termo ? ': "' + a.termo + '" — ' + a.achados + ' encontrado(s)' + (a.preco !== null ? ', preço informado R$ ' + f2(a.preco) : '') : ''));
    if (a.conclusao === 'sem-produto') L.push('   Nenhum produto informado (use --produto).');
    if (a.conclusao === 'produto-nao-achado') L.push('   Nenhum produto combina com o texto. Tente o código, o código de barras ou menos palavras.');
    a.produtos.forEach(p => {
        L.push('   ── Código ' + f2(p.codigo) + ' — ' + f2(p.descricao));
        p.numericas.forEach(n => L.push('      ' + (n.bate ? '★' : ' ') + ' ' + n.nome + ' = ' + f2(n.valor) + (n.dicaPreco ? '   (nome de preço/custo)' : '')));
        p.datas.forEach(d => L.push('        ' + d.nome + ' = ' + dataBr(d.valor)));
    });
    L.push('   (★ = coluna com o mesmo valor do preço informado)');
    L.push('');
    L.push('4. RESULTADO');
    if (a.conclusao === 'app-ja-le-o-novo') {
        L.push('   O aplicativo JÁ lê o preço novo na coluna ' + a.colunaDoApp + '. Se a tela mostra outro valor, confira a versão e o modo (faixa do topo)');
        L.push('   e se há outro computador/banco sendo lido (seção 1).');
    } else if (a.conclusao === 'outra-coluna' && a.sugestao) {
        L.push('   O preço novo está na coluna ' + a.sugestao.principal + ' e o aplicativo lê ' + (a.sugestao.reserva || '(nenhuma)') + '.');
        L.push('   Sugestão: coluna principal = ' + a.sugestao.principal + '; reserva (quando a principal estiver vazia ou zerada) = ' + (a.sugestao.reserva || '(nenhuma)') + '.');
    } else if (a.conclusao === 'nenhuma-coluna') {
        L.push('   Nenhuma coluna da tabela ' + a.tabela + ' tem o preço informado para esse produto. Possibilidades: o preço novo está em outra tabela');
        L.push('   (veja a seção 6), a alteração ainda não foi gravada (confirmada) no banco, ou este banco é uma cópia antiga (veja a seção 2).');
    } else if (a.conclusao === 'sem-preco') {
        L.push('   Informe o preço novo (--preco) para comparar as colunas.');
    }
    a.candidatas.forEach(x => L.push('   Coluna ' + x.nome + ': igual ao preço informado em ' + x.acertos + ' de ' + x.total + ' produto(s)' + (x.ehDoApp ? ' (é a que o aplicativo lê)' : '')));
    L.push('');
    L.push('5. COLUNAS COM NOME DE PREÇO NA TABELA INTEIRA');
    if (!a.estatistica.length) L.push('   Nenhuma coluna numérica com nome de preço.');
    a.estatistica.forEach(x => L.push('   ' + x.nome + ': ' + x.preenchidos + ' preenchidos, ' + x.diferentesDoApp + ' diferentes da coluna do aplicativo' +
        (x.min !== null ? ', de ' + f2(x.min) + ' a ' + f2(x.max) : '') + (x.ehDoApp ? '  (lida pelo aplicativo)' : '')));
    L.push('');
    L.push('6. OUTRAS TABELAS COM NOME PARECIDO COM PREÇO/PROMOÇÃO/ALTERAÇÃO');
    const tabelas = Array.isArray(c.tabelas) ? c.tabelas : [];
    if (!tabelas.length) L.push('   Nenhuma encontrada (ou o banco não permitiu listar).');
    tabelas.forEach(t => L.push('   ' + t.nome + (t.colunas && t.colunas.length ? ': ' + t.colunas.join(', ') : '')));
    L.push('');
    L.push('7. ÚLTIMAS LINHAS DO LOG DO APLICATIVO (busca do banco e carga do estoque)');
    const log = Array.isArray(c.log) ? c.log : [];
    if (!log.length) L.push('   Log não encontrado.');
    log.forEach(x => L.push('   ' + x));
    return L.join('\r\n') + '\r\n';
}

// ── Leitura do banco, do config e do log ─────────────────────────────────────

/** config.json do aplicativo → { cfg, arquivo } (cfg padrão se não existir). */
function lerConfigDoAplicativo(opcoes, ambiente, plataforma) {
    const lista = opcoes && opcoes.config ? [opcoes.config] : caminhosDeConfig(ambiente, plataforma);
    for (const arq of lista) {
        try {
            if (!fs.existsSync(arq)) continue;
            const { cfg, aviso } = Config.carregar(arq);
            return { cfg, arquivo: arq, aviso };
        } catch (_) { /* tenta o próximo */ }
    }
    return { cfg: Config.padrao(), arquivo: null, aviso: null };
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

const AJUDA = [
    'Diagnóstico de preço do Consulta Estoque (somente leitura).',
    '',
    'Uso: node ferramentas/descobrir-preco.js --produto "<código ou palavras>" --preco <preço novo>',
    '',
    'Opções:',
    '  --produto   código, código de barras ou nome (palavras da descrição), ex.: "arroz 5kg"',
    '  --preco     preço novo que o produto deveria mostrar (ex.: 25,90)',
    '  --config    caminho do config.json do aplicativo (padrão: pasta de dados do aplicativo)',
    '  --caminho   banco, como SERVIDOR:C:\\pasta\\SMALL.FDB (ou só C:\\pasta\\SMALL.FDB); vence o config.json',
    '  --host --porta --usuario --senha   demais dados do banco (vencem o config.json e o --caminho)',
    '  --saida     arquivo do relatório (padrão: ' + NOME_RELATORIO + ' na pasta atual)',
    '',
    'O relatório não contém a senha do Firebird. Envie o arquivo gerado a quem mantém o aplicativo.'
].join('\n');

/**
 * Executa o diagnóstico. deps (para testes): { Firebird, escrever, ambiente, plataforma, agora }.
 * Devolve o código de saída (0 = relatório gerado).
 */
async function principal(argv, deps) {
    const d = deps || {};
    const escrever = typeof d.escrever === 'function' ? d.escrever : (t => process.stdout.write(t + '\n'));
    const { opcoes, erro, ajuda } = lerArgumentos(argv);
    if (ajuda) { escrever(AJUDA); return 0; }
    if (erro) { escrever('Erro: ' + erro); return 2; }

    const lido = lerConfigDoAplicativo(opcoes, d.ambiente || process.env, d.plataforma || process.platform);
    if (lido.aviso) escrever('Aviso: ' + lido.aviso);
    const alvo = montarAlvo(opcoes, lido.cfg);
    if (!alvo.caminho) {
        escrever('Erro: não encontrei o caminho do banco. O config.json do aplicativo' + (lido.arquivo ? ' (' + lido.arquivo + ')' : '') +
            ' não o traz; informe --caminho e, se for outro computador, --host.');
        return 2;
    }
    escrever('Banco: ' + alvo.host + ':' + alvo.porta + ' ' + alvo.caminho + ' (somente leitura)');

    const Firebird = d.Firebird || FB.carregarDriver();
    if (!Firebird) { escrever('Erro: o módulo node-firebird não está instalado. Rode "npm install --omit=dev" na pasta do projeto.'); return 3; }
    const driver = Firebird.__somenteLeitura ? Firebird : FB.blindar(Firebird);

    let db = null;
    try {
        db = await FB.conectar(driver, alvo, 15000);
        escrever('Conectado. Lendo a tabela de produtos...');
        const base = await Dados.carregarTabela(db, { origem: alvo.host + ':' + alvo.caminho });
        const contexto = await lerContexto(db);
        const analise = analisar(base, { termo: opcoes.produto || '', preco: opcoes.preco });
        const relatorio = montarRelatorio(analise, Object.assign(contexto, {
            alvo, cfg: lido.cfg, log: lerLog(lido.arquivo), agora: d.agora || new Date()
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

module.exports = { VERSAO, lerNumero, lerCaminhoBanco, lerArgumentos, caminhosDeConfig, montarAlvo, acharProdutos, analisar, montarRelatorio, lerConfigDoAplicativo, lerLog, principal };

if (require.main === module) {
    principal(process.argv.slice(2)).then(codigo => { process.exitCode = codigo; }, e => {
        process.stdout.write('Erro inesperado: ' + (e && e.message ? e.message : e) + '\n');
        process.exitCode = 1;
    });
}
