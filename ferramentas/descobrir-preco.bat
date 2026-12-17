@echo off
setlocal
chcp 65001 >nul
:: =====================================================================
::  descobrir-preco.bat                                          v1.2.0
::  Autor: Ruda Gabriel
::  Diagnostico de preco desatualizado (SOMENTE LEITURA): procura o
::  banco (Enter = busca automatica: primeiro na rede, depois neste
::  computador), pergunta o produto (codigo, codigo de barras ou nome)
::  e o preco, le o banco e gera o arquivo relatorio-preco.txt na pasta
::  do projeto. Porta, administrador e senha em branco usam o padrao
::  do Firebird (3050, SYSDBA e masterkey). Precisa do Node.js 20 ou
::  mais novo (e de internet na 1a vez, para instalar o driver).
:: =====================================================================
cd /d "%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo O Node.js nao foi encontrado. Instale a versao 20 ou mais nova em https://nodejs.org e abra este arquivo novamente.
  pause
  exit /b 1
)
if not exist "node_modules\node-firebird" (
  echo Instalando o driver do Firebird ^(apenas na primeira vez^)...
  call npm install --omit=dev --no-audit --no-fund
  if errorlevel 1 (
    echo Nao foi possivel instalar. Confira a internet e tente novamente.
    pause
    exit /b 1
  )
)
echo.
set "DP_CAMINHO="
set "DP_PORTA="
set "DP_USUARIO="
set "DP_SENHA="
set "DP_PRODUTO="
set "DP_PRECO="
set "DP_PRECO_ANTIGO="
echo 1) Caminho do banco, no formato SERVIDOR:C:\pasta\SMALL.FDB
echo    Apenas Enter = procurar o banco automaticamente: primeiro na rede e depois neste computador
echo    ^(pode levar alguns minutos^).
set /p "DP_CAMINHO=Caminho do banco: "
echo.
echo 2) Porta, administrador e senha do Firebird. Apenas Enter = padrao.
set /p "DP_PORTA=   Porta (Enter = 3050): "
set /p "DP_USUARIO=   Administrador (Enter = SYSDBA): "
set /p "DP_SENHA=   Senha (Enter = masterkey; aparece na tela ao digitar): "
echo.
set /p "DP_PRODUTO=3) Codigo, codigo de barras ou nome do produto: "
set /p "DP_PRECO=4) Preco correto (o novo) do produto, exemplo 25,90: "
set /p "DP_PRECO_ANTIGO=5) Preco que o aplicativo mostra hoje (Enter = pular): "
echo.
node "ferramentas\descobrir-preco.js"
echo.
echo O relatorio ficou em: %CD%\relatorio-preco.txt
echo Envie esse arquivo a quem mantem o aplicativo.
pause
