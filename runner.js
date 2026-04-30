require('dotenv').config();
const { loadConfig } = require('./shared/config-loader');

const config = loadConfig(process.env.CONFIG_PATH || './config.yml');
const agentType = process.env.AGENT_TYPE;

console.log(`\n🤖 AgentStack starting...`);
console.log(`📦 Business: ${config.business.name}`);
console.log(`🎯 Agent: ${agentType || 'all'}\n`);

if (agentType) {
  // Docker mode: start single agent
  require(`./agents/${agentType}/index.js`);
} else {
  // Local mode: start all enabled agents
  const { agents } = config;

  if (agents.support?.enabled) {
    process.env.PORT = agents.support.port || 3001;
    require('./agents/support/index.js');
  }

  if (agents.marketing?.enabled) {
    process.env.PORT = agents.marketing.port || 3002;
    require('./agents/marketing/index.js');
  }

  if (agents.sales?.enabled) {
    process.env.PORT = agents.sales.port || 3003;
    require('./agents/sales/index.js');
  }

  if (agents.build?.enabled) {
    process.env.PORT = agents.build.port || 3004;
    require('./agents/build/index.js');
  }
}
