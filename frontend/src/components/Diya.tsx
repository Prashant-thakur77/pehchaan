// Diya: Pehchaan's lamp-flame friend. Her face shows what the app is doing, so the state is readable
// without words. Drawn in code (recolours with the phrase's colour, sharp at any size).

export type Mood = 'idle' | 'listening' | 'thinking' | 'asking' | 'happy' | 'sorry' | 'sleep'

const INK = '#17130f'

function Face({ mood }: { mood: Mood }) {
  const eye = (cx: number) => {
    switch (mood) {
      case 'happy':
      case 'idle':
        return <path d={`M${cx - 16} 252 q16 -20 32 0`} fill="none" stroke={INK} strokeWidth={9} strokeLinecap="round" />
      case 'sleep':
        return <path d={`M${cx - 16} 248 q16 12 32 0`} fill="none" stroke={INK} strokeWidth={8} strokeLinecap="round" />
      case 'sorry':
        return <path d={`M${cx - 14} 246 q14 14 28 0`} fill="none" stroke={INK} strokeWidth={9} strokeLinecap="round" />
      case 'thinking':
        return <circle cx={cx - 6} cy={238} r={11} fill={INK} />
      default:
        return (
          <g>
            <circle cx={cx} cy={246} r={17} fill="#fff8ec" stroke={INK} strokeWidth={7} />
            <circle cx={cx + (mood === 'asking' ? 3 : 0)} cy={mood === 'listening' ? 249 : 246} r={8} fill={INK} />
          </g>
        )
    }
  }
  const mouth = () => {
    switch (mood) {
      case 'happy':
        return <path d="M172 282 h56 q0 40 -28 40 q-28 0 -28 -40z" fill={INK} />
      case 'listening':
        return <ellipse cx={200} cy={296} rx={13} ry={16} fill={INK} />
      case 'sleep':
        return <ellipse cx={200} cy={294} rx={9} ry={7} fill={INK} />
      case 'sorry':
        return <path d="M180 306 q20 -18 40 0" fill="none" stroke={INK} strokeWidth={9} strokeLinecap="round" />
      case 'thinking':
        return <path d="M186 298 h28" stroke={INK} strokeWidth={9} strokeLinecap="round" />
      case 'asking':
        return <path d="M182 294 q18 14 36 0" fill="none" stroke={INK} strokeWidth={9} strokeLinecap="round" />
      default:
        return <path d="M178 288 q22 24 44 0" fill="none" stroke={INK} strokeWidth={9} strokeLinecap="round" />
    }
  }
  return (
    <g>
      <g className="diya-eyes">
        {eye(158)}
        {eye(242)}
      </g>
      {mood === 'asking' && <path d="M222 214 q20 -14 40 -4" fill="none" stroke={INK} strokeWidth={7} strokeLinecap="round" />}
      {mood === 'sorry' && (
        <g stroke={INK} strokeWidth={7} strokeLinecap="round">
          <path d="M140 222 l30 -10" />
          <path d="M260 222 l-30 -10" />
        </g>
      )}
      <g className="diya-mouth">{mouth()}</g>
      {(mood === 'happy' || mood === 'idle') && (
        <g fill="#ff8a7a" opacity={0.55}>
          <ellipse cx={128} cy={286} rx={18} ry={11} />
          <ellipse cx={272} cy={286} rx={18} ry={11} />
        </g>
      )}
    </g>
  )
}

const SPARKS: [number, number, number][] = [[64, 120, 14], [340, 96, 18], [372, 220, 10], [30, 236, 11], [300, 30, 9]]
const star = (x: number, y: number, r: number) =>
  `M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r}Z`

/** The flame body rises from the bottom edge; its tip sways gently (still under reduced motion). */
export function Diya({ mood = 'idle', color = '#ffb020', level = 0, className }: {
  mood?: Mood
  color?: string
  level?: number
  className?: string
}) {
  const s = 1 + Math.min(level, 1) * 0.05
  return (
    <svg className={`diya ${className ?? ''}`} viewBox="0 0 400 420" aria-hidden focusable="false"
      style={{ ['--s' as string]: s }}>
      <g className="diya-body">
        <path
          d="M214 18 C 232 70, 300 112, 344 176 C 382 232, 392 300, 372 352 C 352 404, 290 432, 200 432 C 110 432, 46 404, 28 352 C 8 296, 26 226, 78 168 C 120 122, 168 92, 214 18 Z"
          fill={color}
        />
        <path d="M214 18 C 222 52, 246 74, 262 96" fill="none" stroke="#fff8ec" strokeOpacity={0.5} strokeWidth={10} strokeLinecap="round" />
        <Face mood={mood} />
      </g>
      {mood === 'sleep' && (
        <g className="diya-z" fill={INK} fontFamily="var(--font-display)" fontWeight={700}>
          <text x={300} y={150} fontSize={44}>z</text>
          <text x={334} y={112} fontSize={32}>z</text>
        </g>
      )}
      {(mood === 'happy' || mood === 'asking') && (
        <g className="diya-sparks" fill="#fff8ec">
          {SPARKS.map(([x, y, r], i) => (
            <path key={i} d={star(x, y, r)} style={{ animationDelay: `${i * 0.35}s` }} />
          ))}
        </g>
      )}
    </svg>
  )
}
