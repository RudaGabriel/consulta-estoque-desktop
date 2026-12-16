@echo off
setlocal
chcp 65001 >nul
:: =====================================================================
::  descobrir-preco.bat                                          v1.1.0
::  Autor: Ruda Gabriel
::  Diagnostico de preco desatualizado (SOMENTE LEITURA): pergunta o
::  caminho do banco, o produto (codigo, codigo de barras ou nome) e o
::  preco novo, le o banco e gera o arquivo relatorio-preco.txt na pasta
::  do projeto. Precisa do Node.js 20 ou mais novo (e de internet na 1a
::  vez, para instalar o driver do Firebird).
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
set "CAMINHO="
set "PRODUTO="
set "PRECO="
echo 1) Caminho do banco, no formato SERVIDOR:C:\pasta\SMALL.FDB
echo    (apenas Enter = usar o banco que o aplicativo ja usa)
set /p "CAMINHO=Caminho do banco: "
echo.
set /p "PRODUTO=2) Codigo, codigo de barras ou nome do produto: "
set /p "PRECO=3) Preco novo do produto (exemplo 25,90): "
set "CAMINHO=%CAMINHO:"=%"
set "PRODUTO=%PRODUTO:"=%"
set "PRECO=%PRECO:"=%"
set "ARGCAMINHO="
if defined CAMINHO set ARGCAMINHO=--caminho "%CAMINHO%"
echo.
node "ferramentas\descobrir-preco.js" %ARGCAMINHO% --produto "%PRODUTO%" --preco "%PRECO%"
echo.
echo O relatorio ficou em: %CD%\relatorio-preco.txt
echo Envie esse arquivo a quem mantem o aplicativo.
pause
