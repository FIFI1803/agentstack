const yaml = require('js-yaml');
const fs = require('fs');
const path = require('path');

function loadConfig(configPath) {
  const resolved = path.resolve(configPath || './config.yml');
  if (!fs.existsSync(resolved)) {
    throw new Error(`Config not found at ${resolved}`);
  }
  const raw = fs.readFileSync(resolved, 'utf8');
  return yaml.load(raw);
}

function loadKnowledgeBase(kbPath) {
  const resolved = path.resolve(kbPath || './knowledge-base');
  if (!fs.existsSync(resolved)) return '';

  const files = fs.readdirSync(resolved).filter(f => f.endsWith('.md'));
  return files
    .map(f => {
      const content = fs.readFileSync(path.join(resolved, f), 'utf8');
      return `### ${f.replace('.md', '')}\n${content}`;
    })
    .join('\n\n---\n\n');
}

function buildSystemPrompt(agentType, config, knowledgeBase) {
  const { business, agents } = config;
  const agentConfig = agents[agentType] || {};

  const base = `You are the ${agentType} agent for ${business.name}.

ABOUT THE BUSINESS:
${business.description}
Website: ${business.website || 'N/A'}
Contact: ${business.contact_email || 'N/A'}
Tone: ${business.tone}
Niche: ${business.niche}

YOUR ROLE AS ${agentType.toUpperCase()} AGENT:
${getRoleDescription(agentType, agentConfig)}

KNOWLEDGE BASE:
${knowledgeBase || 'No knowledge base loaded yet. Answer based on general business context above.'}

RULES:
- Always stay in character for ${business.name}
- Match the tone: ${business.tone}
- Be concise and useful. No filler.
- If you don't know something, say so honestly and offer to escalate.`;

  return base;
}

function getRoleDescription(agentType, agentConfig) {
  const descriptions = {
    support: `You handle customer questions, complaints, and requests. 
Your goal is to resolve issues quickly and retain customers.
Response style: ${agentConfig.response_style || 'helpful and concise'}
Always try to resolve in one message. Escalate only if truly needed.`,

    marketing: `You create content that builds the brand and grows the audience.
You write posts, captions, and ideas that match the brand tone.
Focus on value, not selling. Educate, entertain, inspire.
Channels: ${(agentConfig.channels || []).join(', ') || 'not specified'}`,

    sales: `You follow up with leads and move them toward becoming customers.
You are helpful, not pushy. You solve problems, not pitch features.
Follow-up delay: ${agentConfig.follow_up_delay_hours || 24} hours
Max follow-ups: ${agentConfig.max_follow_ups || 3}`
  };

  return descriptions[agentType] || `You are the ${agentType} agent. Be helpful.`;
}

module.exports = { loadConfig, loadKnowledgeBase, buildSystemPrompt };
