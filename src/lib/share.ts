/** Kopieren und Teilen mit Fallbacks für ältere Browser. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* Fallback unten */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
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

export function inviteUrl(code: string): string {
  return `${window.location.origin}/spielen/online/beitreten?code=${encodeURIComponent(code)}`;
}

/** Teilt über das System-Teilen-Menü; sonst wird der Link kopiert. Rückgabe: 'shared' | 'copied' | 'failed'. */
export async function shareInvite(code: string): Promise<'shared' | 'copied' | 'failed'> {
  const url = inviteUrl(code);
  const text = `Komm in meine Pass Around Lobby! Code: ${code}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Pass Around', text, url });
      return 'shared';
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'shared';
    }
  }
  return (await copyText(url)) ? 'copied' : 'failed';
}

export const formatCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;
