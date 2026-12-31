# Changelog

Histórico das versões de cada arquivo do Consulta Estoque, da mais nova para a mais antiga.
Dentro dos arquivos, o cabeçalho traz apenas a entrada da versão atual; o histórico completo fica aqui.

Versões em uso hoje:

| Arquivo | Versão |
|---|---|
| Aplicativo (`package.json`) | [1.11.0](#aplicativo) |
| [`main.js`](#mainjs) | 1.7.0 |
| [`preload.js`](#preloadjs) | 1.8.0 |
| [`ui/index.html`, `ui/estilo.css`, `ui/app.js`](#ui) | 1.11.0 (`app.js`); 1.8.0 (`index.html`); 1.7.0 (`estilo.css`) |
| [`src/motor.js`](#srcmotorjs) | 1.10.2 |
| [`src/firebird.js`](#srcfirebirdjs) | 1.1.1 |
| [`src/estoque-dados.js`](#srcestoque-dadosjs) | 1.3.1 |
| [`src/estoque-busca.js`](#srcestoque-buscajs) | 1.3.0 |
| [`src/localizar-banco.js`](#srclocalizar-bancojs) | 1.7.0 |
| [`src/caminhos.js`](#srccaminhosjs) | 1.0.0 |
| [`src/autoexcluir.js`](#srcautoexcluirjs) | 1.0.0 |
| [`src/atualizacoes.js`](#srcatualizacoesjs) | 1.1.0 |
| [`src/instalar-firebird.js`](#srcinstalar-firebirdjs) | 1.2.0 |
| [`src/copia-gbak.js`](#srccopia-gbakjs) | 1.3.0 |
| [`src/config.js`](#srcconfigjs) | 1.7.0 |
| [`src/vigia.js`](#srcvigiajs) | 1.1.0 |
| [`src/registro.js`](#srcregistrojs) | 1.1.0 |
| [`src/limpeza.js`](#srclimpezajs) | 1.0.0 |
| [`src/leituras.js`](#srcleiturasjs) | 1.0.0 |
| [`src/diagnostico.js`](#srcdiagnosticojs) | 1.0.0 |
| [`src/demo.js`](#srcdemojs) | 1.3.0 |
| [`electron-builder.config.js`](#electron-builderconfigjs) | 1.1.0 |
| [`build/instalador.nsh`](#buildinstaladornsh) | 1.0.0 |
| [`gerar-instalador.bat`](#gerar-instaladorbat) | 1.0.0 |
| [`ferramentas/gerar-capturas.js`, `ferramentas/gerar-marca.js`](#ferramentas) | 1.0.0 |
| [`ferramentas/descobrir-preco.js`, `ferramentas/descobrir-preco.bat`](#descobrir-preco) | 1.2.2 (`.js`); 1.2.0 (`.bat`) |
| [`.github/workflows/build.yml`](#githubworkflowsbuildyml) | 1.4.2 |

---

<a id="aplicativo"></a>

## Aplicativo

Versão do Consulta Estoque (a que aparece no instalador e em *Configurações → Diagnóstico*).

### 1.11.0 — 2026-12-31

**A leitura do código de barras apaga o que estava escrito na busca.**

- Antes, um texto digitado e não apagado se juntava ao código lido, e o produto não era encontrado.
- O leitor é reconhecido pela velocidade das teclas (em média, até 0,05 segundo entre uma e outra): com 4 caracteres ou mais seguidos de Enter (ou TAB), ou com 6 ou mais durante a própria leitura, para leitores que não enviam Enter. Uma pausa isolada do leitor não corta o código, e a digitação de uma pessoa não é afetada.

### 1.10.2 — 2026-12-23

**A busca automática passou a examinar todos os bancos antes de escolher.**

- **Causa:** o prazo de 60 segundos da comparação terminava antes do último arquivo, porque cada arquivo gera vários caminhos possíveis no servidor e os inexistentes também consomem tempo. O banco em uso, que era o sexto, não chegava a ser examinado, e a busca adotava uma cópia parada.
- **Ordem de teste:** o caminho mais provável de todos os arquivos é testado antes das alternativas de cada um.
- **Prazo da consulta da data:** passou de 12 para 30 segundos; se a data de algum banco não puder ser lida, o registro avisa.
- **Prazo da comparação:** passou para **5 minutos** depois do primeiro banco que abre, com até **12** bancos (o mesmo máximo de arquivos encontrados nas pastas). Quando o primeiro banco já tem atividade recente (até 2 dias), a busca termina imediatamente.
- **Data ilegível não é o mesmo que banco sem data:** se a data do primeiro banco não puder ser lida, os demais são examinados, e ele só cede a um banco com atividade recente, nunca a uma cópia antiga.
- **A escolha do usuário prevalece:** se o banco for informado enquanto a busca corre, ela é cancelada e o resultado é descartado.
- O registro da busca avisa quando algum caminho fica sem exame.
- **Quem usa a Seleção manual** com o banco correto não precisa alterar nada.
- 188 testes (7 novos, entre eles o cenário do servidor lento).

### 1.10.1 — 2026-12-17

**A busca automática passou a escolher o banco em uso, e não uma cópia parada.**

- **Causa do preço antigo encontrada:** quando o servidor guarda mais de um `SMALL.FDB` (o banco em uso e cópias antigas, por exemplo na raiz da pasta compartilhada), a busca adotava **o primeiro que abrisse**, mesmo que fosse uma cópia sem vendas recentes. O aplicativo lia corretamente esse arquivo, mas o preço novo estava em outro. Além disso, o limite de 5 arquivos encontrados nas pastas compartilhadas podia ser preenchido por cópias antigas, e o banco em uso nem era alcançado.
- **Agora a busca compara os bancos:** cada banco que abre informa a **data da atividade mais recente** e a busca adota o de **dados mais recentes**. Só troca quando a diferença é de **mais de 2 dias**, para que dois bancos igualmente em uso não alternem, e vale o mais recente de todos (não depende da ordem). Banco sem data nunca vence um banco com data; sem data em nenhum, vale o primeiro que abrir, como antes. O registro da busca mostra a data de cada banco, a coluna usada e o escolhido.
- **A data é descoberta automaticamente, sem lista fixa de nomes:** entre as colunas de **data** (DATE e TIMESTAMP) da tabela de produtos, o aplicativo escolhe pelo nome, na ordem: **venda, saída ou movimento**; **alteração ou atualização**; **compra, entrada ou cadastro**. Nomes em português ou em inglês, com ou sem acento. Colunas numéricas (marcadores), de texto e de vencimento, validade ou prazo são ignoradas. A venda tem preferência porque uma cópia parada pode receber alterações recentes de rotinas de importação. Cada consulta é uma leitura pequena, somente leitura, com prazo de 12 segundos; uma consulta que falha não impede a seguinte, e datas mais de 2 dias no futuro (cadastro ou relógio errado) são ignoradas.
- **Mais arquivos examinados:** o limite de arquivos encontrados nas pastas compartilhadas passou de 5 para 12 por busca, e até 10 bancos que abrem são comparados por etapa da busca (a comparação vale entre os bancos de uma mesma etapa).
- **A ferramenta de diagnóstico de preço** (`ferramentas/descobrir-preco.js`) passou a escolher o banco da mesma forma; antes, no mesmo cenário, relatava a cópia parada como o banco atual.
- **Para trocar o banco de uma instalação que já está lendo uma cópia parada:** abra *Configurações → Banco de dados* e use **Procurar o banco agora** (ou, na **Seleção manual**, informe o servidor e o caminho do banco em uso). Uma instalação que já tem banco configurado e funcionando não procura novamente automaticamente.
- Textos formais nos arquivos alterados (mensagens, comentários, testes e documentação) e cabeçalhos com apenas a entrada da versão atual.
- 181 testes (19 novos: comparação de bancos e tolerância, descoberta das colunas de data por tipo e nome, preferência da venda, falhas isoladas e limites, datas futuras, fusos horários, integração com a busca e com o motor, `caminhoNoServidor` e a ferramenta de diagnóstico).

### 1.10.0 — 2026-12-17

**Log de leitura e diagnóstico para encontrar a causa de valores antigos.**

- **Leituras recentes** (*Configurações → Diagnóstico*, área livre): uma linha de pares `chave=valor` por produto aberto no cartão, para cruzar depois com outras informações: código, código de barras, referência, descrição, preço e estoque, o valor que a lista tinha quando a leitura ao vivo trouxe outro (`lista R$…`), se o valor foi **relido ao vivo** do banco naquele instante (`via=vivo`) ou veio da **lista** da última leitura (`via=lista`, com a idade do dado e o motivo de não ter sido relido, como "releitura desligada", "cópia do banco não relê" ou "releitura falhou"), a carga da lista usada (`lista=#N`), o modo, as **colunas que mudaram** entre a lista e o banco (`mudou=`, só os nomes), cadastros repetidos (`rep=`, `repBarras=`), as datas do cadastro (`alt=`, `venda=`) e o texto lido pelo leitor (`q=`, `encontrados=`). Uma linha por carga da lista (número, itens, modo, tabela, coluna de preço, banco, data dos dados e duração), inclusive a do **estoque salvo em disco** ao abrir, e notas na abertura do aplicativo e quando o modo, o banco ou a releitura mudam. Guarda as últimas 1000 linhas e **no máximo 7 dias** (o que vier primeiro; cerca de 170 KB, nunca mais de 300 KB) em `leituras.log`, na pasta de dados, e retoma depois de reabrir o aplicativo.
- **Registros com no máximo 7 dias:** o `leituras.log` e o `consulta-estoque.log` (inclusive o arquivo rotacionado `.1`) apagam as linhas com mais de 7 dias ao abrir o aplicativo e a cada 6 horas, para nunca ocuparem o espaço do disco do usuário; o tamanho também continua limitado (2 MB por arquivo no log do aplicativo, 1000 linhas no registro de leituras). Sete dias cobrem uma semana inteira de uso e um feriado prolongado em que o quiosque fica sem ninguém, e o problema costuma ser notado dentro desse prazo.
- **Copiar o diagnóstico** (livre): copia um texto único com a versão, o modo, o banco, as colunas lidas, as leituras recentes e as linhas úteis do log. **Enviar ao GitHub** (senha do administrador, quando houver, e confirmação): copia o mesmo texto e abre, no navegador, a página de novo relato (issue) do projeto; basta colar (Ctrl+V), conferir e enviar. Nada é enviado automaticamente.
- **Privacidade do diagnóstico:** nenhuma senha (a do Firebird e a do administrador nunca entram) e nada que identifique a pessoa (a pasta de dados e o nome do usuário do Windows em caminhos são ocultados). O endereço do servidor e o caminho do banco aparecem, e a tela avisa antes de enviar.
- **Instaladores antigos:** os instaladores baixados para atualizar o aplicativo (`%TEMP%\ConsultaEstoque-atualizacao`) e para instalar ou trocar o Firebird (`%TEMP%\ConsultaEstoque-firebird`) não eram apagados e ocupavam dezenas de megabytes a cada uso. Agora, os de mais de 7 dias são apagados 5 minutos depois de abrir o aplicativo e a cada 24 horas (só arquivos de instalador e downloads incompletos, nunca outros arquivos nem subpastas; uma nova atualização baixa o arquivo novamente quando necessário).
- **Erros repetidos em uma linha:** o mesmo erro em sequência (servidor fora do ar, repetido a cada 30 segundos a 10 minutos) vira uma linha só, com `(×N, última …)`, para não expulsar as leituras dos produtos do registro de 1000 linhas.
- **Enviar ao GitHub pede a senha na própria aba:** a aba Diagnóstico é livre e não tem campo de senha; com senha definida e a sessão bloqueada, o aplicativo abre a janela da senha antes da confirmação (o processo principal continua conferindo a senha).
- **Privacidade completa:** o nome do usuário do Windows é ocultado em todo o texto do diagnóstico (banco, situação, último erro e leituras), não só no log; senha curta é mascarada apenas como palavra inteira, para não transformar pedaços de códigos e datas em `***`.
- **Gravação mais segura:** as leituras pendentes são gravadas antes de `app.exit()` (reinício, atualização, autoexclusão) e no fim da sessão do Windows; gravação que falha (disco cheio) mantém a pendência e tenta novamente; arquivos temporários de poda ou gravação interrompidas são apagados; só a instância principal poda os registros (a segunda cópia do aplicativo sai logo e não mexe neles).
- **Troca automática do banco gera nota** no registro de leituras, com o banco anterior e o novo. A contagem de cadastros repetidos (`rep=`, `repBarras=`) é calculada uma vez por carga da lista, sem percorrer a lista a cada produto aberto. O botão da aba Diagnóstico passou a se chamar **Recarregar as leituras** (não se confunde com Atualizar/F5).
- Textos revisados: linguagem formal e a página aberta no GitHub descrita como **novo relato (issue)**; `encontrados=` no lugar de `achados=`.
- 162 testes (36 novos: linhas, anel e gravação em disco, texto do diagnóstico sem segredos, endereço da página de novo relato, integração com o motor, retenção, limpeza de instaladores, erros agrupados e falhas de gravação); tela validada no Electron 44 e 22.

### 1.9.1 — 2026-12-16

**Estoque desatualizado: valores antigos na tela.**

- **Ao abrir o aplicativo**, o **Instantâneo** (e a Leitura direta) agora lê o banco logo em seguida, em vez de manter na tela o estoque salvo por até 3 horas (que aparecia como "Estoque salvo em dia"). Só não lê novamente ao abrir: a **cópia do banco (gbak)** salva ainda no prazo e qualquer estoque salvo há menos de 1 minuto (reinícios seguidos).
- **Cartão de preço ao vivo no Instantâneo:** ao abrir um produto, o estoque e o preço do instante são relidos do banco (uma consulta pequena, somente leitura; selo *Ao vivo*) e a lista passa a mostrar o valor novo. Vale a opção *Ao abrir um produto, reler estoque e preço ao vivo* (ligada por padrão). Servidor fora do ar: o cartão mostra o valor da última leitura, sem mensagem técnica, e não insiste por 1 minuto. A **Cópia do banco** continua sem tocar no servidor fora das cópias.
- **Código repetido na tabela:** a releitura de um produto só aplica a linha do mesmo produto (mesma descrição); na dúvida, mantém o valor da última leitura (antes podia aplicar a linha de outro produto).
- 96 testes (7 novos); sem mudança nas telas.

### 1.9.0 — 2026-11-17

**Atualizações do aplicativo e agenda persistente da Cópia do banco.**

- **Atualizações** (*Configurações → Atualizações*, área livre): **Verificar agora** (no máximo uma vez por minuto) e verificação automática **uma vez ao dia, por semana (padrão) ou por mês**, ou **nunca**. Qualquer pessoa pode verificar e mudar a frequência; **baixar e instalar exige a senha do administrador** e confirmação.
- **Instalação automática** (sem navegador): **silenciosa** (recomendada — sem janelas, reabre o aplicativo em alguns instantes) ou **com todos os detalhes** (o instalador com todas as etapas). Depois do instalador, o aplicativo é aberto novamente; se a instalação for cancelada ou a permissão do Windows for negada, a versão atual volta a abrir.
- O arquivo baixado é o da mesma versão do aplicativo (moderna ou legado, 64 ou 32 bits, instalador ou portátil) e é conferido pela impressão digital SHA-256 publicada com a versão. Instalador: o aplicativo fecha e o instalador abre (dados mantidos). Portátil: a versão nova fica na mesma pasta e abre no lugar da atual.
- A verificação nunca interrompe a tela pública: só uma marca discreta "versão X disponível" ao lado da versão. Sem internet, nada muda.
- **Agenda persistente:** uma cópia que falha tenta novamente até ser concluída (servidor desligado ou sem rede: 30 s a 10 min; cancelada pelo tempo máximo: 30 min), nos dois modos — antes, a cópia cancelada pelo tempo máximo esperava o dia seguinte na agenda diária.
- 89 testes; tela validada no Electron 44 e 22.

### 1.8.0 — 2026-11-16

**Agenda da Cópia do banco: em intervalos de horas ou uma vez ao dia.**

- Na primeira vez em que a **Cópia do banco** é usada (ao escolher o modo ou ao abrir o aplicativo já nesse modo), o aplicativo pergunta quando a cópia deve ser feita: **em intervalos de horas** (e quantas, de 1 a 24) ou **uma vez ao dia** (e o horário). Também é possível decidir mais tarde: a escolha fica gravada e a pergunta não volta a cada abertura. Na abertura, a pergunta só aparece com a tela liberada (sem senha); com senha, a tela pública nunca fica presa nela, e o administrador é perguntado uma vez ao abrir *Configurações → Consulta*.
- A mesma opção fica em *Configurações → Consulta → Agenda da Cópia do banco* (aparece só com a Cópia do banco escolhida).
- Uma vez ao dia: a cópia é feita no horário escolhido; se o computador estiver desligado nesse horário, ao abrir o aplicativo; depois de uma cópia, a seguinte nunca fica a menos de 1 hora.
- Só na Cópia do banco: o Instantâneo (leitura de segundos) continua com o intervalo, e a Leitura direta com a própria recarga.
- Esperas longas são rearmadas de hora em hora: suspensão do computador ou ajuste do relógio não atrasam a cópia diária.
- Atualizar/F5 informa a data quando a próxima cópia é em outro dia.
- 82 testes; tela validada no Electron 44 e 22.

### 1.7.1 — 2026-11-12

**Ajustes de tela e itens sem descrição.**

- **Itens sem descrição são ignorados** (cadastros vazios ou incompletos, como os que aparecem só com código, estoque 0 e preço simbólico): não entram na lista, na busca nem no estoque salvo. O log informa quantos foram ignorados.
- **Versão do aplicativo** ao lado do nome, no topo, em tom discreto.
- **Dicas da busca** alinhadas à esquerda.
- **Configurações → Consulta:** o texto da opção "Filtro de preço e de peso na busca" ficava quebrado em colunas; agora cada opção é um bloco de texto só, com a caixa de marcar alinhada ao topo.
- 80 testes; tela validada no Electron 44 e 22.

### 1.7.0 — 2026-11-12

**Seleção manual do banco, filtro de peso e textos formais.**

- **"Onde está o banco de dados?"** passa a ter três opções em lista — **Na rede (servidor)**, **Neste computador** e **Seleção manual** — com os botões **Confirmar** e **Decidir mais tarde**. A seleção manual desliga a busca automática (o banco escolhido nunca é trocado) e abre a aba *Banco de dados* no campo do servidor. As mesmas opções aparecem em *Configurações → Banco de dados → Localização do banco de dados*, com a explicação de cada uma.
- **Filtro de peso na busca:** `racao >9kg` (9 kg ou mais), `racao <500g` (até 500 g), com espaço, vírgula, gramas e junto com o preço. O peso é o escrito na descrição do produto. Faz parte da opção **Filtro de preço e de peso na busca**.
- **Linguagem formal** nos textos da tela, nas mensagens e no README ("Tentar novamente", "qualquer trecho", "exclui da busca", "Não trocar o servidor automaticamente"...).
- 79 testes; tela validada no Electron 44 e 22.

### 1.6.2 — 2026-11-12

**Textos em dia com o modo padrão (Instantâneo).**

- **Atualizar/F5 no Instantâneo** pergunta "Ler o estoque do servidor agora?" (antes falava em "nova cópia do banco", que esse modo não faz).
- Barra de status e log com os nomes da tela de modos: *instantâneo*, *cópia do banco*, *leitura direta* (antes "cópia instantânea" / "cópia gbak").
- **README revisado inteiro:** resumo do topo (Instantâneo é o padrão, não o modo cópia), primeira abertura (o Firebird daqui só é oferecido no modo Cópia do banco), Atualizar/F5 e barra de andamento por modo, chaves `modo`/`metodoCopia`/`perguntarFirebird`/`copiaACadaMin` explicadas pelos nomes da tela, `versaoConfig` 3, Firebird neste computador e solução de problemas.
- 77 testes; tela validada no Electron 44 e 22.

### 1.6.1 — 2026-11-12

**Correções da remoção da versão portátil e do download.**

- **"Apagar esta versão portátil" funciona de verdade:** a remoção era feita por um comando PowerShell oculto, que o antivírus do Windows costuma barrar quando vem de um programa sem assinatura — o aplicativo fechava e nada era apagado. Agora um ajudante próprio (o mesmo mecanismo do vigia) espera o aplicativo, o vigia e o lançador do portátil fecharem, apaga o `.exe` e os dados (tentando por até 2 minutos se algo estiver preso) e limpa a pasta temporária onde o portátil abriu. O aplicativo só fecha depois de ver o ajudante de pé; se ele não iniciar, avisa e não fecha.
- Com o `.exe` guardado na raiz de uma unidade (ex.: `D:\`, pendrive), a pasta `ConsultaEstoque-dados` também é apagada (antes ficava para trás).
- **Release com `SHA256SUMS.txt`:** as "impressões digitais" dos arquivos, para conferir se o download chegou inteiro (o erro "Installer integrity check has failed" é arquivo estragado no download).
- **Projeto totalmente autônomo e neutro:** nenhum nome de sistema, fabricante, marca ou outro projeto, nem no código. A busca automática do banco ficou genérica: as pastas compartilhadas vêm da lista que o próprio servidor mostra, o caminho no servidor sai da estrutura de pastas deste computador (e das pistas em outras unidades), e o `.ini` do sistema é lido nas pastas de programa encontradas na varredura do disco. O Firebird embutido na pasta de algum programa também é encontrado sem nome fixo. Créditos do autor explícitos no README.
- 77 testes.

### 1.6.0 — 2026-11-11

**Instantâneo como padrão, cartão para ler de longe, projeto neutro e remoção completa.**

- **Modos:** *Instantâneo* (padrão — um `SELECT` somente leitura, sem travar o caixa e sem instalar nada), *Cópia do banco* (gbak) e *Leitura direta*, em três cartões na aba Consulta; quem usava o automático passa para o instantâneo (uma vez só).
- **Sem cópia repetida:** depois da primeira cópia completa não começa outra na sequência.
- **Sem totais** de estoque somado e de valor de venda em estoque.
- **"Abaixo do mínimo"** só aparece quando o banco tem o estoque mínimo preenchido.
- **Cartão ampliado** centralizado como etiqueta de gôndola: nome maior e **preço com ~1/4 da altura da tela** ("R$" pequeno no alto; 200 px numa tela de 768 px), caixas e campos vazios escondidos; fecha ao voltar a digitar.
- **X** dos botões de fechar centralizado; **botão de voltar ao topo** da lista; dica do **`-palavra`**.
- **Bipe** mais alto (onda quadrada) com **volume** ajustável e botão de teste.
- **Aceleração gráfica** desligada por padrão (também em quem já usava, uma vez só).
- **Remoção completa:** botão *Apagar esta versão portátil*; o desinstalador apaga dados, cópias, instaladores baixados e o início com o Windows.
- **Erro "AggregateError"** virou mensagem clara (servidor não respondeu em nenhum endereço).
- **Projeto neutro:** sem nomes de sistemas, marcas ou outros projetos nas telas, mensagens e documentação; créditos do autor explícitos no README.
- Tempo máximo de uma cópia × intervalo explicados na tela e no README.
- 68 testes; tela validada no Electron 44 e 22.

### 1.5.0 — 2026-11-10

**Firebird deste computador na versão do servidor.** O aplicativo lê a versão do Firebird do servidor e a deste computador. Sem Firebird aqui, oferece instalar a mesma versão do servidor; com um Firebird mais antigo que o do servidor, usa a cópia instantânea e oferece **trocar** (desinstala o antigo e instala o novo, numa só permissão do Windows) — sempre com confirmação clara e a senha. Instaladores oficiais 2.5.9, 3.0.13, 4.0.6 e 5.0.3 com SHA-256 conferido. Corrige a instalação da 1.3.0, que não incluía o gbak. 66 testes.

### 1.4.1 — 2026-11-10

**Atualizar/F5 confirma antes de uma nova cópia.** No modo cópia, a janela "Fazer uma nova cópia do banco agora?" explica o que acontece (cópia completa gbak ou leitura instantânea), quanto a última cópia levou, o efeito no servidor do caixa e quando seria a próxima cópia automática. Com cópia em andamento, só avisa. 64 testes.

### 1.4.0 — 2026-11-10

**Abertura rápida, andamento da cópia e senha opcional.**

- **Abre mais rápido:** cópia salva ainda no prazo não é refeita a cada abertura; o estoque salvo é lido sem travar; gbak procurado pelo registro do Windows (a consulta WMI levava segundos); a primeira atualização espera a tela abrir.
- **Vigia reabre em 1 a 2 s** (antes ~14 s), sem abrir duas vezes.
- **Uma instância só:** a segunda abertura sai imediatamente e traz a janela aberta para a frente.
- **Barra de tarefas:** a janela já nasce oculta da barra (não aparece e some depois).
- **Andamento da cópia:** barra com etapa, porcentagem e quanto falta (pela última cópia).
- **Configuração inicial:** nome da loja e senha do administrador, os dois opcionais; sem senha, tudo fica livre; criar e remover a senha depois.
- 63 testes; tela validada no Electron 44 e 22.

### 1.3.0 — 2026-11-10

**Busca com coringa e preço, foco garantido, varredura completa do banco e Firebird automático.**

- **Foco na busca:** abre com o foco no campo; perdido na tela principal, volta 30 s depois da última ação (e é conferido a cada 30 s).
- **Coringa `*`:** `RAÇÃO*10KG` encontra as partes na ordem, no mesmo campo (opção em *Consulta*, ligada).
- **Preço na busca:** `RAÇÃO >50` = R$ 50 ou mais; `RAÇÃO <50` = R$ 50 ou menos; `>=`, `<=`, centavos e os dois juntos (opção em *Consulta*, ligada).
- **Ocultar da barra de tarefas** ligado por padrão (também em quem já usava, uma vez só).
- **Meta da busca automática:** pergunta na primeira abertura se o banco fica na rede ou neste computador; a busca começa por lá e varre tudo (disco local mais a fundo, pastas compartilhadas de todos os servidores via "net view", rede inteira).
- **Sem `SMALL.FDB` em lugar nenhum:** avisa que varreu tudo e oferece os outros `.FDB` encontrados; cada um é aberto (só leitura) e o administrador escolhe o certo.
- **Firebird neste computador:** quando falta, pergunta se quer instalar; baixa o Firebird 3.0.13 oficial, confere o SHA-256 e instala automaticamente como serviço (com a permissão do Windows).
- 61 testes; tela validada no Electron 44 e 22.

### 1.2.0 — 2026-11-10

**SMALL.FDB procurado nas pastas compartilhadas da rede.**

- O `SMALL.FDB` agora é procurado nas pastas compartilhadas (atalhos do sistema, unidades de rede, pastas do servidor...) e o servidor encontrado é usado.
- O arquivo nunca é aberto pela pasta: o banco é lido pelo Firebird do servidor, no caminho do disco dele.
- Com só o servidor informado, as pastas compartilhadas dele são procuradas antes dos caminhos típicos.
- Pasta de rede com prazo e servidor desligado pulado imediatamente: nada trava.
- 51 testes.

### 1.1.0 — 2026-11-10

**Quiosque com senha do administrador, persistência e opções do Windows.**

- **Tela cheia permanente:** abre em tela cheia e não sai dela; sem o botão "Tela cheia", sem F11, sem minimizar.
- **Não fecha sem a senha:** Alt+F4, "X" e Ctrl+W ignorados; sair com **Ctrl+Shift+Q** ou *Administrador → Sair do aplicativo* e a senha.
- **Persistência (vigia):** reabre o aplicativo fechado sem a senha ou que caiu; termina com a saída autorizada ou com a persistência desligada. Desligar/reiniciar o Windows nunca é bloqueado.
- **Senha do administrador:** criada na primeira abertura, guardada só como *hash* PBKDF2, espera crescente após erro, desbloqueio de 5 minutos que termina ao fechar as configurações.
  - Protege as abas Consulta, Banco de dados, Windows e Administrador, a exportação, a pasta de dados e a saída.
  - "Mostrar custo" e "Exportar" saíram da barra de filtros e ficaram protegidos.
- **Aba Windows:** abrir junto com o Windows (padrão ligado), persistência, sempre acima, manter em primeiro plano, impedir descanso, ocultar da barra de tarefas, esconder o cursor parado, reinício diário, monitor, aceleração gráfica.
- **Modo manutenção** para o administrador sair da tela cheia temporariamente.
- **Limpeza automática:** busca e cartão somem 1 minuto após a última tecla/leitura.
- **Abertura segura:** se o aplicativo cair ao abrir por causa da placa de vídeo, a próxima abertura (feita automaticamente pelo vigia) vem sem aceleração gráfica.
- **Cópia a cada 3 horas** por padrão (antes 10 min).
- **Caminho do SMALL.FDB procurado no servidor informado:** servidor sem caminho, troca de servidor ou caminho que parou de funcionar.
- **Release no GitHub** com instalador e versão portátil a cada tag `v*`.
- 47 testes (vigia com processos de verdade) e tela validada no Electron 44 e 22.

### 1.0.0 — 2026-11-09

**Primeira versão.**

- Consulta de preço e estoque em janela própria (Electron), feita para o leitor de código de barras USB/Bluetooth: campo sempre em foco, cada leitura substitui a anterior, cartão de preço grande, som de achou/não achou, TAB do leitor como Enter, fechamento automático do cartão.
- Descoberta automática do banco **pela rede primeiro** (atalhos e `.ini` do sistema de gestão, unidades de rede, compartilhamento do servidor, nome `SERVIDOR`, varredura da rede) e o Firebird local só por último; só `SMALL.FDB`.
- Modo **cópia** (padrão; gbak ou leitura instantânea, automático) e modo **leitura direta** (lista a cada 60 s e item relido ao vivo).
- Estoque salvo em disco: abre imediatamente e funciona com o servidor fora do ar.
- Somente leitura com duas travas (comando e transação).
- Versões: moderna (Windows 10/11, 64 bits, Electron 44.9.3) e legado (Windows 7 a 11, 64 e 32 bits, Electron 22.3.27); instalador e portátil.
- 38 testes automáticos; tela validada com Playwright no Electron 44 e no 22.

---

## `main.js`

Processo principal (janela, instância única, pasta de dados, IPC).

### 1.7.0 — 2026-12-17

Limpeza de instaladores: 5 minutos depois de abrir e a cada 24 horas (fora do modo demonstração), apaga de `%TEMP%\ConsultaEstoque-atualizacao` e `%TEMP%\ConsultaEstoque-firebird` os instaladores com mais de 7 dias (`src/limpeza.js`) e registra no log a quantidade e os megabytes liberados.

Log de leitura e diagnóstico: cria `leituras` (`src/leituras.js`, `leituras.log` na pasta de dados; gravação encerrada em `before-quit`) e a passa ao motor. `app:leituras` e `app:copiar-diagnostico` (livres: texto sem senhas e sem a pasta de dados, copiado com `clipboard`); `app:enviar-diagnostico` com `exigirAdmin` (copia o texto e abre a página de novo relato (issue) do projeto com `shell.openExternal`; o quiosque deixa de ficar sempre na frente enquanto o navegador está aberto e volta quando a janela é ativada ou em 15 minutos; modo demonstração: só copia, sem abrir o navegador).

### 1.6.0 — 2026-11-17

Atualizações do aplicativo: estado em `atualizacoes.json` (gravado só pelo processo principal), verificação automática conforme `atualizacoesFrequencia` (primeira 2 min após abrir, conferência de hora em hora, no máximo uma tentativa por hora), `atualizacoes:estado` e `atualizacoes:verificar` livres (manual: no máximo uma por minuto), `atualizacoes:instalar` com `exigirAdmin` (só no aplicativo empacotado do Windows, nunca no modo demonstração; portátil: pasta da versão atual, com teste de gravação). Depois do download conferido, abre o instalador/portátil novo pelo `cmd` uns segundos depois de fechar (instância única) e sai pela saída autorizada (o vigia não reabre a versão antiga). Modo demonstração: resultado simulado, sem rede. `atualizacoes:instalar` recebe `{ modo }` (silencioso ou detalhado), grava a escolha e usa `comandoAtualizacao`.

### 1.5.4 — 2026-11-16

`copia:adiar-agenda`: grava "Decidir mais tarde" da agenda da Cópia do banco (`copiaAgendaAdiada`) sem exigir a senha, no mesmo padrão de `firebird:nao-perguntar` (só desliga a pergunta).

### 1.5.3 — 2026-11-12

Mensagens em linguagem formal ("Aguarde N s para tentar novamente", "o vigia é encerrado automaticamente").

### 1.5.2 — 2026-11-12

**Autoexclusão do portátil refeita:** um ajudante próprio (`src/autoexcluir.js`, roda como Node, como o vigia) no lugar do comando PowerShell oculto e codificado (barrado por antivírus). Espera também o lançador do portátil (`process.ppid`), que segura o `.exe` enquanto limpa a pasta temporária; só fecha o aplicativo depois do evento `spawn` do ajudante (falhou → mensagem e o aplicativo continua aberto); o vigia só é avisado depois disso.

### 1.5.1 — 2026-11-11

**Autoexclusão do portátil na raiz de uma unidade:** a pasta de dados passa a ser reconhecida por `dentroDaPasta` (somar a barra a `D:\` dava `D:\\` e nada casava).

### 1.5.0 — 2026-11-11

**Autoexclusão da versão portátil** (`app:autoexcluir`, com a senha): desliga o início com o Windows, encerra o vigia e, depois de fechar, apaga o `.exe`, a pasta de dados do portátil, as cópias e os instaladores baixados (PowerShell com prazo e novas tentativas). `app:info` informa se é a versão portátil. Mensagem neutra na troca do Firebird.

### 1.4.0 — 2026-11-10

**Firebird na versão do servidor:** `firebird:estado` traz as versões; `firebird:instalar` instala a versão do servidor e, com `{ trocar: true }`, troca o Firebird local mais antigo (recusado se o banco em uso estiver neste computador, se já for compatível ou sem o desinstalador).

### 1.3.0 — 2026-11-10

**Abertura e instância única.** Segunda abertura sai imediatamente (`app.exit`), PID gravado antes do `ready`, aviso `reiniciando` para o vigia no reinício pelo próprio aplicativo, `skipTaskbar` já na criação da janela; `admin:remover-senha` e `app:configuracao-inicial` (livre só antes da primeira configuração); `configInicial` nunca muda pela tela.

### 1.2.0 — 2026-11-10

**Firebird e outros .FDB.** Canais `firebird:estado`, `firebird:instalar` (com a senha; a janela sai de "sempre acima" enquanto o Windows pede a permissão; uma instalação por vez), `firebird:nao-perguntar` (sem senha: só desliga a pergunta), `banco:outros` e `banco:usar` (com a senha). Foco do teclado na tela ao abrir.

### 1.1.0 — 2026-11-10

**Quiosque, administrador e Windows.** Janela em quiosque (tela cheia que não sai; fechar, minimizar, F11, Alt+F4, Ctrl+W e Ctrl+R desfeitos ou ignorados), senha do administrador no processo principal (todas as ações sensíveis conferidas aqui, não só na tela), Ctrl+Shift+Q, modo manutenção, vigia de persistência, iniciar com o Windows, sempre acima, manter em foco, impedir descanso, ocultar da barra de tarefas, reinício diário, monitor; desligar o Windows nunca é bloqueado; `CONSULTA_SEM_QUIOSQUE=1` para desenvolvimento e testes. **Abertura segura:** se a abertura anterior caiu antes de mostrar a tela (placa de vídeo/driver: "GPU process isn't usable"), a próxima abre automaticamente sem aceleração gráfica; quedas do processo de vídeo vão para o log.

### 1.0.0 — 2026-11-09

**Primeira versão.** Janela própria sem menu, posição e tamanho lembrados, tela cheia (F11), sempre no topo, zoom, iniciar com o Windows, aceleração gráfica desligável (`--sem-gpu`), modo `--demo`, versão portátil com dados ao lado do `.exe`, IPC aceito só da própria tela, recarga da tela se ela parar.

---

## `preload.js`

Ponte segura entre a tela e o processo principal.

### 1.8.0 — 2026-12-17

**`leituras`, `copiarDiagnostico` e `enviarDiagnostico`.**

### 1.7.0 — 2026-11-17

**`atualizacoesEstado`, `verificarAtualizacoes`, `instalarAtualizacao({ modo })` e `aoAtualizacoes`.**

### 1.6.0 — 2026-11-16

**`adiarAgendaCopia`** ("Decidir mais tarde" da agenda da Cópia do banco).

### 1.5.0 — 2026-11-11

**`autoexcluir`.**

### 1.4.0 — 2026-11-10

**`instalarFirebird({ trocar })`.**

### 1.3.0 — 2026-11-10

**Configuração inicial e senha opcional:** `configuracaoInicial` e `removerSenha`.

### 1.2.0 — 2026-11-10

**Firebird e outros .FDB:** `firebirdEstado`, `instalarFirebird`, `firebirdNaoPerguntar`, `aoEtapaFirebird`, `outrosFdb` e `usarBanco`.

### 1.1.0 — 2026-11-10

**Funções do administrador** (estado, desbloquear, bloquear, definir senha, manutenção, sair) e aviso de pedido de saída; sem a função de tela cheia.

### 1.0.0 — 2026-11-09

**Primeira versão.** Expõe só `window.consulta` (pesquisar, item, status, configurações, log, exportar, tela cheia, zoom).

---

<a id="ui"></a>

## `ui/index.html`, `ui/estilo.css`, `ui/app.js`

A tela.

### 1.11.0 (`app.js`) — 2026-12-31

- A leitura do código de barras substitui automaticamente o texto da busca, inclusive quando feita com o foco fora do campo.

### 1.10.0 (`app.js`), 1.8.0 (`index.html`) e 1.7.0 (`estilo.css`) — 2026-12-17

Aba **Diagnóstico**: área **Leituras recentes** (`#leituras`, altura limitada com rolagem), botões **Copiar o diagnóstico**, **Enviar ao GitHub** (confirmação explicando o que o texto traz, depois a senha do administrador quando houver) e **Atualizar**; o registro do aplicativo passa a ter título próprio.

### 1.9.0 (`app.js`), 1.7.0 (`index.html`) e 1.6.0 (`estilo.css`) — 2026-11-17

Aba pública **Atualizações** (sem o botão Salvar): situação, **Verificar agora**, frequência (salva imediatamente, sem a senha) e **Baixar e instalar** (senha, depois a escolha entre **Silenciosa** e **Com todos os detalhes**; barra de andamento do download). `perguntar` aceita `selecionado` (item já marcado). Versão nova: marca discreta `#versaoNova` ao lado da versão — nenhuma janela na tela principal.

### 1.8.0 (`app.js`) e 1.6.0 (`index.html`) — 2026-11-16

Agenda da Cópia do banco: `perguntarAgendaCopia` (lista "Em intervalos de horas" / "Uma vez ao dia", depois as horas de 1 a 24 ou o horário HH:MM, com validação), feita ao escolher o cartão da Cópia do banco pela primeira vez e na abertura (`talvezPerguntarAgenda`). Campos `#cfgAgenda` e `#cfgHorario` na aba Consulta (só com a Cópia do banco); o intervalo some com "uma vez ao dia"; "Salvar" recusa a cópia diária sem horário. A agenda só é enviada quando escolhida. Na abertura, `talvezPerguntarAgenda` só pergunta com a tela liberada (`livre()`); "Decidir mais tarde" chama `adiarAgendaCopia` e a pergunta não volta; com senha, o administrador é perguntado uma vez ao abrir a aba Consulta. Atualizar/F5: "para as HH:MM" ou "para DD/MM/AAAA, às HH:MM".

### 1.7.2 (`app.js`) — 2026-11-13

Só o comentário de descrição: o aplicativo tem suporte a leitores de código de barras em modo teclado, inclusive 2D (não foi feito exclusivamente para eles). README, descrição do `package.json` e regras do projeto ajustados no mesmo sentido; o README explica o limite do QR Code (só quando contém exatamente o código, o EAN ou a referência; links e várias linhas não são reconhecidos).

### 1.7.1 (`app.js`), 1.5.1 (`index.html`) e 1.5.0 (`estilo.css`) — 2026-11-12

Versão do aplicativo ao lado do nome (`#versaoApp`, tom discreto); dicas da busca sem `margin-left: auto` (à esquerda); texto de cada caixa de marcar dentro de um `<span>` (antes, cada negrito virava um item do layout flexível e o texto se partia em colunas), com a caixa alinhada ao topo.

### 1.7.0 (`app.js`) e 1.5.0 (`index.html`) — 2026-11-12

Pergunta "Onde está o banco de dados?" com lista de três opções (`OPCOES_META`: rede, local, manual), "Confirmar" e "Decidir mais tarde"; a seleção manual abre a aba *Banco de dados* no campo do servidor e mantém a tela liberada até as configurações serem fechadas. Campo "Localização do banco de dados" com a opção "Seleção manual" e a dica de cada opção (`#dicaMeta`). Dica e opção do filtro de peso. Textos em linguagem formal.

### 1.6.1 (`app.js`) — 2026-11-12

Atualizar/F5 no modo Instantâneo pergunta "Ler o estoque do servidor agora?" (botão "Sim, ler agora"), sem falar em cópia; a Cópia do banco continua com "Fazer uma nova cópia do banco agora?". Barra de status com os nomes da tela de modos (instantâneo, cópia do banco, leitura direta).

### 1.6.0 (`app.js`) e 1.4.0 (`index.html`, `estilo.css`) — 2026-11-11

**Modos, cartão, bipe e neutralidade.** Três cartões de modo (Instantâneo padrão, Cópia do banco, Leitura direta); contador sem totais; "Abaixo do mínimo" só com mínimo preenchido; cartão centralizado como etiqueta (preço com ~1/4 da altura da tela e "R$" pequeno no alto), caixas e campos vazios escondidos, fecha ao digitar; X desenhado em SVG (centralizado); botão de voltar ao topo; bipe em onda quadrada com volume e teste; dica do `-palavra`; explicação do tempo máximo de uma cópia; botão de apagar a versão portátil; pergunta do Firebird só no modo cópia; textos neutros.

### 1.5.0 — 2026-11-10 (só `app.js`)

**Troca do Firebird com confirmação:** pergunta com as duas versões e o que vai acontecer ("Sim, trocar pelo 4.0" / "Agora não" / "Não perguntar mais"), oferecida quando o status mostra o Firebird daqui mais antigo; instalação nova já na versão do servidor; versões e botão de troca na aba Banco de dados.

### 1.4.0 — 2026-11-10 (só `app.js`)

**Confirmação do Atualizar/F5** no modo cópia, com mensagem clara (tipo de cópia, duração da última, efeito no servidor, próxima automática); cópia em andamento só avisa.

### 1.3.0 — 2026-11-10

**Andamento e senha opcional.** Barra de andamento da cópia (porcentagem e tempo que falta; indeterminada sem histórico ou na leitura instantânea); configuração inicial com nome da loja e senha opcional; "Criar a senha"/"Remover a senha" na aba Administrador; cópia salva em dia aparece como "Atualizado em"; campo de texto na janela de pergunta.

### 1.2.0 — 2026-11-10

**Foco, busca esperta e configuração inicial.** Foco de volta na busca 30 s após a última ação (tela principal); dica da busca e destaque das partes do coringa (filtro de preço não é destacado); opções de coringa e preço (*Consulta*), meta da busca, "Ver outros arquivos .FDB" e "Instalar o Firebird" (*Banco de dados*); na primeira abertura: senha → onde está o banco → Firebird, e só então a tela volta a ser pública; janela de pergunta com terceiro botão, lista de escolha e andamento sem botões.

### 1.1.0 — 2026-11-10

**Senha do administrador e quiosque.** Criação da senha na primeira abertura, abas protegidas com trava, janela de senha/confirmação, aba Windows, aba Administrador (trocar senha, exportar, pasta de dados, manutenção, reiniciar, sair), limpeza automática após 1 minuto sem mexer, cursor oculto quando parado, sem o botão de tela cheia, abas em duas linhas.

### 1.0.0 — 2026-11-09

**Primeira versão.** Busca grande com foco permanente para o leitor, cartão de preço, lista paginada com destaque dos termos, filtros guardados, exportação CSV, painel de configurações (modo de leitura, banco de dados, tela, diagnóstico com log ao vivo), temas claro/escuro/automático, modo leve, compatível com o Chromium 108.

---

## `src/motor.js`

Modos, atualização, cache em disco e auto-correção do banco.

### 1.10.2 — 2026-12-23

- O resultado da busca automática é descartado, e a busca é cancelada, quando o usuário informa o banco enquanto ela corre.
- A validação do banco informa quando a data da atividade não pôde ser lida.

### 1.10.1 — 2026-12-17

A validação do banco (`validar`) devolve também `frescor`, a data da atividade mais recente em milissegundos, e `frescorColuna`, a coluna que a deu (`Dados.lerFrescorDetalhe`), para a busca preferir o banco em uso a uma cópia parada. Banco sem coluna de data devolve 0.

### 1.10.0 — 2026-12-17

Log de leitura. `item()` registra uma linha por produto aberto (`via` "vivo" ou "lista", o motivo de não reler, o tempo, a idade do dado da lista, a carga da lista usada, as colunas que mudaram entre a lista e a linha relida, cadastros repetidos, datas do cadastro e o texto lido pelo leitor, guardado por `pesquisar` com Enter por até 20 s); `trocarRetrato` e o estoque salvo em disco registram a carga da lista (número, itens, modo, tabela, coluna de preço, banco, data dos dados, duração); notas de abertura (com `versaoApp`) e de troca de modo, banco ou releitura; os erros de leitura também entram. A decisão de reler o item ao vivo passou a ter motivo (`motivoSemAoVivo`: releitura desligada, sem banco, modo sem releitura, cópia do banco não relê, servidor com falha, releitura em pausa após falha) e `itemAoVivoPermitido` ficou igual a "sem motivo". Novo `resumoLeitura()` (colunas lidas, releitura disponível, motivo e falhas seguidas) para o diagnóstico. Sem `dep.leituras`, nada muda.

### 1.9.0 — 2026-12-16

Estoque desatualizado. `iniciar()`: só deixa de ler o banco ao abrir a cópia **gbak** salva ainda no prazo (`doDisco.modo === "gbak"` e `metodoCopia` diferente de `instantaneo`) ou o estoque salvo há menos de 1 minuto; o Instantâneo e a leitura direta, que são leves, atualizam ao abrir (antes o Instantâneo, que também é `modo: "copia"`, mantinha o estoque salvo até o fim do intervalo). `item()`: `itemAoVivoPermitido()` — a releitura de um produto vale na leitura direta e no Instantâneo (`diretoItemAoVivo`), nunca no gbak; no Instantâneo, falha de conexão não gera `avisoAoVivo` e suspende a releitura por 1 minuto (`aoVivoIndisponivelAte`; também suspensa enquanto o último ciclo falhou, e zerada quando um ciclo conclui ou a conexão muda).

### 1.8.1 — 2026-11-17

Agenda persistente: `esperaAposFalha(codigo, falhasSeguidas)` (exportada, pura) — a cópia cancelada pelo tempo máximo tenta novamente em 30 min (antes, `Math.max(intervaloNormal(), 30 min)` levava ao dia seguinte na agenda diária ou ao intervalo inteiro); outras falhas: 30 s a 10 min. Tenta até concluir.

### 1.8.0 — 2026-11-16

Temporizador rearmado de hora em hora contra o horário-alvo (`armar`), para esperas longas resistirem à suspensão do computador e a ajustes do relógio. `intervaloNormal(aposCopia)`: com a agenda diária, a próxima atualização é o horário escolhido (depois de uma cópia, nunca a menos de 1 hora). Ao abrir, a cópia salva é mantida se for posterior ao último horário diário. Mudança de `copiaAgenda`/`copiaHorario` reagenda.

### 1.7.1 — 2026-11-12

O log "Estoque carregado" informa quantos itens sem descrição foram ignorados.

### 1.7.0 — 2026-11-12

Seleção manual do banco (`metaBusca` "manual"): `buscaLiberada()` falso — sem busca automática na primeira execução, quando o banco falha ou fora da meta; o caminho ainda é procurado no servidor informado e "Procurar o banco" continua a pedido do usuário. Log em linguagem formal.

### 1.6.1 — 2026-11-12

Log e avisos chamam o modo padrão de "leitura instantânea" (o nome da tela é "Instantâneo"; não é uma cópia).

### 1.6.0 — 2026-11-11

**Sem cópia repetida.** Pedido do relógio durante uma rodada é descartado; só Atualizar/F5 ou banco trocado (`invalidar()`) refazem depois. `status.temMinimo`; mensagens com `FB.mensagemDe`; textos neutros.

### 1.5.0 — 2026-11-10

**Versões do Firebird:** versão do servidor (`rdb$get_context('SYSTEM','ENGINE_VERSION')`, só leitura) e do gbak local, lidas também logo ao abrir; Firebird local mais antigo → método automático usa a cópia instantânea (método gbak explícito dá erro claro); `status.firebird`.

### 1.4.0 — 2026-11-10

**Estimativa da cópia no status** antes da primeira cópia desta abertura (lida do `copia.json` uma vez; relida se a pasta das cópias mudar).

### 1.3.0 — 2026-11-10

**Abertura rápida.** Cópia salva no prazo e do mesmo banco não é refeita ao abrir (agenda para o fim do prazo); cache descompactado de forma assíncrona; primeira atualização após 1,5 s; procura do gbak compartilhada; `ocupadoDesde` e método da cópia salva no status.

### 1.2.0 — 2026-11-10

**Busca, meta e outros .FDB.** Coringa e preço vindos do config na busca e na exportação; `status.buscaSemSmall`; `outrosFdb()` testa os outros `.FDB` e `usarBanco()` adota o escolhido (confere antes que abre e tem a tabela de produtos; vira escolha do usuário); `firebirdLocal()` e `redetectarFirebird()`; meta trocada procura novamente; busca de fundo de banco fora da meta no máximo a cada 30 min.

### 1.1.0 — 2026-11-10

**Caminho procurado no servidor conhecido.** Servidor sem caminho, caminho errado ou servidor trocado: o `SMALL.FDB` é procurado nesse servidor antes da busca geral (também com `fbHostFixo`); senha do administrador gravada só por `definirSenhaAdmin`.

### 1.0.0 — 2026-11-09

**Primeira versão.** Métodos gbak/instantâneo/direto, intervalo da cópia nunca menor que 3× a duração do gbak, nova tentativa com espera crescente (até 10 min), busca do banco quando o configurado falha (no máximo a cada 5 min) sobrescrevendo a configuração, nova busca da rede quando o banco foi adotado neste computador, produto lido aberto mesmo fora dos filtros, item ao vivo na leitura direta.

---

## `src/firebird.js`

Conexão Firebird somente leitura.

### 1.1.1 — 2026-11-12

Comentários sem o nome de nenhum sistema (projeto autônomo e neutro).

### 1.1.0 — 2026-11-11

**`mensagemDe()`:** o `AggregateError` do Node 18+ (IPv4 e IPv6 falharam, mensagem vazia) vira os motivos de cada tentativa; `tipoErro`/`explicarErro` usam esse texto. Textos neutros.

### 1.0.0 — 2026-11-09

**Primeira versão.** Trava de comando (`SELECT`/`WITH`) e de transação (READ COMMITTED + REC_VERSION, somente leitura, sem espera; lista no node-firebird 0.x), conexão e consulta com prazo, corte de socket, teste de porta, decodificação UTF-8 → Windows-1252 → latin1, erros em linguagem simples.

---

## `src/estoque-dados.js`

Leitura da tabela de produtos.

### 1.3.1 — 2026-12-23

- `lerFrescorDetalhe()` informa `falhou` quando a data não pôde ser lida, para a busca não tratar essa falha como banco sem data.
- O prazo da consulta da data passou de 12 para 30 segundos.

### 1.3.0 — 2026-12-17

`colunasDeFrescor(catálogo)`: escolhe, sem lista fixa, as colunas DATE/TIMESTAMP que medem a atividade (venda, saída ou movimento; alteração ou atualização; compra, entrada ou cadastro; vencimento e semelhantes excluídos). `lerFrescorDetalhe(db)` e `lerFrescor(db)`: um `SELECT MAX(...) ... WHERE coluna <= CURRENT_TIMESTAMP + 2` somente leitura (prazo de 12 s por consulta) na primeira coluna que traga data, ignorando datas mais de 2 dias no futuro; cada consulta falha isoladamente. Nunca lança erro: sem coluna, sem datas ou com falha de leitura, devolve 0. `CURRENT_TIMESTAMP` funciona também em bancos de dialeto 1.

### 1.2.1 — 2026-12-16

`lerItem(db, r, codigo, anterior)`: com código repetido na tabela, devolve só a linha do mesmo produto (mesma descrição da linha anterior); na dúvida, `null` (antes devolvia a primeira linha lida, que podia ser de outro produto).

### 1.2.0 — 2026-11-12

`montarRetrato` ignora os itens com a descrição vazia (também ao ler o estoque salvo em disco) e guarda a quantidade em `r.ignorados`.

### 1.1.1 — 2026-11-12

Comentários sem o nome de nenhum sistema (projeto autônomo e neutro).

### 1.1.0 — 2026-11-11

**Textos neutros** (sem nomes de outros sistemas).

### 1.0.0 — 2026-11-09

**Primeira versão.** Papéis das colunas pelo catálogo (EAN em `REFERENCIA`), texto como `OCTETS` com repetição sem ele, BLOB binário fora, situação ativo/inativo decidida pelos dados, releitura de um item, cache em disco validado, CSV protegido contra fórmula.

---

## `src/estoque-busca.js`

Regras da busca.

### 1.3.0 — 2026-11-12

Filtro de peso: `separarPeso` (">9kg", "> 9 kg", "<=500g", ">1,5KG"; separado antes do preço) e `pesoDaDescricao` (primeiro peso escrito na descrição: "10KG", "10,1 KG", "500G", "80GR", "2X500G"; "500ML" não é peso). Produto sem peso na descrição fica fora do filtro. Ligado com a opção do filtro de preço.

### 1.2.0 — 2026-11-11

**Sem totais** de estoque e de valor na pesquisa; textos neutros.

### 1.1.0 — 2026-11-10

**Coringa e preço.** `*` vale qualquer coisa dentro do mesmo campo (também sem "Contém" e na exclusão); `>valor`/`<valor` (e `>=`/`<=`) filtram pelo preço com o próprio valor incluído, aceitando `49,90`, `49.90`, `1.500,00` e `R$`; opções `coringa` e `preco`; `separarPreco` e `lerValor` exportados.

### 1.0.0 — 2026-11-09

**Primeira versão.** Termos, frase exata, exclusão com `-`, código com zeros à esquerda e filtros.

---

## `src/localizar-banco.js`

Descoberta automática do banco.

### 1.7.0 — 2026-12-23

- A comparação entre os bancos tem prazo próprio (5 minutos depois do primeiro que abre) e examina até 12 bancos; para imediatamente quando o primeiro já está em uso.
- Um primeiro banco com data ilegível só cede a um banco com atividade recente.
- A comparação pode ser cancelada e registra os caminhos não examinados.
- Testa o caminho mais provável de cada arquivo antes das alternativas e avisa quando a data de um banco não pôde ser lida.

### 1.6.0 — 2026-12-17

`melhorQueAbre`: havendo vários `SMALL.FDB` que abrem, compara a data da atividade mais recente de cada um e adota o mais recente de todos (tolerância de 2 dias em relação ao primeiro; sem data, vale o primeiro que abre; banco sem data nunca vence um com data; até 10 bancos e 60 s extras por etapa; o registro mostra a data e a coluna de cada banco). Substitui `primeiraQueAbre` nas etapas da busca e em `caminhoNoServidor` (`primeiraQueAbre` continua exportada). O limite padrão de arquivos encontrados nas pastas compartilhadas passou de 5 para 12. `VERSAO` alinhada ao cabeçalho do arquivo (estava em 1.4.0). Textos e comentários em linguagem formal.

### 1.5.0 — 2026-11-12

**Busca genérica, sem nenhum nome de pasta de fabricante.** Saem as pastas de instalação típicas (locais, de compartilhamento e no servidor) e a pasta de outro projeto da lista de ignoradas. No lugar: pastas compartilhadas listadas pelo servidor (`net view`, também na leitura do `.ini` e em `caminhoNoServidor`, só com a porta 445 aberta); `paisDoNome` + `caminhosDoCompartilhamento(unc, qualquerFdb, estrutura)` — a pasta com o nome do compartilhamento na estrutura deste computador dá o caminho no servidor; `caminhosConhecidos` testa o configurado e as pistas também nas outras unidades (C: a H:) mais `\SMALL.FDB`, `\Dados` e `\Banco`; `.ini` lido nas pastas de programa encontradas no disco (com `.ini`/`.cfg` e um `.exe`/`.fdb`); atalhos `.lnk` aceitos por apontarem para a rede (sem filtro de nome); preferência entre `SMALL.FDB` locais só pela data. `lerConfiguracoesSmall` → `lerConfiguracoesSistema`. Nome de produto de VPN trocado por "VPN".

### 1.4.0 — 2026-11-11

**Textos e mensagens neutros**; os caminhos de pasta típicos continuam só na lista interna da busca.

### 1.3.0 — 2026-11-10

**Meta e varredura completa.** `cfg.metaBusca` ("local" testa esta máquina primeiro); subnet varrida antes das pastas compartilhadas, que incluem as listadas por `net view` de cada servidor (`compartilhamentosDe`/`extrairCompartilhamentos`); disco local mais fundo (10 níveis, 60 s); outros `.FDB` coletados no disco, nas pastas e no `.ini` (`montarOutros`) e abertos por `validarOutros`; `bancoAutoSuspeito` respeita a meta; `caminhosDoCompartilhamento` aceita qualquer `.FDB`.

### 1.2.0 — 2026-11-10

**SMALL.FDB nas pastas compartilhadas.** `buscarFdbNaRede` lista as pastas compartilhadas (UNC) atrás do `SMALL.FDB` — só a lista, nunca o arquivo —, com prazo por pasta (4 s), tempo total (20 s), limite de profundidade e de pastas, e só em servidor com a porta 445 aberta. `caminhosDoCompartilhamento` converte o UNC encontrado nos caminhos prováveis do disco do servidor (`\\SRV\C$\...` dá o exato), testados pelo Firebird dele. Nova etapa 1b em `localizar` e busca nas pastas do servidor em `caminhoNoServidor`. Compartilhamento desta máquina não vira servidor.

### 1.1.0 — 2026-11-10

**`caminhoNoServidor`:** procura o `SMALL.FDB` só num servidor já conhecido (caminhos típicos de C: a H: e o anterior), sem trocar o servidor.

### 1.0.0 — 2026-11-09

**Primeira versão.** Rede primeiro e `127.0.0.1` por último; só `SMALL.FDB`; pistas: `.ini`/`.cfg` locais, das unidades de rede e do compartilhamento do servidor, atalhos `.lnk` do sistema de gestão, nome `SERVIDOR`, varredura (LAN, VPN, 169.254); IPs e nome desta máquina nunca contam como servidor; leituras de rede com prazo; unidades de rede/CD fora da busca de `.FDB`.

---

## `src/caminhos.js`

Comparação de pastas do Windows.

### 1.0.0 — 2026-11-11

**Primeira versão.** `dentroDaPasta(pai, filho)`: sem diferenciar maiúsculas, funciona com a raiz de uma unidade e nunca casa uma pasta de outra unidade ou de nome parecido.

---

## `src/atualizacoes.js`

Verificação e download de versões novas do aplicativo.

### 1.1.0 — 2026-11-17

`comandoAtualizacao` (pura): aplica a atualização uns segundos depois de o aplicativo fechar — instalador silencioso (`/S --updated --force-run`; mantém o modo da instalação anterior, e o desinstalador antigo recebe `--updated` e não apaga os dados) ou com todos os detalhes (sem `/S` e sem `--updated`, para mostrar todas as etapas — os dados continuam protegidos, porque o desinstalador antigo sempre recebe `--updated`), e em seguida abre o aplicativo (se a instalação for cancelada ou a permissão do Windows for negada, a versão atual volta a abrir); portátil: abre a versão nova. Caminhos com aspas ou `%` recusados.

### 1.0.0 — 2026-11-17

**Primeira versão.** Última versão pelo `SHA256SUMS.txt` de `releases/latest/download` (sem a API do GitHub e seu limite de consultas); funções puras `compararVersoes`, `lerSomas`, `escolherArquivo` (mesma variante, arquitetura e tipo) e `verificacaoDevida`; `baixarTexto` (até 64 KB, redirecionamentos, só HTTPS, prazo), `verificar` (403/429 e sem rede = tentar mais tarde) e `baixarAtualizacao` (download com andamento e SHA-256 conferido; arquivo diferente apagado).

---

## `src/autoexcluir.js`

Ajudante que apaga a versão portátil depois que ela fecha.

### 1.0.0 — 2026-11-12

**Primeira versão.** Copiado para a pasta temporária e iniciado pelo `main.js` (Electron como Node): espera os processos (aplicativo, lançador do portátil, vigia; até 1 min), apaga o `.exe`, a pasta de dados, as cópias e os instaladores baixados (tentando por até 2 min), as sobras de aberturas antigas do portátil (`nsXXXX.tmp` com o pacote deste aplicativo) e a própria cópia; a pasta temporária atual é apagada pelo `cmd` uns segundos depois que ele fecha. Só módulos do Node.

---

## `src/instalar-firebird.js`

Instalação automática do Firebird neste computador.

### 1.2.0 — 2026-11-11

**Textos neutros.**

### 1.1.0 — 2026-11-10

**Versão do servidor e troca.** Pacotes 2.5.9, 3.0.13, 4.0.6 e 5.0.3 com SHA-256; `chaveParaVersao`, `localMaisAntiga`, `versaoDoGbak` (`gbak -z`), `acharDesinstalador`; troca numa só permissão do Windows (desinstalador antigo, espera ele terminar de verdade, instalador novo); ferramentas de administração no pacote (o gbak faltava na 1.0.0).

### 1.0.0 — 2026-11-10

**Primeira versão.** Baixa o Firebird 3.0.13 oficial (x64 ou Win32, conforme o Windows) seguindo redirecionamentos, com prazo sem dados e prazo total; confere tamanho e SHA-256 fixados; instala em silêncio como serviço (SuperServer, SYSDBA/masterkey, autenticação antiga liberada) pedindo a permissão do Windows; confere a porta 3050; reaproveita o instalador já baixado e íntegro.

---

## `src/copia-gbak.js`

Cópia por gbak.

### 1.3.0 — 2026-11-12

**gbak embutido encontrado sem nome fixo:** `_gbakEmbutido` procura uma pasta `Firebird` dentro das pastas de programas (`Program Files\*` e `Program Files\*\*`, até 300 × 40 pastas e 5 s), no lugar do caminho típico de um fabricante.

### 1.2.0 — 2026-11-11

**Textos neutros.**

### 1.1.0 — 2026-11-10

**Andamento e gbak rápido.** Manifesto com a duração do backup e da restauração; `status()` com início, etapa e estimativas (manifesto lido uma vez por cópia); gbak dos serviços do Firebird pelo registro do Windows (`reg query`) em vez do PowerShell/WMI.

### 1.0.0 — 2026-11-09

**Primeira versão.** `gbak -b -g` + `gbak -c -mode read_only`, senha por variável de ambiente, prioridade abaixo do normal, troca atômica com manifesto, limpeza só de arquivos próprios, prazo e cancelamento, gbak localizado automaticamente (serviço do Firebird em execução primeiro).

---

## `src/config.js`

Configuração validada.

### 1.7.0 — 2026-11-17

`atualizacoesFrequencia` (`nunca`, `diaria`, `semanal` — padrão —, `mensal`), em `PUBLICAS` (exceção deliberada: só a frequência da verificação; instalar exige a senha). `atualizacoesModo` (`silencioso` — padrão — ou `detalhado`), sensível.

### 1.6.0 — 2026-11-16

Chaves `copiaAgenda` ("" = ainda não escolhida, `intervalo`, `diaria`), `copiaHorario` (`HH:MM`) e `copiaAgendaAdiada` ("Decidir mais tarde"), sensíveis (a última é gravada pelo processo principal, sem senha). Funções puras `agendaDiaria(cfg)`, `msAteHorario(hhmm, agora, minimoMs)` e `ultimaOcorrencia(hhmm, agora)`.

### 1.5.0 — 2026-11-12

`metaBusca` aceita "manual" (Seleção manual do banco).

### 1.4.0 — 2026-11-11

**Padrões novos:** `metodoCopia` "instantaneo", `aceleracaoGrafica` desligada e `volumeSom` (público). Migração única (`versaoConfig` 3): "auto" → "instantaneo" e aceleração desligada.

### 1.3.0 — 2026-11-10

**`configInicial`** (interna): configuração inicial feita.

### 1.2.0 — 2026-11-10

**Chaves novas:** `buscaCoringa`, `buscaPreco`, `metaBusca`, `perguntarFirebird` e `versaoConfig` (interna). `ocultarBarraTarefas` ligada por padrão e migrada uma vez em config.json antigo.

### 1.1.0 — 2026-11-10

**Quiosque e administrador.** Chaves do Windows, `senhaAdmin` só como *hash* PBKDF2 (`gerarHashSenha`/`conferirSenha` em tempo constante), lista de chaves sensíveis (`sensiveisAlteradas`), cópia a cada 3 horas por padrão, `limparAposSeg` no lugar de `fecharDetalheSeg`, `telaCheia` removida.

### 1.0.0 — 2026-11-09

**Primeira versão.** Padrões, faixas e listas de valores aceitos, gravação atômica, `config.json` estragado guardado à parte.

---

## `src/vigia.js`

Persistência do quiosque.

### 1.1.0 — 2026-11-10

**Reabre em 1 a 2 s.** Confere a cada 1 s; espera o prazo longo (15 s) só com o aviso `reiniciando` do aplicativo ou logo depois de reabrir (o aplicativo novo ainda grava o PID).

### 1.0.0 — 2026-11-10

**Primeira versão.** Reabre o aplicativo fechado sem a senha (espera 12 s por um reinício normal; no máximo 5 reaberturas em 3 minutos, depois pausa de 1 minuto), um vigia só, termina com a saída autorizada, com a persistência desligada ou se outro vigia assumir; registra no log como `[VIGIA]`.

---

## `src/registro.js`

Log.

### 1.1.0 — 2026-12-17

**Retenção de no máximo 7 dias.** `podarPorIdade(arquivo)` apaga as linhas com mais de 7 dias (a linha sem data acompanha a anterior; linhas vazias ou só com caracteres nulos são descartadas; arquivo que ficaria vazio é apagado) no log atual e no rotacionado (`.1`), ao abrir e a cada 6 horas. Se outro processo (o vigia) gravar no arquivo durante a poda, o arquivo não é alterado e a poda fica para a próxima conferência, para nenhuma linha se perder.

### 1.0.0 — 2026-11-09

**Primeira versão.** `consulta-estoque.log` com rotação em 2 MB e as últimas 400 linhas em memória para a tela de Diagnóstico.

---

## `src/limpeza.js`

Limpeza dos instaladores baixados.

### 1.0.0 — 2026-12-17

**Primeira versão.** `limparPastaAntiga(pasta)`: apaga os arquivos comuns com extensão `.exe`, `.msi`, `.zip`, `.baixando` ou `.tmp` com mais de 7 dias (pela data de modificação), só em pasta cujo nome começa por `ConsultaEstoque-`; nunca remove pastas nem atalhos, não entra em subpastas, ignora o que estiver em uso e remove a própria pasta se ficar vazia. Nunca lança erro.

---

## `src/leituras.js`

Log de leitura compacto (uma linha por produto aberto e por carga da lista).

### 1.0.0 — 2026-12-17

**Primeira versão.** `criarLeituras(pasta)`: anel de 1000 linhas e 7 dias (cerca de 170 KB; até 300 caracteres por linha, com data completa — dia, mês e ano —, sem quebras de linha nem caracteres de controle) em memória e em `leituras.log`; gravação adiada (no máximo uma a cada 8 s, por arquivo temporário e troca) e final em `encerrar()`; relê o arquivo ao abrir; nunca lança erro (disco cheio, pasta sem permissão ou arquivo estragado só desligam a gravação). Contadores (total, ao vivo, da lista, erros). Retenção: ao abrir, ao registrar e a cada 6 horas (temporizador que não segura o encerramento) apaga as linhas com mais de 7 dias; sem nenhuma linha guardada, o arquivo é apagado.

---

## `src/diagnostico.js`

Texto do diagnóstico de leitura e página de novo relato (issue) do projeto.

### 1.0.0 — 2026-12-17

**Primeira versão.** `montarDiagnostico`: aplicativo, modo e banco, estoque em memória, colunas lidas, últimas 40 leituras e as últimas 25 linhas úteis do log, sem senhas (a do Firebird e a do administrador nunca são lidas; trechos `fbPass`/`senhaAdmin`/`senha` e as senhas conhecidas são trocados por `***`) e sem a pasta de dados nem o nome do usuário do Windows. `montarIssue`: endereço da página de novo relato (issue) do projeto com um modelo curto (menos de 2 mil caracteres; o diagnóstico completo vai para a área de transferência). Funções puras.

---

## `src/demo.js`

Firebird simulado.

### 1.3.0 — 2026-12-17

Responde ao `SELECT MAX(coluna de data)` da tabela de produtos (leitura do frescor do banco), ignorando datas mais de 2 dias no futuro; `erroMax: ["COLUNA"]` simula falha nessa consulta.

### 1.2.1 — 2026-12-16

Catálogo do modo de demonstração (`bancoDemo`) com produtos genéricos e coerentes (mercearia, limpeza e papelaria), sem relação com marcas ou lojas. Os bancos usados nos testes (`bancoExemplo`) não mudam.

### 1.2.0 — 2026-11-11

**Textos neutros.**

### 1.1.0 — 2026-11-10

**Versão do Firebird simulada** (`versao` no banco de exemplo responde a `ENGINE_VERSION`).

### 1.0.0 — 2026-11-09

**Primeira versão.** Usado pelos testes e pelo modo `--demo`.

---

## `electron-builder.config.js`

Geração do instalador e da versão portátil.

### 1.1.0 — 2026-11-11

**Desinstalador sem rastros:** `deleteAppDataOnUninstall` e `build/instalador.nsh`.

### 1.0.0 — 2026-11-09

**Primeira versão.** Variante moderna (Electron 44, Windows 10/11 x64) e legado (Electron 22.3.27, Windows 7 a 11 x64 e ia32).

---

## `build/instalador.nsh`

Passos extras do desinstalador.

### 1.0.0 — 2026-11-11

**Primeira versão.** Avisa o vigia para encerrar; numa desinstalação de verdade (não numa atualização), tira o início com o Windows e apaga as cópias do banco (`ProgramData\ConsultaEstoqueDesktop`) e os instaladores do Firebird baixados.

---

## `gerar-instalador.bat`

Gera os instaladores com dois cliques.

### 1.0.0 — 2026-11-09

**Primeira versão.**

---

<a id="ferramentas"></a>

## `ferramentas/gerar-capturas.js`, `ferramentas/gerar-marca.js`

Ferramentas de quem mantém o código (não entram no instalador): refazem as imagens do README. Usam o Playwright, instalado como dependência de desenvolvimento.

### 1.0.0 — 2026-12-16

**Primeira versão.**
- `gerar-capturas.js` (`npm run capturas`): abre o aplicativo real no modo `--demo`, com uma pasta de dados temporária e sem o quiosque, e salva as capturas de `docs/screenshots/` (tela principal nos temas escuro e claro, cartão de preço com e sem estoque, abas das configurações e janela de configuração inicial).
- `gerar-marca.js` (`npm run marca`): gera o banner (`docs/branding/banner.png`), a prévia para redes sociais (`docs/branding/social-preview.png`) e a cópia do ícone (`docs/branding/icon.png`) a partir do ícone do aplicativo e da captura do cartão de preço.

---

<a id="descobrir-preco"></a>

## `ferramentas/descobrir-preco.js`, `ferramentas/descobrir-preco.bat`

Diagnóstico de preço desatualizado, somente leitura: usa a conexão blindada do aplicativo (`src/firebird.js`) e não grava nada no banco nem exibe a senha do Firebird.

### 1.2.2 — 2026-12-23

- Acompanha a nova comparação entre os bancos: distingue data ilegível de banco sem data.

### 1.2.1 — 2026-12-17

A busca do banco passa a escolher, entre vários que abrem, o de atividade mais recente (a validação devolve `frescor`), como o aplicativo; antes, adotava o primeiro que abrisse e podia relatar uma cópia parada como o banco atual. Textos formais ("encontrado", "automaticamente", "novamente").

### 1.2.0 — 2026-12-16

**Busca automática do banco, padrões do Firebird e comparação com o banco do aplicativo.**
- **Enter no caminho do banco** procura o banco automaticamente, com o mesmo método do aplicativo: primeiro na rede, depois neste computador (disco, pastas compartilhadas e rede, com prazos). Cada candidato é aberto só para leitura; o relatório lista os bancos testados.
- **Porta, administrador e senha** em branco usam os padrões do Firebird (3050, `SYSDBA` e `masterkey`). O `.bat` passa as respostas por variáveis (`DP_CAMINHO`, `DP_PORTA`, `DP_USUARIO`, `DP_SENHA`, `DP_PRODUTO`, `DP_PRECO`, `DP_PRECO_ANTIGO`, `DP_CONFIG`), sem problemas com aspas e sem a senha na linha de comando.
- **Banco do aplicativo:** o `config.json` é procurado na pasta de dados de todos os usuários do Windows e na pasta `ConsultaEstoque-dados` da versão portátil. Se o endereço do banco configurado for outro, o mesmo produto é lido também nele (com o acesso do próprio aplicativo) e o relatório compara os dois preços. Sem o `config.json`, o relatório não mostra mais o modo padrão como se fosse o do aplicativo.
- **Preço que o aplicativo mostra** (`--preco-antigo`, opcional): o relatório diz em que coluna ou cadastro esse valor existe, ou que ele não existe no banco lido.
- **Cadastros parecidos:** lista outros cadastros com o mesmo código de barras ou a mesma descrição, com preço e situação.
- Relatório com **resumo** no topo (9 seções).
- 14 testes novos em `test/descobrir-preco.test.js` (30 no total).

### 1.1.0 — 2026-12-16

**Caminho do banco e busca do produto.**
- O `.bat` pergunta primeiro o **caminho do banco** (`SERVIDOR:C:\pasta\SMALL.FDB`; só Enter usa o banco do aplicativo) e depois o produto e o preço novo. `--caminho` aceita `SERVIDOR:caminho`, `SERVIDOR/porta:caminho` ou só o caminho local; pasta compartilhada (`\\servidor\pasta`) é recusada com explicação.
- O produto pode ser informado por **código** (com ou sem zeros à esquerda), **código de barras** ou **nome**.
- 3 testes novos em `test/descobrir-preco.test.js` (16 no total).

### 1.0.0 — 2026-12-16

**Primeira versão.**
- Mostra de qual banco o aplicativo lê (servidor, caminho, modo, versão do Firebird), a idade do conteúdo (data mais recente de cada coluna de data) e as últimas linhas relevantes do log.
- Compara o preço novo informado com todas as colunas numéricas do produto e indica a coluna que o tem, sugerindo a coluna principal e a de reserva (`PRECO`), com a estatística das colunas de preço na tabela inteira e as outras tabelas com nome de preço ou promoção.
- `descobrir-preco.bat` (ASCII, CRLF) pergunta o produto e o preço e grava `relatorio-preco.txt`.
- 13 testes em `test/descobrir-preco.test.js` (incluídos no `npm test`).

---

## `.github/workflows/build.yml`

CI.

### 1.4.2 — 2026-11-12

Texto da página da Release em linguagem formal, com a pergunta da localização do banco de dados (rede, este computador ou seleção manual).

### 1.4.1 — 2026-11-12

Roda em qualquer branch (`branches: ["**"]`), sem nome de ferramenta no filtro.

### 1.4.0 — 2026-11-12

**`SHA256SUMS.txt` na Release** com a impressão digital de cada `.exe`, e no texto da Release como conferir no PowerShell (`Get-FileHash`) — para quem receber "Installer integrity check has failed" (download estragado).

### 1.3.0 — 2026-11-10

**Instaladores à prova de rede instável e texto da Release atualizado.** Até 3 tentativas para gerar os instaladores (uma queda de conexão no download do Electron derrubou a publicação da 1.5.0), downloads do Electron/electron-builder guardados em cache entre execuções e texto da Release com a configuração inicial atual (nome da loja e senha opcionais; sair com Ctrl+Shift+Q e a senha, se houver).

### 1.2.0 — 2026-11-10

**Release automática a cada versão nova na `main`:** cria a tag `v<versão do package.json>` e publica os instaladores e as versões portáteis. Release que já tem todos os arquivos é pulada; se faltar algum (envio interrompido), é completada. Tag `v*` enviada à mão ou disparo manual numa tag continuam publicando.

### 1.1.0 — 2026-11-10

**Release automática:** com tag `v*`, publica os instaladores e as versões portáteis (moderna e legado) numa Release do GitHub. O teste de abertura grava o log do Chromium e, se a 1ª abertura cair (máquina virtual sem placa de vídeo), exige que a 2ª abra no modo seguro.

### 1.0.0 — 2026-11-09

**Primeira versão.** Testes no Linux; instaladores no Windows (moderno e legado), com teste de abertura do aplicativo empacotado em modo demonstração.
