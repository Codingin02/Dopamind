// Strict local-midnight (00:00) streak engine.
// A streak unlocks/increments ONLY after >= 5 dialogue bubbles today with both user & persona speaking.

export function localDateKey(ts = Date.now()) {
  const d = new Date(Number(ts) || Date.now());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function startOfLocalDayMs(ts = Date.now()) {
  const d = new Date(Number(ts) || Date.now());
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function yesterdayLocalDateKey(now = Date.now()) {
  const d = new Date(startOfLocalDayMs(now) - 12 * 3_600_000);
  return localDateKey(d.getTime());
}

export function expireStaleStreaks(db, now = Date.now()) {
  const today = localDateKey(now);
  const yesterday = yesterdayLocalDateKey(now);
  const info = db.prepare(`
    UPDATE chat_threads
    SET streak_count = 0, streak_last_day = NULL
    WHERE streak_count > 0
      AND (streak_last_day IS NULL OR streak_last_day NOT IN (?, ?))
  `).run(today, yesterday);
  return info.changes || 0;
}

export function getDailyBubbleStats(db, threadId, now = Date.now()) {
  const dayStart = startOfLocalDayMs(now);
  const dayEnd = dayStart + 86_400_000;
  const rows = db.prepare(`
    SELECT sender_type, COUNT(*) as c
    FROM chat_messages
    WHERE thread_id = ?
      AND status = 'delivered'
      AND sender_type IN ('user', 'persona')
      AND created_at >= ? AND created_at < ?
    GROUP BY sender_type
  `).all(threadId, dayStart, dayEnd);
  let userCount = 0;
  let personaCount = 0;
  for (const r of rows) {
    if (r.sender_type === 'user') userCount = Number(r.c || 0);
    if (r.sender_type === 'persona') personaCount = Number(r.c || 0);
  }
  return {
    total: userCount + personaCount,
    userCount,
    personaCount,
  };
}

export function evaluateAndBumpStreak(db, threadId, now = Date.now(), broadcast = null) {
  const thread = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(threadId);
  if (!thread) return { streak_count: 0, unlocked: false, daily_bubbles: 0 };

  db.prepare('UPDATE chat_threads SET last_message_at = MAX(last_message_at, ?) WHERE id = ?').run(now, threadId);

  const today = localDateKey(now);
  const yesterday = yesterdayLocalDateKey(now);
  let curCount = Number(thread.streak_count || 0);
  let curLastDay = thread.streak_last_day || null;

  if (curCount > 0 && curLastDay !== today && curLastDay !== yesterday) {
    curCount = 0;
    curLastDay = null;
    db.prepare('UPDATE chat_threads SET streak_count = 0, streak_last_day = NULL WHERE id = ?').run(threadId);
  }

  const stats = getDailyBubbleStats(db, threadId, now);
  if (stats.total >= 5 && stats.userCount >= 1 && stats.personaCount >= 1 && curLastDay !== today) {
    const nextStreak = curLastDay === yesterday ? curCount + 1 : 1;
    db.prepare('UPDATE chat_threads SET streak_count = ?, streak_last_day = ? WHERE id = ?').run(
      nextStreak,
      today,
      threadId
    );
    const persona = thread.persona_id
      ? db.prepare('SELECT id, display_name, initials, avatar_gradient FROM personas WHERE id = ?').get(thread.persona_id)
      : null;
    if (broadcast) {
      broadcast({
        type: 'streak_unlocked',
        thread_id: threadId,
        app: thread.app || 'chatarsis',
        partner_name: persona?.display_name || thread.title,
        partner_initials: persona?.initials || thread.initials || 'DM',
        partner_gradient: persona?.avatar_gradient || thread.avatar_gradient || 'from-orange-600 to-rose-700',
        streak_count: nextStreak,
        daily_bubbles: stats.total,
      });
    }
    return {
      streak_count: nextStreak,
      unlocked: true,
      daily_bubbles: stats.total,
    };
  }

  return {
    streak_count: curCount,
    unlocked: false,
    daily_bubbles: stats.total,
  };
}
