#!/usr/bin/env node
const { Command } = require('commander');
const chalk = require('chalk');
const fs = require('fs-extra');
const path = require('path');
const { execSync } = require('child_process');

const program = new Command();

const TEMPLATE_DIR = path.join(__dirname, '../templates');
const STACKS_DIR = path.join(process.cwd(), 'stacks');

program
  .name('agentstack')
  .description('Universal AI agent deployment framework')
  .version('1.0.0');

// ─── INIT ───────────────────────────────────────────────
program
  .command('init <business-name>')
  .description('Scaffold a new business agent stack')
  .action((businessName) => {
    const slug = businessName.toLowerCase().replace(/\s+/g, '-');
    const stackDir = path.join(STACKS_DIR, slug);

    if (fs.existsSync(stackDir)) {
      console.log(chalk.red(`Stack "${slug}" already exists at ${stackDir}`));
      process.exit(1);
    }

    console.log(chalk.cyan(`\n🚀 Initializing agent stack for: ${businessName}\n`));

    // Create stack folder structure
    fs.mkdirpSync(path.join(stackDir, 'knowledge-base'));

    // Copy config template
    fs.copySync(
      path.join(TEMPLATE_DIR, 'config.yml'),
      path.join(stackDir, 'config.yml')
    );

    // Copy docker-compose template
    fs.copySync(
      path.join(TEMPLATE_DIR, 'docker-compose.yml'),
      path.join(stackDir, 'docker-compose.yml')
    );

    // Create .env template
    const envContent = `BUSINESS_NAME=${slug}
ANTHROPIC_API_KEY=
SUPABASE_URL=
SUPABASE_KEY=
SUPPORT_PORT=3001
MARKETING_PORT=3002
SALES_PORT=3003
`;
    fs.writeFileSync(path.join(stackDir, '.env'), envContent);

    // Create sample knowledge base file
    const kbContent = `# ${businessName} — Knowledge Base

## What We Do
[Describe your product/service here]

## FAQs
**Q: How does it work?**
A: [Your answer]

**Q: What does it cost?**
A: [Your pricing]

**Q: How do I get started?**
A: [Onboarding steps]

## Contact
[Support email / links]
`;
    fs.writeFileSync(path.join(stackDir, 'knowledge-base', 'main.md'), kbContent);

    console.log(chalk.green(`✅ Stack created at: stacks/${slug}/\n`));
    console.log(chalk.yellow('Next steps:'));
    console.log(`  1. Edit ${chalk.bold(`stacks/${slug}/config.yml`)} — fill in your business details`);
    console.log(`  2. Edit ${chalk.bold(`stacks/${slug}/.env`)} — add your API keys`);
    console.log(`  3. Edit ${chalk.bold(`stacks/${slug}/knowledge-base/main.md`)} — add your business knowledge`);
    console.log(`  4. Run ${chalk.bold(`agentstack deploy ${slug}`)}\n`);
  });

// ─── DEPLOY ─────────────────────────────────────────────
program
  .command('deploy <business-name>')
  .description('Deploy agent stack for a business')
  .option('--local', 'Run locally without Docker')
  .action((businessName, options) => {
    const slug = businessName.toLowerCase().replace(/\s+/g, '-');
    const stackDir = path.join(STACKS_DIR, slug);

    if (!fs.existsSync(stackDir)) {
      console.log(chalk.red(`Stack "${slug}" not found. Run: agentstack init ${slug}`));
      process.exit(1);
    }

    console.log(chalk.cyan(`\n🐳 Deploying agent stack: ${slug}\n`));

    if (options.local) {
      console.log(chalk.yellow('Running in local mode (no Docker)...\n'));
      process.chdir(stackDir);
      const rootDir = path.join(__dirname, '..');
      execSync(`CONFIG_PATH=./config.yml node ${path.join(rootDir, 'agents/runner.js')}`, {
        stdio: 'inherit',
        env: {
          ...process.env,
          CONFIG_PATH: './config.yml',
          KB_PATH: './knowledge-base'
        }
      });
    } else {
      process.chdir(stackDir);
      try {
        execSync('docker compose up -d --build', { stdio: 'inherit' });
        console.log(chalk.green(`\n✅ ${slug} agent stack deployed!\n`));
        console.log('Endpoints:');
        console.log(`  Support:   http://localhost:3001/support`);
        console.log(`  Marketing: http://localhost:3002/marketing/generate`);
        console.log(`  Sales:     http://localhost:3003/sales/lead`);
        console.log(`\nDashboard: http://localhost:4000\n`);
      } catch (err) {
        console.log(chalk.red('\nDocker deploy failed. Try: agentstack deploy --local'));
      }
    }
  });

// ─── STATUS ─────────────────────────────────────────────
program
  .command('status')
  .description('Show all deployed stacks')
  .action(() => {
    if (!fs.existsSync(STACKS_DIR)) {
      console.log(chalk.yellow('\nNo stacks found. Run: agentstack init <business-name>\n'));
      return;
    }

    const stacks = fs.readdirSync(STACKS_DIR).filter(f =>
      fs.statSync(path.join(STACKS_DIR, f)).isDirectory()
    );

    if (stacks.length === 0) {
      console.log(chalk.yellow('\nNo stacks found.\n'));
      return;
    }

    console.log(chalk.cyan('\n📦 Deployed Stacks:\n'));
    stacks.forEach(stack => {
      console.log(`  ${chalk.green('●')} ${stack}`);
    });
    console.log('');
  });

// ─── STOP ────────────────────────────────────────────────
program
  .command('stop <business-name>')
  .description('Stop a running agent stack')
  .action((businessName) => {
    const slug = businessName.toLowerCase().replace(/\s+/g, '-');
    const stackDir = path.join(STACKS_DIR, slug);

    if (!fs.existsSync(stackDir)) {
      console.log(chalk.red(`Stack "${slug}" not found.`));
      process.exit(1);
    }

    process.chdir(stackDir);
    execSync('docker compose down', { stdio: 'inherit' });
    console.log(chalk.green(`\n✅ ${slug} stopped.\n`));
  });

program.parse();
