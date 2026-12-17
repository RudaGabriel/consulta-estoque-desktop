"use strict";
/**
 * main.js
 * @version 1.7.0
 * @author Ruda Gabriel
 * @description Processo principal do Consulta Estoque (Electron): janela em
 *              modo quiosque, senha do administrador, módulo de persistência
 *              (vigia), opções do Windows, pasta de dados, ponte com a tela
 *              (IPC) e o motor do estoque.
 *
 * Opções de linha de comando:
 *   --demo        abre com produtos de exemplo (sem banco), para conhecer a tela;
 *   --sem-gpu     desliga a aceleração gráfica (PCs antigos com tela preta/piscando).
 * Variáveis de ambiente:
 *   CONSULTA_DESKTOP_DADOS   troca a pasta de dados (config, log, cache);
 *   CONSULTA_SEM_QUIOSQUE=1  janela comum (desenvolvimento e testes automáticos).
 *
 * @changelog
 *   (Histórico completo das versões: CHANGELOG.md no repositório.)
 *   1.7.0 — Log de leitura compacto (leituras.log) e diagnóstico de leitura: o administrador
 *           copia o diagnóstico ou o envia ao GitHub (copia o texto e abre a página de novo
 *           relato do projeto no navegador; nada é enviado automaticamente). Registros com no
 *           máximo 7 dias (só a instância principal poda); as leituras pendentes são gravadas
 *           antes de app.exit() e no fim da sessão do Windows.
 *           Instaladores baixados há mais de 7 dias saem da pasta temporária (limpeza.js).
 */

const { app, BrowserWindow, ipcMain, dialog, shell, screen, powerSaveBlocker, clipboard } = require("electron");
const fs = require("fs");
const os = require("os");
const path = require("path");
const cp = require("child_process");
const Config = require("./src/config.js");
const { criarRegistro } = require("./src/registro.js");
const Leituras = require("./src/leituras.js");
const Diagnostico = require("./src/diagnostico.js");
const Limpeza = require("./src/limpeza.js");
const { criarMotor } = require("./src/motor.js");
const FB = require("./src/firebird.js");
const InstalarFirebird = require("./src/instalar-firebird.js");
const Localizar = require("./src/localizar-banco.js");
const { dentroDaPasta } = require("./src/caminhos.js");
const Autoexcluir = require("./src/autoexcluir.js");
const Atualizacoes = require("./src/atualizacoes.js");
const pacote = require("./package.json");

const VERSAO = pacote.version;
const VARIANTE = pacote.variante || "desenvolvimento";
const DEMO = process.argv.includes("--demo") || process.env.CONSULTA_DEMO === "1";
const QUIOSQUE = process.env.CONSULTA_SEM_QUIOSQUE !== "1";
// Vigia e "iniciar com o Windows" só no aplicativo instalado/portátil de verdade.
const PODE_PERSISTIR = app.isPackaged && !DEMO && process.platform === "win32";
const EXE_APP = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
const PORTATIL = !!process.env.PORTABLE_EXECUTABLE_FILE;
const DESBLOQUEIO_MS = 5 * 60000;

// ── Pasta de dados ───────────────────────────────────────────────────────────
// Versão portátil: os dados ficam ao lado do .exe (se der para gravar lá).
function escolherPastaDados() {
    if (process.env.CONSULTA_DESKTOP_DADOS) return path.resolve(process.env.CONSULTA_DESKTOP_DADOS);
    if (DEMO) return path.join(os.tmpdir(), "ConsultaEstoque-demo");
    const portatil = process.env.PORTABLE_EXECUTABLE_DIR;
    if (portatil) {
        const p = path.join(portatil, "ConsultaEstoque-dados");
        try { fs.mkdirSync(p, { recursive: true }); fs.accessSync(p, fs.constants.W_OK); return p; } catch (_) {}
    }
    return app.getPath("userData");
}
const PASTA_DADOS = escolherPastaDados();
try { fs.mkdirSync(PASTA_DADOS, { recursive: true }); } catch (_) {}
// Preferências da tela (filtros etc.) na mesma pasta — a versão portátil leva tudo junto.
try { app.setPath("userData", PASTA_DADOS); } catch (_) {}
const ARQ_CONFIG = path.join(PASTA_DADOS, "config.json");
const ARQ = {
    appPid: path.join(PASTA_DADOS, "app.pid"),
    vigiaPid: path.join(PASTA_DADOS, "vigia.pid"),
    saida: path.join(PASTA_DADOS, "saida-autorizada"),
    reiniciando: path.join(PASTA_DADOS, "reiniciando"),
    vigia: path.join(PASTA_DADOS, "vigia.js")
};
// A trava vem antes dos registros: só a instância principal poda os arquivos de registro (a segunda
// cópia do aplicativo sai logo e nunca mexe neles).
const INSTANCIA_PRINCIPAL = app.requestSingleInstanceLock();
const reg = criarRegistro(PASTA_DADOS, { console: !app.isPackaged, podar: INSTANCIA_PRINCIPAL });
const leituras = Leituras.criarLeituras(PASTA_DADOS);
// app.exit() e o fim da sessão do Windows não passam por "before-quit": quem sai assim grava antes
// as leituras que ainda esperam o intervalo de gravação (no máximo 8 s).
const salvarLeituras = () => { try { leituras.gravar(); } catch (_) {} };

// Configuração lida ANTES do "ready" (aceleração gráfica só pode ser desligada aqui).
const lido = Config.carregar(ARQ_CONFIG);
if (lido.aviso) reg.aviso(lido.aviso);

// Abertura segura: "partida-pendente" é criado ao abrir e apagado quando a tela
// aparece. Se ele ainda existe, a abertura anterior caiu antes de mostrar a tela
// (típico de placa de vídeo/driver antigo: "GPU process isn't usable") — esta
// abertura vem sem aceleração gráfica. Só a instância principal mexe no arquivo.
const ARQ_PARTIDA = path.join(PASTA_DADOS, "partida-pendente");
let partidaAnteriorFalhou = false;
if (INSTANCIA_PRINCIPAL) {
    // PID gravado já (o vigia vê o aplicativo vivo sem esperar a janela) e o aviso de reinício cumprido.
    try { fs.writeFileSync(ARQ.appPid, String(process.pid)); } catch (_) {}
    try { fs.unlinkSync(ARQ.reiniciando); } catch (_) {}
    partidaAnteriorFalhou = fs.existsSync(ARQ_PARTIDA);
    try { fs.writeFileSync(ARQ_PARTIDA, String(Date.now())); } catch (_) {}
}
const SEM_GPU = process.argv.includes("--sem-gpu") || !lido.cfg.aceleracaoGrafica || partidaAnteriorFalhou;
if (SEM_GPU) app.disableHardwareAcceleration();
if (partidaAnteriorFalhou) reg.aviso("A abertura anterior não chegou a mostrar a tela (falha da placa de vídeo?) — abrindo sem aceleração gráfica.");
const partidaConcluida = () => { try { fs.unlinkSync(ARQ_PARTIDA); } catch (_) {} };

process.on("uncaughtException", e => reg.erro("Erro inesperado: " + (e && e.stack || e)));
process.on("unhandledRejection", e => reg.erro("Promessa rejeitada sem tratamento: " + (e && e.stack || e)));

// ── Instância única ──────────────────────────────────────────────────────────
if (!INSTANCIA_PRINCIPAL) {
    // Já existe um aberto: ele recebe o aviso ("second-instance") e vem para a frente.
    // Esta cópia sai imediatamente, sem abrir janela nem ocupar memória.
    app.exit(0);
} else {
    let janela = null;
    let motor = null;
    let encerrando = false;
    let saidaAutorizada = false;      // fechar só com a senha (ou desligando o Windows)
    let manutencao = false;           // quiosque suspenso temporariamente pelo administrador
    let desbloqueadoAte = 0;
    let errosSenha = 0;
    let esperaSenhaAte = 0;
    let bloqueadorDescanso = null;
    let ultimoReinicioDiario = "";
    let dialogoAberto = false;        // janela do Windows (salvar arquivo, permissão) aberta: não roubar o foco
    let instalandoFirebird = null;    // Promise da instalação em andamento (uma por vez)

    const enviar = (canal, dado) => {
        if (janela && !janela.isDestroyed() && !janela.webContents.isDestroyed()) {
            try { janela.webContents.send(canal, dado); } catch (_) {}
        }
    };
    // Status agrupado (no máximo ~8 por segundo para a tela).
    let statusPendente = null, statusTimer = null;
    const enviarStatus = s => {
        statusPendente = s;
        if (statusTimer) return;
        statusTimer = setTimeout(() => { statusTimer = null; enviar("estoque:status", statusPendente); }, 120);
    };

    app.on("child-process-gone", (_e, d) => {
        if (d && d.type === "GPU") reg.aviso("O processo de vídeo (GPU) caiu (" + d.reason + ", código " + d.exitCode + "). Se a tela ficar preta ou o aplicativo fechar, desmarque Aceleração gráfica.");
    });

    app.on("second-instance", () => {
        if (!janela) return;
        if (janela.isMinimized()) janela.restore();
        janela.show();
        janela.focus();
    });

    // ── Administrador ────────────────────────────────────────────────────────
    const temSenha = () => !!(motor && motor.config().senhaAdmin);
    // Sem senha definida (primeira execução) tudo fica liberado até ela ser criada.
    const desbloqueado = () => !temSenha() || Date.now() < desbloqueadoAte;
    const renovar = () => { if (temSenha() && Date.now() < desbloqueadoAte) desbloqueadoAte = Date.now() + DESBLOQUEIO_MS; };
    const exigirAdmin = () => {
        if (!desbloqueado()) { const e = new Error("Esta ação exige a senha do administrador."); e.precisaSenha = true; throw e; }
        renovar();
    };
    const estadoAdmin = () => ({ temSenha: temSenha(), desbloqueado: desbloqueado(), manutencao, quiosque: QUIOSQUE, podePersistir: PODE_PERSISTIR });

    async function conferirSenha(senha) {
        if (!temSenha()) return true;
        const espera = esperaSenhaAte - Date.now();
        if (espera > 0) return { espera: Math.ceil(espera / 1000) };
        const ok = Config.conferirSenha(String(senha == null ? "" : senha), motor.config().senhaAdmin);
        if (ok) { errosSenha = 0; return true; }
        errosSenha++;
        // Espera crescente: 1, 2, 4, 8... até 60 s (impede tentar senhas em sequência).
        esperaSenhaAte = Date.now() + Math.min(60000, 1000 * Math.pow(2, errosSenha - 1));
        reg.aviso("Senha do administrador incorreta (" + errosSenha + "ª tentativa seguida).");
        return false;
    }

    // ── Vigia (persistência) ─────────────────────────────────────────────────
    const pidVivo = pid => { if (!(pid > 0)) return false; try { process.kill(pid, 0); return true; } catch (e) { return !!(e && e.code === "EPERM"); } };
    const lerPid = arq => { try { return parseInt(fs.readFileSync(arq, "utf8"), 10) || 0; } catch (_) { return 0; } };

    // ── Atualizações do aplicativo ───────────────────────────────────────────
    // Verificar e mudar a frequência é livre (área pública); baixar e instalar exige a senha.
    // A verificação só registra o resultado: nada aparece na tela principal além de uma
    // marca discreta ao lado da versão. Sem internet, o aplicativo segue normalmente.
    const ARQ_ATUALIZACAO = path.join(PASTA_DADOS, "atualizacoes.json");
    const atualizacao = { verificadoEm: 0, versaoNova: null, arquivo: null, erro: null, verificando: false, baixando: false, progresso: null, tentativaEm: 0 };
    try {
        const salvo = JSON.parse(fs.readFileSync(ARQ_ATUALIZACAO, "utf8"));
        atualizacao.verificadoEm = Number(salvo.verificadoEm) || 0;
        if (salvo.arquivo && Atualizacoes.compararVersoes(salvo.versaoNova, VERSAO) > 0) { atualizacao.versaoNova = String(salvo.versaoNova); atualizacao.arquivo = salvo.arquivo; }
    } catch (_) {}
    const alvoAtualizacao = () => ({ legado: /^legado/i.test(VARIANTE), arch: process.arch, portatil: PORTATIL });
    // Baixar e instalar só no aplicativo empacotado do Windows (nunca no modo demonstração).
    const podeInstalarAtualizacao = () => process.platform === "win32" && app.isPackaged && !DEMO && /^(legado|moderno)/i.test(VARIANTE);
    const estadoAtualizacao = () => ({
        versaoAtual: VERSAO, frequencia: motor ? motor.config().atualizacoesFrequencia : "semanal",
        verificadoEm: atualizacao.verificadoEm, versaoNova: atualizacao.versaoNova, erro: atualizacao.erro,
        verificando: atualizacao.verificando, baixando: atualizacao.baixando, progresso: atualizacao.progresso,
        podeInstalar: podeInstalarAtualizacao(), portatil: PORTATIL
    });
    const emitirAtualizacao = () => enviar("atualizacoes:estado", estadoAtualizacao());
    async function verificarAtualizacao(motivo) {
        if (atualizacao.verificando || atualizacao.baixando) return;
        atualizacao.verificando = true;
        atualizacao.tentativaEm = Date.now();
        emitirAtualizacao();
        try {
            let r;
            // Modo demonstração: nunca usa a rede (resultado simulado só para conhecer a tela).
            if (DEMO) r = { ok: true, versaoNova: process.env.CONSULTA_ATUALIZACAO_SIMULADA || null, arquivo: null };
            else r = await Atualizacoes.verificar({ versaoAtual: VERSAO, alvo: alvoAtualizacao() });
            if (r.ok) {
                atualizacao.verificadoEm = Date.now();
                atualizacao.versaoNova = r.versaoNova || null;
                atualizacao.arquivo = r.arquivo || null;
                atualizacao.erro = null;
                try { Config.gravarAtomico(ARQ_ATUALIZACAO, JSON.stringify({ verificadoEm: atualizacao.verificadoEm, versaoNova: atualizacao.versaoNova, arquivo: atualizacao.arquivo })); } catch (_) {}
                reg.info("Atualizações (" + motivo + "): " + (r.versaoNova ? "versão " + r.versaoNova + " disponível." : "esta é a versão mais recente (" + VERSAO + ")."));
            } else {
                atualizacao.erro = r.erro || "Não foi possível verificar.";
                reg.aviso("Atualizações (" + motivo + "): " + atualizacao.erro + " Nova tentativa automática mais tarde.");
            }
        } catch (e) {
            atualizacao.erro = "Não foi possível verificar: " + (e && e.message || e);
            reg.aviso("Atualizações (" + motivo + "): " + atualizacao.erro);
        } finally {
            atualizacao.verificando = false;
            emitirAtualizacao();
        }
    }
    /** Verificação automática: no máximo uma tentativa por hora, conforme a frequência escolhida. */
    function conferirAgendaAtualizacao() {
        if (!motor) return;
        const freq = motor.config().atualizacoesFrequencia;
        if (Date.now() - atualizacao.tentativaEm < 55 * 60000) return;
        if (Atualizacoes.verificacaoDevida(freq, atualizacao.verificadoEm)) verificarAtualizacao("verificação automática " + freq).catch(() => {});
    }

    function garantirVigia(cfg) {
        if (!PODE_PERSISTIR || !cfg.persistente) return;
        try {
            if (pidVivo(lerPid(ARQ.vigiaPid))) return;
            try { fs.unlinkSync(ARQ.saida); } catch (_) {}
            // Cópia fora do pacote (app.asar): o vigia roda como Node puro.
            const fonte = fs.readFileSync(path.join(__dirname, "src", "vigia.js"));
            let atual = null;
            try { atual = fs.readFileSync(ARQ.vigia); } catch (_) {}
            if (!atual || !atual.equals(fonte)) fs.writeFileSync(ARQ.vigia, fonte);
            const filho = cp.spawn(process.execPath, [ARQ.vigia, "--dados", PASTA_DADOS, "--exe", EXE_APP, "--args", "[]"], {
                detached: true, stdio: "ignore", windowsHide: true,
                env: Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: "1" })
            });
            filho.on("error", e => reg.erro("Falha ao iniciar o vigia: " + e.message));
            filho.unref();
            reg.info("Persistência ligada: vigia iniciado (reabre o aplicativo se for fechado sem a senha).");
        } catch (e) { reg.erro("Falha ao iniciar o vigia: " + e.message); }
    }

    /** Saída com a senha: avisa o vigia e encerra de verdade. */
    function sairAutorizado(motivo) {
        reg.info("Saída autorizada pelo administrador" + (motivo ? " (" + motivo + ")" : "") + ".");
        try { if (pidVivo(lerPid(ARQ.vigiaPid))) fs.writeFileSync(ARQ.saida, String(Date.now())); } catch (_) {}
        saidaAutorizada = true;
        setTimeout(() => app.quit(), 50);
    }

    /** Reinício (diário, aceleração gráfica): o vigia vê o novo PID e segue vigiando. */
    function reiniciarApp(motivo) {
        reg.info("Reiniciando o aplicativo (" + motivo + ").");
        saidaAutorizada = true;
        // O vigia espera o aplicativo novo em vez de abrir outro por cima.
        try { fs.writeFileSync(ARQ.reiniciando, String(Date.now())); } catch (_) {}
        try { app.relaunch(process.env.PORTABLE_EXECUTABLE_FILE ? { execPath: EXE_APP, args: [] } : undefined); } catch (_) {}
        setTimeout(() => { salvarLeituras(); app.exit(0); }, 50);
    }

    // ── Opções do Windows e da janela ────────────────────────────────────────
    const aplicarInicioComWindows = cfg => {
        if (!PODE_PERSISTIR) return;
        try { app.setLoginItemSettings({ openAtLogin: !!cfg.iniciarComWindows, path: EXE_APP, args: [] }); }
        catch (e) { reg.aviso("Não foi possível ajustar a inicialização com o Windows: " + e.message); }
    };
    const aplicarDescanso = cfg => {
        const quer = !!cfg.impedirDescanso && !manutencao;
        try {
            if (quer && bloqueadorDescanso == null) bloqueadorDescanso = powerSaveBlocker.start("prevent-display-sleep");
            if (!quer && bloqueadorDescanso != null) { powerSaveBlocker.stop(bloqueadorDescanso); bloqueadorDescanso = null; }
        } catch (_) {}
    };
    const telaEscolhida = cfg => {
        const telas = screen.getAllDisplays();
        return telas[cfg.monitor] || screen.getPrimaryDisplay();
    };
    const aplicarJanela = cfg => {
        if (!janela || janela.isDestroyed()) return;
        const quiosque = QUIOSQUE && !manutencao;
        try { janela.setAlwaysOnTop(quiosque && !!cfg.sempreNoTopo, "screen-saver"); } catch (_) {}
        try { janela.setSkipTaskbar(quiosque && !!cfg.ocultarBarraTarefas); } catch (_) {}
        try {
            if (quiosque) {
                const b = telaEscolhida(cfg).bounds;
                const atual = janela.getBounds();
                if (atual.x < b.x || atual.x >= b.x + b.width || atual.y < b.y || atual.y >= b.y + b.height) janela.setBounds(b);
                if (!janela.isKiosk()) janela.setKiosk(true);
                if (!janela.isFullScreen()) janela.setFullScreen(true);
            } else if (janela.isKiosk()) {
                janela.setKiosk(false);
                janela.setFullScreen(false);
                const a = telaEscolhida(cfg).workArea;
                janela.setBounds({ x: a.x + 40, y: a.y + 40, width: Math.max(800, a.width - 80), height: Math.max(560, a.height - 80) });
            }
        } catch (_) {}
        try { janela.webContents.setZoomFactor(cfg.zoom || 1); } catch (_) {}
        aplicarDescanso(cfg);
    };

    function criarJanela() {
        const cfg = motor.config();
        const tela = telaEscolhida(cfg);
        const escuro = cfg.tema === "escuro";
        janela = new BrowserWindow({
            x: tela.bounds.x, y: tela.bounds.y,
            width: QUIOSQUE ? tela.bounds.width : 1180, height: QUIOSQUE ? tela.bounds.height : 760,
            minWidth: 640, minHeight: 460,
            show: false,
            fullscreen: QUIOSQUE,
            kiosk: QUIOSQUE,
            // Já nasce fora da barra de tarefas (sem aparecer e sumir depois).
            skipTaskbar: QUIOSQUE && !!cfg.ocultarBarraTarefas,
            backgroundColor: escuro ? "#0f1419" : "#f4f6f8",
            title: "Consulta Estoque",
            autoHideMenuBar: true,
            icon: path.join(__dirname, "build", "icone.png"),
            webPreferences: {
                preload: path.join(__dirname, "preload.js"),
                contextIsolation: true,
                nodeIntegration: false,
                sandbox: true,
                spellcheck: false,
                devTools: !app.isPackaged || process.argv.includes("--devtools")
            }
        });
        janela.setMenu(null);
        janela.once("ready-to-show", () => {
            janela.show(); janela.focus(); aplicarJanela(motor.config());
            // Teclado direto na tela (o campo de busca recebe o foco dela).
            try { janela.webContents.focus(); } catch (_) {}
            // A tela apareceu e ficou de pé: a abertura deu certo.
            setTimeout(partidaConcluida, 8000);
        });
        // Nunca navega para fora da tela do aplicativo nem abre janelas novas.
        janela.webContents.on("will-navigate", e => e.preventDefault());
        janela.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
        janela.webContents.on("render-process-gone", (_e, det) => {
            reg.erro("A tela parou (" + (det && det.reason) + ") — recarregando.");
            if (!encerrando) setTimeout(() => { try { janela.reload(); } catch (_) {} }, 1000);
        });
        janela.webContents.on("before-input-event", (e, input) => {
            if (input.type !== "keyDown") return;
            const k = String(input.key || "");
            // Tela cheia não sai pelo teclado; Ctrl+W/Ctrl+R não fecham nem recarregam.
            if (k === "F11" || ((input.control || input.meta) && /^[wr]$/i.test(k))) { e.preventDefault(); return; }
            if (input.alt && k === "F4") { e.preventDefault(); return; }
            // Ctrl+Shift+Q: pedido de saída (a tela pede a senha).
            if ((input.control || input.meta) && input.shift && /^q$/i.test(k)) { e.preventDefault(); enviar("admin:pedir-saida", null); return; }
            if (k === "F12" && (!app.isPackaged || process.argv.includes("--devtools"))) janela.webContents.toggleDevTools();
        });
        // Quiosque: fechar, minimizar e sair da tela cheia são desfeitos.
        janela.on("close", e => {
            if (saidaAutorizada || encerrando || !QUIOSQUE) return;
            e.preventDefault();
            reg.aviso("Tentativa de fechar a janela ignorada (use Sair do aplicativo, com a senha).");
            enviar("admin:pedir-saida", null);
        });
        janela.on("minimize", () => { if (QUIOSQUE && !manutencao) setTimeout(() => { try { janela.restore(); janela.focus(); } catch (_) {} }, 200); });
        janela.on("leave-full-screen", () => { if (QUIOSQUE && !manutencao) setTimeout(() => aplicarJanela(motor.config()), 200); });
        janela.on("blur", () => {
            const cfg = motor.config();
            if (!QUIOSQUE || manutencao || !cfg.manterFoco || dialogoAberto) return;
            setTimeout(() => {
                try { if (janela && !janela.isDestroyed() && !janela.isFocused() && !manutencao && !dialogoAberto) { janela.show(); janela.moveTop(); janela.focus(); } } catch (_) {}
            }, 1500);
        });
        // Desligar/reiniciar/sair do Windows nunca é bloqueado.
        janela.on("query-session-end", () => { saidaAutorizada = true; });
        janela.on("session-end", () => { saidaAutorizada = true; salvarLeituras(); });
        janela.on("closed", () => { janela = null; });
        janela.loadFile(path.join(__dirname, "ui", "index.html")).catch(e => reg.erro("Falha ao abrir a tela: " + e.message));
    }

    // ── IPC (só aceita pedidos da própria tela) ──────────────────────────────
    const deTela = e => {
        try { return !!(e && e.senderFrame && /^file:\/\//i.test(e.senderFrame.url)); } catch (_) { return false; }
    };
    const tratar = (canal, f) => ipcMain.handle(canal, async (e, arg) => {
        if (!deTela(e)) throw new Error("origem não permitida");
        try { return await f(arg, e); }
        catch (err) {
            if (err && err.precisaSenha) return { ok: false, precisaSenha: true, mensagem: err.message };
            reg.erro("Falha em " + canal + ": " + (err && err.message || err));
            return { ok: false, mensagem: String(err && err.message || err) };
        }
    });
    const objeto = v => v && typeof v === "object" ? v : {};
    /** Configuração para a tela: nunca o hash da senha; a senha do Firebird só desbloqueado. */
    const configParaTela = () => {
        const c = motor.config();
        delete c.senhaAdmin;
        if (!desbloqueado()) c.fbPass = null;
        return c;
    };

    function registrarIpc() {
        tratar("estoque:pesquisar", p => motor.pesquisar(objeto(p)));
        tratar("estoque:item", p => motor.item(objeto(p)));
        tratar("estoque:status", () => motor.status());
        tratar("estoque:atualizar", () => motor.atualizarAgora());
        tratar("estoque:procurar", () => { exigirAdmin(); return motor.procurarAgora(); });
        tratar("estoque:cancelar-copia", () => { exigirAdmin(); return motor.cancelarCopia(); });
        tratar("estoque:csv", async p => {
            exigirAdmin();
            const r = motor.exportarCsv(objeto(p));
            if (!r) return { ok: false, mensagem: "Estoque ainda não carregado." };
            const d = new Date(), z = n => String(n).padStart(2, "0");
            // A janela "Salvar" do Windows precisa aparecer por cima do quiosque.
            dialogoAberto = true;
            try { janela.setAlwaysOnTop(false); } catch (_) {}
            let escolha;
            try {
                escolha = await dialog.showSaveDialog(janela, {
                    title: "Exportar a lista",
                    defaultPath: path.join(app.getPath("documents"), "estoque-" + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + "-" + z(d.getHours()) + z(d.getMinutes()) + ".csv"),
                    filters: [{ name: "Planilha CSV", extensions: ["csv"] }]
                });
            } finally {
                dialogoAberto = false;
                aplicarJanela(motor.config());
            }
            if (escolha.canceled || !escolha.filePath) return { ok: false, cancelado: true };
            await fs.promises.writeFile(escolha.filePath, r.texto, "utf8");
            reg.info("Lista exportada: " + escolha.filePath + " (" + r.linhas + " itens).");
            return { ok: true, linhas: r.linhas, arquivo: escolha.filePath };
        });
        tratar("config:ler", () => configParaTela());
        tratar("config:salvar", c => {
            const parcial = Object.assign({}, objeto(c));
            delete parcial.senhaAdmin;
            delete parcial.configInicial; // só pela configuração inicial (senão a tela pública poderia reabri-la)
            if (parcial.fbPass == null) delete parcial.fbPass; // tela bloqueada não recebe a senha do Firebird
            const antes = motor.config();
            if (Config.sensiveisAlteradas(antes, parcial).length) exigirAdmin();
            const cfg = motor.salvarConfig(parcial);
            aplicarJanela(cfg);
            if (antes.iniciarComWindows !== cfg.iniciarComWindows) aplicarInicioComWindows(cfg);
            if (!antes.persistente && cfg.persistente) garantirVigia(cfg);
            if (antes.persistente && !cfg.persistente) reg.info("Persistência desligada pelo administrador (o vigia é encerrado automaticamente).");
            return { ok: true, cfg: configParaTela(), reiniciar: antes.aceleracaoGrafica !== cfg.aceleracaoGrafica };
        });
        tratar("admin:estado", () => estadoAdmin());
        tratar("admin:desbloquear", async senha => {
            const r = await conferirSenha(senha);
            if (r && r.espera) return { ok: false, mensagem: "Aguarde " + r.espera + " s para tentar novamente." };
            if (!r) return { ok: false, mensagem: "Senha incorreta." };
            desbloqueadoAte = Date.now() + DESBLOQUEIO_MS;
            return { ok: true, estado: estadoAdmin() };
        });
        tratar("admin:bloquear", () => { desbloqueadoAte = 0; return estadoAdmin(); });
        tratar("admin:definir-senha", async p => {
            const d = objeto(p);
            const nova = String(d.nova == null ? "" : d.nova);
            if (nova.length < 4 || nova.length > 64) return { ok: false, mensagem: "A senha precisa ter de 4 a 64 caracteres." };
            if (temSenha() && !desbloqueado()) {
                const r = await conferirSenha(d.atual);
                if (!r || r.espera) return { ok: false, mensagem: r && r.espera ? "Aguarde " + r.espera + " s." : "Senha atual incorreta." };
            }
            motor.definirSenhaAdmin(Config.gerarHashSenha(nova));
            desbloqueadoAte = Date.now() + DESBLOQUEIO_MS;
            return { ok: true, estado: estadoAdmin() };
        });
        tratar("admin:remover-senha", () => {
            exigirAdmin();
            motor.definirSenhaAdmin("");
            desbloqueadoAte = 0;
            reg.info("Senha do administrador removida: todas as configurações ficam livres.");
            return { ok: true, estado: estadoAdmin() };
        });
        // Primeira abertura: nome da loja (opcional). Depois de feita, só com a senha.
        tratar("app:configuracao-inicial", p => {
            const c = motor.config();
            if (c.configInicial) exigirAdmin();
            const d = objeto(p);
            motor.salvarConfig({ nomeLoja: String(d.nomeLoja == null ? "" : d.nomeLoja).trim().slice(0, 60), configInicial: true });
            return { ok: true, cfg: configParaTela() };
        });
        tratar("admin:manutencao", ligar => {
            exigirAdmin();
            manutencao = !!ligar;
            reg.info(manutencao ? "Modo manutenção ligado pelo administrador (quiosque suspenso)." : "Modo manutenção desligado (quiosque de volta).");
            aplicarJanela(motor.config());
            return estadoAdmin();
        });
        tratar("app:sair", async senha => {
            if (!desbloqueado()) {
                const r = await conferirSenha(senha);
                if (r && r.espera) return { ok: false, mensagem: "Aguarde " + r.espera + " s para tentar novamente." };
                if (!r) return { ok: false, mensagem: "Senha incorreta." };
            }
            sairAutorizado("Sair do aplicativo");
            return { ok: true };
        });
        tratar("app:log", () => reg.ultimas());
        // ── Log de leitura e diagnóstico (copiar é livre, como o log; enviar ao GitHub exige a senha) ──
        const coletarDiagnostico = () => {
            const cfg = motor.config();
            return Diagnostico.montarDiagnostico({
                app: {
                    versao: VERSAO, variante: VARIANTE, sistema: os.type() + " " + os.release() + " (" + process.arch + ")",
                    electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node,
                    demo: DEMO, portatil: PORTATIL && process.platform === "win32" && !DEMO, quiosque: QUIOSQUE
                },
                config: cfg, status: motor.status(), leitura: motor.resumoLeitura(),
                leituras: leituras.ultimas(40), resumoLeituras: leituras.resumo(), log: reg.ultimas(), agora: new Date(),
                segredos: [cfg.fbPass]
            });
        };
        tratar("app:leituras", () => leituras.ultimas(60));
        tratar("app:copiar-diagnostico", () => {
            const texto = coletarDiagnostico();
            clipboard.writeText(texto);
            reg.info("Diagnóstico de leitura copiado (" + texto.length + " caracteres).");
            return { ok: true, caracteres: texto.length };
        });
        tratar("app:enviar-diagnostico", async () => {
            exigirAdmin();
            const texto = coletarDiagnostico();
            const issue = Diagnostico.montarIssue({ versao: VERSAO, variante: VARIANTE });
            clipboard.writeText(texto);
            reg.info("Diagnóstico de leitura copiado (" + texto.length + " caracteres); abrindo a página de novo relato (issue) do projeto.");
            if (DEMO) return { ok: true, copiado: true, demonstracao: true };
            // O navegador precisa aparecer por cima do quiosque; o foco permanente volta quando a janela
            // do aplicativo for ativada novamente (ou em 15 minutos).
            dialogoAberto = true;
            try { janela.setAlwaysOnTop(false); } catch (_) {}
            const restaurar = () => { if (!dialogoAberto) return; dialogoAberto = false; aplicarJanela(motor.config()); };
            try { await shell.openExternal(issue.url); }
            catch (e) {
                restaurar();
                return { ok: false, copiado: true, mensagem: "O diagnóstico foi copiado, mas não foi possível abrir o navegador: " + (e && e.message || e) };
            }
            try { janela.once("blur", () => { try { janela.once("focus", () => setTimeout(restaurar, 500)); } catch (_) {} }); } catch (_) {}
            setTimeout(restaurar, 15 * 60000).unref();
            return { ok: true, copiado: true };
        });
        tratar("app:info", () => ({
            versao: VERSAO, variante: VARIANTE, demo: DEMO,
            electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node,
            sistema: os.type() + " " + os.release() + " (" + process.arch + ")",
            pastaDados: PASTA_DADOS, arquivoLog: reg.arquivo,
            monitores: screen.getAllDisplays().map((t, i) => ({ i, nome: "Monitor " + (i + 1) + " (" + t.size.width + "×" + t.size.height + ")" + (t.id === screen.getPrimaryDisplay().id ? " — principal" : "") })),
            vigiaAtivo: pidVivo(lerPid(ARQ.vigiaPid)),
            portatil: PORTATIL && process.platform === "win32" && !DEMO
        }));
        // ── Atualizações (área pública; baixar e instalar exige a senha) ──
        tratar("atualizacoes:estado", () => estadoAtualizacao());
        tratar("atualizacoes:verificar", async () => {
            // Tela pública: no máximo uma verificação manual por minuto.
            if (Date.now() - atualizacao.tentativaEm < 60000 || atualizacao.verificando) return { ok: false, mensagem: "Uma verificação acabou de ser feita. Aguarde um minuto para verificar novamente.", estado: estadoAtualizacao() };
            await verificarAtualizacao("verificação manual");
            return { ok: true, estado: estadoAtualizacao() };
        });
        tratar("atualizacoes:instalar", async p => {
            exigirAdmin();
            // Silenciosa (padrão): sem janelas, reabre o aplicativo; detalhada: o instalador com as etapas.
            const modo = objeto(p).modo === "detalhado" ? "detalhado" : "silencioso";
            if (!podeInstalarAtualizacao()) return { ok: false, mensagem: "A instalação de atualizações só funciona no aplicativo instalado ou portátil do Windows (não no modo demonstração)." };
            if (!atualizacao.versaoNova || !atualizacao.arquivo) return { ok: false, mensagem: "Não há versão nova para instalar. Clique em Verificar agora." };
            if (atualizacao.baixando) return { ok: false, mensagem: "A atualização já está sendo baixada." };
            const dirPortatil = path.resolve(process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(EXE_APP));
            // Portátil: a versão nova fica ao lado da atual (a pasta de dados vai junto).
            const pasta = PORTATIL ? dirPortatil : path.join(os.tmpdir(), "ConsultaEstoque-atualizacao");
            if (PORTATIL) {
                try { const t = path.join(pasta, ".teste-gravacao"); fs.writeFileSync(t, "x"); fs.unlinkSync(t); }
                catch (_) { return { ok: false, mensagem: "A pasta da versão portátil não permite gravação (" + pasta + "). Copie o aplicativo para uma pasta com permissão de gravação e tente novamente." }; }
            }
            if (/["%]/.test(pasta) || /["%]/.test(EXE_APP)) return { ok: false, mensagem: "A pasta do aplicativo ou de destino tem caracteres não suportados (\" ou %): " + pasta };
            try { motor.salvarConfig({ atualizacoesModo: modo }); } catch (_) {}
            atualizacao.baixando = true; atualizacao.progresso = { baixados: 0, total: 0 }; atualizacao.erro = null;
            emitirAtualizacao();
            let ultimoAviso = 0;
            let arquivo;
            try {
                arquivo = await Atualizacoes.baixarAtualizacao({
                    arquivo: atualizacao.arquivo, pasta,
                    progresso: (baixados, total) => {
                        atualizacao.progresso = { baixados, total };
                        if (Date.now() - ultimoAviso > 500) { ultimoAviso = Date.now(); emitirAtualizacao(); }
                    }
                });
            } catch (e) {
                atualizacao.baixando = false; atualizacao.progresso = null;
                atualizacao.erro = "Falha no download: " + (e && e.message || e);
                reg.erro("Atualização: " + atualizacao.erro);
                emitirAtualizacao();
                return { ok: false, mensagem: atualizacao.erro };
            }
            // Aplica a atualização uns segundos depois de este aplicativo fechar (instância única; o
            // instalador substitui os arquivos com o aplicativo fechado) e abre o aplicativo de volta.
            try {
                const linha = Atualizacoes.comandoAtualizacao({ arquivo, exeApp: EXE_APP, modo, portatil: PORTATIL });
                const filho = cp.spawn(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", linha],
                    { detached: true, stdio: "ignore", windowsHide: true, windowsVerbatimArguments: true, cwd: os.tmpdir() });
                await new Promise((ok, falha) => {
                    const t = setTimeout(ok, 5000);
                    filho.once("spawn", () => { clearTimeout(t); ok(); });
                    filho.once("error", e => { clearTimeout(t); falha(e); });
                });
                filho.unref();
            } catch (e) {
                atualizacao.baixando = false; atualizacao.progresso = null;
                atualizacao.erro = "Não foi possível abrir a atualização: " + (e && e.message || e) + ". O arquivo está em " + arquivo + ".";
                reg.erro("Atualização: " + atualizacao.erro);
                emitirAtualizacao();
                return { ok: false, mensagem: atualizacao.erro };
            }
            reg.info("Atualização para a versão " + atualizacao.versaoNova + " baixada e conferida (SHA-256): " + arquivo + ". Fechando o aplicativo para atualizar (" +
                (PORTATIL ? "versão portátil" : modo === "detalhado" ? "instalador com todos os detalhes" : "instalação silenciosa, com reabertura automática") + ").");
            // Saída autorizada: o vigia termina e não reabre a versão antiga no meio da atualização.
            try { if (pidVivo(lerPid(ARQ.vigiaPid))) fs.writeFileSync(ARQ.saida, String(Date.now())); } catch (_) {}
            saidaAutorizada = true;
            setTimeout(() => { salvarLeituras(); app.exit(0); }, 800);
            return { ok: true };
        });
        // Versão portátil: apaga a si mesma e todos os rastros (a instalada sai pelo desinstalador do Windows).
        tratar("app:autoexcluir", async () => {
            exigirAdmin();
            if (!PORTATIL || process.platform !== "win32" || DEMO) return { ok: false, mensagem: "A autoexclusão existe somente na versão portátil. A versão instalada é removida em Configurações do Windows → Aplicativos (o desinstalador também apaga os dados)." };
            const dirPortatil = path.resolve(process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(EXE_APP));
            const alvos = [path.resolve(EXE_APP)];
            // Pasta de dados: só a da própria versão portátil (ao lado do .exe), nunca a de uma versão instalada.
            if (dentroDaPasta(dirPortatil, PASTA_DADOS)) alvos.push(path.resolve(PASTA_DADOS));
            alvos.push(path.join(process.env.ProgramData || "C:\\ProgramData", "ConsultaEstoqueDesktop"));
            alvos.push(path.join(os.tmpdir(), "ConsultaEstoque-firebird"));
            // Espera o aplicativo, o lançador do portátil (que segura o .exe enquanto limpa a pasta temporária) e o vigia.
            const pids = [process.pid];
            if (process.ppid > 0) pids.push(process.ppid);
            const vigia = lerPid(ARQ.vigiaPid);
            if (pidVivo(vigia)) pids.push(vigia);
            // Ajudante próprio (Node, como o vigia) copiado para a pasta temporária: sem PowerShell,
            // que o antivírus costuma barrar quando vem de um programa sem assinatura.
            const script = path.join(os.tmpdir(), "consulta-estoque-autoexcluir-" + process.pid + ".js");
            const dados = { pids, alvos, pastaLancador: Autoexcluir.pastaDoLancador(process.execPath), nomeExe: path.basename(process.execPath), apagarScript: true };
            try {
                fs.writeFileSync(script, fs.readFileSync(path.join(__dirname, "src", "autoexcluir.js")));
                const filho = cp.spawn(process.execPath, [script, Buffer.from(JSON.stringify(dados), "utf8").toString("base64")], {
                    detached: true, stdio: "ignore", windowsHide: true, cwd: os.tmpdir(),
                    env: Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: "1" })
                });
                // Só fecha depois de ver o ajudante de pé (senão nada seria apagado).
                await new Promise((ok, falha) => {
                    const t = setTimeout(ok, 5000);
                    filho.once("spawn", () => { clearTimeout(t); ok(); });
                    filho.once("error", e => { clearTimeout(t); falha(e); });
                });
                filho.unref();
            } catch (e) {
                try { fs.unlinkSync(script); } catch (_) {}
                reg.erro("Autoexclusão: não foi possível iniciar a remoção: " + (e && e.message || e));
                return { ok: false, mensagem: "Não foi possível iniciar a remoção: " + (e && e.message || e) + ". Feche o aplicativo e apague o arquivo .exe e a pasta \"ConsultaEstoque-dados\" à mão." };
            }
            // Ajudante de pé: o vigia termina (senão reabriria o aplicativo) e o Windows deixa de abri-lo.
            if (pidVivo(vigia)) { try { fs.writeFileSync(ARQ.saida, String(Date.now())); } catch (_) {} }
            try { app.setLoginItemSettings({ openAtLogin: false, path: EXE_APP, args: [] }); } catch (_) {}
            reg.info("Autoexclusão da versão portátil pedida pelo administrador: " + alvos.join(" | "));
            saidaAutorizada = true;
            setTimeout(() => { salvarLeituras(); app.exit(0); }, 600);
            return { ok: true };
        });
        tratar("app:abrir-pasta", () => { exigirAdmin(); return shell.openPath(PASTA_DADOS); });
        tratar("janela:zoom", v => {
            const z = Config.validarValor("zoom", v);
            if (janela) janela.webContents.setZoomFactor(z);
            motor.salvarConfig({ zoom: z });
            return z;
        });
        tratar("app:reiniciar", () => { exigirAdmin(); reiniciarApp("pedido do administrador"); return true; });

        // ── Firebird deste computador ──
        tratar("firebird:estado", async () => {
            const suportado = process.platform === "win32" && !DEMO;
            const base = { suportado, perguntar: !!motor.config().perguntarFirebird, instalando: !!instalandoFirebird };
            const versoes = motor.status().firebird || {};
            if (!suportado) return Object.assign(base, { instalado: true, ligado: false, versoes });
            return Object.assign(base, await motor.firebirdLocal(), { versoes: motor.status().firebird || versoes });
        });
        tratar("copia:adiar-agenda", () => {
            // Só registra "Decidir mais tarde" da agenda da Cópia do banco (não muda a cópia): não precisa da senha.
            motor.salvarConfig({ copiaAgendaAdiada: true });
            reg.info("Agenda da Cópia do banco: decisão adiada (pode ser definida em Configurações → Consulta).");
            return { ok: true };
        });
        tratar("firebird:nao-perguntar", () => {
            // Só desliga a pergunta (não abre nada nem muda o banco): não precisa da senha.
            motor.salvarConfig({ perguntarFirebird: false });
            reg.info("Pergunta sobre instalar o Firebird desligada.");
            return { ok: true };
        });
        tratar("firebird:instalar", async p => {
            exigirAdmin();
            if (process.platform !== "win32" || DEMO) return { ok: false, mensagem: "A instalação automática do Firebird só funciona no aplicativo instalado no Windows." };
            if (instalandoFirebird) return instalandoFirebird;
            const trocar = !!objeto(p).trocar;
            const fbs = motor.status().firebird || {};
            let desinstalador = null;
            if (trocar) {
                // O Firebird daqui não pode estar servindo o banco em uso (este computador seria o servidor).
                const cfg = motor.config();
                const host = String(cfg.fbHost || "127.0.0.1").trim().toLowerCase();
                if (Localizar.ehLocal(host) || Localizar.identidadesDestaMaquina().has(host))
                    return { ok: false, mensagem: "O banco em uso está neste computador: trocar o Firebird daqui pararia o sistema que usa esse banco. Troque à mão, com o sistema fechado." };
                if (!fbs.localMaisAntiga) return { ok: false, mensagem: "O Firebird deste computador já é compatível com o do servidor — nada a trocar." };
                desinstalador = InstalarFirebird.acharDesinstalador(fbs.gbak);
                if (!desinstalador) return { ok: false, mensagem: "Não achei o desinstalador do Firebird " + fbs.local + " deste computador. Desinstale-o pelo Painel de Controle e use \"Instalar o Firebird\"." };
            }
            reg.info((trocar ? "Troca do Firebird " + fbs.local + " deste computador pelo " + fbs.servidor : "Instalação do Firebird " + (fbs.servidor || "3.0")) + " pedida pelo administrador.");
            // A pergunta de permissão do Windows (UAC) precisa aparecer por cima do quiosque.
            dialogoAberto = true;
            try { janela.setAlwaysOnTop(false); } catch (_) {}
            instalandoFirebird = InstalarFirebird.instalar({
                portaAberta: FB.portaAberta,
                versao: fbs.servidor || null,
                desinstalador,
                etapa: t => { reg.info("Firebird: " + t); enviar("firebird:etapa", t); }
            }).then(r => {
                if (r.ok) reg.info("Firebird: " + r.mensagem); else reg.aviso("Firebird: " + r.mensagem);
                if (r.ok) motor.redetectarFirebird();
                return r;
            }).finally(() => {
                instalandoFirebird = null;
                dialogoAberto = false;
                aplicarJanela(motor.config());
            });
            return instalandoFirebird;
        });

        // ── Outros .FDB (quando não há SMALL.FDB em lugar nenhum) ──
        tratar("banco:outros", () => { exigirAdmin(); return motor.outrosFdb(); });
        tratar("banco:usar", p => { exigirAdmin(); return motor.usarBanco(objeto(p)); });
    }

    // ── Início ───────────────────────────────────────────────────────────────
    app.whenReady().then(async () => {
        reg.info("Consulta Estoque " + VERSAO + " (" + VARIANTE + ") iniciado — Electron " + process.versions.electron +
            ", " + os.type() + " " + os.release() + " " + process.arch + (DEMO ? " — MODO DEMONSTRAÇÃO" : "") +
            (SEM_GPU ? " — sem aceleração gráfica" : "") +
            (QUIOSQUE ? " — quiosque" : "") + ". Dados em " + PASTA_DADOS);
        let dep = {};
        if (DEMO) {
            const demo = require("./src/demo.js");
            Config.salvar(ARQ_CONFIG, Config.mesclar(Config.carregar(ARQ_CONFIG).cfg, { fbHost: "127.0.0.1", fdbPath: "DEMO", fbHostFixo: true }));
            dep = {
                Firebird: FB.blindar(demo.criarFbFalso({ "127.0.0.1|DEMO": demo.bancoDemo() }), 2),
                localizarGbak: async () => "", portaAberta: async () => false
            };
        }
        motor = criarMotor(Object.assign({
            pastaDados: PASTA_DADOS, arquivoConfig: ARQ_CONFIG, log: reg, leituras, versaoApp: VERSAO + " (" + VARIANTE + ")",
            aoStatus: enviarStatus,
            aoDadosNovos: info => enviar("estoque:dados-novos", info)
        }, dep));
        reg.aoEscrever(linha => enviar("app:log-linha", linha));
        registrarIpc();
        criarJanela();
        const cfg = motor.config();
        aplicarInicioComWindows(cfg);
        garantirVigia(cfg);
        // Atualizações: primeira verificação 2 minutos depois de abrir (não concorre com a
        // primeira leitura do estoque); depois, conferência de hora em hora.
        setTimeout(conferirAgendaAtualizacao, 120000).unref();
        setInterval(conferirAgendaAtualizacao, 60 * 60000).unref();
        // Instaladores baixados há mais de 7 dias (atualizações e Firebird) saem da pasta temporária:
        // 5 minutos depois de abrir (longe da primeira leitura do estoque) e a cada 24 horas.
        if (!DEMO) {
            const limparInstaladores = () => {
                let n = 0, bytes = 0;
                for (const nome of ["ConsultaEstoque-atualizacao", "ConsultaEstoque-firebird"]) {
                    const r = Limpeza.limparPastaAntiga(path.join(os.tmpdir(), nome));
                    n += r.removidos; bytes += r.bytes;
                }
                if (n) reg.info("Limpeza: " + n + " instalador(es) baixado(s) há mais de " + Limpeza.RETENCAO_DIAS + " dias apagado(s) da pasta temporária (" + Math.round(bytes / 1048576) + " MB liberados).");
            };
            setTimeout(limparInstaladores, 5 * 60000).unref();
            setInterval(limparInstaladores, 24 * 3600000).unref();
        }
        // Reinício diário (memória limpa em PCs fracos): confere a cada 20 s.
        setInterval(() => {
            const c = motor.config();
            if (!c.reiniciarDiario) return;
            const d = new Date(), p = n => String(n).padStart(2, "0");
            const agora = p(d.getHours()) + ":" + p(d.getMinutes());
            const hoje = d.toDateString();
            if (agora === c.reiniciarDiario && ultimoReinicioDiario !== hoje && process.uptime() > 120) {
                ultimoReinicioDiario = hoje;
                reiniciarApp("reinício diário às " + c.reiniciarDiario);
            }
        }, 20000).unref();
        await motor.iniciar();
    }).catch(e => {
        reg.erro("Falha ao iniciar: " + (e && e.stack || e));
        dialog.showErrorBox("Consulta Estoque", "Falha ao iniciar: " + (e && e.message || e));
        salvarLeituras();
        app.exit(1);
    });

    app.on("window-all-closed", () => {
        // Quiosque: a janela não pode sumir sem a senha — se sumir, volta.
        if (QUIOSQUE && !saidaAutorizada && !encerrando) {
            reg.aviso("A janela foi fechada sem a senha — reabrindo.");
            setTimeout(() => { try { if (!janela) criarJanela(); } catch (e) { reg.erro("Falha ao reabrir a janela: " + e.message); } }, 500);
            return;
        }
        app.quit();
    });
    app.on("before-quit", e => {
        // Quiosque: só sai com a senha (ou com o Windows desligando).
        if (QUIOSQUE && !saidaAutorizada) { e.preventDefault(); return; }
        encerrando = true;
        try { if (motor) motor.encerrar(); } catch (_) {}
        try { leituras.encerrar(); } catch (_) {}
        try { if (lerPid(ARQ.appPid) === process.pid) fs.unlinkSync(ARQ.appPid); } catch (_) {}
        partidaConcluida();
        reg.info("Consulta Estoque encerrado.");
    });
}
