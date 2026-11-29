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
  { path: '/app', label: 'navTalk', Screen: Talk, nav: 'main', icon: 'mic' },
  { path: '/app/enroll', label: 'navEnroll', Screen: Enroll, nav: 'main', icon: 'plus' },
  { path: '/app/caregiver', label: 'navCaregiver', Screen: Caregiver, nav: 'main', icon: 'bell' },
  { path: '/app/phrases', label: 'navPhrases', Screen: Phrases, nav: 'main', icon: 'sound' },
  { path: '/app/proof', label: 'navProof', Screen: Proof, nav: 'main', icon: 'chart' },
  { path: '/app/lab', label: 'navLab', Screen: Lab, nav: 'tool', icon: 'lab' },
  { path: '/app/debug', label: 'navDebug', Screen: Debug, nav: 'tool', icon: 'wrench' },
  { path: '/app/welcome', label: 'navWelcome', Screen: Welcome, nav: 'hidden', icon: 'home' },
]
