/** Pass Around Logo – zwei Karten, die weitergegeben werden (aus dem Designentwurf). */
export function Logo({ size = 128, arrow = true }: { size?: number; arrow?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 112 112" aria-hidden="true">
      <rect x="22" y="24" width="50" height="68" rx="13" transform="rotate(-13 47 58)" fill="var(--surface2)" />
      <rect x="40" y="20" width="50" height="68" rx="13" transform="rotate(9 65 54)" fill="var(--accent)" />
      {arrow && (
        <>
          <path d="M57 61a9.5 9.5 0 1 0 1.5-14" fill="none" stroke="#000" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M54.5 42l4 5-6 2.5" fill="none" stroke="#000" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}
