require('dotenv').config();
const express = require('express');
const Anthropic = require('@anthropic-ai/sdk');
const { createClient } = require('@supabase/supabase-js');
const { loadConfig, loadKnowledgeBase, buildSystemPrompt } = require('../shared/config-loader');

const app = express();
app.use(express.json());

const config = loadConfig(process.env.CONFIG_PATH || './config.yml');
const knowledgeBase = loadKnowledgeBase(process.env.KB_PATH || './knowledge-base');
const systemPrompt = buildSystemPrompt('sales', config, knowledgeBase);

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const supabase = process.env.SUPABASE_URL
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY)
  : null;

// POST /sales/lead — register a new lead + generate follow-up
app.post('/sales/lead', async (req, res) => {
  const { name, email, message, source } = req.body;

  if (!email) return res.status(400).json({ error: 'email is required' });

  const prompt = `New lead came in for ${config.business.name}:
Name: ${name || 'Unknown'}
Email: ${email}
Source: ${source || 'unknown'}
Message: ${message || 'No message provided'}

Write a warm, personalised follow-up email. 
Subject line first, then body. Keep it under 150 words.
Don't be salesy. Be human. Solve their problem.`;

  try {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 512,
      system: systemPrompt,
      messages: [{ role: 'user', content: prompt }]
    });

    const followUp = response.content[0].text;

    // Store lead in Supabase
    if (supabase) {
      await supabase.from('leads').insert({
        business: config.business.name,
        name: name || null,
        email,
        source: source || null,
        initial_message: message || null,
        follow_up_draft: followUp,
        follow_up_count: 0,
        status: 'new',
        created_at: new Date().toISOString()
      });
    }

    res.json({
      business: config.business.name,
      agent: 'sales',
      lead_email: email,
      follow_up_draft: followUp,
      status: 'draft — review before sending'
    });

  } catch (err) {
    console.error('[sales-agent] error:', err.message);
    res.status(500).json({ error: 'Agent error', detail: err.message });
  }
});

// GET /sales/leads — view all leads
app.get('/sales/leads', async (req, res) => {
  if (!supabase) return res.json({ message: 'Supabase not configured', leads: [] });

  const { data } = await supabase
    .from('leads')
    .select('*')
    .eq('business', config.business.name)
    .order('created_at', { ascending: false });

  res.json({ business: config.business.name, leads: data || [] });
});

// POST /sales/followup — generate follow-up for existing lead
app.post('/sales/followup', async (req, res) => {
  const { email, follow_up_number, context } = req.body;

  const maxFollowUps = config.agents?.sales?.max_follow_ups || 3;
  const followUpNum = follow_up_number || 1;

  if (followUpNum > maxFollowUps) {
    return res.json({ message: `Max follow-ups (${maxFollowUps}) reached for ${email}` });
  }

  const prompt = `Write follow-up #${followUpNum} for a lead at ${email}.
Context: ${context || 'No additional context'}
This is follow-up number ${followUpNum} of max ${maxFollowUps}.
Keep it short, add new value, don't repeat previous messages.`;

  try {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 512,
      system: systemPrompt,
      messages: [{ role: 'user', content: prompt }]
    });

    res.json({
      business: config.business.name,
      agent: 'sales',
      email,
      follow_up_number: followUpNum,
      draft: response.content[0].text
    });

  } catch (err) {
    res.status(500).json({ error: 'Agent error', detail: err.message });
  }
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', agent: 'sales', business: config.business.name });
});

const PORT = process.env.PORT || 3003;
app.listen(PORT, () => {
  console.log(`[${config.business.name}] Sales agent running on port ${PORT}`);
});

module.exports = app;
