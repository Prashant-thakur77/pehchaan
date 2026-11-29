import { bn } from './bn'
import { en, siteEn } from './en'
import { gu } from './gu'
import { hi, siteHi, type Key, type SiteKey } from './hi'
import { kn } from './kn'
import { mr } from './mr'
import { ta } from './ta'
import { te } from './te'

export type { Key, SiteKey }
export type Vars = Record<string, string | number>
export type Lang = 'hi' | 'en' | 'bn' | 'mr' | 'te' | 'ta' | 'gu' | 'kn'

export const DICTS: Record<Lang, Record<Key, string>> = { hi, en, bn, mr, te, ta, gu, kn }
export const LANGS = Object.keys(DICTS) as Lang[]

let current: Lang = 'hi'
const listeners = new Set<(l: Lang) => void>()

export function isLang(x: unknown): x is Lang {
  return typeof x === 'string' && x in DICTS
}

/** The language shown first (and spoken); English is always shown below it. */
export function uiLang(): Lang {
  return current
}

export function setLang(l: Lang): void {
  if (l === current) return
  current = l
  if (typeof document !== 'undefined') document.documentElement.lang = l
  for (const fn of listeners) fn(l)
}

export function onLang(fn: (l: Lang) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function fill(template: string, vars?: Vars): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ''))
}

/** Text in the chosen language (also what the app speaks). */
export function tLocal(key: Key, vars?: Vars): string {
  return fill(DICTS[current][key] ?? hi[key], vars)
}

/** English text for a key. */
export function tEn(key: Key, vars?: Vars): string {
  return fill(en[key], vars)
}

/** `hi` is the chosen language's text (Hindi unless another is chosen), `en` the English below it. */
export function both(key: Key, vars?: Vars): { hi: string; en: string } {
  return { hi: tLocal(key, vars), en: tEn(key, vars) }
}

/** Website text: Hindi (or English when English is chosen) on top, English below. */
export function siteBoth(key: SiteKey, vars?: Vars): { hi: string; en: string } {
  return { hi: fill(current === 'en' ? siteEn[key] : siteHi[key], vars), en: fill(siteEn[key], vars) }
}
