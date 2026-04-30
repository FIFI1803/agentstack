require('dotenv').config();
const express = require('express');
const Anthropic = require('@anthropic-ai/sdk');
const { createClient } = require('@supabase/supabase-js');
const { loadConfig, loadKnowledgeBase, buildSystemPrompt } = require('../shared/config-loader');

const app = express();
app.use(express.json());

const config = loadConfig(process.env.CONFIG_PATH || './config.yml');
const knowledgeBase = loadKnowledgeBase(process.env.KB_PATH || './knowledge-base');
const systemPrompt = buildSystemPrompt('support', config, knowledgeBase);

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const supabase = process.env.SUPABASE_URL
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY)
  : null;

// In-memory thread store (replace with Supabase for persistence)
const threads = {};

// POST /support — main intake endpoint
// n8n or any webhook calls this
app.post('/support', async (req, res) => {
  const { message, thread_id, customer_email, customer_name } = req.body;

  if (!message) {
    return res.status(400).json({ error: 'message is required' });
  }

  const threadId = thread_id || `thread_${Date.now()}`;

  // Build conversation history
  if (!threads[threadId]) {
    threads[threadId] = [];
  }

  threads[threadId].push({ role: 'user', content: message });

  try {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1024,
      system: systemPrompt,
      messages: threads[threadId]
    });

    const reply = response.content[0].text;
    threads[threadId].push({ role: 'assistant', content: reply });

    // Log to Supabase if configured
    if (supabase) {
      await supabase.from('support_tickets').upsert({
        thread_id: threadId,
        business: config.business.name,
        customer_email: customer_email || null,
        customer_name: customer_name || null,
        last_message: message,
        last_reply: reply,
        updated_at: new Date().toISOString()
      });
    }

    res.json({
      thread_id: threadId,
      reply,
      business: config.business.name,
      agent: 'support'
    });

  } catch (err) {
    console.error('[support-agent] error:', err.message);
    res.status(500).json({ error: 'Agent error', detail: err.message });
  }
});

// GET /support/threads — view all active threads
app.get('/support/threads', (req, res) => {
  const summary = Object.entries(threads).map(([id, msgs]) => ({
    thread_id: id,
    message_count: msgs.length,
    last_message: msgs[msgs.length - 1]?.content?.slice(0, 100)
  }));
  res.json({ business: config.business.name, threads: summary });
});

// GET /health
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    agent: 'support', 
    business: config.business.name,
    knowledge_base_loaded: knowledgeBase.length > 0
  });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`[${config.business.name}] Support agent running on port ${PORT}`);
});

module.exports = app;
