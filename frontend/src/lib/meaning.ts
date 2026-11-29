// A colour and an icon for every phrase, so each one is recognisable at a glance (also by people who
// cannot read). Starter phrases have fixed ones; a new phrase gets the icon chosen when it is added.

export interface Meaning {
  icon: string
  color: string
}

// Pastel tones on the warm-black background; text on them is always the dark ink colour.
export const PALETTE: Record<string, string> = {
  water: '#86C5FF',
  pain: '#FF8B7B',
  bathroom: '#C7AEFF',
  help: '#FF6B5E',
  food: '#FFB46B',
  cold: '#A6E6FF',
  turn: '#93E3BC',
  family: '#FFA6D2',
  medicine: '#BCE46F',
  tv: '#B3BFD1',
  fine: '#FFE27A',
  hot: '#FF9E6B',
  walk: '#8FE0D2',
  phone: '#9DB8FF',
  tired: '#D2B8FF',
  sound: '#FFC96B',
}

const BY_ID: Record<string, string> = {
  paani: 'water',
  dard: 'pain',
  bathroom: 'bathroom',
  madad: 'help',
  bhookh: 'food',
  thand: 'cold',
  karvat: 'turn',
  beta: 'family',
  dawai: 'medicine',
  tv: 'tv',
  theek: 'fine',
  'sys-haan': 'check',
  'sys-nahi': 'x',
  'sys-galat': 'undo',
}

/** The icon names a caregiver can pick for a new phrase or sound. */
export const PICKABLE = ['water', 'pain', 'bathroom', 'help', 'food', 'cold', 'hot', 'turn', 'family', 'medicine',
  'tv', 'phone', 'walk', 'tired', 'fine', 'sound']

export function meaningOf(p: { id: string; icon?: string | null; kind?: string }): Meaning {
  const icon = p.icon || BY_ID[p.id] || (p.kind === 'sound' ? 'sound' : 'sound')
  const color = PALETTE[icon] ?? (icon === 'check' ? '#93E3BC' : icon === 'x' ? '#FF8B7B' : icon === 'undo' ? '#FFE27A' : PALETTE.sound)
  return { icon, color }
}
