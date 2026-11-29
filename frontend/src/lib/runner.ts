// Runs a pure reducer: dispatch(event) -> new state + effects; effects run one after another and may
// dispatch further events. Components subscribe to state; nothing in here touches the DOM.

import { useEffect, useState } from 'react'

export type Reducer<S, E, F> = (s: S, e: E) => { state: S; effects: F[] }
export type Executor<E, F> = (effect: F, dispatch: (e: E) => void, signal: AbortSignal) => Promise<void>

export class Runner<S, E, F> {
  state: S
  private listeners = new Set<(s: S) => void>()
  private queue: Promise<void> = Promise.resolve()
  private abort = new AbortController()
  private readonly reducer: Reducer<S, E, F>
  private readonly exec: Executor<E, F>

  constructor(reducer: Reducer<S, E, F>, initial: S, exec: Executor<E, F>) {
    this.reducer = reducer
    this.state = initial
    this.exec = exec
  }

  dispatch = (e: E): void => {
    if (this.abort.signal.aborted) return
    const { state, effects } = this.reducer(this.state, e)
    this.state = state
    for (const fn of this.listeners) fn(state)
    for (const f of effects) {
      const signal = this.abort.signal
      this.queue = this.queue.then(() => (signal.aborted ? undefined : this.exec(f, this.dispatch, signal)))
    }
  }

  subscribe(fn: (s: S) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  /** Stop: pending effects are skipped and later events ignored. */
  stop(): void {
    this.abort.abort()
  }

  get stopped(): boolean {
    return this.abort.signal.aborted
  }
}

export function useRunnerState<S>(runner: { state: S; subscribe(fn: (s: S) => void): () => void } | null, fallback: S): S {
  const [s, setS] = useState<S>(runner?.state ?? fallback)
  useEffect(() => {
    if (!runner) return
    setS(runner.state)
    return runner.subscribe(setS)
  }, [runner])
  return s
}
