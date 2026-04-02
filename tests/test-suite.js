#!/usr/bin/env node

/**
 * DOJO Agent Starter — Pre-Handoff Test Suite
 * Run this before handing off to the client. Every check must pass.
 *
 * Usage: node test-suite.js --project-path=PATH --vault-path=PATH
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const args = {};
process.argv.slice(2).forEach(arg => {
  const [key, value] = arg.replace('--', '').split('=');
  args[key] = value;
});

const PROJECT_PATH = args['project-path'] || process.cwd();
const VAULT_PATH = args['vault-path'] || '';

let passed = 0;
let failed = 0;
const results = [];

function test(name, fn) {
  try {
    const result = fn();
    if (result) {
      results.push({ name, status: 'PASS' });
      passed++;
    } else {
      results.push({ name, status: 'FAIL' });
      failed++;
    }
  } catch (e) {
    results.push({ name, status: 'FAIL', error: e.message });
    failed++;
  }
}

console.log('\n===================================');
console.log('  DOJO Agent Starter — Test Suite');
console.log('===================================\n');

// --- Agent Structure ---
test('CLAUDE.md exists in project root', () => {
  return fs.existsSync(path.join(PROJECT_PATH, 'CLAUDE.md'));
});

test('AGENTS.md exists in project root', () => {
  return fs.existsSync(path.join(PROJECT_PATH, 'AGENTS.md'));
});

test('agents/ directory exists', () => {
  return fs.existsSync(path.join(PROJECT_PATH, 'agents'));
});

test('agents/shared/config.md exists', () => {
  return fs.existsSync(path.join(PROJECT_PATH, 'agents', 'shared', 'config.md'));
});

test('At least one agent has a CLAUDE.md', () => {
  const agentsDir = path.join(PROJECT_PATH, 'agents');
  const dirs = fs.readdirSync(agentsDir).filter(d =>
    d !== 'shared' && fs.statSync(path.join(agentsDir, d)).isDirectory()
  );
  return dirs.some(d => fs.existsSync(path.join(agentsDir, d, 'CLAUDE.md')));
});

test('CLAUDE.md contains agent routing rules', () => {
  const content = fs.readFileSync(path.join(PROJECT_PATH, 'CLAUDE.md'), 'utf8');
  return content.includes('Agent') && (content.includes('[') || content.includes('Identity'));
});

// --- Vault ---
if (VAULT_PATH) {
  test('Obsidian vault directory exists', () => {
    return fs.existsSync(VAULT_PATH);
  });

  test('Vault has founder/profile.md', () => {
    return fs.existsSync(path.join(VAULT_PATH, 'founder', 'profile.md'));
  });

  test('Vault has VAULT-STANDARDS.md', () => {
    return fs.existsSync(path.join(VAULT_PATH, 'VAULT-STANDARDS.md'));
  });

  test('Vault has required folders', () => {
    const required = ['founder', 'meetings', 'tasks', 'research', 'knowledge', 'system'];
    return required.every(f => fs.existsSync(path.join(VAULT_PATH, f)));
  });

  test('Vault has onboarding playbook', () => {
    return fs.existsSync(path.join(VAULT_PATH, 'ONBOARDING.md'));
  });
}

// --- Tools ---
test('Node.js is installed', () => {
  const version = execSync('node --version', { encoding: 'utf8', timeout: 5000 }).trim();
  return version.startsWith('v');
});

test('Git is installed', () => {
  const version = execSync('git --version', { encoding: 'utf8', timeout: 5000 }).trim();
  return version.includes('git version');
});

test('Claude Code CLI is installed', () => {
  const version = execSync('claude --version', { encoding: 'utf8', timeout: 5000 }).trim();
  return version.includes('Claude Code');
});

// --- Git ---
test('Project is a git repository', () => {
  return fs.existsSync(path.join(PROJECT_PATH, '.git'));
});

test('No .env files are tracked by git', () => {
  try {
    const tracked = execSync(`cd "${PROJECT_PATH}" && git ls-files`, { encoding: 'utf8', timeout: 5000 });
    return !tracked.includes('.env');
  } catch {
    return true;
  }
});

// --- Security ---
test('No API keys in CLAUDE.md', () => {
  const content = fs.readFileSync(path.join(PROJECT_PATH, 'CLAUDE.md'), 'utf8');
  const patterns = ['sk-', 'api_key', 'secret', 'password', 'token='];
  return !patterns.some(p => content.toLowerCase().includes(p));
});

test('No API keys in agent CLAUDE.md files', () => {
  const agentsDir = path.join(PROJECT_PATH, 'agents');
  const dirs = fs.readdirSync(agentsDir).filter(d =>
    fs.statSync(path.join(agentsDir, d)).isDirectory()
  );
  const patterns = ['sk-', 'api_key', 'secret', 'password', 'token='];
  for (const dir of dirs) {
    const claudeMd = path.join(agentsDir, dir, 'CLAUDE.md');
    if (fs.existsSync(claudeMd)) {
      const content = fs.readFileSync(claudeMd, 'utf8');
      if (patterns.some(p => content.toLowerCase().includes(p))) return false;
    }
  }
  return true;
});

// --- Results ---
console.log('');
for (const r of results) {
  const icon = r.status === 'PASS' ? '✓' : '✗';
  const color = r.status === 'PASS' ? '\x1b[32m' : '\x1b[31m';
  console.log(`  ${color}${icon}\x1b[0m ${r.name}${r.error ? ` (${r.error})` : ''}`);
}

console.log(`\n  ${passed} passed, ${failed} failed\n`);

if (failed > 0) {
  console.log('  ⚠️  FIX ALL FAILURES BEFORE HANDOFF\n');
  process.exit(1);
} else {
  console.log('  ✅ All checks passed — ready for handoff\n');
  process.exit(0);
}
