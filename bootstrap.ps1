# DOJO Agent Starter — Windows Bootstrap
# Client runs this single command to get started:
# irm https://raw.githubusercontent.com/dojo-agents/agent-starter/main/bootstrap.ps1 | iex

Write-Host ""
Write-Host "=================================="
Write-Host "  DOJO Agent Starter — Bootstrap"
Write-Host "=================================="
Write-Host ""

# Check prerequisites
Write-Host "Checking prerequisites..."

$nodeInstalled = Get-Command node -ErrorAction SilentlyContinue
$gitInstalled = Get-Command git -ErrorAction SilentlyContinue
$claudeInstalled = Get-Command claude -ErrorAction SilentlyContinue

if (-not $nodeInstalled) {
    Write-Host "  Node.js not found. Installing..."
    winget install OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
    $env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
}
Write-Host "  Node.js: $(node --version)"

if (-not $gitInstalled) {
    Write-Host "  Git not found. Installing..."
    winget install Git.Git --accept-package-agreements --accept-source-agreements
    $env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
}
Write-Host "  Git: $(git --version)"

if (-not $claudeInstalled) {
    Write-Host "  Claude Code not found. Installing..."
    npm install -g @anthropic-ai/claude-code
}
Write-Host "  Claude Code: $(claude --version)"

# Clone the setup repo
$installDir = "$env:USERPROFILE\dojo-agent-starter"
if (Test-Path $installDir) {
    Write-Host "  Updating existing install..."
    Push-Location $installDir
    git pull
    Pop-Location
} else {
    Write-Host "  Cloning setup wizard..."
    git clone https://github.com/dojo-agents/agent-starter.git $installDir
}

# Run the wizard
Write-Host ""
Write-Host "Prerequisites ready. Launching setup wizard..."
Write-Host ""
Push-Location $installDir
node setup-wizard.js
Pop-Location
