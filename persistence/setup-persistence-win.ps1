# DOJO Agent Starter — Windows Persistence Setup
# Run this in an ADMIN PowerShell window
# This script configures 4 layers of persistence so the system never goes down

param(
    [string]$ProjectPath = $(Read-Host "Project folder path"),
    [string]$ClientId = $(Read-Host "Client ID (short name, no spaces)"),
    [string]$DashboardUrl = "https://dashboard.dojomedia.group/api/heartbeat"
)

Write-Host ""
Write-Host "=================================="
Write-Host "  DOJO Persistence Setup (Windows)"
Write-Host "=================================="
Write-Host ""

# ---- LAYER 1: Disable Sleep ----
Write-Host "[Layer 1] Disabling sleep and hibernate..."
powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0
powercfg /change monitor-timeout-ac 0
Write-Host "  Done — sleep, hibernate, and monitor timeout disabled"

# ---- LAYER 2: Auto-Login ----
Write-Host ""
Write-Host "[Layer 2] Configuring auto-login..."
Write-Host "  NOTE: This stores your Windows password in the registry."
Write-Host "  For a dedicated agent machine, this is acceptable."
$setupAutoLogin = Read-Host "  Configure auto-login? (y/n)"
if ($setupAutoLogin -eq 'y') {
    $username = $env:USERNAME
    $password = Read-Host "  Enter Windows password for $username" -AsSecureString
    $plainPassword = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($password))

    $regPath = "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon"
    Set-ItemProperty -Path $regPath -Name "AutoAdminLogon" -Value "1"
    Set-ItemProperty -Path $regPath -Name "DefaultUserName" -Value $username
    Set-ItemProperty -Path $regPath -Name "DefaultPassword" -Value $plainPassword
    Write-Host "  Done — auto-login configured for $username"
} else {
    Write-Host "  Skipped — you will need to log in manually after reboots"
}

# ---- LAYER 3: Task Scheduler for Remote Control ----
Write-Host ""
Write-Host "[Layer 3] Creating scheduled task for remote-control..."

$taskName = "DOJO-RemoteControl-$ClientId"
$action = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c cd /d $ProjectPath && claude remote-control --spawn=same-dir" -WorkingDirectory $ProjectPath
$triggerLogon = New-ScheduledTaskTrigger -AtLogOn
$triggerStartup = New-ScheduledTaskTrigger -AtStartup
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -StartWhenAvailable
$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Highest

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $triggerLogon,$triggerStartup -Settings $settings -Principal $principal -Force | Out-Null
Write-Host "  Done — task '$taskName' created (runs on logon + startup, restarts on failure)"

# ---- LAYER 4: Health Monitor / Watchdog ----
Write-Host ""
Write-Host "[Layer 4] Setting up health monitor..."

$heartbeatTask = "DOJO-Heartbeat-$ClientId"
$nodePath = (Get-Command node -ErrorAction SilentlyContinue).Source
if ($nodePath) {
    $heartbeatScript = Join-Path $PSScriptRoot "..\health\heartbeat.js"
    $heartbeatAction = New-ScheduledTaskAction -Execute $nodePath -Argument "`"$heartbeatScript`" --client-id=$ClientId --dashboard-url=$DashboardUrl --vault-path=`"$ProjectPath\..\$ClientId Vault`" --project-path=`"$ProjectPath`""
    $heartbeatTrigger = New-ScheduledTaskTrigger -AtLogOn
    $heartbeatSettings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -StartWhenAvailable

    Register-ScheduledTask -TaskName $heartbeatTask -Action $heartbeatAction -Trigger $heartbeatTrigger -Settings $heartbeatSettings -Principal $principal -Force | Out-Null
    Write-Host "  Done — heartbeat monitor '$heartbeatTask' created"
} else {
    Write-Host "  WARNING: Node.js not found — heartbeat not configured"
}

# ---- VS Code Tunnel ----
Write-Host ""
Write-Host "[Bonus] Setting up VS Code Tunnel..."
$tunnelName = $ClientId.ToLower() -replace '\s', '-'
$vscodePath = (Get-Command code -ErrorAction SilentlyContinue).Source
if ($vscodePath) {
    Write-Host "  Installing VS Code Tunnel as service..."
    Start-Process -FilePath "code" -ArgumentList "tunnel service install --name $tunnelName --accept-server-license-terms" -Wait -NoNewWindow
    Write-Host "  Done — VS Code Tunnel '$tunnelName' installed as service"
} else {
    Write-Host "  WARNING: VS Code not found — tunnel not configured"
}

# ---- Summary ----
Write-Host ""
Write-Host "=================================="
Write-Host "  Persistence Setup Complete"
Write-Host "=================================="
Write-Host ""
Write-Host "  Layer 1: Sleep disabled"
Write-Host "  Layer 2: Auto-login $(if ($setupAutoLogin -eq 'y') { 'configured' } else { 'skipped' })"
Write-Host "  Layer 3: Remote-control task scheduled"
Write-Host "  Layer 4: Health monitor scheduled"
Write-Host "  Bonus:   VS Code Tunnel as service"
Write-Host ""
Write-Host "  NEXT: Reboot the machine and verify everything comes back."
Write-Host ""
