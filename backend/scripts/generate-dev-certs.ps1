$ErrorActionPreference = 'Stop'

$certDir = Join-Path $PSScriptRoot '..\nginx\certs'
New-Item -ItemType Directory -Force -Path $certDir | Out-Null

$fullchain = Join-Path $certDir 'fullchain.pem'
$privkey = Join-Path $certDir 'privkey.pem'
if ((Test-Path $fullchain) -and (Test-Path $privkey)) {
  Write-Host "Certificates already exist in $certDir"
  exit 0
}

openssl req -x509 -nodes -newkey rsa:2048 -days 365 `
  -keyout $privkey `
  -out $fullchain `
  -subj "/CN=localhost" `
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"

Write-Host "Generated self-signed development certificates in $certDir"
