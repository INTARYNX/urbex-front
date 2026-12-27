<#
.SYNOPSIS
  Construit et (re)démarre Splunk et le front.
.EXAMPLE
  .\start.ps1 -AcceptLicense
.EXAMPLE
  .\start.ps1 -FrontOnly
.EXAMPLE
  .\start.ps1 -FrontOnly -Collect
#>
param(
    # Vaut acceptation des Splunk General Terms : https://www.splunk.com/en_us/legal/splunk-general-terms.html
    [switch]$AcceptLicense,
    [switch]$FrontOnly,
    # Collecte les logs des containers ; le collecteur reçoit le socket Podman, donc un contrôle complet de Podman.
    [switch]$Collect,
    # Limite la collecte aux containers dont le nom commence ainsi.
    [string]$Only,
    [string]$Tgz
)
$ErrorActionPreference = 'Stop'

podman network exists urbex-front
if ($LASTEXITCODE) { podman network create urbex-front | Out-Null }

if (-not $FrontOnly) { & "$PSScriptRoot\splunk\start.ps1" -AcceptLicense:$AcceptLicense -Tgz $Tgz }

podman build -t localhost/urbex-front:latest "$PSScriptRoot\web"
if ($LASTEXITCODE) { throw 'Construction du front en échec.' }

podman run -d --replace --name urbex-front --network urbex-front --restart unless-stopped `
    -p 127.0.0.1:8180:80 localhost/urbex-front:latest
if ($LASTEXITCODE) { throw 'Démarrage du front en échec.' }

Write-Host "Front : http://localhost:8180"

if ($Collect) {
    podman build -t localhost/urbex-collector:latest "$PSScriptRoot\collect"
    if ($LASTEXITCODE) { throw 'Construction du collecteur en échec.' }
    $socket = (podman info --format '{{.Host.RemoteSocket.Path}}') -replace '^unix://', ''
    podman run -d --replace --name urbex-collector --network urbex-front --restart unless-stopped `
        --env-file "$PSScriptRoot\.env" -e "ONLY=$Only" --security-opt label=disable `
        -v urbex-collector:/data -v "${socket}:/run/podman.sock" localhost/urbex-collector:latest
    if ($LASTEXITCODE) { throw 'Démarrage du collecteur en échec.' }
    Write-Host "Collecte : podman logs -f urbex-collector"
}
