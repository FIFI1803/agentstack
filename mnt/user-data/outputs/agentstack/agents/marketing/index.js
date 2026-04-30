require('dotenv').config();
const express = require('express');
const cron = require('node-cron');
const Anthropic = require('@anthropic-ai/sdk');
const { createClient } = require('@supabase/supabase-js');
const { loadConfig, loadKnowledgeBase, buildSystemPrompt } = require('../shared/config-loader');

const app = express();
app.use(express.json());

const config = loadConfig(process.env.CONFIG_PATH || './config.yml');
const knowledgeBase = loadKnowledgeBase(process.env.KB_PATH || './knowledge-base');
const systemPrompt = buildSystemPrompt('marketing', config, knowledgeBase);

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const supabase = process.env.SUPABASE_URL
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY)
  : null;

async function generateContent(brief) {
  const prompt = brief || `Generate a ${config.business.niche} social media post for today. 
Pick one of these themes: ${(config.agents?.marketing?.content_themes || ['tip', 'insight', 'story']).join(', ')}.
Format: Hook → Value → CTA. Keep it punchy. Under 200 words.`;

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 512,
    system: systemPrompt,
    messages: [{ role: 'user', content: prompt }]
  });

  return response.content[0].text;
}

// POST /marketing/generate — generate content on demand
app.post('/marketing/generate', async (req, res) => {
  const { brief, channel } = req.body;

  try {
    const content = await generateContent(brief);

    if (supabase) {
      await supabase.from('content_queue').insert({
        business: config.business.name,
        channel: channel || 'general',
        content,
        status: 'draft',
        created_at: new Date().toISOString()
      });
    }

    res.json({
      business: config.business.name,
      agent: 'marketing',
      channel: channel || 'general',
      content,
      status: 'draft'
    });

  } catch (err) {
    console.error('[marketing-agent] error:', err.message);
    res.status(500).json({ error: 'Agent error', detail: err.message });
  }
});

// POST /marketing/schedule — schedule a content generation job
app.post('/marketing/schedule', (req, res) => {
  const { cronExpression, brief } = req.body;
  const expression = cronExpression || config.agents?.marketing?.schedule || '0 9 * * *';

  cron.schedule(expression, async () => {
    console.log(`[${config.business.name}] Marketing agent: generating scheduled content`);
    try {
      const content = await generateContent(brief);
      console.log('[content generated]\n', content);

      if (supabase) {
        await supabase.from('content_queue').insert({
          business: config.business.name,
          channel: 'scheduled',
          content,
          status: 'draft',
          created_at: new Date().toISOString()
        });
      }
    } catch (err) {
      console.error('[marketing-agent] scheduled run failed:', err.message);
    }
  });

  res.json({ message: `Scheduled content generation: ${expression}` });
});

// GET /marketing/queue — view content draft queue
app.get('/marketing/queue', async (req, res) => {
  if (!supabase) return res.json({ message: 'Supabase not configured', queue: [] });

  const { data } = await supabase
    .from('content_queue')
    .select('*')
    .eq('business', config.business.name)
    .order('created_at', { ascending: false })
    .limit(20);

  res.json({ business: config.business.name, queue: data || [] });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', agent: 'marketing', business: config.business.name });
});

const PORT = process.env.PORT || 3002;
app.listen(PORT, () => {
  console.log(`[${config.business.name}] Marketing agent running on port ${PORT}`);
});

module.exports = app;
