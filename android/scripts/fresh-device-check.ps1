[CmdletBinding()]
param([string]$Adb)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'device-readiness.ps1')
if (!$Adb) { $Adb = Resolve-CallGuardAdb }
# Launch newly installed packages before checking for the debug-only receiver.
Start-CallGuard
Get-CallGuardReadiness | Out-Null
$clear = Invoke-CallGuardAdb @('shell', 'pm', 'clear', '--user', 'current', 'org.callguard.android')
if ($clear -notcontains 'Success') { throw "Could not clear CallGuard app data. $clear" }
Start-CallGuard
Get-CallGuardReadiness | Format-List
