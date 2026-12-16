@echo off
setlocal
chcp 65001 >nul
:: =====================================================================
::  descobrir-preco.bat                                          v1.0.0
::  Autor: Ruda Gabriel
::  Diagnostico de preco desatualizado (SOMENTE LEITURA): pergunta o
::  produto e o preco novo, le o banco do aplicativo e gera o arquivo
::  relatorio-preco.txt na pasta do projeto. Precisa do Node.js 20 ou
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
set "PRODUTO="
set "PRECO="
set /p "PRODUTO=Codigo ou nome do produto (sem aspas): "
set /p "PRECO=Preco novo do produto (exemplo 25,90): "
echo.
node "ferramentas\descobrir-preco.js" --produto "%PRODUTO%" --preco "%PRECO%"
echo.
echo O relatorio ficou em: %CD%\relatorio-preco.txt
echo Envie esse arquivo a quem mantem o aplicativo.
pause
