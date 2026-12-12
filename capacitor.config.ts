import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.lexilearn.app',
  appName: 'Folio',
  webDir: 'dist-mobile',
  server: {
    androidScheme: 'https'
  },
  android: {
    backgroundColor: '#0C0E0D',
    allowMixedContent: true
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#0C0E0D'
    }
  }
}

export default config
