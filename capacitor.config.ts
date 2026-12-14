import type { CapacitorConfig } from '@capacitor/cli'

/**
 * Native shell configuration.
 *
 * The web app remains a normal static SPA in `dist/`; Capacitor only wraps that
 * same output for Android/iOS. No server or remote URL is required.
 */
const config: CapacitorConfig = {
  appId: 'com.skillforge.os',
  appName: 'SkillForge OS',
  webDir: 'dist',
  backgroundColor: '#090910',
  android: {
    allowMixedContent: false,
  },
  server: {
    androidScheme: 'https',
  },
}

export default config
