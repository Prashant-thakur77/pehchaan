// A short burst of marigold petals and sparks. Decoration only; hidden under reduced motion.
const COLORS = ['#ffb627', '#ff8a3d', '#f8a4d2', '#8fd9b0', '#fff1c9', '#ffd27a']

export function Burst({ count = 22 }: { count?: number }) {
  return (
    <div className="burst" aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.3
        const dist = 90 + ((i * 37) % 70)
        return (
          <i key={i} style={{
            ['--x' as string]: `${Math.cos(angle) * dist}px`,
            ['--y' as string]: `${Math.sin(angle) * dist - 40}px`,
            ['--r' as string]: `${(i * 47) % 360}deg`,
            ['--d' as string]: `${(i % 5) * 40}ms`,
            background: COLORS[i % COLORS.length],
            borderRadius: i % 2 ? '50% 0' : '50%',
          }} />
        )
      })}
    </div>
  )
}
