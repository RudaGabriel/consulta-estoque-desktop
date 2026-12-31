/**
 * app.js — Consulta Estoque (tela)
 * @version 1.11.0
 * @author Ruda Gabriel
 * @description Tela de consulta de preço e estoque, com suporte a leitores de
 *              código de barras USB/Bluetooth em modo teclado (que "digitam" o
 *              código e enviam Enter): o campo de busca fica sempre em foco, o texto é
 *              selecionado depois de cada leitura (a próxima substitui a
 *              anterior) e o produto lido abre num cartão de preço grande.
 *              Compatível com o Chromium 108 (versão para Windows 7/8).
 * @changelog
 *   (Histórico completo das versões: CHANGELOG.md no repositório.)
 *   1.11.0 — A leitura do código de barras apaga automaticamente o que estava escrito na busca
 *            (reconhecida pela velocidade das teclas); a digitação normal não é afetada.
 */
(function () {
    "use strict";
    var api = window.consulta;
    var $ = function (id) { return document.getElementById(id); };
    var q = $("q");
    var DIACRITICOS = new RegExp("[" + String.fromCharCode(0x300) + "-" + String.fromCharCode(0x36f) + "]", "g");
    var moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
    var numero = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
    var numero2 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    var estado = {
        seq: 0, pagina: 1, paginas: 1, total: 0, itens: [], ultimaQ: "",
        status: null, cfg: null, info: null, cartao: null, cartaoSeq: 0, timerCartao: null,
        painel: false, aba: "modo", debounce: null, logAberto: false,
        iniciando: true, semSmallVisto: 0, firebird: null
    };
    var FOCO_MS = 30000;

    // ── Utilidades ───────────────────────────────────────────────────────────
    var esc = function (s) {
        return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
        });
    };
    var norm = function (s) { return String(s == null ? "" : s).normalize("NFD").replace(DIACRITICOS, "").toUpperCase(); };
    var fmtPreco = function (v) { return typeof v === "number" && isFinite(v) ? moeda.format(v) : "—"; };
    var fmtQtd = function (v) { return typeof v === "number" && isFinite(v) ? numero.format(v) : "—"; };
    var classeQtd = function (v) { return typeof v !== "number" ? "" : v > 0 ? "qtd-pos" : v < 0 ? "qtd-neg" : "qtd-zero"; };
    var fmtData = function (ms) {
        if (!ms) return "";
        var d = new Date(ms), p = function (n) { return String(n).padStart(2, "0"); };
        return p(d.getDate()) + "/" + p(d.getMonth() + 1) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
    };
    /** "45 s", "3 min", "1 h 20 min". */
    var fmtDuracao = function (ms) {
        var s = Math.max(0, Math.round(ms / 1000));
        if (s < 60) return s + " s";
        var m = Math.round(s / 60);
        if (m < 60) return m + " min";
        return Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : "");
    };
    var guardar = function (k, v) { try { localStorage.setItem("consulta." + k, JSON.stringify(v)); } catch (_) {} };
    var ler = function (k, padrao) { try { var v = localStorage.getItem("consulta." + k); return v == null ? padrao : JSON.parse(v); } catch (_) { return padrao; } };

    /** Destaca os termos buscados (sem acento, sem maiúsculas) mantendo o texto original. */
    function marcar(texto, termos) {
        var t = String(texto == null ? "" : texto);
        if (!termos.length || !t) return esc(t);
        var mapa = [], n = "";
        for (var i = 0; i < t.length; i++) { var c = norm(t[i]); for (var k = 0; k < c.length; k++) mapa.push(i); n += c; }
        var marcas = new Array(t.length + 1).fill(0);
        termos.forEach(function (termo) {
            if (!termo) return;
            var pos = n.indexOf(termo);
            while (pos >= 0) {
                var ini = mapa[pos], fim = mapa[Math.min(pos + termo.length - 1, mapa.length - 1)] + 1;
                for (var j = ini; j < fim; j++) marcas[j] = 1;
                pos = n.indexOf(termo, pos + termo.length);
            }
        });
        var out = "", aberto = false;
        for (var x = 0; x < t.length; x++) {
            if (marcas[x] && !aberto) { out += "<mark>"; aberto = true; }
            if (!marcas[x] && aberto) { out += "</mark>"; aberto = false; }
            out += esc(t[x]);
        }
        return out + (aberto ? "</mark>" : "");
    }
    // Filtros de preço (">50", "<49,90") não são destacados; "RAÇÃO*10KG" destaca as duas partes.
    var RE_PRECO_TELA = /(^|\s)[<>]=?\s*(?:R\$\s*)?[\d.,]+(?=\s|$)/gi;
    var termosDe = function (texto) {
        return String(texto || "").replace(RE_PRECO_TELA, " ").replace(/"/g, " ").split(/\s+/)
            .filter(function (x) { return x && x[0] !== "-"; })
            .reduce(function (a, x) { return a.concat(x.split("*")); }, [])
            .map(norm).filter(Boolean).slice(0, 8);
    };

    function toast(msg, ms) {
        var t = $("toast");
        t.textContent = msg;
        t.hidden = false;
        clearTimeout(toast.timer);
        toast.timer = setTimeout(function () { t.hidden = true; }, ms || 3000);
    }

    // Bipe (Web Audio): agudo curto = achou; dois graves = não achou.
    var audio = null;
    function bipe(tipo, volume) {
        if (volume == null && (!estado.cfg || !estado.cfg.som)) return;
        var vol = volume != null ? volume : Number(estado.cfg.volumeSom);
        if (!(vol > 0)) vol = 100;
        var pico = Math.max(0.02, Math.min(1, vol / 100)) * 0.9;
        try {
            audio = audio || new (window.AudioContext || window.webkitAudioContext)();
            if (audio.state === "suspended" && audio.resume) audio.resume();
            var tocar = function (freq, ini, dur) {
                // Onda quadrada: bem mais audível que a senoidal no mesmo volume.
                var o = audio.createOscillator(), g = audio.createGain();
                o.type = "square"; o.frequency.value = freq;
                g.gain.setValueAtTime(0.0001, audio.currentTime + ini);
                g.gain.exponentialRampToValueAtTime(pico, audio.currentTime + ini + 0.01);
                g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + ini + dur);
                o.connect(g); g.connect(audio.destination);
                o.start(audio.currentTime + ini); o.stop(audio.currentTime + ini + dur + 0.02);
            };
            if (tipo === "erro") { tocar(330, 0, 0.18); tocar(250, 0.22, 0.24); } else tocar(1500, 0, 0.16);
        } catch (_) {}
    }

    // ── Foco: o campo de busca está sempre pronto para o leitor ─────────────
    var algoAberto = function () { return estado.painel || estado.modal; };
    function focarBusca(selecionar) {
        if (algoAberto()) return;
        // Voltando de outro lugar: seleciona, para a próxima leitura substituir o texto.
        if (document.activeElement !== q) { q.focus(); q.select(); }
        else if (selecionar) q.select();
    }
    // ── Leitor de código de barras: a leitura substitui o que estava na busca ──
    // O leitor "digita" muito mais depressa que uma pessoa. Ao reconhecer a sequência rápida, o campo
    // fica só com o que o leitor enviou. O horário usado é o da tecla (timeStamp), que não muda se o
    // computador estiver ocupado ao processá-la.
    var LEITOR_MEDIA_MS = 50;       // média máxima entre as teclas para reconhecer o leitor
    var LEITOR_PAUSA_MS = 150;      // pausa que separa uma sequência da seguinte
    var LEITOR_TRAVADA_MS = 300;    // pausa tolerada quando a sequência já é claramente do leitor
    var LEITOR_MINIMO = 6;          // tamanho que já identifica o leitor durante a leitura
    var LEITOR_MINIMO_ENTER = 2;    // sequência rápida encerrada por Enter (ou Tab): códigos curtos
    var LEITOR_MINIMO_PARADA = 3;   // sequência sem Enter nem Tab, conferida quando o leitor para
    var LEITOR_MEDIA_PARADA_MS = 35;
    var LEITOR_PARADA_MS = 160;     // antes da busca automática (220 ms)
    var leitura = { texto: "", inicio: 0, quando: 0, timer: null };
    function zerarLeitura() { leitura.texto = ""; clearTimeout(leitura.timer); }
    // A média (e não cada intervalo) decide: uma pausa isolada do leitor não corta o começo do código.
    function ehDoLeitor(minimo, mediaMaxima) {
        var n = leitura.texto.length;
        return n >= minimo && (leitura.quando - leitura.inicio) / (n - 1) <= (mediaMaxima || LEITOR_MEDIA_MS);
    }
    function usarSoALeitura() {
        if (q.value === leitura.texto) return;
        q.value = leitura.texto;
        $("bLimpar").hidden = !q.value;
    }
    function acompanharLeitor(e) {
        var k = e.key;
        if (k === "Shift" || k === "CapsLock" || k === "AltGraph" || k === "NumLock") return;   // o leitor usa nas letras
        var pausaMaxima = ehDoLeitor(LEITOR_MINIMO_ENTER) ? LEITOR_TRAVADA_MS : LEITOR_PAUSA_MS;
        var seguida = !!leitura.texto && e.timeStamp - leitura.quando <= pausaMaxima;
        var encerra = k === "Enter" || (k === "Tab" && !e.shiftKey && !!(estado.cfg && estado.cfg.tabComoEnter));
        if (encerra) {
            // Aqui o intervalo até o Enter também entra na média: pesa nos códigos de 2 ou 3 caracteres.
            var n = leitura.texto.length;
            if (seguida && n >= LEITOR_MINIMO_ENTER && (e.timeStamp - leitura.inicio) / n <= LEITOR_MEDIA_MS) usarSoALeitura();
            zerarLeitura();
            return;
        }
        // AltGr chega como Ctrl+Alt: é caractere, não atalho.
        var atalho = (e.ctrlKey || e.metaKey || e.altKey) && !(e.getModifierState && e.getModifierState("AltGraph"));
        if (k.length !== 1 || atalho || e.repeat || e.isComposing) { zerarLeitura(); return; }
        if (!seguida) leitura.inicio = e.timeStamp;
        leitura.texto = seguida ? leitura.texto + k : k;
        leitura.quando = e.timeStamp;
        // Leitor que não envia Enter nem Tab: confere quando a sequência para.
        clearTimeout(leitura.timer);
        leitura.timer = setTimeout(function () {
            if (document.activeElement !== q || !ehDoLeitor(LEITOR_MINIMO_PARADA, LEITOR_MEDIA_PARADA_MS)) return;
            usarSoALeitura();
        }, LEITOR_PARADA_MS);
    }

    var ehCampoDeTexto = function (el) {
        return !!el && (el.tagName === "TEXTAREA" || el.tagName === "SELECT" || (el.tagName === "INPUT" && !/^(checkbox|radio|range|button)$/i.test(el.type)) || el.isContentEditable);
    };
    q.addEventListener("blur", function () {
        setTimeout(function () {
            var a = document.activeElement;
            if (algoAberto() || ehCampoDeTexto(a) || (a && a.tagName === "SUMMARY")) return;
            focarBusca(false);
        }, 120);
    });
    window.addEventListener("focus", function () { focarBusca(false); });
    // Foco perdido na tela principal (num filtro, num detalhe do cartão...): 30 s
    // depois da última ação ele volta para a busca — e confere novamente a cada 30 s.
    function agendarFoco() {
        clearTimeout(estado.timerFoco);
        estado.timerFoco = setTimeout(function () {
            if (!algoAberto() && document.activeElement !== q) focarBusca(true);
            talvezPerguntarOutros();
            agendarFoco();
        }, FOCO_MS);
    }

    // ── Busca ────────────────────────────────────────────────────────────────
    function parametros(pagina, enter) {
        return {
            q: q.value, estoque: $("fEst").value, ordem: $("fOrd").value,
            contem: $("fCon").checked, ativos: $("fAtv").checked,
            pagina: pagina || 1, limite: estado.cfg ? estado.cfg.limitePagina : 100, enter: !!enter
        };
    }

    async function buscar(pagina, enter) {
        var meu = ++estado.seq;
        var p = parametros(pagina, enter);
        var r;
        try { r = await api.pesquisar(p); } catch (e) { r = { ok: false, mensagem: String(e && e.message || e) }; }
        if (meu !== estado.seq) return; // chegou fora de ordem: descarta
        if (!r || r.ok === false) {
            if (r && r.semDados) { mostrarVazio(); limparTabela(); }
            else toast("Falha na busca: " + (r && r.mensagem || "erro desconhecido"));
            return;
        }
        $("vazio").hidden = true;
        estado.pagina = r.pagina;
        estado.paginas = r.paginas;
        estado.total = r.total;
        estado.ultimaQ = p.q;
        estado.itens = p.pagina > 1 ? estado.itens.concat(r.itens) : r.itens;
        desenharTabela(p.pagina > 1 ? r.itens : null, termosDe(p.q));
        desenharContador(r);
        if (enter) {
            if (r.abrir) { abrirCartao(r.abrir); bipe("ok"); }
            else if (r.total === 0 && String(p.q).trim()) { cartaoNaoAchou(p.q); bipe("erro"); }
            else if (r.total > 0) fecharCartao(false);
            focarBusca(true); // a próxima leitura substitui o código anterior
        }
    }

    function limparTabela() { $("corpo").innerHTML = ""; $("bMais").hidden = true; $("res").textContent = ""; }

    function linhaHtml(it, idx, termos) {
        var bar = it.barras || "";
        if (it.referencia && it.referencia !== bar) bar += (bar ? " / " : "") + it.referencia;
        return '<tr data-idx="' + idx + '"' + (it.ativo === false ? ' class="inat"' : "") + ">" +
            '<td class="cod">' + marcar(it.codigo, termos) + "</td>" +
            "<td>" + marcar(it.descricao, termos) + (it.ativo === false ? '<span class="etq">inativo</span>' : "") + "</td>" +
            '<td class="bar">' + marcar(bar, termos) + "</td>" +
            '<td class="num ' + classeQtd(it.qtd) + '">' + fmtQtd(it.qtd) + "</td>" +
            "<td>" + esc(it.unidade || "") + "</td>" +
            '<td class="num preco">' + fmtPreco(it.preco) + "</td>" +
            '<td class="num cust">' + fmtPreco(it.custo) + "</td></tr>";
    }

    function desenharTabela(novos, termos) {
        var corpo = $("corpo");
        if (novos) {
            var base = estado.itens.length - novos.length;
            corpo.insertAdjacentHTML("beforeend", novos.map(function (it, k) { return linhaHtml(it, base + k, termos); }).join(""));
        } else {
            corpo.innerHTML = estado.itens.map(function (it, k) { return linhaHtml(it, k, termos); }).join("");
            $("principal").scrollTop = 0;
        }
        var restam = estado.total - estado.itens.length;
        $("bMais").hidden = restam <= 0;
        $("bMais").textContent = "Carregar mais (" + restam.toLocaleString("pt-BR") + " restantes)";
    }

    function desenharContador(r) {
        var partes = [];
        partes.push(r.q || estado.ultimaQ ? "mostrando " + estado.itens.length.toLocaleString("pt-BR") + " de " + r.total.toLocaleString("pt-BR") + " encontrados"
            : r.total.toLocaleString("pt-BR") + " itens");
        partes.push(r.totalItens.toLocaleString("pt-BR") + " itens no estoque");
        $("res").textContent = partes.join(" · ");
    }

    // ── Cartão de preço ──────────────────────────────────────────────────────
    function preencherCartao(it, aoVivo) {
        var c = $("cartao");
        c.classList.remove("nao-achou");
        $("cCod").textContent = "Código " + (it.codigo != null ? it.codigo : "—");
        $("cDesc").textContent = it.descricao || "(sem descrição)";
        // Preço grande no estilo de etiqueta: "R$" pequeno no alto, o número enorme.
        if (typeof it.preco === "number" && isFinite(it.preco)) {
            $("cPreco").innerHTML = '<span class="moeda">R$</span><span class="valor">' + esc(numero2.format(it.preco)) + "</span>";
        } else $("cPreco").textContent = "Sem preço";
        var cq = $("cQtd");
        cq.textContent = fmtQtd(it.qtd);
        cq.className = classeQtd(it.qtd);
        $("cQtdBox").hidden = typeof it.qtd !== "number";
        var un = String(it.unidade == null ? "" : it.unidade).trim();
        $("cUn").textContent = un;
        $("cUnBox").hidden = !un;
        var bar = String(it.barras || it.referencia || "").trim();
        $("cBar").textContent = bar;
        $("cBarBox").hidden = !bar;
        var mostraCusto = !!(estado.cfg && estado.cfg.mostrarCusto) && typeof it.custo === "number";
        $("cCustoBox").hidden = !mostraCusto;
        $("cCusto").textContent = fmtPreco(it.custo);
        // Mínimo só quando preenchido de verdade (acima de zero).
        $("cMinBox").hidden = !(typeof it.qtdMin === "number" && it.qtdMin > 0);
        $("cMin").textContent = fmtQtd(it.qtdMin);
        var selo = $("cSelo");
        selo.hidden = !(aoVivo || it.ativo === false);
        selo.className = "selo " + (it.ativo === false ? "inativo" : "vivo");
        selo.textContent = it.ativo === false ? "Inativo" : "Ao vivo";
        c.hidden = false;
    }

    async function abrirCartao(it) {
        estado.cartao = it;
        var meu = ++estado.cartaoSeq;
        preencherCartao(it, false);
        $("cAviso").hidden = true;
        $("cCampos").innerHTML = "";
        marcarLinha(it);
        agendarFecharCartao();
        var det;
        try { det = await api.item({ i: it.i, versao: it.versao, codigo: it.codigo }); } catch (_) { det = null; }
        if (meu !== estado.cartaoSeq || !det) return;
        if (det.ok === false) { $("cAviso").textContent = det.mensagem || "Detalhes indisponíveis."; $("cAviso").hidden = false; return; }
        if (det.resumo) { estado.cartao = det.resumo; preencherCartao(det.resumo, !!det.aoVivo); atualizarLinha(det.resumo); }
        var avisos = [];
        if (it.foraDoFiltro) avisos.push("Este produto não aparece na lista por causa dos filtros escolhidos.");
        if (det.avisoAoVivo) avisos.push(det.avisoAoVivo);
        if (avisos.length) { $("cAviso").textContent = avisos.join(" "); $("cAviso").hidden = false; }
        // Só os campos com algum valor preenchido.
        $("cCampos").innerHTML = (det.campos || []).filter(function (c) {
            return c.valor != null && String(c.valor).trim() !== "";
        }).map(function (c) {
            var v = c.valor;
            if (c.tipo === "TIMESTAMP" || c.tipo === "DATE") { var d = new Date(v); v = isNaN(d.getTime()) ? v : d.toLocaleString("pt-BR"); }
            return "<dt>" + esc(c.nome) + "</dt><dd>" + esc(v) + "</dd>";
        }).join("");
    }

    function cartaoNaoAchou(texto) {
        estado.cartao = null;
        estado.cartaoSeq++;
        var c = $("cartao");
        c.classList.add("nao-achou");
        $("cCod").textContent = "Código lido: " + String(texto).trim();
        $("cDesc").textContent = "Produto não encontrado";
        $("cPreco").textContent = "Confira o código ou procure pelo nome.";
        ["cQtdBox", "cUnBox", "cBarBox"].forEach(function (id) { $(id).hidden = true; });
        $("cCustoBox").hidden = true; $("cMinBox").hidden = true; $("cSelo").hidden = true;
        $("cAviso").hidden = true; $("cCampos").innerHTML = "";
        c.hidden = false;
        agendarFecharCartao();
    }

    function fecharCartao(limparBusca) {
        clearTimeout(estado.timerCartao);
        estado.cartaoSeq++;
        estado.cartao = null;
        $("cartao").hidden = true;
        $("cMais").open = false;
        marcarLinha(null);
        if (limparBusca && q.value) { q.value = ""; $("bLimpar").hidden = true; buscar(1); }
    }

    // A limpeza automática (inatividade) cuida de fechar o cartão; ler um produto conta como atividade.
    function agendarFecharCartao() { reiniciarInatividade(); }

    function marcarLinha(it) {
        var linhas = $("corpo").querySelectorAll("tr.sel");
        for (var i = 0; i < linhas.length; i++) linhas[i].classList.remove("sel");
        if (!it) return;
        for (var k = 0; k < estado.itens.length; k++) {
            if (estado.itens[k].i === it.i && estado.itens[k].versao === it.versao) {
                var tr = $("corpo").querySelector('tr[data-idx="' + k + '"]');
                if (tr) tr.classList.add("sel");
                break;
            }
        }
    }
    function atualizarLinha(it) {
        for (var k = 0; k < estado.itens.length; k++) {
            var x = estado.itens[k];
            if (x.codigo === it.codigo && x.versao === it.versao) {
                estado.itens[k] = it;
                var tr = $("corpo").querySelector('tr[data-idx="' + k + '"]');
                if (tr) { tr.outerHTML = linhaHtml(it, k, termosDe(estado.ultimaQ)); marcarLinha(it); }
                break;
            }
        }
    }

    // ── Situação (topo) e tela vazia ─────────────────────────────────────────
    var NOMES_METODO = { gbak: "cópia do banco", instantaneo: "instantâneo", direto: "leitura direta" };
    function desenharStatus(s) {
        if (!s) return;
        estado.status = s;
        // "Abaixo do mínimo" só quando o banco tem estoque mínimo preenchido (senão seria igual a nada).
        var op = $("opAbaixo");
        if (op) op.hidden = !s.temMinimo;
        if (op && !s.temMinimo && s.itens && $("fEst").value === "abaixo") { $("fEst").value = "todos"; guardar("fEst", "todos"); buscar(1); }
        var ponto = $("estadoPonto"), txt = $("estadoTexto");
        var partes = [];
        var classe = "ok";
        if (s.procurando) { classe = "girando"; partes.push("Procurando o banco..."); }
        else if (s.ocupado && !s.itens) { classe = "girando"; partes.push(s.mensagem || "Carregando..."); }
        else if (s.estado === "erro") { classe = "ruim"; partes.push("Sem conexão com o banco"); }
        else if (s.itens) {
            if (s.erro) classe = "alerta";
            if (s.ocupado) classe = "girando";
            partes.push((s.dadosDoDisco && s.erro ? "Dados salvos de " : "Atualizado em ") + fmtData(s.carregadoEm));
            partes.push(s.itens.toLocaleString("pt-BR") + " itens");
            if (s.metodoEfetivo) partes.push(NOMES_METODO[s.metodoEfetivo] || s.metodoEfetivo);
            if (s.ocupado) partes.push("atualizando...");
        } else { classe = "girando"; partes.push(s.mensagem || "Iniciando..."); }
        ponto.className = "ponto " + classe;
        txt.textContent = partes.join(" · ");
        $("estado").title = (s.mensagem || "") + (s.erro ? "\n" + s.erro : "") + (s.fonte ? "\nBanco: " + s.fonte.host + ":" + s.fonte.caminho : "");
        var aviso = $("aviso");
        if (s.erro && s.itens) { aviso.className = "aviso alerta"; aviso.textContent = "Mostrando o estoque de " + fmtData(s.carregadoEm) + ". " + s.erro; aviso.hidden = false; }
        else aviso.hidden = true;
        $("bCancelarCopia").hidden = !(s.copia && s.copia.emAndamento);
        $("bAtualizar").disabled = !!s.ocupado && !s.copia.emAndamento;
        if (!s.itens) mostrarVazio();
        if (estado.painel && estado.aba === "banco") desenharInfoBanco();
        $("bOutrosFdb").hidden = !s.buscaSemSmall;
        desenharAndamento();
        talvezPerguntarOutros();
        talvezOferecerTroca();
    }

    // ── Andamento da atualização (barra abaixo do topo) ──────────────────────
    // Cópia gbak: porcentagem e tempo que falta pela duração da última cópia.
    // Sem histórico (primeira cópia) ou leitura instantânea: barra indeterminada.
    function desenharAndamento() {
        var s = estado.status || {};
        var c = s.copia || {};
        var leitura = !!(s.ocupado && s.ocupadoDesde && s.modo !== "direto");
        var box = $("andamento"), barra = $("andamentoBarra");
        if (!c.emAndamento && !leitura) {
            box.hidden = true;
            if (estado.timerAndamento) { clearInterval(estado.timerAndamento); estado.timerAndamento = null; }
            return;
        }
        var agora = Date.now(), pct = null, texto;
        if (c.emAndamento) {
            var dec = Math.max(0, agora - (c.inicioEm || agora));
            var etapa = c.etapa === "restauracao" ? "restaurando a cópia neste computador" : "copiando o banco do servidor";
            if (c.estimativaMs > 0) {
                var falta = c.estimativaMs - dec;
                pct = Math.min(99, Math.max(1, Math.round(100 * dec / c.estimativaMs)));
                texto = "Cópia do banco: " + etapa + " · " + pct + "% · " + (falta > 0 ? "faltam cerca de " + fmtDuracao(falta) : "quase pronta (mais demorada que a última)");
            } else texto = "Cópia do banco: " + etapa + " · " + fmtDuracao(dec) + " (primeira cópia, ainda sem estimativa)";
        } else {
            texto = (s.mensagem || "Atualizando o estoque...") + " · " + fmtDuracao(agora - s.ocupadoDesde);
        }
        barra.classList.toggle("indeterminada", pct == null);
        barra.style.width = pct == null ? "" : pct + "%";
        $("andamentoTexto").textContent = texto;
        box.hidden = false;
        if (!estado.timerAndamento) estado.timerAndamento = setInterval(desenharAndamento, 1000);
    }

    function mostrarVazio() {
        var s = estado.status || {};
        var v = $("vazio");
        var carregando = !s.erro && s.estado !== "erro";
        v.classList.toggle("carregando", carregando);
        $("vazioTitulo").textContent = carregando ? (s.procurando ? "Procurando o banco de dados..." : "Carregando o estoque...") : "Não foi possível carregar o estoque";
        $("vazioTexto").textContent = carregando ? "Na primeira vez pode levar alguns instantes. Depois o estoque fica salvo neste computador e aparece imediatamente." : (s.erro || s.mensagem || "");
        $("bVazioProcurar").hidden = carregando;
        $("bVazioTentar").hidden = carregando;
        $("bVazioOutros").hidden = carregando || !s.buscaSemSmall;
        v.hidden = false;
    }

    // ── Configurações ────────────────────────────────────────────────────────
    function aplicarAparencia(cfg) {
        var raiz = document.documentElement;
        if (cfg.tema === "auto") raiz.removeAttribute("data-tema"); else raiz.setAttribute("data-tema", cfg.tema);
        document.body.classList.toggle("leve", !!cfg.modoLeve);
        document.body.classList.toggle("custo", !!cfg.mostrarCusto);
        $("loja").textContent = cfg.nomeLoja || "";
        $("loja").hidden = !cfg.nomeLoja;
        if (!cfg.ocultarCursor) document.body.classList.remove("sem-cursor");
        var dicas = [];
        if (cfg.buscaCoringa !== false) dicas.push("* = qualquer trecho");
        if (cfg.buscaPreco !== false) dicas.push(">50 = preço de R$ 50 ou mais", "<50 = até R$ 50", ">9kg = 9 kg ou mais");
        dicas.push("-palavra = exclui da busca");
        $("dicaBusca").textContent = dicas.join(" · ");
        $("dicaBusca").hidden = !dicas.length;
        reiniciarInatividade();
    }

    // ── Administrador: trava das abas sensíveis ──────────────────────────────
    var ABAS_PROTEGIDAS = { consulta: 1, banco: 1, windows: 1, admin: 1 };
    var livre = function () { return !!(estado.admin && estado.admin.desbloqueado); };
    function desenharTrava() {
        var a = estado.admin || {};
        var cad = $("cadeado");
        cad.textContent = !a.temSenha ? "Sem senha definida" : a.desbloqueado ? "🔓 Administrador" : "🔒 Bloqueado";
        cad.classList.toggle("aberto", !!a.desbloqueado);
        $("abas").classList.toggle("livre", !!a.desbloqueado);
        var protegida = !!ABAS_PROTEGIDAS[estado.aba];
        var travada = protegida && !livre();
        $("trava").hidden = !travada;
        var pags = document.querySelectorAll("[data-pagina]");
        for (var k = 0; k < pags.length; k++) pags[k].hidden = travada || pags[k].getAttribute("data-pagina") !== estado.aba;
        if (travada && estado.painel) setTimeout(function () { $("travaSenha").focus(); }, 30);
    }
    async function atualizarAdmin() {
        try { estado.admin = await api.adminEstado(); } catch (_) {}
        desenharTrava();
        return estado.admin;
    }
    async function desbloquear() {
        var senha = $("travaSenha").value;
        var r = await api.desbloquear(senha);
        if (!r || !r.ok) { $("travaErro").textContent = (r && r.mensagem) || "Senha incorreta."; $("travaSenha").select(); return; }
        $("travaSenha").value = "";
        $("travaErro").textContent = "";
        estado.admin = r.estado;
        // Desbloqueado: recarrega a configuração completa (com a senha do Firebird).
        try { estado.cfg = await api.lerConfig(); } catch (_) {}
        preencherFormulario(estado.cfg);
        trocarAba(estado.aba);
    }

    async function abrirPainel(aba) {
        estado.painel = true;
        await atualizarAdmin();
        try { estado.cfg = await api.lerConfig(); } catch (_) {}
        try { estado.info = await api.info(); } catch (_) {}
        preencherFormulario(estado.cfg);
        $("fundo").hidden = false;
        $("painel").hidden = false;
        trocarAba(aba || estado.aba);
    }
    function fecharPainel() {
        if (!estado.painel) return;
        estado.painel = false;
        estado.logAberto = false;
        $("fundo").hidden = true;
        $("painel").hidden = true;
        $("travaSenha").value = "";
        $("travaErro").textContent = "";
        // Fechou as configurações: o administrador sai (a tela é pública).
        if (estado.admin && estado.admin.temSenha) api.bloquear().then(function (a) { estado.admin = a; }, function () {});
        focarBusca(true);
    }
    function trocarAba(aba) {
        estado.aba = aba;
        // Cópia do banco sem agenda (ex.: atualizado de uma versão anterior, com senha): pergunta
        // uma vez ao administrador, com a tela já liberada; a resposta preenche os campos.
        if (aba === "consulta" && agendaPendente() && livre() && !estado.agendaDefinida && !estado.agendaPerguntadaAba) {
            estado.agendaPerguntadaAba = true;
            setTimeout(async function () {
                if (estado.aba !== "consulta" || !estado.painel) return;
                var a = await perguntarAgendaCopia();
                if (a) { aplicarAgendaNoFormulario(a); toast("Agenda escolhida. Clique em Salvar para confirmar.", 5000); }
                else await adiarAgenda();
            }, 150);
        }
        var botoes = $("abas").querySelectorAll("button");
        for (var i = 0; i < botoes.length; i++) botoes[i].classList.toggle("ativa", botoes[i].getAttribute("data-aba") === aba);
        desenharTrava();
        estado.logAberto = aba === "diag";
        $("bSalvar").hidden = aba === "diag" || aba === "admin" || aba === "atualiz" || (!!ABAS_PROTEGIDAS[aba] && !livre());
        if (aba === "banco") { desenharInfoBanco(); desenharFirebird(); }
        if (aba === "diag") carregarDiagnostico();
        if (aba === "atualiz") api.atualizacoesEstado().then(desenharAtualiz, function () {});
        if (aba === "admin") desenharInfoAdmin();
        if (aba === "windows") desenharWindows();
    }

    function desenharInfoBanco() {
        var s = estado.status || {};
        var html = "";
        if (s.fonte) html += "<b>Banco em uso:</b> " + esc(s.fonte.host + ":" + s.fonte.caminho) + (s.fbHostAuto ? " <i>(encontrado automaticamente)</i>" : "") + "<br>";
        else html += "<b>Banco:</b> ainda não definido — a busca automática começa pela rede.<br>";
        html += "<b>Situação:</b> " + esc(s.mensagem || "") + (s.erro ? "<br><b>Último erro:</b> " + esc(s.erro) : "");
        var fv = s.firebird || {};
        if (fv.servidor || fv.local) html += "<br><b>Firebird:</b> servidor " + esc(fv.servidor || "?") + " · este computador " + esc(fv.local || "não instalado") + (fv.localMaisAntiga ? " <i>(mais antigo — a cópia gbak não funciona)</i>" : "");
        if (s.copia && s.copia.emAndamento) html += "<br><b>Cópia:</b> " + esc(s.copia.etapa === "restauracao" ? "restaurando" : "fazendo o backup") + " há " + Math.round(s.copia.decorridoMs / 1000) + " s";
        $("infoBanco").innerHTML = html;
    }
    async function desenharFirebird() {
        try { estado.firebird = await api.firebirdEstado(); } catch (_) { estado.firebird = null; }
        var f = estado.firebird;
        var v = (f && f.versoes) || {};
        var troca = !!(f && f.suportado && f.instalado && v.localMaisAntiga);
        $("bInstalarFb").hidden = !(f && f.suportado && (!f.instalado || troca));
        $("bInstalarFb").textContent = troca ? "Trocar o Firebird deste computador (" + v.local + " → " + (v.pacote || v.servidor) + ")"
            : "Instalar o Firebird " + (v.pacote || "") + " neste computador";
        $("bInstalarFb").disabled = !!(f && f.instalando);
    }
    function desenharInfoAdmin() {
        var a = estado.admin || {};
        $("infoAdmin").innerHTML = (a.temSenha ? "<b>Senha do administrador:</b> definida." : "<b>Sem senha do administrador:</b> tudo fica livre — qualquer pessoa pode mudar as configurações e sair do aplicativo. Para proteger, crie uma senha abaixo.") +
            "<br><b>Modo quiosque:</b> " + (a.quiosque ? (a.manutencao ? "suspenso (manutenção)" : "ligado — tela cheia permanente") : "desligado (desenvolvimento)") +
            "<br><b>Persistência:</b> " + (a.podePersistir ? (estado.info && estado.info.vigiaAtivo ? "vigia ativo" : "vigia parado") : "só no aplicativo instalado/portátil");
        $("bTrocarSenha").textContent = a.temSenha ? "Trocar a senha" : "Criar a senha";
        $("bRemoverSenha").hidden = !a.temSenha;
        $("bManutencao").textContent = a.manutencao ? "Voltar para a tela cheia" : "Modo manutenção (sair da tela cheia)";
        $("bManutencao").hidden = !a.quiosque;
        $("bAutoexcluir").hidden = !(estado.info && estado.info.portatil);
    }
    function desenharWindows() {
        var a = estado.admin || {};
        $("dicaPersistir").textContent = a.podePersistir ? "" : "Persistência e \"Abrir junto com o Windows\" funcionam no aplicativo instalado ou portátil (não no modo demonstração).";
    }

    async function carregarDiagnostico() {
        try { estado.info = await api.info(); } catch (_) {}
        var i = estado.info || {};
        $("infoApp").innerHTML = "<b>Consulta Estoque</b> " + esc(i.versao) + " (" + esc(i.variante) + ")" + (i.demo ? " — <b>demonstração</b>" : "") +
            "<br><b>Sistema:</b> " + esc(i.sistema) + "<br><b>Electron</b> " + esc(i.electron) + " · <b>Chromium</b> " + esc(i.chrome) + " · <b>Node</b> " + esc(i.node) +
            "<br><b>Pasta de dados:</b> " + esc(i.pastaDados);
        try { var linhas = await api.log(); $("log").textContent = (linhas || []).slice(-250).join("\n"); $("log").scrollTop = 1e9; } catch (_) {}
        await carregarLeituras();
    }
    async function carregarLeituras() {
        try {
            var l = await api.leituras();
            $("leituras").textContent = Array.isArray(l) && l.length ? l.join("\n") : "Nenhuma leitura registrada ainda. Abra um produto para ver a linha aqui.";
            $("leituras").scrollTop = 1e9;
        } catch (_) { $("leituras").textContent = "Não foi possível ler o registro de leituras."; }
    }

    function marcarModo() {
        var modo = document.querySelector('input[name="modo"]:checked');
        var v = modo ? modo.value : "instantaneo";
        var cards = document.querySelectorAll(".modo-card");
        for (var i = 0; i < cards.length; i++) cards[i].classList.toggle("marcado", cards[i].querySelector("input").checked);
        $("gCopia").hidden = v === "direto";
        $("gDireto").hidden = v !== "direto";
        // Agenda: só a Cópia do banco (o Instantâneo é leve e usa o intervalo).
        var copia = v === "copia", diaria = copia && $("cfgAgenda").value === "diaria";
        $("gAgenda").hidden = !copia;
        $("lHorario").hidden = !diaria;
        $("lCopiaMin").hidden = diaria;
        $("tCopiaMin").textContent = copia ? "Copiar a cada (minutos — 180 = 3 horas)" : "Atualizar a cada (minutos — 180 = 3 horas)";
        $("dicaAgenda").textContent = diaria
            ? "A cópia é feita uma vez por dia, no horário definido. Se o computador estiver desligado nesse horário, a cópia é feita ao abrir o aplicativo."
            : "A cópia é feita a cada intervalo definido abaixo (no mínimo 3 vezes a duração da última cópia).";
    }

    function preencherMonitores(atual) {
        var lista = (estado.info && estado.info.monitores) || [];
        if (!lista.length) lista = [{ i: 0, nome: "Monitor 1" }];
        $("cfgMonitor").innerHTML = lista.map(function (m) { return '<option value="' + m.i + '">' + esc(m.nome) + "</option>"; }).join("");
        $("cfgMonitor").value = String(atual || 0);
        if ($("cfgMonitor").value !== String(atual || 0)) $("cfgMonitor").value = "0";
    }

    function preencherFormulario(c) {
        if (!c) return;
        // Três escolhas na tela: Instantâneo (modo cópia + leitura instantânea), Cópia do banco (gbak) e Leitura direta.
        var escolha = c.modo === "direto" ? "direto" : (c.metodoCopia === "instantaneo" ? "instantaneo" : "copia");
        var r = document.querySelector('input[name="modo"][value="' + escolha + '"]');
        if (r) r.checked = true;
        estado.metodoCopiaAtual = c.metodoCopia;
        $("cfgCopiaMin").value = c.copiaACadaMin;
        $("cfgAgenda").value = c.copiaAgenda === "diaria" ? "diaria" : "intervalo";
        $("cfgHorario").value = c.copiaHorario || "";
        estado.agendaDefinida = !!c.copiaAgenda;
        $("cfgDiretoSeg").value = c.diretoRecarregarSeg; $("cfgAoVivo").checked = c.diretoItemAoVivo;
        $("cfgHost").value = c.fbHost; $("cfgPorta").value = c.fbPorta; $("cfgPath").value = c.fdbPath;
        $("cfgUser").value = c.fbUser; $("cfgPass").value = c.fbPass == null ? "" : c.fbPass; $("cfgPass").type = "password";
        $("cfgFixo").checked = c.fbHostFixo; $("cfgVarrer").checked = c.varrerRede;
        $("cfgGbak").value = c.gbakPath; $("cfgPasta").value = c.pastaCopias; $("cfgTimeout").value = c.copiaTimeoutMin;
        $("cfgLoja").value = c.nomeLoja; $("cfgLimpar").value = c.limparAposSeg; $("cfgCusto").checked = c.mostrarCusto;
        $("cfgCoringa").checked = c.buscaCoringa !== false; $("cfgPreco").checked = c.buscaPreco !== false; $("cfgMeta").value = c.metaBusca || ""; desenharDicaMeta();
        $("cfgTema").value = c.tema; $("cfgZoom").value = c.zoom; $("oZoom").textContent = Math.round(c.zoom * 100) + "%";
        $("cfgSom").checked = c.som; $("cfgTab").checked = c.tabComoEnter; $("cfgLeve").checked = c.modoLeve;
        $("cfgVolume").value = c.volumeSom || 100; $("oVolume").textContent = (c.volumeSom || 100) + "%";
        $("cfgIniciar").checked = c.iniciarComWindows; $("cfgPersistente").checked = c.persistente; $("cfgTopo").checked = c.sempreNoTopo;
        $("cfgFoco").checked = c.manterFoco; $("cfgDescanso").checked = c.impedirDescanso; $("cfgBarra").checked = c.ocultarBarraTarefas;
        $("cfgCursor").checked = c.ocultarCursor; $("cfgReiniciar").value = c.reiniciarDiario || ""; $("cfgGpu").checked = c.aceleracaoGrafica;
        preencherMonitores(c.monitor);
        marcarModo();
        estado.fbPassCarregada = c.fbPass != null;
    }

    function lerFormulario() {
        // Tela pública: só as opções visuais. Desbloqueado: todas.
        var o = {
            tema: $("cfgTema").value, zoom: Number($("cfgZoom").value),
            som: $("cfgSom").checked, tabComoEnter: $("cfgTab").checked, modoLeve: $("cfgLeve").checked,
            volumeSom: Number($("cfgVolume").value) || 100
        };
        if (!livre()) return o;
        var modo = document.querySelector('input[name="modo"]:checked');
        var escolha = modo ? modo.value : "instantaneo";
        // "Cópia do banco" mantém "gbak" se já era (senão "auto": gbak quando houver Firebird aqui).
        var metodo = escolha === "instantaneo" ? "instantaneo" : (estado.metodoCopiaAtual === "gbak" ? "gbak" : "auto");
        Object.assign(o, {
            modo: escolha === "direto" ? "direto" : "copia",
            metodoCopia: escolha === "direto" ? (estado.metodoCopiaAtual || "instantaneo") : metodo, copiaACadaMin: $("cfgCopiaMin").value,
            diretoRecarregarSeg: $("cfgDiretoSeg").value, diretoItemAoVivo: $("cfgAoVivo").checked,
            nomeLoja: $("cfgLoja").value.trim(), limparAposSeg: $("cfgLimpar").value, mostrarCusto: $("cfgCusto").checked,
            buscaCoringa: $("cfgCoringa").checked, buscaPreco: $("cfgPreco").checked, metaBusca: $("cfgMeta").value,
            fbHost: $("cfgHost").value.trim(), fbPorta: $("cfgPorta").value, fdbPath: $("cfgPath").value.trim(),
            fbUser: $("cfgUser").value.trim(),
            fbHostFixo: $("cfgFixo").checked, varrerRede: $("cfgVarrer").checked,
            gbakPath: $("cfgGbak").value.trim(), pastaCopias: $("cfgPasta").value.trim(), copiaTimeoutMin: $("cfgTimeout").value,
            iniciarComWindows: $("cfgIniciar").checked, persistente: $("cfgPersistente").checked, sempreNoTopo: $("cfgTopo").checked,
            manterFoco: $("cfgFoco").checked, impedirDescanso: $("cfgDescanso").checked, ocultarBarraTarefas: $("cfgBarra").checked,
            ocultarCursor: $("cfgCursor").checked, reiniciarDiario: $("cfgReiniciar").value, monitor: Number($("cfgMonitor").value) || 0,
            aceleracaoGrafica: $("cfgGpu").checked
        });
        // Agenda da Cópia do banco: só quando escolhida (pela pergunta ou pelos campos).
        if (escolha === "copia" && estado.agendaDefinida) {
            o.copiaAgenda = $("cfgAgenda").value;
            o.copiaHorario = $("cfgHorario").value;
        }
        // Só envia a senha do Firebird se ela foi carregada (nunca apaga por engano).
        if (estado.fbPassCarregada) o.fbPass = $("cfgPass").value;
        return o;
    }

    async function salvarConfig(parcial, fechar) {
        var r;
        try { r = await api.salvarConfig(parcial); } catch (e) { r = { ok: false, mensagem: String(e && e.message || e) }; }
        if (r && r.precisaSenha) { await atualizarAdmin(); toast("Desbloqueie com a senha do administrador para salvar estas configurações."); return false; }
        if (!r || r.ok === false) { toast("Não foi possível salvar: " + (r && r.mensagem || "erro")); return false; }
        estado.cfg = r.cfg;
        aplicarAparencia(r.cfg);
        if (fechar) { fecharPainel(); toast("Configurações salvas."); }
        if (r.reiniciar) {
            var sim = await perguntar({ titulo: "Reiniciar agora?", texto: "A aceleração gráfica só muda depois de reiniciar o aplicativo.", senha: false, ok: "Reiniciar" });
            if (sim) api.reiniciar();
        }
        return true;
    }

    // ── Janela de senha / confirmação / escolha ──────────────────────────────
    // perguntar({ titulo, texto, senha, repetir, ok, extra, cancelar, lista, largo,
    //             validar(v1, v2, escolha) → Promise<mensagem de erro | null> })
    //   cancelar: false esconde o botão; texto troca o rótulo.
    //   extra: rótulo de um terceiro botão (resolve "extra").
    //   lista: [{ valor, titulo, texto, desabilitado }] — resolve com o valor escolhido.
    // Resolve com o valor digitado (ou true) ao confirmar, null ao cancelar.
    function prepararModal(o) {
        estado.modal = true;
        $("modalTitulo").textContent = o.titulo || "";
        $("modalTexto").textContent = o.texto || "";
        $("modalTexto").className = o.andamento ? "andamento" : "";
        $("modalCampo").hidden = !o.campo; $("modalCampo").value = o.campo && o.campo.valor ? o.campo.valor : "";
        $("modalCampo").placeholder = o.campo && o.campo.placeholder ? o.campo.placeholder : "";
        $("modalSenha").hidden = !o.senha; $("modalSenha").value = "";
        $("modalSenha").placeholder = o.senhaPlaceholder || "Senha";
        $("modalSenha2").hidden = !o.repetir; $("modalSenha2").value = "";
        $("modalSenha2").placeholder = o.senha2Placeholder || "Repita a senha";
        $("modalErro").textContent = "";
        $("modal").classList.toggle("largo", !!(o.largo || o.lista));
        $("modalBotoes").hidden = !!o.andamento;
        $("modalFundo").hidden = false; $("modal").hidden = false;
    }
    function fecharModal() {
        estado.modal = false;
        $("modalFundo").hidden = true; $("modal").hidden = true;
        $("modalOk").onclick = null; $("modalCancelar").onclick = null; $("modalExtra").onclick = null; perguntar.tecla = null;
        $("modalSenha").value = ""; $("modalSenha2").value = ""; $("modalCampo").value = ""; $("modalCampo").hidden = true;
        $("modalLista").innerHTML = ""; $("modalLista").hidden = true; $("modalLista").onchange = null;
        $("modalTexto").className = ""; $("modalBotoes").hidden = false;
        focarBusca(false);
    }
    function perguntar(o) {
        return new Promise(function (resolve) {
            prepararModal(o);
            $("modalOk").textContent = o.ok || "OK";
            $("modalOk").disabled = false;
            $("modalCancelar").hidden = o.cancelar === false;
            $("modalCancelar").textContent = typeof o.cancelar === "string" ? o.cancelar : "Cancelar";
            $("modalExtra").hidden = !o.extra;
            $("modalExtra").textContent = o.extra || "";
            var caixa = $("modalLista");
            if (o.lista) {
                var primeiro = -1;
                caixa.innerHTML = o.lista.map(function (it, k) {
                    if (!it.desabilitado && primeiro < 0) primeiro = k;
                    return '<label class="modal-item' + (it.desabilitado ? " desabilitado" : "") + '"><input type="radio" name="modalEscolha" value="' + k + '"' +
                        (it.desabilitado ? " disabled" : "") + "><div><strong>" + esc(it.titulo) + "</strong><span>" + esc(it.texto || "") + "</span></div></label>";
                }).join("");
                caixa.hidden = false;
                var marcar = function () {
                    var itens = caixa.querySelectorAll(".modal-item");
                    for (var x = 0; x < itens.length; x++) itens[x].classList.toggle("marcado", itens[x].querySelector("input").checked);
                };
                caixa.onchange = marcar;
                // o.selecionado: o valor que já vem marcado (senão, o primeiro disponível).
                var pre = o.lista.findIndex(function (it) { return !it.desabilitado && o.selecionado != null && it.valor === o.selecionado; });
                if (pre >= 0) primeiro = pre;
                if (primeiro >= 0) { caixa.querySelectorAll("input")[primeiro].checked = true; marcar(); }
            }
            setTimeout(function () {
                var r = o.lista ? caixa.querySelector("input:checked") : null;
                (o.campo ? $("modalCampo") : o.senha ? $("modalSenha") : (r || $("modalOk"))).focus();
            }, 30);
            var terminar = function (v) { fecharModal(); resolve(v); };
            var confirmar = async function () {
                if ($("modalOk").disabled) return;
                var v1 = $("modalSenha").value, v2 = $("modalSenha2").value, campo = $("modalCampo").value;
                var escolha;
                if (o.lista) {
                    var marcado = caixa.querySelector("input:checked");
                    if (!marcado) { $("modalErro").textContent = "Nenhum item pode ser escolhido."; return; }
                    escolha = o.lista[Number(marcado.value)].valor;
                }
                if (o.validar) {
                    $("modalOk").disabled = true;
                    var msg = null;
                    try { msg = await o.validar(v1, v2, escolha, campo); } catch (e) { msg = String(e && e.message || e); }
                    $("modalOk").disabled = false;
                    if (msg) { $("modalErro").textContent = msg; if (o.senha) $("modalSenha").select(); return; }
                }
                terminar(o.lista ? escolha : o.campo ? { campo: campo, senha: v1 } : (o.senha ? v1 : true));
            };
            $("modalOk").onclick = confirmar;
            $("modalCancelar").onclick = function () { terminar(null); };
            $("modalExtra").onclick = function () { if (!$("modalOk").disabled) terminar("extra"); };
            perguntar.tecla = function (e) {
                if (e.key === "Enter") { e.preventDefault(); confirmar(); }
                else if (e.key === "Escape" && o.cancelar !== false) { e.preventDefault(); terminar(null); }
            };
        });
    }
    /** Janela de andamento (sem botões): { texto(t), fechar() }. */
    function andamento(titulo, texto) {
        prepararModal({ titulo: titulo, texto: texto, andamento: true });
        perguntar.tecla = function (e) { e.preventDefault(); };
        return {
            texto: function (t) { $("modalTexto").textContent = t; },
            fechar: fecharModal
        };
    }
    /** Pede a senha do administrador (se a sessão não estiver aberta). Resolve true/false. */
    async function garantirAdmin(texto) {
        await atualizarAdmin();
        if (livre()) return true;
        var r = await perguntar({
            titulo: "Senha do administrador", texto: texto, senha: true, ok: "Continuar",
            validar: async function (senha) {
                var x = await api.desbloquear(senha);
                if (x && x.ok) { estado.admin = x.estado; return null; }
                return (x && x.mensagem) || "Senha incorreta.";
            }
        });
        return r != null;
    }

    async function pedirSaida() {
        if (estado.modal || estado.pedindoSaida) return;
        estado.pedindoSaida = true;
        try { await atualizarAdmin(); } finally { estado.pedindoSaida = false; }
        if (estado.modal) return;
        var a = estado.admin || {};
        var precisa = !!(a.temSenha && !a.desbloqueado);
        await perguntar({
            titulo: "Sair do aplicativo",
            texto: precisa ? "Digite a senha do administrador para fechar o Consulta Estoque." : "Fechar o Consulta Estoque?",
            senha: precisa, ok: "Sair",
            validar: async function (senha) { var r = await api.sair(senha); return r && r.ok ? null : ((r && r.mensagem) || "Senha incorreta."); }
        });
    }

    /** Primeira abertura: nome da loja e senha do administrador — os dois opcionais. */
    async function configuracaoInicial() {
        var r = await perguntar({
            titulo: "Bem-vindo ao Consulta Estoque",
            texto: "Os dois campos são opcionais. O nome da loja aparece no topo da tela. A senha do administrador protege as configurações, a saída do aplicativo e a exportação (a consulta de preço continua livre); sem senha, todas as funções ficam liberadas. A senha pode ser criada depois em Configurações → Administrador.",
            campo: { placeholder: "Nome da loja (opcional)" },
            senha: true, repetir: true, senhaPlaceholder: "Senha do administrador (opcional, mínimo 4)", senha2Placeholder: "Repita a senha",
            ok: "Começar", cancelar: false,
            validar: async function (v1, v2, _escolha, loja) {
                if (v1 || v2) {
                    if (String(v1).length < 4) return "A senha precisa ter pelo menos 4 caracteres (ou deixe os dois campos em branco).";
                    if (v1 !== v2) return "As duas senhas não são iguais.";
                    var s1 = await api.definirSenha({ nova: v1 });
                    if (!s1 || !s1.ok) return (s1 && s1.mensagem) || "Não foi possível criar a senha.";
                }
                var c = await api.configuracaoInicial({ nomeLoja: String(loja || "").trim() });
                if (!c || c.ok === false) return (c && c.mensagem) || "Não foi possível salvar.";
                if (c.cfg) { estado.cfg = c.cfg; aplicarAparencia(c.cfg); }
                return null;
            }
        });
        if (r && r.senha) toast("Senha do administrador criada.");
        else if (r) toast("Sem senha do administrador: todas as funções ficam liberadas. A senha pode ser criada depois em Configurações → Administrador.", 5000);
        return r != null;
    }

    // ── Primeira abertura: onde está o banco e o Firebird deste computador ──
    // As mesmas três escolhas da aba Banco de dados (campo "Localização do banco de dados").
    var OPCOES_META = [
        { valor: "rede", titulo: "Na rede (servidor)", texto: "O banco de dados está em outro computador da rede. A busca automática começa pelos servidores." },
        { valor: "local", titulo: "Neste computador", texto: "O banco de dados está neste computador. A busca automática começa por ele." },
        { valor: "manual", titulo: "Seleção manual", texto: "O administrador informa o servidor e o caminho do banco de dados em Configurações → Banco de dados. A busca automática não altera o banco escolhido." }
    ];
    function desenharDicaMeta() {
        var v = $("cfgMeta").value;
        var o = OPCOES_META.filter(function (x) { return x.valor === v; })[0];
        $("dicaMeta").textContent = o ? o.texto : "Enquanto a localização não for escolhida, a busca automática começa pela rede.";
    }
    async function perguntarMeta() {
        var meta = await perguntar({
            titulo: "Onde está o banco de dados?",
            texto: "Na busca automática, o aplicativo começa pelo local escolhido e, se necessário, examina também o disco deste computador, as pastas compartilhadas e a rede. A escolha pode ser alterada em Configurações → Banco de dados.",
            lista: OPCOES_META, ok: "Confirmar", cancelar: "Decidir mais tarde"
        });
        if (meta == null) return null;
        if (!(await garantirAdmin("Digite a senha do administrador para salvar a escolha."))) return null;
        if (!(await salvarConfig({ metaBusca: meta }, false))) return null;
        if (meta === "manual") {
            toast("Informe o servidor e o caminho do banco de dados e clique em Salvar.", 6000);
            abrirPainel("banco");
            setTimeout(function () { try { $("cfgHost").focus(); } catch (_) {} }, 80);
        } else toast(meta === "local" ? "A busca automática começará por este computador." : "A busca automática começará pela rede.");
        return meta;
    }

    // ── Atualizações do aplicativo (aba pública) ──
    function fmtMb(b) { return (Math.round((Number(b) || 0) / 104857.6) / 10).toLocaleString("pt-BR") + " MB"; }
    function desenharAtualiz(st) {
        if (!st) return;
        estado.atualiz = st;
        // Tela principal: só uma marca discreta ao lado da versão (nunca uma janela).
        $("versaoNova").hidden = !st.versaoNova;
        $("versaoNova").textContent = st.versaoNova ? "versão " + st.versaoNova + " disponível" : "";
        var html = "<b>Versão instalada:</b> " + esc(st.versaoAtual);
        if (st.verificando) html += "<br><b>Situação:</b> verificando...";
        else if (st.versaoNova) html += "<br><b>Situação:</b> nova versão disponível: <b>" + esc(st.versaoNova) + "</b>.";
        else if (st.verificadoEm) html += "<br><b>Situação:</b> esta é a versão mais recente.";
        else html += "<br><b>Situação:</b> ainda não verificada.";
        if (st.verificadoEm) html += "<br><b>Última verificação:</b> " + esc(fmtData(st.verificadoEm));
        if (st.erro && !st.verificando) html += "<br><b>Último aviso:</b> " + esc(st.erro);
        $("infoAtualiz").innerHTML = html;
        $("bVerificarAtualiz").disabled = !!(st.verificando || st.baixando);
        $("bInstalarAtualiz").hidden = !st.versaoNova;
        $("bInstalarAtualiz").disabled = !!st.baixando;
        $("bInstalarAtualiz").textContent = st.portatil ? "Baixar a versão nova" : "Baixar e instalar";
        var p = st.progresso;
        $("andAtualiz").hidden = !st.baixando;
        if (st.baixando && p) {
            var pct = p.total > 0 ? Math.min(100, Math.round(100 * p.baixados / p.total)) : 0;
            $("andAtualizBarra").style.width = pct + "%";
            $("andAtualizTexto").textContent = "Baixando: " + fmtMb(p.baixados) + (p.total > 0 ? " de " + fmtMb(p.total) + " (" + pct + "%)" : "");
        }
        if (st.frequencia && document.activeElement !== $("cfgAtualizFreq")) $("cfgAtualizFreq").value = st.frequencia;
    }

    // ── Agenda da Cópia do banco (primeiro uso) ──
    /** Pergunta como a Cópia do banco é agendada. Resolve { copiaAgenda, copiaACadaMin | copiaHorario } ou null. */
    async function perguntarAgendaCopia() {
        var tipo = await perguntar({
            titulo: "Quando fazer a cópia do banco?",
            texto: "A Cópia do banco copia o banco de dados inteiro do servidor para este computador e leva alguns minutos. Escolha quando ela deve ser feita. A escolha pode ser alterada em Configurações → Consulta.",
            lista: [
                { valor: "intervalo", titulo: "Em intervalos de horas", texto: "A cópia é feita a cada intervalo definido (ex.: a cada 3 horas)." },
                { valor: "diaria", titulo: "Uma vez ao dia", texto: "A cópia é feita uma vez por dia, no horário definido (ex.: 06:00, antes da abertura da loja)." }
            ],
            ok: "Continuar", cancelar: "Decidir mais tarde"
        });
        if (tipo == null) return null;
        var c = estado.cfg || {};
        if (tipo === "intervalo") {
            var horasAtuais = Math.max(1, Math.round((Number(c.copiaACadaMin) || 180) / 60));
            var rh = await perguntar({
                titulo: "Intervalo entre as cópias",
                texto: "Informe de quantas em quantas horas a cópia do banco deve ser feita (de 1 a 24).",
                campo: { valor: String(horasAtuais), placeholder: "Ex.: 3" }, ok: "Confirmar", cancelar: "Cancelar",
                validar: function (_s, _s2, _e, v) {
                    var n = Number(String(v || "").trim().replace(",", "."));
                    return Number.isInteger(n) && n >= 1 && n <= 24 ? null : "Informe um número inteiro de horas, de 1 a 24.";
                }
            });
            if (!rh) return null;
            return { copiaAgenda: "intervalo", copiaACadaMin: Number(String(rh.campo).trim().replace(",", ".")) * 60 };
        }
        var rd = await perguntar({
            titulo: "Horário da cópia diária",
            texto: "Informe o horário da cópia diária, no formato HH:MM (ex.: 06:00). De preferência, um horário com o computador ligado e pouco movimento no caixa.",
            campo: { valor: c.copiaHorario || "06:00", placeholder: "HH:MM" }, ok: "Confirmar", cancelar: "Cancelar",
            validar: function (_s, _s2, _e, v) { return normalizarHora(v) ? null : "Informe um horário válido, no formato HH:MM (de 00:00 a 23:59)."; }
        });
        if (!rd) return null;
        return { copiaAgenda: "diaria", copiaHorario: normalizarHora(rd.campo) };
    }
    /** "6:5" não; "6:05" → "06:05"; inválido → "". */
    function normalizarHora(v) {
        var m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(String(v == null ? "" : v));
        if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return "";
        return (m[1].length < 2 ? "0" : "") + m[1] + ":" + m[2];
    }
    /** Aplica a agenda escolhida nos campos da aba Consulta (sem salvar). */
    function aplicarAgendaNoFormulario(a) {
        $("cfgAgenda").value = a.copiaAgenda;
        if (a.copiaHorario) $("cfgHorario").value = a.copiaHorario;
        if (a.copiaACadaMin) $("cfgCopiaMin").value = a.copiaACadaMin;
        estado.agendaDefinida = true;
        marcarModo();
    }
    /** A agenda ainda precisa ser perguntada? (Cópia do banco, sem agenda, não adiada.) */
    function agendaPendente() {
        var c = estado.cfg || {};
        return c.modo === "copia" && c.metodoCopia !== "instantaneo" && !c.copiaAgenda && !c.copiaAgendaAdiada;
    }
    /** "Decidir mais tarde": fica gravado (a pergunta não volta a cada abertura). */
    async function adiarAgenda() {
        try { await api.adiarAgendaCopia(); } catch (_) {}
        if (estado.cfg) estado.cfg.copiaAgendaAdiada = true;
        toast("A agenda da cópia pode ser definida em Configurações → Consulta.", 5000);
    }
    /**
     * Abertura com a Cópia do banco ainda sem agenda: pergunta e salva. Só com a tela
     * liberada (sem senha, ou desbloqueada): com senha, a tela pública nunca fica presa
     * na pergunta — o administrador responde na aba Consulta.
     */
    async function talvezPerguntarAgenda() {
        if (!agendaPendente() || !livre()) return;
        var a = await perguntarAgendaCopia();
        if (!a) { await adiarAgenda(); return; }
        if (!(await garantirAdmin("Digite a senha do administrador para salvar a agenda da cópia."))) return;
        if (await salvarConfig(a, false)) toast(a.copiaAgenda === "diaria" ? "A cópia do banco será feita uma vez ao dia, às " + a.copiaHorario + "." : "A cópia do banco será feita a cada " + (a.copiaACadaMin / 60) + " hora(s).", 5000);
    }

    async function instalarFirebird(opcoes) {
        var trocar = !!(opcoes && opcoes.trocar);
        if (!(await garantirAdmin("Digite a senha do administrador para " + (trocar ? "trocar" : "instalar") + " o Firebird."))) return;
        var tela = andamento(trocar ? "Trocando o Firebird" : "Instalando o Firebird", "Preparando...");
        var parar = api.aoEtapaFirebird(function (t) { tela.texto(t); });
        var r;
        try { r = await api.instalarFirebird({ trocar: trocar }); } catch (e) { r = { ok: false, mensagem: String(e && e.message || e) }; }
        try { if (typeof parar === "function") parar(); } catch (_) {}
        tela.fechar();
        if (r && r.precisaSenha) { await atualizarAdmin(); toast("A sessão do administrador expirou. Tente novamente."); return; }
        await perguntar({ titulo: r && r.ok ? (trocar ? "Firebird trocado" : "Firebird instalado") : (trocar ? "O Firebird não foi trocado" : "O Firebird não foi instalado"), texto: (r && r.mensagem) || "Erro desconhecido.", ok: "OK", cancelar: false });
        if (estado.painel) desenharFirebird();
    }

    /**
     * Firebird deste computador: instalar (não tem) ou trocar pela versão do
     * servidor (tem, mas mais antigo). Sempre com confirmação. manual = botão
     * da aba Banco de dados (pergunta mesmo com "Não perguntar mais").
     */
    async function perguntarFirebird(manual) {
        var f;
        try { f = await api.firebirdEstado(); } catch (_) { f = null; }
        estado.firebird = f;
        if (!f || !f.suportado) { if (manual) toast("A instalação automática só funciona no aplicativo instalado no Windows."); return; }
        if (f.instalando) { if (manual) toast("A instalação do Firebird já está em andamento."); return; }
        var v = f.versoes || {};
        if (!manual && !f.perguntar) return;
        var r;
        if (f.instalado && v.localMaisAntiga) {
            estado.trocaOferecida = v.local + ">" + v.servidor;
            r = await perguntar({
                titulo: "Trocar o Firebird deste computador?",
                texto: "O servidor do banco de dados usa o Firebird " + v.servidor + ", mas este computador tem o Firebird " + v.local + ", mais antigo. " +
                    "Com versões assim a cópia completa (gbak) não funciona — enquanto isso o aplicativo usa a leitura instantânea. " +
                    "Se você confirmar, o aplicativo DESINSTALA o Firebird " + v.local + " deste computador, baixa o instalador oficial do Firebird " + (v.pacote || v.servidor) + " (precisa de internet) e instala; o Windows vai pedir permissão. " +
                    "O Firebird do servidor e o banco de dados não são tocados. Não confirme se outro programa deste computador usa o Firebird " + v.local + ".",
                ok: "Sim, trocar pelo " + (v.pacote || v.servidor), extra: manual ? null : "Não perguntar mais", cancelar: "Agora não"
            });
            if (r === "extra") { try { await api.firebirdNaoPerguntar(); } catch (_) {} toast("A troca pode ser feita depois em Configurações → Banco de dados."); return; }
            if (r == null) return;
            await instalarFirebird({ trocar: true });
            return;
        }
        if (f.instalado) { if (manual) toast("O Firebird deste computador" + (v.local ? " (" + v.local + ")" : "") + " já é compatível com o do servidor" + (v.servidor ? " (" + v.servidor + ")" : "") + "."); return; }
        var qual = v.servidor ? "o Firebird " + (v.pacote || v.servidor) + ", a mesma versão do servidor" : "o Firebird 3.0 (a versão do servidor ainda não é conhecida)";
        r = await perguntar({
            titulo: "Este computador não tem o Firebird",
            texto: "O Firebird deste computador é usado na cópia completa do banco (gbak) e para abrir um SMALL.FDB que esteja aqui. Sem ele o aplicativo funciona, lendo o estoque do servidor. " +
                "Instalar agora " + qual + "? O aplicativo baixa o instalador oficial (é necessária conexão com a internet) e faz a instalação automaticamente; o Windows solicitará permissão.",
            ok: "Instalar", extra: manual ? null : "Não perguntar mais", cancelar: "Agora não"
        });
        if (r === "extra") { try { await api.firebirdNaoPerguntar(); } catch (_) {} toast("A instalação pode ser feita depois em Configurações → Banco de dados."); return; }
        if (r == null) return;
        await instalarFirebird({});
    }

    /** Status novo com o Firebird daqui mais antigo que o do servidor: oferece a troca (uma vez por par de versões). */
    function talvezOferecerTroca() {
        var v = (estado.status || {}).firebird || {};
        if (!v.localMaisAntiga || estado.iniciando || algoAberto() || !estado.cfg || estado.cfg.perguntarFirebird === false) return;
        if (estado.cfg.modo !== "copia" || estado.cfg.metodoCopia === "instantaneo") return; // só a cópia completa usa o Firebird daqui
        if (estado.trocaOferecida === v.local + ">" + v.servidor) return;
        estado.trocaOferecida = v.local + ">" + v.servidor;
        perguntarFirebird(false);
    }

    // ── Sem SMALL.FDB em lugar nenhum: outros .FDB para escolher ────────────
    function talvezPerguntarOutros() {
        var s = estado.status || {};
        var b = s.buscaSemSmall;
        if (!b || b.quando === estado.semSmallVisto || estado.iniciando || algoAberto()) return;
        estado.semSmallVisto = b.quando;
        perguntar({
            titulo: "SMALL.FDB não encontrado",
            texto: "Procurei em tudo — no disco deste computador, nas pastas compartilhadas e na rede inteira — e não há nenhum SMALL.FDB. Achei " + b.outros +
                " outro(s) arquivo(s) terminado(s) em .FDB. Quer ver esses arquivos para escolher qual é o banco?",
            ok: "Ver os arquivos .FDB", cancelar: "Agora não"
        }).then(function (r) { if (r) escolherOutroFdb(); });
    }

    async function escolherOutroFdb() {
        var s = estado.status || {};
        if (s.buscaSemSmall) estado.semSmallVisto = s.buscaSemSmall.quando;
        if (!(await garantirAdmin("Digite a senha do administrador para escolher o banco."))) return;
        var tela = andamento("Testando os arquivos .FDB", "Abrindo cada arquivo pelo Firebird, somente para leitura. Isso pode levar até 2 minutos.");
        var lista;
        try { lista = await api.outrosFdb(); } catch (e) { lista = { ok: false, mensagem: String(e && e.message || e) }; }
        tela.fechar();
        if (lista && lista.precisaSenha) { await atualizarAdmin(); toast("A sessão do administrador expirou. Tente novamente."); return; }
        if (!Array.isArray(lista)) { toast((lista && lista.mensagem) || "Não foi possível testar os arquivos."); return; }
        if (!lista.length) { toast("Não há outros arquivos .FDB para exibir. Procure o banco de dados novamente."); return; }
        var usaveis = lista.filter(function (x) { return x.ok; }).length;
        var escolha = await perguntar({
            titulo: "Escolha o banco",
            texto: usaveis ? "Nenhum arquivo se chama SMALL.FDB. Escolha o banco de dados correto; somente os arquivos que abrem e contêm a tabela de produtos podem ser escolhidos."
                : "Nenhum destes arquivos abre com uma tabela de produtos. Confira o servidor e a senha do Firebird em Configurações → Banco de dados.",
            ok: "Usar este banco", cancelar: usaveis ? "Cancelar" : "Fechar",
            lista: lista.map(function (x) {
                return { valor: x, titulo: x.exibir, texto: x.ok ? "Abre e tem a tabela de produtos → " + x.host + ":" + x.caminho : x.motivo, desabilitado: !x.ok };
            }),
            validar: async function (_a, _b, x) {
                var r = await api.usarBanco({ host: x.host, caminho: x.caminho });
                if (r && r.precisaSenha) return "A sessão do administrador expirou. Feche esta janela e tente novamente.";
                return r && r.ok ? null : ((r && r.mensagem) || "Não foi possível usar este banco.");
            }
        });
        if (escolha) toast("Banco escolhido: " + escolha.host + ":" + escolha.caminho + " — carregando o estoque...", 5000);
    }

    // ── Inatividade: limpa a busca e o cartão N segundos após a última ação ─
    function reiniciarInatividade() {
        clearTimeout(estado.timerInatividade);
        var s = estado.cfg ? Number(estado.cfg.limparAposSeg) : 60;
        if (!(s > 0)) return;
        estado.timerInatividade = setTimeout(function () {
            if (estado.painel || estado.modal) { reiniciarInatividade(); return; }
            if (!q.value && $("cartao").hidden) return;
            q.value = "";
            $("bLimpar").hidden = true;
            fecharCartao(false);
            buscar(1);
            focarBusca(false);
        }, s * 1000);
    }
    function atividade() {
        reiniciarInatividade();
        agendarFoco();
        if (estado.cfg && estado.cfg.ocultarCursor) {
            document.body.classList.remove("sem-cursor");
            clearTimeout(estado.timerCursor);
            estado.timerCursor = setTimeout(function () { document.body.classList.add("sem-cursor"); }, 4000);
        }
    }
    ["keydown", "keyup", "input", "mousedown", "wheel", "touchstart"].forEach(function (ev) { document.addEventListener(ev, atividade, true); });
    document.addEventListener("mousemove", function () { if (estado.cfg && estado.cfg.ocultarCursor) atividade(); }, true);

    // ── Eventos ──────────────────────────────────────────────────────────────
    q.addEventListener("paste", zerarLeitura);
    q.addEventListener("input", function (e) {
        if (e.inputType === "insertText" && ehDoLeitor(LEITOR_MINIMO)) usarSoALeitura();
        $("bLimpar").hidden = !q.value;
        // Voltou a digitar (ou o leitor começou outra leitura): o cartão ampliado fecha.
        if (!$("cartao").hidden) fecharCartao(false);
        clearTimeout(estado.debounce);
        estado.debounce = setTimeout(function () { buscar(1); }, 220);
    });
    q.addEventListener("keydown", function (e) {
        var tab = e.key === "Tab" && !e.shiftKey && estado.cfg && estado.cfg.tabComoEnter && q.value.trim();
        if (e.key === "Enter" || tab) {
            e.preventDefault();
            clearTimeout(estado.debounce);
            buscar(1, true);
        }
    });
    $("bLimpar").addEventListener("click", function () { q.value = ""; $("bLimpar").hidden = true; fecharCartao(false); buscar(1); focarBusca(false); });

    ["fEst", "fOrd", "fCon", "fAtv"].forEach(function (id) {
        $(id).addEventListener("change", function () {
            guardar(id, $(id).type === "checkbox" ? $(id).checked : $(id).value);
            buscar(1);
            focarBusca(false);
        });
    });

    $("corpo").addEventListener("click", function (e) {
        var tr = e.target.closest("tr[data-idx]");
        if (!tr) return;
        var it = estado.itens[Number(tr.getAttribute("data-idx"))];
        if (it) { abrirCartao(it); $("principal").scrollTop = 0; }
        focarBusca(false);
    });
    $("bMais").addEventListener("click", function () { buscar(estado.pagina + 1); focarBusca(false); });
    $("bTopo").addEventListener("click", function () {
        var m = $("principal");
        try { m.scrollTo({ top: 0, behavior: document.body.classList.contains("leve") ? "auto" : "smooth" }); } catch (_) { m.scrollTop = 0; }
        focarBusca(false);
    });
    $("principal").addEventListener("scroll", function () {
        var m = $("principal");
        $("bTopo").hidden = m.scrollTop < 600;
        if (!$("bMais").hidden && m.scrollTop + m.clientHeight > m.scrollHeight - 300 && !buscar.carregandoMais) {
            buscar.carregandoMais = true;
            buscar(estado.pagina + 1).then(function () { buscar.carregandoMais = false; }, function () { buscar.carregandoMais = false; });
        }
    });
    $("bFecharCartao").addEventListener("click", function () { fecharCartao(false); focarBusca(true); });

    /**
     * Atualizar/F5. No Instantâneo e na Cópia do banco, a atualização só sai depois
     * de confirmada (a cópia gbak pesa no servidor do caixa e leva minutos); a
     * Leitura direta atualiza imediatamente.
     */
    async function atualizarAgora() {
        var s = estado.status || {};
        if (s.copia && s.copia.emAndamento) { toast("Já existe uma cópia do banco em andamento — acompanhe pela barra abaixo do topo.", 4000); return; }
        if (s.ocupado) { toast("O estoque já está sendo atualizado.", 3000); return; }
        if (s.modo !== "direto" && s.itens) {
            var gbak = s.metodoEfetivo === "gbak";
            var est = s.copia && s.copia.estimativaMs > 0 ? s.copia.estimativaMs : 0;
            var proxima = s.proximaEm && s.proximaEm > Date.now() ? new Date(s.proximaEm) : null;
            var hora = proxima ? String(proxima.getHours()).padStart(2, "0") + ":" + String(proxima.getMinutes()).padStart(2, "0") : "";
            // Mesmo dia: "para as 06:30"; outro dia: "para 17/11/2026, às 06:30".
            if (hora) hora = proxima.toDateString() !== new Date().toDateString() ? proxima.toLocaleDateString("pt-BR") + ", às " + hora : "as " + hora;
            var texto = gbak
                ? "Isto faz agora uma CÓPIA COMPLETA do banco de dados: backup no servidor e restauração neste computador. " +
                  (est ? "A última cópia levou cerca de " + fmtDuracao(est) + ". " : "Pode levar alguns minutos. ") +
                  "Enquanto copia, o servidor do caixa fica um pouco mais lento; a consulta continua funcionando com o estoque atual."
                : "Isto lê agora a tabela de produtos no servidor (leitura instantânea). Leva alguns segundos e a consulta continua funcionando.";
            if (hora) texto += (gbak ? " A próxima cópia automática já está marcada para " : " A próxima leitura automática já está marcada para ") + hora + ".";
            var ok = await perguntar(gbak
                ? { titulo: "Fazer uma nova cópia do banco agora?", texto: texto, ok: "Sim, copiar agora", cancelar: "Não" }
                : { titulo: "Ler o estoque do servidor agora?", texto: texto, ok: "Sim, ler agora", cancelar: "Não" });
            if (!ok) return;
        }
        api.atualizar();
        toast("Atualizando o estoque...");
    }
    $("bAtualizar").addEventListener("click", function () { focarBusca(false); atualizarAgora(); });
    $("bConfig").addEventListener("click", function () { abrirPainel(); });
    $("estado").addEventListener("click", function () { abrirPainel("banco"); });
    $("bVazioProcurar").addEventListener("click", function () { abrirPainel("banco"); });
    $("bVazioTentar").addEventListener("click", function () { api.atualizar(); });
    $("bVazioOutros").addEventListener("click", function () { escolherOutroFdb(); });
    $("bOutrosFdb").addEventListener("click", function () { escolherOutroFdb(); });
    $("bInstalarFb").addEventListener("click", function () { perguntarFirebird(true); });
    $("cfgMeta").addEventListener("change", desenharDicaMeta);
    $("bVazioConfig").addEventListener("click", function () { abrirPainel("banco"); });

    $("abas").addEventListener("click", function (e) { var b = e.target.closest("button[data-aba]"); if (b) trocarAba(b.getAttribute("data-aba")); });
    $("fundo").addEventListener("click", fecharPainel);
    $("bFecharPainel").addEventListener("click", fecharPainel);
    $("bCancelar").addEventListener("click", fecharPainel);
    $("bSalvar").addEventListener("click", function () {
        var o = lerFormulario();
        if (o.copiaAgenda === "diaria" && !normalizarHora(o.copiaHorario)) {
            toast("Informe o horário da cópia diária (Configurações → Consulta).", 5000);
            trocarAba("consulta");
            setTimeout(function () { try { $("cfgHorario").focus(); } catch (_) {} }, 50);
            return;
        }
        salvarConfig(o, true);
    });
    $("cfgAgenda").addEventListener("change", function () { estado.agendaDefinida = true; marcarModo(); });
    // Atualizações: verificar e mudar a frequência são livres; baixar e instalar exige a senha.
    $("bVerificarAtualiz").addEventListener("click", async function () {
        $("bVerificarAtualiz").disabled = true;
        var r = null;
        try { r = await api.verificarAtualizacoes(); } catch (_) {}
        if (r && r.estado) desenharAtualiz(r.estado);
        if (r && r.ok === false && r.mensagem) toast(r.mensagem, 4000);
        else if (r && r.estado) toast(r.estado.versaoNova ? "Nova versão disponível: " + r.estado.versaoNova + "." : r.estado.erro ? r.estado.erro : "Esta é a versão mais recente.", 4000);
        $("bVerificarAtualiz").disabled = !!(estado.atualiz && (estado.atualiz.verificando || estado.atualiz.baixando));
    });
    $("cfgAtualizFreq").addEventListener("change", async function () {
        var v = $("cfgAtualizFreq").value;
        if (await salvarConfig({ atualizacoesFrequencia: v }, false))
            toast(v === "nunca" ? "Verificação automática desligada (use Verificar agora)." : "Frequência da verificação salva.", 3000);
    });
    $("bInstalarAtualiz").addEventListener("click", async function () {
        var st = estado.atualiz || {};
        if (!st.versaoNova) return;
        if (!(await garantirAdmin("Digite a senha do administrador para baixar e instalar a atualização."))) return;
        var modo = "silencioso";
        if (st.portatil) {
            var sim = await perguntar({
                titulo: "Atualizar para a versão " + st.versaoNova + "?",
                texto: "A atualização é automática: o aplicativo baixa a versão portátil nova (cerca de 70 a 135 MB) para a mesma pasta da atual, confere a impressão digital SHA-256, fecha este aplicativo e abre a versão nova. A pasta de dados (configurações, senha e estoque salvo) é mantida.",
                ok: "Atualizar agora", cancelar: "Cancelar"
            });
            if (!sim) return;
        } else {
            modo = await perguntar({
                titulo: "Atualizar para a versão " + st.versaoNova + "?",
                texto: "A atualização é automática: o aplicativo baixa o instalador da versão nova (cerca de 70 a 145 MB), confere a impressão digital SHA-256 e instala. Configurações, senha e estoque salvo são mantidos. Escolha como instalar:",
                lista: [
                    { valor: "silencioso", titulo: "Silenciosa (recomendada)", texto: "Instala sem janelas e reabre o aplicativo automaticamente em alguns instantes. O Windows pode pedir permissão, se o aplicativo foi instalado para todos os usuários." },
                    { valor: "detalhado", titulo: "Com todos os detalhes", texto: "Abre o instalador com todas as etapas, para acompanhar a instalação. Ao terminar, o aplicativo é reaberto." }
                ],
                selecionado: (estado.cfg && estado.cfg.atualizacoesModo) || "silencioso",
                ok: "Atualizar agora", cancelar: "Cancelar"
            });
            if (modo == null) return;
        }
        var r = null;
        try { r = await api.instalarAtualizacao({ modo: modo }); } catch (e) { r = { ok: false, mensagem: String(e && e.message || e) }; }
        if (await resultadoAdmin(r))
            toast(st.portatil ? "Atualização conferida. A versão nova será aberta em alguns instantes."
                : modo === "detalhado" ? "Atualização conferida. O instalador será aberto em alguns instantes."
                : "Atualização conferida. Instalando sem janelas; o aplicativo será reaberto automaticamente em alguns instantes.", 8000);
    });
    $("cfgHorario").addEventListener("change", function () { estado.agendaDefinida = true; });
    // Primeiro uso da Cópia do banco (ainda sem agenda): pergunta ao escolher o cartão.
    var cartaoCopia = document.querySelector('input[name="modo"][value="copia"]');
    if (cartaoCopia) cartaoCopia.addEventListener("change", async function () {
        if (!cartaoCopia.checked || estado.agendaDefinida || !livre()) return;
        var a = await perguntarAgendaCopia();
        if (a) aplicarAgendaNoFormulario(a);
        else if (!(estado.cfg && estado.cfg.copiaAgendaAdiada)) await adiarAgenda();
    });
    $("bDesbloquear").addEventListener("click", desbloquear);
    $("travaSenha").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); desbloquear(); } });
    var radios = document.querySelectorAll('input[name="modo"]');
    for (var r = 0; r < radios.length; r++) radios[r].addEventListener("change", marcarModo);
    $("cfgVolume").addEventListener("input", function () { $("oVolume").textContent = $("cfgVolume").value + "%"; });
    $("bTestarSom").addEventListener("click", function () { bipe("ok", Number($("cfgVolume").value) || 100); });
    $("cfgZoom").addEventListener("input", function () { $("oZoom").textContent = Math.round(Number($("cfgZoom").value) * 100) + "%"; });
    $("bVerSenha").addEventListener("click", function () { var p = $("cfgPass"); p.type = p.type === "password" ? "text" : "password"; $("bVerSenha").textContent = p.type === "password" ? "Ver" : "Ocultar"; });
    $("bProcurar").addEventListener("click", async function () {
        $("bProcurar").disabled = true;
        toast("Procurando o banco na rede e nesta máquina...", 5000);
        try {
            var ok = await api.procurarBanco();
            if (ok && ok.precisaSenha) { await atualizarAdmin(); return; }
            estado.cfg = await api.lerConfig();
            preencherFormulario(estado.cfg);
            toast(ok ? "Banco encontrado." : "Banco não encontrado — veja o motivo em Situação.", 5000);
        } finally { $("bProcurar").disabled = false; }
    });
    $("bCancelarCopia").addEventListener("click", function () { api.cancelarCopia(); toast("Cópia cancelada."); });
    $("bAtualizarDiag").addEventListener("click", async function () { await carregarLeituras(); toast("Leituras recarregadas."); });
    $("bCopiarDiag").addEventListener("click", async function () {
        try {
            var r = await api.copiarDiagnostico();
            toast(r && r.ok ? "Diagnóstico copiado (" + r.caracteres + " caracteres)." : ((r && r.mensagem) || "Não foi possível copiar."), 4000);
        } catch (_) { toast("Não foi possível copiar."); }
    });
    $("bEnviarDiag").addEventListener("click", async function () {
        // A aba Diagnóstico é pública (não tem campo de senha): a senha é pedida em uma janela, só se houver.
        if (!(await garantirAdmin("Digite a senha do administrador para enviar o diagnóstico."))) return;
        var ok = await perguntar({
            titulo: "Enviar o diagnóstico ao GitHub",
            texto: "O aplicativo copia o diagnóstico e abre, no navegador, a página de novo relato (issue) do projeto. O texto traz o endereço do servidor e o caminho do banco, os produtos lidos e o registro recente, mas nenhuma senha. Cole o texto (Ctrl+V), confira e envie. Nada é enviado automaticamente.",
            ok: "Copiar e abrir o GitHub", cancelar: "Cancelar"
        });
        if (!ok) return;
        $("bEnviarDiag").disabled = true;
        try {
            var r = await api.enviarDiagnostico();
            if (r && r.precisaSenha) { await atualizarAdmin(); toast("Digite a senha do administrador e tente novamente.", 5000); return; }
            if (r && r.ok) toast(r.demonstracao ? "Diagnóstico copiado. Modo demonstração: o navegador não foi aberto." : "Diagnóstico copiado. Cole-o (Ctrl+V) na página do GitHub, confira e envie.", 7000);
            else toast((r && r.mensagem) || "Não foi possível enviar.", 7000);
        } catch (_) { toast("Não foi possível enviar."); }
        finally { $("bEnviarDiag").disabled = false; }
    });
    $("bCopiarLog").addEventListener("click", function () {
        try { navigator.clipboard.writeText($("log").textContent).then(function () { toast("Log copiado."); }, function () { toast("Não foi possível copiar."); }); }
        catch (_) { toast("Não foi possível copiar."); }
    });

    // Administrador
    var resultadoAdmin = async function (r, ok) {
        if (r && r.precisaSenha) { await atualizarAdmin(); toast("A sessão do administrador expirou. Digite a senha novamente."); return false; }
        if (r && r.ok === false) { toast(r.mensagem || "Não foi possível."); return false; }
        if (ok) toast(ok);
        return true;
    };
    $("bTrocarSenha").addEventListener("click", async function () {
        var n1 = $("admNova").value, n2 = $("admNova2").value;
        if (n1.length < 4) { toast("A senha precisa ter pelo menos 4 caracteres."); return; }
        if (n1 !== n2) { toast("As duas senhas não são iguais."); return; }
        var r = await api.definirSenha({ nova: n1 });
        $("admNova").value = ""; $("admNova2").value = "";
        if (await resultadoAdmin(r, "Senha do administrador trocada.")) { estado.admin = r.estado; desenharInfoAdmin(); desenharTrava(); }
    });
    $("bRemoverSenha").addEventListener("click", async function () {
        var sim = await perguntar({ titulo: "Remover a senha do administrador?", texto: "Sem senha, qualquer pessoa pode mudar as configurações, exportar e sair do aplicativo.", ok: "Remover a senha" });
        if (!sim) return;
        var r = await api.removerSenha();
        if (await resultadoAdmin(r, "Senha removida: tudo fica livre.")) { estado.admin = r.estado; desenharInfoAdmin(); desenharTrava(); }
    });
    $("bCsv").addEventListener("click", async function () {
        var r = await api.exportarCsv(parametros(1));
        if (r && r.ok) toast(r.linhas.toLocaleString("pt-BR") + " itens exportados.");
        else if (r && !r.cancelado) await resultadoAdmin(r);
    });
    $("bPasta").addEventListener("click", async function () { await resultadoAdmin(await api.abrirPastaDados()); });
    $("bAutoexcluir").addEventListener("click", async function () {
        var sim = await perguntar({
            titulo: "Apagar esta versão portátil?",
            texto: "O aplicativo fecha e, em seguida, apaga para sempre: o arquivo .exe da versão portátil, a pasta de dados dela (configurações, senha, log e estoque salvo), as cópias do banco feitas neste computador e os instaladores baixados. O aplicativo também deixa de iniciar com o Windows. Esta ação não pode ser desfeita. O banco de dados do servidor não é alterado.",
            ok: "Apagar tudo e fechar", cancelar: "Cancelar"
        });
        if (!sim) return;
        var r = await api.autoexcluir();
        if (await resultadoAdmin(r)) toast("Apagando a versão portátil...", 5000);
    });
    $("bManutencao").addEventListener("click", async function () {
        var r = await api.manutencao(!(estado.admin && estado.admin.manutencao));
        if (!r || r.ok === false) { await resultadoAdmin(r); return; }
        estado.admin = r;
        desenharInfoAdmin();
        toast(r.manutencao ? "Modo manutenção: a tela cheia foi suspensa até você voltar ou reiniciar." : "Tela cheia de volta.");
    });
    $("bReiniciarApp").addEventListener("click", async function () { await resultadoAdmin(await api.reiniciar()); });
    $("bSairApp").addEventListener("click", function () { pedirSaida(); });
    $("bBloquear").addEventListener("click", async function () { estado.admin = await api.bloquear(); trocarAba(estado.aba); });

    // Teclado: atalhos e o leitor de código de barras.
    document.addEventListener("keydown", function (e) {
        if (estado.modal) { if (perguntar.tecla) perguntar.tecla(e); return; }
        var k = e.key;
        if (k === "Escape") {
            if (estado.painel) { fecharPainel(); e.preventDefault(); return; }
            if (!$("cartao").hidden) { fecharCartao(false); focarBusca(true); e.preventDefault(); return; }
            if (document.activeElement === q && q.value) { q.value = ""; $("bLimpar").hidden = true; buscar(1); e.preventDefault(); }
            return;
        }
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && (k === "q" || k === "Q")) { e.preventDefault(); pedirSaida(); return; }
        if (k === "F5") { e.preventDefault(); atualizarAgora(); return; }
        if (k === "F10" || (e.ctrlKey && k === ",")) { e.preventDefault(); if (estado.painel) fecharPainel(); else abrirPainel(); return; }
        if (k === "F2" || k === "F3" || (e.ctrlKey && (k === "f" || k === "F"))) { e.preventDefault(); fecharPainel(); focarBusca(true); return; }
        if (e.ctrlKey && (k === "=" || k === "+" || k === "-" || k === "0")) {
            e.preventDefault();
            var z = estado.cfg ? estado.cfg.zoom : 1;
            z = k === "0" ? 1 : Math.round((z + (k === "-" ? -0.1 : 0.1)) * 100) / 100;
            api.zoom(z).then(function (novo) { if (estado.cfg) estado.cfg.zoom = novo; toast("Tamanho do texto: " + Math.round(novo * 100) + "%", 1200); });
            return;
        }
        // Tecla de texto fora de um campo (ex.: leitura com o foco num botão): vai para a busca.
        if (!estado.painel && k.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey && !ehCampoDeTexto(document.activeElement)) {
            q.focus();
            q.select();
        }
        // Depois do foco: a primeira tecla de uma leitura feita fora do campo também conta.
        if (!estado.painel && document.activeElement === q) acompanharLeitor(e); else zerarLeitura();
    }, true);

    // ── Início ───────────────────────────────────────────────────────────────
    async function iniciar() {
        $("fEst").value = ler("fEst", "todos");
        $("fOrd").value = ler("fOrd", "");
        $("fCon").checked = ler("fCon", true) !== false;
        $("fAtv").checked = !!ler("fAtv", false);
        try { estado.info = await api.info(); } catch (_) {}
        try { if (estado.info && estado.info.versao) $("versaoApp").textContent = "v" + estado.info.versao; } catch (_) {}
        try { api.aoAtualizacoes(desenharAtualiz); desenharAtualiz(await api.atualizacoesEstado()); } catch (_) {}
        try { estado.cfg = await api.lerConfig(); aplicarAparencia(estado.cfg); } catch (_) {}
        api.aoStatus(desenharStatus);
        api.aoPedirSaida(function () { pedirSaida(); });
        api.aoDadosNovos(function () {
            // Estoque novo: refaz a busca atual sem mexer no que a pessoa digitou.
            buscar(1);
            if (estado.cartao) abrirCartao(Object.assign({}, estado.cartao, { versao: "" }));
        });
        api.aoLog(function (linha) {
            if (!estado.logAberto) return;
            var el = $("log");
            var noFim = el.scrollTop + el.clientHeight >= el.scrollHeight - 30;
            el.textContent += (el.textContent ? "\n" : "") + linha;
            if (noFim) el.scrollTop = 1e9;
        });
        try { desenharStatus(await api.status()); } catch (_) {}
        if (estado.info && estado.info.demo) toast("Modo demonstração: produtos de exemplo, sem banco.", 5000);
        await buscar(1);
        focarBusca(false);
        try {
            await atualizarAdmin();
            var recemCriada = false, metaEscolhida = null;
            // Primeira abertura (sem configuração inicial e sem senha): nome da loja e senha opcional.
            if (!(estado.cfg && estado.cfg.configInicial) && !(estado.admin && estado.admin.temSenha)) recemCriada = await configuracaoInicial();
            if (!(estado.info && estado.info.demo)) {
                var c = estado.cfg || {}, st = estado.status || {};
                if (!c.metaBusca && (recemCriada || !st.fonte)) metaEscolhida = await perguntarMeta();
                // O Firebird deste computador só interessa à cópia completa (gbak).
                if (c.modo === "copia" && c.metodoCopia !== "instantaneo") await perguntarFirebird(false);
                // Cópia do banco sem agenda escolhida: intervalos de horas ou uma vez ao dia.
                await talvezPerguntarAgenda();
            }
            // Configuração inicial terminou: com senha, a tela volta a ser pública.
            // Exceção: "Seleção manual" abriu a aba Banco de dados para o administrador preencher;
            // o desbloqueio termina ao fechar as configurações (ou em 5 minutos).
            if (recemCriada && metaEscolhida !== "manual") { try { estado.admin = await api.bloquear(); } catch (_) {} }
        } finally {
            estado.iniciando = false;
            focarBusca(true);
            agendarFoco();
            talvezPerguntarOutros();
        }
    }
    iniciar();
})();
