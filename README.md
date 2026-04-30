# AgentStack

> Deploy an AI agent team for any business in minutes. One framework, unlimited stacks.

## What It Is

AgentStack is a universal AI agent deployment framework. Each business gets its own isolated container with three agents running 24/7:

- **Support agent** — answers customer questions using your knowledge base
- **Marketing agent** — generates content on a schedule
- **Sales agent** — drafts follow-ups for new leads

One config file. One command. Done.

---

## Quick Start

### 1. Install

```bash
git clone <your-repo>
cd agentstack
npm install
npm link  # makes `agentstack` available globally
```

### 2. Scaffold a new business stack

```bash
agentstack init vestiary
```

This creates:
```
stacks/vestiary/
  config.yml           ← fill this in
  .env                 ← add your API keys
  docker-compose.yml   ← auto-generated
  knowledge-base/
    main.md            ← write your business knowledge here
```

### 3. Configure it

Edit `stacks/vestiary/config.yml`:

```yaml
business:
  name: "Vestiary"
  description: "AI wardrobe app for outfit planning"
  tone: "casual, modern, helpful"
  niche: "fashion tech"
  website: "https://vestiary.app"

agents:
  support:
    enabled: true
  marketing:
    enabled: true
    schedule: "0 9 * * *"
    channels: ["instagram", "linkedin"]
  sales:
    enabled: true
```

Edit `stacks/vestiary/.env`:
```
ANTHROPIC_API_KEY=sk-ant-...
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_KEY=eyJ...
```

### 4. Deploy

```bash
# Docker (production)
agentstack deploy vestiary

# Local (development/testing)
agentstack deploy vestiary --local
```

### 5. Hit the agents

```bash
# Support — ask a customer question
curl -X POST http://localhost:3001/support \
  -H "Content-Type: application/json" \
  -d '{"message": "How does pricing work?", "customer_email": "user@example.com"}'

# Marketing — generate a post
curl -X POST http://localhost:3002/marketing/generate \
  -H "Content-Type: application/json" \
  -d '{"channel": "instagram", "brief": "Post about outfit confidence"}'

# Sales — register a new lead
curl -X POST http://localhost:3003/sales/lead \
  -H "Content-Type: application/json" \
  -d '{"name": "John", "email": "john@example.com", "message": "Interested in the pro plan"}'
```

---

## Multi-Stack Setup

Run as many stacks as you want. Each is isolated in its own container with its own ports.

```bash
agentstack init vestiary       # ports 3001-3003
agentstack init youtube        # ports 3011-3013
agentstack init new-idea       # ports 3021-3023

agentstack deploy vestiary
agentstack deploy youtube
agentstack deploy new-idea
```

---

## Dashboard

```bash
npm start  # opens on http://localhost:4000
```

Shows all stacks, active agents, and webhook endpoints.

---

## n8n Integration

Each agent exposes webhook endpoints. In n8n:

1. Add an **HTTP Request** node
2. Point it at your agent endpoint (e.g. `http://your-server:3001/support`)
3. Pass the payload as JSON body

That's it. n8n handles triggers (email received, form submitted, schedule) — agents handle the AI work.

---

## Supabase Tables

Create these in your Supabase project:

```sql
-- Support tickets
create table support_tickets (
  id uuid primary key default gen_random_uuid(),
  thread_id text unique,
  business text,
  customer_email text,
  customer_name text,
  last_message text,
  last_reply text,
  updated_at timestamptz
);

-- Content queue
create table content_queue (
  id uuid primary key default gen_random_uuid(),
  business text,
  channel text,
  content text,
  status text default 'draft',
  created_at timestamptz
);

-- Leads
create table leads (
  id uuid primary key default gen_random_uuid(),
  business text,
  name text,
  email text,
  source text,
  initial_message text,
  follow_up_draft text,
  follow_up_count int default 0,
  status text default 'new',
  created_at timestamptz
);
```

---

## CLI Reference

```bash
agentstack init <name>      # scaffold new stack
agentstack deploy <name>    # deploy stack (Docker)
agentstack deploy <name> --local   # run locally
agentstack status           # list all stacks
agentstack stop <name>      # stop a stack
```

---

## Stack

- **Runtime**: Node.js 20
- **AI**: Anthropic Claude (claude-sonnet-4-20250514)
- **Database**: Supabase
- **Containers**: Docker Compose
- **Orchestration**: n8n (external)
- **Cost**: ~$50/mo for full stack
