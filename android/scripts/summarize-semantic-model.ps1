param(
    [Parameter(Mandatory = $true)][string]$E5Log,
    [Parameter(Mandatory = $true)][string]$MiniLMLog,
    [string]$Output = '.stage13-work\phone-latency.json'
)

$ErrorActionPreference = 'Stop'

function Read-Measurements([string]$Path) {
    $times = @(Get-Content -LiteralPath $Path | ForEach-Object {
        if ($_ -match '\bsemantic_inference_ms=(\d+)\b') { [int]$Matches[1] }
    } | Sort-Object)
    if ($times.Count -lt 10) { throw "Collect at least 10 measurements in $Path." }
    $last = $times.Count - 1
    [ordered]@{
        windows = $times.Count
        p50Ms = $times[[Math]::Min($last, [int][Math]::Ceiling($times.Count * 0.50) - 1)]
        p95Ms = $times[[Math]::Min($last, [int][Math]::Ceiling($times.Count * 0.95) - 1)]
    }
}

$summary = [ordered]@{
    'e5-small' = Read-Measurements $E5Log
    'minilm-l12' = Read-Measurements $MiniLMLog
}
$json = $summary | ConvertTo-Json
$destination = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Output)
[IO.File]::WriteAllText($destination, $json + "`n", [Text.UTF8Encoding]::new($false))
Write-Output $json
