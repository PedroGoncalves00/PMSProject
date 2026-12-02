$ErrorActionPreference = 'Stop'
Set-Location (Resolve-Path (Join-Path $PSScriptRoot '..'))
if (Test-Path .env) { Write-Host 'Ja existe um ficheiro .env. Nao foi substituido.'; exit 0 }
function New-HexSecret([int]$size) {
  $bytes = New-Object byte[] $size
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($bytes)
  $rng.Dispose()
  return [BitConverter]::ToString($bytes).Replace('-','').ToLowerInvariant()
}
$encBytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($encBytes)
$rng.Dispose()
$enc = [Convert]::ToBase64String($encBytes)
$pg = New-HexSecret 24
$jwt = New-HexSecret 48
$content = @"
POSTGRES_PASSWORD=$pg
JWT_SECRET=$jwt
ENCRYPTION_KEY=$enc
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4.1-mini
ADMIN_BOOTSTRAP_EMAIL=
ADMIN_BOOTSTRAP_PASSWORD=
"@
[System.IO.File]::WriteAllText((Join-Path (Get-Location) '.env'), $content, (New-Object System.Text.UTF8Encoding($false)))
Write-Host 'Configuracao guardada em .env (nao partilhar este ficheiro).'
