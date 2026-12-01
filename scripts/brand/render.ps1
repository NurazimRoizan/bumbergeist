# Renders the link-preview card and the PNG icons from public/favicon.svg using headless Edge or Chrome.
# Run from the repo root:  powershell -File scripts/brand/render.ps1
$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$browser = @(
  'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
  'C:\Program Files\Google\Chrome\Application\chrome.exe'
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw 'Install Edge or Chrome to render the images.' }

function Render([string]$url, [string]$out, [int]$w, [int]$h) {
  & $browser --headless --disable-gpu --hide-scrollbars --allow-file-access-from-files `
    "--screenshot=$out" "--window-size=$w,$h" $url | Out-Null
}

$public = Join-Path $root 'public'
$tmp = Join-Path $env:TEMP 'bumbergeist-brand'
New-Item -ItemType Directory -Force $tmp | Out-Null

Render ([uri](Join-Path $PSScriptRoot 'og.html')).AbsoluteUri (Join-Path $public 'og-image.png') 1200 630

$svg = [uri](Join-Path $public 'favicon.svg')
foreach ($size in 32, 180, 192, 512) {
  $page = Join-Path $tmp "icon-$size.html"
  Set-Content $page "<!doctype html><style>html,body{margin:0;background:transparent}img{display:block;width:${size}px;height:${size}px}</style><img src='$($svg.AbsoluteUri)'>"
  $name = switch ($size) { 32 { 'favicon-32.png' } 180 { 'apple-touch-icon.png' } default { "icon-$size.png" } }
  Render ([uri]$page).AbsoluteUri (Join-Path $public $name) $size $size
}
