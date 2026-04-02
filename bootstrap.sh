#!/bin/bash
# DOJO Agent Starter — Mac/Linux Bootstrap
# Client runs: curl -fsSL https://raw.githubusercontent.com/dojo-agents/agent-starter/main/bootstrap.sh | bash

echo ""
echo "=================================="
echo "  DOJO Agent Starter — Bootstrap"
echo "=================================="
echo ""

# Check prerequisites
echo "Checking prerequisites..."

if ! command -v node &> /dev/null; then
    echo "  Node.js not found. Installing..."
    if command -v brew &> /dev/null; then
        brew install node
    else
        echo "  ERROR: Install Node.js from https://nodejs.org first"
        exit 1
    fi
fi
echo "  Node.js: $(node --version)"

if ! command -v git &> /dev/null; then
    echo "  Git not found. Installing..."
    if command -v brew &> /dev/null; then
        brew install git
    else
        echo "  ERROR: Install Git first"
        exit 1
    fi
fi
echo "  Git: $(git --version)"

if ! command -v claude &> /dev/null; then
    echo "  Claude Code not found. Installing..."
    npm install -g @anthropic-ai/claude-code
fi
echo "  Claude Code: $(claude --version)"

# Clone the setup repo
INSTALL_DIR="$HOME/dojo-agent-starter"
if [ -d "$INSTALL_DIR" ]; then
    echo "  Updating existing install..."
    cd "$INSTALL_DIR" && git pull
else
    echo "  Cloning setup wizard..."
    git clone https://github.com/dojo-agents/agent-starter.git "$INSTALL_DIR"
fi

# Run the wizard
echo ""
echo "Prerequisites ready. Launching setup wizard..."
echo ""
cd "$INSTALL_DIR" && node setup-wizard.js
