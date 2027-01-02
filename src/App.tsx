import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, playSoftTick } from './lib/api';
import { isAndroidClient, initNativeAndroidChrome } from './lib/platform';
import type {
  AiEngine,
  AppKey,
  AppStateOverview,
  ChatThread,
  NotificationItem,
  Persona,
  Post,
  Story,
} from './lib/types';
import { TikToxinApp } from './apps/tiktoxin/TikToxinApp';
import { ChatarsisApp } from './apps/chatarsis/ChatarsisApp';
import { MiragramApp } from './apps/miragram/MiragramApp';
import { UploadModal } from './components/modals/UploadModal';
import { ShareModal } from './components/modals/ShareModal';
import { CommandCenter } from './components/layout/CommandCenter';
import { WeeklyWrapped } from './components/modals/WeeklyWrapped';
import { DopamindLogo } from './components/layout/DopamindLogo';
import { LauncherHub } from './components/layout/LauncherHub';
import { OnboardingModal } from './components/modals/OnboardingModal';
import { RepostModal } from './components/modals/RepostModal';
import { PersonaProfileModal } from './components/modals/PersonaProfileModal';
import { StreakCelebrationModal, type StreakModalPayload } from './components/modals/StreakCelebrationModal';

export const App: React.FC = () => {
  const [activeApp, setActiveApp] = useState<AppKey>('hub');
  const [state, setState] = useState<AppStateOverview | null>(null);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [tiktoxinPosts, setTiktoxinPosts] = useState<Post[]>([]);
  const [miragramPosts, setMiragramPosts] = useState<Post[]>([]);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [stories, setStories] = useState<Story[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadApp, setUploadApp] = useState<'tiktoxin' | 'miragram'>('tiktoxin');
  const [sharePost, setSharePost] = useState<Post | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandTab, setCommandTab] = useState<'mcp' | 'telemetry' | 'personas' | 'settings'>('mcp');
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileModalMode, setProfileModalMode] = useState<'onboarding' | 'edit'>('edit');
  const [repostTarget, setRepostTarget] = useState<{ type: 'post' | 'story'; id: string; app: 'tiktoxin' | 'miragram' | 'chatarsis'; preview: string } | null>(null);
  const [profilePersonaId, setProfilePersonaId] = useState<string | null>(null);
  const [streakModal, setStreakModal] = useState<StreakModalPayload | null>(null);
  const [weekendRecapReady, setWeekendRecapReady] = useState(false);
  const [omniOfflineBanner, setOmniOfflineBanner] = useState(false);
  const [omniBannerDismissed, setOmniBannerDismissed] = useState(false);
  const [launchingOmniBanner, setLaunchingOmniBanner] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [sessionSec, setSessionSec] = useState(0);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);
  const [focusTarget, setFocusTarget] = useState<{
    app: 'tiktoxin' | 'miragram';
    postId: string;
    openComments?: boolean;
    ts: number;
  } | null>(null);
  const soundEnabledRef = useRef(false);
  const onboardingCheckedRef = useRef(false);
  const childBackHandlerRef = useRef<(() => boolean) | null>(null);
  const registerBackHandler = useCallback((fn: (() => boolean) | null) => {
    childBackHandlerRef.current = fn;
  }, []);
  const allPostsIndex = React.useMemo(
    () => [...tiktoxinPosts, ...miragramPosts],
    [tiktoxinPosts, miragramPosts]
  );

  // Apply native Android fullscreen safe insets on startup
  useEffect(() => {
    initNativeAndroidChrome();
  }, []);

  // Ctrl+K quick jump to Command Center / Cermin Ego from anywhere
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandTab('telemetry');
        setCommandOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Android native back button event handler — closes active sheet/room/input first before returning to app home or Hub
  useEffect(() => {
    const onBack = (e: Event) => {
      if (streakModal) { e.preventDefault(); setStreakModal(null); return; }
      if (profilePersonaId) { e.preventDefault(); setProfilePersonaId(null); return; }
      if (commandOpen) { e.preventDefault(); setCommandOpen(false); return; }
      if (uploadOpen) { e.preventDefault(); setUploadOpen(false); return; }
      if (sharePost) { e.preventDefault(); setSharePost(null); return; }
      if (repostTarget) { e.preventDefault(); setRepostTarget(null); return; }
      if (wrappedOpen) { e.preventDefault(); setWrappedOpen(false); return; }
      if (profileModalOpen) { e.preventDefault(); setProfileModalOpen(false); return; }
      if (childBackHandlerRef.current?.()) {
        const ae = document.activeElement as HTMLElement | null;
        if (ae && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName)) ae.blur();
        e.preventDefault();
        return;
      }
      const ae = document.activeElement as HTMLElement | null;
      if (ae && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName)) {
        ae.blur();
        e.preventDefault();
        return;
      }
      if (activeApp !== 'hub') { e.preventDefault(); setActiveApp('hub'); }
    };
    window.addEventListener('dopamind:back', onBack);
    return () => window.removeEventListener('dopamind:back', onBack);
  }, [streakModal, profilePersonaId, commandOpen, uploadOpen, sharePost, repostTarget, wrappedOpen, profileModalOpen, activeApp]);

  // Gentle anti-doomscroll awareness timer inside social apps
  useEffect(() => {
    if (activeApp === 'hub') {
      setSessionSec(0);
      setNudgeDismissed(false);
      return;
    }
    const id = window.setInterval(() => setSessionSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [activeApp]);

  useEffect(() => {
    soundEnabledRef.current = Boolean(state?.sound_enabled);
  }, [state?.sound_enabled]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  const refreshBootstrap = useCallback(async () => {
    const data = await api<{ state: AppStateOverview; personas: Persona[] }>('/api/bootstrap');
    setState(data.state);
    setPersonas(data.personas);
    document.documentElement.classList.toggle('dark', data.state.theme === 'dark');
    document.documentElement.classList.toggle('light', data.state.theme === 'light');
    if (!onboardingCheckedRef.current) {
      onboardingCheckedRef.current = true;
      if (!data.state.onboarding_done) {
        setProfileModalMode('onboarding');
        setProfileModalOpen(true);
      }
    }
  }, []);

  const refreshPosts = useCallback(async (opts?: { shuffle?: boolean; app?: 'tiktoxin' | 'miragram' }) => {
    const qs = isAndroidClient() ? '&platform=android' : '';
    const shuffleFeed = (list: Post[]) => {
      const userRecent = list.filter((p) => p.author_type === 'user').slice(0, 1);
      const userIds = new Set(userRecent.map((p) => p.id));
      const rest = list.filter((p) => !userIds.has(p.id));
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [rest[i], rest[j]] = [rest[j], rest[i]];
      }
      return [...userRecent, ...rest];
    };
    const [tt, ig] = await Promise.all([
      api<{ posts: Post[] }>(`/api/posts?app=tiktoxin${qs}`),
      api<{ posts: Post[] }>(`/api/posts?app=miragram${qs}`),
    ]);
    setTiktoxinPosts(opts?.shuffle && (!opts.app || opts.app === 'tiktoxin') ? shuffleFeed(tt.posts) : tt.posts);
    setMiragramPosts(opts?.shuffle && (!opts.app || opts.app === 'miragram') ? shuffleFeed(ig.posts) : ig.posts);
  }, []);

  const openInternalPost = useCallback(
    (postId: string, preferredApp?: 'tiktoxin' | 'miragram', openComments = false) => {
      const found = [...tiktoxinPosts, ...miragramPosts].find((p) => p.id === postId);
      const targetApp: 'tiktoxin' | 'miragram' = found?.app || preferredApp || 'tiktoxin';
      setActiveApp(targetApp);
      setFocusTarget({ app: targetApp, postId, openComments, ts: Date.now() });
    },
    [tiktoxinPosts, miragramPosts]
  );

  const refreshChats = useCallback(async () => {
    const data = await api<{ threads: ChatThread[] }>('/api/chats?app=all');
    setThreads(data.threads);
    setActiveThreadId((prev) => prev || data.threads.find((t) => (t.app || 'chatarsis') === 'chatarsis')?.id || data.threads[0]?.id || null);
  }, []);

  const refreshStories = useCallback(async () => {
    const data = await api<{ stories: Story[] }>('/api/stories');
    setStories(data.stories);
  }, []);

  const refreshNotifs = useCallback(async () => {
    const data = await api<{ notifications: NotificationItem[] }>('/api/notifications');
    setNotifications(data.notifications);
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.all([refreshBootstrap(), refreshPosts(), refreshChats(), refreshStories(), refreshNotifs()]);
  }, [refreshBootstrap, refreshPosts, refreshChats, refreshStories, refreshNotifs]);

  useEffect(() => {
    refreshAll().catch((err) => console.error('Bootstrap error:', err));
    api<{ has_unseen_recap: boolean }>('/api/weekly-wrapped')
      .then((w) => setWeekendRecapReady(Boolean(w.has_unseen_recap)))
      .catch(() => {});
  }, [refreshAll]);

  const checkOmniRouteHealth = useCallback(async () => {
    if (!state || state.ai_engine !== 'omniroute') {
      setOmniOfflineBanner(false);
      return;
    }
    try {
      const res = await api<{ probe?: { ok?: boolean } }>('/api/llm-bridge/status');
      setOmniOfflineBanner(!res?.probe?.ok);
    } catch {
      setOmniOfflineBanner(true);
    }
  }, [state?.ai_engine]);

  useEffect(() => {
    checkOmniRouteHealth();
  }, [checkOmniRouteHealth]);

  // Real-time SSE connection for staggered organic arrivals & instant offline catch-up
  useEffect(() => {
    const es = new EventSource('/api/events');
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'connected') {
          if (msg.catchup_delivered > 0) refreshAll();
        } else if (msg.type === 'tick_delivered') {
          if (msg.changed > 0) {
            refreshAll();
            if (soundEnabledRef.current) playSoftTick();
            if (msg.post_ids?.length) {
              showToast('💬 Ada balasan baru di komentarmu — cek Notifikasi');
            }
          } else {
            if (msg.post_ids?.length) refreshPosts();
            if (msg.thread_ids?.length) refreshChats();
          }
        } else if (msg.type === 'streak_unlocked') {
          setStreakModal({
            threadId: msg.thread_id,
            app: msg.app || 'chatarsis',
            partnerName: msg.partner_name || 'Teman',
            partnerInitials: msg.partner_initials || 'DM',
            partnerGradient: msg.partner_gradient || 'from-orange-600 to-rose-700',
            streakCount: Number(msg.streak_count || 1),
            dailyBubbles: Number(msg.daily_bubbles || 5),
            unlocked: true,
          });
          refreshChats();
          refreshBootstrap();
        } else if (
          ['post_created', 'post_updated', 'post_deleted', 'chat_updated', 'mcp_batch_submitted', 'full_refresh', 'state_updated', 'personas_updated', 'notifications_updated', 'stories_updated', 'reposts_updated'].includes(msg.type)
        ) {
          refreshAll();
        }
      } catch {
        // ignore heartbeat parse
      }
    };
    const onResume = () => {
      if (document.visibilityState === 'visible') refreshAll().catch(() => {});
    };
    const onOnline = () => refreshAll().catch(() => {});
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('online', onOnline);
    return () => {
      es.close();
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('online', onOnline);
    };
  }, [refreshAll, refreshPosts, refreshChats]);

  // Fallback soft poll every 20s for countdown text accuracy
  useEffect(() => {
    const id = window.setInterval(() => refreshBootstrap().catch(() => {}), 20000);
    return () => window.clearInterval(id);
  }, [refreshBootstrap]);

  async function toggleTheme() {
    if (!state) return;
    const nextTheme = state.theme === 'dark' ? 'light' : 'dark';
    const res = await api<{ state: AppStateOverview }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ theme: nextTheme }),
    });
    setState(res.state);
    document.documentElement.classList.toggle('dark', nextTheme === 'dark');
    document.documentElement.classList.toggle('light', nextTheme === 'light');
  }

  async function readAllNotifs() {
    await api('/api/notifications/read-all', { method: 'POST' });
    refreshNotifs();
    refreshBootstrap();
  }

  async function switchAiEngine(engine: AiEngine) {
    if (!state || state.ai_engine === engine) return;
    try {
      const res = await api<{ state: AppStateOverview }>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({ ai_engine: engine }),
      });
      setState(res.state);
      showToast(
        engine === 'omniroute'
          ? 'Otak AI aktif: OmniRoute (otomatis via router lokal)'
          : 'Otak AI aktif: Antigravity (antrian MCP)'
      );
    } catch {
      showToast('Gagal mengganti mesin AI.');
    }
  }

  if (!state) {
    return (
      <div className="flex h-[100dvh] w-screen flex-col items-center justify-center bg-[#0b0d10] text-white gap-3">
        <DopamindLogo brand="dopamind" size="xl" />
        <p className="text-sm font-medium text-zinc-400">Menyiapkan cermin realitas...</p>
      </div>
    );
  }

  return (
    <>
      <div className="flex h-[100dvh] w-screen flex-col overflow-hidden">
        {!state.onboarding_done && !profileModalOpen && (
          <div className="shrink-0 z-[72] flex items-center justify-center gap-3 bg-amber-500 px-3 py-1.5 text-[11px] font-semibold text-black shadow">
            <span>Belum masuk profil lokal (Mode Tamu)</span>
            <button
              type="button"
              onClick={() => { setProfileModalMode('onboarding'); setProfileModalOpen(true); }}
              className="rounded-full bg-black px-2.5 py-0.5 text-[10.5px] font-bold text-white hover:bg-zinc-800"
            >
              Masuk / Atur Profil
            </button>
          </div>
        )}

        {state.ai_engine === 'omniroute' && omniOfflineBanner && !omniBannerDismissed && (
          <div className="shrink-0 z-[71] flex flex-wrap items-center justify-center gap-2 border-b border-red-500/35 bg-[#2a1215] px-3 py-1.5 text-[11px] font-medium text-red-100">
            <span>OmniRoute belum menyala (port 20128) — balasan memakai fallback lokal.</span>
            {!isAndroidClient() && (
              <button
                type="button"
                disabled={launchingOmniBanner}
                onClick={async () => {
                  setLaunchingOmniBanner(true);
                  try {
                    const out = await api<{ ok: boolean; error?: string }>('/api/llm-bridge/launch-omniroute', { method: 'POST' });
                    if (out.ok) {
                      setOmniOfflineBanner(false);
                      showToast('OmniRoute berhasil dinyalakan!');
                    } else {
                      showToast(out.error || 'Gagal menyalakan OmniRoute.');
                    }
                  } catch {
                    showToast('Gagal menyalakan OmniRoute.');
                  } finally {
                    setLaunchingOmniBanner(false);
                  }
                }}
                className="rounded-full bg-[#D92D20] px-2.5 py-0.5 text-[10.5px] font-bold text-white hover:brightness-110 disabled:opacity-60"
              >
                {launchingOmniBanner ? 'Menyalakan...' : 'Nyalakan OmniRoute'}
              </button>
            )}
            <button
              type="button"
              onClick={() => switchAiEngine('antigravity')}
              className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10.5px] font-semibold text-white hover:bg-white/20"
            >
              Pindah ke Antigravity MCP
            </button>
            <button
              type="button"
              onClick={() => setOmniBannerDismissed(true)}
              className="rounded-full px-1.5 text-red-200 hover:bg-white/10 hover:text-white"
              aria-label="Tutup peringatan OmniRoute"
            >
              ×
            </button>
          </div>
        )}

        <div key={activeApp} className="anim-page-enter relative flex-1 min-h-0 w-full overflow-hidden">
        {activeApp === 'hub' && (
          <LauncherHub
            state={state}
            tiktoxinPosts={tiktoxinPosts}
            miragramPosts={miragramPosts}
            threads={threads.filter((t) => (t.app || 'chatarsis') === 'chatarsis')}
            notifications={notifications}
            onLaunchApp={(app, threadId) => {
              if (threadId) setActiveThreadId(threadId);
              setActiveApp(app);
            }}
            onOpenCommand={(tab = 'mcp') => { setCommandTab(tab); setCommandOpen(true); }}
            onOpenUpload={() => { setUploadApp('tiktoxin'); setUploadOpen(true); }}
            onOpenProfileEdit={() => { setProfileModalMode('edit'); setProfileModalOpen(true); }}
            onOpenWrapped={() => setWrappedOpen(true)}
            onToggleTheme={toggleTheme}
            onSwitchAiEngine={switchAiEngine}
          />
        )}

        {activeApp === 'tiktoxin' && (
          <TikToxinApp
            posts={tiktoxinPosts}
            allPostsIndex={allPostsIndex}
            state={state}
            personas={personas}
            threads={threads.filter((t) => t.app === 'tiktoxin')}
            notifications={notifications}
            focusTarget={focusTarget?.app === 'tiktoxin' ? focusTarget : null}
            onClearFocusTarget={() => setFocusTarget(null)}
            onOpenInternalPost={openInternalPost}
            onRefreshFeed={async () => {
              await Promise.all([refreshPosts({ shuffle: true, app: 'tiktoxin' }), refreshStories(), refreshNotifs()]);
              showToast('Feed TikToxin disegarkan');
            }}
            registerBackHandler={registerBackHandler}
            onRefreshPosts={() => { refreshPosts(); refreshBootstrap(); }}
            onRefreshChats={() => { refreshChats(); refreshBootstrap(); }}
            onRefreshStories={refreshStories}
            stories={stories.filter((s) => (s.app || 'miragram') === 'tiktoxin')}
            onOpenStreakModal={setStreakModal}
            onOpenUpload={(app) => { setUploadApp(app); setUploadOpen(true); }}
            onSharePost={(p) => setSharePost(p)}
            onOpenRepost={(t) => setRepostTarget(t)}
            onSwitchApp={setActiveApp}
            onOpenCommand={(tab = 'mcp') => { setCommandTab(tab); setCommandOpen(true); }}
            onOpenProfileEdit={() => { setProfileModalMode('edit'); setProfileModalOpen(true); }}
            onOpenPersonaProfile={(id) => setProfilePersonaId(id)}
            onOpenWrapped={() => setWrappedOpen(true)}
            onToast={showToast}
            onReadAllNotifs={readAllNotifs}
          />
        )}

        {activeApp === 'chatarsis' && (
          <ChatarsisApp
            threads={threads.filter((t) => (t.app || 'chatarsis') === 'chatarsis')}
            stories={stories.filter((s) => (s.app || 'miragram') === 'chatarsis')}
            onOpenStreakModal={setStreakModal}
            personas={personas}
            allPostsIndex={allPostsIndex}
            state={state}
            activeThreadId={activeThreadId}
            onSelectThread={(id) => setActiveThreadId(id)}
            onOpenInternalPost={openInternalPost}
            onRefreshFeed={async () => {
              await Promise.all([refreshChats(), refreshStories(), refreshNotifs()]);
              showToast('Obrolan disegarkan');
            }}
            registerBackHandler={registerBackHandler}
            onRefreshChats={() => { refreshChats(); refreshBootstrap(); }}
            onRefreshStories={refreshStories}
            onOpenRepost={(t) => setRepostTarget(t)}
            onOpenPersonaProfile={(id) => setProfilePersonaId(id)}
            onSwitchApp={setActiveApp}
            onOpenCommand={(tab = 'mcp') => { setCommandTab(tab); setCommandOpen(true); }}
            onToggleTheme={toggleTheme}
            onNotify={showToast}
          />
        )}

        {activeApp === 'miragram' && (
          <MiragramApp
            posts={miragramPosts}
            allPostsIndex={allPostsIndex}
            stories={stories.filter((s) => (s.app || 'miragram') === 'miragram')}
            onOpenStreakModal={setStreakModal}
            personas={personas}
            threads={threads.filter((t) => t.app === 'miragram')}
            notifications={notifications}
            state={state}
            focusTarget={focusTarget?.app === 'miragram' ? focusTarget : null}
            onClearFocusTarget={() => setFocusTarget(null)}
            onOpenInternalPost={openInternalPost}
            onRefreshFeed={async () => {
              await Promise.all([refreshPosts({ shuffle: true, app: 'miragram' }), refreshStories(), refreshNotifs()]);
              showToast('Feed Miragram disegarkan');
            }}
            registerBackHandler={registerBackHandler}
            onRefreshPosts={() => { refreshPosts(); refreshBootstrap(); }}
            onRefreshStories={refreshStories}
            onRefreshChats={() => { refreshChats(); refreshBootstrap(); }}
            onOpenUpload={(app) => { setUploadApp(app); setUploadOpen(true); }}
            onSharePost={(p) => setSharePost(p)}
            onOpenRepost={(t) => setRepostTarget(t)}
            onOpenPersonaProfile={(id) => setProfilePersonaId(id)}
            onSwitchApp={setActiveApp}
            onOpenCommand={(tab = 'mcp') => { setCommandTab(tab); setCommandOpen(true); }}
            onOpenProfileEdit={() => { setProfileModalMode('edit'); setProfileModalOpen(true); }}
            onToggleTheme={toggleTheme}
            onToast={showToast}
            onReadAllNotifs={readAllNotifs}
          />
        )}
        </div>
      </div>

      <OnboardingModal
        open={profileModalOpen}
        mode={profileModalMode}
        state={state}
        onClose={() => setProfileModalOpen(false)}
        onSaved={(next) => {
          setState(next);
          showToast('Profil lokal berhasil disimpan.');
        }}
      />

      <UploadModal
        open={uploadOpen}
        defaultApp={uploadApp}
        theme={state.theme}
        onClose={() => setUploadOpen(false)}
        onCreated={(post) => {
          refreshAll();
          setActiveApp(post.app);
          showToast('Unggahan berhasil dipublikasikan.');
        }}
      />

      <ShareModal
        post={sharePost}
        theme={state.theme}
        onClose={() => setSharePost(null)}
        onShared={(threadId) => {
          setActiveThreadId(threadId);
          refreshChats();
          showToast('Dibagikan ke Chatarsis untuk refleksi.');
        }}
      />

      <RepostModal
        open={Boolean(repostTarget)}
        targetType={repostTarget?.type || 'post'}
        targetId={repostTarget?.id || null}
        targetPreview={repostTarget?.preview || ''}
        app={repostTarget?.app || 'tiktoxin'}
        userProfile={state.user_profile}
        isDark={state.theme === 'dark'}
        onClose={() => setRepostTarget(null)}
        onChanged={() => { refreshPosts(); refreshStories(); }}
        onOpenPersonaProfile={(id) => setProfilePersonaId(id)}
      />

      <PersonaProfileModal
        personaId={profilePersonaId}
        currentApp={activeApp}
        onClose={() => setProfilePersonaId(null)}
        onFollowChanged={() => refreshBootstrap()}
        onOpenChat={async (app, threadId) => {
          await refreshChats();
          setActiveThreadId(threadId);
          setActiveApp(app);
        }}
      />

      <StreakCelebrationModal
        data={streakModal}
        onClose={() => setStreakModal(null)}
        onStoryShared={(targetApp) => {
          refreshStories();
          showToast(`Streak dibagikan ke Story ${targetApp === 'tiktoxin' ? 'TikToxin' : targetApp === 'miragram' ? 'Miragram' : 'Chatarsis'}!`);
        }}
      />

      <CommandCenter
        open={commandOpen}
        initialTab={commandTab}
        state={state}
        personas={personas}
        onClose={() => setCommandOpen(false)}
        onStateChange={(next) => {
          setState(next);
          document.documentElement.classList.toggle('dark', next.theme === 'dark');
          document.documentElement.classList.toggle('light', next.theme === 'light');
        }}
        onRefreshAll={refreshAll}
        onOpenWrapped={() => setWrappedOpen(true)}
        onOpenProfileEdit={() => { setCommandOpen(false); setProfileModalMode('edit'); setProfileModalOpen(true); }}
        onLoggedOut={() => showToast('Keluar sesi — Mode Tamu aktif.')}
      />

      <WeeklyWrapped
        open={wrappedOpen}
        onClose={() => {
          setWrappedOpen(false);
          setWeekendRecapReady(false);
        }}
        onSentCommitment={() => {
          refreshChats();
          showToast('Komitmen mingguan tersimpan ke chat Tama.');
        }}
      />

      {weekendRecapReady && !wrappedOpen && (
        <button
          onClick={() => setWrappedOpen(true)}
          className="fixed bottom-[86px] left-3 z-[55] rounded-full bg-gradient-to-r from-[#25f4ee] via-emerald-400 to-[#4a5df9] px-3.5 py-1.5 text-[11.5px] font-extrabold text-black shadow-2xl transition hover:scale-105 md:bottom-[76px] md:left-auto md:right-4"
        >
          Rekap Mingguan 3D Siap
        </button>
      )}

      {activeApp !== 'hub' && sessionSec >= 900 && !nudgeDismissed && (
        <div className="anim-scale-in fixed right-6 bottom-6 z-[58] max-w-xs rounded-2xl border border-amber-400/35 bg-[#16181c]/95 p-4 text-xs text-white shadow-2xl backdrop-blur">
          <p className="font-bold text-amber-300">Jeda Kesadaran · {Math.floor(sessionSec / 60)} menit</p>
          <p className="mt-1 text-zinc-300 leading-relaxed">
            Sudah {Math.floor(sessionSec / 60)} menit di {activeApp === 'tiktoxin' ? 'TikToxin' : activeApp === 'miragram' ? 'Miragram' : 'Chatarsis'}. Tarik napas 4 detik dulu — masih perlu lanjut atau balik istirahat?
          </p>
          <div className="mt-3 flex gap-2">
            <button
              onClick={() => { setActiveApp('hub'); setNudgeDismissed(true); }}
              className="flex-1 rounded-xl bg-[#21c063] py-1.5 font-bold text-black hover:brightness-110"
            >
              Istirahat dulu
            </button>
            <button
              onClick={() => setNudgeDismissed(true)}
              className="rounded-xl border border-white/15 px-3 py-1.5 text-zinc-300 hover:bg-white/10"
            >
              Lanjut
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="anim-toast-in fixed bottom-20 sm:bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-full border border-white/15 bg-[#18181b]/95 px-5 py-2.5 text-xs font-semibold text-white shadow-2xl backdrop-blur">
          {toast}
        </div>
      )}
    </>
  );
};

export default App;
