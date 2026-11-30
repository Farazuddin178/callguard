param(
    [Parameter(Mandatory = $true)][string]$Bundle,
    [string]$Apk = 'android\app\build\outputs\apk\debug\app-debug.apk',
    [string]$Adb = (Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe')
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

function Invoke-Adb([string[]]$Command) {
    & $Adb @Command
    if ($LASTEXITCODE -ne 0) { throw ('adb failed: ' + ($Command[0..1] -join ' ')) }
}

$package = 'org.callguard.android'
$location = (Resolve-Path -LiteralPath $Bundle).Path
$manifestPath = Join-Path $location 'manifest.json'
$manifest = Get-Content -Raw -LiteralPath $manifestPath -Encoding UTF8 | ConvertFrom-Json
$pin = (Get-FileHash -LiteralPath $manifestPath -Algorithm SHA256).Hash.ToLowerInvariant()
$archive = [IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $Apk).Path)
try {
    $entry = $archive.GetEntry('assets/semantic-runtime/manifest.json')
    if ($null -eq $entry -or $null -eq $archive.GetEntry('assets/semantic-runtime/index.html')) {
        throw 'Build the APK with npm run build:android-semantic and the candidate manifest.'
    }
    $hash = [Security.Cryptography.SHA256]::Create()
    $source = $entry.Open()
    try { $apkPin = [BitConverter]::ToString($hash.ComputeHash($source)).Replace('-', '').ToLowerInvariant() }
    finally { $source.Dispose(); $hash.Dispose() }
    if ($pin -ne $apkPin) { throw 'The APK is pinned to a different model bundle.' }
} finally { $archive.Dispose() }

$paths = @('config.json', 'heads.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx')
if ($manifest.schemaVersion -ne 1 -or $manifest.totalBytes -gt 40000000 -or $manifest.files.Count -ne $paths.Count) {
    throw 'Unexpected model manifest.'
}
foreach ($path in $paths) {
    $descriptor = $manifest.files | Where-Object { $_.path -ceq $path }
    $file = Get-Item -LiteralPath (Join-Path $location $path)
    if ($null -eq $descriptor -or $file.Length -ne $descriptor.bytes -or
        (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash -ne $descriptor.sha256) {
        throw "Model verification failed for $path."
    }
}

Invoke-Adb @('install', '-r', $Apk)
Invoke-Adb @('shell', 'am', 'force-stop', $package)
$suffix = [Guid]::NewGuid().ToString('N')
$shellStage = "/data/local/tmp/cg-semantic-$suffix"
$modelDir = 'no_backup/semantic-models'
$appStage = "$modelDir/.bench-$suffix"
try {
    Invoke-Adb @('shell', 'mkdir', '-p', "$shellStage/onnx")
    Invoke-Adb @('shell', 'chmod', '755', $shellStage, "$shellStage/onnx")
    Invoke-Adb @('shell', 'run-as', $package, 'mkdir', '-p', "$appStage/onnx")
    foreach ($path in ($paths + 'manifest.json')) {
        Invoke-Adb @('push', (Join-Path $location $path), "$shellStage/$path")
        Invoke-Adb @('shell', 'chmod', '644', "$shellStage/$path")
        Invoke-Adb @('shell', 'run-as', $package, 'cp', "$shellStage/$path", "$appStage/$path")
    }
    Invoke-Adb @('shell', 'run-as', $package, 'rm', '-rf', "$modelDir/$pin")
    Invoke-Adb @('shell', 'run-as', $package, 'mv', $appStage, "$modelDir/$pin")
} finally {
    & $Adb shell rm -rf $shellStage
    & $Adb shell run-as $package rm -rf $appStage
}

Invoke-Adb @('shell', 'am', 'start', '-n', "$package/.MainActivity")
Write-Output "Verified and installed $($manifest.modelId) for local device benchmarking."
