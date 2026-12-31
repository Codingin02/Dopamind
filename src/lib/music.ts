export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  mood: string;
  url: string;
}

/** Built-in royalty-free local loops matching common TikTok / Reels / WhatsApp Status moods. */
export const MUSIC_LIBRARY: MusicTrack[] = [
  {
    id: 'lofi-malam',
    title: 'Lo-fi Malam',
    artist: 'Dopamind Sessions',
    mood: 'Santai · Malam',
    url: '/seed/audio/lofi-malam.mp3',
  },
  {
    id: 'rain-calm',
    title: 'Hujan Pelan',
    artist: 'Ambient Ruang',
    mood: 'Tenang · Refleksi',
    url: '/seed/audio/rain-calm.mp3',
  },
  {
    id: 'morning-acoustic',
    title: 'Kopi & Pagi',
    artist: 'Akustik Lokal',
    mood: 'Hangat · Pagi',
    url: '/seed/audio/morning-acoustic.mp3',
  },
  {
    id: 'gym-drive',
    title: 'Tempo 124 (Drive)',
    artist: 'Run Club Loop',
    mood: 'Energi · Olahraga',
    url: '/seed/audio/gym-drive.mp3',
  },
  {
    id: 'city-synth',
    title: 'Lampu Kota 23:00',
    artist: 'Midnight Synth',
    mood: 'Tech · Fokus',
    url: '/seed/audio/city-synth.mp3',
  },
  {
    id: 'focus-beat',
    title: 'Catatan Tenang',
    artist: 'Study Tape',
    mood: 'Belajar · Minimal',
    url: '/seed/audio/focus-beat.mp3',
  },
];

export function findMusicTrack(url?: string | null, title?: string | null): MusicTrack | null {
  if (url) {
    const byUrl = MUSIC_LIBRARY.find((m) => m.url === url);
    if (byUrl) return byUrl;
  }
  if (title) {
    const low = title.toLowerCase();
    const byTitle = MUSIC_LIBRARY.find((m) => low.includes(m.title.toLowerCase()));
    if (byTitle) return byTitle;
  }
  return null;
}

export async function fetchAllMusicTracks(): Promise<MusicTrack[]> {
  try {
    const res = await fetch('/api/library/stats');
    const data = await res.json();
    const extra: MusicTrack[] = Array.isArray(data?.audio_tracks) ? data.audio_tracks : [];
    const seen = new Set(MUSIC_LIBRARY.map((m) => m.url));
    return [...extra.filter((t) => t.url && !seen.has(t.url)), ...MUSIC_LIBRARY];
  } catch {
    return MUSIC_LIBRARY;
  }
}
