import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dopamind-test-'));
const tmpDb = path.join(tmpDir, 'test.db');
process.env.DOPAMIND_DB_PATH = tmpDb;

const { analyzePsychology, computeStaggeredDelaySeconds } = await import('../server/ai/psych.mjs');
const { getDb, uid } = await import('../server/db/db.mjs');
const { runDeliveryTick } = await import('../server/server.mjs');
const { runInteractiveFallbackTick, answerTakoQuestion } = await import('../server/ai/interactive_ai.mjs');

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

const techFomo = analyzePsychology('Semua orang udah pake tools AI baru, gue takut ketinggalan jadi checkout langganan viral', { app: 'tiktoxin' });
assert.equal(techFomo.domain, 'tech_ai', `Expected tech_ai, got ${techFomo.domain}`);
assert.ok(techFomo.patterns.includes('fomo_chasing'), 'Should flag fomo_chasing');

const lifeSpending = analyzePsychology('Capek kerja yaudah healing staycation sama checkout sepatu baru buat self-reward', { app: 'miragram' });
assert.equal(lifeSpending.domain, 'lifestyle_spending', `Expected lifestyle_spending, got ${lifeSpending.domain}`);

const peoplePlease = analyzePsychology('Aku gak enakan nolak temen pinjem uang padahal takut ngecewain', { app: 'chatarsis' });
assert.ok(peoplePlease.patterns.includes('people_pleasing'), 'Should flag people_pleasing');

const learningReflect = analyzePsychology('Beli 9 kelas online dan buku tapi belum kebaca, sadar kemarin kebanyakan FOMO belajar', { app: 'tiktoxin' });
assert.equal(learningReflect.domain, 'learning_growth', `Expected learning_growth, got ${learningReflect.domain}`);

const meaningPost = analyzePsychology('Umur 27 bingung arah hidup, seumuranku udah pada sukses dan aku ngerasa ketinggalan jauh', { app: 'miragram' });
assert.equal(meaningPost.domain, 'life_meaning', `Expected life_meaning, got ${meaningPost.domain}`);
assert.ok(meaningPost.patterns.includes('comparison_envy'), 'Should flag comparison_envy');

const eePost = analyzePsychology('Habis solder PCB dan debug ESP32 di lab elektro pakai osiloskop', { app: 'tiktoxin' });
assert.equal(eePost.domain, 'electrical_engineering', `Expected electrical_engineering, got ${eePost.domain}`);

const swimPost = analyzePsychology('Renang gaya bebas 1000m di kolam pagi ini biar kepala tenang', { app: 'miragram' });
assert.equal(swimPost.domain, 'swimming', `Expected swimming, got ${swimPost.domain}`);

const foodChat = analyzePsychology('Lagi pengen bakso urat enak di Malang', { app: 'chatarsis' });
assert.equal(foodChat.domain, 'food_culinary', `Expected food_culinary, got ${foodChat.domain}`);
assert.ok(foodChat.ego_heat < 40, `Casual food chat should stay low heat, got ${foodChat.ego_heat}`);
assert.equal(foodChat.conversation_mode, 'casual_human', `Expected casual_human for food chat, got ${foodChat.conversation_mode}`);

const travelChat = analyzePsychology('Tempat wisata pantai adem dekat Jogja dong', { app: 'chatarsis' });
assert.equal(travelChat.domain, 'travel_places', `Expected travel_places, got ${travelChat.domain}`);
assert.ok(travelChat.ego_heat < 40, `Casual travel chat should stay low heat, got ${travelChat.ego_heat}`);
assert.equal(travelChat.conversation_mode, 'casual_human', `Expected casual_human for travel chat, got ${travelChat.conversation_mode}`);

const resourceChat = analyzePsychology('Cariin link video ESP32 dong', { app: 'chatarsis' });
assert.equal(resourceChat.conversation_mode, 'resource_request', `Expected resource_request, got ${resourceChat.conversation_mode}`);

const { ANTI_BOT_HUMAN_RULES } = await import('../server/ai/psychology_canon.mjs');
const rulesJoined = ANTI_BOT_HUMAN_RULES.join('\n');
assert.ok(rulesJoined.includes('DILARANG PLAY VICTIM'), 'Missing anti-play-victim rule');
assert.ok(rulesJoined.includes('dopamind://tiktoxin/'), 'Missing internal deep-link rule');

const mediaPickersSrc = fs.readFileSync(path.resolve('src/components/media/MediaPickers.tsx'), 'utf8');
assert.ok(mediaPickersSrc.includes('https://media.giphy.com/media/') && mediaPickersSrc.includes('/200w.webp'), 'MediaPickers must use official animated WebP stickers');
assert.ok(!mediaPickersSrc.includes('EGO +100') && !mediaPickersSrc.includes('HUMBLE?'), 'MediaPickers must remove homemade gradient sticker cards');

const ttAppSrc = fs.readFileSync(path.resolve('src/apps/tiktoxin/TikToxinApp.tsx'), 'utf8');
const ttSheetsSrc = fs.readFileSync(path.resolve('src/apps/tiktoxin/TikToxinSheets.tsx'), 'utf8');
const mgAppSrc = fs.readFileSync(path.resolve('src/apps/miragram/MiragramApp.tsx'), 'utf8');
assert.ok(ttSheetsSrc.includes('onSticker={') && ttSheetsSrc.includes('stk:') && ttAppSrc.includes('registerBackHandler'), 'TikToxinApp/TikToxinSheets must wire comment stickers and mobile back handler');
assert.ok(mgAppSrc.includes('onSticker={sendStickerComment}') && mgAppSrc.includes('registerBackHandler'), 'MiragramApp must wire comment stickers and mobile back handler');

// 2) Staggered randomized delay checks
const mockPersona = { min_delay_sec: 120, max_delay_sec: 900 };
assert.equal(computeStaggeredDelaySeconds(mockPersona, 'instant', 0), 2);
const fastDelay = computeStaggeredDelaySeconds(mockPersona, 'fast', 1);
assert.ok(fastDelay >= 18 && fastDelay <= 120, `Unexpected fast delay ${fastDelay}`);
const realDelay = computeStaggeredDelaySeconds(mockPersona, 'realistic', 0);
assert.ok(realDelay >= 120, `Unexpected realistic delay ${realDelay}`);

// 3) DB schema, seed, and ticker delivery
const db = getDb();
const storyCols = db.prepare('PRAGMA table_info(stories)').all().map((c) => c.name);
assert.ok(storyCols.includes('likes_count') && storyCols.includes('user_liked') && storyCols.includes('reposts_count') && storyCols.includes('repost_of_id'), 'Stories missing like/repost columns');
const threadCols = db.prepare('PRAGMA table_info(chat_threads)').all().map((c) => c.name);
assert.ok(threadCols.includes('archived') && threadCols.includes('app') && threadCols.includes('streak_count') && threadCols.includes('muted'), 'chat_threads missing archived/app/streak/muted columns');
const msgCols = db.prepare('PRAGMA table_info(chat_messages)').all().map((c) => c.name);
assert.ok(msgCols.includes('pinned') && msgCols.includes('starred'), 'chat_messages missing pinned/starred columns');
assert.ok(storyCols.includes('close_friends') && storyCols.includes('app'), 'stories missing close_friends/app column');
// Verify strict realistic streaks: ZERO fake pre-seeded streaks!
assert.equal(db.prepare(`SELECT COALESCE(MAX(streak_count), 0) as ms FROM chat_threads`).get().ms, 0, 'Pre-seeded fake streaks must be zero');

// Verify per-app story separation & multi-story author groups
const ttStories = db.prepare(`SELECT id, author_persona_id FROM stories WHERE app = 'tiktoxin'`).all();
const igStories = db.prepare(`SELECT id, author_persona_id FROM stories WHERE app = 'miragram'`).all();
const waStories = db.prepare(`SELECT id, author_persona_id FROM stories WHERE app = 'chatarsis'`).all();
assert.ok(ttStories.length >= 4 && igStories.length >= 5 && waStories.length >= 5, `Expected distinct stories across all 3 apps: tt=${ttStories.length}, ig=${igStories.length}, wa=${waStories.length}`);
const ttFarhanCount = ttStories.filter((s) => s.author_persona_id === 'elektro_senior').length;
assert.ok(ttFarhanCount >= 2, 'Expected multi-story group for elektro_senior in TikToxin');

// Verify strict streak lifecycle: 0 -> 3 bubbles (still 0) -> 5 bubbles (unlocks 1!) -> stale day resets to 0
const { evaluateAndBumpStreak, expireStaleStreaks, getDailyBubbleStats } = await import('../server/db/streak_utils.mjs');
const streakTestNow = Date.now();
const sThread = 'thread_streak_test';
db.prepare(`INSERT OR REPLACE INTO chat_threads (id, app, kind, title, persona_id, member_ids_json, avatar_gradient, initials, pinned, archived, unread_count, streak_count, streak_last_day, last_message_at, created_at) VALUES (?, 'chatarsis', 'direct', 'Streak Test', 'blunt', '["blunt"]', 'from-zinc-700 to-black', 'ST', 0, 0, 0, 0, NULL, ?, ?)`).run(sThread, streakTestNow, streakTestNow);
const insStreakMsg = db.prepare(`
  INSERT INTO chat_messages (id, thread_id, sender_type, persona_id, body, media_type, status, deliver_at, delivered_at, created_at)
  VALUES (?, ?, ?, ?, ?, 'text', 'delivered', ?, ?, ?)
`);
insStreakMsg.run(uid('sm'), sThread, 'user', null, 'halo 1', streakTestNow, streakTestNow, streakTestNow);
insStreakMsg.run(uid('sm'), sThread, 'persona', 'blunt', 'ya 2', streakTestNow, streakTestNow, streakTestNow);
insStreakMsg.run(uid('sm'), sThread, 'user', null, 'lanjut 3', streakTestNow, streakTestNow, streakTestNow);
let sr = evaluateAndBumpStreak(db, sThread, streakTestNow);
assert.equal(getDailyBubbleStats(db, sThread, streakTestNow).total, 3);
assert.equal(sr.streak_count, 0, 'Streak must NOT unlock at 3 bubbles');
insStreakMsg.run(uid('sm'), sThread, 'persona', 'blunt', 'oke 4', streakTestNow, streakTestNow, streakTestNow);
insStreakMsg.run(uid('sm'), sThread, 'user', null, 'gas 5', streakTestNow, streakTestNow, streakTestNow);
let unlockedPayload = null;
sr = evaluateAndBumpStreak(db, sThread, streakTestNow, (ev) => { if (ev.type === 'streak_unlocked') unlockedPayload = ev; });
assert.equal(sr.streak_count, 1, 'Streak MUST unlock to 1 at 5 bubbles');
assert.equal(sr.unlocked, true, 'unlocked flag should be true');
assert.ok(unlockedPayload && unlockedPayload.streak_count === 1, 'Expected streak_unlocked broadcast event');
// Simulate missed day (3 days ago) -> midnight expire resets to 0
db.prepare(`UPDATE chat_threads SET streak_last_day = '2020-01-01', streak_count = 7 WHERE id = ?`).run(sThread);
expireStaleStreaks(db, streakTestNow);
assert.equal(db.prepare(`SELECT streak_count FROM chat_threads WHERE id = ?`).get(sThread).streak_count, 0, 'Stale streak must reset to 0 after midnight');
// Clean test thread so later counts remain pristine
db.prepare(`DELETE FROM chat_threads WHERE id = ?`).run(sThread);

// Verify cross-app memory helper
const { getCrossAppMemory } = await import('../server/ai/agent_tools.mjs');
const benoMem = getCrossAppMemory(db, 'trend_chaser', 'thread_trend_chaser');
assert.ok(benoMem.cross_app_chats.some((m) => m.app === 'tiktoxin'), 'Expected Beno cross-app memory from TikToxin');

// Verify research_tools.mjs exports
const researchMod = await import('../server/ai/research_tools.mjs');
assert.equal(typeof researchMod.searchAcademicJournals, 'function');
assert.equal(typeof researchMod.fetchWorldBankMacro, 'function');
assert.equal(typeof researchMod.searchNewsAndWeb, 'function');
assert.equal(typeof researchMod.searchMusicNoLogin, 'function');
assert.equal(typeof researchMod.gatherLiveResearch, 'function');
assert.ok(db.prepare(`SELECT 1 FROM chat_threads WHERE id = 'tt_thread_trend_chaser' AND app = 'tiktoxin'`).get(), 'Missing separate TikToxin DM thread for Beno');
assert.ok(db.prepare(`SELECT 1 FROM chat_threads WHERE id = 'ig_thread_trend_chaser' AND app = 'miragram'`).get(), 'Missing separate Miragram DM thread for Beno');
assert.ok(db.prepare(`SELECT 1 FROM reposts WHERE id = 'rp_seed_beno_tt'`).get(), 'Missing seeded quote repost');
assert.ok(db.prepare(`SELECT 1 FROM repost_replies WHERE repost_id = 'rp_seed_beno_tt'`).get(), 'Missing seeded repost reply');
const personaStyles = new Set(db.prepare('SELECT chat_style FROM personas').all().map((p) => p.chat_style));
assert.ok(personaStyles.has('bubble_spammer') && personaStyles.has('long_writer') && personaStyles.has('slow_replier') && personaStyles.has('moody_cryptic'), 'Missing diverse chat_style values');
const personas = db.prepare('SELECT * FROM personas').all();
assert.ok(db.prepare(`SELECT COUNT(*) as c FROM chat_threads WHERE app = 'chatarsis' AND kind = 'direct'`).get().c < 23, 'Too many direct chats in Chatarsis (>=23)');
assert.ok(db.prepare(`SELECT COUNT(*) as c FROM chat_threads WHERE app = 'miragram' AND kind = 'direct'`).get().c < 23, 'Too many direct chats in Miragram (>=23)');
assert.ok(db.prepare(`SELECT COUNT(*) as c FROM chat_threads WHERE app = 'tiktoxin' AND kind = 'direct'`).get().c < 23, 'Too many direct chats in TikToxin (>=23)');
const minViews = db.prepare(`SELECT MIN(views_count) as mv FROM posts`).get().mv;
assert.ok(minViews > 230, `Expected all posts views > 230, got ${minViews}`);
const dupComments = db.prepare(`SELECT LOWER(TRIM(body)) as b, COUNT(*) as c FROM comments GROUP BY b HAVING c > 1`).all();
assert.equal(dupComments.length, 0, `Found duplicate comments: ${JSON.stringify(dupComments)}`);
assert.ok(personas.length >= 42, `Expected >=42 human personas, got ${personas.length}`);
assert.ok(db.prepare(`SELECT 1 FROM posts WHERE id = 'seed_tt_elektro_lab'`).get(), 'Missing elektro lab post');
assert.ok(db.prepare(`SELECT 1 FROM posts WHERE id = 'seed_ig_renang_pagi'`).get(), 'Missing renang pagi post');
assert.ok(db.prepare(`SELECT 1 FROM reposts WHERE id = 'rp_seed_clara_ee'`).get(), 'Missing clara EE repost');
assert.ok(msgCols.includes('edited'), 'chat_messages missing edited column');
const realTtCount = db.prepare(`SELECT COUNT(*) as c FROM posts WHERE app = 'tiktoxin' AND media_urls_json LIKE '%tiktok.com%'`).get().c;
const realIgCount = db.prepare(`SELECT COUNT(*) as c FROM posts WHERE app = 'miragram' AND media_urls_json LIKE '%instagram.com%'`).get().c;
assert.ok(realTtCount >= 27, `Expected >=27 real TikTok embeds, got ${realTtCount}`);
assert.ok(realIgCount >= 16, `Expected >=16 real IG embeds, got ${realIgCount}`);
for (const sid of ['seed_st_real_tt_ee', 'seed_st_real_tt_stoic', 'seed_st_real_ig_swim', 'seed_st_real_ig_finance']) {
  const st = db.prepare(`SELECT media_url FROM stories WHERE id = ?`).get(sid);
  assert.ok(st && String(st.media_url).startsWith('/seed/'), `Expected direct local /seed/ media for story ${sid}, got ${st?.media_url}`);
}
const externalStories = db.prepare(`SELECT COUNT(*) as c FROM stories WHERE media_url LIKE 'http%'`).get().c;
assert.equal(externalStories, 0, `Expected 0 external link stories, got ${externalStories}`);
const storyCreatorSrc = fs.readFileSync(path.resolve('src/components/modals/StoryCreatorModal.tsx'), 'utf8');
assert.ok(!storyCreatorSrc.includes('Link TikTok/IG'), 'StoryCreatorModal must not include Link TikTok/IG tab');
assert.ok(storyCreatorSrc.includes("useState<'media' | 'text'>('media')"), 'StoryCreatorModal must default to device media mode');
const storyViewerSrc = fs.readFileSync(path.resolve('src/components/modals/StoryViewerModal.tsx'), 'utf8');
assert.ok(!storyViewerSrc.includes('EmbedPlayer'), 'StoryViewerModal must not render EmbedPlayer iframes');
assert.ok(db.prepare(`SELECT 1 FROM reposts WHERE id = 'rp_seed_real_ee_esp32'`).get(), 'Missing real embed quote repost');
assert.ok(db.prepare(`SELECT 1 FROM posts WHERE id = 'seed_tt_lazy'`).get(), 'Missing lazy persona debate post');
assert.ok(db.prepare(`SELECT 1 FROM posts WHERE id = 'seed_ig_lazygenius'`).get(), 'Missing lazy-genius debate post');
assert.ok(db.prepare(`SELECT 1 FROM posts WHERE id = 'seed_tt_tech'`).get(), 'Missing tech_ai debate post');
assert.ok(db.prepare(`SELECT 1 FROM posts WHERE id = 'seed_ig_relasi'`).get(), 'Missing relationship debate post');
assert.ok(db.prepare(`SELECT 1 FROM posts WHERE id = 'seed_ig_meaning'`).get(), 'Missing life_meaning debate post');
assert.ok(db.prepare(`SELECT 1 FROM chat_threads WHERE id = 'thread_sport_club'`).get(), 'Missing Komunitas Lari & Gym group');
assert.ok(db.prepare(`SELECT 1 FROM chat_threads WHERE id = 'thread_life_circle'`).get(), 'Missing Obrolan Hidup & Relasi group');
assert.ok(db.prepare(`SELECT 1 FROM chat_threads WHERE id = 'thread_tech_hustle'`).get(), 'Missing Meja Karier, Tech & Tren group');
const { getSetting } = await import('../server/db/db.mjs');
assert.equal(getSetting(db, 'spoiler_tags', true), false, 'spoiler_tags must default to false for realism');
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
assert.ok(personasJson.personas.length >= 25, 'MCP list_personas failed');

assert.ok(tools.tools.some((t) => t.name === 'dopamind_create_agent_dialogue'), 'Missing autonomous dialogue tool');
assert.ok(tools.tools.some((t) => t.name === 'dopamind_update_transcript'), 'Missing voice transcript MCP tool');
assert.ok(tools.tools.some((t) => t.name === 'dopamind_create_repost'), 'Missing quote repost MCP tool');
assert.ok(tools.tools.some((t) => t.name === 'dopamind_add_social_embed'), 'Missing add_social_embed MCP tool');
assert.ok(tools.tools.some((t) => t.name === 'dopamind_search_references'), 'Missing dopamind_search_references MCP tool');

// Test dopamind_add_social_embed MCP tool round-trip
const addEmRes = await client.callTool({
  name: 'dopamind_add_social_embed',
  arguments: {
    url: 'https://www.tiktok.com/@scout2015/video/6718335390845095173',
    app: 'tiktoxin',
    persona_id: 'realist',
    title: 'MCP Embed Smoke Test',
    caption: 'Test embed asli lewat MCP',
    comments: [{ persona_id: 'stoic', body: 'test komentar unik dari mcp embed' }],
  },
});
const addEmJson = JSON.parse(addEmRes.content[0].text);
assert.equal(addEmJson.ok, true, 'dopamind_add_social_embed failed');
assert.ok(addEmJson.views_count > 230, 'Expected embed views > 230');

// Test interactive AI fallback on chat message & user comment on real TikTok embed
const fMsgId = uid('msg_ia');
const fQChatId = uid('mcpq_ia_chat');
db.prepare(`
  INSERT INTO chat_messages (
    id, thread_id, sender_type, persona_id, body, media_type,
    reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, created_at
  ) VALUES (?, 'thread_antigravity', 'user', NULL, 'Bro aku agak terlalu pede abis profit +90% nih', 'text', '[]', '', 'delivered', 'delivered', ?, ?, ?)
`).run(fMsgId, Date.now(), Date.now(), Date.now());
db.prepare(`
  INSERT INTO mcp_queue (id, event_type, app, target_id, thread_id, payload_json, status, created_at)
  VALUES (?, 'chat_message', 'chatarsis', ?, 'thread_antigravity', ?, 'pending', ?)
`).run(fQChatId, fMsgId, JSON.stringify({ user_message_id: fMsgId, user_message: 'Bro aku agak terlalu pede abis profit +90% nih', domain: 'stocks_trading', patterns: ['hubris_overconfidence'] }), Date.now());

const fComId = uid('c_ia');
const fQComId = uid('mcpq_ia_com');
db.prepare(`
  INSERT INTO comments (
    id, post_id, parent_id, author_type, persona_id, body, sentiment, psych_tag,
    likes_count, user_liked, status, deliver_at, delivered_at, created_at
  ) VALUES (?, 'seed_real_tt_1', NULL, 'user', NULL, 'Pin 3.3V ESP32 ku pernah kena 5V juga bang', 'neutral', '', 0, 0, 'delivered', ?, ?, ?)
`).run(fComId, Date.now(), Date.now(), Date.now());
db.prepare(`
  INSERT INTO mcp_queue (id, event_type, app, target_id, thread_id, payload_json, status, created_at)
  VALUES (?, 'user_comment', 'tiktoxin', 'seed_real_tt_1', NULL, ?, 'pending', ?)
`).run(fQComId, JSON.stringify({ comment_id: fComId, user_comment: 'Pin 3.3V ESP32 ku pernah kena 5V juga bang', recommended_personas: ['elektro_senior'] }), Date.now());

const iaHandled = await runInteractiveFallbackTick(db, null, { force: true });
assert.ok(iaHandled >= 2, `Expected interactive fallback to handle >=2 events, got ${iaHandled}`);

// Verify Smart Fallback: protest/correction, photo honesty, and real evidence doc (NOT word-slot gibberish!)
const protestMsgId = uid('msg_protest');
const protestQId = uid('mcpq_protest');
db.prepare(`INSERT INTO chat_messages (id, thread_id, sender_type, persona_id, body, media_type, status, deliver_at, delivered_at, created_at) VALUES (?, 'thread_advisor', 'user', NULL, 'dan kaga nyambung jawabn lu', 'text', 'delivered', ?, ?, ?)`).run(protestMsgId, Date.now(), Date.now(), Date.now());
db.prepare(`INSERT INTO mcp_queue (id, event_type, app, target_id, thread_id, payload_json, status, created_at) VALUES (?, 'chat_message', 'chatarsis', ?, 'thread_advisor', ?, 'pending', ?)`).run(protestQId, protestMsgId, JSON.stringify({ user_message_id: protestMsgId, user_message: 'dan kaga nyambung jawabn lu' }), Date.now());
const photoMsgId = uid('msg_photo');
const photoQId = uid('mcpq_photo');
db.prepare(`INSERT INTO chat_messages (id, thread_id, sender_type, persona_id, body, media_type, status, deliver_at, delivered_at, created_at) VALUES (?, 'thread_advisor', 'user', NULL, 'Coba lu fotoin meja kerja', 'text', 'delivered', ?, ?, ?)`).run(photoMsgId, Date.now(), Date.now(), Date.now());
db.prepare(`INSERT INTO mcp_queue (id, event_type, app, target_id, thread_id, payload_json, status, created_at) VALUES (?, 'chat_message', 'chatarsis', ?, 'thread_advisor', ?, 'pending', ?)`).run(photoQId, photoMsgId, JSON.stringify({ user_message_id: photoMsgId, user_message: 'Coba lu fotoin meja kerja' }), Date.now());
const docMsgId = uid('msg_doc');
const docQId = uid('mcpq_doc');
db.prepare(`INSERT INTO chat_messages (id, thread_id, sender_type, persona_id, body, media_type, status, deliver_at, delivered_at, created_at) VALUES (?, 'thread_advisor', 'user', NULL, 'kasih dokumen bukti inflasi indonesia', 'text', 'delivered', ?, ?, ?)`).run(docMsgId, Date.now(), Date.now(), Date.now());
db.prepare(`INSERT INTO mcp_queue (id, event_type, app, target_id, thread_id, payload_json, status, created_at) VALUES (?, 'chat_message', 'chatarsis', ?, 'thread_advisor', ?, 'pending', ?)`).run(docQId, docMsgId, JSON.stringify({ user_message_id: docMsgId, user_message: 'kasih dokumen bukti inflasi indonesia' }), Date.now());

await runInteractiveFallbackTick(db, null, { force: true });
const protestReply = db.prepare(`SELECT body FROM chat_messages WHERE reply_to_id = ?`).get(protestMsgId)?.body || '';
assert.ok(protestReply && !/posisi\s+"kaga"|ego|defensif/i.test(protestReply), `Bad protest reply: ${protestReply}`);
const photoReply = db.prepare(`SELECT body FROM chat_messages WHERE reply_to_id = ?`).get(photoMsgId)?.body || '';
assert.ok(photoReply && !/meja\s+kerja\s+gua\s+lagi\s+berantakan/i.test(photoReply) && /belum bisa|foto/i.test(photoReply), `Bad photo reply: ${photoReply}`);
const docReply = db.prepare(`SELECT body, media_type, media_url FROM chat_messages WHERE reply_to_id = ?`).get(docMsgId);
assert.ok(docReply && !/Rangkuman - kasih|Rangkuman - bukan/i.test(docReply.body), `Bad doc reply: ${JSON.stringify(docReply)}`);
assert.equal(db.prepare('SELECT tick_status FROM chat_messages WHERE id = ?').get(fMsgId).tick_status, 'read', 'Interactive AI should mark user message read');
assert.ok(db.prepare(`SELECT COUNT(*) as c FROM chat_messages WHERE thread_id = 'thread_antigravity' AND sender_type = 'persona' AND reply_to_id = ?`).get(fMsgId).c >= 1, 'Expected persona reply to chat');
assert.ok(db.prepare(`SELECT COUNT(*) as c FROM comments WHERE post_id = 'seed_real_tt_1' AND parent_id = ?`).get(fComId).c >= 1, 'Expected nested reply to user comment');

const takoOut = await answerTakoQuestion(db, { post_id: 'seed_real_tt_1', question: 'jelaskan konteks video ini' });
assert.ok(takoOut.answer && takoOut.answer.length > 20, 'Expected contextual Tako answer');

// Verify voice guide resource & transcript update tool round-trip
const voiceGuideRes = await client.readResource({ uri: 'dopamind://guide/voice' });
assert.ok(voiceGuideRes.contents[0].text.includes('dopamind_update_transcript'), 'Voice guide missing tool ref');

const voiceMsgId = uid('msg_voice');
db.prepare(`
  INSERT INTO chat_messages (
    id, thread_id, sender_type, persona_id, body, media_type, media_url,
    reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, created_at
  ) VALUES (?, 'thread_antigravity', 'user', NULL, '[Suara — menunggu transkrip]', 'audio', '/media/test.webm', '[]', '', 'read', 'delivered', ?, ?, ?)
`).run(voiceMsgId, Date.now(), Date.now(), Date.now());
const updTrRes = await client.callTool({
  name: 'dopamind_update_transcript',
  arguments: { message_id: voiceMsgId, transcript: 'Hari ini aku agak sombong habis menang' },
});
assert.equal(JSON.parse(updTrRes.content[0].text).ok, true, 'MCP update_transcript failed');
assert.ok(db.prepare('SELECT body FROM chat_messages WHERE id = ?').get(voiceMsgId).body.includes('agak sombong'), 'Transcript not saved');

// Verify 18-book canon across 3 pillars & dopamind://guide/training MCP resource
const { PSYCHOLOGY_BOOKS } = await import('../server/ai/psychology_canon.mjs');
assert.equal(PSYCHOLOGY_BOOKS.length, 18, `Expected 18 books in canon, got ${PSYCHOLOGY_BOOKS.length}`);
assert.equal(PSYCHOLOGY_BOOKS.filter((b) => b.pillar === 'communication').length, 6);
assert.equal(PSYCHOLOGY_BOOKS.filter((b) => b.pillar === 'critical_thinking').length, 2);
assert.equal(PSYCHOLOGY_BOOKS.filter((b) => b.pillar === 'psychology').length, 10);

const trainingMod = await import('../server/ai/agent_training.mjs');
assert.equal(trainingMod.CORE_INTELLIGENCE_RULES.length, 10);
assert.equal(trainingMod.FEW_SHOT_TRAINING_EXAMPLES.length, 5);
const customBlock = trainingMod.buildTrainingPromptBlock({ customRules: ['Jangan pakai kata anjir'] });
assert.ok(customBlock.includes('Jangan pakai kata anjir'), 'Custom rule missing from training prompt');
const manualSummary = trainingMod.getTrainingManualSummary(['Aturan uji']);
assert.equal(manualSummary.books_count, 18);
assert.equal(manualSummary.custom_rules[0], 'Aturan uji');

const trainingRes = await client.readResource({ uri: 'dopamind://guide/training' });
assert.ok(trainingRes.contents[0].text.includes('Supercommunicators') && trainingRes.contents[0].text.includes('SALAH:'), 'MCP training guide resource incomplete');

const guideRes = await client.readResource({ uri: 'dopamind://guide/personas' });
const guideText = guideRes.contents[0].text;
assert.ok(guideText.includes('Filosofi Teras'), 'Missing Filosofi Teras in MCP guide');
assert.ok(guideText.includes('Dopamine Nation'), 'Missing Dopamine Nation in MCP guide');
assert.ok(guideText.includes('Trading in the Zone'), 'Missing Trading in the Zone in MCP guide');

// Verify story upload visibility in MCP (create story + queue story_created, then inspect via MCP!)
const testStoryId = uid('st_mcp');
const testQId = uid('mcpq_st');
db.prepare(`
  INSERT INTO stories (id, author_type, media_type, text, bg_gradient, views_count, seen_by_user, expires_at, created_at)
  VALUES (?, 'user', 'text', 'Test story untuk cek visibilitas MCP', 'from-zinc-900 to-black', 1, 1, ?, ?)
`).run(testStoryId, Date.now() + 86_400_000, Date.now());
db.prepare(`
  INSERT INTO mcp_queue (id, event_type, app, target_id, payload_json, status, created_at)
  VALUES (?, 'story_created', 'miragram', ?, ?, 'pending', ?)
`).run(testQId, testStoryId, JSON.stringify({ story_id: testStoryId, text: 'Test story untuk cek visibilitas MCP' }), Date.now());

const storiesRes = await client.callTool({ name: 'dopamind_get_stories', arguments: {} });
const storiesJson = JSON.parse(storiesRes.content[0].text);
assert.ok(storiesJson.stories.some((s) => s.id === testStoryId), 'MCP cannot see uploaded story');

const pendingRes = await client.callTool({ name: 'dopamind_get_pending_events', arguments: { limit: 10 } });
const pendingJson = JSON.parse(pendingRes.content[0].text);
assert.ok(pendingJson.events.some((e) => e.event_type === 'story_created' && e.target_id === testStoryId), 'MCP pending events missing story_created');

const replyStoryRes = await client.callTool({
  name: 'dopamind_reply_to_story',
  arguments: { story_id: testStoryId, persona_id: 'neutral', body: 'sip', delay_seconds: 120, queue_id: testQId },
});
assert.equal(JSON.parse(replyStoryRes.content[0].text).ok, true, 'MCP reply_to_story failed');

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

// Verify token usage ledger recorded automatically during MCP tool calls
const tokRow = db.prepare('SELECT COUNT(*) as c, COALESCE(SUM(total_tokens), 0) as t FROM token_usage').get();
assert.ok(tokRow.c >= 2 && tokRow.t > 0, `Expected MCP token usage logged, got ${JSON.stringify(tokRow)}`);

// Verify evaluation & word/sentence stats computation
const { computeUserEvaluation } = await import('../server/ai/psych.mjs');
const ev = computeUserEvaluation(db);
assert.ok(ev.clarity_score >= 0 && ev.clarity_score <= 100, `Invalid clarity_score: ${ev.clarity_score}`);
assert.equal(ev.dimensions.length, 5, 'Expected 5 radar dimensions');
assert.ok(ev.action_tips.length >= 3, 'Expected 3 action tips');
assert.ok(ev.community_mirror && ev.community_mirror.active_personas_count >= 42, 'Expected community_mirror active personas >= 42');
assert.ok(ev.word_stats.total_words > 0, 'Expected word stats > 0');
assert.ok(ev.word_stats.total_sentences > 0, 'Expected sentence stats > 0');
assert.ok(ev.ego_trend.length > 0, 'Expected ego trend points');
assert.equal(ev.word_stats.hour_histogram.length, 24, 'Expected 24-hour histogram');

// Verify OmniRoute testBridgeConnection & detectLocalOmniRoute return cleanly without exposing secrets
const { testBridgeConnection, detectLocalOmniRoute, extractJsonObject, getActiveAiEngine, isBridgeEnabled, OMNIROUTE_DEFAULT_BASE, OMNIROUTE_DEFAULT_MODEL } = await import('../server/ai/llm_bridge.mjs');
assert.equal(OMNIROUTE_DEFAULT_BASE, 'http://127.0.0.1:20128/v1');
assert.equal(OMNIROUTE_DEFAULT_MODEL, 'antigravity/gemini-3-flash');
const { setSetting } = await import('../server/db/db.mjs');
assert.equal(getActiveAiEngine(db), 'omniroute', 'Default AI engine must be omniroute');
assert.equal(isBridgeEnabled(db), true, 'Default OmniRoute bridge must be enabled');
setSetting(db, 'ai_engine', 'antigravity');
assert.equal(getActiveAiEngine(db), 'antigravity', 'AI engine should switch to antigravity');
assert.equal(isBridgeEnabled(db), false, 'Bridge must pause when switched to antigravity');
setSetting(db, 'ai_engine', 'omniroute');
assert.equal(isBridgeEnabled(db), true, 'Bridge must re-enable when switched back to omniroute');
assert.equal(
  extractJsonObject('```json\n{"reactions":[{"persona_id":"stoic","body":"tenang"}]}\n```').reactions[0].persona_id,
  'stoic',
  'extractJsonObject must parse fenced JSON'
);
const offTest = await testBridgeConnection({ provider: 'omniroute', endpoint: 'http://127.0.0.1:29999/v1', timeout_ms: 1200 });
assert.equal(offTest.ok, false);
assert.equal(offTest.error_code, 'ECONNREFUSED', `Expected ECONNREFUSED, got ${JSON.stringify(offTest)}`);
assert.ok(offTest.error && offTest.error.includes('29999'), 'Expected descriptive port error message');
assert.ok(!/env_key|sk-|api_key/i.test(JSON.stringify(detectLocalOmniRoute())), 'detectLocalOmniRoute must not expose secrets');

// Verify TikTok direct stream proxy helpers & safety checks
const { isValidTikTokId, buildCanonicalTikTokUrl, isSafePublicHttpsUrl } = await import('../server/media/tiktok_stream.mjs');
assert.equal(isValidTikTokId('7600204827045530901'), true);
assert.equal(isValidTikTokId('abc123'), false);
assert.equal(buildCanonicalTikTokUrl('7600204827045530901', 'https://www.tiktok.com/@iot_kita/video/7600204827045530901'), 'https://www.tiktok.com/@iot_kita/video/7600204827045530901');
assert.equal(isSafePublicHttpsUrl('https://v16m.tiktokcdn.com/video.mp4'), true);
assert.equal(isSafePublicHttpsUrl('http://127.0.0.1:20128/v1'), false);
assert.equal(isSafePublicHttpsUrl('https://192.168.1.2/video.mp4'), false);
const embedPlayerSrc = fs.readFileSync(path.resolve('src/components/media/EmbedPlayer.tsx'), 'utf8');
assert.ok(embedPlayerSrc.includes('/api/tiktok/stream/'), 'EmbedPlayer must stream TikTok videos inline via local proxy');
const miragramSrc = fs.readFileSync(path.resolve('src/apps/miragram/MiragramApp.tsx'), 'utf8');
assert.ok(miragramSrc.includes('startReplyToComment') && miragramSrc.includes('parent_id:'), 'MiragramApp must support threaded comment replies (Balas)');
const tiktoxinSrc = fs.readFileSync(path.resolve('src/apps/tiktoxin/TikToxinApp.tsx'), 'utf8');
assert.ok(tiktoxinSrc.includes('snap-y snap-mandatory'), 'TikToxinApp must use vertical snap-scroll feed');
assert.ok(!tiktoxinSrc.includes('↑ Prev') && !tiktoxinSrc.includes('Next ↓'), 'TikToxinApp must not render Prev/Next footer buttons');
const mainActivitySrc = fs.readFileSync(path.resolve('android/app/src/main/java/com/dopamind/app/MainActivity.kt'), 'utf8');
assert.ok(mainActivitySrc.includes('WindowInsetsControllerCompat') && mainActivitySrc.includes('statusBars()') && mainActivitySrc.includes('LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES'), 'MainActivity.kt must configure immersive status bar hiding and shortEdges cutout');

// Verify all 4 transparent brand logo PNGs exist in public/logos/
for (const brand of ['dopamind', 'tiktoxin', 'chatarsis', 'miragram']) {
  const lp = path.resolve('public', 'logos', `${brand}.png`);
  assert.ok(fs.existsSync(lp) && fs.statSync(lp).size > 2000, `Missing logo file: ${lp}`);
}

// Verify Offline Catch-Up Time-Anchored Delivery (sent 60m ago -> reply timestamp authentically mid-offline!)
setSetting(db, 'timing_mode', 'realistic');
setSetting(db, 'last_mcp_heartbeat', 0);
const tNow = Date.now();
const origin60mAgo = tNow - 60 * 60_000;
const offMsgId = uid('msg_off');
const offQId = uid('mcpq_off');
db.prepare(`
  INSERT INTO chat_messages (
    id, thread_id, sender_type, persona_id, body, media_type,
    reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, created_at
  ) VALUES (?, 'thread_realist', 'user', NULL, 'Bro tadi gue abis cutloss kecil tapi hati masih panas', 'text', '[]', '', 'delivered', 'delivered', ?, ?, ?)
`).run(offMsgId, origin60mAgo, origin60mAgo, origin60mAgo);
db.prepare(`
  INSERT INTO mcp_queue (id, event_type, app, target_id, thread_id, payload_json, status, created_at)
  VALUES (?, 'chat_message', 'chatarsis', ?, 'thread_realist', ?, 'pending', ?)
`).run(offQId, offMsgId, JSON.stringify({ user_message_id: offMsgId, user_message: 'Bro tadi gue abis cutloss kecil tapi hati masih panas' }), origin60mAgo);
const offHandled = await runInteractiveFallbackTick(db, null);
assert.ok(offHandled >= 1, 'Expected offline catch-up to handle backdated event');
runDeliveryTick(db);
const offReply = db.prepare(`SELECT * FROM chat_messages WHERE reply_to_id = ?`).get(offMsgId);
assert.ok(offReply, 'Expected persona reply to backdated offline message');
assert.equal(offReply.status, 'delivered', 'Offline catch-up reply should be delivered immediately');
assert.equal(offReply.created_at, offReply.delivered_at, 'created_at should match authentic mid-offline delivered_at');
assert.ok(
  offReply.created_at >= origin60mAgo + 60_000 && offReply.created_at <= tNow - 60_000,
  `Expected authentic mid-offline timestamp between +1m and -1m of now, got offset ${(offReply.created_at - origin60mAgo)/60000}m`
);
const realistThread = db.prepare(`SELECT last_message_at FROM chat_threads WHERE id = 'thread_realist'`).get();
assert.ok(realistThread.last_message_at >= offReply.created_at, 'Thread last_message_at should advance to reply timestamp');

// Verify NO instant unsolicited reply in realistic mode (fresh message 50s ago clears 45s grace window yet stays scheduled, NOT prematurely read!)
const origin50sAgo = Date.now() - 50_000;
const freshMsgId = uid('msg_fresh');
const freshQId = uid('mcpq_fresh');
db.prepare(`
  INSERT INTO chat_messages (
    id, thread_id, sender_type, persona_id, body, media_type,
    reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, created_at
  ) VALUES (?, 'thread_stoic', 'user', NULL, 'Lagi mikirin arah hidup pelan pelan nih', 'text', '[]', '', 'delivered', 'delivered', ?, ?, ?)
`).run(freshMsgId, origin50sAgo, origin50sAgo, origin50sAgo);
db.prepare(`
  INSERT INTO mcp_queue (id, event_type, app, target_id, thread_id, payload_json, status, created_at)
  VALUES (?, 'chat_message', 'chatarsis', ?, 'thread_stoic', ?, 'pending', ?)
`).run(freshQId, freshMsgId, JSON.stringify({ user_message_id: freshMsgId, user_message: 'Lagi mikirin arah hidup pelan pelan nih' }), origin50sAgo);
await runInteractiveFallbackTick(db, null);
runDeliveryTick(db);
const freshReply = db.prepare(`SELECT * FROM chat_messages WHERE reply_to_id = ?`).get(freshMsgId);
assert.ok(freshReply, 'Expected scheduled reply for realistic fresh message');
assert.equal(freshReply.status, 'scheduled', 'Fresh message in realistic mode must NOT reply instantaneously');
assert.ok(freshReply.deliver_at >= origin50sAgo + 90_000, `Realistic delay too short: ${(freshReply.deliver_at - origin50sAgo)/1000}s`);
assert.equal(db.prepare(`SELECT tick_status FROM chat_messages WHERE id = ?`).get(freshMsgId).tick_status, 'delivered', 'Fresh message must NOT prematurely turn blue read');

// Verify official TikTok / Instagram embed parser (Opsi B)
const { parseSocialEmbed } = await import('../src/lib/embed.ts');
const ttEm = parseSocialEmbed('https://www.tiktok.com/@scout2015/video/6718335390845095173');
assert.equal(ttEm?.provider, 'tiktok');
assert.equal(ttEm?.id, '6718335390845095173');
assert.ok(ttEm?.embedUrl.startsWith('https://www.tiktok.com/player/v1/6718335390845095173'));
const igEm = parseSocialEmbed('https://www.instagram.com/reel/CxYz123_ab/');
assert.equal(igEm?.provider, 'instagram');
assert.equal(igEm?.embedUrl, 'https://www.instagram.com/reel/CxYz123_ab/embed/');
assert.equal(parseSocialEmbed('https://evil.example.com/video/123'), null);

// Verify zero-tracking privacy & Android hardening invariants
const indexHtml = fs.readFileSync(path.resolve('index.html'), 'utf8');
assert.ok(!/fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(indexHtml), 'index.html must not call external Google Fonts');
const mainKt = fs.readFileSync(path.resolve('android/app/src/main/java/com/dopamind/app/MainActivity.kt'), 'utf8');
assert.ok(!mainKt.includes('fun readClipboard'), 'MainActivity must not expose silent readClipboard');
assert.ok(mainKt.includes('safeBrowsingEnabled = true'), 'WebView should enable Safe Browsing');
assert.ok(mainKt.includes('setGeolocationEnabled(false)'), 'WebView must disable geolocation');
assert.ok(mainKt.includes('onShowFileChooser'), 'MainActivity should support native file chooser');
const manifestXml = fs.readFileSync(path.resolve('android/app/src/main/AndroidManifest.xml'), 'utf8');
assert.ok(manifestXml.includes('android:allowBackup="false"'), 'AndroidManifest must disable backup');
for (const badPerm of ['ACCESS_FINE_LOCATION', 'READ_CONTACTS', 'READ_PHONE_STATE', 'AD_ID', 'ACCESS_WIFI_STATE', 'MODIFY_AUDIO_SETTINGS']) {
  assert.ok(!manifestXml.includes(badPerm), `AndroidManifest should not request ${badPerm}`);
}
const embedTsx = fs.readFileSync(path.resolve('src/components/media/EmbedPlayer.tsx'), 'utf8');
assert.ok(embedTsx.includes('referrerPolicy') && embedTsx.includes('MEASURE') && embedTsx.includes('Putar Ulang'), 'EmbedPlayer must include referrerPolicy, dynamic MEASURE height, and inline replay');
const embedTs = fs.readFileSync(path.resolve('src/lib/embed.ts'), 'utf8');
assert.ok(embedTs.includes('embed_from=oembed') && embedTs.includes('embedV2Url'), 'embed.ts should include official oEmbed param and v2 fallback');
const uploadTsx = fs.readFileSync(path.resolve('src/components/modals/UploadModal.tsx'), 'utf8');
assert.ok(uploadTsx.includes("'4:3'"), 'UploadModal should support 4:3 aspect ratio');

// Verify Chatarsis 2026 seed v20, Dopamind AI neutrality, channels, calls & user-scheduled delivery
const aiPersona = db.prepare(`SELECT id, weight FROM personas WHERE id = 'dopamind_ai'`).get();
assert.ok(aiPersona && aiPersona.weight === 0, 'dopamind_ai persona must exist with weight === 0');
const aiThread = db.prepare(`SELECT id, thread_type FROM chat_threads WHERE id = 'thread_dopamind_ai'`).get();
assert.equal(aiThread?.thread_type, 'ai', 'thread_dopamind_ai must have thread_type=ai');
const selfThread = db.prepare(`SELECT id, thread_type FROM chat_threads WHERE id = 'thread_self'`).get();
assert.equal(selfThread?.thread_type, 'self', 'thread_self must have thread_type=self');
const chanCount = db.prepare(`SELECT COUNT(*) as c FROM chat_threads WHERE thread_type = 'channel'`).get().c;
assert.ok(chanCount >= 3, `Expected >=3 seeded channels, got ${chanCount}`);
const callCount = db.prepare(`SELECT COUNT(*) as c FROM call_logs`).get().c;
assert.ok(callCount >= 6, `Expected >=6 seeded call_logs, got ${callCount}`);

const chAppSrc = fs.readFileSync(path.resolve('src/apps/chatarsis/ChatarsisApp.tsx'), 'utf8');
const chSheetsSrc = fs.readFileSync(path.resolve('src/apps/chatarsis/ChatarsisSheets.tsx'), 'utf8');
for (const sym of ['ScheduleMessageSheet', 'AttachMediaSheet', 'UpdatesTabView', 'CommunitiesTabView', 'CallsTabView', 'ChatarsisSettingsView', 'Dopamind AI']) {
  assert.ok(chAppSrc.includes(sym) || chSheetsSrc.includes(sym), `Chatarsis 2026 missing ${sym}`);
}
assert.ok(chAppSrc.includes('variant="whatsapp"'), 'ChatarsisApp must pass variant="whatsapp" to StoryViewerModal');

// Verify user-scheduled message delivers cleanly without bumping unread_count and queues mcp_queue
const schedUnreadBefore = db.prepare(`SELECT unread_count FROM chat_threads WHERE id = 'thread_stoic'`).get().unread_count;
const schedMsgId = uid('msg_usched');
const dueTs = Date.now() - 2000;
db.prepare(`
  INSERT INTO chat_messages (
    id, thread_id, sender_type, persona_id, body, media_type, reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, created_at
  ) VALUES (?, 'thread_stoic', 'user', NULL, 'Tes pesan terjadwal dari user', 'text', '[]', '', 'sent', 'scheduled', ?, NULL, ?)
`).run(schedMsgId, dueTs, dueTs - 5000);
runDeliveryTick(db);
const schedAfter = db.prepare(`SELECT status, tick_status FROM chat_messages WHERE id = ?`).get(schedMsgId);
assert.equal(schedAfter.status, 'delivered', 'User-scheduled message must be delivered when due');
assert.equal(db.prepare(`SELECT unread_count FROM chat_threads WHERE id = 'thread_stoic'`).get().unread_count, schedUnreadBefore, 'User-scheduled message must NOT bump unread_count');
assert.ok(db.prepare(`SELECT id FROM mcp_queue WHERE target_id = ?`).get(schedMsgId), 'User-scheduled message must enqueue mcp_queue for persona thread');

await client.close();
db.close();
fs.rmSync(tmpDir, { recursive: true, force: true });
console.log('ALL DOPAMIND SELF-CHECKS PASSED ✅');
