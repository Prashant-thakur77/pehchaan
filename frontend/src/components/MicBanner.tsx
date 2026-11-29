import type { RecorderErrorCode } from '../audio/recorder'
import type { Key } from '../i18n'
import { Bi } from './Bi'

const KEY: Record<RecorderErrorCode, Key> = {
  no_media_devices: 'micUnavailable',
  permission_denied: 'micDenied',
  no_input: 'micNoInput',
  busy: 'micBusy',
}

/** Shown when the mic cannot be used; points to the recorded samples and the live link. */
export function MicBanner({ code, onRetry }: { code: RecorderErrorCode; onRetry?: () => void }) {
  return (
    <div className="banner amber mic-banner" role="alert">
      <Bi k={KEY[code]} />
      {onRetry && code !== 'no_media_devices' && (
        <button className="btn secondary" onClick={onRetry}>
          <Bi k="micRetry" />
        </button>
      )}
    </div>
  )
}
