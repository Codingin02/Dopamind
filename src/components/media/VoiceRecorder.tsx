import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, Send, Trash2, Volume2, Loader2 } from 'lucide-react';
import { uploadMediaFile, api } from '../../lib/api';

export interface VoiceNotePayload {
  url: string;
  transcript: string;
  durationSec: number;
  source: 'speech_api' | 'whisper' | 'manual' | 'none';
}

interface VoiceRecorderBarProps {
  accent?: 'emerald' | 'indigo' | 'pink';
  onCancel: () => void;
  onSend: (payload: VoiceNotePayload) => Promise<void> | void;
}

/**
 * Records a real browser voice note (MediaRecorder) + live Bahasa Indonesia
 * Speech-to-Text transcript (Web Speech API id-ID), with optional server-side
 * Whisper/OmniRoute fallback via POST /api/audio/transcribe.
 */
export const VoiceRecorderBar: React.FC<VoiceRecorderBarProps> = ({
  accent = 'emerald',
  onCancel,
  onSend,
}) => {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [blob, setBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sttSupported, setSttSupported] = useState(true);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recogRef = useRef<any>(null);
  const timerRef = useRef<number | null>(null);
  const finalTextRef = useRef('');

  const accentBtn =
    accent === 'indigo'
      ? 'bg-[#4a5df9] text-white'
      : accent === 'pink'
        ? 'bg-[#fe2c55] text-white'
        : 'bg-[#21c063] text-black';

  function cleanupTracks() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      recogRef.current?.stop();
    } catch {}
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  async function startRecording() {
    setError('');
    setBlob(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setTranscript('');
    setInterim('');
    finalTextRef.current = '';
    chunksRef.current = [];
    setSeconds(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/ogg')
            ? 'audio/ogg'
            : '';
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recorderRef.current = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const audioType = rec.mimeType || 'audio/webm';
        const out = new Blob(chunksRef.current, { type: audioType });
        setBlob(out);
        setPreviewUrl(URL.createObjectURL(out));
        setRecording(false);
        cleanupTracks();
      };
      rec.start(250);
      setRecording(true);

      timerRef.current = window.setInterval(() => setSeconds((s) => s + 1), 1000);

      // Start live Bahasa Indonesia Speech-to-Text when supported by Edge/Chrome
      const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRec) {
        setSttSupported(true);
        const recog = new SpeechRec();
        recog.lang = 'id-ID';
        recog.continuous = true;
        recog.interimResults = true;
        recog.onresult = (event: any) => {
          let nextFinal = finalTextRef.current;
          let nextInterim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            const txt = res[0]?.transcript || '';
            if (res.isFinal) nextFinal = `${nextFinal} ${txt}`.trim();
            else nextInterim += txt;
          }
          finalTextRef.current = nextFinal;
          setTranscript(nextFinal);
          setInterim(nextInterim);
        };
        recog.onerror = () => {};
        recogRef.current = recog;
        try {
          recog.start();
        } catch {}
      } else {
        setSttSupported(false);
      }
    } catch (err: any) {
      setError(err?.message || 'Izin mikrofon ditolak atau perangkat audio tidak tersedia.');
      cleanupTracks();
    }
  }

  function stopRecording() {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      cleanupTracks();
      setRecording(false);
    }
  }

  useEffect(() => {
    startRecording();
    return () => {
      try {
        if (recorderRef.current && recorderRef.current.state !== 'inactive') {
          recorderRef.current.stop();
        }
      } catch {}
      cleanupTracks();
    };
  }, []);

  async function handleSend() {
    if (recording) {
      stopRecording();
      return;
    }
    if (!blob) return;
    setSubmitting(true);
    setError('');
    try {
      const ext = blob.type.includes('ogg') ? '.ogg' : blob.type.includes('mp4') ? '.m4a' : '.webm';
      const file = new File([blob], `voice-${Date.now()}${ext}`, { type: blob.type || 'audio/webm' });
      const uploaded = await uploadMediaFile(file);

      let finalTranscript = transcript.trim();
      let source: VoiceNotePayload['source'] = finalTranscript ? 'speech_api' : 'none';

      // Ask server to save / optionally transcribe via OmniRoute Whisper if transcript is empty
      try {
        const tr = await api<{ transcript: string; source: VoiceNotePayload['source'] }>('/api/audio/transcribe', {
          method: 'POST',
          body: JSON.stringify({
            media_url: uploaded.url,
            transcript: finalTranscript,
          }),
        });
        if (tr.transcript) {
          finalTranscript = tr.transcript;
          source = tr.source || source;
        }
      } catch {
        // Keep local transcript even if optional Whisper endpoint is offline
      }

      await onSend({
        url: uploaded.url,
        transcript: finalTranscript,
        durationSec: seconds,
        source,
      });
    } catch (err: any) {
      setError(err?.message || 'Gagal mengirim pesan suara.');
    } finally {
      setSubmitting(false);
    }
  }

  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');

  return (
    <div className="w-full rounded-2xl border border-white/12 bg-[#1d1f1f] p-3 space-y-2.5 shadow-xl">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {recording ? (
            <span className="flex h-3 w-3 shrink-0 rounded-full bg-rose-500 animate-pulse" />
          ) : (
            <Mic className="h-4 w-4 shrink-0 text-emerald-400" />
          )}
          <span className="font-mono text-xs font-bold text-white">
            {recording ? `Merekam ${mm}:${ss}` : `Siap kirim (${mm}:${ss})`}
          </span>
          {!sttSupported && (
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-200">
              Web Speech tidak aktif — pakai OmniRoute Whisper atau ketik transkrip
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {recording ? (
            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-400"
            >
              <Square className="h-3.5 w-3.5 fill-white" /> Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={startRecording}
              className="rounded-xl bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/15"
            >
              Ulang
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              cleanupTracks();
              onCancel();
            }}
            className="rounded-xl p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
            title="Batal"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={recording || !blob || submitting}
            onClick={handleSend}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition disabled:opacity-40 ${accentBtn}`}
          >
            {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Kirim
          </button>
        </div>
      </div>

      {previewUrl && !recording && (
        <audio src={previewUrl} controls className="h-9 w-full" />
      )}

      <div className="space-y-1">
        <input
          value={recording ? `${transcript}${interim ? ` ${interim}` : ''}` : transcript}
          onChange={(e) => setTranscript(e.target.value)}
          disabled={recording}
          placeholder="Transkrip suara otomatis (id-ID) — bisa diedit sebelum kirim..."
          className="w-full rounded-xl border border-white/10 bg-[#161717] px-3 py-2 text-xs text-white placeholder-zinc-400 outline-none focus:border-cyan-400/60"
        />
        <p className="text-[10.5px] text-zinc-400">
          Agent (Antigravity MCP & OmniRoute) membaca transkrip ini supaya mengerti isi suara kamu.
        </p>
      </div>

      {error && <p className="text-[11px] text-rose-300">{error}</p>}
    </div>
  );
};

interface VoiceNoteBubbleProps {
  url: string | null;
  transcript: string;
  compact?: boolean;
}

export const VoiceNoteBubble: React.FC<VoiceNoteBubbleProps> = ({ url, transcript, compact }) => {
  const cleanText = transcript.replace(/^\[Suara\]\s*/i, '').trim();
  return (
    <div className={`space-y-1.5 ${compact ? 'min-w-[200px]' : 'min-w-[240px]'}`}>
      <div className="flex items-center gap-2">
        <Volume2 className="h-4 w-4 shrink-0 text-emerald-300" />
        <span className="text-[11px] font-bold uppercase tracking-wider text-white/75">Pesan Suara</span>
      </div>
      {url && <audio src={url} controls preload="metadata" className="h-8 w-full max-w-[260px]" />}
      {cleanText ? (
        <p className="rounded-xl bg-black/25 px-2.5 py-1.5 text-[12px] italic leading-snug text-white/90">
          “{cleanText}”
        </p>
      ) : (
        <p className="text-[11px] italic text-white/55">Belum ada transkrip — aktifkan Whisper/OmniRoute atau ketik manual.</p>
      )}
    </div>
  );
};
