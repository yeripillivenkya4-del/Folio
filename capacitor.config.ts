import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.lexilearn.app',
  appName: 'Folio',
  webDir: 'dist-mobile',
  server: {
    androidScheme: 'https'
  },
  android: {
    backgroundColor: '#070709',
    allowMixedContent: true
  }
}

export default config
