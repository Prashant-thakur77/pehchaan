// Hindi strings (shown first, and spoken). Keys are shared with en.ts.
export const hi = {
  appName: 'पहचान',
  tagline: 'आपकी अपनी आवाज़ की चाबी',
  navTalk: 'बोलिए',
  navEnroll: 'सिखाइए',
  navCaregiver: 'देखभाल',
  navPhrases: 'वाक्य',
  navProof: 'सबूत',
  navLab: 'लैब',
  navDebug: 'जाँच',
  navWelcome: 'शुरुआत',
  serverDown: 'सर्वर से संपर्क टूट गया है। दोबारा जुड़ने की कोशिश हो रही है…',
  loading: 'लोड हो रहा है…',
  comingSoon: 'यह स्क्रीन तैयार हो रही है।',
} as const

export type Key = keyof typeof hi
