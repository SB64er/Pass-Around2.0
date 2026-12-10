import { fx } from '../lib/feedback';
import { copyText, inviteUrl, shareInvite } from '../lib/share';
import { toast } from '../store/ui';

export async function copyCode(code: string) {
  fx();
  if (await copyText(code)) toast('Lobby-Code kopiert');
  else toast('Kopieren nicht möglich', true);
}

export async function invite(code: string) {
  fx();
  const r = await shareInvite(code);
  if (r === 'copied') toast('Einladungslink kopiert');
  else if (r === 'failed') toast(`Link: ${inviteUrl(code)}`, true, 5000);
}

export function CodeTiles({ code }: { code: string }) {
  return (
    <div className="code-tiles" aria-label={`Lobby-Code ${code.split('').join(' ')}`} role="img">
      {code.split('').map((d, i) => (
        <span key={i} className={`code-tile ${i === 3 ? 'gap' : ''}`}>
          {d}
        </span>
      ))}
    </div>
  );
}
