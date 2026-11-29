// A clay diya lamp: unlit (a wick) or lit (a flame with a soft glow). Decoration only.
export function Lamp({ lit, size = 64 }: { lit: boolean; size?: number }) {
  return (
    <svg className={`lamp ${lit ? 'lit' : ''}`} viewBox="0 0 120 120" width={size} height={size} aria-hidden focusable="false">
      {lit && <circle className="lamp-glow" cx="60" cy="58" r="44" fill="url(#lamp-glow)" />}
      <defs>
        <radialGradient id="lamp-glow">
          <stop offset="0" stopColor="#ffd27a" stopOpacity="0.7" />
          <stop offset="1" stopColor="#ffd27a" stopOpacity="0" />
        </radialGradient>
      </defs>
      {lit ? (
        <g className="lamp-flame">
          <path d="M60 22 C66 38 78 48 78 60 C78 70 70 76 60 76 C50 76 42 70 42 60 C42 48 54 38 60 22Z" fill="#ffb627" />
          <path d="M60 44 C63 52 68 57 68 63 C68 68 64 71 60 71 C56 71 52 68 52 63 C52 57 57 52 60 44Z" fill="#fff1c9" />
        </g>
      ) : (
        <path d="M60 64 q-3 -8 2 -14" fill="none" stroke="#9a8f85" strokeWidth="3" strokeLinecap="round" />
      )}
      <path d="M8 72 Q60 128 112 72 Q86 80 60 80 Q34 80 8 72Z" fill={lit ? '#d9733f' : '#7a6557'} />
      <path d="M8 72 Q34 80 60 80 Q86 80 112 72" fill="none" stroke={lit ? '#f3a56f' : '#98806f'} strokeWidth="4" strokeLinecap="round" />
      <path d="M38 92 q22 10 44 0" fill="none" stroke={lit ? '#b4552a' : '#5e4c41'} strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}
