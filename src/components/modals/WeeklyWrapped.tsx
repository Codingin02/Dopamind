import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { X, ChevronLeft, ChevronRight, Pause, Play, Download, Send, Sparkles } from 'lucide-react';
import { api } from '../../lib/api';

export interface WrappedData {
  week_key: string;
  week_label: string;
  is_sunday: boolean;
  is_weekend: boolean;
  has_unseen_recap: boolean;
  persona_title: string;
  avg_ego_heat: number;
  entries_count: number;
  total_words: number;
  total_sentences: number;
  ego_word_count: number;
  reflection_word_count: number;
  top_words: { word: string; count: number }[];
  peak_hour: number | null;
  right_count: number;
  wrong_count: number;
  top_wrong_reason: string;
  top_domains: { domain: string; label: string; count: number }[];
  top_voices: { id: string; display_name: string; handle: string; accent_color: string; initials: string; count: number }[];
  sharpest_comment: { body: string; display_name: string; handle: string } | null;
  total_tokens: number;
}

const SLIDE_PALETTES = [
  { bg: '#090b10', core: 0x25f4ee, ring: 0xfe2c55 }, // 1. Hero
  { bg: '#14090e', core: 0xf43f5e, ring: 0xfbbf24 }, // 2. Pola Ego
  { bg: '#071316', core: 0x34d399, ring: 0x25f4ee }, // 3. Kata & Kalimat
  { bg: '#0d0c1a', core: 0x708dff, ring: 0xa78bfa }, // 4. Sektor Terpanas
  { bg: '#141008', core: 0xfbbf24, ring: 0xf97316 }, // 5. Suara Pengingat
  { bg: '#06140e', core: 0x21c063, ring: 0x2dd4bf }, // 6. Komitmen
];

interface WeeklyWrappedProps {
  open: boolean;
  onClose: () => void;
  onSentCommitment?: () => void;
}

export const WeeklyWrapped: React.FC<WeeklyWrappedProps> = ({ open, onClose, onSentCommitment }) => {
  const [data, setData] = useState<WrappedData | null>(null);
  const [slide, setSlide] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [commitment, setCommitment] = useState('');
  const [sent, setSent] = useState(false);

  const canvasHostRef = useRef<HTMLDivElement>(null);
  const paletteRef = useRef(SLIDE_PALETTES[0]);
  paletteRef.current = SLIDE_PALETTES[slide] || SLIDE_PALETTES[0];

  const TOTAL_SLIDES = 6;

  useEffect(() => {
    if (!open) return;
    setSlide(0);
    setSent(false);
    setAutoPlay(true);
    api<WrappedData>('/api/weekly-wrapped')
      .then((res) => {
        setData(res);
        api('/api/weekly-wrapped/seen', {
          method: 'POST',
          body: JSON.stringify({ week_key: res.week_key }),
        }).catch(() => {});
      })
      .catch(() => {});
  }, [open]);

  // Auto-advance Spotify Wrapped rhythm
  useEffect(() => {
    if (!open || !autoPlay || slide >= TOTAL_SLIDES - 1) return;
    const t = window.setTimeout(() => setSlide((s) => Math.min(TOTAL_SLIDES - 1, s + 1)), 6500);
    return () => window.clearTimeout(t);
  }, [open, autoPlay, slide]);

  // Keyboard nav
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'ArrowRight') setSlide((s) => Math.min(TOTAL_SLIDES - 1, s + 1));
      if (e.key === 'ArrowLeft') setSlide((s) => Math.max(0, s - 1));
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Live 60 FPS Three.js WebGL backdrop (crystalline icosahedron + rings + floating particles)
  useEffect(() => {
    if (!open || !canvasHostRef.current) return;
    const host = canvasHostRef.current;
    const width = host.clientWidth || 960;
    const height = host.clientHeight || 640;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 100);
    camera.position.z = 5.4;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const coreGeo = new THREE.IcosahedronGeometry(1.45, 1);
    const coreMat = new THREE.MeshBasicMaterial({
      color: paletteRef.current.core,
      wireframe: true,
      transparent: true,
      opacity: 0.34,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    scene.add(core);

    const ringGeo = new THREE.TorusGeometry(2.35, 0.018, 12, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: paletteRef.current.ring,
      transparent: true,
      opacity: 0.45,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2.6;
    scene.add(ring);

    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(2.85, 0.012, 10, 96),
      new THREE.MeshBasicMaterial({ color: paletteRef.current.core, transparent: true, opacity: 0.25 })
    );
    ring2.rotation.y = Math.PI / 3;
    scene.add(ring2);

    const count = 420;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 2.4 + Math.random() * 5.2;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const pMat = new THREE.PointsMaterial({
      color: paletteRef.current.core,
      size: 0.045,
      transparent: true,
      opacity: 0.72,
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    let targetX = 0;
    let targetY = 0;
    const onMove = (e: MouseEvent) => {
      targetX = (e.clientX / window.innerWidth - 0.5) * 0.7;
      targetY = (e.clientY / window.innerHeight - 0.5) * 0.5;
    };
    window.addEventListener('mousemove', onMove);

    const onResize = () => {
      const w = host.clientWidth || 960;
      const h = host.clientHeight || 640;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let raf = 0;
    const targetCore = new THREE.Color(paletteRef.current.core);
    const targetRing = new THREE.Color(paletteRef.current.ring);

    const animate = () => {
      raf = requestAnimationFrame(animate);
      targetCore.setHex(paletteRef.current.core);
      targetRing.setHex(paletteRef.current.ring);
      coreMat.color.lerp(targetCore, 0.05);
      pMat.color.lerp(targetCore, 0.05);
      ringMat.color.lerp(targetRing, 0.05);
      (ring2.material as THREE.MeshBasicMaterial).color.lerp(targetCore, 0.05);

      core.rotation.y += 0.0045;
      core.rotation.x += 0.002;
      ring.rotation.z += 0.0035;
      ring2.rotation.x -= 0.0028;
      particles.rotation.y -= 0.0012;

      camera.position.x += (targetX - camera.position.x) * 0.05;
      camera.position.y += (-targetY - camera.position.y) * 0.05;
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('resize', onResize);
      coreGeo.dispose();
      coreMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      pGeo.dispose();
      pMat.dispose();
      renderer.dispose();
    };
  }, [open]);

  function downloadPosterPng() {
    if (!data) return;
    const c = document.createElement('canvas');
    c.width = 1080;
    c.height = 1350;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
    grad.addColorStop(0, '#091118');
    grad.addColorStop(0.5, '#0d0d14');
    grad.addColorStop(1, '#091c15');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1350);

    ctx.strokeStyle = 'rgba(37,244,238,0.22)';
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 48, 984, 1254);

    ctx.fillStyle = '#25f4ee';
    ctx.font = '700 28px Inter, Segoe UI, sans-serif';
    ctx.fillText(`DOPAMIND WRAPPED • ${data.week_label.toUpperCase()}`, 96, 130);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 76px Inter, Segoe UI, sans-serif';
    ctx.fillText(data.persona_title, 96, 255);

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '500 32px Inter, Segoe UI, sans-serif';
    ctx.fillText(`Rata-rata Panas Ego: ${data.avg_ego_heat}/100`, 96, 330);
    ctx.fillText(`Benar / Waspada: ${data.right_count} / ${data.wrong_count}`, 96, 386);
    ctx.fillText(`Total Kata: ${data.total_words} kata (${data.total_sentences} kalimat)`, 96, 442);
    ctx.fillText(`Kata Ego vs Refleksi: ${data.ego_word_count} : ${data.reflection_word_count}`, 96, 498);

    ctx.fillStyle = '#34d399';
    ctx.font = '700 30px Inter, Segoe UI, sans-serif';
    ctx.fillText('KATA ANDALAN:', 96, 610);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 48px Inter, Segoe UI, sans-serif';
    ctx.fillText(data.top_words.map((w) => `#${w.word}`).slice(0, 4).join('  '), 96, 678);

    if (data.sharpest_comment) {
      ctx.fillStyle = '#fbbf24';
      ctx.font = '700 26px Inter, Segoe UI, sans-serif';
      ctx.fillText(`PENGINGAT TERKUAT (${data.sharpest_comment.display_name}):`, 96, 800);
      ctx.fillStyle = '#e4e4e7';
      ctx.font = '500 30px Inter, Segoe UI, sans-serif';
      const words = data.sharpest_comment.body.split(' ');
      let line = '';
      let y = 858;
      for (const w of words) {
        if ((line + w).length > 42) {
          ctx.fillText(line, 96, y);
          line = `${w} `;
          y += 42;
        } else {
          line += `${w} `;
        }
      }
      ctx.fillText(line, 96, y);
    }

    ctx.fillStyle = '#71717a';
    ctx.font = '600 24px Inter, Segoe UI, sans-serif';
    ctx.fillText('Lokal & Privat • Cermin Realitas Dopamind', 96, 1245);

    const a = document.createElement('a');
    a.download = `dopamind-${data.week_key}.png`;
    a.href = c.toDataURL('image/png');
    a.click();
  }

  async function submitCommitment(e: React.FormEvent) {
    e.preventDefault();
    if (!commitment.trim() || !data) return;
    await api('/api/chats/thread_antigravity/messages', {
      method: 'POST',
      body: JSON.stringify({
        body: `[Komitmen ${data.week_label}] ${commitment.trim()}`,
      }),
    });
    setSent(true);
    setCommitment('');
    onSentCommitment?.();
  }

  if (!open) return null;
  const pal = SLIDE_PALETTES[slide] || SLIDE_PALETTES[0];

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col overflow-hidden text-white transition-colors duration-700"
      style={{ backgroundColor: pal.bg }}
    >
      {/* Three.js 3D Interactive WebGL Canvas */}
      <div ref={canvasHostRef} className="pointer-events-none absolute inset-0" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/65" />

      {/* Top story progress bars */}
      <div className="relative z-10 flex items-center gap-2 px-6 pt-5">
        {Array.from({ length: TOTAL_SLIDES }).map((_, i) => (
          <button
            key={i}
            onClick={() => setSlide(i)}
            className="h-1 flex-1 overflow-hidden rounded-full bg-white/20"
          >
            <div
              className="h-full bg-white transition-all duration-300"
              style={{ width: i <= slide ? '100%' : '0%' }}
            />
          </button>
        ))}
        <button
          onClick={() => setAutoPlay((v) => !v)}
          className="ml-3 rounded-full bg-white/10 p-1.5 hover:bg-white/20"
          title={autoPlay ? 'Jeda' : 'Putar otomatis'}
        >
          {autoPlay ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
        <button
          onClick={onClose}
          className="rounded-full bg-white/10 p-1.5 hover:bg-white/20"
          title="Tutup"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Main Slide Content */}
      <div className="relative z-10 flex flex-1 items-center justify-center px-8">
        {!data ? (
          <p className="text-sm text-zinc-400">Menyusun rekap mingguanmu...</p>
        ) : (
          <div key={slide} className="anim-slide-up max-w-2xl w-full text-center space-y-5">
            {slide === 0 && (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-4 py-1 text-xs font-bold uppercase tracking-[0.2em] text-[#25f4ee] backdrop-blur">
                  <Sparkles className="h-3.5 w-3.5" /> {data.week_label}
                </span>
                <h1 className="text-5xl font-black tracking-tight sm:text-6xl">
                  Cermin Pekan Ini
                </h1>
                <p className="mx-auto max-w-lg text-base text-zinc-300 leading-relaxed">
                  Dari <strong>{data.entries_count}</strong> tulisan dan <strong>{data.total_words}</strong> kata yang kamu bagikan — inilah gambaran paling jujur tentang egomu pekan ini.
                </p>
                <div className="pt-2">
                  <span className="inline-block rounded-2xl border border-white/15 bg-black/40 px-6 py-3 text-xl font-extrabold text-white backdrop-blur">
                    {data.persona_title}
                  </span>
                </div>
              </>
            )}

            {slide === 1 && (
              <>
                <p className="text-xs font-bold uppercase tracking-[0.24em] text-rose-300">Panas Ego vs Ketenangan</p>
                <div className="text-[108px] font-black leading-none tracking-tighter text-white drop-shadow-2xl">
                  {data.avg_ego_heat}
                  <span className="text-3xl font-bold text-zinc-400">/100</span>
                </div>
                <div className="flex justify-center gap-6 pt-2 text-lg font-bold">
                  <span className="rounded-2xl bg-emerald-500/20 px-5 py-2 text-emerald-300 border border-emerald-400/30">
                    {data.right_count} Benar / Membumi
                  </span>
                  <span className="rounded-2xl bg-rose-500/20 px-5 py-2 text-rose-300 border border-rose-400/30">
                    {data.wrong_count} Perlu Koreksi
                  </span>
                </div>
                <p className="text-sm text-zinc-300">
                  Pemicu paling sering muncul: <strong className="text-amber-300">{data.top_wrong_reason}</strong>
                </p>
              </>
            )}

            {slide === 2 && (
              <>
                <p className="text-xs font-bold uppercase tracking-[0.24em] text-emerald-300">Kata & Kalimatmu</p>
                <h2 className="text-6xl font-black tracking-tight text-white">
                  “{data.top_words[0]?.word || 'tenang'}”
                </h2>
                <p className="text-sm text-zinc-300">
                  Kata paling sering kamu tulis ({data.top_words[0]?.count || 0}×) dari total <strong>{data.total_words}</strong> kata & <strong>{data.total_sentences}</strong> kalimat.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {data.top_words.slice(1).map((w) => (
                    <span key={w.word} className="rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-sm font-semibold backdrop-blur">
                      {w.word} · {w.count}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-zinc-400">
                  Rasio kata ego vs refleksi: <strong className="text-rose-300">{data.ego_word_count}</strong> : <strong className="text-emerald-300">{data.reflection_word_count}</strong>
                  {data.peak_hour !== null ? ` • Jam paling aktif: ${String(data.peak_hour).padStart(2, '0')}:00 WIB` : ''}
                </p>
              </>
            )}

            {slide === 3 && (
              <>
                <p className="text-xs font-bold uppercase tracking-[0.24em] text-[#708dff]">Sektor Paling Menyita Pikiran</p>
                <h2 className="text-5xl font-black tracking-tight">
                  {data.top_domains[0]?.label || 'Keseharian'}
                </h2>
                <div className="mx-auto max-w-md space-y-2.5 pt-2 text-left">
                  {data.top_domains.slice(0, 4).map((d, idx) => (
                    <div key={d.domain} className="flex items-center justify-between rounded-2xl border border-white/10 bg-black/40 px-4 py-2.5 backdrop-blur">
                      <span className="text-sm font-semibold">
                        #{idx + 1} {d.label}
                      </span>
                      <span className="text-xs font-bold text-[#708dff]">{d.count} catatan</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {slide === 4 && (
              <>
                <p className="text-xs font-bold uppercase tracking-[0.24em] text-amber-300">Suara yang Paling Mengingatkan</p>
                <div className="grid grid-cols-2 gap-3 pt-1 max-w-lg mx-auto">
                  {data.top_voices.map((v) => (
                    <div key={v.id} className="rounded-2xl border border-white/12 bg-black/45 p-3 text-left backdrop-blur">
                      <p className="text-sm font-bold" style={{ color: v.accent_color }}>{v.display_name}</p>
                      <p className="text-[11px] text-zinc-400">@{v.handle} • {v.count} respons</p>
                    </div>
                  ))}
                </div>
                {data.sharpest_comment && (
                  <blockquote className="mx-auto max-w-lg rounded-2xl border border-amber-400/25 bg-black/50 p-4 text-sm italic text-zinc-200 backdrop-blur">
                    “{data.sharpest_comment.body}”
                    <footer className="mt-1.5 text-xs not-italic text-amber-300">
                      — {data.sharpest_comment.display_name}
                    </footer>
                  </blockquote>
                )}
              </>
            )}

            {slide === 5 && (
              <>
                <p className="text-xs font-bold uppercase tracking-[0.24em] text-emerald-300">Langkah Pekan Depan</p>
                <h2 className="text-4xl font-black tracking-tight sm:text-5xl">
                  Satu Hal yang Ingin Ditenangkan
                </h2>
                <p className="text-xs text-zinc-400">
                  Token MCP & Bridge terpakai total: <strong className="text-cyan-300">{data.total_tokens.toLocaleString('id-ID')}</strong>
                </p>
                <form onSubmit={submitCommitment} className="mx-auto flex max-w-lg gap-2 pt-2">
                  <input
                    value={commitment}
                    onChange={(e) => setCommitment(e.target.value)}
                    placeholder="mis. Tunggu 24 jam sebelum posting / tidur jam 23"
                    className="flex-1 rounded-full border border-white/20 bg-black/50 px-5 py-3 text-sm text-white outline-none placeholder-zinc-400 backdrop-blur"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#21c063] px-5 py-3 text-sm font-bold text-black hover:brightness-110"
                  >
                    <Send className="h-4 w-4" /> Simpan
                  </button>
                </form>
                {sent && <p className="text-xs font-semibold text-emerald-300">Tersimpan ke chat Tama untuk refleksi pekan depan.</p>}
                <div className="flex justify-center gap-3 pt-2">
                  <button
                    onClick={downloadPosterPng}
                    className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 py-2.5 text-xs font-bold hover:bg-white/20 backdrop-blur"
                  >
                    <Download className="h-4 w-4" /> Unduh Poster PNG
                  </button>
                  <button
                    onClick={onClose}
                    className="rounded-full bg-white px-5 py-2.5 text-xs font-bold text-black hover:bg-zinc-200"
                  >
                    Kembali ke Dopamind
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Bottom Prev / Next Arrows */}
      <div className="relative z-10 flex items-center justify-between px-8 pb-6">
        <button
          onClick={() => setSlide((s) => Math.max(0, s - 1))}
          disabled={slide === 0}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/40 px-4 py-2 text-xs font-semibold backdrop-blur hover:bg-white/10 disabled:opacity-30"
        >
          <ChevronLeft className="h-4 w-4" /> Sebelumnya
        </button>
        <span className="text-xs font-mono text-white/55">
          {slide + 1} / {TOTAL_SLIDES}
        </span>
        <button
          onClick={() => setSlide((s) => Math.min(TOTAL_SLIDES - 1, s + 1))}
          disabled={slide === TOTAL_SLIDES - 1}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/40 px-4 py-2 text-xs font-semibold backdrop-blur hover:bg-white/10 disabled:opacity-30"
        >
          Berikutnya <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
