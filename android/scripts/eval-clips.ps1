[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [string]$Folder,
    [ValidateSet('hi', 'en', 'te')]
    [string]$Lang,
    [ValidateRange(1, 3600)]
    [int]$MaxSeconds = 180,
    [Parameter(Mandatory)]
    [string]$OutCsv,
    [switch]$ContinueAfterRed
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).ProviderPath
$filePattern = '^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$'
$audioExtensions = '.3gp', '.aac', '.aif', '.aiff', '.amr', '.caf', '.flac', '.m4a', '.mka', '.mp3', '.mp4',
    '.oga', '.ogg', '.opus', '.wav', '.weba', '.webm', '.wma'
$fields = @(
    'file', 'lang', 'engine', 'clip_ms', 'played_ms', 'first_careful_ms', 'first_red_ms', 'max_risk',
    'level', 'rule_ids', 'partials', 'segments', 'clipped_chunks', 'outcome'
)
$resultPattern = '^eval_result file=(?<file>[A-Za-z0-9._-]+) lang=(?<lang>hi|en|te) engine=(?<engine>ANDROID_ON_DEVICE|VOSK_DUAL|VOSK_SINGLE|NONE) ' +
    'clip_ms=(?<clip_ms>[0-9]+) played_ms=(?<played_ms>[0-9]+) first_careful_ms=(?<first_careful_ms>-1|[0-9]+) ' +
    'first_red_ms=(?<first_red_ms>-1|[0-9]+) max_risk=(?<max_risk>[0-9]+) level=(?<level>SAFE|CAREFUL|SCAM_LIKELY) ' +
    'rule_ids=(?<rule_ids>[a-z0-9,-]*) partials=(?<partials>[0-9]+) segments=(?<segments>[0-9]+) ' +
    'clipped_chunks=(?<clipped_chunks>[0-9]+) outcome=(?<outcome>RED|CAREFUL|SAFE|ERROR)$'

function Get-LocalPathOutsideRepo([string]$Path) {
    $full = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Path)
    $repoPrefix = $repo + [IO.Path]::DirectorySeparatorChar
    if ($full.Equals($repo, [StringComparison]::OrdinalIgnoreCase) -or
        $full.StartsWith($repoPrefix, [StringComparison]::OrdinalIgnoreCase)) {
        throw "Keep eval inputs and CSVs outside the repository."
    }
    for ($part = $full; $part; $part = [IO.Path]::GetDirectoryName($part)) {
        $item = Get-Item -LiteralPath $part -Force -ErrorAction SilentlyContinue
        if ($item -and ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw "Use direct filesystem paths for eval inputs and CSVs."
        }
    }
    $full
}

function Invoke-EvalAdb([string[]]$Arguments) {
    $output = & $adb @Arguments
    if ($LASTEXITCODE -ne 0) { throw "adb $($Arguments[0]) exited with code $LASTEXITCODE." }
    $output
}

function Remove-EvalCopy([string]$Location, [string[]]$Arguments) {
    try {
        Invoke-EvalAdb -Arguments $Arguments | Out-Null
    } catch {
        Write-Warning "Phone cleanup failed for $Location. Delete it after reconnecting."
    }
}

function Wait-EvalResult([string]$Id, [string]$Language) {
    $watch = [Diagnostics.Stopwatch]::StartNew()
    $deadline = 150.0
    $playing = $false
    $errorId = $null
    while ($watch.Elapsed.TotalSeconds -lt $deadline) {
        foreach ($line in (Invoke-EvalAdb -Arguments @('logcat', '-d', '-v', 'raw', '-s', 'CallGuard:D'))) {
            if (!$playing -and $line -cmatch "^eval_playback file=$([regex]::Escape($Id)) clip_ms=([0-9]+)$") {
                $deadline = $watch.Elapsed.TotalSeconds + [Math]::Min([double]$Matches[1] / 1000, $MaxSeconds) + 20
                $playing = $true
            }
            if ($line -cmatch "^eval_error file=$([regex]::Escape($Id)) reason=([A-Z_]+)$") {
                $errorId = $Matches[1]
            }
            if ($line -cmatch $resultPattern -and $Matches.file -ceq $Id -and $Matches.lang -ceq $Language) {
                $row = [ordered]@{}
                foreach ($field in $fields) { $row[$field] = $Matches[$field] }
                return @{ Row = $row; ErrorId = $errorId }
            }
        }
        Start-Sleep -Milliseconds 500
    }
    throw "Timed out waiting for eval_result."
}

$folderPath = Get-LocalPathOutsideRepo $Folder
$csvPath = Get-LocalPathOutsideRepo $OutCsv
if ([IO.Path]::GetExtension($csvPath) -ine '.csv') { throw '-OutCsv must name a .csv file.' }
if (Test-Path -LiteralPath $csvPath -PathType Container) { throw '-OutCsv must name a file.' }
$clips = @(Get-ChildItem -LiteralPath $folderPath -File | Where-Object { $_.Extension -in $audioExtensions } | Sort-Object Name)
if ($clips.Count -eq 0) { throw 'The folder has no audio files with a supported extension.' }
$jobs = foreach ($clip in $clips) {
    if ($clip.Name -cnotmatch $filePattern -or $clip.Name.Contains('..') -or
        ($clip.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "Give each clip a short, non-identifying file ID using letters, digits, dots, underscores or hyphens."
    }
    $language = $Lang
    if (!$language) {
        $sidecar = @("$($clip.FullName).lang", (Join-Path $folderPath "$($clip.BaseName).lang")) |
            Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
        if ($sidecar) {
            $language = (Get-Content -LiteralPath (Get-LocalPathOutsideRepo $sidecar) -Raw).Trim()
        } elseif ($clip.Name -cmatch '^(hi|en|te)_') {
            $language = $Matches[1]
        }
    }
    if ($language -notin @('hi', 'en', 'te')) { throw "Choose hi, en or te for $($clip.Name)." }
    @{ Clip = $clip; Language = $language.ToLowerInvariant() }
}

$adb = Get-Command adb -ErrorAction SilentlyContinue
if (!$adb) {
    $sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android/Sdk' }
    $adb = Join-Path $sdk 'platform-tools/adb.exe'
    if (!(Test-Path -LiteralPath $adb -PathType Leaf)) { throw 'Install Android platform-tools or add adb to PATH.' }
}

$package = 'org.callguard.android'
$evalDir = 'files/eval'
$legacyEvalDir = '/sdcard/Android/data/org.callguard.android/files/eval'
Invoke-EvalAdb -Arguments @('get-state') | Out-Null
Invoke-EvalAdb -Arguments @('shell', 'run-as', $package, 'mkdir', '-p', $evalDir) | Out-Null
Remove-EvalCopy -Location $legacyEvalDir -Arguments @('shell', 'rm', '-rf', $legacyEvalDir)
[IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($csvPath)) | Out-Null
$rows = [Collections.Generic.List[object]]::new()
$missing = 0
$continueValue = $ContinueAfterRed.IsPresent.ToString().ToLowerInvariant()
foreach ($job in $jobs) {
    $clip = $job.Clip
    $id = "clip-$([Guid]::NewGuid().ToString('N'))$($clip.Extension.ToLowerInvariant())"
    $staging = "/data/local/tmp/cg_eval_$id"
    $remote = "$evalDir/$id"
    $removeStaging = @('shell', 'rm', '-f', $staging)
    $stagingPending = $true
    try {
        Write-Host "Evaluating $($clip.Name) ($($job.Language))"
        Invoke-EvalAdb -Arguments @('push', $clip.FullName, $staging) | Out-Null
        Invoke-EvalAdb -Arguments @('shell', 'chmod', '644', $staging) | Out-Null
        Invoke-EvalAdb -Arguments @('shell', 'run-as', $package, 'cp', $staging, $remote) | Out-Null
        Invoke-EvalAdb -Arguments $removeStaging | Out-Null
        $stagingPending = $false
        Invoke-EvalAdb -Arguments @(
            'shell', 'am', 'broadcast', '-n', "$package/.EvalClipReceiver", '-a', "$package.debug.EVAL_CLIP",
            '--es', 'file', $id, '--es', 'lang', $job.Language,
            '--ei', 'max_seconds', $MaxSeconds, '--ez', 'continue_after_red', $continueValue
        ) | Out-Null
        $result = Wait-EvalResult $id $job.Language
        if ($result.Row['outcome'] -ceq 'ERROR') {
            $reason = if ($result.ErrorId) { $result.ErrorId } else { 'no eval_error reason in logcat' }
            Write-Warning "$($clip.Name) returned ERROR ($reason)."
        }
        $result.Row['file'] = $clip.Name
        $row = [pscustomobject]$result.Row
        $row | Export-Csv -LiteralPath $csvPath -Append -NoTypeInformation -Encoding UTF8
        $rows.Add($row)
    } catch {
        $missing++
        Write-Warning "$($clip.Name): $($_.Exception.Message)"
    } finally {
        try {
            if ($stagingPending) { Remove-EvalCopy -Location $staging -Arguments $removeStaging }
        } finally {
            Remove-EvalCopy -Location "run-as $package $remote" -Arguments @('shell', 'run-as', $package, 'rm', '-f', $remote)
        }
    }
}

$redTimes = @($rows | Where-Object { $_.outcome -eq 'RED' -and [int]$_.first_red_ms -ge 0 } |
    ForEach-Object { [int]$_.first_red_ms } | Sort-Object)
$median = if ($redTimes.Count -gt 0) {
    $upper = [int][Math]::Floor($redTimes.Count / 2)
    $lower = [int][Math]::Floor(($redTimes.Count - 1) / 2)
    ($redTimes[$upper] + $redTimes[$lower]) / 2
} else { 'n/a' }

[pscustomobject][ordered]@{
    RED = @($rows | Where-Object outcome -eq 'RED').Count
    CAREFUL = @($rows | Where-Object outcome -eq 'CAREFUL').Count
    SAFE = @($rows | Where-Object outcome -eq 'SAFE').Count
    ERROR = @($rows | Where-Object outcome -eq 'ERROR').Count
    Missing = $missing
    median_first_red_ms = $median
} | Format-Table -AutoSize
