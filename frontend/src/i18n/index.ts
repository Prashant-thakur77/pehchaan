import { en } from './en'
import { hi, type Key } from './hi'

export type { Key }
export type Vars = Record<string, string | number>

function fill(template: string, vars?: Vars): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ''))
}

/** Hindi text for a key (also what the app speaks). */
export function tHi(key: Key, vars?: Vars): string {
  return fill(hi[key], vars)
}

/** English text for a key. */
export function tEn(key: Key, vars?: Vars): string {
  return fill(en[key], vars)
}

export function both(key: Key, vars?: Vars): { hi: string; en: string } {
  return { hi: tHi(key, vars), en: tEn(key, vars) }
}
