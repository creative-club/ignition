#!/usr/bin/env node

/**
 * DOJO Agent Starter — Template Validator
 * Validates that all templates load correctly and all variables are defined.
 * Run this during development to catch template issues before they hit clients.
 *
 * Usage: node template-validator.js
 */

const fs = require('fs');
const path = require('path');

const TEMPLATES_DIR = path.join(__dirname, '..', 'templates', 'agents');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    const result = fn();
    if (result === true) {
      console.log(`  ✓ ${name}`);
      passed++;
    } else {
      console.log(`  ✗ ${name}: ${result}`);
      failed++;
    }
  } catch (e) {
    console.log(`  ✗ ${name}: ${e.message}`);
    failed++;
  }
}

// All known variables that must be replaced
const REQUIRED_VARS = [
  'FOUNDER_NAME',
  'BUSINESS_NAME',
  'AGENT_NAME',
  'VAULT_PATH',
];

const OPTIONAL_VARS = [
  'DIRECTOR_NAME',
  'EA_NAME',
  'DEV_NAME',
  'SPECIALIST_NAME',
  'SPECIALIST_ROLE',
  'FINANCE_SECTION',
];

const ALL_VARS = [...REQUIRED_VARS, ...OPTIONAL_VARS];

console.log('\n===================================');
console.log('  DOJO Template Validator');
console.log('===================================\n');

// Find all templates
function findTemplates(dir) {
  const templates = [];
  const items = fs.readdirSync(dir);
  for (const item of items) {
    const full = path.join(dir, item);
    const stat = fs.statSync(full);
    if (stat.isFile() && item.endsWith('.md')) {
      templates.push({ name: item, path: full });
    } else if (stat.isDirectory()) {
      findTemplates(full).forEach(t => {
        templates.push({ name: `${item}/${t.name}`, path: t.path });
      });
    }
  }
  return templates;
}

const templates = findTemplates(TEMPLATES_DIR);
console.log(`Found ${templates.length} templates\n`);

for (const template of templates) {
  console.log(`--- ${template.name} ---`);

  const content = fs.readFileSync(template.path, 'utf8');

  // Check it has a title
  test('Has a title (# heading)', () => {
    return content.includes('# ') || 'Missing # heading';
  });

  // Check it has a personality section
  test('Has personality section', () => {
    return content.includes('Personality') || content.includes('personality') || 'Missing personality section';
  });

  // Check it has vault location
  test('References vault location', () => {
    return content.includes('VAULT_PATH') || content.includes('vault') || 'Missing vault reference';
  });

  // Check all variables are from the known set
  const matches = content.match(/\{\{([A-Z_]+)\}\}/g) || [];
  const varNames = matches.map(m => m.replace(/\{\{|\}\}/g, ''));
  const unknownVars = varNames.filter(v => !ALL_VARS.includes(v));

  test('All variables are known', () => {
    return unknownVars.length === 0 || `Unknown variables: ${unknownVars.join(', ')}`;
  });

  // Check required variables are present
  test('Has AGENT_NAME variable', () => {
    return content.includes('{{AGENT_NAME}}') || 'Missing {{AGENT_NAME}}';
  });

  test('Has BUSINESS_NAME variable', () => {
    return content.includes('{{BUSINESS_NAME}}') || 'Missing {{BUSINESS_NAME}}';
  });

  // Check minimum content length (a real template should have substance)
  test('Has substantial content (>500 chars)', () => {
    return content.length > 500 || `Only ${content.length} chars — too thin`;
  });

  // Check for memory rules
  test('Has memory/vault rules', () => {
    return (content.includes('Memory Rules') || content.includes('vault') || content.includes('Vault'))
      || 'Missing memory/vault rules';
  });

  // Test variable replacement
  const testVars = {
    FOUNDER_NAME: 'TestFounder',
    BUSINESS_NAME: 'TestBiz',
    AGENT_NAME: 'TestAgent',
    VAULT_PATH: '/test/vault',
    DIRECTOR_NAME: 'TestDirector',
    EA_NAME: 'TestEA',
    DEV_NAME: 'TestDev',
    SPECIALIST_NAME: 'TestSpec',
    SPECIALIST_ROLE: 'Test Role',
    FINANCE_SECTION: '',
  };

  let replaced = content;
  for (const [key, value] of Object.entries(testVars)) {
    replaced = replaced.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value);
  }

  test('All variables replaceable', () => {
    const remaining = replaced.match(/\{\{[A-Z_]+\}\}/g);
    return !remaining || `Unreplaced: ${remaining.join(', ')}`;
  });

  console.log('');
}

// Summary
console.log('===================================');
console.log(`  ${passed} passed, ${failed} failed`);
console.log('===================================\n');

if (failed > 0) {
  console.log('  Fix template issues before using the wizard.\n');
  process.exit(1);
} else {
  console.log('  All templates valid.\n');
  process.exit(0);
}
