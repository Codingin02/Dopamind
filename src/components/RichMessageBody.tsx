import React from 'react';
import { Download, FileText, Play } from 'lucide-react';
import type { Post } from '../lib/types';
import { StickerBubble, resolveAnimatedSticker } from './MediaPickers';

interface RichMessageBodyProps {
  text: string;
  postsIndex?: Post[];
  onOpenInternalPost?: (postId: string, app?: 'tiktoxin' | 'miragram', openComments?: boolean) => void;
  compact?: boolean;
  className?: string;
}

const TOKEN_RE = /(\[stk:[a-z0-9_-]+\]|dopamind:\/\/(?:tiktoxin|miragram|post)\/[a-zA-Z0-9_-]+|https?:\/\/[^\s)>\]]+)/gi;

function findPostByExternalUrl(postsIndex: Post[] | undefined, rawUrl: string): Post | null {
  if (!postsIndex?.length) return null;
  const idMatch = rawUrl.match(/\/(?:video|reel|p)\/([A-Za-z0-9_-]{6,})/);
  const extId = idMatch?.[1];
  if (!extId) return null;
  return postsIndex.find((p) => p.media_urls.some((u) => u.includes(extId))) || null;
}

export const RichMessageBody: React.FC<RichMessageBodyProps> = ({
  text,
  postsIndex,
  onOpenInternalPost,
  compact = false,
  className = '',
}) => {
  const raw = String(text || '').trim();
  if (!raw) return null;

  // Pure standalone sticker message/comment
  if (/^stk:[a-z0-9_-]+$/i.test(raw) && resolveAnimatedSticker(raw)) {
    return <StickerBubble code={raw} compact={compact} />;
  }

  const parts = raw.split(TOKEN_RE);

  return (
    <div className={`space-y-1.5 ${className}`}>
      <p className="whitespace-pre-wrap break-words leading-snug">
        {parts.map((part, idx) => {
          if (!part) return null;

          // Inline animated sticker token
          const stkMatch = part.match(/^\[stk:([a-z0-9_-]+)\]$/i);
          if (stkMatch && resolveAnimatedSticker(stkMatch[1])) {
            return (
              <span key={idx} className="mt-1.5 block">
                <StickerBubble code={stkMatch[1]} compact />
              </span>
            );
          }

          // Internal Dopamind deep-link -> ALWAYS stays inside TikToxin / Miragram
          const dmMatch = part.match(/^dopamind:\/\/(tiktoxin|miragram|post)\/([a-zA-Z0-9_-]+)$/i);
          if (dmMatch) {
            const rawApp = dmMatch[1].toLowerCase();
            const postId = dmMatch[2];
            const found = postsIndex?.find((p) => p.id === postId);
            const appKey: 'tiktoxin' | 'miragram' =
              found?.app || (rawApp === 'miragram' ? 'miragram' : 'tiktoxin');
            const label = appKey === 'tiktoxin' ? 'Buka di TikToxin' : 'Buka di Miragram';
            return (
              <button
                key={idx}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenInternalPost?.(postId, appKey, false);
                }}
                className={`my-1 inline-flex max-w-full items-center gap-1.5 rounded-xl border px-2.5 py-1 text-left text-[11.5px] font-bold transition hover:brightness-110 ${
                  appKey === 'tiktoxin'
                    ? 'border-[#fe2c55]/45 bg-[#fe2c55]/18 text-white'
                    : 'border-[#4a5df9]/45 bg-[#4a5df9]/18 text-white'
                }`}
              >
                <Play className="h-3 w-3 shrink-0 fill-current" />
                <span className="truncate">
                  {label}
                  {found?.title ? ` · ${found.title}` : ''}
                </span>
              </button>
            );
          }

          // External URL: intercept TikTok/IG URLs that match an internal Dopamind post
          if (/^https?:\/\//i.test(part)) {
            const matchedPost = findPostByExternalUrl(postsIndex, part);
            if (matchedPost && onOpenInternalPost) {
              const label = matchedPost.app === 'tiktoxin' ? 'Buka di TikToxin' : 'Buka di Miragram';
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenInternalPost(matchedPost.id, matchedPost.app, false);
                  }}
                  className="my-1 inline-flex max-w-full items-center gap-1.5 rounded-xl border border-[#25f4ee]/45 bg-[#25f4ee]/15 px-2.5 py-1 text-[11.5px] font-bold text-[#e6fffe] hover:brightness-110"
                >
                  <Play className="h-3 w-3 shrink-0 fill-current" />
                  <span className="truncate">
                    {label} · {matchedPost.title}
                  </span>
                </button>
              );
            }
            return (
              <a
                key={idx}
                href={part}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="underline decoration-white/40 underline-offset-2 hover:text-[#25f4ee]"
              >
                {part}
              </a>
            );
          }

          return <React.Fragment key={idx}>{part}</React.Fragment>;
        })}
      </p>
    </div>
  );
};

export const DocumentAttachmentCard: React.FC<{ title: string; url: string }> = ({ title, url }) => (
  <a
    href={url}
    target="_blank"
    rel="noopener noreferrer"
    download
    onClick={(e) => e.stopPropagation()}
    className="mb-1.5 flex items-center gap-3 rounded-xl border border-white/15 bg-black/30 px-3 py-2.5 text-left transition hover:bg-black/45"
  >
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E58E26]/20 text-[#E58E26]">
      <FileText className="h-5 w-5" />
    </div>
    <div className="min-w-0 flex-1">
      <p className="truncate text-[12px] font-bold text-white">{title || 'Dokumen'}</p>
      <p className="text-[10.5px] text-zinc-400">Ketuk untuk buka / unduh (.md)</p>
    </div>
    <Download className="h-4 w-4 shrink-0 text-zinc-300" />
  </a>
);
