export type AppKey = 'hub' | 'tiktoxin' | 'chatarsis' | 'miragram';
export type TimingMode = 'realistic' | 'fast' | 'instant';
export type AiEngine = 'omniroute' | 'antigravity';

export interface Persona {
  id: string;
  handle: string;
  display_name: string;
  archetype: string;
  short_label: string;
  category: 'core' | 'specialist' | 'bridge';
  role_summary: string;
  voice_guide: string;
  accent_color: string;
  avatar_gradient: string;
  initials: string;
  bio: string;
  weight: number;
  min_delay_sec: number;
  max_delay_sec: number;
  reaction_bias: string;
  active: number;
  verified: number;
  chat_style?: string;
  chat_style_note?: string;
}

export interface RepostReply {
  id: string;
  repost_id: string;
  author_type: 'user' | 'persona';
  author_persona_id: string | null;
  persona: Persona | null;
  body: string;
  created_at: number;
}

export interface RepostItem {
  id: string;
  target_type: 'post' | 'story';
  target_id: string;
  app: 'tiktoxin' | 'miragram' | 'chatarsis';
  author_type: 'user' | 'persona';
  author_persona_id: string | null;
  persona: Persona | null;
  note: string;
  likes_count: number;
  user_liked: number;
  replies: RepostReply[];
  created_at: number;
}

export interface UserProfile {
  handle: string;
  display_name: string;
  bio: string;
  avatar_color: string;
  avatar_initials: string;
  followers: number;
  following: number;
  location: string;
  birth_date?: string;
  hobbies?: string;
  interests?: string[];
  goals?: string[];
}

export interface AppStateOverview {
  timing_mode: TimingMode;
  theme: 'dark' | 'light';
  chat_theme?: 'default' | 'midnight' | 'forest' | 'slate' | 'warm';
  interactive_fallback?: boolean;
  ai_engine: AiEngine;
  custom_agent_rules?: string[];
  spoiler_tags: boolean;
  sound_enabled: boolean;
  onboarding_done: boolean;
  followed_personas?: string[];
  user_profile: UserProfile;
  llm_bridge: {
    enabled: boolean;
    provider: 'omniroute' | 'gemini' | 'openai' | 'ollama';
    endpoint: string;
    model: string;
    api_key: string;
    has_key?: boolean;
    using_env_auth?: boolean;
  };
  last_mcp_heartbeat: number | null;
  counts: {
    pending_mcp: number;
    scheduled_total: number;
    scheduled_comments: number;
    scheduled_messages: number;
    scheduled_reactions: number;
    unread_notifications: number;
    unread_chats: number;
    unread_by_app?: { chatarsis: number; miragram: number; tiktoxin: number };
  };
  avg_ego_heat: number;
  max_streak?: number;
}

export interface PostComment {
  id: string;
  post_id: string;
  parent_id: string | null;
  author_type: 'user' | 'persona';
  persona_id: string | null;
  persona: Persona | null;
  body: string;
  sentiment: string;
  psych_tag: string;
  likes_count: number;
  user_liked: number;
  status: string;
  deliver_at: number;
  created_at: number;
}

export interface Post {
  id: string;
  app: 'tiktoxin' | 'miragram';
  author_type: 'user' | 'persona';
  author_persona_id: string | null;
  author_persona: Persona | null;
  media_type: 'video' | 'image' | 'text' | 'carousel';
  media_urls: string[];
  aspect_ratio?: 'auto' | '1:1' | '4:5' | '4:3' | '9:16' | '16:9';
  bg_gradient: string;
  title: string;
  caption: string;
  hashtags: string[];
  music_title: string;
  music_url?: string | null;
  domain: string;
  domain_label: string;
  psych_patterns: string[];
  psych_pattern_labels: string[];
  ego_heat: number;
  likes_count: number;
  user_liked: number;
  saved: number;
  reposts_count: number;
  user_reposted: number;
  shares_count: number;
  views_count: number;
  target_views: number;
  mcp_status: string;
  is_seed: number;
  created_at: number;
  comments: PostComment[];
  comments_count: number;
  scheduled_count: number;
  next_delivery_at: number | null;
  seen_ignore_count: number;
  repost_notes_count?: number;
  latest_repost?: {
    id: string;
    author_type: 'user' | 'persona';
    author_persona_id: string | null;
    author_name: string;
    note: string;
    likes_count: number;
    created_at: number;
  } | null;
}

export interface Story {
  id: string;
  app?: 'tiktoxin' | 'miragram' | 'chatarsis';
  author_type: 'user' | 'persona';
  author_persona_id: string | null;
  persona: Persona | null;
  media_type: string;
  media_url: string | null;
  text: string;
  caption?: string;
  music_title?: string;
  music_url?: string | null;
  bg_gradient: string;
  views_count: number;
  seen_by_user: number;
  likes_count?: number;
  user_liked?: number;
  reposts_count?: number;
  user_reposted?: number;
  repost_of_id?: string | null;
  close_friends?: number;
  expires_at: number;
  created_at: number;
}

export interface ChatThread {
  id: string;
  app?: 'chatarsis' | 'miragram' | 'tiktoxin';
  kind: 'direct' | 'group';
  thread_type?: 'chat' | 'self' | 'ai' | 'channel' | 'community_announce' | 'community_group';
  community_id?: string | null;
  disappearing_sec?: number;
  is_favorite?: number;
  title: string;
  description: string;
  persona_id: string | null;
  persona: Persona | null;
  member_ids: string[];
  avatar_gradient: string;
  initials: string;
  pinned: number;
  archived?: number;
  muted?: number;
  streak_count?: number;
  streak_last_day?: string | null;
  daily_bubbles_today?: number;
  unread_count: number;
  last_message_at: number;
  last_message: {
    id: string;
    sender_type: string;
    persona: Persona | null;
    body: string;
    media_type: string;
    tick_status: string;
    created_at: number;
  } | null;
  typing_persona: Persona | null;
  scheduled_count: number;
  is_online?: boolean;
  last_seen_at?: number | null;
}

export interface ChatMessage {
  id: string;
  thread_id: string;
  sender_type: 'user' | 'persona' | 'system';
  persona_id: string | null;
  persona: Persona | null;
  body: string;
  media_type: string;
  media_url: string | null;
  ref_post_id: string | null;
  ref_post: {
    id: string;
    app: string;
    title: string;
    caption: string;
    media_type: string;
    media_urls_json: string;
  } | null;
  reply_to_id: string | null;
  reactions: string[];
  psych_tag: string;
  pinned?: number;
  starred?: number;
  edited?: number;
  deleted?: number;
  is_hd?: number;
  view_once?: number;
  view_once_opened?: number;
  meta?: Record<string, any>;
  tick_status: 'sent' | 'delivered' | 'read';
  created_at: number;
}

export interface CommunityItem {
  id: string;
  name: string;
  description: string;
  avatar_gradient: string;
  initials: string;
  active: number;
  allow_member_add: number;
  allow_member_groups: number;
  created_at: number;
  groups: (ChatThread & { last_message?: { body: string; sender_type: string; created_at: number } | null })[];
}

export interface CallLogItem {
  id: string;
  thread_id: string | null;
  persona_id: string | null;
  display_name: string;
  initials: string;
  avatar_gradient: string;
  call_type: 'voice' | 'video';
  direction: 'outgoing' | 'incoming';
  status: 'answered' | 'missed' | 'scheduled';
  duration_sec: number;
  scheduled_at: number | null;
  created_at: number;
}

export interface NotificationItem {
  id: string;
  app: string;
  type: string;
  actor_persona_id: string | null;
  persona: Persona | null;
  target_type: string;
  target_id: string;
  preview: string;
  read: number;
  created_at: number;
}

export interface AnalyticsData {
  overview: AppStateOverview;
  by_domain: { domain: string; label: string; count: number; avg_heat: number }[];
  top_patterns: { pattern: string; label: string; count: number }[];
  persona_stats: { id: string; display_name: string; short_label: string; accent_color: string; delivered_count: number }[];
  recent_telemetry: {
    id: string;
    source_app: string;
    domain_label: string;
    patterns: string[];
    ego_heat: number;
    reflection_summary: string;
    grounding_prompt: string;
    created_by: string;
    created_at: number;
  }[];
  posts_count: { app: string; c: number }[];
  evaluation?: {
    clarity_score?: number;
    dimensions?: { key: string; label: string; score: number }[];
    action_tips?: string[];
    community_mirror?: {
      total_comments_received: number;
      top_challenger: { id: string; display_name: string; handle: string; accent_color: string; c: number } | null;
      top_supporter: { id: string; display_name: string; handle: string; accent_color: string; c: number } | null;
      active_personas_count: number;
    };
    ego_trend: {
      index: number;
      ego_heat: number;
      source_app: string;
      domain_label: string;
      date_label: string;
      summary: string;
    }[];
    balance: {
      wrong_count: number;
      right_count: number;
      wrong_reasons: { pattern: string; label: string; count: number }[];
      right_reasons: { pattern: string; label: string; count: number }[];
      wrong_examples: { app: string; domain_label: string; ego_heat: number; text: string }[];
      right_examples: { app: string; domain_label: string; ego_heat: number; text: string }[];
    };
    word_stats: {
      total_entries: number;
      total_words: number;
      total_sentences: number;
      avg_words_per_entry: number;
      avg_words_per_sentence: number;
      ego_word_count: number;
      reflection_word_count: number;
      top_words: { word: string; count: number }[];
      hour_histogram: { hour: number; count: number }[];
    };
  };
  token_stats?: {
    total_calls: number;
    total_tokens: number;
    estimated_calls: number;
    exact_calls: number;
    mcp_tokens: number;
    omniroute_tokens: number;
    by_source: { source: string; calls: number; input_tokens: number; output_tokens: number; total_tokens: number }[];
    recent_logs: {
      id: string;
      source: string;
      tool_name: string;
      model_label: string;
      input_tokens: number;
      output_tokens: number;
      total_tokens: number;
      is_estimated: number;
      created_at: number;
    }[];
  };
}
