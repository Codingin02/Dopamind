import React, { useEffect, useState } from 'react';
import { X, Send, Check, Repeat2 } from 'lucide-react';
import { api } from '../../lib/api';
import type { ChatThread, Post } from '../../lib/types';
import { Avatar } from '../layout/Avatar';

interface ShareModalProps {
  post: Post | null;
  onClose: () => void;
  onShared: (threadId: string) => void;
  theme: 'dark' | 'light';
}

export const ShareModal: React.FC<ShareModalProps> = ({ post, onClose, onShared, theme }) => {
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [note, setNote] = useState('');
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sentIds, setSentIds] = useState<string[]>([]);
  const [repostedStatus, setRepostedStatus] = useState(false);

  useEffect(() => {
    if (!post) return;
    setNote('');
    setSentIds([]);
    setRepostedStatus(false);
    api<{ threads: ChatThread[] }>('/api/chats?app=chatarsis').then((d) => setThreads(d.threads)).catch(() => {});
  }, [post]);

  useEffect(() => {
    if (!post) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [post, onClose]);

  if (!post) return null;
  const isDark = theme === 'dark';

  async function sendTo(threadId: string) {
    setSendingId(threadId);
    try {
      await api(`/api/posts/${post!.id}/interact`, {
        method: 'POST',
        body: JSON.stringify({ action: 'share', thread_id: threadId, note: note.trim() }),
      });
      setSentIds((prev) => [...prev, threadId]);
      onShared(threadId);
    } finally {
      setSendingId(null);
    }
  }

  return (
    <div className="anim-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div
        className={`anim-scale-in w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl ${
          isDark ? 'border-white/12 bg-[#16181c] text-white' : 'border-zinc-200 bg-white text-zinc-900'
        }`}
      >
        <div className={`flex items-center justify-between border-b px-4 py-3 ${isDark ? 'border-white/10' : 'border-zinc-200'}`}>
          <h3 className="text-sm font-bold">Bagikan ke Chatarsis untuk Refleksi</h3>
          <button onClick={onClose} className="rounded-full p-1 text-zinc-400 hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-4 space-y-3">
          <div className={`rounded-2xl border p-3 text-xs ${isDark ? 'border-white/10 bg-black/40 text-zinc-300' : 'border-zinc-200 bg-zinc-50 text-zinc-700'}`}>
            <span className="font-semibold uppercase tracking-wide text-cyan-400">{post.app}</span>
            <p className="mt-1 line-clamp-2">{post.title || post.caption}</p>
          </div>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Tambahkan pertanyaan refleksi (mis. 'jujur ini pamer gak?')"
            className={`w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-emerald-400 ${
              isDark ? 'border-white/12 bg-black/40 text-white' : 'border-zinc-300 bg-zinc-50 text-zinc-900'
            }`}
          />
          <button
            onClick={async () => {
              setSendingId('status');
              try {
                await api(`/api/posts/${post.id}/repost-to-status`, {
                  method: 'POST',
                  body: JSON.stringify({ note: note.trim() }),
                });
                setRepostedStatus(true);
              } finally {
                setSendingId(null);
              }
            }}
            disabled={repostedStatus || sendingId === 'status'}
            className={`anim-btn-press flex w-full items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold transition ${
              repostedStatus
                ? 'border-[#21c063]/50 bg-[#21c063]/15 text-[#21c063]'
                : isDark
                  ? 'border-[#21c063]/40 bg-[#21c063]/12 text-[#21c063] hover:bg-[#21c063]/20'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
            }`}
          >
            {repostedStatus ? <><Check className="h-3.5 w-3.5" /> Direpost ke Status WhatsApp</> : <><Repeat2 className="h-3.5 w-3.5" /> Repost ke Status WhatsApp (Chatarsis)</>}
          </button>
          <div className="max-h-60 space-y-1 overflow-y-auto pr-1">
            {threads.map((t) => {
              const done = sentIds.includes(t.id);
              return (
                <button
                  key={t.id}
                  onClick={() => !done && sendTo(t.id)}
                  disabled={sendingId === t.id || done}
                  className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left transition ${
                    isDark ? 'hover:bg-white/6' : 'hover:bg-zinc-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar initials={t.initials} gradient={t.avatar_gradient} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{t.title}</p>
                      <p className="truncate text-[11px] text-zinc-500">
                        {t.kind === 'group' ? 'Grup Dewan Refleksi' : t.persona?.archetype || 'Kontak'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      done ? 'bg-emerald-500/20 text-emerald-300' : 'bg-[#00a884] text-white'
                    }`}
                  >
                    {done ? (
                      <>
                        <Check className="h-3 w-3" /> Terkirim
                      </>
                    ) : (
                      <>
                        <Send className="h-3 w-3" /> Kirim
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
