import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dopamind-test-'));
const tmpDb = path.join(tmpDir, 'test.db');
process.env.DOPAMIND_DB_PATH = tmpDb;

const { analyzePsychology, computeStaggeredDelaySeconds } = await import('../server/psych.mjs');
const { getDb, uid } = await import('../server/db.mjs');
const { runDeliveryTick } = await import('../server/server.mjs');

// 1) Psychological Signal Analyzer checks
const cryptoFlex = analyzePsychology(
  'Cuma iseng masuk altcoin kemarin, profit +240% ez banget gampang kebaca',
  { app: 'tiktoxin' }
);
assert.equal(cryptoFlex.domain, 'finance_crypto', 'Should detect finance_crypto domain');
assert.ok(cryptoFlex.patterns.includes('humblebrag'), 'Should flag humblebrag');
assert.ok(cryptoFlex.patterns.includes('hubris_overconfidence'), 'Should flag hubris');
assert.ok(cryptoFlex.ego_heat >= 75, `Expected high ego heat, got ${cryptoFlex.ego_heat}`);

const sportReflect = analyzePsychology(
  'Habis lari 5K pagi ini, sadar kemarin sempat pengen pamer tapi belajar tenang aja.',
  { app: 'miragram' }
);
assert.equal(sportReflect.domain, 'sports_athletics', 'Should detect sports domain');
assert.ok(sportReflect.patterns.includes('genuine_reflection'), 'Should flag genuine reflection');
assert.ok(sportReflect.ego_heat < cryptoFlex.ego_heat, 'Reflection heat should be lower than crypto flex');

const sadFish = analyzePsychology('Yaudah lah gak ada yang peduli juga, capek jadi orang kuat terus', {
  app: 'chatarsis',
});
assert.ok(sadFish.patterns.includes('sadfishing'), 'Should flag sadfishing');

// 2) Staggered randomized delay checks
const mockPersona = { min_delay_sec: 120, max_delay_sec: 900 };
assert.equal(computeStaggeredDelaySeconds(mockPersona, 'instant', 0), 1);
const fastDelay = computeStaggeredDelaySeconds(mockPersona, 'fast', 1);
assert.ok(fastDelay >= 4 && fastDelay <= 120, `Unexpected fast delay ${fastDelay}`);
const realDelay = computeStaggeredDelaySeconds(mockPersona, 'realistic', 0);
assert.ok(realDelay >= 25, `Unexpected realistic delay ${realDelay}`);

// 3) DB schema, seed, and ticker delivery
const db = getDb();
const personas = db.prepare('SELECT * FROM personas').all();
assert.ok(personas.length >= 9, `Expected >=9 personas, got ${personas.length}`);
const posts = db.prepare('SELECT * FROM posts').all();
assert.ok(posts.length >= 6, `Expected >=6 starter posts, got ${posts.length}`);
const threads = db.prepare('SELECT * FROM chat_threads').all();
assert.ok(threads.some((t) => t.id === 'thread_antigravity'), 'Missing Antigravity direct thread');
assert.ok(threads.some((t) => t.id === 'thread_council'), 'Missing Ruang Realitas group thread');

// Schedule one due comment + one future comment
const now = Date.now();
const dueId = uid('c_due');
const futureId = uid('c_fut');
db.prepare(`
  INSERT INTO comments (id, post_id, author_type, persona_id, body, sentiment, psych_tag, likes_count, user_liked, status, deliver_at, created_at)
  VALUES (?, 'seed_tt_1', 'persona', 'realist', 'Due test', 'grounded', 'Test', 0, 0, 'scheduled', ?, ?)
`).run(dueId, now - 1000, now);
db.prepare(`
  INSERT INTO comments (id, post_id, author_type, persona_id, body, sentiment, psych_tag, likes_count, user_liked, status, deliver_at, created_at)
  VALUES (?, 'seed_tt_1', 'persona', 'stoic', 'Future test', 'wise', 'Test', 0, 0, 'scheduled', ?, ?)
`).run(futureId, now + 60_000, now);

const delivered = runDeliveryTick(db);
assert.ok(delivered >= 1, 'Expected ticker to deliver due comment');
assert.equal(db.prepare('SELECT status FROM comments WHERE id = ?').get(dueId).status, 'delivered');
assert.equal(db.prepare('SELECT status FROM comments WHERE id = ?').get(futureId).status, 'scheduled');

// 4) Real MCP Stdio Protocol round-trip against isolated temp DB
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [path.resolve('mcp/index.mjs')],
  env: { ...process.env, DOPAMIND_DB_PATH: tmpDb, DOPAMIND_SERVER_URL: 'http://127.0.0.1:1' },
});
const client = new Client({ name: 'dopamind-self-check', version: '1.0.0' });
await client.connect(transport);
const tools = await client.listTools();
assert.ok(tools.tools.some((t) => t.name === 'dopamind_get_pending_events'), 'Missing pending events tool');
assert.ok(tools.tools.some((t) => t.name === 'dopamind_submit_reaction_batch'), 'Missing batch tool');

const personasRes = await client.callTool({ name: 'dopamind_list_personas', arguments: {} });
const personasJson = JSON.parse(personasRes.content[0].text);
assert.ok(personasJson.personas.length >= 9, 'MCP list_personas failed');

const batchRes = await client.callTool({
  name: 'dopamind_submit_reaction_batch',
  arguments: {
    target_type: 'post',
    target_id: 'seed_tt_1',
    reactions: [
      { persona_id: 'skeptic', kind: 'comment', body: 'MCP smoke test reply', sentiment: 'sarcastic', delay_seconds: 15 },
      { persona_id: 'neutral', kind: 'seen_ignore', delay_seconds: 0 },
    ],
    reflection_summary: 'Smoke test reflection',
    grounding_prompt: 'Tetap tenang.',
  },
});
const batchJson = JSON.parse(batchRes.content[0].text);
assert.equal(batchJson.ok, true);
assert.equal(batchJson.scheduled.length, 2);

await client.close();
db.close();
fs.rmSync(tmpDir, { recursive: true, force: true });
console.log('ALL DOPAMIND SELF-CHECKS PASSED ✅');
