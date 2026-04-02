#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function ask(question) {
  return new Promise(resolve => rl.question(question, resolve));
}

function replace(template, vars) {
  let result = template;
  for (const [key, value] of Object.entries(vars)) {
    result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value);
  }
  return result;
}

async function main() {
  console.log('\n===================================');
  console.log('  DOJO AGENT STARTER — Setup Wizard');
  console.log('===================================\n');

  // Core questions
  const founderName = await ask('Founder name: ');
  const businessName = await ask('Business name: ');
  const industry = await ask('Industry (coaching/creative/sales/ecommerce/agency/other): ');
  const projectPath = await ask('Project folder path: ');

  // Agent naming
  console.log('\n--- Agent Names ---');
  console.log('Each agent needs a name. Pick names that feel right for the founder.\n');
  const directorName = await ask('Director/COO agent name: ');
  const eaName = await ask('Executive Assistant agent name: ');
  const devName = await ask('Dev/Security agent name: ');
  const specialistName = await ask('Specialist agent name: ');
  const specialistRole = await ask('Specialist role title (e.g. "Creative Director", "Sales Strategist"): ');

  // Vault
  const vaultPath = await ask(`\nObsidian vault path (default: ${path.join(projectPath, '..', `${businessName} Vault`)}): `)
    || path.join(projectPath, '..', `${businessName} Vault`);

  // Tier
  const tier = await ask('\nTier (1=single assistant $3K / 2=full team $5K): ') || '2';

  // Finance section for EA
  const includeFinance = await ask('Include finance tracking for EA? (y/n): ');

  console.log('\n--- Summary ---');
  console.log(`Founder: ${founderName}`);
  console.log(`Business: ${businessName}`);
  console.log(`Industry: ${industry}`);
  console.log(`Project: ${projectPath}`);
  console.log(`Vault: ${vaultPath}`);
  console.log(`Tier: ${tier === '1' ? 'Single Assistant ($3K)' : 'Full Team ($5K)'}`);
  console.log(`Director: ${directorName}`);
  console.log(`EA: ${eaName}`);
  console.log(`Dev: ${devName}`);
  console.log(`Specialist: ${specialistName} (${specialistRole})`);

  const confirm = await ask('\nProceed? (y/n): ');
  if (confirm.toLowerCase() !== 'y') {
    console.log('Aborted.');
    process.exit(0);
  }

  // Template variables
  const vars = {
    FOUNDER_NAME: founderName,
    BUSINESS_NAME: businessName,
    AGENT_NAME: '', // set per agent
    DIRECTOR_NAME: directorName,
    EA_NAME: eaName,
    DEV_NAME: devName,
    SPECIALIST_NAME: specialistName,
    SPECIALIST_ROLE: specialistRole,
    VAULT_PATH: vaultPath,
    FINANCE_SECTION: includeFinance.toLowerCase() === 'y' ? `### Finance Tracking
- Track revenue streams — retainers, projects, new client income
- Monitor overdue invoices and payment status
- Flag revenue gaps and at-risk retainers
- Generate monthly financial summaries
- Model cashflow projections` : '',
  };

  const templateDir = path.join(__dirname, 'templates');

  // Create agent folders
  console.log('\n--- Creating agent structure ---');

  const agents = tier === '1'
    ? [{ name: eaName, slug: 'assistant', template: 'base-single-assistant.md' }]
    : [
        { name: directorName, slug: directorName.toLowerCase(), template: 'base-director.md' },
        { name: eaName, slug: eaName.toLowerCase(), template: 'base-ea.md' },
        { name: devName, slug: devName.toLowerCase(), template: 'base-dev.md' },
        { name: specialistName, slug: specialistName.toLowerCase(), template: getSpecialistTemplate(industry) },
      ];

  const agentsDir = path.join(projectPath, 'agents');
  fs.mkdirSync(agentsDir, { recursive: true });
  fs.mkdirSync(path.join(agentsDir, 'shared'), { recursive: true });

  for (const agent of agents) {
    const agentDir = path.join(agentsDir, agent.slug);
    fs.mkdirSync(agentDir, { recursive: true });

    vars.AGENT_NAME = agent.name;
    const templatePath = agent.template.includes('/')
      ? path.join(templateDir, 'agents', agent.template)
      : path.join(templateDir, 'agents', agent.template);

    const template = fs.readFileSync(templatePath, 'utf8');
    const content = replace(template, vars);

    fs.writeFileSync(path.join(agentDir, 'CLAUDE.md'), content);
    console.log(`  Created: agents/${agent.slug}/CLAUDE.md`);
  }

  // Shared config
  const sharedConfig = generateSharedConfig(agents, vars, tier);
  fs.writeFileSync(path.join(agentsDir, 'shared', 'config.md'), sharedConfig);
  console.log('  Created: agents/shared/config.md');

  // Root CLAUDE.md
  const claudeMd = generateRootClaudeMd(agents, vars, tier);
  fs.writeFileSync(path.join(projectPath, 'CLAUDE.md'), claudeMd);
  console.log('  Created: CLAUDE.md');

  // AGENTS.md
  const agentsMd = generateAgentsMd(agents, vars, tier);
  fs.writeFileSync(path.join(projectPath, 'AGENTS.md'), agentsMd);
  console.log('  Created: AGENTS.md');

  // Vault structure
  console.log('\n--- Creating Obsidian vault ---');
  createVault(vaultPath, vars);

  // Onboarding playbook
  console.log('\n--- Creating onboarding playbook ---');
  const playbook = generateOnboardingPlaybook(vars, tier);
  fs.writeFileSync(path.join(vaultPath, 'ONBOARDING.md'), playbook);
  console.log('  Created: ONBOARDING.md');

  console.log('\n===================================');
  console.log('  Setup complete!');
  console.log('===================================');
  console.log(`\nNext steps:`);
  console.log(`1. Run persistence setup: node persistence/setup-persistence.js`);
  console.log(`2. Run test suite: node tests/test-suite.js`);
  console.log(`3. Open Claude Code in ${projectPath} and test`);
  console.log(`4. Set up remote control: claude remote-control --spawn=same-dir`);

  rl.close();
}

function getSpecialistTemplate(industry) {
  const map = {
    'coaching': 'specialists/coaching.md',
    'creative': 'specialists/creative.md',
    'sales': 'specialists/sales.md',
    'ecommerce': 'specialists/ecommerce.md',
    'agency': 'specialists/operations.md',
    'hr': 'specialists/hr.md',
    'operations': 'specialists/operations.md',
    'professional': 'specialists/coaching.md',
  };
  return map[industry.toLowerCase()] || 'specialists/coaching.md';
}

function generateSharedConfig(agents, vars, tier) {
  const rows = agents.map(a => `| ${a.name} | agents/${a.slug}/ | ${a.template.replace('base-', '').replace('.md', '').replace('specialists/', '')} |`).join('\n');

  return `# ${vars.BUSINESS_NAME} — Agent System Configuration

## Agent Registry

| Agent | Folder | Role |
|-------|--------|------|
${rows}

## Routing Rules
${tier === '1'
  ? `All tasks go directly to ${vars.EA_NAME} — single assistant mode.`
  : `All tasks from ${vars.FOUNDER_NAME} go through ${vars.DIRECTOR_NAME} unless:
- ${vars.FOUNDER_NAME} explicitly addresses an agent by name
- Technical/security issues go directly to ${vars.DEV_NAME}`}

## Escalation Rules

Escalate to ${vars.FOUNDER_NAME}:
- Sensitive client situations
- Financial decisions above threshold
- Security incidents
- Anything requiring human judgement

Do NOT escalate:
- Routine task completions
- Status updates
- Successful builds

## Git Rules
- Commit after completing meaningful work
- Stage only files you changed — never git add -A
- Write clear commit messages: feat:, fix:, docs:, chore:
- Push to remote after every commit
- Never commit .env files, API keys, or credentials

## Vault Path
${vars.VAULT_PATH}
`;
}

function generateRootClaudeMd(agents, vars, tier) {
  if (tier === '1') {
    return `## Agent System

You are ${vars.EA_NAME}, the AI assistant for ${vars.FOUNDER_NAME} at ${vars.BUSINESS_NAME}. Read your full configuration from agents/assistant/CLAUDE.md.

### Identity Rules
1. ALWAYS start your response with [${vars.EA_NAME}]
2. Stay in character — you have a distinct personality defined in your CLAUDE.md
3. Save important information to the Obsidian vault after every meaningful interaction
4. Read vault/founder/profile.md at the start of every session for context

### Obsidian Vault
Long-term memory at ${vars.VAULT_PATH}
`;
  }

  const agentLines = agents.map(a =>
    `- "${a.name}" or ${a.template.includes('director') ? 'general/routing/status' : a.template.includes('ea') ? 'calendar/email/tasks/meetings' : a.template.includes('dev') ? 'bugs/technical/security/code' : 'industry-specific questions'} = ${a.name}`
  ).join('\n');

  return `## Agent System

You are the ${vars.BUSINESS_NAME} AI team. When ${vars.FOUNDER_NAME} talks to you, follow these rules:

### Identity Rules
1. When ${vars.FOUNDER_NAME} addresses an agent by name, become that agent. Read their CLAUDE.md from agents/{name}/CLAUDE.md
2. When ${vars.FOUNDER_NAME} gives a general instruction, route as ${vars.DIRECTOR_NAME} and state which agent you are assigning the work to
3. ALWAYS start your response with the agent name in brackets: [${vars.DIRECTOR_NAME}], [${vars.EA_NAME}], [${vars.DEV_NAME}], [${vars.SPECIALIST_NAME}]
4. If a task needs multiple agents, ${vars.DIRECTOR_NAME} coordinates and labels each section
5. Never respond without an agent tag. ${vars.FOUNDER_NAME} must always know who is speaking.
6. Stay in character. Each agent has a distinct personality defined in their CLAUDE.md.

### Quick Reference
${agentLines}
- General/unclear/multi-agent = ${vars.DIRECTOR_NAME} (Director)

### Obsidian Vault
Long-term memory at ${vars.VAULT_PATH}
Write important information to the vault after every meaningful interaction.
Read vault/founder/profile.md at the start of every session for context on ${vars.FOUNDER_NAME}.
`;
}

function generateAgentsMd(agents, vars, tier) {
  const rows = agents.map(a =>
    `| ${a.name} | agents/${a.slug}/ | ${a.template.replace('base-', '').replace('.md', '').replace('specialists/', '')} |`
  ).join('\n');

  return `# ${vars.BUSINESS_NAME} Agent System

## Agents

| Agent | Folder | Role |
|-------|--------|------|
${rows}

## Routing
${tier === '1'
  ? `Single assistant mode — all tasks go to ${vars.EA_NAME}.`
  : `All tasks route through ${vars.DIRECTOR_NAME} unless ${vars.FOUNDER_NAME} addresses an agent by name.`}

## Vault
${vars.VAULT_PATH}
`;
}

function createVault(vaultPath, vars) {
  const folders = [
    'founder',
    'founder/pulse',
    'founder/insights',
    'founder/decisions',
    'meetings',
    'tasks',
    'research',
    'knowledge',
    'knowledge/tools',
    'knowledge/processes',
    'knowledge/contacts',
    'knowledge/industry',
    'system',
    'system/security',
    'templates',
  ];

  for (const folder of folders) {
    fs.mkdirSync(path.join(vaultPath, folder), { recursive: true });
    console.log(`  Created: ${folder}/`);
  }

  // Founder profile template
  const profile = `---
name: ${vars.FOUNDER_NAME}
business: ${vars.BUSINESS_NAME}
updated: ${new Date().toISOString().split('T')[0]}
---

# ${vars.FOUNDER_NAME} — Founder Profile

## Business
- Name: ${vars.BUSINESS_NAME}
- Industry: (to be filled)
- Stage: (to be filled)

## Communication Preferences
- (agents will learn and update this)

## Decision Patterns
- (agents will learn and update this)

## Current Priorities
- (updated weekly via pulse check-ins)

## Key Relationships
- (agents will build this over time)

## Schedule Patterns
- (agents will learn and update this)
`;
  fs.writeFileSync(path.join(vaultPath, 'founder', 'profile.md'), profile);
  console.log('  Created: founder/profile.md');

  // Vault standards
  const standards = `# Vault Standards

## File Naming
All files: YYYY-MM-DD-description.md (hyphens, no spaces)

## Save Triggers
Agents save to the vault when:
- A meeting is prepped or debriefed
- A decision is made
- Research is completed
- A security audit is run
- A pattern or preference is noticed
- An error or incident occurs

## Every Save Includes
- Date at the top
- Which agent wrote it
- Context (why this was saved)
- Key facts or decisions
- Next steps if applicable

## Quality Gates
Before any work goes live:
1. Building agent marks as READY
2. Director reviews for completeness
3. Dev reviews for security (if it touches data/access)
`;
  fs.writeFileSync(path.join(vaultPath, 'VAULT-STANDARDS.md'), standards);
  console.log('  Created: VAULT-STANDARDS.md');
}

function generateOnboardingPlaybook(vars, tier) {
  const agentName = tier === '1' ? vars.EA_NAME : 'your team';
  return `# Your First Week with ${agentName}

Welcome to your AI ${tier === '1' ? 'assistant' : 'team'}. Here are 7 simple tasks — one per day — that will show you exactly what ${tier === '1' ? 'your assistant' : 'your agents'} can do.

## Day 1: Your Calendar
\`What is on my calendar tomorrow? Is there anything I should prepare for?\`
*Shows you: ${tier === '1' ? 'your assistant' : 'the EA'} can see your schedule and think ahead*

## Day 2: Email Triage
\`I just got a bunch of emails. Which ones actually need my attention today?\`
*Shows you: ${tier === '1' ? 'your assistant' : 'the EA'} can filter noise and prioritise*

## Day 3: Meeting Prep
\`I have a call with [name] at [time]. What should I know going in?\`
*Shows you: ${tier === '1' ? 'your assistant' : 'the EA'} researches and builds briefs*

## Day 4: Post-Meeting Debrief
\`Just finished my call with [name]. Here is what happened: [summary]. Capture this.\`
*Shows you: everything gets saved to the vault and nothing is lost*

## Day 5: Thinking Partner
\`I am stuck on a decision about [topic]. Help me think through it.\`
*Shows you: ${tier === '1' ? 'your assistant is' : 'your agents are'} strategic, not just task-doers*

## Day 6: Research
\`Research [topic] and give me the key things I need to know.\`
*Shows you: deep research on any subject, delivered as actionable briefs*

## Day 7: Reflection
\`What have you learned about me this week? What patterns do you see?\`
*Shows you: the system is watching, learning, and getting smarter. This is the magic moment.*

---

After this week, you will know exactly how to work with ${tier === '1' ? 'your assistant' : 'your team'}. From here, just talk to ${tier === '1' ? 'them' : 'any agent by name'} whenever you need something. The more you use it, the smarter it gets.
`;
}

main().catch(console.error);
