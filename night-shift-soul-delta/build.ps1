param([int]$MatchId)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

if (-not (Get-Command modlock -ErrorAction SilentlyContinue)) {
    throw "modlock was not found on PATH. Download modlock for Windows, add it to PATH, reopen PowerShell, then rerun this script."
}

if ($PSBoundParameters.ContainsKey('MatchId')) {
    python build.py --match-id $MatchId
} else {
    python build.py
}
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "Built $PSScriptRoot\dist\pak58_dir.vpk"
