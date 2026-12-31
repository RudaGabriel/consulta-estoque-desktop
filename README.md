<p align="center">
  <img src="docs/branding/banner.png" alt="Consulta Estoque: consulta de preço e estoque para o balcão, somente leitura, para o Windows" width="100%">
</p>

<h1 align="center">
  <img src="docs/branding/icon.png" alt="" width="40" height="40" align="top">
  Consulta Estoque
</h1>

<p align="center">
  Consulta de preço e estoque sobre banco de dados Firebird, com leitor de código de barras e tela cheia (quiosque), para o Windows.
</p>

<p align="center">
  <img alt="aplicativo: v1.11.0" src="https://img.shields.io/badge/aplicativo-v1.11.0-2563EB?style=flat">
  <img alt="plataforma: Windows 7 a 11" src="https://img.shields.io/badge/plataforma-Windows%207%20%7C%208%20%7C%2010%20%7C%2011-0078D4?style=flat&logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHZpZXdCb3g9JzAgMCAyNCAyNCcgZmlsbD0nd2hpdGUnPjxyZWN0IHg9JzMnIHk9JzMnIHdpZHRoPSc4JyBoZWlnaHQ9JzgnLz48cmVjdCB4PScxMycgeT0nMycgd2lkdGg9JzgnIGhlaWdodD0nOCcvPjxyZWN0IHg9JzMnIHk9JzEzJyB3aWR0aD0nOCcgaGVpZ2h0PSc4Jy8%2BPHJlY3QgeD0nMTMnIHk9JzEzJyB3aWR0aD0nOCcgaGVpZ2h0PSc4Jy8%2BPC9zdmc%2B&logoColor=white">
  <img alt="arquitetura: 64 e 32 bits" src="https://img.shields.io/badge/arquitetura-64%20e%2032%20bits-0E7490?style=flat">
  <img alt="idioma: pt-BR" src="https://img.shields.io/badge/idioma-pt--BR-16A34A?style=flat">
  <img alt="banco: somente leitura" src="https://img.shields.io/badge/banco-somente%20leitura-DC2626?style=flat&logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHZpZXdCb3g9JzAgMCAyNCAyNCcgZmlsbD0nbm9uZScgc3Ryb2tlPSd3aGl0ZScgc3Ryb2tlLXdpZHRoPScyLjInIHN0cm9rZS1saW5lY2FwPSdyb3VuZCcgc3Ryb2tlLWxpbmVqb2luPSdyb3VuZCc%2BPHBhdGggZD0nTTEyIDIyczgtNCA4LTEwVjVsLTgtMy04IDN2N2MwIDYgOCAxMCA4IDEweicvPjxwYXRoIGQ9J205IDEyIDIgMiA0LTQnLz48L3N2Zz4%3D&logoColor=white">
  <img alt="funciona: sem internet" src="https://img.shields.io/badge/funciona-sem%20internet-0891B2?style=flat">
  <img alt="testes: 188 passando" src="https://img.shields.io/badge/testes-188%20passando-22C55E?style=flat&logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHZpZXdCb3g9JzAgMCAyNCAyNCcgZmlsbD0nbm9uZScgc3Ryb2tlPSd3aGl0ZScgc3Ryb2tlLXdpZHRoPScyLjInIHN0cm9rZS1saW5lY2FwPSdyb3VuZCcgc3Ryb2tlLWxpbmVqb2luPSdyb3VuZCc%2BPHBhdGggZD0nTTkgMnY2TDQgMTlhMiAyIDAgMCAwIDEuOCAzaDEyLjRhMiAyIDAgMCAwIDEuOC0zTDE1IDhWMicvPjxwYXRoIGQ9J004IDJoOCcvPjxwYXRoIGQ9J003IDE1aDEwJy8%2BPC9zdmc%2B&logoColor=white">
  <img alt="licença: proprietária" src="https://img.shields.io/badge/licen%C3%A7a-propriet%C3%A1ria-6B7280?style=flat">
</p>

<p align="center">
  <a href="#instalacao">Instalar</a> · <a href="#uso">Usar</a> · <a href="#leitor">Leitor</a> · <a href="#quiosque">Quiosque e senha</a> · <a href="#modos">Modos</a> · <a href="#banco">Banco automático</a> · <a href="#configuracao">Configurar</a> · <a href="#antigos">PCs antigos</a> · <a href="#atualizacoes">Atualizações</a> · <a href="#seguranca">Segurança</a> · <a href="#problemas">Problemas</a>
</p>

O **Consulta Estoque** é um aplicativo de Windows, de **janela própria** (não abre no navegador), para consultar **preço e estoque** dos produtos guardados num banco de dados **Firebird** (arquivo `SMALL.FDB`). Ele **nunca escreve no banco**: pode ficar ligado o dia todo num computador do balcão ou do corredor da loja sem risco para o caixa. Com um **leitor de código de barras** USB ou Bluetooth (modo teclado, inclusive leitores 2D), basta passar o produto: o preço aparece em destaque na tela.

![Cartão de preço do Consulta Estoque com o preço em destaque, o estoque, a unidade e o código de barras](docs/screenshots/cartao-preco-escuro.png)

## 📸 Capturas de tela

As capturas abaixo foram feitas no modo de demonstração (`--demo`), com produtos de exemplo e sem banco de dados.

| Tela principal (tema escuro) | Tela principal (tema claro) |
|---|---|
| ![Lista de produtos com busca, filtros de estoque e ordem, no tema escuro](docs/screenshots/tela-principal-escuro.png) | ![Busca por nome com o termo destacado nos resultados, no tema claro](docs/screenshots/tela-principal-claro.png) |

**Cartão de preço:** o produto lido abre num cartão centralizado, como uma etiqueta de gôndola, para ler de longe. O estoque aparece em verde (com saldo), cinza (zerado) ou vermelho (negativo), e o selo *Ao vivo* indica que estoque e preço foram relidos do banco naquele instante:

| Produto com estoque (tema escuro) | Produto sem estoque (tema claro) |
|---|---|
| ![Cartão de preço com o produto, o preço grande e o estoque em verde](docs/screenshots/cartao-preco-escuro.png) | ![Cartão de preço de um produto sem estoque, no tema claro](docs/screenshots/cartao-sem-estoque-claro.png) |

**Primeira abertura:** o nome da loja e a senha do administrador são opcionais (sem senha, todas as funções ficam liberadas):

<p align="center">
  <img src="docs/screenshots/configuracao-inicial.png" alt="Janela de boas-vindas com os campos opcionais Nome da loja, Senha do administrador e Repita a senha" width="640">
</p>

**Configurações:** modos de leitura, banco de dados, opções do Windows (quiosque) e atualizações do aplicativo:

| Consulta (modos de leitura) | Banco de dados |
|---|---|
| ![Aba Consulta com os modos Instantâneo, Cópia do banco e Leitura direta](docs/screenshots/config-consulta.png) | ![Aba Banco de dados com o servidor, o caminho e a localização do banco](docs/screenshots/config-banco.png) |

| Windows (quiosque) | Atualizações |
|---|---|
| ![Aba Windows com as opções do quiosque: abrir com o Windows, persistência, sempre no topo e outras](docs/screenshots/config-windows.png) | ![Aba Atualizações com a verificação de versão, a frequência e o botão Baixar e instalar](docs/screenshots/atualizacoes.png) |

## Recursos

- **Cartão de preço.** O produto lido abre num cartão com o preço em destaque, o estoque, a unidade e o código de barras. A próxima leitura já substitui a anterior.
- **Localiza o banco automaticamente.** Pergunta se o banco fica **na rede**, **neste computador** ou se será informado por **seleção manual**. Na busca automática, começa pelo local escolhido e **examina tudo**: disco deste computador, pastas compartilhadas e a rede inteira. Havendo mais de um `SMALL.FDB` (o banco em uso e cópias antigas), adota o de **atividade mais recente** (data da última venda). Sem `SMALL.FDB` em lugar nenhum, mostra os outros arquivos `.FDB` encontrados para você escolher.
- **Busca avançada.** Coringa `*` (`ARROZ*5KG`) e filtros de preço e de peso na própria busca: `ARROZ >50` (R$ 50 ou mais), `ARROZ <50` (até R$ 50) e `FARINHA >9KG` (9 kg ou mais).
- **Três modos.** **Instantâneo** (padrão): uma leitura rápida e leve a cada intervalo (e ao abrir o aplicativo), sem instalar nada; o produto aberto é relido naquele instante. **Cópia do banco** (gbak): copia o banco inteiro para este computador, em intervalos de horas ou uma vez ao dia, no horário escolhido. **Leitura direta**: lista a cada minuto e produto aberto ao vivo. Os três funcionam com o servidor fora do ar (estoque salvo).
- **Abre imediatamente.** O último estoque carregado fica salvo no computador e aparece assim que o aplicativo abre, mesmo sem rede; logo em seguida é atualizado. Só a **Cópia do banco** (pesada) ainda no prazo não é refeita ao abrir.
- **Andamento.** Barra abaixo do topo enquanto o estoque atualiza: na **Cópia do banco**, a porcentagem e o tempo que falta (estimado pela última cópia); no **Instantâneo**, o tempo da leitura.
- **Somente leitura.** Nunca grava nada no banco de dados.
- **Quiosque.** Abre em tela cheia e não sai dela; com a senha do administrador (opcional), não fecha sem ela. Se for fechado à força ou travar, **é reaberto automaticamente em 1 a 2 segundos**. Abre junto com o Windows, uma instância só.
- **Atualizações.** Verifica se há versão nova (uma vez ao dia, por semana ou por mês, ou só pelo botão **Verificar agora**). Qualquer pessoa pode verificar e mudar a frequência; baixar e instalar exige a senha do administrador. Sem internet, nada muda.
- **Diagnóstico de leitura.** Em *Configurações → Diagnóstico*, uma linha curta para cada produto aberto mostra o preço lido e se ele foi **relido do banco naquele instante** ou veio da **última leitura** (com o motivo). É possível **copiar o diagnóstico** ou **enviá-lo ao GitHub** para ajudar a localizar o erro, sem senhas.
- **PCs antigos e novos.** Versão moderna (Windows 10/11, 64 bits) e versão **legado** (Windows 7 a 11, 64 e 32 bits). Modo leve sem animações.

<a id="instalacao"></a>

## 🚀 Instalação em 2 passos

> **Requisitos:** Windows 7 ou mais novo · acesso ao servidor do banco de dados pela rede (porta **3050** do Firebird). Não precisa instalar Node.js nem nada além do aplicativo.

1. **Baixe o arquivo certo** na aba **[Releases](https://github.com/RudaGabriel/consulta-estoque-desktop/releases)** do GitHub (versão mais recente):

   | Computador | Arquivo |
   |---|---|
   | Windows 10 ou 11, 64 bits (a maioria) | `ConsultaEstoque-<versão>-win10-11-x64-instalador.exe` |
   | Windows 7, 8 ou 8.1 | `ConsultaEstoque-<versão>-legado-win7-a-11-x64-instalador.exe` |
   | Windows de **32 bits** (qualquer versão) | `ConsultaEstoque-<versão>-legado-win7-a-11-ia32-instalador.exe` |
   | Sem instalar (pendrive, pasta da rede) | o mesmo arquivo terminado em `-portatil.exe` |

   > 💡 Para saber se o Windows é de 32 ou 64 bits: *Configurações → Sistema → Sobre → Tipo de sistema* (no Windows 7: *Painel de Controle → Sistema*).

2. **Execute o instalador** e abra o **Consulta Estoque** pelo atalho da Área de Trabalho. Na primeira vez ele:
   - pede o **nome da loja** e a **senha do administrador** — os dois **opcionais** (sem senha, todas as funções ficam liberadas);
   - pergunta **onde está o banco de dados**: **Na rede (servidor)**, **Neste computador** ou **Seleção manual** (o servidor e o caminho são informados em *Configurações → Banco de dados*, que abre em seguida). Também é possível **Decidir mais tarde**;
   - procura o banco automaticamente (exceto na seleção manual) e lê o estoque no modo **Instantâneo** (o padrão, que não precisa instalar nada neste computador); em alguns segundos ele aparece.

   O **Firebird neste computador** só é usado pelo modo opcional **Cópia do banco**: escolhendo esse modo, o aplicativo oferece instalá-lo (veja [Firebird neste computador](#firebird)).

   Daí em diante ele abre junto com o Windows, em tela cheia.

> ⚠️ O Windows pode mostrar "O Windows protegeu o computador" porque o aplicativo não tem assinatura digital paga. Clique em **Mais informações → Executar assim mesmo**.

<details>
<summary><b>Gerar o instalador no próprio computador (opcional)</b></summary>

Com o [Node.js](https://nodejs.org) 20 ou mais novo instalado, dê dois cliques em **`gerar-instalador.bat`** e escolha a versão. Os arquivos ficam na pasta `dist`. Pela linha de comando:

```powershell
npm ci
npm run dist          # Windows 10/11, 64 bits
npm run dist:legado   # Windows 7 a 11, 64 e 32 bits
```
</details>

<details>
<summary><b>Conhecer a tela sem banco (modo demonstração)</b></summary>

Abra com o parâmetro `--demo` (ex.: um atalho para `"Consulta Estoque.exe" --demo`). A tela mostra produtos de exemplo, sem conectar em banco nenhum.
</details>

---

<a id="uso"></a>

## 🖥️ Uso no dia a dia

| Quero… | Como |
|---|---|
| Ver o preço de um produto | **Passe o leitor** no código de barras. O que estiver escrito na busca é apagado e o cartão de preço abre automaticamente. |
| Procurar pelo nome | Digite parte do nome (sem se preocupar com acentos ou maiúsculas): `arroz tipo`. |
| Procurar com coringa | `*` representa "qualquer trecho": `arroz*5kg` encontra `ARROZ TIPO 1 5KG` e `ARROZ INTEGRAL 5KG` (as partes na ordem, no mesmo campo). |
| Filtrar pelo preço | `arroz >50` = arroz de **R$ 50 ou mais**; `arroz <50` = de **R$ 50 ou menos** (o próprio valor entra). Vale `>=`, `<=`, centavos (`<49,90`) e os dois juntos (`arroz >20 <100`). |
| Filtrar pelo peso | `farinha >9kg` = farinhas de **9 kg ou mais**; `tempero <500g` = de **até 500 g** (o próprio peso entra). Vale com espaço (`> 9 kg`), com vírgula (`>1,5kg`), em gramas (`g`, `gr`) e junto com o preço (`farinha >9kg <200`). O peso de cada produto é o escrito na descrição (ex.: `FARINHA DE TRIGO 10KG`, `TEMPERO 85G`); produtos sem peso na descrição ficam de fora desse filtro. |
| Procurar pelo código interno | Digite o código: `123` também encontra `00123`. |
| Frase exata / tirar uma palavra | `"arroz tipo"` · `arroz -integral` (o `-` na frente exclui da busca os produtos com aquela palavra; a dica aparece ao lado dos filtros) |
| Ver o produto em tamanho grande | O produto lido (ou clicado) abre num cartão **centralizado**, como uma etiqueta de gôndola: nome grande e o **preço ocupando cerca de 1/4 da altura da tela** ("R$" pequeno no alto), para ler de longe. Caixas vazias (unidade, código de barras, mínimo) não aparecem. |
| Ver todos os campos do produto | No cartão, clique em **Todos os campos do produto** (só aparecem os campos preenchidos). |
| Fechar o cartão | **Esc**, o **X** ou simplesmente **voltar a digitar** na busca. Um segundo **Esc** limpa a busca. |
| Voltar ao topo da lista | Depois de rolar a lista, aparece um botão redondo com uma seta no canto: ele volta ao começo da lista. |
| Filtrar | **Estoque** (com, sem, negativo), **Só ativos**, **Contém** e **Ordem**. Os filtros ficam guardados. A opção **Abaixo do mínimo** só aparece quando o banco tem o estoque mínimo preenchido nos produtos (sem mínimo cadastrado ela não teria sentido — não é o mesmo que negativo). |
| Exportar a lista | *Configurações → Administrador → Exportar a lista* (com a senha) → planilha CSV. |
| Atualizar agora | **Atualizar** ou **F5**. O aplicativo **pergunta antes**, explicando o que vai acontecer e quando seria a próxima atualização automática: no **Instantâneo** (padrão), "Ler o estoque do servidor agora?" (leva alguns segundos); na **Cópia do banco**, "Fazer uma nova cópia do banco agora?" (com quanto a última cópia levou). Na **Leitura direta** atualiza imediatamente. Com uma atualização já em andamento, só avisa. |
| Acompanhar a atualização | Uma barra aparece abaixo do topo. Na **Cópia do banco**: etapa (copiando do servidor / restaurando aqui), porcentagem e **quanto falta** — a estimativa vem da duração da última cópia; na primeira, a barra corre sem porcentagem e mostra o tempo decorrido. No **Instantâneo**: o tempo da leitura. |
| Limpar a tela | Automaticamente, **1 minuto** depois da última tecla ou leitura (busca e cartão somem). |
| Sair do aplicativo | **Ctrl+Shift+Q** e a senha do administrador. |
| Aumentar/diminuir o texto | **Ctrl + +** / **Ctrl + −** / **Ctrl + 0**, ou *Configurações → Tela*. |
| Ver a versão do aplicativo | Ao lado do nome, no topo da tela (ex.: `v1.10.1`, em tom discreto). Também em *Configurações → Diagnóstico*. Havendo versão nova, aparece ao lado, também discreto, "versão X disponível". |
| Ver como cada preço foi lido | *Configurações → Diagnóstico → Leituras recentes* (área livre): uma linha por produto aberto, com o código, o código de barras, o preço e o estoque lidos, e `via=vivo` (relido do banco naquele instante) ou `via=lista` (valor da última leitura, com o motivo entre parênteses e a idade do dado). Traz ainda o valor que a lista tinha, a carga da lista usada, as colunas que mudaram, cadastros repetidos e o texto lido pelo leitor. |
| Copiar o diagnóstico para enviá-lo ao suporte | *Configurações → Diagnóstico → Copiar o diagnóstico* (livre) e cole (Ctrl+V) onde precisar. |
| Enviar o diagnóstico ao GitHub | *Configurações → Diagnóstico → Enviar ao GitHub* (com a senha do administrador, quando houver, e depois de uma confirmação): o aplicativo copia o diagnóstico e abre no navegador a página de novo relato (issue) do projeto; cole (Ctrl+V), confira e envie. Nada é enviado automaticamente. |
| Procurar uma versão nova do aplicativo | *Configurações → Atualizações → Verificar agora* (sem senha). Veja [Atualizações](#atualizacoes). |
| Ver a situação do banco | Clique no indicador do topo (bolinha verde = atualizado, amarela = mostrando dados salvos porque o banco falhou, vermelha = sem conexão). Ao lado aparecem a hora da última atualização, o número de itens e o modo (instantâneo, cópia do banco ou leitura direta). |

### Atalhos de teclado

| Tecla | Ação |
|---|---|
| **Enter** | Busca e abre o produto lido (1 resultado ou 1 código exato) |
| **Esc** | Fecha o painel/cartão; depois limpa a busca |
| **F2**, **F3** ou **Ctrl+F** | Vai para a busca |
| **F5** | Atualiza o estoque agora |
| **F10** ou **Ctrl+,** | Configurações |
| **Ctrl+Shift+Q** | Sair do aplicativo (pede a senha do administrador) |
| **Ctrl + + / − / 0** | Tamanho do texto |

---

<a id="leitor"></a>

## 🏷️ Leitores de código de barras (USB ou Bluetooth)

O leitor funciona como um teclado: "digita" o código e envia **Enter**. O aplicativo oferece suporte a esse funcionamento:

- **O campo de busca está sempre pronto.** O aplicativo já abre com o foco nele. Se o foco sair (um clique num botão, numa linha da lista), ele volta automaticamente; se ficar num filtro ou em outro campo, volta **30 segundos depois da última ação** (e é conferido novamente a cada 30 s) — só na tela principal, nunca com as configurações ou uma janela de pergunta abertas. Uma leitura com o foco em outro lugar também cai na busca.
- **Cada leitura substitui o que estava escrito.** Ao reconhecer o leitor, pela velocidade em que ele "digita", o aplicativo apaga automaticamente o texto que estava na busca (um código anterior ou algo digitado pela metade). A digitação de uma pessoa não é afetada. Vale com o texto selecionado ou não. Somente códigos de 1 caractere (ou de 2, em um leitor que não envia Enter nem TAB) dependem de o texto estar selecionado.
- **Abre o produto automaticamente** quando há 1 resultado ou exatamente 1 produto com aquele código de barras, código ou referência. Funciona com EAN cadastrado com pontos ou espaços.
- **Produto fora dos filtros** (ex.: inativo com "Só ativos" ligado): a leitura mostra o produto mesmo assim, com um aviso.
- **Não encontrado:** cartão vermelho "Produto não encontrado" com o código lido.
- **Som** (opcional): bipe agudo e **bem audível** quando encontra, dois bipes graves quando não encontra. O **volume** se ajusta em *Configurações → Tela → Volume do bipe* (com botão **Testar o som**).
- **Leitor que termina com TAB** em vez de Enter: tratado como Enter (*Configurações → Tela*).
- **Limpeza automática:** 1 minuto depois da última tecla, leitura ou toque, a busca e o cartão somem e a lista volta ao início (configurável; 0 = nunca).

> 💡 **QR Code:** leitores 2D funcionam normalmente com o código de barras do produto. Um QR Code só é reconhecido quando contém exatamente o código, o EAN ou a referência cadastrados; QR Codes com link (ex.: `https://...`) ou com várias linhas não são reconhecidos.

> 💡 Leitores Bluetooth no modo "HID/teclado" funcionam igual aos USB. Se o leitor estiver em outro modo (porta serial/SPP), mude-o para teclado conforme o manual dele.

---

<a id="quiosque"></a>

## 🔐 Quiosque, senha do administrador e Windows

O aplicativo foi feito para funcionar sem supervisão num computador da loja, usado pelos clientes. Por isso:

- **Tela cheia permanente.** Abre em tela cheia e não sai dela: não há botão de tela cheia, F11 não funciona e a janela não minimiza.
- **Não fecha sem a senha.** Alt+F4, o "X" e Ctrl+W são ignorados. Para sair: **Ctrl+Shift+Q** (ou *Configurações → Administrador → Sair do aplicativo*) e a senha (sem senha definida, só confirma).
- **Persistência.** Um processo pequeno, o **vigia**, reabre o aplicativo se ele for fechado sem a senha (pelo Gerenciador de Tarefas, por exemplo) ou se travar e cair — **em 1 a 2 segundos**.
  - Saindo com a senha, o vigia termina junto.
  - Ele aparece no Gerenciador de Tarefas como "Consulta Estoque".
- **Uma instância só.** Abrir novamente (atalho, Windows, vigia) não cria outra cópia na memória: a que já está aberta vem para a frente e a nova sai imediatamente.
- **Senha do administrador (opcional).**
  - Na primeira abertura o aplicativo pede o nome da loja e a senha; os dois podem ficar em branco.
  - **Sem senha, todas as funções ficam liberadas**: qualquer pessoa pode alterar as configurações e sair. É possível criar a senha depois (*Administrador → Criar a senha*) e para removê-la (*Administrador → Remover a senha*).
  - Guardada só como *hash* PBKDF2; a senha em si nunca é gravada.
  - Protege as abas **Consulta**, **Banco de dados**, **Windows** e **Administrador**, a exportação, a pasta de dados e a saída.
  - A consulta de preço e as opções visuais (tema, tamanho do texto, som) continuam livres.
  - O desbloqueio vale 5 minutos e termina ao fechar as configurações.
  - Senha errada impõe uma espera crescente (1, 2, 4… até 60 s).
- **Modo manutenção** (*Administrador*): sai da tela cheia temporariamente para mexer no computador. Volta pelo mesmo botão ou ao reiniciar.
- **Remoção completa:** o desinstalador da versão instalada e o botão *Administrador → Apagar esta versão portátil* tiram tudo o que o aplicativo criou (dados, cópias, início com o Windows). Veja [Solução de problemas](#problemas).
- **Desligar ou reiniciar o Windows** nunca é bloqueado.

Opções da aba **Windows** (com a senha):

| Opção | Padrão | O que faz |
|---|---|---|
| Abrir junto com o Windows | ligada | Inicia o aplicativo ao entrar no Windows |
| Persistência | ligada | O vigia reabre o aplicativo fechado sem a senha |
| Sempre acima das outras janelas | ligada | Fica por cima de tudo (*topmost*) |
| Manter em primeiro plano | ligada | Se outra janela pegar o foco, o aplicativo volta para a frente |
| Impedir descanso | ligada | A tela não apaga e o PC não entra em descanso |
| Ocultar da barra de tarefas | **ligada** | Some da barra de tarefas (ligada também nos computadores que já usavam uma versão anterior, uma vez só) |
| Esconder o cursor parado | desligada | O ponteiro do mouse some após 4 s sem mexer |
| Reiniciar todo dia às… | vazio | Reinicia o aplicativo num horário (memória limpa em PCs fracos) |
| Abrir no monitor | principal | Em PCs com duas telas, escolhe em qual o quiosque aparece |
| Aceleração gráfica | **desligada** | Ligue só se a tela ficar lenta (reinicia). Desligada é o mais estável em PCs antigos; vem desligada também em quem já usava, uma vez só |

<details>
<summary><b>Esqueci a senha do administrador</b></summary>

1. Pressione **Ctrl+Alt+Del → Gerenciador de Tarefas**.
2. Finalize **todos** os processos "Consulta Estoque" (o aplicativo e o vigia).
3. Abra a pasta de dados (`%APPDATA%\Consulta Estoque`, ou `ConsultaEstoque-dados` ao lado do `.exe` portátil).
4. No `config.json`, apague a linha `"senhaAdmin": "..."` e salve.
5. Abra o aplicativo novamente: ele pede uma senha nova.
</details>

---

<a id="modos"></a>

## 🔁 Modos de leitura

Escolha em *Configurações → Consulta*. Em todos os modos o aplicativo **só lê** o banco.

| | **Instantâneo** (padrão) | **Cópia do banco** | **Leitura direta** |
|---|---|---|---|
| Como funciona | Uma leitura só da tabela de produtos, em transação somente leitura, a cada intervalo e ao abrir o aplicativo; o produto aberto é **relido naquele instante** (selo *Ao vivo*) | Backup do banco inteiro (`gbak`) e restauração somente leitura **neste computador**; a consulta lê a cópia | Lê o banco do servidor em somente leitura e **relê o produto aberto naquele instante** (selo *Ao vivo*) |
| Peso no servidor | Mínimo (alguns segundos a cada intervalo + uma consulta pequena por produto aberto) | Maior (minutos a cada cópia) | Uma leitura da lista a cada intervalo + uma consulta pequena por produto aberto |
| Precisa instalar algo aqui? | Não | Firebird neste computador (sem ele, usa o Instantâneo) | Não |
| Atualidade | Produto aberto ao vivo; a lista, do intervalo (padrão **3 horas**; *Atualizar*/F5 a qualquer momento) | Do intervalo (padrão 3 horas) **ou uma vez ao dia**, no horário escolhido | Lista a cada 60 s; produto aberto ao vivo |
| Servidor fora do ar | Continua com o último estoque salvo (o cartão mostra o valor da última leitura) | Continua com a última cópia | Mostra os dados salvos e avisa |

**Agenda da Cópia do banco.** Na primeira vez em que a **Cópia do banco** é usada (ao escolher o modo ou ao abrir o aplicativo já nesse modo), o aplicativo pergunta quando a cópia deve ser feita:

| Opção | O que acontece |
|---|---|
| **Em intervalos de horas** | Pergunta de quantas em quantas horas (1 a 24). A cópia é feita a cada intervalo (no mínimo 3 vezes a duração da última cópia) |
| **Uma vez ao dia** | Pergunta o horário (ex.: `06:00`, antes da abertura da loja). A cópia é feita todos os dias nesse horário. Se o computador estiver desligado no horário, a cópia é feita ao abrir o aplicativo; depois de uma cópia, a seguinte nunca fica a menos de 1 hora |

Também é possível **Decidir mais tarde** (vale o intervalo); essa escolha fica gravada e a pergunta não volta a cada abertura. Na abertura, a pergunta só aparece com a tela liberada (sem senha do administrador): com senha, a tela pública nunca fica presa nela, e o administrador é perguntado uma vez ao abrir *Configurações → Consulta*. A mesma opção fica em *Configurações → Consulta → Agenda da Cópia do banco*. Ela existe só na Cópia do banco: o **Instantâneo** é uma leitura de segundos e usa o intervalo; a **Leitura direta** tem a própria recarga.

**Persistente até concluir.** Nos dois modos (intervalos ou uma vez ao dia), uma cópia que falha não espera o próximo horário: com o servidor desligado ou sem rede, o aplicativo tenta novamente em 30 segundos, 1, 2, 4 e 8 minutos e depois a cada 10 minutos, até o banco ficar disponível e a cópia ser concluída; a cópia cancelada por passar do **tempo máximo de uma cópia** tenta novamente em 30 minutos. Só depois de concluída a cópia volta à agenda (o próximo intervalo ou o próximo dia, no horário escolhido). Fechar e abrir o aplicativo não perde a cópia pendente: ao abrir, a cópia atrasada é feita.

**Por que o Instantâneo é seguro como padrão:** é um único `SELECT` na tabela de produtos, numa transação **somente leitura**, *READ COMMITTED* sem espera — ele não bloqueia o caixa nem espera por ele, e o resultado é o mesmo que o gbak mostraria naquele instante (só a tabela de produtos, que é o que a consulta usa).

<details>
<summary><b>Como a cópia por gbak é feita por dentro</b></summary>

1. Confere se o Firebird deste computador responde (porta 3050). Sem ele, a Cópia do banco lê no modo instantâneo.
2. `gbak -b -g SERVIDOR:C:\...\SMALL.FDB` gera o backup em `%ProgramData%\ConsultaEstoqueDesktop\copias`. O `-g` é uma leitura da "foto" atual do banco, sem coleta de lixo.
3. `gbak -c -mode read_only` restaura a cópia somente leitura no Firebird local (`SMALL_OFFLINE_AAAAMMDD_HHMMSS.FDB`).
4. A cópia nova só entra **pronta**: temporário → nome final → manifesto `copia.json`. Se algo falhar, a cópia anterior continua valendo.
5. Cópias antigas e temporários são apagados. Só arquivos com nome criado pelo próprio aplicativo, dentro da pasta das cópias.

- Usuário e senha vão ao gbak por **variável de ambiente** (`ISC_USER`/`ISC_PASSWORD`), nunca na linha de comando.
- O gbak roda com **prioridade abaixo do normal** (o caixa tem preferência).
- O intervalo entre cópias cresce para **3× a duração da última cópia**: o servidor nunca fica ocupado mais que 1/3 do tempo.
- **Tempo máximo de UMA cópia** (*Avançado*, padrão 30 min) não é o intervalo: é um limite de segurança. Se uma cópia passar desse tempo (servidor travado, rede lenta), ela é cancelada, a anterior continua valendo e a próxima tentativa vem no horário normal. Os dois não se atrapalham: uma cópia só começa depois que a anterior terminou.
- Depois da primeira cópia completa, **nenhuma outra começa logo em seguida**: a próxima só no fim do intervalo (ou com *Atualizar*/F5, que pergunta antes).
- O gbak é procurado automaticamente: configurado → serviço do Firebird (pelo registro do Windows, rápido; mesma versão) → pastas conhecidas → `PATH`.
- **Andamento:** a barra abaixo do topo mostra a etapa, a porcentagem e quanto falta, pela duração da última cópia (guardada em `copia.json`).
- **Ao abrir o aplicativo** (só na Cópia do banco) a cópia não é refeita se a última ainda está no prazo (padrão 3 horas) e é do mesmo banco: a próxima fica para quando o prazo vencer. Com a agenda **uma vez ao dia**, a cópia é mantida se foi feita depois do último horário diário. *Atualizar*/F5 faz imediatamente.
</details>

---

<a id="banco"></a>

## 🌐 Banco encontrado automaticamente

Na primeira vez, e sempre que o banco configurado falhar (servidor desligado, IP trocado, caminho errado), o aplicativo **procura o banco automaticamente e atualiza a configuração** (exceto na **Seleção manual**).

**Localização do banco de dados.** Na primeira abertura o aplicativo pergunta onde o banco fica (é possível alterar em *Configurações → Banco de dados → Onde o banco deve estar*):

| Meta | Ordem |
|---|---|
| **Na rede** (padrão) | Servidores da rede primeiro; este computador por último |
| **Neste computador** | O Firebird deste computador primeiro; depois a rede |
| **Seleção manual** | Sem busca automática: o administrador informa o servidor e o caminho do `SMALL.FDB` em *Configurações → Banco de dados* (com o caminho em branco, ele é procurado só no servidor informado). O aplicativo nunca troca o banco escolhido. O botão **Procurar o banco** continua disponível |

Nos dois casos a busca **varre tudo**: o disco deste computador (todas as unidades, a fundo), as pastas compartilhadas de todos os servidores encontrados e a rede inteira. As etapas:

1. **A configuração do sistema de gestão.** Lê os `.ini`/`.cfg` das pastas de programa deste computador (encontradas na varredura do disco), das **unidades de rede** (ex.: `H:` → `\\SERVIDOR\Sistema`), das pastas que os servidores compartilham e dos **atalhos** da Área de Trabalho e do Menu Iniciar que apontam para a rede. Ali está o endereço que o próprio sistema usa, como `SERVIDOR:C:\Sistema\Dados\SMALL.FDB`.
2. **Os servidores da rede.** Os citados nessas pistas, **pelo nome** (que não muda quando o IP muda), o configurado, o nome `SERVIDOR` e os que a varredura da rede encontrar com a porta 3050 aberta. A varredura cobre a rede local, VPN (faixa `100.64`) e o cabo direto `169.254`.
3. **O `SMALL.FDB` nas pastas compartilhadas** de todos esses servidores: as dos atalhos, as **unidades de rede** e **todas as pastas que o próprio servidor compartilha** (a mesma lista do "Rede" do Windows). Encontrou `\\SERVIDOR\Sistema\Dados\SMALL.FDB`? Então o banco está no `SERVIDOR`, e o aplicativo o abre **pelo Firebird do servidor** (ex.: `SERVIDOR:C:\Sistema\Dados\SMALL.FDB`). Para saber em que pasta do servidor fica o compartilhamento, usa a **mesma estrutura de pastas deste computador** (servidores costumam repetir a instalação dos caixas) e depois a raiz e `Program Files` de `C:` a `H:`. Servidor desligado é pulado imediatamente.
4. **Os caminhos das pistas em cada servidor** — os mesmos em outras unidades (`C:` a `H:`) — e os genéricos (`\SMALL.FDB`, `\Dados\SMALL.FDB`, `\Banco\SMALL.FDB`). A busca não usa nenhum nome de pasta de fabricante: só o que encontra neste computador e na rede. Se não encontrar num servidor sem pastas compartilhadas, informe o caminho uma vez em *Configurações → Banco de dados*.
5. **Este computador** (`127.0.0.1`), se ele tiver o Firebird e um `SMALL.FDB` — por último, ou primeiro quando a meta é **Neste computador**.

**Mais de um `SMALL.FDB` no servidor?** É comum o servidor guardar o banco em uso e cópias antigas (por exemplo, uma na raiz da pasta compartilhada e outra dentro da pasta do programa). Quando mais de um abre, a busca **compara a data da atividade mais recente de cada um** e adota o de **dados mais recentes**, e não o primeiro que abrir:

- **A data é descoberta automaticamente, sem lista fixa de nomes.** O aplicativo examina as colunas de **data** da tabela de produtos (apenas colunas do tipo data; marcadores numéricos e colunas de vencimento, validade ou prazo são ignorados) e escolhe pelo nome: primeiro a de **venda, saída ou movimento**; na falta dela, a de **alteração ou atualização**; por último, a de **compra, entrada ou cadastro**. Funciona com nomes em português ou em inglês, com ou sem acento (`ULT_VENDA`, `DATA_SAIDA`, `ultima_atualizacao`, `sold_at`...). O que falhar ou não existir é simplesmente pulado.
- Cada banco é consultado por uma leitura pequena e somente leitura (com prazo); datas mais de 2 dias no futuro (cadastro ou relógio errado) são ignoradas.
- O banco só **troca** quando outro for mais de **2 dias** mais recente (dois bancos igualmente em uso não alternam). Sem data de atividade em um banco, ele nunca vence um que tem data; sem data em nenhum, vale o primeiro que abrir, como sempre foi. Se a data do primeiro não puder ser lida, ele só é trocado por um banco com atividade recente.
- A comparação vale entre os bancos de uma mesma etapa da busca (por exemplo, todos os encontrados nas pastas compartilhadas). Quando o primeiro já tem atividade recente, a busca termina imediatamente. Caso contrário, até 12 bancos que abrem são comparados por etapa, por até 5 minutos (em servidores lentos a busca pode levar alguns minutos), e a varredura das pastas compartilhadas examina até 12 arquivos `SMALL.FDB` por busca.
- O registro da busca (*Configurações → Diagnóstico*) mostra a data de cada banco, a coluna usada e o escolhido.

**O `SMALL.FDB` não foi encontrado em lugar nenhum?** O aplicativo avisa que varreu tudo (disco local, pastas compartilhadas e rede) e pergunta se você quer ver **os outros arquivos terminados em `.FDB`** que encontrou. Com a senha do administrador, cada um é aberto (só leitura) pelo Firebird do computador onde está, e aparece numa lista:

- os que **abrem e têm a tabela de produtos** podem ser escolhidos — o escolhido vira o banco do aplicativo;
- os outros aparecem com o motivo (não abre, não tem a tabela de produtos, Firebird desligado).

O mesmo botão fica em *Configurações → Banco de dados → Ver outros arquivos .FDB* e na tela de erro.

Regras:

- Na busca automática, só adota arquivos chamados **`SMALL.FDB`**. Outro `.FDB` só entra se você escolher na lista acima. Bancos do próprio Firebird (`security`, `employee`) e cópias de consulta nunca aparecem.
- Só adota um banco que **abre** e tem a **tabela de produtos**.
- Servidor que não responde é descartado em 1,5 s.
- O `SMALL.FDB` **pode ser procurado nas pastas compartilhadas**, mas nunca é **aberto** pela pasta: abrir um banco por compartilhamento pode corrompê-lo. A pasta só mostra onde ele está; quem lê o banco é sempre o Firebird do servidor. Cada pasta de rede tem prazo de 4 s, a lista de pastas de cada servidor 8 s e a varredura das pastas compartilhadas, 45 s.
- A busca de `.FDB` no disco **deste computador** não entra nas unidades de rede e de CD (a rede é procurada pelas pastas compartilhadas).
- Banco adotado automaticamente **fora da meta** (deste computador com a meta "rede", ou da rede com a meta "este computador") continua sendo reavaliado em segundo plano, no máximo a cada 30 minutos.
- **Servidor informado, caminho não:** digitando só o servidor (nome ou IP) em *Banco de dados*, o caminho do `SMALL.FDB` é procurado automaticamente **nesse servidor** (primeiro nas pastas compartilhadas dele, depois nos caminhos típicos de `C:` a `H:`). Trocar o servidor apaga o caminho antigo, que é procurado novamente no novo servidor. Se o caminho configurado parar de funcionar, o aplicativo também procura primeiro no mesmo servidor.
- Para travar o endereço e desligar a correção automática: *Configurações → Banco de dados → Não trocar o servidor automaticamente* (ou escolha **Seleção manual**). O caminho continua sendo procurado nesse servidor.

---

<a id="configuracao"></a>

## ⚙️ Configuração

Tudo pode ser feito na tela (*Configurações*, **F10**). As chaves marcadas com 🔒 só mudam com a senha do administrador. Os valores ficam em `config.json`, na pasta de dados:

| Instalação | Pasta de dados |
|---|---|
| Instalador | `%APPDATA%\Consulta Estoque` |
| Portátil | `ConsultaEstoque-dados`, ao lado do `.exe` |
| Qualquer uma | variável de ambiente `CONSULTA_DESKTOP_DADOS` |

| Chave | Padrão | Para que serve |
|---|---|---|
| `modo` 🔒 | `copia` | `copia` (modos **Instantâneo** e **Cópia do banco**) ou `direto` (**Leitura direta**) |
| `metodoCopia` 🔒 | `instantaneo` | Com `modo` = `copia`: `instantaneo` = **Instantâneo** (padrão); `auto` = **Cópia do banco** (gbak quando houver Firebird aqui, senão instantâneo); `gbak` = só gbak |
| `copiaACadaMin` 🔒 | `180` (3 horas) | Intervalo entre as atualizações do Instantâneo e da Cópia do banco (1 a 1440 min) |
| `copiaAgenda` 🔒 | vazio | Agenda da Cópia do banco: `intervalo` ou `diaria` (uma vez ao dia). Vazio = ainda não escolhida (vale o intervalo; perguntado no primeiro uso) |
| `copiaHorario` 🔒 | vazio | Horário da cópia diária (`HH:MM`), com `copiaAgenda` = `diaria` |
| `copiaAgendaAdiada` | `false` | Marcado por "Decidir mais tarde": a abertura não pergunta mais a agenda |
| `copiaTimeoutMin` 🔒 | `30` | Tempo máximo de UMA cópia gbak (1 a 360 min) — limite de segurança, não o intervalo |
| `diretoRecarregarSeg` 🔒 | `60` | Recarga da lista na leitura direta (15 a 3600 s) |
| `diretoItemAoVivo` 🔒 | `true` | Reler estoque e preço ao abrir o produto (**Leitura direta** e **Instantâneo**; a opção aparece na tela da Leitura direta) |
| `fbHost` / `fbPorta` 🔒 | automático / `3050` | Servidor do Firebird (nome ou IP) |
| `fdbPath` 🔒 | automático | Caminho do `SMALL.FDB` **no servidor** (vazio = procurado nesse servidor) |
| `fbUser` / `fbPass` 🔒 | `SYSDBA` / `masterkey` | Usuário e senha do Firebird |
| `fbHostFixo` 🔒 | `false` | `true` = nunca trocar o servidor automaticamente |
| `fbHostAuto` | — | Marcado pelo aplicativo quando o endereço foi encontrado pela busca automática |
| `varrerRede` 🔒 | `true` | Procurar servidores Firebird na rede |
| `metaBusca` 🔒 | vazio (= rede) | Localização do banco de dados: `rede` ou `local` (onde a busca automática começa) ou `manual` (Seleção manual, sem busca automática). Perguntado na primeira abertura |
| `perguntarFirebird` 🔒 | `true` | No modo Cópia do banco, perguntar se quer instalar (ou trocar) o Firebird deste computador |
| `gbakPath` / `pastaCopias` 🔒 | automático | Caminho do `gbak.exe` / pasta das cópias (sempre disco local) |
| `iniciarComWindows` 🔒 | `true` | Abrir junto com o Windows |
| `persistente` 🔒 | `true` | Vigia que reabre o aplicativo fechado sem a senha |
| `sempreNoTopo` 🔒 | `true` | Sempre acima das outras janelas |
| `manterFoco` 🔒 | `true` | Voltar para a frente se outra janela pegar o foco |
| `impedirDescanso` 🔒 | `true` | Tela sem apagar / PC sem descanso |
| `ocultarBarraTarefas` 🔒 | `true` | Ocultar da barra de tarefas |
| `ocultarCursor` 🔒 | `false` | Esconder o cursor parado |
| `reiniciarDiario` 🔒 | vazio | Hora do reinício diário (`HH:MM`) |
| `monitor` 🔒 | `0` | Monitor do quiosque (0 = primeiro) |
| `aceleracaoGrafica` 🔒 | `false` | Ligue só se a tela ficar lenta (reinicia) |
| `limparAposSeg` 🔒 | `60` | Limpar busca e cartão após N s sem mexer (0 = nunca) |
| `mostrarCusto` 🔒 | `false` | Mostrar o custo na lista e no cartão |
| `nomeLoja` 🔒 | vazio | Nome exibido no topo |
| `limitePagina` 🔒 | `100` | Itens por página da lista (20 a 1000) |
| `buscaCoringa` 🔒 | `true` | `*` na busca representa qualquer trecho |
| `buscaPreco` 🔒 | `true` | `>valor` / `<valor` na busca filtram pelo preço, e `>9kg` / `<500g`, pelo peso |
| `tema` | `auto` | `auto`, `claro` ou `escuro` |
| `zoom` | `1` | Tamanho do texto (0,6 a 2,5) |
| `som` / `tabComoEnter` | `true` / `true` | Bipe na leitura / TAB do leitor vale como Enter |
| `atualizacoesFrequencia` | `semanal` | Verificação automática de versões novas: `diaria`, `semanal`, `mensal` ou `nunca` (livre, sem a senha) |
| `atualizacoesModo` 🔒 | `silencioso` | Última forma de instalação escolhida: `silencioso` ou `detalhado` |
| `volumeSom` | `100` | Volume do bipe (10 a 100%) |
| `modoLeve` | `false` | Sem animações (PCs antigos) |
| `senhaAdmin` | — | *Hash* da senha do administrador (criado pela tela; nunca a senha). Vazio = sem senha, tudo livre |
| `configInicial` | `false` | Marcado depois da configuração inicial (nome da loja e senha) |
| `versaoConfig` | `3` | Versão do arquivo (interna; migrações feitas uma vez só) |

> Valor inválido ou fora da faixa volta ao padrão. `config.json` estragado é guardado como `config.json.corrompido-AAAAMMDD-HHMMSS` e o aplicativo abre com os padrões.

---

<a id="antigos"></a>

## 🖥️ PCs antigos e simples

- **Windows 7, 8 e 8.1** e **Windows de 32 bits**: use a versão **legado** (Electron 22.3.27, o último que roda nesses sistemas). O Electron atual não é mais publicado em 32 bits.
- **Pouca memória:** a lista mostra 100 itens por vez (rolagem infinita). A busca roda numa lista já preparada na memória, rápida mesmo com dezenas de milhares de produtos.
- **Modo leve** (*Configurações → Tela*): sem animações nem sombras.
- **Tela preta ou piscando** (placa de vídeo antiga): desmarque **Aceleração gráfica** ou abra com `--sem-gpu`.
- **Sem Firebird no computador:** o modo padrão (**Instantâneo**) não precisa dele; só a **Cópia do banco** usa (e sem ele também lê no instantâneo). A instalação pode ser feita pelo próprio aplicativo; veja abaixo.

<a id="firebird"></a>

### Firebird neste computador (na versão do servidor)

O Firebird **deste** computador é opcional e o modo padrão (**Instantâneo**) não precisa dele: ele só é usado pelo modo **Cópia do banco** (gbak) e para abrir um `SMALL.FDB` que esteja neste computador. As perguntas abaixo só aparecem no modo **Cópia do banco**; os botões em *Configurações → Banco de dados* funcionam sempre. O aplicativo identifica automaticamente **qual Firebird o servidor usa** (uma consulta de leitura de uma linha) e qual está neste computador — as duas versões aparecem em *Configurações → Banco de dados*.

| Situação | O que o aplicativo faz |
|---|---|
| Este computador **não tem** Firebird | Pergunta se você quer **instalar a mesma versão do servidor** (**Instalar**, **Agora não** ou **Não perguntar mais**) |
| Tem, mas **mais antigo** que o do servidor (ex.: 3.0 aqui, 4.0 no servidor) | A cópia gbak não funciona com ele: a **Cópia do banco** passa a usar a **leitura instantânea** e o aplicativo pergunta se você quer **trocar** o Firebird daqui pela versão do servidor |
| Tem, igual ou mais novo | Nada a fazer: a cópia gbak funciona |

**Tudo sempre com confirmação.** A pergunta da troca diz as duas versões e o que vai acontecer; nada é instalado nem desinstalado sem o **"Sim"**. Os botões também ficam em *Configurações → Banco de dados* (**Instalar o Firebird…** / **Trocar o Firebird deste computador (3.0 → 4.0)**).

Passo a passo:

1. Pede a senha do administrador (se houver).
2. Escolhe o instalador **oficial** da versão do servidor: **2.5.9**, **3.0.13**, **4.0.6** ou **5.0.3** (64 ou 32 bits, conforme o Windows), do GitHub do projeto Firebird — precisa de internet (de 7 a 26 MB). Sem saber a versão do servidor, usa o 3.0.
3. Confere o tamanho e a "impressão digital" (SHA-256) do arquivo; se não bater, nada é instalado nem desinstalado.
4. **Troca:** desinstala o Firebird antigo deste computador e, em seguida, instala o novo — tudo numa única pergunta do Windows. **Instalação:** só instala.
5. Instala automaticamente, sem janelas, como serviço do Windows, com as ferramentas de administração (o gbak) e o usuário `SYSDBA`/senha `masterkey`. O **Windows pergunta "Deseja permitir que este aplicativo faça alterações?"**: clique em **Sim**.
6. Confere que o serviço ficou de pé e passa a usá-lo (a **Cópia do banco** volta a usar o gbak).

O Firebird do **servidor** e o banco de dados nunca são tocados. A troca é **recusada** quando o banco em uso está neste computador (o Firebird daqui seria o do próprio sistema). Não confirme a troca se outro programa deste computador usar o Firebird antigo.

---

<a id="atualizacoes"></a>

## ⬆️ Atualizações do aplicativo

Em *Configurações → Atualizações* — área **livre**, sem a senha do administrador:

| O quê | Como |
|---|---|
| **Verificar agora** | Consulta se há versão nova (no máximo uma vez por minuto). |
| **Verificar automaticamente** | **Uma vez ao dia**, **uma vez por semana** (padrão), **uma vez por mês** ou **Nunca** (somente pelo botão). A primeira verificação automática acontece 2 minutos depois de abrir; sem internet, nova tentativa em uma hora. |
| **Baixar e instalar** | Só com a **senha do administrador** e confirmação. A atualização é **automática** (sem navegador, sem baixar nada à mão): baixa o arquivo da mesma versão do aplicativo (moderna ou legado, 64 ou 32 bits, instalador ou portátil), confere a **impressão digital SHA-256** publicada com a versão e instala. Configurações, senha e estoque salvo são mantidos. |

**Formas de instalar** (escolhidas na confirmação; a última escolha fica marcada):

| Forma | O que acontece |
|---|---|
| **Silenciosa** (recomendada) | Instala sem janelas e **reabre o aplicativo automaticamente** em alguns instantes. Mantém o modo da instalação anterior (só para este usuário ou para todos); se o aplicativo foi instalado para todos os usuários, o Windows pede permissão. |
| **Com todos os detalhes** | Abre o instalador com todas as etapas (inclusive a pasta de instalação), para acompanhar a instalação. Ao terminar, o aplicativo é reaberto. |
| Versão portátil | A versão nova fica na mesma pasta da atual (a pasta `ConsultaEstoque-dados` é a mesma) e abre no lugar dela. |

Depois do instalador, o aplicativo é aberto novamente; se a instalação for cancelada ou a permissão do Windows for negada, a versão atual volta a abrir. Se o aplicativo (ou o vigia) ainda estiver aberto, o instalador o encerra.

- A verificação **nunca interrompe a tela pública**: quando há versão nova, só aparece a marca discreta "versão X disponível" ao lado da versão, no topo. Nada é baixado sem o administrador.
- Só atualiza para uma versão **maior** que a instalada, nunca para uma anterior.
- A impressão digital SHA-256 prova que o arquivo chegou inteiro e é o publicado com a versão; ela não é uma assinatura digital (o aplicativo não tem assinatura paga, e o Windows pode exibir o aviso "O Windows protegeu o computador").
- A verificação usa a internet; **sem internet o aplicativo funciona normalmente** (a consulta do estoque nunca depende dela).

---

<a id="seguranca"></a>

## 🔒 Somente leitura e segurança

O aplicativo **nunca escreve no banco de dados**: nenhum `UPDATE`, `INSERT`, `DELETE` ou alteração de estrutura. Duas travas, em toda conexão:

1. **Comando:** só sai para o banco SQL que começa com `SELECT` ou `WITH`; qualquer outro é recusado antes.
2. **Transação:** toda leitura roda numa transação **somente leitura** do Firebird (READ COMMITTED + REC_VERSION, sem espera). A leitura nunca fica presa esperando o caixa gravar, e mesmo que um comando de escrita escapasse, o próprio Firebird recusaria.

A trava vale **só para as conexões deste aplicativo**: o banco não é colocado em modo somente leitura e o PDV continua gravando normalmente.

<details>
<summary><b>Demais proteções</b></summary>

- **Janela isolada:** `contextIsolation`, `sandbox` e sem Node na tela; a tela só fala com o aplicativo por uma ponte com funções fixas (`preload.js`). Pedidos de outra origem são recusados.
- **Política de conteúdo (CSP):** a tela não carrega nada da internet; nenhuma navegação para fora e nenhuma janela nova.
- **Senha do Firebird:** nunca aparece no log; vai ao gbak por variável de ambiente.
- **Exportação CSV** protegida contra fórmulas do Excel (`=`, `+`, `-`, `@`).
- **Gravações atômicas:** `config.json`, cache do estoque e manifesto da cópia são gravados num arquivo temporário e depois renomeados.
- **Acentos corretos:** texto lido como bytes (`OCTETS`) e decodificado como UTF-8, Windows-1252 ou latin1, como os bancos sem conjunto de caracteres declarado exigem.
</details>

---

## 🕵️ Privacidade

O Consulta Estoque não tem servidores próprios, análises de uso nem rastreamento.

- **Onde ficam os dados:** a configuração (`config.json`), o estoque salvo, o log, o registro de leituras e as cópias do banco ficam na pasta de dados deste computador (`%APPDATA%\Consulta Estoque`, ou `ConsultaEstoque-dados` ao lado do `.exe` portátil); os dois registros guardam no máximo 7 dias, para não ocupar o espaço do disco. Os instaladores baixados para atualizar o aplicativo ou o Firebird ficam na pasta temporária do Windows e são apagados depois de 7 dias. Nada disso sai do computador.
- **Diagnóstico:** o texto do diagnóstico só sai do computador quando o administrador usa **Enviar ao GitHub** e cola o texto na página aberta; mesmo assim, o envio é feito por quem cola e confirma. Ele traz o endereço do servidor e o caminho do banco, os produtos lidos e o registro recente, nunca senhas nem a pasta de dados deste computador.
- **Rede:** o aplicativo conversa com o servidor do banco (porta 3050 do Firebird) e, **somente para procurar versões novas** (a frequência é escolhida em *Atualizações*, que também pode ficar em *nunca*), com a página de versões do projeto no GitHub. Esse pedido não leva dados da loja, do banco nem do computador; o arquivo baixado é conferido pela impressão digital SHA-256. Sem internet, nada muda.
- **A tela não carrega nada da internet:** fontes, imagens e scripts são todos locais.

---

## 📜 Logs e diagnóstico

- `consulta-estoque.log` na pasta de dados (gira em 2 MB e guarda **no máximo 7 dias**: as linhas mais antigas são apagadas ao abrir o aplicativo e a cada 6 horas). Formato: `[DD-MM-AAAA] [HH:MM:SS] [CATEGORIA] mensagem`.
- Categorias: `INFO`, `AVISO`, `ERRO`, `BUSCA` (descoberta do banco), `COPIA` (gbak) e `VIGIA` (persistência: aplicativo reaberto, vigia encerrado).
- *Configurações → Diagnóstico* mostra as **leituras recentes**, o log ao vivo e as versões (aplicativo, Electron, Chromium, Node, Windows). A pasta de dados abre em *Administrador* (com a senha).
- `leituras.log` na pasta de dados: o registro de leituras, compacto (as últimas 1000 linhas e **no máximo 7 dias**, o que vier primeiro: cerca de 170 KB, nunca mais de 300 KB; retomadas ao reabrir o aplicativo). Cada produto aberto no cartão, cada carga da lista (inclusive o estoque salvo em disco ao abrir), a abertura do aplicativo e a troca de modo ou de banco viram uma linha, sempre em pares `chave=valor`, para facilitar cruzar com outras informações:

```text
17/12/2026 10:30:00 nota aplicativo aberto 1.10.2 (instalador x64): modo=instantaneo banco=SERVIDOR:C:\Sistema\Dados\SMALL.FDB releitura=sim intervalo=30min
17/12/2026 10:32:05 lista #2 9193 itens (leitura instantânea) tabela=ESTOQUE preço=PRECO banco=SERVIDOR:C:\Sistema\Dados\SMALL.FDB dados=17/12/2026 10:32:03 ms=1520
17/12/2026 10:33:41 item cod=10754 barras=7891234567895 "PRODUTO EXEMPLO 15KG" R$155,00 (lista R$133,00) qtd=6 via=vivo lista=#2 modo=instantaneo mudou=PRECO alt=2026-12-16 10:00 q="7891234567895" encontrados=1 ms=38
17/12/2026 10:35:02 item cod=10755 barras=7891234567000 "PRODUTO EXEMPLO 1KG" R$25,90 qtd=12 via=lista (releitura falhou: O servidor do banco não respondeu) lista=#2 modo=instantaneo idade=3min rep=2 ms=3
```

  Erros idênticos em sequência (por exemplo, o servidor fora do ar, repetido a cada poucos minutos) ocupam **uma linha só**, que ganha o contador `(×N, última <data e hora>)`; assim eles não expulsam do registro as leituras dos produtos.

  Como ler uma linha de produto:

  | Campo | Significado |
  |---|---|
  | `cod=`, `barras=`, `ref=` | Código interno, código de barras e referência (a referência só aparece quando difere do código de barras) |
  | `R$` e `qtd=` | Preço e estoque mostrados no cartão; `(lista R$…)` e `(lista …)` aparecem quando a leitura ao vivo trouxe um valor diferente do que a lista tinha |
  | `via=vivo` | O valor foi relido do banco naquele instante |
  | `via=lista` | O valor veio da última leitura da lista; o motivo aparece entre parênteses (releitura desligada, cópia do banco não relê, servidor com falha...) e `idade=` diz há quanto tempo a lista foi lida |
  | `lista=#N` | Carga da lista usada: veja a linha `lista #N` (de onde veio, a tabela, a coluna de preço, o banco e a data dos dados) |
  | `modo=` | Modo em uso: `instantaneo`, `direto` ou `gbak` (cópia do banco) |
  | `mudou=` | Nomes das colunas que eram diferentes entre a lista e o banco (`nada` quando a lista estava em dia); só nomes, sem valores de custo |
  | `rep=`, `repBarras=` | Quantos cadastros da lista têm o mesmo código ou o mesmo código de barras (só aparecem quando há mais de um) |
  | `alt=`, `venda=` | Datas do cadastro (última alteração e última venda), quando o banco tem essas colunas |
  | `q=`, `encontrados=` | Texto lido pelo leitor (ou digitado e confirmado com Enter) e quantos produtos ele encontrou |
  | `ms=` | Tempo gasto, em milissegundos |
- **Copiar o diagnóstico** (livre) reúne, em um texto só, a versão, o modo, o banco, as colunas lidas, as leituras recentes e as linhas úteis do log. **Enviar ao GitHub** (senha do administrador, quando houver) copia o mesmo texto e abre a página de novo relato (issue) do projeto no navegador. O texto nunca traz senhas nem a pasta de dados.

```text
[09-11-2026] [18:03:09] [BUSCA] Testando o banco nos servidores da rede: SERVIDOR, 192.168.0.10...
[09-11-2026] [18:03:10] [BUSCA] Banco encontrado em SERVIDOR:C:\Sistema\Dados\SMALL.FDB — configuração atualizada automaticamente.
[09-11-2026] [18:03:12] [INFO] Estoque carregado (leitura instantânea de SERVIDOR:C:\...\SMALL.FDB): 15320 itens da tabela ESTOQUE (código: CODIGO, descrição: DESCRICAO, barras: REFERENCIA, estoque: QTD_ATUAL, preço: PRECO).
```

---

## 🧰 Tecnologias e bibliotecas

<p align="center">
  <img alt="Electron: 44.9.3" src="https://img.shields.io/badge/Electron-44.9.3-47848F?style=flat&logo=electron&logoColor=white">
  <img alt="Electron legado: 22.3.27" src="https://img.shields.io/badge/Electron%20legado-22.3.27%20%28Win%207%2F8%29-47848F?style=flat&logo=electron&logoColor=white">
  <img alt="Chromium: 152" src="https://img.shields.io/badge/Chromium-152%20%7C%20108-4285F4?style=flat&logo=googlechrome&logoColor=white">
  <img alt="Node.js: 24 | 16" src="https://img.shields.io/badge/Node.js-24%20%7C%2016%20%28embutido%29-339933?style=flat&logo=nodedotjs&logoColor=white">
  <img alt="JavaScript: ES2020" src="https://img.shields.io/badge/JavaScript-ES2020-F7DF1E?style=flat&logo=javascript&logoColor=black">
  <img alt="HTML5" src="https://img.shields.io/badge/HTML5-tela-E34F26?style=flat&logo=html5&logoColor=white">
  <img alt="CSS" src="https://img.shields.io/badge/CSS-temas%20claro%20e%20escuro-1572B6?style=flat&logo=css&logoColor=white">
  <img alt="Banco: Firebird" src="https://img.shields.io/badge/banco-Firebird-B71C1C?style=flat">
  <img alt="node-firebird: 2.19.1" src="https://img.shields.io/badge/node--firebird-2.19.1-CB3837?style=flat&logo=npm&logoColor=white">
  <img alt="electron-builder: 26.18.0" src="https://img.shields.io/badge/electron--builder-26.18.0-1F2937?style=flat&logo=electron&logoColor=white">
  <img alt="NSIS: instalador" src="https://img.shields.io/badge/NSIS-instalador%20e%20port%C3%A1til-5B21B6?style=flat">
  <img alt="gbak: cópia do banco" src="https://img.shields.io/badge/gbak-c%C3%B3pia%20do%20banco-7F1D1D?style=flat">
  <img alt="node:test" src="https://img.shields.io/badge/node%3Atest-testes%20nativos-5FA04E?style=flat&logo=nodedotjs&logoColor=white">
  <img alt="Playwright: teste da tela" src="https://img.shields.io/badge/Playwright-teste%20da%20tela-2EAD33?style=flat&logo=playwright&logoColor=white">
  <img alt="GitHub Actions: build" src="https://img.shields.io/badge/GitHub%20Actions-build%20autom%C3%A1tico-2088FF?style=flat&logo=githubactions&logoColor=white">
</p>

Uma única biblioteca em uso pelo aplicativo (`node-firebird`); o resto é o próprio Electron/Node.

| Parte | Tecnologia | Versão | Para quê |
|---|---|---|---|
| Aplicativo | [Electron](https://www.electronjs.org) | 44.9.3 (Chromium 152, Node 24) | Janela própria do Windows 10/11 |
| Aplicativo legado | Electron | 22.3.27 (Chromium 108, Node 16) | Windows 7/8/8.1 e 32 bits |
| Banco | [node-firebird](https://www.npmjs.com/package/node-firebird) | 2.19.1 | Driver Firebird em JavaScript puro (sem DLL), com a trava somente leitura deste projeto |
| Cópia | `gbak` do Firebird | do Firebird instalado | Backup sem coleta de lixo + restauração somente leitura |
| Firebird local (opcional) | [Firebird](https://firebirdsql.org) | 2.5.9, 3.0.13, 4.0.6 ou 5.0.3 — a versão do servidor (baixado só se você confirmar) | Instalação ou troca automática neste computador, com SHA-256 conferido |
| Instalador | [electron-builder](https://www.electron.build) | 26.18.0 | Instalador NSIS e versão portátil, x64 e ia32 |
| Tela | HTML5, CSS e JavaScript sem framework | — | Leve para PCs fracos; temas claro e escuro |
| Som | Web Audio API | — | Bipe da leitura, sem arquivos de áudio |
| Testes | `node:test` + `node:assert` | Node 20+ | 188 testes com Firebird, gbak e aplicativo simulados |
| Senha | `crypto.pbkdf2` (Node) | — | *Hash* da senha do administrador com sal, comparação em tempo constante |
| Teste da tela | Playwright + Electron | — | Fluxo do leitor, cartão, configurações, tema e Electron 22 |
| Imagens do README | Playwright (Chromium e Electron) | 1.63.0 | Capturas de tela reais (`npm run capturas`) e banner (`npm run marca`); só para quem mantém o código |
| Build | GitHub Actions | — | Testes + instaladores a cada push |

---

## 🧪 Testes

```bash
npm test
```

- **188 testes**, sem Firebird real:
  - **Firebird simulado** (`src/demo.js`): registra toda SQL e transação, para provar que nada de escrita sai;
  - **gbak simulado** (`test/mock-gbak.js`): backup, restauração, falhas e atraso.
- **Trava de somente leitura:** comandos recusados, transação somente leitura, `node-firebird` 0.x e 1.x+.
- **Leitura do banco:** acentos, papéis das colunas (EAN em `REFERENCIA`), `OCTETS` recusado, banco sem tabela, itens sem descrição ignorados (também no estoque salvo).
- **Busca:** acentos, EAN, zeros à esquerda, exclusão, filtros, coringa `*`, preço `>`/`<` e peso `>9kg`/`<500g` lido da descrição (com as opções desligadas também).
- **Cache em disco:** ida e volta; CSV protegido.
- **Descoberta (sem nenhum nome de fabricante):** rede antes do local, só `SMALL.FDB`, caminho no servidor pela estrutura de pastas deste computador e pelas pistas em outras unidades, `.ini` nas pastas de programa, gbak embutido em qualquer programa, unidade mapeada, `.ini` do compartilhamento, `SMALL.FDB` encontrado na pasta compartilhada (aberto só pelo Firebird do servidor), servidor de compartilhamento fora do ar e pasta travada, lista de pastas do `net view`, meta rede × este computador, outros `.FDB` quando não há `SMALL.FDB`, atalho `.lnk`, servidor fora do ar, senha errada. **Banco em uso entre vários:** comparação pela data da atividade mais recente (tolerância de 2 dias, sem data vale o primeiro, falhas, limites, servidor lento, data ilegível e cancelamento), descoberta das colunas de data por tipo e nome (português e inglês, vencimento e marcadores numéricos ignorados, venda antes de alteração), datas futuras ignoradas e fusos horários.
- **Instalação do Firebird:** 32 × 64 bits, versão do servidor escolhe o pacote (2.5 a 5.0), troca desinstala o antigo na mesma permissão, versão do gbak local, gbak incluído (ferramentas de administração), arquivo que não confere recusado, permissão do Windows negada, download com redirecionamento e erro.
- **Versões:** Firebird daqui mais antigo que o do servidor → leitura instantânea e aviso para trocar.
- **Motor:** auto-correção do endereço, `fbHostFixo`, dados salvos sem rede, item ao vivo na leitura direta e no Instantâneo (servidor fora do ar sem travar nem mostrar erro), código repetido na tabela, troca de modo, gbak ausente.
- **Cópia gbak:** senha por variável de ambiente, cópia nova atômica, limpeza segura, falha mantém a anterior, cancelamento.
- **Administrador:** senha só como *hash*, chaves sensíveis, padrões do quiosque (barra de tarefas oculta, também em config antigo), cópia a cada 3 horas.
- **Agenda da Cópia do banco:** uma vez ao dia no horário escolhido, nunca duas cópias seguidas (menos de 1 hora), cálculo do próximo horário e do último horário diário, volta para intervalos.
- **Caminho no servidor:** servidor informado sem o caminho, troca de servidor apaga o caminho antigo; **seleção manual** sem nenhuma busca automática.
- **Diagnóstico de preço:** leitura de argumentos, do caminho do banco (`SERVIDOR:C:\pasta\SMALL.FDB`) e de números (`25,90`, `1.234,56`), busca do produto por código (com ou sem zeros), código de barras ou nome sem acento, comparação das colunas numéricas com o preço informado (principal e reserva), relatório sem a senha e execução completa somente leitura.
- **Registro de leituras e diagnóstico:** linha por produto aberto (ao vivo ou da lista, com o motivo, a idade do dado, a carga da lista, as colunas que mudaram, os cadastros repetidos e o texto lido pelo leitor), notas de abertura e de troca de modo ou banco, estoque salvo em disco como carga da lista, anel de 1000 linhas e prazo de 7 dias gravados em disco e retomados, linhas antigas apagadas (também no log do aplicativo, sem perder linhas gravadas ao mesmo tempo pelo vigia), disco indisponível e arquivo estragado sem travar, diagnóstico sem senhas, sem a pasta de dados e sem o nome do usuário do Windows em nenhuma seção (banco, situação, erros, leituras e log), senha curta mascarada só como palavra inteira, erros idênticos agrupados, gravação que falha sem perder a pendência, poda interrompida sem deixar arquivo temporário, a segunda cópia do aplicativo sem podar, nota da troca automática do banco, `alt=`/`venda=`, aviso da releitura que falha na Leitura direta, endereço curto da página de novo relato (issue), e a integração com o motor (releitura desligada, servidor fora do ar, código repetido). **Limpeza de instaladores antigos:** só arquivos de instalador e downloads incompletos com mais de 7 dias, só em pasta do aplicativo, nunca outros arquivos, subpastas ou atalhos, arquivo em uso não derruba a limpeza. **Retenção de 7 dias:** linhas antigas apagadas no registro de leituras e no log do aplicativo (inclusive o rotacionado), ao abrir, ao registrar e na conferência periódica; arquivo que fica vazio é apagado; linha gravada pelo vigia durante a poda nunca se perde.
- **Atualizações:** instalação silenciosa (`/S --updated --force-run`) ou com todos os detalhes, o aplicativo é aberto depois do instalador, caminhos com aspas ou `%` recusados, comparação de versões (só maior), escolha do arquivo pela variante, arquitetura e tipo, frequência da verificação, servidor que pede para tentar mais tarde (403/429), sem internet e sem resposta (prazo), endereço sem HTTPS recusado, download conferido pelo SHA-256 (arquivo diferente apagado).
- **Agenda persistente:** com o servidor desligado no horário da cópia diária, nova tentativa em minutos (não no dia seguinte) até concluir; cópia cancelada pelo tempo máximo tenta novamente em 30 minutos.
- **Apagar o portátil (processos de verdade):** espera o aplicativo fechar antes de apagar, apaga o `.exe` e a pasta de dados, reconhece a pasta temporária do portátil, nunca mexe em pasta de outro programa.
- **Vigia (processos de verdade):** reabre o aplicativo fechado à força (rápido, sem abrir duas vezes enquanto o novo grava o PID), espera o reinício avisado, encerra com a saída autorizada e com a persistência desligada, um vigia só.
- **Abertura:** Instantâneo lê o banco ao abrir (estoque salvo há menos de 1 minuto não); cópia gbak salva em dia não toca no banco ao abrir; estimativa da cópia pela duração de cada etapa (também antes da primeira cópia da abertura).
- **Tela (Playwright, Electron 44 e 22):** três modos (Instantâneo padrão), leitura do código substituindo o texto da busca (com pausas do leitor, sem perder caracteres, e sem afetar a digitação), cartão centralizado com preço grande e X centralizado, caixas e campos vazios escondidos, cartão fecha ao digitar, voltar ao topo, volume do bipe, sem totais, "Abaixo do mínimo" escondido sem mínimo, tela sem nomes de sistemas, aba Diagnóstico (leituras recentes, copiar e enviar o diagnóstico com confirmação), configuração inicial (nome da loja, senha opcional, sem senha tudo livre, criar e remover a senha depois), barra de andamento da cópia, confirmação do Atualizar/F5, troca do Firebird, pergunta da localização do banco (três opções em lista, seleção manual abrindo a aba Banco de dados), aba Atualizações livre (verificar agora, frequência salva sem a senha, verificação manual limitada a uma por minuto, baixar e instalar com a senha e a escolha entre silenciosa e com todos os detalhes, só a marca discreta na tela principal), agenda da Cópia do banco (intervalos ou uma vez ao dia, no primeiro uso e na aba Consulta; "Decidir mais tarde" não volta na abertura seguinte; com senha, a tela pública não fica presa e o administrador é perguntado na aba Consulta), filtro de peso, foco de volta na busca após 30 s, coringa e preço, leitura, limpeza após inatividade, fechar bloqueado, trava das abas, desbloqueio, ações sensíveis recusadas sem a senha, saída com Ctrl+Shift+Q, instalação do Firebird e escolha de outro `.FDB`.

---

## 🗂️ Como é organizado

| Arquivo | Função |
|---|---|
| `main.js` | Processo principal: janela em quiosque, senha do administrador, opções do Windows, instância única, pasta de dados, IPC |
| `preload.js` | Ponte segura entre a tela e o aplicativo |
| `ui/index.html`, `ui/estilo.css`, `ui/app.js` | A tela (busca, cartão de preço, lista, configurações) |
| `src/motor.js` | Modos, atualização, cache em disco, auto-correção do banco |
| `src/firebird.js` | Conexão Firebird com trava somente leitura, prazos e mensagens de erro |
| `src/estoque-dados.js` | Leitura da tabela de produtos e papéis das colunas |
| `src/estoque-busca.js` | Regras da busca (termos, frase, `-palavra`, coringa `*` e preço `>`/`<`) |
| `src/localizar-banco.js` | Descoberta automática do banco (meta, disco, pastas compartilhadas, rede) e os outros `.FDB` |
| `src/caminhos.js` | Comparação de pastas do Windows (usada para apagar a versão portátil com segurança) |
| `src/autoexcluir.js` | Ajudante que apaga a versão portátil depois que ela fecha |
| `src/atualizacoes.js` | Verificação e download de versões novas (impressão digital SHA-256 conferida) |
| `src/instalar-firebird.js` | Instalação ou troca do Firebird deste computador, na versão do servidor (2.5 a 5.0) |
| `src/copia-gbak.js` | Cópia por gbak (backup + restauração somente leitura) |
| `src/config.js`, `src/registro.js` | Configuração validada e log |
| `src/limpeza.js` | Apaga da pasta temporária os instaladores baixados há mais de 7 dias (atualizações e Firebird) |
| `src/leituras.js`, `src/diagnostico.js` | Registro compacto de leituras (uma linha por produto aberto) e texto do diagnóstico para copiar ou enviar ao GitHub |
| `src/vigia.js` | Persistência: reabre o aplicativo fechado sem a senha |
| `src/demo.js` | Firebird simulado (testes e `--demo`) |
| `ferramentas/descobrir-preco.js`, `ferramentas/descobrir-preco.bat` | Diagnóstico somente leitura de preço desatualizado: procura o banco automaticamente (rede e depois este computador, escolhendo o de atividade mais recente quando há vários), compara com o banco que o aplicativo usa, mostra a idade do conteúdo, cadastros duplicados e em qual coluna está o preço novo |
| `ferramentas/gerar-capturas.js`, `ferramentas/gerar-marca.js` | Refazem as capturas de tela (aplicativo real em `--demo`) e as imagens de marca |
| `docs/screenshots/`, `docs/branding/` | Capturas de tela, ícone, banner e prévia social do README |
| `electron-builder.config.js` | Variantes moderna e legado do instalador |
| `gerar-instalador.bat` | Gera os instaladores com dois cliques |
| `.github/workflows/build.yml` | CI: testes e instaladores; a cada versão nova na `main`, publica a Release automaticamente |
| `CHANGELOG.md`, `CLAUDE.md` | Histórico de versões e regras do projeto (seguidas por quem mantém o código) |

---

## ⚠️ Limitações conhecidas

- **Só Windows.** Não há versão para Linux nem macOS. A versão **legado** atende o Windows 7, 8 e 8.1 e os computadores de 32 bits.
- **Banco Firebird com tabela de produtos reconhecível.** O aplicativo lê a tabela de produtos pelo nome das colunas (código, descrição, código de barras ou referência, estoque, preço...). Um banco com nomes muito diferentes pode exigir ajuste; o log (*Configurações → Diagnóstico*) mostra quais colunas foram lidas.
- **O que o caixa ainda não gravou não aparece.** A leitura vê apenas o que já foi gravado no banco (uma venda em andamento só entra depois de concluída).
- **A lista tem a idade da última leitura.** No **Instantâneo** e na **Cópia do banco**, a lista mostra o estoque do último intervalo (padrão 3 horas; *Atualizar*/F5 a qualquer momento). O produto aberto é relido naquele instante no **Instantâneo** e na **Leitura direta**; na **Cópia do banco**, o valor é o da cópia.
- **Sem leitor por câmera.** Só leitores de código de barras no modo teclado. Um QR Code só é reconhecido quando contém exatamente o código, o EAN ou a referência do produto.
- **Cadastros sem descrição ficam de fora**, pois não identificam o produto (o log registra quantos foram ignorados).
- **Sem assinatura digital.** O Windows pode mostrar o aviso "O Windows protegeu o computador" na primeira execução (veja a [instalação](#instalacao)).
- **A busca automática do banco examina tudo** (disco, pastas compartilhadas e rede) e pode levar alguns minutos em redes grandes, sempre com prazo; nada trava a tela enquanto isso. A **Seleção manual** dispensa a busca.

---

<a id="problemas"></a>

## 🩺 Solução de problemas

| Sintoma | O que fazer |
|---|---|
| "Sem conexão com o banco" | Confira se o servidor do banco está ligado e na mesma rede. Clique em **Procurar o banco**. Veja o motivo em *Configurações → Banco de dados* |
| O aplicativo encontrou o banco errado | *Configurações → Banco de dados*: digite o servidor e o caminho do `SMALL.FDB` (o mesmo que o sistema de gestão usa) e marque **Não trocar o servidor automaticamente**, ou escolha **Seleção manual** em *Localização do banco de dados* |
| "Usuário ou senha do Firebird recusados" | Ajuste usuário e senha em *Configurações → Banco de dados* |
| Indicador amarelo "Dados salvos de…" | O servidor não respondeu; a consulta segue com o último estoque. Atualiza automaticamente quando o servidor voltar |
| O leitor não apaga o texto que estava na busca | O leitor está enviando os caracteres devagar (em média, mais de 0,05 segundo entre um e outro). Reduza o atraso entre caracteres na configuração do leitor, conforme o manual dele |
| Leitor não abre o produto | Confira se o leitor envia **Enter** (ou TAB, com a opção ligada). Teste num Bloco de Notas: o código deve aparecer e pular de linha |
| Cópia do banco: "gbak não encontrado" / "Firebird desta máquina não está rodando" | Volte ao modo **Instantâneo** (o padrão, sem Firebird aqui) em *Configurações → Consulta*, ou use *Banco de dados → Instalar o Firebird neste computador* |
| "SMALL.FDB não encontrado em lugar nenhum" | Clique em **Ver outros arquivos .FDB** e escolha o banco certo (os que abrem com a tabela de produtos). Se a lista estiver vazia, confira se o servidor está ligado e na mesma rede |
| "Sem conexão com a internet" em *Atualizações* | Normal em computadores sem internet: o aplicativo continua funcionando e tenta novamente mais tarde. Para atualizar, conecte o computador à internet ou baixe a versão nova em outro computador |
| "O arquivo baixado não confere com a impressão digital" | O download chegou danificado (conexão instável, antivírus). Clique novamente em **Baixar e instalar**; nada foi instalado |
| A instalação do Firebird falhou | Sem internet, permissão do Windows negada ou antivírus bloqueando. Tente novamente ou instale manualmente (firebirdsql.org) a mesma versão do servidor (aparece em *Banco de dados*) |
| A busca não aceita `*`, `>` ou `>9kg` | *Configurações → Consulta*: ative **Busca com coringa** e **Filtro de preço e de peso na busca** |
| "Versão do Firebird local incompatível" / Firebird daqui mais antigo | O aplicativo mostra as duas versões em *Banco de dados* e oferece **Trocar o Firebird deste computador** pela versão do servidor (com confirmação). Enquanto isso, usa a leitura instantânea |
| Tela preta ou piscando | Desmarque **Aceleração gráfica** ou abra com `--sem-gpu` |
| Preço antigo mesmo com o selo *Ao vivo* | O aplicativo leu o banco naquele instante, então o preço novo está em outra coluna ou o banco lido é uma **cópia antiga** (o servidor guarda mais de um `SMALL.FDB` e o aplicativo adotou o parado). Desde a versão 1.10.2 a busca examina todos os bancos encontrados e escolhe o de atividade mais recente: em *Configurações → Banco de dados*, clique em **Procurar o banco agora** (uma instalação que já tem banco configurado não procura novamente automaticamente); se preferir, use a **Seleção manual** e informe o servidor e o caminho do banco em uso. Veja primeiro *Configurações → Diagnóstico → Leituras recentes* (banco e coluna de preço lidos) e use **Copiar o diagnóstico** ou **Enviar ao GitHub** para mostrar o resultado. Para uma investigação mais detalhada, com o Node.js 20 ou posterior, baixe o projeto (*Code → Download ZIP* no GitHub), extraia e abra `ferramentas\descobrir-preco.bat`; informe o caminho do banco (`SERVIDOR:C:\pasta\SMALL.FDB`; só Enter procura o banco automaticamente: primeiro na rede, depois neste computador), a porta, o administrador e a senha (Enter usa o padrão do Firebird: 3050, `SYSDBA`, `masterkey`), o código, o código de barras ou o nome de um produto, o preço novo e, se desejar, o preço que o aplicativo mostra hoje. O arquivo `relatorio-preco.txt` (sem a senha do banco, somente leitura) compara o banco lido com o banco configurado no aplicativo (rode no computador do quiosque), mostra a data mais recente do conteúdo, cadastros duplicados do mesmo produto e a coluna que tem o preço novo |
| Estoque ou preço desatualizado | Confira o horário em **Atualizado em…**, no topo. Na **Cópia do banco**, a lista mostra a última cópia (o produto aberto também); no **Instantâneo**, a lista é a do último intervalo, mas o **produto aberto é relido naquele instante** (selo *Ao vivo*, com a opção *Ao abrir um produto, reler estoque e preço ao vivo* ligada) e o aplicativo também lê o banco ao ser aberto. Use **Atualizar**/F5 ou reduza o intervalo em *Configurações → Consulta* (o Instantâneo é leve; 15 a 30 minutos funcionam bem). Sem o selo *Ao vivo*, o servidor não respondeu: o valor é o da última leitura. Persistindo, abra o produto e veja a linha em *Configurações → Diagnóstico → Leituras recentes*: `via=vivo` é o valor relido do banco naquele instante; `via=lista` traz o motivo de não ter sido relido. O log traz a linha "Estoque carregado" com as colunas lidas para estoque e preço |
| Demora para abrir | Use o **instalador** (a versão portátil descompacta o aplicativo inteiro a cada abertura). O estoque salvo aparece imediatamente e a atualização vem logo em seguida (uma leitura leve); antivírus examinando o aplicativo também atrasa — adicione a pasta do aplicativo às exceções |
| Fechou logo ao abrir (PC antigo) | Abra novamente (com a persistência, ele é reaberto automaticamente): a abertura seguinte vem sem aceleração gráfica automaticamente. Se acontecer sempre, desmarque **Aceleração gráfica** |
| Windows 7/8 ou 32 bits não abre | Use a versão **legado** |
| Como fechar o aplicativo? | **Ctrl+Shift+Q** e a senha do administrador |
| Esqueci a senha do administrador | Veja [Esqueci a senha](#quiosque) |
| "Installer integrity check has failed" ao abrir o instalador | O arquivo chegou estragado no download (conexão caiu, cópia por pendrive, antivírus). **Baixe novamente** da página de Releases. Para conferir: no PowerShell, `Get-FileHash .\NOME-DO-ARQUIVO.exe -Algorithm SHA256` e compare com o `SHA256SUMS.txt` da Release — tem de ser igual |
| Quero tirar o aplicativo do computador sem deixar nada | **Instalado:** *Configurações do Windows → Aplicativos → Consulta Estoque → Desinstalar* — o desinstalador apaga também a pasta de dados, as cópias do banco, os instaladores baixados e o início com o Windows. **Portátil:** *Administrador → Apagar esta versão portátil* (com confirmação): o aplicativo fecha e, em alguns segundos (até 2 minutos se o antivírus estiver examinando o arquivo), apaga o `.exe`, a pasta `ConsultaEstoque-dados`, as cópias e o início com o Windows. O Firebird instalado à parte (se houver) continua, pois outros programas podem usá-lo |
| Preciso usar outro programa nesse computador | *Administrador → Modo manutenção* (sai da tela cheia até você voltar) |
| Fechei pelo Gerenciador de Tarefas e ele voltou | É a persistência. Para desligar: *Windows → Persistência* (com a senha) |
| Produtos sem descrição não aparecem | Proposital: cadastros sem descrição (vazios ou incompletos, geralmente sem estoque e com preço simbólico) são ignorados, pois não identificam o produto. O log registra quantos foram ignorados. Para que apareçam, preencha a descrição no sistema de gestão |
| Acentos estranhos | Informe o log ao desenvolvedor; o aplicativo tenta UTF-8, Windows-1252 e latin1 automaticamente |

---

## 🤝 Como contribuir

Problemas (*issues*) e *pull requests* são bem-vindos. As verificações exigem o [Node.js](https://nodejs.org) 20 ou posterior; execute `npm ci` uma vez e, depois:

- `npm test`: os testes automáticos (sem Firebird real nem internet).
- `npm run demo`: abre o aplicativo com produtos de exemplo, sem banco.
- `npm run capturas`: refaz as capturas de `docs/screenshots/` abrindo o aplicativo real no modo `--demo` (num Linux sem tela: `xvfb-run -a -s "-screen 0 2800x1800x24" npm run capturas`).
- `npm run marca`: refaz o banner, a prévia social e o ícone de `docs/branding/` a partir do ícone do aplicativo e da captura do cartão (precisa do Chromium do Playwright: `npx playwright install chromium`).
- `npm run dist` e `npm run dist:legado`: geram os instaladores (veja a [instalação](#instalacao)).

**Versões publicadas automaticamente:** quando uma versão nova chega à `main` (campo `version` do `package.json`), o GitHub Actions roda os testes, gera os instaladores e cria a Release com os arquivos e o `SHA256SUMS.txt`. As regras de quem mantém o código (idioma, somente leitura, compatibilidade com PCs antigos, histórico de versões) estão em [`CLAUDE.md`](CLAUDE.md).

---

O histórico completo de cada arquivo está em [`CHANGELOG.md`](CHANGELOG.md).

<div align="center">

## 👤 Autor e créditos

**Consulta Estoque** foi criado e é mantido por **Ruda Gabriel** — concepção, regras de negócio, desenvolvimento e manutenção. Todo o código, as telas e a documentação são de autoria de **Ruda Gabriel**.

Projeto **autônomo e neutro**: não pertence, não depende e não é ligado a nenhum fabricante de sistema, loja, marca ou outro projeto, e não cita nenhum deles. Funciona com qualquer sistema de gestão que guarde o estoque num banco Firebird.

© 2026 Ruda Gabriel. Todos os direitos reservados.

</div>
