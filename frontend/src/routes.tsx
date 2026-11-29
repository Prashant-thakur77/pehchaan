import type { ComponentType } from 'react'
import type { Key } from './i18n'
import Caregiver from './screens/Caregiver'
import Debug from './screens/Debug'
import Enroll from './screens/Enroll'
import Lab from './screens/Lab'
import Phrases from './screens/Phrases'
import Proof from './screens/Proof'
import Talk from './screens/Talk'
import Welcome from './screens/Welcome'

export interface RouteDef {
  path: string
  label: Key
  Screen: ComponentType
  inNav: boolean
}

export const ROUTES: RouteDef[] = [
  { path: '/', label: 'navTalk', Screen: Talk, inNav: true },
  { path: '/enroll', label: 'navEnroll', Screen: Enroll, inNav: true },
  { path: '/caregiver', label: 'navCaregiver', Screen: Caregiver, inNav: true },
  { path: '/phrases', label: 'navPhrases', Screen: Phrases, inNav: true },
  { path: '/proof', label: 'navProof', Screen: Proof, inNav: true },
  { path: '/lab', label: 'navLab', Screen: Lab, inNav: true },
  { path: '/debug', label: 'navDebug', Screen: Debug, inNav: true },
  { path: '/welcome', label: 'navWelcome', Screen: Welcome, inNav: false },
]
