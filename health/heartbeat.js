#!/usr/bin/env node

/**
 * HOVAS Health Heartbeat
 * Sends a pulse to the monitoring dashboard every 60 seconds.
 * Checks: process alive, internet up, vault accessible, remote-control running.
 *
 * Usage: node heartbeat.js --client-id=CLIENT_ID --dashboard-url=DASHBOARD_URL
 */

const https = require('https');
const http = require('http');
const fs = require('fs');
const { execSync } = require('child_process');
const path = require('path');

// Parse CLI args
const args = {};
process.argv.slice(2).forEach(arg => {
  const [key, value] = arg.replace('--', '').split('=');
  args[key] = value;
});

const CLIENT_ID = args['client-id'] || 'unknown';
const DASHBOARD_URL = args['dashboard-url'] || 'http://localhost:3500/api/heartbeat';
const VAULT_PATH = args['vault-path'] || '';
const PROJECT_PATH = args['project-path'] || process.cwd();
const INTERVAL = parseInt(args['interval'] || '60') * 1000;

function checkInternet() {
  return new Promise(resolve => {
    const req = https.get('https://api.anthropic.com', { timeout: 5000 }, () => resolve(true));
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

function checkRemoteControl() {
  try {
    const platform = process.platform;
    if (platform === 'win32') {
      const result = execSync('tasklist /FI "IMAGENAME eq claude.exe" /FO CSV', { encoding: 'utf8', timeout: 5000 });
      return result.includes('claude');
    } else {
      const result = execSync('pgrep -f "claude remote-control"', { encoding: 'utf8', timeout: 5000 });
      return result.trim().length > 0;
    }
  } catch {
    return false;
  }
}

function checkVault() {
  if (!VAULT_PATH) return { accessible: false, fileCount: 0 };
  try {
    const exists = fs.existsSync(VAULT_PATH);
    if (!exists) return { accessible: false, fileCount: 0 };
    let count = 0;
    function countFiles(dir) {
      const items = fs.readdirSync(dir);
      for (const item of items) {
        const full = path.join(dir, item);
        const stat = fs.statSync(full);
        if (stat.isFile() && item.endsWith('.md')) count++;
        else if (stat.isDirectory() && !item.startsWith('.')) countFiles(full);
      }
    }
    countFiles(VAULT_PATH);
    return { accessible: true, fileCount: count };
  } catch {
    return { accessible: false, fileCount: 0 };
  }
}

function getLastInteraction() {
  try {
    const logsDir = path.join(VAULT_PATH, 'system');
    if (!fs.existsSync(logsDir)) return null;
    const files = fs.readdirSync(logsDir)
      .filter(f => f.endsWith('.md'))
      .sort()
      .reverse();
    if (files.length === 0) return null;
    const stat = fs.statSync(path.join(logsDir, files[0]));
    return stat.mtime.toISOString();
  } catch {
    return null;
  }
}

async function sendHeartbeat() {
  const internet = await checkInternet();
  const remote = checkRemoteControl();
  const vault = checkVault();
  const lastInteraction = getLastInteraction();

  const payload = JSON.stringify({
    clientId: CLIENT_ID,
    timestamp: new Date().toISOString(),
    status: internet && remote ? 'online' : 'degraded',
    internet,
    remoteControl: remote,
    vault: vault.accessible,
    vaultFileCount: vault.fileCount,
    lastInteraction,
    platform: process.platform,
    uptime: process.uptime(),
  });

  if (!internet) {
    console.log(`[${new Date().toISOString()}] No internet — skipping heartbeat`);
    return;
  }

  const url = new URL(DASHBOARD_URL);
  const options = {
    hostname: url.hostname,
    port: url.port,
    path: url.pathname,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': payload.length,
    },
    timeout: 10000,
  };

  const transport = url.protocol === 'https:' ? https : http;

  const req = transport.request(options, res => {
    console.log(`[${new Date().toISOString()}] Heartbeat sent — status: ${res.statusCode}, remote: ${remote}, vault: ${vault.fileCount} files`);
  });

  req.on('error', err => {
    console.log(`[${new Date().toISOString()}] Heartbeat failed: ${err.message}`);
  });

  req.write(payload);
  req.end();
}

console.log(`Health monitor started for client: ${CLIENT_ID}`);
console.log(`Dashboard: ${DASHBOARD_URL}`);
console.log(`Interval: ${INTERVAL / 1000}s\n`);

sendHeartbeat();
setInterval(sendHeartbeat, INTERVAL);
