#!/bin/bash
# DOJO Agent Starter — Mac Persistence Setup
# Run this with: bash setup-persistence-mac.sh
# This configures 4 layers of persistence so the system never goes down

echo ""
echo "=================================="
echo "  DOJO Persistence Setup (Mac)"
echo "=================================="
echo ""

read -p "Project folder path: " PROJECT_PATH
read -p "Client ID (short name, no spaces): " CLIENT_ID
read -p "Dashboard URL (default: https://dashboard.dojomedia.group/api/heartbeat): " DASHBOARD_URL
DASHBOARD_URL=${DASHBOARD_URL:-"https://dashboard.dojomedia.group/api/heartbeat"}

VAULT_PATH="$(dirname "$PROJECT_PATH")/${CLIENT_ID} Vault"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PLIST_DIR="$HOME/Library/LaunchAgents"
NODE_PATH=$(which node)

# ---- LAYER 1: Disable Sleep ----
echo "[Layer 1] Disabling sleep..."
sudo pmset -a disablesleep 1
sudo pmset -a sleep 0
sudo pmset -a hibernatemode 0
sudo pmset -a displaysleep 0
echo "  Done — sleep and hibernate disabled"

# ---- LAYER 2: Auto-Login ----
echo ""
echo "[Layer 2] Auto-login..."
echo "  On Mac, enable auto-login via: System Settings > Users & Groups > Login Options > Automatic Login"
echo "  This cannot be set via command line on modern macOS."
read -p "  Press Enter to continue..."

# ---- LAYER 3: LaunchAgent for Remote Control ----
echo ""
echo "[Layer 3] Creating LaunchAgent for remote-control..."

mkdir -p "$PLIST_DIR"

cat > "$PLIST_DIR/com.dojo.remote-control.plist" << EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.dojo.remote-control</string>
    <key>ProgramArguments</key>
    <array>
        <string>$(which claude)</string>
        <string>remote-control</string>
        <string>--spawn=same-dir</string>
    </array>
    <key>WorkingDirectory</key>
    <string>$PROJECT_PATH</string>
    <key>RunAtLoad</key>
    <true/>
    <key>KeepAlive</key>
    <true/>
    <key>StandardOutPath</key>
    <string>/tmp/dojo-remote-control.log</string>
    <key>StandardErrorPath</key>
    <string>/tmp/dojo-remote-control-error.log</string>
    <key>EnvironmentVariables</key>
    <dict>
        <key>PATH</key>
        <string>/usr/local/bin:/usr/bin:/bin:/opt/homebrew/bin:$HOME/.nvm/versions/node/$(node --version)/bin</string>
    </dict>
</dict>
</plist>
EOF

launchctl load "$PLIST_DIR/com.dojo.remote-control.plist" 2>/dev/null
launchctl start com.dojo.remote-control 2>/dev/null
echo "  Done — LaunchAgent created and started (auto-restarts on crash + boot)"

# ---- LAYER 4: Health Monitor ----
echo ""
echo "[Layer 4] Creating LaunchAgent for health monitor..."

HEARTBEAT_SCRIPT="$SCRIPT_DIR/../health/heartbeat.js"

cat > "$PLIST_DIR/com.dojo.heartbeat.plist" << EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.dojo.heartbeat</string>
    <key>ProgramArguments</key>
    <array>
        <string>$NODE_PATH</string>
        <string>$HEARTBEAT_SCRIPT</string>
        <string>--client-id=$CLIENT_ID</string>
        <string>--dashboard-url=$DASHBOARD_URL</string>
        <string>--vault-path=$VAULT_PATH</string>
        <string>--project-path=$PROJECT_PATH</string>
    </array>
    <key>RunAtLoad</key>
    <true/>
    <key>KeepAlive</key>
    <true/>
    <key>StandardOutPath</key>
    <string>/tmp/dojo-heartbeat.log</string>
    <key>StandardErrorPath</key>
    <string>/tmp/dojo-heartbeat-error.log</string>
    <key>EnvironmentVariables</key>
    <dict>
        <key>PATH</key>
        <string>/usr/local/bin:/usr/bin:/bin:/opt/homebrew/bin:$HOME/.nvm/versions/node/$(node --version)/bin</string>
    </dict>
</dict>
</plist>
EOF

launchctl load "$PLIST_DIR/com.dojo.heartbeat.plist" 2>/dev/null
launchctl start com.dojo.heartbeat 2>/dev/null
echo "  Done — heartbeat monitor created and started"

# ---- VS Code Tunnel ----
echo ""
echo "[Bonus] Setting up VS Code Tunnel..."
TUNNEL_NAME=$(echo "$CLIENT_ID" | tr '[:upper:]' '[:lower:]' | tr ' ' '-')
if command -v code &> /dev/null; then
    code tunnel service install --name "$TUNNEL_NAME" --accept-server-license-terms
    echo "  Done — VS Code Tunnel '$TUNNEL_NAME' installed as service"
else
    echo "  WARNING: VS Code not found — tunnel not configured"
fi

# ---- Summary ----
echo ""
echo "=================================="
echo "  Persistence Setup Complete"
echo "=================================="
echo ""
echo "  Layer 1: Sleep disabled"
echo "  Layer 2: Auto-login (configure manually in System Settings)"
echo "  Layer 3: Remote-control LaunchAgent (auto-starts, auto-restarts)"
echo "  Layer 4: Health monitor LaunchAgent (sends heartbeat every 60s)"
echo "  Bonus:   VS Code Tunnel as service"
echo ""
echo "  Logs:"
echo "    Remote control: /tmp/dojo-remote-control.log"
echo "    Heartbeat: /tmp/dojo-heartbeat.log"
echo ""
echo "  NEXT: Reboot the machine and verify everything comes back."
echo ""
