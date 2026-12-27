<#
.SYNOPSIS
  Construit l'image Splunk depuis le tgz puis (re)démarre le container.
.EXAMPLE
  .\splunk\start.ps1 -AcceptLicense
#>
param(
    # Vaut acceptation des Splunk General Terms : https://www.splunk.com/en_us/legal/splunk-general-terms.html
    [switch]$AcceptLicense,
    [string]$Tgz
)
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$root = Split-Path $here -Parent

if (-not $AcceptLicense) { throw "Ajoutez -AcceptLicense après lecture des Splunk General Terms." }

$staged = Join-Path $here 'splunk.tgz'
if (-not (Test-Path $staged)) {
    if (-not $Tgz) {
        $found = Get-ChildItem "$env:USERPROFILE\Downloads" -Filter 'splunk-*-linux-amd64.tgz' |
            Where-Object Length -gt 0 | Sort-Object LastWriteTime -Descending | Select-Object -First 1
        if (-not $found) { throw "Aucun tgz Splunk complet dans Downloads (téléchargement terminé ?)." }
        $Tgz = $found.FullName
    }
    Write-Host "Copie de $Tgz"
    Copy-Item $Tgz $staged
}

# Secrets générés une fois, gardés hors git.
$envFile = Join-Path $root '.env'
if (-not (Test-Path $envFile)) {
    $password = 'Sp-' + [guid]::NewGuid().ToString('N').Substring(0, 16)
    Set-Content -Path $envFile -Encoding ascii -Value @(
        'SPLUNK_PASSWORD=' + $password
        'SPLUNK_HEC_TOKEN=' + [guid]::NewGuid().ToString()
    )
}

podman build --format docker -t localhost/splunk-local:latest $here
if ($LASTEXITCODE) { throw 'Construction de l''image en échec.' }

podman network exists urbex-front
if ($LASTEXITCODE) { podman network create urbex-front | Out-Null }
# Arrêt propre avant remplacement : les données restent dans les volumes.
podman container exists splunk-local
if (-not $LASTEXITCODE) { podman stop -t 120 splunk-local | Out-Null }

podman run -d --replace --name splunk-local --hostname splunk-local `
    --network urbex-front --restart unless-stopped `
    --env-file $envFile -e SPLUNK_ACCEPT_LICENSE=yes `
    -v splunk-local-etc:/opt/splunk/etc -v splunk-local-var:/opt/splunk/var `
    -p 127.0.0.1:8000:8000 -p 127.0.0.1:8088:8088 -p 127.0.0.1:8089:8089 `
    --stop-timeout 120 `
    localhost/splunk-local:latest
if ($LASTEXITCODE) { throw 'Démarrage du container en échec.' }

Write-Host "Splunk démarre (1 à 3 min). Suivi : podman logs -f splunk-local"
Write-Host "Interface d'origine : http://localhost:8000 (admin, mot de passe dans .env)"
