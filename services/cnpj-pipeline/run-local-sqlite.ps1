param(
  [string]$WorkDir = "$PSScriptRoot\local-cnpj-sqlite",
  [string]$Cnae = "4789004",
  [string]$Uf = "SC",
  [string]$Municipio = "SAO JOSE",
  [string]$OutputCsv = "$PSScriptRoot\..\..\outputs\cnpj-local-export.csv"
)

$ErrorActionPreference = "Stop"

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  throw "Git nao encontrado no PATH."
}
if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
  throw "Python nao encontrado no PATH. Instale Python 3.10+ para rodar alexjesustech/dados-abertos-cnpj."
}

if (-not (Test-Path $WorkDir)) {
  Write-Host "Clonando alexjesustech/dados-abertos-cnpj em $WorkDir..."
  git clone --depth 1 https://github.com/alexjesustech/dados-abertos-cnpj.git $WorkDir
}

Push-Location $WorkDir
try {
  if (-not (Test-Path ".venv")) {
    python -m venv .venv
  }
  & ".\.venv\Scripts\python.exe" -m pip install -U pip
  if (Test-Path "requirements.txt") {
    & ".\.venv\Scripts\python.exe" -m pip install -r requirements.txt
  }

  Write-Host ""
  Write-Host "Repositorio alexjesustech/dados-abertos-cnpj pronto."
  Write-Host "Dica: para acelerar o download, voce tambem pode conferir as compilacoes em:"
  Write-Host "  https://github.com/jonathands/dados-abertos-receita-cnpj/releases"
  Write-Host "Sempre confira a competencia do arquivo versus a base oficial em:"
  Write-Host "  https://dados.gov.br/dados/conjuntos-dados/cadastro-nacional-da-pessoa-juridica---cnpj"
  Write-Host ""
  Write-Host "Para exportar CSV e importar na aba Prospeccao -> Importar Planilha:"
  Write-Host "  Filtro sugerido: situacao_cadastral = '02' (ATIVA), UF = '$Uf', Municipio = '$Municipio', CNAE = '$Cnae'"
  Write-Host "  Destino CSV sugerido: $OutputCsv"
}
finally {
  Pop-Location
}
