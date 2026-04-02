#!/usr/bin/env node

/**
 * DOJO Agent Starter — Security Scanner
 * Scans ALL generated files for credentials, secrets, and security risks.
 * Run this before EVERY handoff. Zero tolerance for failures.
 *
 * Usage: node security-scan.js --project-path=PATH --vault-path=PATH
 */

const fs = require('fs');
const path = require('path');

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
const findings = [];

// Patterns that should NEVER appear in any file
const DANGEROUS_PATTERNS = [
  { pattern: /sk-[a-zA-Z0-9]{20,}/, name: 'Anthropic API key' },
  { pattern: /sk_live_[a-zA-Z0-9]+/, name: 'Stripe live key' },
  { pattern: /sk_test_[a-zA-Z0-9]+/, name: 'Stripe test key' },
  { pattern: /ghp_[a-zA-Z0-9]{36}/, name: 'GitHub personal access token' },
  { pattern: /gho_[a-zA-Z0-9]{36}/, name: 'GitHub OAuth token' },
  { pattern: /xoxb-[0-9]+-[a-zA-Z0-9]+/, name: 'Slack bot token' },
  { pattern: /xoxp-[0-9]+-[a-zA-Z0-9]+/, name: 'Slack user token' },
  { pattern: /eyJhbGciOi[a-zA-Z0-9_-]+\.eyJ/, name: 'JWT token' },
  { pattern: /AKIA[0-9A-Z]{16}/, name: 'AWS access key' },
  { pattern: /password\s*[:=]\s*["'][^"']+["']/i, name: 'Hardcoded password' },
  { pattern: /secret\s*[:=]\s*["'][^"']+["']/i, name: 'Hardcoded secret' },
  { pattern: /private_key\s*[:=]\s*["'][^"']+["']/i, name: 'Private key' },
];

// Files that should NEVER be in the project
const FORBIDDEN_FILES = [
  '.env',
  '.env.local',
  '.env.production',
  'credentials.json',
  'service-account.json',
  'id_rsa',
  'id_ed25519',
];

// Scan a directory recursively for markdown and config files
function scanDir(dir, label) {
  if (!fs.existsSync(dir)) return;

  const files = [];
  function walk(d) {
    const items = fs.readdirSync(d);
    for (const item of items) {
      if (item.startsWith('.') && item !== '.env' && item !== '.env.local') continue;
      if (item === 'node_modules') continue;
      const full = path.join(d, item);
      const stat = fs.statSync(full);
      if (stat.isFile()) files.push(full);
      else if (stat.isDirectory()) walk(full);
    }
  }
  walk(dir);

  for (const file of files) {
    const relativePath = file.replace(dir, label);
    const ext = path.extname(file).toLowerCase();

    // Check forbidden files
    const basename = path.basename(file);
    if (FORBIDDEN_FILES.includes(basename)) {
      findings.push({
        severity: 'CRITICAL',
        file: relativePath,
        issue: `Forbidden file found: ${basename}`,
      });
      failed++;
      continue;
    }

    // Only scan text files
    const textExts = ['.md', '.js', '.ts', '.json', '.yml', '.yaml', '.toml', '.txt', '.ps1', '.sh', '.bat', '.vbs', '.cfg', '.conf', '.ini'];
    if (!textExts.includes(ext)) continue;

    try {
      const content = fs.readFileSync(file, 'utf8');

      for (const { pattern, name } of DANGEROUS_PATTERNS) {
        if (pattern.test(content)) {
          findings.push({
            severity: 'CRITICAL',
            file: relativePath,
            issue: `Found ${name}`,
          });
          failed++;
        }
      }
    } catch (e) {
      // Skip binary or unreadable files
    }
  }
}

console.log('\n===================================');
console.log('  DOJO Security Scanner');
console.log('===================================\n');

// Scan project
console.log('Scanning project files...');
scanDir(PROJECT_PATH, 'project/');

// Scan vault
if (VAULT_PATH && fs.existsSync(VAULT_PATH)) {
  console.log('Scanning vault files...');
  scanDir(VAULT_PATH, 'vault/');
}

// Check .gitignore
console.log('Checking .gitignore...');
const gitignorePath = path.join(PROJECT_PATH, '.gitignore');
if (fs.existsSync(gitignorePath)) {
  const gitignore = fs.readFileSync(gitignorePath, 'utf8');
  const requiredEntries = ['.env', '.env.local', '.env.production'];
  for (const entry of requiredEntries) {
    if (!gitignore.includes(entry)) {
      findings.push({
        severity: 'WARNING',
        file: '.gitignore',
        issue: `Missing entry: ${entry}`,
      });
    }
  }
} else {
  findings.push({
    severity: 'WARNING',
    file: '.gitignore',
    issue: 'No .gitignore file found',
  });
}

// Check unreplaced template variables
console.log('Checking for unreplaced template variables...');
function checkUnreplaced(dir, label) {
  if (!fs.existsSync(dir)) return;
  const agentsDir = path.join(dir, 'agents');
  if (!fs.existsSync(agentsDir)) return;

  function walk(d) {
    const items = fs.readdirSync(d);
    for (const item of items) {
      const full = path.join(d, item);
      const stat = fs.statSync(full);
      if (stat.isFile() && item.endsWith('.md')) {
        const content = fs.readFileSync(full, 'utf8');
        const matches = content.match(/\{\{[A-Z_]+\}\}/g);
        if (matches) {
          findings.push({
            severity: 'CRITICAL',
            file: full.replace(dir, label),
            issue: `Unreplaced template variables: ${[...new Set(matches)].join(', ')}`,
          });
          failed++;
        }
      } else if (stat.isDirectory()) {
        walk(full);
      }
    }
  }
  walk(agentsDir);
}
checkUnreplaced(PROJECT_PATH, 'project/');

// Results
console.log('');

if (findings.length === 0) {
  console.log('  ✅ No security issues found\n');
  passed = 1;
} else {
  const critical = findings.filter(f => f.severity === 'CRITICAL');
  const warnings = findings.filter(f => f.severity === 'WARNING');

  if (critical.length > 0) {
    console.log('  🚨 CRITICAL ISSUES (must fix before handoff):\n');
    critical.forEach(f => {
      console.log(`    ✗ ${f.file}: ${f.issue}`);
    });
    console.log('');
  }

  if (warnings.length > 0) {
    console.log('  ⚠️  WARNINGS:\n');
    warnings.forEach(f => {
      console.log(`    ! ${f.file}: ${f.issue}`);
    });
    console.log('');
  }

  console.log(`  ${critical.length} critical, ${warnings.length} warnings\n`);
}

if (failed > 0) {
  console.log('  🚨 DO NOT HAND OFF UNTIL ALL CRITICAL ISSUES ARE RESOLVED\n');
  process.exit(1);
} else {
  console.log('  ✅ Security scan passed — safe to hand off\n');
  process.exit(0);
}
