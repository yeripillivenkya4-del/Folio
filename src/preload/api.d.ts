import type { Api, ElectronAPI } from './index'

declare global {
  interface Window {
    api: Api
    electronAPI: ElectronAPI
  }
}
