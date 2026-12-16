// Consulta Estoque — ferramentas/gerar-marca.js
// @version 1.0.0
// @author Ruda Gabriel
// Histórico completo das versões: CHANGELOG.md no repositório.
// Gera as imagens de marca do README a partir do ícone do aplicativo (build/icone.png) e de
// uma captura real da tela: docs/screenshots/cartao-preco-escuro.png (rode `npm run capturas`
// antes, se ela não existir). Renderizadas pelo Chromium do Playwright.
//
// Uso:  npm run marca   (requer npm install)
// Saídas: docs/branding/icon.png (cópia do ícone), docs/branding/banner.png (2560×800) e
//         docs/branding/social-preview.png (1280×640).
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const RAIZ = path.join(__dirname, '..');
const ICONE = path.join(RAIZ, 'build', 'icone.png');
const CAPTURA = path.join(RAIZ, 'docs', 'screenshots', 'cartao-preco-escuro.png');
const SAIDA = path.join(RAIZ, 'docs', 'branding');

const dataUri = (arquivo) => {
  if (!fs.existsSync(arquivo)) throw new Error(`${path.relative(RAIZ, arquivo)} não existe (rode npm run capturas antes).`);
  return `data:image/png;base64,${fs.readFileSync(arquivo).toString('base64')}`;
};

// Cartão escuro com grade sutil, brilhos azuis, ícone, nome, frase, chips e a tela real em
// perspectiva, cortada pela borda. `p` ajusta cada formato.
const paginaMarca = (largura, altura, p, icone, captura) => {
  const chips = p.chips.map((c) => `<span class="chip">${c}</span>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box}
    html,body{margin:0}
    body{width:${largura}px;height:${altura}px;position:relative;overflow:hidden;background:transparent;
      font-family:"Inter","Roboto","Segoe UI",Arial,sans-serif;color:#fff;-webkit-font-smoothing:antialiased}
    .cartao{position:absolute;inset:0;overflow:hidden;border-radius:${p.raio}px;background:#0b1220;
      border:${p.borda}px solid rgba(255,255,255,.08);
      background-image:
        radial-gradient(60% 90% at 0% 0%,rgba(77,163,255,.16),transparent 70%),
        radial-gradient(55% 80% at 100% 100%,rgba(77,163,255,.30),transparent 70%),
        radial-gradient(40% 60% at 75% 0%,rgba(77,163,255,.10),transparent 70%)}
    .grade{position:absolute;inset:0;
      background-image:linear-gradient(rgba(255,255,255,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.04) 1px,transparent 1px);
      background-size:${p.grade}px ${p.grade}px}
    .esq{position:absolute;left:${p.esqX}px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center}
    .marca{display:flex;align-items:center;gap:${p.gap}px}
    .icone{position:relative;width:${p.icone}px;height:${p.icone}px;flex:none}
    .icone::before{content:"";position:absolute;inset:-18%;border-radius:50%;
      background:radial-gradient(closest-side,rgba(77,163,255,.55),transparent);filter:blur(${p.blur}px)}
    .icone img{position:relative;display:block;width:100%;height:100%;border-radius:22%}
    .nome{font-size:${p.nome}px;font-weight:800;letter-spacing:-0.045em;line-height:1;color:#f7f7f8;white-space:nowrap}
    .nome span{color:#4da3ff}
    .frase{margin-top:${p.fraseTopo}px;font-size:${p.frase}px;line-height:1.35;font-weight:400;color:#b4bcc9;letter-spacing:-0.01em}
    .frase b{color:#fff;font-weight:600}
    .chips{margin-top:${p.chipsTopo}px;display:flex;flex-wrap:wrap;gap:${p.chipGap}px;max-width:${p.chipsMax}px}
    .chip{font-size:${p.chip}px;font-weight:600;color:#e6e9ef;padding:${p.chipPadV}px ${p.chipPadH}px;border-radius:999px;
      background:rgba(255,255,255,.06);border:${p.chipBorda}px solid rgba(255,255,255,.12);white-space:nowrap}
    .tela{position:absolute;left:${p.pX}px;top:${p.pY}px;width:${p.pL}px;
      transform:perspective(${p.persp}px) rotateY(-14deg) rotateX(5deg) rotateZ(1.5deg);transform-origin:0 0}
    .tela img{display:block;width:100%;border-radius:${p.pRaio}px;
      box-shadow:0 ${p.sombra}px ${p.sombra * 2}px rgba(0,0,0,.65),0 0 0 ${p.chipBorda}px rgba(255,255,255,.10),0 0 ${p.sombra * 3}px rgba(77,163,255,.18)}
  </style></head><body><div class="cartao"><div class="grade"></div>
    <div class="esq">
      <div class="marca"><div class="icone"><img src="${icone}" alt=""></div><div class="nome">Consulta <span>Estoque</span></div></div>
      <div class="frase">Consulta de <b>preço e estoque</b> para o balcão,<br><b>somente leitura</b>, para o Windows.</div>
      <div class="chips">${chips}</div>
    </div>
    <div class="tela"><img src="${captura}" alt=""></div>
  </div></body></html>`;
};

const CHIPS = ['Somente leitura', 'Leitor de código de barras', 'Quiosque em tela cheia', 'Windows 7 ao 11'];
const FORMATOS = [
  ['banner.png', 2560, 800, {
    raio: 56, borda: 2, grade: 64, esqX: 130, gap: 40, icone: 156, blur: 40, nome: 136,
    fraseTopo: 40, frase: 48, chipsTopo: 48, chipGap: 16, chipsMax: 1400, chip: 25, chipPadV: 14, chipPadH: 28,
    chipBorda: 2, pX: 1590, pY: 80, pL: 1020, persp: 2600, pRaio: 30, sombra: 50, chips: CHIPS,
  }],
  ['social-preview.png', 1280, 640, {
    raio: 0, borda: 0, grade: 40, esqX: 56, gap: 20, icone: 76, blur: 22, nome: 66,
    fraseTopo: 30, frase: 29, chipsTopo: 32, chipGap: 10, chipsMax: 700, chip: 18, chipPadV: 9, chipPadH: 18,
    chipBorda: 1, pX: 800, pY: 90, pL: 540, persp: 1500, pRaio: 16, sombra: 26, chips: CHIPS,
  }],
];

(async () => {
  const icone = dataUri(ICONE);
  const captura = dataUri(CAPTURA);
  fs.mkdirSync(SAIDA, { recursive: true });
  fs.copyFileSync(ICONE, path.join(SAIDA, 'icon.png'));
  console.log('docs/branding/icon.png');
  const navegador = await chromium.launch();
  try {
    const pagina = await navegador.newPage({ deviceScaleFactor: 1 });
    for (const [nome, largura, altura, ajustes] of FORMATOS) {
      await pagina.setViewportSize({ width: largura, height: altura });
      await pagina.setContent(paginaMarca(largura, altura, ajustes, icone, captura));
      await pagina.screenshot({ path: path.join(SAIDA, nome), omitBackground: true });
      console.log(`docs/branding/${nome}`);
    }
  } finally {
    await navegador.close();
  }
})().catch((erro) => {
  console.error('Falha ao gerar a marca:', erro);
  process.exit(1);
});
