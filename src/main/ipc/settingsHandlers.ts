import { ipcMain, BrowserWindow, app, clipboard } from 'electron'
import { spawn } from 'child_process'
import { dirname, join } from 'path'
import { existsSync, writeFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { CH } from '../../shared/channels'
import * as settingsRepo from '../database/repositories/settingsRepo'
import * as accountRepo from '../database/repositories/accountRepo'
import { closeDatabase } from '../database/connection'
import { exportAllData, importAllData, importCsvData, importTsvData, importApkgData, clearAllUserData } from '../services/importExportService'
import {
  buildSyncSnapshot,
  mergeSyncSnapshot,
  startLocalSyncServer,
  stopLocalSyncServer,
  getLocalSyncServerStatus
} from '../services/localSyncService'
import { TsvImportOptions, ConnectivityCheckResult, SyncSnapshot } from '../../shared/types'
import { sendTestNotification, rescheduleReminders } from '../notifications'
import {
  toggleFloatingWidget,
  closeFloatingWidget,
  openQuickCaptureWindow,
  closeQuickCaptureWindow,
  getPendingCaptureWord
} from '../window'
import { registerQuickCaptureShortcut, unregisterAllShortcuts, extractClipboardCaptureCandidate } from '../shortcuts'
import { synthesizeHumanSpeech } from '../services/ttsService'
import { resolveAiProviderConfig } from '../../shared/aiProvider'

export function registerSettingsHandlers(): void {
  ipcMain.handle(
    CH.TTS_SYNTHESIZE,
    (_event, text: string, lang?: string, rate?: number, voiceId?: string) => {
      return synthesizeHumanSpeech(text, lang, rate, voiceId)
    }
  )

  ipcMain.handle(CH.SETTINGS_GET, (_event, key: string) => {
    return settingsRepo.getSetting(key)
  })

  ipcMain.handle(CH.SETTINGS_GET_ALL, () => {
    return settingsRepo.getAllSettings()
  })

  ipcMain.handle(CH.SETTINGS_SET, (_event, key: string, value: string) => {
    settingsRepo.setSetting(key, value)
    if (key === 'reminderTime') {
      rescheduleReminders()
    }
    if (key === 'quickCaptureShortcut') {
      registerQuickCaptureShortcut()
    }
    if (key === 'autoLaunch') {
      try {
        app.setLoginItemSettings({ openAtLogin: value === 'true' })
      } catch {
        // Ignore in test environments
      }
    }
    return true
  })

  ipcMain.handle(CH.DATA_EXPORT, () => {
    return exportAllData()
  })

  ipcMain.handle(CH.DATA_IMPORT, (_event, jsonContent: string) => {
    return importAllData(jsonContent)
  })

  ipcMain.handle(CH.CSV_IMPORT, (_event, csvContent: string) => {
    return importCsvData(csvContent)
  })

  ipcMain.handle(CH.TSV_IMPORT, (_event, tsvContent: string, options?: TsvImportOptions) => {
    return importTsvData(tsvContent, options)
  })

  ipcMain.handle(CH.APKG_IMPORT, (_event, base64Data: string, options?: TsvImportOptions) => {
    return importApkgData(base64Data, options)
  })

  ipcMain.handle(CH.NOTIF_SEND_TEST, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    return sendTestNotification(win || undefined)
  })

  ipcMain.handle(CH.SETTINGS_TEST_CONNECTIVITY, async (): Promise<ConnectivityCheckResult[]> => {
    const settings = settingsRepo.getAllSettings()
    const probe = async (service: string, url: string, init?: RequestInit): Promise<ConnectivityCheckResult> => {
      const started = Date.now()
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 5000)
      try {
        const res = await fetch(url, { ...init, signal: controller.signal })
        return {
          service,
          ok: res.ok,
          latencyMs: Date.now() - started,
          detail: res.ok ? `HTTP ${res.status}` : `Returned status ${res.status}`
        }
      } catch (err: any) {
        return {
          service,
          ok: false,
          latencyMs: Date.now() - started,
          detail: err?.name === 'AbortError' ? 'Timed out (5s)' : String(err?.message || 'Unreachable')
        }
      } finally {
        clearTimeout(timer)
      }
    }

    const targetLang = (settings.targetLanguage || 'en').toLowerCase()
    const checks: Array<Promise<ConnectivityCheckResult>> = [
      targetLang === 'en'
        ? probe('Free Dictionary API', 'https://api.dictionaryapi.dev/api/v2/entries/en/hello')
        : probe(
            `Wiktionary Dictionary (${targetLang.toUpperCase()})`,
            `https://en.wiktionary.org/api/rest_v1/page/definition/${targetLang === 'de' ? 'Hallo' : 'hola'}`,
            { headers: { 'User-Agent': 'LexiLearn/1.0' } }
          ),
      probe('Datamuse Association API', 'https://api.datamuse.com/words?ml=learning&max=1'),
      probe('MyMemory Translation API', 'https://api.mymemory.translated.net/get?q=hello&langpair=en|es')
    ]

    if (settings.aiApiKey && settings.aiApiKey.trim()) {
      const cfg = resolveAiProviderConfig(settings.aiApiKey, settings.aiBaseUrl, settings.aiModel)
      if (cfg.isGeminiNative) {
        checks.push(probe('AI Provider (Gemini)', `${cfg.baseUrl}/models?key=${encodeURIComponent(cfg.apiKey)}`))
      } else {
        const label = cfg.isNvidia ? 'AI Provider (NVIDIA NIM)' : 'AI Provider'
        checks.push(
          probe(label, `${cfg.baseUrl}/models`, {
            headers: { Authorization: `Bearer ${cfg.apiKey}` }
          })
        )
      }
    }

    return Promise.all(checks)
  })

  // Window controls
  ipcMain.handle(CH.WINDOW_MINIMIZE, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    win?.minimize()
  })

  ipcMain.handle(CH.WINDOW_MAXIMIZE, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (win?.isMaximized()) {
      win.unmaximize()
    } else {
      win?.maximize()
    }
    return win?.isMaximized() ?? false
  })

  ipcMain.handle(CH.WINDOW_CLOSE, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    win?.close()
  })

  ipcMain.handle(CH.WINDOW_IS_MAXIMIZED, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    return win?.isMaximized() ?? false
  })

  ipcMain.handle(CH.WIDGET_TOGGLE, () => {
    return toggleFloatingWidget()
  })

  ipcMain.handle(CH.WIDGET_CLOSE, () => {
    closeFloatingWidget()
    return true
  })

  ipcMain.handle(CH.CAPTURE_OPEN, (_event, initialWord?: unknown) => {
    const word =
      typeof initialWord === 'string' && initialWord.trim().length > 0
        ? initialWord.trim()
        : extractClipboardCaptureCandidate(clipboard.readText())
    openQuickCaptureWindow(word)
    return true
  })

  ipcMain.handle(CH.CAPTURE_CLOSE, () => {
    closeQuickCaptureWindow()
    return true
  })

  ipcMain.handle(CH.CAPTURE_GET_CLIPBOARD, () => {
    const pending = getPendingCaptureWord()
    if (pending) return pending
    return extractClipboardCaptureCandidate(clipboard.readText())
  })

  // Accounts, Onboarding & Target Language Switching
  ipcMain.handle(CH.ACCOUNTS_LIST, () => {
    return accountRepo.listAccounts()
  })

  ipcMain.handle(CH.ACCOUNTS_GET_ACTIVE, () => {
    return accountRepo.getActiveAccount()
  })

  ipcMain.handle(
    CH.ACCOUNTS_CREATE,
    (
      _event,
      input: {
        username?: string
        displayName: string
        avatarColor?: string
        nativeLanguage?: string
        targetLanguage?: string
        dailyNewWordsGoal?: number
        selectedLevel?: string
        reuseDefaultIfFresh?: boolean
      }
    ) => {
      return accountRepo.createAccount(input)
    }
  )

  ipcMain.handle(
    CH.ACCOUNTS_UPDATE,
    (
      _event,
      accountId: number,
      patch: Partial<{ displayName: string; avatarColor: string; nativeLanguage: string; targetLanguage: string }>
    ) => {
      return accountRepo.updateAccount(accountId, patch)
    }
  )

  ipcMain.handle(CH.ACCOUNTS_SWITCH, (_event, accountId: number) => {
    return accountRepo.switchAccount(accountId)
  })

  ipcMain.handle(CH.ACCOUNTS_DELETE, (_event, accountId: number) => {
    return accountRepo.deleteAccount(accountId)
  })

  ipcMain.handle(CH.ACCOUNTS_COMPLETE_ONBOARDING, () => {
    accountRepo.completeOnboarding()
    return true
  })

  ipcMain.handle(CH.LANGUAGE_SWITCH, (_event, languageInput: string) => {
    return accountRepo.switchTargetLanguage(languageInput)
  })

  ipcMain.handle(CH.LANGUAGE_TRACKS, (_event, accountId?: number) => {
    return accountRepo.getLanguageTracks(accountId)
  })

  ipcMain.handle(CH.DATA_CLEAR_ALL, () => {
    return clearAllUserData()
  })

  ipcMain.handle(CH.SYNC_SERVER_START, (_event, port?: number) => {
    return startLocalSyncServer(port || 47890)
  })

  ipcMain.handle(CH.SYNC_SERVER_STOP, () => {
    return stopLocalSyncServer()
  })

  ipcMain.handle(CH.SYNC_SERVER_STATUS, () => {
    return getLocalSyncServerStatus()
  })

  ipcMain.handle(CH.SYNC_EXPORT_SNAPSHOT, () => {
    return buildSyncSnapshot()
  })

  ipcMain.handle(CH.SYNC_MERGE_SNAPSHOT, (_event, snapshot: SyncSnapshot) => {
    return mergeSyncSnapshot(snapshot)
  })

  ipcMain.handle(CH.APP_UNINSTALL_ALL, () => {
    try {
      unregisterAllShortcuts()
    } catch {
      // Ignore
    }
    try {
      app.setLoginItemSettings({ openAtLogin: false })
    } catch {
      // Ignore
    }
    closeDatabase()

    const userDataPath = app.getPath('userData')
    const exePath = app.getPath('exe')
    const installDir = dirname(exePath)

    if (!app.isPackaged) {
      // In development, only remove userData (never touch source workspace)
      try {
        if (userDataPath && existsSync(userDataPath)) {
          rmSync(userDataPath, { recursive: true, force: true })
        }
      } catch {
        // Ignore locked files
      }
      setTimeout(() => app.quit(), 250)
      return { success: true, devMode: true }
    }

    // Production Windows full self-uninstall & complete data wipe
    if (process.platform === 'win32') {
      const appDataDir = app.getPath('appData')
      const homeDir = app.getPath('home')
      const desktopDir = app.getPath('desktop')
      const publicDesktop = process.env.PUBLIC ? join(process.env.PUBLIC, 'Desktop') : 'C:\\Users\\Public\\Desktop'
      const startMenuPrograms = join(appDataDir, 'Microsoft', 'Windows', 'Start Menu', 'Programs')
      const localAppData = process.env.LOCALAPPDATA || join(homeDir, 'AppData', 'Local')
      const scriptPath = join(tmpdir(), `lexilearn_cleanup_${Date.now()}.ps1`)
      const esc = (s: string) => s.replace(/'/g, "''")

      const targets = [
        userDataPath,
        join(appDataDir, 'Folio'),
        join(appDataDir, 'LexiLearn'),
        join(appDataDir, 'lexilearn'),
        join(localAppData, 'folio-updater'),
        join(localAppData, 'lexilearn-updater'),
        installDir,
        join(localAppData, 'Programs', 'Folio'),
        join(localAppData, 'Programs', 'lexilearn'),
        join(desktopDir, 'Folio.lnk'),
        join(desktopDir, 'LexiLearn.lnk'),
        join(publicDesktop, 'Folio.lnk'),
        join(publicDesktop, 'LexiLearn.lnk'),
        join(startMenuPrograms, 'Folio.lnk'),
        join(startMenuPrograms, 'Folio'),
        join(startMenuPrograms, 'LexiLearn.lnk'),
        join(startMenuPrograms, 'LexiLearn')
      ]

      const uninstCandidates = [
        join(installDir, 'Uninstall Folio.exe'),
        join(installDir, 'Uninstall LexiLearn.exe')
      ]

      const psTargets = targets.map((t) => `'${esc(t)}'`).join(',\n  ')
      const psUninst = uninstCandidates.map((u) => `'${esc(u)}'`).join(', ')

      const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
Start-Sleep -Milliseconds 1000

# Ensure all Folio / LexiLearn processes release file locks
foreach ($pname in @('Folio', 'LexiLearn')) {
  Get-Process -Name $pname -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
}
Start-Sleep -Milliseconds 600

# Find and run NSIS uninstaller silently
$uninstCandidates = @(${psUninst})
if (Test-Path -LiteralPath '${esc(installDir)}') {
  Get-ChildItem -LiteralPath '${esc(installDir)}' -Filter 'Uninstall*.exe' -ErrorAction SilentlyContinue | ForEach-Object {
    $uninstCandidates += $_.FullName
  }
}

$regPaths = @(
  'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
)

foreach ($rp in $regPaths) {
  Get-ItemProperty $rp -ErrorAction SilentlyContinue | Where-Object {
    $_.DisplayName -like '*Folio*' -or $_.DisplayName -like '*LexiLearn*' -or $_.PSChildName -eq 'com.lexilearn.app'
  } | ForEach-Object {
    if ($_.QuietUninstallString) {
      $cmd = $_.QuietUninstallString
      Start-Process -FilePath 'cmd.exe' -ArgumentList "/c $cmd" -WindowStyle Hidden -Wait -ErrorAction SilentlyContinue
    } elseif ($_.UninstallString) {
      $u = $_.UninstallString -replace '"', ''
      if (Test-Path -LiteralPath $u) { $uninstCandidates += $u }
    }
  }
}

$ranUninst = $false
foreach ($cand in ($uninstCandidates | Select-Object -Unique)) {
  if ($cand -and (Test-Path -LiteralPath $cand)) {
    Start-Process -FilePath $cand -ArgumentList '/S' -WindowStyle Hidden -Wait -ErrorAction SilentlyContinue
    $ranUninst = $true
    break
  }
}
if ($ranUninst) { Start-Sleep -Milliseconds 2000 }

# Remove Registry Uninstall & Run keys explicitly so Windows Installed Apps is clean
foreach ($rp in $regPaths) {
  Get-ItemProperty $rp -ErrorAction SilentlyContinue | Where-Object {
    $_.DisplayName -like '*Folio*' -or $_.DisplayName -like '*LexiLearn*' -or $_.PSChildName -eq 'com.lexilearn.app'
  } | ForEach-Object {
    Remove-Item -LiteralPath $_.PSPath -Recurse -Force -ErrorAction SilentlyContinue
  }
}
foreach ($runName in @('Folio', 'LexiLearn', 'electron.app.Folio', 'electron.app.LexiLearn')) {
  Remove-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' -Name $runName -ErrorAction SilentlyContinue
}

# Remove all app directories, databases, caches, and shortcuts
$targets = @(
  ${psTargets}
)

foreach ($t in ($targets | Select-Object -Unique)) {
  if ($t -and (Test-Path -LiteralPath $t)) {
    Remove-Item -LiteralPath $t -Recurse -Force -ErrorAction SilentlyContinue
    if (Test-Path -LiteralPath $t) {
      cmd.exe /c "rmdir /s /q \`"$t\`"" 2>$null
    }
  }
}

Remove-Item -LiteralPath '${esc(scriptPath)}' -Force -ErrorAction SilentlyContinue
`
      writeFileSync(scriptPath, psScript, 'utf8')
      const child = spawn(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', scriptPath],
        { detached: true, stdio: 'ignore', windowsHide: true }
      )
      child.unref()
      setTimeout(() => app.exit(0), 350)
      return { success: true, devMode: false }
    }

    try {
      if (userDataPath && existsSync(userDataPath)) {
        rmSync(userDataPath, { recursive: true, force: true })
      }
    } catch {
      // Ignore
    }
    setTimeout(() => app.exit(0), 200)
    return { success: true, devMode: false }
  })
}
