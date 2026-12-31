import { useEffect, useState } from 'react';

export interface DopamindAndroidBridge {
  isAndroid?: () => boolean;
  getServerUrl?: () => string;
  getSafeInsetsJson?: () => string;
  openServerSettings?: () => void;
  copyText?: (text: string) => void;
  openExternalApp?: (url: string) => void;
}

declare global {
  interface Window {
    DopamindAndroid?: DopamindAndroidBridge;
  }
}

const SESSION_KEY = 'dopamind_platform_android';

export function isAndroidClient(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.DopamindAndroid?.isAndroid?.()) return true;
    if (window.DopamindAndroid) return true;
    const params = new URLSearchParams(window.location.search);
    if (params.get('platform') === 'desktop') {
      sessionStorage.removeItem(SESSION_KEY);
      return false;
    }
    if (params.get('platform') === 'android') {
      sessionStorage.setItem(SESSION_KEY, '1');
      return true;
    }
    if (/DopamindAndroid/i.test(navigator.userAgent || '')) {
      sessionStorage.setItem(SESSION_KEY, '1');
      return true;
    }
    if (sessionStorage.getItem(SESSION_KEY) === '1') return true;
  } catch {}
  return false;
}

export function useIsMobile(): boolean {
  const compute = () =>
    typeof window !== 'undefined' && (window.innerWidth < 820 || isAndroidClient());
  const [mobile, setMobile] = useState<boolean>(compute);

  useEffect(() => {
    const onResize = () => setMobile(compute());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return mobile;
}

export async function readClipboardSafe(): Promise<string> {
  try {
    if (navigator.clipboard?.readText) {
      return await navigator.clipboard.readText();
    }
  } catch {}
  return '';
}

export async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (window.DopamindAndroid?.copyText) {
      window.DopamindAndroid.copyText(text);
      return true;
    }
  } catch {}
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export function getAndroidServerUrl(): string {
  try {
    return window.DopamindAndroid?.getServerUrl?.() || window.location.origin;
  } catch {
    return window.location.origin;
  }
}

export function openAndroidServerSettings(): void {
  try {
    if (window.DopamindAndroid?.openServerSettings) {
      window.DopamindAndroid.openServerSettings();
      return;
    }
  } catch {}
}

export function initNativeAndroidChrome(): void {
  if (typeof window === 'undefined' || !isAndroidClient()) return;
  try {
    document.body?.classList.add('android-native');
    const raw = window.DopamindAndroid?.getSafeInsetsJson?.();
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.top === 'number') {
        document.documentElement.style.setProperty('--dm-safe-top', `${Math.max(0, parsed.top)}px`);
      }
      if (typeof parsed?.bottom === 'number') {
        document.documentElement.style.setProperty('--dm-safe-bottom', `${Math.max(0, parsed.bottom)}px`);
      }
    }
  } catch {}
}

export function openExternalSocialApp(url: string): void {
  if (!url) return;
  try {
    if (window.DopamindAndroid?.openExternalApp) {
      window.DopamindAndroid.openExternalApp(url);
      return;
    }
  } catch {}
  window.open(url, '_blank', 'noopener,noreferrer');
}
