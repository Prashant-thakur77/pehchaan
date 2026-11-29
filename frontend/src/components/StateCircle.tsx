import type { Key } from '../i18n'
import type { Phase } from '../talk/machine'
import { Bi } from './Bi'
import { Icon } from './Icon'

const LABEL: Record<Phase, Key> = {
  idle: 'talkIdle',
  calibrating: 'talkCalibrating',
  listening: 'talkListening',
  thinking: 'talkThinking',
  asking: 'talkAsking',
  confirming: 'talkConfirming',
  speaking: 'talkSpeaking',
  retract: 'talkRetractWindow',
  stopped: 'talkStopped',
}

const HUE: Partial<Record<Phase, string>> = {
  idle: 'var(--state-idle)',
  stopped: 'var(--state-idle)',
  calibrating: 'var(--state-idle)',
  listening: 'var(--state-listen)',
  thinking: 'var(--state-think)',
  confirming: 'var(--state-listen)',
}

/** The voice stage: a coloured panel whose rings move with the voice. While it asks or speaks it takes the
 * colour and icon of the phrase, so the meaning is visible to people who cannot read. */
export function StateCircle({ phase, level, onPress, color, icon }: {
  phase: Phase
  level: number
  onPress?: () => void
  color?: string
  icon?: string
}) {
  const listening = phase === 'listening' || phase === 'confirming' || phase === 'retract'
  const hue = (phase === 'asking' || phase === 'speaking' || phase === 'retract' || phase === 'confirming') && color
    ? color
    : HUE[phase] ?? 'var(--state-ask)'
  const glyph = icon && (phase === 'asking' || phase === 'confirming' || phase === 'speaking' || phase === 'retract')
    ? icon
    : phase === 'speaking' ? 'speak' : 'mic'
  return (
    <button
      type="button"
      className={`hero state-circle phase-${phase}`}
      onClick={onPress}
      aria-live="polite"
      style={{ ['--hue' as string]: hue, ['--level' as string]: listening ? Math.min(level, 1) : 0 }}
    >
      <span className="hero-rings" aria-hidden>
        <span className="ring r3" />
        <span className="ring r2" />
        <span className="ring r1" />
        <span className="hero-core"><Icon name={glyph} size={52} /></span>
      </span>
      <Bi k={LABEL[phase]} className="hero-label" />
    </button>
  )
}
