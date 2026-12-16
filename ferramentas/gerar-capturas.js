// Consulta Estoque — ferramentas/gerar-capturas.js
// @version 1.0.0
// @author Ruda Gabriel
// Histórico completo das versões: CHANGELOG.md no repositório.
// Refaz as capturas de tela de docs/screenshots/ abrindo o aplicativo real no modo de
// demonstração (--demo: produtos genéricos, sem banco), com uma pasta de dados temporária.
//
// Uso:  npm run capturas   (requer npm install; em Linux sem tela:
//       xvfb-run -a -s "-screen 0 2800x1800x24" npm run capturas)
// Saídas (PNG, 1280×720 em escala 2): tela-principal-escuro, tela-principal-claro,
//   cartao-preco-escuro, cartao-sem-estoque-claro, config-consulta, config-banco,
//   config-windows, atualizacoes, configuracao-inicial.
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const RAIZ = path.join(__dirname, '..');
const SAIDA = path.join(RAIZ, 'docs', 'screenshots');
const Config = require(path.join(RAIZ, 'src', 'config.js'));

const LARGURA = 1280;
const ALTURA = 720;

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// Abre o aplicativo com a pasta de dados dada; devolve { app, pagina, pasta }.
async function abrir(cfg) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ce-capturas-'));
  if (cfg) Config.salvar(path.join(pasta, 'config.json'), Config.normalizar(cfg));
  const app = await electron.launch({
    executablePath: require('electron'),
    args: [path.join(RAIZ, 'main.js'), '--demo', '--no-sandbox', '--force-device-scale-factor=2'],
    env: { ...process.env, CONSULTA_DESKTOP_DADOS: pasta, CONSULTA_SEM_QUIOSQUE: '1' },
  });
  await app.evaluate(({ BrowserWindow }, [l, a]) => {
    const j = BrowserWindow.getAllWindows()[0];
    j.setFullScreen(false);
    j.setContentSize(l, a);
    j.center();
  }, [LARGURA, ALTURA]);
  const pagina = await app.firstWindow();
  await pagina.waitForSelector('#q');
  return { app, pagina, pasta };
}

const foto = async (pagina, nome) => {
  // O aviso do modo de demonstração some sozinho; a captura espera por ele.
  await pagina.waitForFunction(() => (document.getElementById('toast') || { hidden: true }).hidden, null, { timeout: 15000 });
  await esperar(500);
  await pagina.screenshot({ path: path.join(SAIDA, nome + '.png') });
  console.log('docs/screenshots/' + nome + '.png');
};

const aguardarEstoque = (pagina) =>
  pagina.waitForFunction(() => /Atualizado em/.test((document.getElementById('estadoTexto') || {}).textContent || ''), null, { timeout: 20000 });

const base = (tema) => ({
  configInicial: true, nomeLoja: 'Loja Exemplo', tema, metaBusca: 'rede', copiaAgendaAdiada: true, atualizacoesFrequencia: 'nunca',
});

const lerProduto = async (pagina, texto) => {
  await pagina.fill('#q', texto);
  await pagina.press('#q', 'Enter');
  await pagina.waitForSelector('#cartao:not([hidden])');
};

const abrirAba = async (pagina, aba) => {
  if (await pagina.locator('#painel').isHidden()) await pagina.click('#bConfig');
  await pagina.click(`button[data-aba="${aba}"]`);
  await esperar(400);
};

(async () => {
  fs.mkdirSync(SAIDA, { recursive: true });

  // Tema escuro: lista com busca, cartão de preço, configurações.
  {
    const { app, pagina } = await abrir(base('escuro'));
    try {
      await aguardarEstoque(pagina);
      await esperar(600);
      await foto(pagina, 'tela-principal-escuro');
      await lerProduto(pagina, '7891234567895');
      await foto(pagina, 'cartao-preco-escuro');
      await pagina.keyboard.press('Escape');
      await abrirAba(pagina, 'consulta');
      await foto(pagina, 'config-consulta');
      await abrirAba(pagina, 'banco');
      await foto(pagina, 'config-banco');
      await abrirAba(pagina, 'windows');
      await foto(pagina, 'config-windows');
      await abrirAba(pagina, 'atualiz');
      await foto(pagina, 'atualizacoes');
    } finally {
      await app.close();
    }
  }

  // Tema claro: lista e produto sem estoque.
  {
    const { app, pagina } = await abrir(base('claro'));
    try {
      await aguardarEstoque(pagina);
      await pagina.fill('#q', 'feijão');
      await esperar(600);
      await foto(pagina, 'tela-principal-claro');
      await lerProduto(pagina, '00124');
      await foto(pagina, 'cartao-sem-estoque-claro');
    } finally {
      await app.close();
    }
  }

  // Primeira abertura: configuração inicial (nome da loja e senha, os dois opcionais).
  {
    const { app, pagina } = await abrir({ tema: 'escuro', metaBusca: 'rede', copiaAgendaAdiada: true, atualizacoesFrequencia: 'nunca' });
    try {
      await pagina.waitForSelector('#modal:not([hidden])', { timeout: 20000 });
      await foto(pagina, 'configuracao-inicial');
    } finally {
      await app.close();
    }
  }
})().catch((erro) => {
  console.error('Falha ao gerar as capturas:', erro);
  process.exit(1);
});
