# Regras do projeto

## Ciclo de verificação

Antes de entregar qualquer tarefa: 1) rode os testes e o lint; 2) releia o que mudou e compare com o pedido; 3) se algo falhar, corrija e verifique de novo; 4) só entregue quando tudo passar, com um resumo do que foi conferido.

## Delegação de tarefas

A sessão principal (Opus) planeja, decide e entrega; o trabalho é distribuído conforme a dificuldade:

- **Tarefas simples** (edição pontual, busca, renomeação, ajuste de texto, conferência mecânica): delegar ao `executor` (Haiku) ou ao `executor-sonnet` (Sonnet), em paralelo quando forem independentes.
- **Tarefas que exigem algum raciocínio, mas não muito** (mudança localizada com lógica simples, teste novo, correção de bug já diagnosticado): delegar ao `executor-sonnet` (Sonnet).
- **Tarefas que exigem mais raciocínio** (planejamento, arquitetura, diagnóstico difícil, segurança, mudanças em vários arquivos com risco de regressão, decisões que afetam as regras deste arquivo): ficam com a sessão principal (Opus).
- **Revisão:** o `revisor` (Sonnet, somente leitura) confere o trabalho delegado. A sessão principal continua responsável pelo ciclo de verificação e pela entrega.
- Cada delegação leva o pedido completo e as regras deste arquivo que se aplicam; o resultado delegado é conferido antes de ser aceito.

As definições abaixo estão em `.claude/agents/executor.md`, `.claude/agents/executor-sonnet.md`, `.claude/agents/revisor.md` e `.claude/skills/verificar/SKILL.md`. Em caso de divergência, valem os arquivos.

**executor:**

```md
---
name: executor
description: Executa uma tarefa simples, pequena e bem definida (edição pontual, busca, renomeação, ajuste de texto, conferência mecânica)
model: haiku
effort: max
---

Faça somente a tarefa pedida.

Se o pedido estiver ambíguo, pare e pergunte antes de alterar qualquer coisa.

Ao terminar, informe:
- o que mudou (arquivos e trechos alterados);
- o que falta ou não pôde ser feito, com o motivo.
```

**executor-sonnet:**

```md
---
name: executor-sonnet
description: Executa uma tarefa que exige algum raciocínio, mas não planejamento amplo (mudança localizada com lógica simples, teste novo, correção de bug já diagnosticado)
model: sonnet
effort: max
---

Faça somente a tarefa pedida.

Se o pedido estiver ambíguo, pare e pergunte antes de alterar qualquer coisa.

Ao terminar, informe:
- o que mudou (arquivos e trechos alterados);
- o que falta ou não pôde ser feito, com o motivo.
```

**revisor:**

```md
---
name: revisor
description: Revisa o trabalho feito por outros agentes, apenas lendo e apontando problemas
model: sonnet
effort: max
tools: Read, Grep, Glob
---

Você é um revisor somente leitura. Não edite, crie nem apague arquivos.

Ao revisar:
1. Compare o resultado com o pedido original, ponto por ponto.
2. Procure bugs, casos de borda sem tratamento, erros de sintaxe e testes faltando.
3. Para cada problema, informe o caminho do arquivo, a linha e a gravidade (crítico, importante ou menor).

Se não houver problemas, diga isso explicitamente e liste o que foi conferido.
```

**skill `verificar`:**

```md
---
name: verificar
description: Ciclo de verificação obrigatório antes de entregar qualquer tarefa
---

# Verificar antes de entregar

Use esta skill antes de dar qualquer tarefa por concluída.

## Passos

1. Rode os testes do projeto. Se não houver testes, diga isso explicitamente.
2. Rode o lint ou o formatador do projeto. Se não houver, diga isso explicitamente.
3. Releia cada arquivo alterado e compare com o pedido original, ponto por ponto.
4. Se algo falhar, corrija a causa (não só o sintoma) e volte ao passo 1.
5. Só entregue quando tudo passar. Inclua um resumo do que foi conferido e do que ficou pendente.

## Checagens extras

- Procure erros de sintaxe, variáveis não definidas, caminhos errados e casos de borda (vazio, nulo, zero, valor muito grande).
- Não declare sucesso sem ter executado a verificação.

## Manutenção

Se um mesmo erro se repetir, atualize esta skill com a verificação que teria evitado o erro.
```

- **Plano sempre visível:** em toda tarefa com três ou mais etapas, manter a lista de tarefas (`TaskCreate`/`TaskUpdate`) atualizada a cada etapa, para o dono do repositório acompanhar.
- **Idioma:** sempre pt-BR — respostas, código, comentários, mensagens de commit e PR, textos da tela.
- **Somente leitura no banco:** o aplicativo nunca escreve no banco Firebird do sistema da loja. Só `SELECT`/`WITH`, sempre pela conexão blindada de `src/firebird.js` (trava de comando + transação `readOnly`, READ COMMITTED + REC_VERSION, sem espera). Nada de `UPDATE`/`INSERT`/`DELETE`, índices, DDL ou colocar o banco em modo somente leitura — a trava vale só para as conexões deste aplicativo, nunca para o PDV.
- **Meta da busca e varredura completa:** a descoberta (`src/localizar-banco.js`) pergunta a meta (`metaBusca`): "rede" (padrão) testa o servidor da rede antes do Firebird desta máquina (`127.0.0.1` por último); "local" testa esta máquina primeiro; "manual" (Seleção manual) desliga a busca automática — o administrador informa servidor e caminho (o caminho ainda pode ser procurado no servidor informado). Nos dois casos varre tudo (disco local, pastas compartilhadas, rede inteira). Sozinha, só adota arquivos chamados `SMALL.FDB`; se não houver nenhum, mostra os outros `.FDB` achados para o administrador escolher (abertos só para leitura). O `SMALL.FDB` **pode ser procurado** nas pastas compartilhadas/unidades de rede (só listar a pasta, com prazo) para descobrir o servidor e o caminho; mas o banco é sempre **aberto pelo Firebird do servidor** (`SERVIDOR:C:\...\SMALL.FDB`), nunca pela pasta compartilhada.
- **Modos:** "Instantâneo" é o padrão (modo cópia com `metodoCopia` "instantaneo": um SELECT somente leitura a cada intervalo e ao abrir o aplicativo, e o produto aberto no cartão é relido ao vivo — nunca na "Cópia do banco"); "Cópia do banco" (gbak) e "Leitura direta" são opcionais. Mudança num modo não pode quebrar os outros. Uma atualização nunca dispara outra em seguida (só Atualizar/F5 ou banco trocado). Agenda (`copiaAgenda`/`copiaHorario`) só na Cópia do banco: em intervalos de horas ou uma vez ao dia no horário escolhido (perguntada no primeiro uso e editável em Configurações → Consulta); o Instantâneo usa só o intervalo. A agenda é persistente: falha nunca espera o próximo horário — tenta novamente (30 s a 10 min; cancelada pelo tempo máximo, 30 min) até concluir. Nenhuma pergunta pode prender a tela pública (com senha, nada é perguntado na abertura).
- **Atualizações do aplicativo:** aba pública "Atualizações" (verificar agora, no máximo uma por minuto; frequência diária/semanal/mensal/nunca, livre); baixar e instalar só com a senha, SHA-256 conferido pelo `SHA256SUMS.txt` da Release (sem a API do GitHub), só versão maior, mesma variante/arquitetura/tipo, saída autorizada antes do instalador; instalação automática silenciosa (`/S --updated --force-run`, reabre o aplicativo) ou com todos os detalhes, e o aplicativo é aberto depois do instalador (se a instalação for cancelada ou a permissão do Windows for negada, a versão atual volta a abrir; nunca prometer mais do que isso). A verificação nunca interrompe a tela pública (só a marca discreta ao lado da versão) e nunca baixa sozinha; sem internet, nada muda. O endereço da página de versões nunca aparece na tela.
- **Firebird deste computador:** opcional e **na versão do servidor** (lida por um SELECT de uma linha). Não existe → a tela oferece instalar; existe mas é mais antigo que o do servidor → oferece trocar (desinstala o antigo e instala o novo). Sempre com confirmação clara, a senha e a permissão do Windows; instaladores oficiais 2.5/3.0/4.0/5.0 com SHA-256 fixado em `src/instalar-firebird.js`. A troca é recusada se o banco em uso estiver neste computador. Nunca mexer no Firebird do servidor.
- **Quiosque e administrador:** a tela é pública (clientes usam). Tela cheia permanente, persistência pelo `src/vigia.js` (reabre em 1 a 2 s), uma instância só. A senha do administrador é **opcional** (configuração inicial pede nome da loja e senha, os dois opcionais): com senha, saída e configurações só com ela; sem senha, tudo fica livre. Toda ação sensível é conferida no **processo principal** (`exigirAdmin` em `main.js`), nunca só na tela; chave nova do config que não seja visual entra em `SENSIVEIS` automaticamente (só `PUBLICAS` ficam livres; exceção deliberada: `atualizacoesFrequencia`, a frequência da verificação de atualizações). A senha fica só como *hash* PBKDF2. O quiosque é transparente e reversível: o vigia aparece no Gerenciador de Tarefas, termina com a saída autorizada ou com a persistência desligada, o aplicativo não o recria enquanto está aberto, e desligar/reiniciar o Windows nunca é bloqueado.
- **Leitores de código de barras (USB/Bluetooth, modo teclado, inclusive 2D; suporte, não a finalidade do projeto; QR Code só quando contém exatamente o código/EAN/referência — nunca anunciar suporte a QR Code além disso):** o campo de busca fica sempre em foco (abre com foco nele; perdido na tela principal, volta 30 s após a última ação), o texto é selecionado depois de cada leitura e o produto lido abre no cartão de preço. Não existe leitor por câmera neste projeto.
- **PCs antigos e novos:** o código precisa rodar no Electron 44 (Windows 10/11 x64) **e** no Electron 22.3.27 (Windows 7/8/8.1 e 32 bits): Node 16 no processo principal e Chromium 108 na tela. Proibido: `structuredClone`, `Array.prototype.findLast`, `fetch` no processo principal, CSS aninhado, `color-mix`, `:has()`. Testar a tela nos dois quando mudar `ui/`.
- **Código à prova de erros:** antes de entregar, procurar bugs e cenários de erro no próprio diff (rede caindo, servidor desligado, pasta de rede lenta, banco sem a tabela, senha errada, config estragado, Windows 7, 32 bits, sem Firebird local) e corrigir. Toda leitura de rede tem prazo; nada pode congelar a janela.
- **Changelog:** o cabeçalho de cada arquivo traz só a entrada da versão atual (mais a linha "Histórico completo das versões: CHANGELOG.md no repositório."). O histórico completo fica no `CHANGELOG.md`: nova entrada no topo da seção do arquivo e tabela de versões atualizada. Toda mudança de código sobe a versão do arquivo; mudança percebida pelo usuário sobe também a `version` do `package.json` (versão do aplicativo).
- **README sempre atualizado:** toda mudança que o usuário perceba (recurso, tela, opção, chave do config, arquivo, dependência, versão, quantidade de testes) atualiza o `README.md` no mesmo PR — badges, "Tecnologias e bibliotecas", "Uso no dia a dia", configuração e solução de problemas. Escrito para quem não é técnico.
- **Nada desatualizado (README, CHANGELOG e textos da tela):** antes de entregar, reler o README **inteiro** contra o código atual — o resumo do topo, a tabela de recursos, a instalação, o "Uso no dia a dia", as tabelas de configuração (padrões e `versaoConfig`), os modos, o Firebird, os arquivos e a solução de problemas. Quando um padrão, um nome ou um comportamento muda (ex.: o modo padrão virou o **Instantâneo**; "Cópia do banco" é opcional), procurar e corrigir **todas** as menções antigas (`grep`), também nos textos da tela, nas mensagens do log e nos comentários. Os nomes dos modos são sempre os da tela: **Instantâneo** (padrão), **Cópia do banco** e **Leitura direta**.
- **Textos formais e sem erros:** todo texto (tela, mensagens, log, README, CHANGELOG, comentários, commits e PRs) é revisado antes de entregar: ortografia, acentuação, concordância e pontuação corretas, em **linguagem formal** — sem gírias nem expressões coloquiais ("tudo bem", "dá para", "de novo", "sozinho", "qualquer coisa", "tira da busca"); use "é possível", "novamente", "automaticamente", "qualquer trecho", "exclui da busca". Nomes de botões e opções descrevem a ação de forma clara e formal (ex.: "Seleção manual", "Decidir mais tarde", "Tentar novamente"). Texto informal encontrado em qualquer lugar é corrigido no mesmo PR.
- **Projeto neutro e autônomo:** telas, mensagens, comentários, testes e documentação sem nomes de sistemas, marcas, lojas, pessoas ou outros projetos (ex.: "RAÇÃO GATO 1KG", "FORNECEDOR A", "SERVIDOR", "sistema de gestão") — nem no código: a busca do banco é genérica, sem nome de pasta de instalação de fabricante (só o nome do arquivo `SMALL.FDB`). Créditos só do autor (veja "Créditos").
- **Arquivos do Windows:** `.bat` em ASCII com CRLF.
- **Antes de entregar:** `npm test` verde; validar a tela com Playwright + Electron em modo `--demo` (Electron 44 e 22) quando `ui/`, `main.js` ou `preload.js` mudarem; gerar os instaladores (`electron-builder`) quando a configuração do build mudar.
- **Pull requests:** depois de abrir o PR e com os testes verdes, **fazer o merge automaticamente** (pedido do dono do repositório) — não esperar aprovação manual.
- **Créditos:** autor Ruda Gabriel — `@author Ruda Gabriel` nos cabeçalhos, Copyright do instalador e a seção "Autor e créditos" do README (explícita). Nunca nas telas do aplicativo.
