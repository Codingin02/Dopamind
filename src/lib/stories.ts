import type { Story } from './types';

export interface StoryGroup {
  authorKey: string;
  author_type: 'user' | 'persona';
  author_persona_id: string | null;
  persona: Story['persona'];
  stories: Story[];
  hasUnseen: boolean;
  hasCloseFriends: boolean;
  latestAt: number;
}

/**
 * Group stories strictly by author so each agent appears under ONE avatar ring
 * (with segmented progress bars only for that author's stories inside the viewer).
 */
export function groupStoriesByAuthor(stories: Story[]): StoryGroup[] {
  const map = new Map<string, StoryGroup>();
  for (const s of stories) {
    const key = s.author_type === 'user' ? '__user__' : `p:${s.author_persona_id || s.id}`;
    let g = map.get(key);
    if (!g) {
      g = {
        authorKey: key,
        author_type: s.author_type,
        author_persona_id: s.author_persona_id,
        persona: s.persona,
        stories: [],
        hasUnseen: false,
        hasCloseFriends: false,
        latestAt: s.created_at,
      };
      map.set(key, g);
    }
    g.stories.push(s);
    if (!s.seen_by_user) g.hasUnseen = true;
    if (s.close_friends) g.hasCloseFriends = true;
    if (s.created_at > g.latestAt) g.latestAt = s.created_at;
  }

  const groups = [...map.values()].map((g) => ({
    ...g,
    stories: [...g.stories].sort((a, b) => a.created_at - b.created_at),
  }));

  groups.sort((a, b) => {
    if (a.author_type === 'user' && b.author_type !== 'user') return -1;
    if (b.author_type === 'user' && a.author_type !== 'user') return 1;
    if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
    return b.latestAt - a.latestAt;
  });

  return groups;
}
