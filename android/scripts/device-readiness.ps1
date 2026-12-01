function Resolve-CallGuardAdb {
    $command = Get-Command adb -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }
    $sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android/Sdk' }
    $path = Join-Path $sdk 'platform-tools/adb.exe'
    if (!(Test-Path -LiteralPath $path -PathType Leaf)) { throw 'Install Android platform-tools or add adb to PATH.' }
    $path
}

function Invoke-CallGuardAdb([string[]]$Arguments) {
    $output = & $Adb @Arguments
    if ($LASTEXITCODE -ne 0) { throw "adb $($Arguments[0]) exited with code $LASTEXITCODE." }
    $output
}

function Start-CallGuard {
    $launch = Invoke-CallGuardAdb @(
        'shell', 'am', 'start', '-W', '--user', 'current', '-f', '0x24000000',
        '-n', 'org.callguard.android/.MainActivity'
    )
    if ($launch -match '^Error') { throw "Could not open CallGuard. $launch" }
}

function Get-CallGuardReadiness([string]$Language) {
    $arguments = @(
        'shell', 'am', 'broadcast', '--user', 'current', '-n', 'org.callguard.android/.SetupReadinessReceiver',
        '-a', 'org.callguard.android.debug.READINESS'
    )
    if ($Language) { $arguments += @('--es', 'lang', $Language) }
    $output = (Invoke-CallGuardAdb $arguments) -join "`n"
    if ($output -notmatch 'data="(lang=(?:en|hi),[^"]+)"') {
        throw 'Readiness diagnostic unavailable. Install the Stage 18 debug APK and unlock the phone.'
    }
    $state = [ordered]@{}
    foreach ($field in ($Matches[1] -split ',')) {
        $key, $value = $field -split '=', 2
        $state[$key] = $value
    }
    [pscustomobject]$state
}

function Wait-CallGuardBinding {
    $deadline = [DateTime]::UtcNow.AddSeconds(6)
    do {
        $state = Get-CallGuardReadiness
        if ($state.accessibility -eq 'BOUND') { return $true }
        Start-Sleep -Milliseconds 500
    } while ([DateTime]::UtcNow -lt $deadline)
    return $false
}

function Enable-CallGuardForDebug {
    $package = 'org.callguard.android'
    $component = "$package/.CallGuardAccessibilityService"
    $canonical = "$package/$package.CallGuardAccessibilityService"
    Invoke-CallGuardAdb @('shell', 'pm', 'grant', '--user', 'current', $package, 'android.permission.RECORD_AUDIO') | Out-Null
    Start-CallGuard
    $setting = 'enabled_accessibility_services'
    $current = Invoke-CallGuardAdb @('shell', 'settings', '--user', 'current', 'get', 'secure', $setting)
    $services = @($current.Trim() -split ':' | Where-Object { $_ -and $_ -ne 'null' })
    $others = @($services | Where-Object { $_ -cne $component -and $_ -cne $canonical })
    if ($others.Count -eq $services.Count) {
        Invoke-CallGuardAdb @('shell', 'settings', '--user', 'current', 'put', 'secure', $setting, (($others + $component) -join ':')) | Out-Null
    }
    Invoke-CallGuardAdb @('shell', 'settings', '--user', 'current', 'put', 'secure', 'accessibility_enabled', '1') | Out-Null
    if (Wait-CallGuardBinding) { return }
    if ($others.Count) {
        Invoke-CallGuardAdb @('shell', 'settings', '--user', 'current', 'put', 'secure', $setting, ($others -join ':')) | Out-Null
    } else {
        Invoke-CallGuardAdb @('shell', 'settings', '--user', 'current', 'delete', 'secure', $setting) | Out-Null
    }
    Start-Sleep -Milliseconds 750
    Invoke-CallGuardAdb @('shell', 'settings', '--user', 'current', 'put', 'secure', $setting, (($others + $component) -join ':')) | Out-Null
    if (!(Wait-CallGuardBinding)) {
        throw 'Accessibility is enabled but CallGuard is unbound. In Accessibility settings, turn CallGuard off and back on. Check App info for Allow restricted settings if needed.'
    }
}

function Assert-CallGuardReady([string]$Language, [switch]$RequireAi) {
    $state = Get-CallGuardReadiness $Language
    if ($state.microphone -ne 'DONE') { throw 'Microphone permission is missing. Allow microphone access in CallGuard setup.' }
    if ($state.accessibility -ne 'BOUND') { throw "Accessibility is $($state.accessibility). Enable CallGuard or turn it off and back on." }
    if ($state.speech -ne 'DONE') {
        throw "Offline speech ($($state.lang)) is $($state.speech). Android: $($state.platform). Vosk: $($state.vosk). Finish the speech step for this language in CallGuard setup."
    }
    if ($RequireAi -and $state.ai -ne 'DONE') { throw "On-device AI is $($state.ai). Finish the AI model step in CallGuard setup." }
    if ($state.practice -ne 'true') { throw 'Replay is unavailable. Unlock the phone, end any active call, and stop any existing Guard session.' }
    $state
}
