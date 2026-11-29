import type { Phase } from '../talk/machine'
import type { Key } from '../i18n'
import { Bi } from './Bi'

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

/** Big status circle: grey getting ready, green listening, yellow thinking, blue asking, teal speaking. */
export function StateCircle({ phase, level, onPress }: { phase: Phase; level: number; onPress?: () => void }) {
  const scale = phase === 'listening' || phase === 'confirming' || phase === 'retract' ? 1 + Math.min(level, 1) * 0.12 : 1
  return (
    <button
      type="button"
      className={`state-circle phase-${phase}`}
      onClick={onPress}
      aria-live="polite"
      style={{ ['--pulse' as string]: scale }}
    >
      <span className="state-circle-ring" aria-hidden />
      <Bi k={LABEL[phase]} className="state-circle-label" />
    </button>
  )
}
