import React, { useEffect, useState } from 'react';
import { X, ArrowRight, ArrowLeft, Check, Sparkles } from 'lucide-react';
import type { AppStateOverview, TimingMode, UserProfile } from '../lib/types';
import { api } from '../lib/api';
import { DopamindLogo } from './DopamindLogo';

interface OnboardingModalProps {
  open: boolean;
  mode: 'onboarding' | 'edit';
  state: AppStateOverview;
  onClose: () => void;
  onSaved: (next: AppStateOverview) => void;
}

const INTEREST_OPTIONS = [
  'Saham & Trading',
  'Kripto',
  'Olahraga & Lari',
  'Karier & Bisnis',
  'Teknologi & AI',
  'Gaya Hidup & Belanja',
  'Kesehatan & Tidur',
  'Belajar & Buku',
  'Hobi & Kreatif',
  'Relasi & Batas Diri',
  'Keluarga & Sosial',
  'Makna Hidup',
];

const GOAL_OPTIONS = [
  'Kurangi overconfidence & ego',
  'Detoks validasi medsos',
  'Stop FOMO & ikut tren',
  'Belajar bilang tidak',
  'Jaga konsistensi & tidur',
  'Punya ruang diskusi jujur',
];

const AVATAR_GRADIENTS = [
  { id: 'obsidian', label: 'Obsidian', cls: 'from-zinc-700 via-zinc-800 to-black' },
  { id: 'emerald', label: 'Emerald', cls: 'from-emerald-600 via-teal-800 to-zinc-950' },
  { id: 'cyan', label: 'Cyan', cls: 'from-cyan-500 via-sky-800 to-slate-950' },
  { id: 'indigo', label: 'Indigo', cls: 'from-indigo-500 via-blue-800 to-slate-950' },
  { id: 'rose', label: 'Rose', cls: 'from-rose-500 via-fuchsia-900 to-zinc-950' },
  { id: 'amber', label: 'Amber', cls: 'from-amber-500 via-orange-800 to-stone-950' },
];

function computeAge(birthDate?: string): number | null {
  if (!birthDate) return null;
  const d = new Date(birthDate);
  if (Number.isNaN(d.getTime())) return null;
  const diff = Date.now() - d.getTime();
  const age = Math.floor(diff / (365.25 * 86_400_000));
  return age >= 5 && age <= 120 ? age : null;
}

/** Zero-login local-first onboarding & profile editor (no email, no password). */
export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  mode,
  state,
  onClose,
  onSaved,
}) => {
  const isDark = state.theme === 'dark';
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [handle, setHandle] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [location, setLocation] = useState('');
  const [bio, setBio] = useState('');
  const [hobbies, setHobbies] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [goals, setGoals] = useState<string[]>([]);
  const [avatarColor, setAvatarColor] = useState(AVATAR_GRADIENTS[0].cls);
  const [timingMode, setTimingMode] = useState<TimingMode>(state.timing_mode);

  useEffect(() => {
    if (!open) return;
    const p: UserProfile = state.user_profile;
    setStep(0);
    setDisplayName(p.display_name || '');
    setHandle(p.handle || '');
    setBirthDate(p.birth_date || '');
    setLocation(p.location || '');
    setBio(p.bio || '');
    setHobbies(p.hobbies || '');
    setInterests(Array.isArray(p.interests) ? p.interests : []);
    setGoals(Array.isArray(p.goals) ? p.goals : []);
    setAvatarColor(p.avatar_color || AVATAR_GRADIENTS[0].cls);
    setTimingMode(state.timing_mode);
  }, [open, state]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const cleanName = displayName.trim() || 'Aku';
  const initials = cleanName
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zA-Z0-9]/g, '')[0]?.toUpperCase() || '')
    .filter(Boolean)
    .slice(0, 2)
    .join('') || 'AK';
  const age = computeAge(birthDate);

  function toggleItem(list: string[], setter: React.Dispatch<React.SetStateAction<string[]>>, value: string) {
    setter(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  }

  async function saveProfile(skip = false) {
    setSaving(true);
    try {
      const nextProfile: Partial<UserProfile> = skip
        ? {}
        : {
            display_name: cleanName,
            handle: (handle.trim().toLowerCase().replace(/[^a-z0-9._]/g, '') || 'kamu').slice(0, 24),
            avatar_initials: initials,
            avatar_color: avatarColor,
            birth_date: birthDate,
            location: location.trim() || 'Indonesia',
            bio: bio.trim() || state.user_profile.bio,
            hobbies: hobbies.trim(),
            interests,
            goals,
          };
      const res = await api<{ state: AppStateOverview }>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          user_profile: Object.keys(nextProfile).length ? nextProfile : undefined,
          timing_mode: timingMode,
          onboarding_done: true,
        }),
      });
      onSaved(res.state);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const inputCls = `w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition ${
    isDark
      ? 'border-white/12 bg-[#161920] text-white placeholder-zinc-500 focus:border-[#21c063]'
      : 'border-zinc-300 bg-zinc-50 text-zinc-900 placeholder-zinc-400 focus:border-[#21c063]'
  }`;

  return (
    <div
      className="anim-fade-in fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={() => mode === 'edit' && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`anim-scale-in flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border shadow-2xl ${
          isDark ? 'border-white/12 bg-[#101318] text-white' : 'border-zinc-200 bg-white text-zinc-900'
        }`}
      >
        {/* Header */}
        <div className={`flex items-center justify-between border-b px-5 py-4 ${isDark ? 'border-white/10' : 'border-zinc-200'}`}>
          <DopamindLogo
            size="sm"
            isDark={isDark}
            label={mode === 'onboarding' ? 'Kenalan Tanpa Login' : 'Edit Profil Lokal'}
            sublabel="Tanpa email · Tanpa password · 100% di laptopmu"
          />
          <button
            type="button"
            onClick={() => (mode === 'onboarding' ? saveProfile(true) : onClose())}
            className={`anim-btn-press rounded-full p-1.5 ${isDark ? 'text-zinc-400 hover:bg-white/10 hover:text-white' : 'text-zinc-500 hover:bg-zinc-100'}`}
            title={mode === 'onboarding' ? 'Lewati dulu' : 'Tutup'}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Step Progress Bar */}
        <div className="flex items-center gap-2 px-5 pt-4">
          {['Identitas', 'Hobi & Topik', 'Tujuan & Ritme'].map((lbl, idx) => (
            <button
              key={lbl}
              type="button"
              onClick={() => setStep(idx)}
              className="flex flex-1 flex-col gap-1.5 text-left"
            >
              <span className={`h-1.5 w-full overflow-hidden rounded-full ${isDark ? 'bg-white/10' : 'bg-zinc-200'}`}>
                <span
                  className="block h-full rounded-full bg-[#21c063] transition-all duration-300"
                  style={{ width: idx <= step ? '100%' : '0%' }}
                />
              </span>
              <span className={`text-[11px] font-semibold ${idx === step ? 'text-[#21c063]' : isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                {idx + 1}. {lbl}
              </span>
            </button>
          ))}
        </div>

        {/* Animated Step Body */}
        <div key={step} className="anim-slide-up flex-1 overflow-y-auto px-5 py-5 space-y-4">
          {step === 0 && (
            <>
              <div className="flex items-center gap-4">
                <div className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xl font-black text-white shadow-lg ${avatarColor}`}>
                  {initials}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {AVATAR_GRADIENTS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setAvatarColor(g.cls)}
                      className={`anim-btn-press rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                        avatarColor === g.cls
                          ? 'border-[#21c063] bg-[#21c063]/15 text-[#21c063]'
                          : isDark
                            ? 'border-white/10 text-zinc-400 hover:text-white'
                            : 'border-zinc-200 text-zinc-600'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-400">Nama panggilan</label>
                  <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="mis. Bagus" className={inputCls} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-400">Username (@handle)</label>
                  <input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="mis. bagus.notes" className={inputCls} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-400">
                    Tanggal lahir {age ? <span className="text-[#21c063]">({age} thn)</span> : null}
                  </label>
                  <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-400">Kota / domisili</label>
                  <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="mis. Bandung / Jakarta" className={inputCls} />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-400">Bio singkat</label>
                <textarea rows={2} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Ceritain dirimu secukupnya..." className={`${inputCls} resize-none`} />
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <div className="space-y-2">
                <p className="text-sm font-bold">Topik hidup yang lagi dekat sama kamu</p>
                <p className="text-xs text-zinc-400">Dipakai supaya agent tahu konteks pembahasan yang relevan (bukan cuma finansial & olahraga).</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {INTEREST_OPTIONS.map((opt) => {
                    const active = interests.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => toggleItem(interests, setInterests, opt)}
                        className={`anim-btn-press inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                          active
                            ? 'border-[#21c063] bg-[#21c063]/18 text-[#21c063]'
                            : isDark
                              ? 'border-white/12 text-zinc-300 hover:bg-white/8'
                              : 'border-zinc-300 text-zinc-700 hover:bg-zinc-100'
                        }`}
                      >
                        {active && <Check className="h-3.5 w-3.5" />}
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-400">Hobi & aktivitas harian</label>
                <input
                  value={hobbies}
                  onChange={(e) => setHobbies(e.target.value)}
                  placeholder="mis. lari pagi, ngopi, main gitar, baca buku, gaming"
                  className={inputCls}
                />
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="space-y-2">
                <p className="text-sm font-bold">Apa yang ingin dilatih di Dopamind?</p>
                <div className="grid gap-2 sm:grid-cols-2 pt-1">
                  {GOAL_OPTIONS.map((g) => {
                    const active = goals.includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => toggleItem(goals, setGoals, g)}
                        className={`anim-btn-press flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                          active
                            ? 'border-[#21c063] bg-[#21c063]/15 text-[#21c063]'
                            : isDark
                              ? 'border-white/12 text-zinc-300 hover:bg-white/8'
                              : 'border-zinc-300 text-zinc-700 hover:bg-zinc-100'
                        }`}
                      >
                        <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${active ? 'border-[#21c063] bg-[#21c063] text-black' : 'border-zinc-500'}`}>
                          {active && <Check className="h-3 w-3" />}
                        </span>
                        {g}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <p className="text-sm font-bold">Ritme balasan teman/agent</p>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: 'realistic', title: 'Realistis', desc: 'Acak 25 dtk–40 mnt' },
                    { id: 'fast', title: 'Cepat', desc: 'Acak 4–95 dtk' },
                    { id: 'instant', title: 'Instan', desc: 'Langsung 1–3 dtk' },
                  ] as const).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setTimingMode(m.id)}
                      className={`anim-btn-press rounded-xl border p-3 text-left transition ${
                        timingMode === m.id
                          ? 'border-[#25f4ee] bg-[#25f4ee]/12 text-[#25f4ee]'
                          : isDark
                            ? 'border-white/10 text-zinc-300 hover:bg-white/6'
                            : 'border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                      }`}
                    >
                      <p className="text-xs font-bold">{m.title}</p>
                      <p className="mt-0.5 text-[10.5px] opacity-75">{m.desc}</p>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className={`flex items-center justify-between border-t px-5 py-3.5 ${isDark ? 'border-white/10' : 'border-zinc-200'}`}>
          <div className="flex items-center gap-2">
            {step > 0 ? (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className={`anim-btn-press inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${isDark ? 'text-zinc-300 hover:bg-white/10' : 'text-zinc-700 hover:bg-zinc-100'}`}
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Kembali
              </button>
            ) : mode === 'onboarding' ? (
              <button
                type="button"
                onClick={() => saveProfile(true)}
                className="rounded-xl px-3 py-2 text-xs font-medium text-zinc-400 hover:text-zinc-200"
              >
                Nanti saja
              </button>
            ) : null}
          </div>

          {step < 2 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="anim-btn-press inline-flex items-center gap-1.5 rounded-xl bg-[#21c063] px-5 py-2 text-xs font-bold text-black hover:brightness-110"
            >
              Lanjut <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => saveProfile(false)}
              className="anim-btn-press inline-flex items-center gap-1.5 rounded-xl bg-[#21c063] px-5 py-2 text-xs font-bold text-black hover:brightness-110 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {saving ? 'Menyimpan...' : mode === 'onboarding' ? 'Mulai Dopamind' : 'Simpan Profil'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
