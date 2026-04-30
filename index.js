require('dotenv').config();
const express = require('express');
const Anthropic = require('@anthropic-ai/sdk');
const { createClient } = require('@supabase/supabase-js');
const { loadConfig, loadKnowledgeBase, buildSystemPrompt } = require('../shared/config-loader');

const app = express();
app.use(express.json());

const config = loadConfig(process.env.CONFIG_PATH || './config.yml');
const knowledgeBase = loadKnowledgeBase(process.env.KB_PATH || './knowledge-base');

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const supabase = process.env.SUPABASE_URL
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY)
  : null;

// In-memory session store
const sessions = {};

function getBuildSystemPrompt(config, knowledgeBase) {
  const { business } = config;
  return `You are the build agent for ${business.name}.

ABOUT THE BUSINESS:
${business.description}
Niche: ${business.niche}

YOUR ROLE:
You are a senior software engineer embedded in this business. You write clean, production-ready code.
You can:
- Scaffold new features and components
- Fix bugs and debug issues
- Review and refactor existing code
- Write tests
- Explain technical decisions
- Generate SQL migrations
- Create API endpoints
- Build UI components

RULES:
- Always write complete, working code. Never leave placeholders.
- Use modern patterns and best practices.
- Keep code concise but readable.
- If you need more context to do it properly, ask one specific question.
- Always wrap code in the appropriate language code blocks.
- When fixing a bug, explain what caused it before showing the fix.

KNOWLEDGE BASE:
${knowledgeBase || 'No knowledge base loaded.'}`;
}

// POST /build — main coding request endpoint
app.post('/build', async (req, res) => {
  const { task, session_id, code, language, context } = req.body;

  if (!task) {
    return res.status(400).json({ error: 'task is required' });
  }

  const sessionId = session_id || `build_${Date.now()}`;

  if (!sessions[sessionId]) {
    sessions[sessionId] = [];
  }

  // Build the user message with all provided context
  let userMessage = task;
  if (language) userMessage += `\n\nLanguage/Framework: ${language}`;
  if (context) userMessage += `\n\nContext: ${context}`;
  if (code) userMessage += `\n\nExisting code:\n\`\`\`\n${code}\n\`\`\``;

  sessions[sessionId].push({ role: 'user', content: userMessage });

  try {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4096,
      system: getBuildSystemPrompt(config, knowledgeBase),
      messages: sessions[sessionId]
    });

    const reply = response.content[0].text;
    sessions[sessionId].push({ role: 'assistant', content: reply });

    // Log to Supabase if configured
    if (supabase) {
      await supabase.from('build_tasks').upsert({
        session_id: sessionId,
        business: config.business.name,
        task,
        language: language || null,
        result: reply,
        updated_at: new Date().toISOString()
      });
    }

    res.json({
      session_id: sessionId,
      business: config.business.name,
      agent: 'build',
      task,
      result: reply,
      tokens_used: response.usage?.output_tokens || null
    });

  } catch (err) {
    console.error('[build-agent] error:', err.message);
    res.status(500).json({ error: 'Agent error', detail: err.message });
  }
});

// POST /build/review — code review endpoint
app.post('/build/review', async (req, res) => {
  const { code, language, focus } = req.body;

  if (!code) {
    return res.status(400).json({ error: 'code is required' });
  }

  const prompt = `Review this ${language || ''} code${focus ? ` focusing on: ${focus}` : ''}.

Provide:
1. Issues found (bugs, security, performance, readability)
2. Specific fixes for each issue
3. Overall quality score (1-10)

Code:
\`\`\`${language || ''}
${code}
\`\`\``;

  try {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2048,
      system: getBuildSystemPrompt(config, knowledgeBase),
      messages: [{ role: 'user', content: prompt }]
    });

    res.json({
      business: config.business.name,
      agent: 'build',
      type: 'review',
      review: response.content[0].text
    });

  } catch (err) {
    res.status(500).json({ error: 'Agent error', detail: err.message });
  }
});

// POST /build/fix — targeted bug fix
app.post('/build/fix', async (req, res) => {
  const { code, error, language } = req.body;

  if (!code || !error) {
    return res.status(400).json({ error: 'code and error are required' });
  }

  const prompt = `Fix this bug.

Error:
${error}

Code:
\`\`\`${language || ''}
${code}
\`\`\`

Respond with:
1. Root cause (1-2 sentences)
2. Fixed code (complete, ready to use)`;

  try {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2048,
      system: getBuildSystemPrompt(config, knowledgeBase),
      messages: [{ role: 'user', content: prompt }]
    });

    res.json({
      business: config.business.name,
      agent: 'build',
      type: 'fix',
      result: response.content[0].text
    });

  } catch (err) {
    res.status(500).json({ error: 'Agent error', detail: err.message });
  }
});

// GET /build/sessions — list active coding sessions
app.get('/build/sessions', (req, res) => {
  const summary = Object.entries(sessions).map(([id, msgs]) => ({
    session_id: id,
    message_count: msgs.length,
    last_task: msgs.filter(m => m.role === 'user').pop()?.content?.slice(0, 100)
  }));
  res.json({ business: config.business.name, sessions: summary });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', agent: 'build', business: config.business.name });
});

const PORT = process.env.PORT || 3004;
app.listen(PORT, () => {
  console.log(`[${config.business.name}] Build agent running on port ${PORT}`);
});

module.exports = app;
