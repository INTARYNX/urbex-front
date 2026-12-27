<#
.SYNOPSIS
  Construit et (re)démarre Splunk et le front.
.EXAMPLE
  .\start.ps1 -AcceptLicense
.EXAMPLE
  .\start.ps1 -FrontOnly
#>
param(
    # Vaut acceptation des Splunk General Terms : https://www.splunk.com/en_us/legal/splunk-general-terms.html
    [switch]$AcceptLicense,
    [switch]$FrontOnly,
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
