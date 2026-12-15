# Installs this clone of the plugin into omp: points the snawys-law
# marketplace at this folder, then installs (or reinstalls) the plugin from it.
#
#   powershell -ExecutionPolicy Bypass -File install-omp.ps1

$ErrorActionPreference = 'Stop'
$marketplace = 'snawys-law'
$plugin = 'snawys-law@snawys-law'
$repo = $PSScriptRoot

if (-not (Get-Command omp -ErrorAction SilentlyContinue)) {
    Write-Error 'omp is not on PATH.'
}

# A marketplace of the same name may point elsewhere (GitHub, another clone).
$configured = (omp plugin marketplace list) -join "`n"
if ($configured -match "(?m)^\s*$marketplace\s") {
    omp plugin marketplace remove $marketplace | Out-Null
}
omp plugin marketplace add $repo
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
omp plugin install $plugin --force
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
omp plugin list
