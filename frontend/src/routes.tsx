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
  /** main: the app's tabs (bottom bar on phones); tool: small icon links; hidden: not in the menu */
  nav: 'main' | 'tool' | 'hidden'
  icon: string
}

export const ROUTES: RouteDef[] = [
  { path: '/', label: 'navTalk', Screen: Talk, nav: 'main', icon: 'mic' },
  { path: '/enroll', label: 'navEnroll', Screen: Enroll, nav: 'main', icon: 'plus' },
  { path: '/caregiver', label: 'navCaregiver', Screen: Caregiver, nav: 'main', icon: 'bell' },
  { path: '/phrases', label: 'navPhrases', Screen: Phrases, nav: 'main', icon: 'sound' },
  { path: '/proof', label: 'navProof', Screen: Proof, nav: 'main', icon: 'chart' },
  { path: '/lab', label: 'navLab', Screen: Lab, nav: 'tool', icon: 'lab' },
  { path: '/debug', label: 'navDebug', Screen: Debug, nav: 'tool', icon: 'wrench' },
  { path: '/welcome', label: 'navWelcome', Screen: Welcome, nav: 'hidden', icon: 'home' },
]
