import React, { useState, useEffect, lazy, Suspense } from 'react'
import { createPortal } from 'react-dom'
import {
  Download,
  Upload,
  CheckCircle2,
  AlertCircle,
  Database,
  Volume2,
  Globe,
  Moon,
  Sun,
  Monitor,
  Bell,
  Clock,
  Power,
  Sparkles,
  Eye,
  EyeOff,
  Keyboard,
  SlidersHorizontal,
  Wifi,
  Loader2,
  UserPlus,
  Users,
  Trash2,
  Check,
  RefreshCw,
  ExternalLink,
  AlertTriangle,
  RotateCcw,
  X,
  QrCode
} from 'lucide-react'
import { isDesktopElectron } from '../mobile/platform'

const QrSyncScannerModal = lazy(() =>
  import('../components/QrSyncScannerModal').then((m) => ({ default: m.QrSyncScannerModal }))
)
import { ConnectivityCheckResult, LocalSyncServerStatus } from '../../../shared/types'
import { resolveLanguageOption, SUPPORTED_LANGUAGES } from '../../../shared/languages'
import { getNeuralVoicesForLang } from '../../../shared/voices'
import { AI_PROVIDER_PRESETS } from '../../../shared/aiProvider'
import { useSettingsStore } from '../store/useSettingsStore'
import { useWordStore } from '../store/useWordStore'
import { useStatsStore } from '../store/useStatsStore'
import { useSpeech } from '../hooks/useSpeech'
import { CEFR_LEVELS } from '../../../shared/constants'
import { isDesktopElectron } from '../mobile/platform'

type SettingRowProps = { label: string; description: string; icon?: React.ReactNode; children: React.ReactNode }
const SettingRow: React.FC<SettingRowProps> = ({ label, description, icon, children }) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-5 px-6 border-b border-line last:border-b-0">
    <div>
      <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
        {icon}
        {label}
      </h3>
      <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">{description}</p>
    </div>
    <div className="flex-shrink-0">{children}</div>
  </div>
)

export const Settings: React.FC = () => {
  const {
    settings,
    updateSetting,
    loadSettings,
    accounts,
    activeAccount,
    languageTracks,
    switchAccount,
    updateAccount,
    deleteAccount,
    switchTargetLanguage,
    openNewAccountModal,
    workspaceVersion
  } = useSettingsStore()
  const { searchLibrary, loadDueReviews, loadTodayWords } = useWordStore()
  const { loadStats } = useStatsStore()
  const { voices, speak } = useSpeech()

  const activeTargetMeta = React.useMemo(
    () => resolveLanguageOption(settings.targetLanguage),
    [settings.targetLanguage]
  )

  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null)
  const [customGoal, setCustomGoal] = useState(String(settings.dailyNewWordsGoal || 10))
  const [profileNameDraft, setProfileNameDraft] = useState(activeAccount?.displayName || '')
  const [showAiKey, setShowAiKey] = useState(false)
  const [tsvChapter, setTsvChapter] = useState('')
  const [tsvLevel, setTsvLevel] = useState('B1')
  const [tsvPack, setTsvPack] = useState('')
  const [testPhrase, setTestPhrase] = useState('')
  const [connectivityResults, setConnectivityResults] = useState<ConnectivityCheckResult[]>([])
  const [testingConn, setTestingConn] = useState(false)
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false)
  const [updateFeedback, setUpdateFeedback] = useState<{ text: string; color?: string } | null>(null)
  const [appVersion] = useState('1.4.3')
  const [dangerModal, setDangerModal] = useState<'clear' | 'uninstall' | null>(null)
  const [dangerConfirmText, setDangerConfirmText] = useState('')
  const [dangerWorking, setDangerWorking] = useState(false)

  // Local Wi-Fi / Offline Sync state (Zero Cloud)
  const isDesktop = isDesktopElectron()
  const [syncServerStatus, setSyncServerStatus] = useState<LocalSyncServerStatus | null>(null)
  const [syncBusy, setSyncBusy] = useState(false)
  const [lanUrlDraft, setLanUrlDraft] = useState(() => localStorage.getItem('lexilearn_sync_url') || '')
  const [lanPinDraft, setLanPinDraft] = useState('')
  const [syncNotice, setSyncNotice] = useState<{ text: string; ok: boolean } | null>(null)
  const [syncQrDataUrl, setSyncQrDataUrl] = useState<string>('')
  const [selectedQrUrl, setSelectedQrUrl] = useState<string>('')
  const [qrScannerOpen, setQrScannerOpen] = useState(false)

  useEffect(() => {
    if (isDesktop && window.api?.getLocalSyncServerStatus) {
      window.api.getLocalSyncServerStatus().then(setSyncServerStatus).catch(() => {})
    }
  }, [isDesktop])

  useEffect(() => {
    if (!isDesktop || !syncServerStatus?.running || !syncServerStatus.urls.length) {
      setSyncQrDataUrl('')
      return
    }
    const targetUrl =
      selectedQrUrl && syncServerStatus.urls.includes(selectedQrUrl)
        ? selectedQrUrl
        : syncServerStatus.urls[0]
    if (targetUrl !== selectedQrUrl) setSelectedQrUrl(targetUrl)

    const payload = JSON.stringify({
      type: 'folio-sync',
      url: targetUrl,
      urls: syncServerStatus.urls,
      pin: syncServerStatus.pin
    })
    import('qrcode')
      .then((QRCode) => QRCode.default.toDataURL(payload, { width: 220, margin: 1 }))
      .then(setSyncQrDataUrl)
      .catch(() => setSyncQrDataUrl(''))
  }, [isDesktop, syncServerStatus, selectedQrUrl])

  const handleToggleSyncServer = async () => {
    if (!window.api) return
    setSyncBusy(true)
    setSyncNotice(null)
    try {
      const next = syncServerStatus?.running
        ? await window.api.stopLocalSyncServer()
        : await window.api.startLocalSyncServer(47890)
      setSyncServerStatus(next)
    } catch (err: any) {
      setSyncNotice({ text: err?.message || 'Could not start Local Sync Server.', ok: false })
    } finally {
      setSyncBusy(false)
    }
  }

  const runLanSync = async (candidateUrls: string[], pin: string) => {
    if (!window.api?.syncWithDesktopLan || candidateUrls.length === 0 || !pin.trim()) return
    setSyncBusy(true)
    setSyncNotice(null)
    try {
      let lastErr: any = null
      for (const candidate of candidateUrls) {
        try {
          localStorage.setItem('lexilearn_sync_url', candidate.trim())
          const res = await window.api.syncWithDesktopLan(candidate.trim(), pin.trim())
          await Promise.all([
            searchLibrary('', 'ALL', 'ALL', 'ALL', 'ALL'),
            loadDueReviews(),
            loadTodayWords(),
            loadStats()
          ])
          setSyncNotice({
            text: `Synced! +${res.addedWords} new words, ${res.updatedWords} merged, +${res.mergedChapters} chapters.`,
            ok: true
          })
          return
        } catch (err) {
          lastErr = err
        }
      }
      throw lastErr || new Error('Could not reach Windows Desktop.')
    } catch (err: any) {
      setSyncNotice({
        text: err?.message || 'Could not reach Windows Desktop. Ensure both devices are on the same Wi-Fi.',
        ok: false
      })
    } finally {
      setSyncBusy(false)
    }
  }

  const handleMobileLanSync = async () => {
    if (!lanUrlDraft.trim() || !lanPinDraft.trim()) return
    await runLanSync([lanUrlDraft.trim()], lanPinDraft.trim())
  }

  const handleExportSyncFile = async () => {
    if (!window.api?.exportSyncSnapshot) return
    const snap = await window.api.exportSyncSnapshot()
    const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `lexilearn_sync_${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    setSyncNotice({ text: `Sync snapshot exported (${snap.words.length} words). Transfer via USB / Nearby Share to merge.`, ok: true })
  }

  const handleMergeSyncFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !window.api?.mergeSyncSnapshot) return
    const reader = new FileReader()
    reader.onload = async (ev) => {
      try {
        const snap = JSON.parse(String(ev.target?.result || '{}'))
        const res = await window.api.mergeSyncSnapshot(snap)
        await Promise.all([
          searchLibrary('', 'ALL', 'ALL', 'ALL', 'ALL'),
          loadDueReviews(),
          loadTodayWords(),
          loadStats()
        ])
        setSyncNotice({
          text: `Merged cleanly! +${res.addedWords} new words, ${res.updatedWords} updated, +${res.mergedChapters} chapters.`,
          ok: true
        })
      } catch (err: any) {
        setSyncNotice({ text: err?.message || 'Invalid sync snapshot file.', ok: false })
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const handleClearAllData = async () => {
    if (!window.api?.clearAllData || dangerConfirmText.trim().toUpperCase() !== 'CLEAR') return
    setDangerWorking(true)
    try {
      const res = await window.api.clearAllData()
      if (res?.success) {
        await Promise.all([
          searchLibrary('', 'ALL', 'ALL', 'ALL', 'ALL'),
          loadDueReviews(),
          loadTodayWords(),
          loadStats()
        ])
        useSettingsStore.setState((s) => ({ workspaceVersion: s.workspaceVersion + 1 }))
        setMessage({ text: res.message || 'All data cleared. Ready to start fresh!', type: 'success' })
      } else {
        setMessage({ text: res?.message || 'Failed to clear data.', type: 'error' })
      }
    } catch (err: any) {
      setMessage({ text: err?.message || 'Failed to clear data.', type: 'error' })
    } finally {
      setDangerWorking(false)
      setDangerModal(null)
      setDangerConfirmText('')
    }
  }

  const handleUninstallApp = async () => {
    if (!window.api?.uninstallAppCompletely || dangerConfirmText.trim().toUpperCase() !== 'DELETE') return
    setDangerWorking(true)
    try {
      await window.api.uninstallAppCompletely()
    } catch (err: any) {
      setDangerWorking(false)
      setDangerModal(null)
      setDangerConfirmText('')
      setMessage({ text: err?.message || 'Could not uninstall app.', type: 'error' })
    }
  }

  const handleManualCheckUpdates = async () => {
    const checkFn = window.electronAPI?.checkForUpdates || window.api?.checkForUpdates
    if (!checkFn) return
    setIsCheckingUpdate(true)
    setUpdateFeedback(null)
    try {
      const result = await checkFn()
      setIsCheckingUpdate(false)
      if (result?.status === 'dev-mode') {
        setUpdateFeedback({ text: 'Dev mode: Updates connect via GitHub Releases in production builds.', color: 'text-ink-muted' })
      } else if (result?.status === 'not-available') {
        setUpdateFeedback({ text: `Folio v${appVersion} is up to date!`, color: 'text-emerald-500' })
      } else if (result?.status === 'available') {
        setUpdateFeedback({ text: `Update v${result.version} available! Downloading in background...`, color: 'text-indigo-400' })
      } else if (result?.status === 'downloaded') {
        setUpdateFeedback({ text: `Update v${result.version} downloaded! Restart to apply.`, color: 'text-emerald-500' })
      } else if (result?.status === 'error') {
        setUpdateFeedback({ text: result.error || 'Update check failed', color: 'text-rose-500' })
      }
    } catch (err: any) {
      setIsCheckingUpdate(false)
      setUpdateFeedback({ text: err?.message || 'Check failed', color: 'text-rose-500' })
    }
  }

  const voiceLocales = React.useMemo(() => {
    const seen = new Map<string, string>()
    const targetPrefix = activeTargetMeta.code.toLowerCase()
    const matching = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith(targetPrefix))
    const pool = matching.length > 0 ? matching : voices
    for (const v of pool) {
      if (!v.lang) continue
      if (!seen.has(v.lang)) {
        seen.set(v.lang, `${v.lang} — ${v.name}`)
      }
    }
    return Array.from(seen.entries()).map(([lang, label]) => ({ lang, label }))
  }, [voices, activeTargetMeta.code])

  useEffect(() => {
    setProfileNameDraft(activeAccount?.displayName || '')
  }, [activeAccount?.id, activeAccount?.displayName])

  useEffect(() => {
    loadSettings()
    if (window.api?.searchWords) {
      window.api
        .searchWords('')
        .then((words) => {
          const withExample = words.find((w) => w.example && w.example.trim().length > 8)
          const pick = withExample || words[0]
          if (pick) {
            setTestPhrase(pick.example?.trim() || `${pick.word}: ${pick.meaning}`)
          } else {
            setTestPhrase('')
          }
        })
        .catch(() => {})
    }
  }, [workspaceVersion])

  useEffect(() => {
    setCustomGoal(String(settings.dailyNewWordsGoal || 10))
  }, [settings.dailyNewWordsGoal])

  const showMsg = (text: string, type: 'success' | 'error') => {
    setMessage({ text, type })
    setTimeout(() => setMessage(null), 4000)
  }

  const handleExport = async () => {
    try {
      if (window.api) {
        const jsonStr = await window.api.exportData()
        const blob = new Blob([jsonStr], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `lexilearn_backup_${new Date().toISOString().slice(0, 10)}.json`
        a.click()
        URL.revokeObjectURL(url)
        showMsg('Backup exported successfully.', 'success')
      }
    } catch (err: any) {
      showMsg(`Export failed: ${err.message}`, 'error')
    }
  }

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      if (window.api) {
        const res = await window.api.importData(text)
        if (res.success) { showMsg(res.message, 'success'); searchLibrary(); loadStats() }
        else showMsg(res.message, 'error')
      }
    } catch (err: any) { showMsg(`Import failed: ${err.message}`, 'error') }
  }

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      if (window.api) {
        const res = await window.api.importCsv(text)
        if (res.success) { showMsg(res.message, 'success'); searchLibrary(); loadStats() }
        else showMsg(res.message, 'error')
      }
    } catch (err: any) { showMsg(`CSV Import failed: ${err.message}`, 'error') }
  }

  const handleImportTsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const isApkg = file.name.toLowerCase().endsWith('.apkg')
      if (isApkg) {
        if (!window.api?.importApkg) {
          showMsg('Binary .apkg import is currently supported on Desktop. Please import .txt or .tsv Anki exports on mobile.', 'error')
          e.target.value = ''
          return
        }
        const buf = await file.arrayBuffer()
        let binary = ''
        const bytes = new Uint8Array(buf)
        for (let i = 0; i < bytes.length; i += 8192) {
          binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
        }
        const res = await window.api.importApkg(btoa(binary), {
          chapter: tsvChapter.trim() || undefined,
          level: tsvLevel,
          pack: tsvPack.trim() || undefined
        })
        if (res.success) { showMsg(res.message, 'success'); searchLibrary(); loadStats() }
        else showMsg(res.message, 'error')
      } else {
        const text = await file.text()
        if (window.api?.importTsv) {
          const res = await window.api.importTsv(text, {
            chapter: tsvChapter.trim() || undefined,
            level: tsvLevel,
            pack: tsvPack.trim() || undefined
          })
          if (res.success) { showMsg(res.message, 'success'); searchLibrary(); loadStats() }
          else showMsg(res.message, 'error')
        }
      }
    } catch (err: any) { showMsg(`Anki Import failed: ${err.message}`, 'error') }
    e.target.value = ''
  }

  const handleTestNotification = async () => {
    if (window.api) {
      const ok = await window.api.sendTestNotification()
      showMsg(ok ? 'Notification sent! Check your system tray.' : 'Notifications not supported on this OS.', ok ? 'success' : 'error')
    }
  }

  const toggleStyle = (active: boolean) =>
    `w-11 h-6 rounded-full transition-colors relative p-0.5 flex items-center ${
      active ? 'bg-accent border border-accent' : 'bg-bg-alt border border-line'
    }`

  const chipStyle = (active: boolean) =>
    `px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
      active ? 'bg-accent text-accent-contrast border-ink' : 'border-line text-ink-muted hover:text-ink hover:border-ink/30'
    }`

  return (
    <div className="p-3.5 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-4 sm:space-y-8 animate-in fade-in duration-150">
      {/* Header */}
      <div className="hidden md:block">
        <h1 className="font-display text-3xl font-bold text-ink tracking-tight">Settings</h1>
        <p className="text-sm text-ink-muted mt-1">Customize study quotas, voice pronunciation, reminders, and backups</p>
      </div>

      {/* Alert */}
      {message && (
        <div className={`p-4 rounded-xl border flex items-center gap-3 text-sm font-medium ${
          message.type === 'success'
            ? 'bg-surface border-line text-ink'
            : 'bg-again/10 border-again/30 text-again'
        }`}>
          {message.type === 'success'
            ? <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-ink-muted" />
            : <AlertCircle className="w-4 h-4 flex-shrink-0 text-again" />}
          <span>{message.text}</span>
        </div>
      )}

      {/* Learner Accounts & Language Tracks */}
      <div className="bento-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
              <Users className="w-4 h-4 text-ink-muted" />
              <span>Learner Accounts &amp; Target Language Tracks</span>
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Each account and target language keeps its own vocabulary deck, reviews, chapters, and stats completely isolated.
            </p>
          </div>
          <button
            type="button"
            onClick={openNewAccountModal}
            className="px-3.5 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold flex items-center gap-1.5 hover:opacity-85 transition-opacity self-start"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>New Account</span>
          </button>
        </div>

        {/* Account Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {accounts.map((acc) => {
            const isCurrent = acc.id === activeAccount?.id
            const accLang = resolveLanguageOption(acc.targetLanguage)
            return (
              <div
                key={acc.id}
                className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                  isCurrent ? 'bg-bg-alt border-ink/50' : 'bg-surface border-line hover:border-ink/30'
                }`}
              >
                <button
                  type="button"
                  onClick={() => !isCurrent && switchAccount(acc.id)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left"
                >
                  <span
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-xs font-mono font-bold text-white border border-white/15 flex-shrink-0"
                    style={{ backgroundColor: acc.avatarColor || '#18181b' }}
                  >
                    {acc.displayName.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink truncate">
                      {acc.displayName}{' '}
                      <span className="text-[11px] font-mono text-ink-muted">@{acc.username}</span>
                    </p>
                    <p className="text-[11px] font-mono text-ink-muted">
                      Active: {accLang.name} ({accLang.badge}) · {acc.wordCount || 0} words
                    </p>
                  </div>
                </button>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {isCurrent ? (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-accent text-accent-contrast font-semibold">
                      Active
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => switchAccount(acc.id)}
                      className="text-[11px] font-medium px-2.5 py-1 rounded-md bg-bg-alt border border-line hover:border-ink/40 text-ink"
                    >
                      Switch
                    </button>
                  )}
                  {accounts.length > 1 && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`Delete account "${acc.displayName}" and all its vocabulary data?`)) return
                        await deleteAccount(acc.id)
                        showMsg(`Deleted account "${acc.displayName}".`, 'success')
                      }}
                      className="p-1.5 rounded-md text-ink-muted hover:text-again hover:bg-again/10 transition-colors"
                      title="Delete account"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {/* Active Profile Edit & Language Switcher */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-line">
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (activeAccount && profileNameDraft.trim()) {
                await updateAccount(activeAccount.id, { displayName: profileNameDraft.trim() })
                showMsg('Profile name updated.', 'success')
              }
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={profileNameDraft}
              onChange={(e) => setProfileNameDraft(e.target.value)}
              placeholder="Display name"
              className="flex-1 bg-bg-alt border border-line text-ink text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-ink/40"
            />
            <button
              type="submit"
              className="px-3 py-2 rounded-lg bg-bg-alt border border-line hover:border-ink/40 text-xs font-medium text-ink transition-colors"
            >
              Rename
            </button>
          </form>

          <div className="flex items-center gap-2">
            <span className="text-xs text-ink-muted whitespace-nowrap">Learning:</span>
            <select
              value={activeTargetMeta.code}
              onChange={(e) => {
                switchTargetLanguage(e.target.value)
                const nextMeta = resolveLanguageOption(e.target.value)
                showMsg(`Switched active workspace to ${nextMeta.name} (${nextMeta.badge}).`, 'success')
              }}
              className="flex-1 bg-bg-alt border border-line text-ink text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-ink/40 cursor-pointer"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="bg-surface text-ink">
                  {l.name} ({l.nativeName}) — {l.badge}
                </option>
              ))}
              {!SUPPORTED_LANGUAGES.some((l) => l.code === activeTargetMeta.code) && (
                <option value={activeTargetMeta.code}>
                  {activeTargetMeta.name} ({activeTargetMeta.badge})
                </option>
              )}
            </select>
          </div>
        </div>

        {/* Language Tracks Quick Bar */}
        {languageTracks.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {languageTracks.map((tr) => (
              <button
                key={tr.language}
                type="button"
                onClick={() => switchTargetLanguage(tr.language)}
                className={`px-3 py-1.5 rounded-lg border text-xs flex items-center gap-2 transition-colors ${
                  tr.isActive
                    ? 'bg-accent text-accent-contrast border-ink font-semibold'
                    : 'bg-bg-alt border-line text-ink-2 hover:text-ink hover:border-ink/40'
                }`}
              >
                <span className="font-mono text-[10px] uppercase">{tr.language}</span>
                <span>{tr.languageName}</span>
                <span className={`font-mono text-[10px] ${tr.isActive ? 'opacity-80' : 'text-ink-muted'}`}>
                  {tr.totalWords}w
                </span>
                {tr.isActive && <Check className="w-3 h-3" />}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Settings Groups */}
      <div className="bento-card rounded-2xl overflow-hidden divide-y divide-line">

        {/* Theme */}
        <SettingRow
          label="Appearance"
          description="Switch between dark and light mode."
          icon={<Moon className="w-4 h-4 text-ink-muted" />}
        >
          <div className="flex gap-1.5">
            {([
              { id: 'dark', label: 'Dark', icon: Moon },
              { id: 'light', label: 'Light', icon: Sun },
              { id: 'system', label: 'System', icon: Monitor }
            ] as const).map((th) => {
              const Icon = th.icon
              return (
                <button key={th.id} onClick={() => updateSetting('theme', th.id)} className={chipStyle(settings.theme === th.id)}>
                  <span className="flex items-center gap-1.5"><Icon className="w-3 h-3" />{th.label}</span>
                </button>
              )
            })}
          </div>
        </SettingRow>

        {/* Daily Target (Presets + User Defined Custom Number) */}
        <SettingRow
          label="Daily New Words"
          description="Set any custom number of new words to introduce daily (1–100)."
        >
          <div className="flex items-center gap-1.5 flex-wrap">
            {[5, 10, 15, 20].map((num) => (
              <button
                key={num}
                onClick={() => updateSetting('dailyNewWordsGoal', num)}
                className={chipStyle(settings.dailyNewWordsGoal === num)}
              >
                {num}
              </button>
            ))}
            <input
              type="number"
              min={1}
              max={100}
              value={customGoal}
              onChange={(e) => {
                setCustomGoal(e.target.value)
                const n = parseInt(e.target.value, 10)
                if (!isNaN(n) && n >= 1 && n <= 100) {
                  updateSetting('dailyNewWordsGoal', n)
                }
              }}
              className="w-16 bg-bg-alt border border-line text-ink text-xs font-mono text-center rounded-lg px-2 py-1.5 focus:outline-none focus:border-ink/40"
              title="Custom daily words target"
            />
          </div>
        </SettingRow>

        {/* CEFR Level */}
        <SettingRow
          label="CEFR Level Focus"
          description="Filter daily words to a specific proficiency band (A1–C2)."
        >
          <select
            value={settings.selectedLevel}
            onChange={(e) => updateSetting('selectedLevel', e.target.value)}
            className="bg-bg-alt border border-line text-ink text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-ink/30 cursor-pointer"
          >
            {CEFR_LEVELS.map(lvl => (
              <option key={lvl} value={lvl} className="bg-surface text-ink">
                {lvl === 'ALL' ? 'All Levels (Mixed)' : `Level ${lvl}`}
              </option>
            ))}
          </select>
        </SettingRow>

        {/* Native Language */}
        <SettingRow
          label="Native Language"
          description="Language for translation hints shown on flashcards."
          icon={<Globe className="w-4 h-4 text-ink-muted" />}
        >
          <input
            type="text"
            value={settings.nativeLanguage}
            onChange={(e) => updateSetting('nativeLanguage', e.target.value)}
            placeholder="Your native language"
            className="bg-bg-alt border border-line text-ink text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-ink/30 w-44 placeholder:text-ink-muted"
          />
        </SettingRow>

        {/* Voice Accent & Speed */}
        <SettingRow
          label="Human Neural Voice, Accent & Speed"
          description={`Uses natural human-sounding Neural voices for ${activeTargetMeta.name} (with automatic offline fallback) and lets you preview with your library.`}
          icon={<Volume2 className="w-4 h-4 text-ink-muted" />}
        >
          <div className="flex flex-col items-end gap-2">
            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <select
                value={settings.speechVoice || 'auto'}
                onChange={(e) => updateSetting('speechVoice', e.target.value)}
                className="bg-bg-alt border border-line text-ink text-xs rounded-lg px-2.5 py-1.5 max-w-[210px] focus:outline-none focus:border-ink/40 cursor-pointer"
              >
                <option value="auto">Auto (Best Human Voice)</option>
                {getNeuralVoicesForLang(settings.speechLang || 'en-US').map((nv) => (
                  <option key={nv.id} value={nv.id}>
                    {nv.label}
                  </option>
                ))}
                <option value="system">System Offline Voice</option>
              </select>
              {voiceLocales.length > 0 ? (
                <select
                  value={settings.speechLang || 'en-US'}
                  onChange={(e) => updateSetting('speechLang', e.target.value)}
                  className="bg-bg-alt border border-line text-ink text-xs rounded-lg px-2.5 py-1.5 max-w-[200px] focus:outline-none focus:border-ink/40 cursor-pointer"
                >
                  {voiceLocales.map((v) => (
                    <option key={v.lang} value={v.lang}>
                      {v.label}
                    </option>
                  ))}
                  {!voiceLocales.some((v) => v.lang === (settings.speechLang || 'en-US')) && (
                    <option value={settings.speechLang || 'en-US'}>{settings.speechLang || 'en-US'}</option>
                  )}
                </select>
              ) : (
                <input
                  type="text"
                  value={settings.speechLang || 'en-US'}
                  onChange={(e) => updateSetting('speechLang', e.target.value)}
                  placeholder="en-US"
                  className="w-24 bg-bg-alt border border-line text-ink text-xs font-mono rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-ink/40"
                />
              )}
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="0.6"
                  max="1.4"
                  step="0.05"
                  value={settings.speechRate ?? 0.9}
                  onChange={(e) => updateSetting('speechRate', parseFloat(e.target.value))}
                  className="w-20 accent-current cursor-pointer"
                />
                <span className="text-xs font-mono text-ink-2 w-10 text-right">
                  {(settings.speechRate ?? 0.9).toFixed(2)}x
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const spoken = testPhrase.trim()
                  if (!spoken) {
                    showMsg('Enter any phrase or add a library word to preview speech.', 'error')
                    return
                  }
                  speak(spoken, settings.speechRate || 0.9, settings.speechLang || 'en-US', settings.speechVoice || 'auto')
                }}
                className="px-2.5 py-1.5 rounded-lg border border-line text-xs font-medium text-ink hover:bg-bg-alt transition-colors"
              >
                Test Voice
              </button>
            </div>
            <input
              type="text"
              value={testPhrase}
              onChange={(e) => setTestPhrase(e.target.value)}
              placeholder="Type custom voice preview phrase..."
              className="w-full sm:w-72 bg-bg-alt border border-line text-ink text-xs rounded-lg px-2.5 py-1 focus:outline-none focus:border-ink/40 placeholder:text-ink-muted"
            />
          </div>
        </SettingRow>

        {/* Audio Autoplay */}
        <SettingRow
          label="Pronunciation Autoplay"
          description="Automatically pronounce the word when you flip a flashcard."
          icon={<Volume2 className="w-4 h-4 text-ink-muted" />}
        >
          <button
            onClick={() => updateSetting('enableAudioAutoplay', !settings.enableAudioAutoplay)}
            className={toggleStyle(settings.enableAudioAutoplay)}
            aria-label="Toggle audio autoplay"
          >
            <div className={`w-4 h-4 rounded-full shadow-sm transition-transform ${settings.enableAudioAutoplay ? 'translate-x-5 bg-accent-contrast' : 'translate-x-0.5 bg-ink-muted'}`} />
          </button>
        </SettingRow>

        {/* User-Defined Reminder Schedule */}
        <SettingRow
          label="Daily Study Reminder"
          description="Choose your preferred daily desktop reminder time."
          icon={<Clock className="w-4 h-4 text-ink-muted" />}
        >
          <div className="flex items-center gap-2">
            <input
              type="time"
              value={settings.reminderTime || '09:00'}
              onChange={(e) => {
                if (e.target.value) {
                  updateSetting('reminderTime', e.target.value)
                  showMsg(`Daily reminder rescheduled to ${e.target.value}.`, 'success')
                }
              }}
              className="bg-bg-alt border border-line text-ink text-xs font-mono rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-ink/40"
            />
            <button
              onClick={handleTestNotification}
              className="px-3.5 py-1.5 rounded-lg border border-line text-xs font-medium text-ink hover:bg-bg-alt transition-colors flex items-center gap-1.5"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Test</span>
            </button>
          </div>
        </SettingRow>

        {/* Auto-Launch on Startup */}
        <SettingRow
          label="Launch on Startup"
          description="Automatically start LexiLearn when you sign in to your computer."
          icon={<Power className="w-4 h-4 text-ink-muted" />}
        >
          <button
            onClick={() => updateSetting('autoLaunch', !settings.autoLaunch)}
            className={toggleStyle(settings.autoLaunch)}
            aria-label="Toggle launch on startup"
          >
            <div className={`w-4 h-4 rounded-full shadow-sm transition-transform ${settings.autoLaunch ? 'translate-x-5 bg-accent-contrast' : 'translate-x-0.5 bg-ink-muted'}`} />
          </button>
        </SettingRow>

        {/* Global Quick Capture Shortcut */}
        <SettingRow
          label="Quick-Capture Global Shortcut"
          description="Copy any English word anywhere on Windows and press this hotkey to look up & save it directly (leave blank to disable)."
          icon={<Keyboard className="w-4 h-4 text-ink-muted" />}
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={settings.quickCaptureShortcut ?? 'CommandOrControl+Shift+L'}
              onChange={(e) => updateSetting('quickCaptureShortcut', e.target.value)}
              placeholder="CommandOrControl+Shift+L"
              className="bg-bg-alt border border-line text-ink text-xs font-mono rounded-lg px-3 py-1.5 w-52 focus:outline-none focus:border-ink/40"
            />
            <button
              type="button"
              onClick={() => window.api?.openQuickCapture?.()}
              className="px-3 py-1.5 rounded-lg border border-line text-xs font-medium text-ink hover:bg-bg-alt transition-colors whitespace-nowrap"
            >
              Open Now
            </button>
          </div>
        </SettingRow>

        {/* Starting Spaced Repetition Ease */}
        <SettingRow
          label="Spaced Review Starting Ease"
          description="Initial difficulty multiplier for newly introduced words (1.50 = tighter intervals, 2.50 = balanced, 3.00 = faster growth)."
          icon={<SlidersHorizontal className="w-4 h-4 text-ink-muted" />}
        >
          <div className="flex items-center gap-3">
            <input
              type="range"
              min="1.5"
              max="3.0"
              step="0.1"
              value={settings.srsStartingEase ?? 2.5}
              onChange={(e) => updateSetting('srsStartingEase', parseFloat(e.target.value))}
              className="w-28 accent-current cursor-pointer"
            />
            <span className="text-xs font-mono font-semibold text-ink w-10 text-right">
              {(settings.srsStartingEase ?? 2.5).toFixed(2)}
            </span>
          </div>
        </SettingRow>

        {/* Custom Scanner Ignored Words */}
        <SettingRow
          label="Custom Scanner Ignored Words"
          description="Comma-separated common words to exclude when scanning books or passages for unfamiliar vocabulary."
        >
          <input
            type="text"
            value={settings.customStopwords || ''}
            onChange={(e) => updateSetting('customStopwords', e.target.value)}
            placeholder="chapter, appendix, preface..."
            className="bg-bg-alt border border-line text-ink text-xs rounded-lg px-3 py-1.5 w-64 focus:outline-none focus:border-ink/40 placeholder:text-ink-muted"
          />
        </SettingRow>

      </div>

      {/* Live API & Dictionary Service Health */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-semibold text-ink-muted uppercase tracking-widest">
            Live Service Diagnostics
          </h2>
          <button
            type="button"
            disabled={testingConn}
            onClick={async () => {
              if (!window.api?.testConnectivity) return
              setTestingConn(true)
              try {
                const results = await window.api.testConnectivity()
                setConnectivityResults(results)
              } finally {
                setTestingConn(false)
              }
            }}
            className="px-3.5 py-1.5 rounded-lg border border-line bg-surface hover:border-ink/40 text-xs font-medium text-ink flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            {testingConn ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />}
            <span>{testingConn ? 'Testing...' : 'Test Live APIs'}</span>
          </button>
        </div>

        <div className="bento-card rounded-2xl p-5 space-y-2.5">
          {connectivityResults.length === 0 ? (
            <p className="text-xs text-ink-muted">
              Click &ldquo;Test Live APIs&rdquo; to verify real-time latency and reachability for Dictionary, Associations, Translation, and any configured AI provider.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {connectivityResults.map((c) => (
                <div
                  key={c.service}
                  className="p-3 rounded-xl bg-bg-alt border border-line flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-ink">{c.service}</p>
                    <p className="text-[11px] font-mono text-ink-muted">{c.detail}</p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[10px] font-semibold ${
                      c.ok ? 'bg-accent text-accent-contrast' : 'bg-again/15 text-again border border-again/30'
                    }`}
                  >
                    {c.ok ? `${c.latencyMs}ms OK` : 'Offline'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Optional AI Provider */}
      <div>
        <h2 className="text-xs font-semibold text-ink-muted uppercase tracking-widest mb-3">
          AI Provider (NVIDIA NIM, OpenAI, Gemini, Ollama)
        </h2>
        <div className="bento-card rounded-2xl divide-y divide-line overflow-hidden">
          <SettingRow
            label="Quick Provider Preset"
            description="One-click configure NVIDIA NIM (nvapi-...), OpenAI, Google Gemini, or local Ollama."
          >
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              {AI_PROVIDER_PRESETS.map((preset) => {
                const active = (settings.aiBaseUrl || '').includes(preset.baseUrl.replace('https://', '').split('/')[0])
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      updateSetting('aiBaseUrl', preset.baseUrl)
                      updateSetting('aiModel', preset.model)
                      showMsg(`${preset.label} configured (${preset.model})`)
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                      active
                        ? 'bg-accent text-accent-contrast border-ink font-semibold'
                        : 'bg-bg-alt border-line text-ink hover:border-ink/40'
                    }`}
                  >
                    {preset.label}
                  </button>
                )
              })}
            </div>
          </SettingRow>

          <SettingRow
            label="AI Key"
            description="Paste your NVIDIA (nvapi-...), OpenAI, or Gemini key. NVIDIA keys auto-configure NVIDIA NIM automatically."
            icon={<Sparkles className="w-4 h-4 text-ink-muted" />}
          >
            <div className="flex items-center gap-1.5 w-full sm:w-auto">
              <input
                type={showAiKey ? 'text' : 'password'}
                value={settings.aiApiKey || ''}
                onChange={(e) => {
                  const val = e.target.value
                  updateSetting('aiApiKey', val)
                  if (val.trim().startsWith('nvapi-')) {
                    if (!settings.aiBaseUrl?.trim()) {
                      updateSetting('aiBaseUrl', 'https://integrate.api.nvidia.com/v1')
                    }
                    if (!settings.aiModel?.trim() || settings.aiModel === 'gpt-4o-mini' || settings.aiModel === 'meta/llama-3.1-8b-instruct') {
                      updateSetting('aiModel', 'google/gemma-3-12b-it')
                    }
                  }
                }}
                placeholder="nvapi-..., sk-..., or AIza..."
                className="bg-bg-alt border border-line text-ink text-xs font-mono rounded-lg px-3 py-2 flex-1 sm:w-56 focus:outline-none focus:border-ink/40 placeholder:text-ink-muted"
              />
              <button
                type="button"
                onClick={() => setShowAiKey((v) => !v)}
                className="p-2 rounded-lg border border-line text-ink-muted hover:text-ink bg-bg-alt shrink-0"
                title={showAiKey ? 'Hide key' : 'Show key'}
              >
                {showAiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </SettingRow>

          <SettingRow
            label="Model Name"
            description="Target model identifier (defaults to gpt-4o-mini or your chosen Gemini model)."
          >
            <input
              type="text"
              value={settings.aiModel || ''}
              onChange={(e) => updateSetting('aiModel', e.target.value)}
              placeholder="google/gemma-3-12b-it or gpt-4o-mini"
              className="bg-bg-alt border border-line text-ink text-xs font-mono rounded-lg px-3 py-2 w-full sm:w-56 focus:outline-none focus:border-ink/40 placeholder:text-ink-muted"
            />
          </SettingRow>

          <SettingRow
            label="Provider Base Address"
            description="Leave blank for standard OpenAI or Gemini endpoints, or enter any compatible gateway URL."
          >
            <input
              type="text"
              value={settings.aiBaseUrl || ''}
              onChange={(e) => updateSetting('aiBaseUrl', e.target.value)}
              placeholder="https://integrate.api.nvidia.com/v1"
              className="bg-bg-alt border border-line text-ink text-xs font-mono rounded-lg px-3 py-2 w-full sm:w-64 focus:outline-none focus:border-ink/40 placeholder:text-ink-muted"
            />
          </SettingRow>
        </div>
      </div>

      {/* Local Wi-Fi & Offline Sync (Zero Cloud) */}
      <div>
        <h2 className="text-xs font-semibold text-ink-muted uppercase tracking-widest mb-3 flex items-center gap-1.5">
          <Wifi className="w-3.5 h-3.5" />
          <span>Windows ↔ Android Sync (No Cloud)</span>
        </h2>
        <div className="bento-card rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink">2-Way Smart Sync over Local Wi-Fi or File</h3>
              <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                Keep your Windows Desktop and Android phone 100% synchronized without any cloud account. Merges words, chapters, roots, and SRS progress without overwriting newer reviews.
              </p>
            </div>
            {isDesktop && (
              <button
                type="button"
                disabled={syncBusy}
                onClick={handleToggleSyncServer}
                className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 shrink-0 transition-colors ${
                  syncServerStatus?.running
                    ? 'bg-again/15 border border-again/40 text-again hover:bg-again/25'
                    : 'bg-accent text-accent-contrast hover:opacity-90'
                }`}
              >
                {syncBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />}
                <span>{syncServerStatus?.running ? 'Stop Sync Server' : 'Start Wi-Fi Sync Server'}</span>
              </button>
            )}
          </div>

          {isDesktop && syncServerStatus?.running && (
            <div className="p-4 rounded-xl bg-bg-alt border border-line flex flex-col sm:flex-row items-center sm:items-start justify-between gap-4">
              <div className="space-y-3 flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-widest text-ink-muted block">
                      Scan QR on Android or enter URL (same Wi-Fi)
                    </span>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {syncServerStatus.urls.length > 0 ? (
                        syncServerStatus.urls.map((u) => (
                          <button
                            key={u}
                            type="button"
                            onClick={() => setSelectedQrUrl(u)}
                            className={`text-xs font-mono font-bold px-2.5 py-1 rounded border select-all transition-colors ${
                              (selectedQrUrl || syncServerStatus.urls[0]) === u
                                ? 'bg-accent text-accent-contrast border-accent'
                                : 'bg-surface text-ink border-line hover:border-ink/40'
                            }`}
                          >
                            {u}
                          </button>
                        ))
                      ) : (
                        <span className="text-xs text-ink-muted">No LAN IPv4 detected. Connect to Wi-Fi.</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-widest text-ink-muted block">
                      6-Digit Sync PIN
                    </span>
                    <code className="text-base font-mono font-bold text-ink bg-surface px-3 py-1 rounded border border-line inline-block mt-1 tracking-widest select-all">
                      {syncServerStatus.pin}
                    </code>
                  </div>
                </div>
                {syncServerStatus.lastSyncAt && (
                  <p className="text-[11px] font-mono text-ink-muted">
                    Last synced with {syncServerStatus.lastPeer || 'Android'} at {new Date(syncServerStatus.lastSyncAt).toLocaleTimeString()}
                  </p>
                )}
              </div>

              {syncQrDataUrl && (
                <div className="flex flex-col items-center gap-1.5 p-2.5 rounded-xl bg-white border border-line shadow-sm flex-shrink-0">
                  <img src={syncQrDataUrl} alt="Wi-Fi Sync QR Code" className="w-36 h-36 rounded" />
                  <span className="text-[10px] font-mono font-semibold text-neutral-700">
                    Scan with Folio Android
                  </span>
                </div>
              )}
            </div>
          )}

          {!isDesktop && (
            <div className="p-4 rounded-xl bg-bg-alt border border-line space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-ink-muted block">
                  Start Wi-Fi Sync Server on Windows, then scan the QR code or enter URL &amp; PIN:
                </span>
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={() => setQrScannerOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-accent text-accent-contrast text-xs font-semibold flex items-center justify-center gap-2 shrink-0 hover:opacity-90 active:scale-95 transition-all"
                >
                  <QrCode className="w-4 h-4" />
                  <span>Scan Desktop QR</span>
                </button>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={lanUrlDraft}
                  onChange={(e) => setLanUrlDraft(e.target.value)}
                  placeholder="http://192.168.1.x:47890"
                  className="bg-surface border border-line text-ink text-xs font-mono rounded-lg px-3 py-2 flex-1 focus:outline-none focus:border-ink/40"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={lanPinDraft}
                  onChange={(e) => setLanPinDraft(e.target.value)}
                  placeholder="6-digit PIN"
                  className="bg-surface border border-line text-ink text-xs font-mono rounded-lg px-3 py-2 w-full sm:w-32 focus:outline-none focus:border-ink/40"
                />
                <button
                  type="button"
                  disabled={syncBusy || !lanUrlDraft.trim() || !lanPinDraft.trim()}
                  onClick={handleMobileLanSync}
                  className="px-4 py-2 rounded-lg border border-line bg-surface text-ink text-xs font-semibold hover:bg-bg-alt disabled:opacity-40 flex items-center justify-center gap-2 shrink-0"
                >
                  {syncBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  <span>Sync with Windows</span>
                </button>
              </div>
            </div>
          )}

          {qrScannerOpen && (
            <Suspense fallback={null}>
              <QrSyncScannerModal
                isOpen={qrScannerOpen}
                onClose={() => setQrScannerOpen(false)}
                onDetected={({ url, urls, pin }) => {
                  setLanUrlDraft(url)
                  setLanPinDraft(pin)
                  runLanSync(urls.length > 0 ? urls : [url], pin)
                }}
              />
            </Suspense>
          )}

          {/* Offline File Sync (USB / Nearby Share) */}
          <div className="pt-2 border-t border-line flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportSyncFile}
              className="px-3.5 py-2 rounded-lg border border-line text-xs font-medium text-ink hover:bg-bg-alt flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Sync Snapshot</span>
            </button>
            <label className="px-3.5 py-2 rounded-lg border border-line text-xs font-medium text-ink hover:bg-bg-alt flex items-center gap-1.5 cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5" />
              <span>2-Way Merge Sync File</span>
              <input type="file" accept=".json" onChange={handleMergeSyncFile} className="hidden" />
            </label>
          </div>

          {syncNotice && (
            <div className={`p-3 rounded-lg border text-xs font-medium ${syncNotice.ok ? 'bg-surface border-line text-ink' : 'bg-again/10 border-again/30 text-again'}`}>
              {syncNotice.text}
            </div>
          )}
        </div>
      </div>

      {/* Data Management */}
      <div>
        <h2 className="text-xs font-semibold text-ink-muted uppercase tracking-widest mb-3">Data Management</h2>
        <div className="bento-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 mb-1">
            <Database className="w-4 h-4 text-ink-muted" />
            <h3 className="text-sm font-semibold text-ink">Backup &amp; Restore</h3>
          </div>
          <p className="text-xs text-ink-muted leading-relaxed">
            Export or import a full backup of your vocabulary deck, progress, and review history. Supports CSV (<code className="font-mono text-ink bg-bg-alt px-1 rounded">word, meaning, example, level, translation</code>) and Anki / Quizlet tab-separated exports (<code className="font-mono text-ink bg-bg-alt px-1 rounded">.txt</code> / <code className="font-mono text-ink bg-bg-alt px-1 rounded">.tsv</code>).
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button onClick={handleExport} className="px-4 py-2 rounded-lg border border-line text-sm font-medium text-ink hover:bg-bg-alt flex items-center gap-2 transition-colors">
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
            <label className="px-4 py-2 rounded-lg border border-line text-sm font-medium text-ink hover:bg-bg-alt flex items-center gap-2 cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5" />
              <span>Import JSON</span>
              <input type="file" accept=".json" onChange={handleImportFile} className="hidden" />
            </label>
            <label className="px-4 py-2 rounded-lg border border-line text-sm font-medium text-ink hover:bg-bg-alt flex items-center gap-2 cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5" />
              <span>Import CSV Words</span>
              <input type="file" accept=".csv,.txt" onChange={handleImportCsv} className="hidden" />
            </label>
          </div>
          <div className="pt-3 border-t border-line flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={tsvChapter}
              onChange={(e) => setTsvChapter(e.target.value)}
              placeholder="Optional target chapter..."
              className="bg-bg-alt border border-line text-ink text-xs rounded-lg px-3 py-2 w-full sm:w-48 focus:outline-none focus:border-ink/40 placeholder:text-ink-muted"
            />
            <input
              type="text"
              value={tsvPack}
              onChange={(e) => setTsvPack(e.target.value)}
              placeholder="Optional pack name..."
              className="bg-bg-alt border border-line text-ink text-xs rounded-lg px-3 py-2 w-full sm:w-44 focus:outline-none focus:border-ink/40 placeholder:text-ink-muted"
            />
            <select
              value={tsvLevel}
              onChange={(e) => setTsvLevel(e.target.value)}
              className="bg-bg-alt border border-line text-ink text-xs rounded-lg px-2.5 py-2 focus:outline-none focus:border-ink/40 cursor-pointer"
              title="Default CEFR level for imported cards"
            >
              {CEFR_LEVELS.filter((l) => l !== 'ALL').map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
            <label className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold flex items-center gap-2 cursor-pointer hover:opacity-80 transition-opacity">
              <Upload className="w-3.5 h-3.5" />
              <span>Import Anki (.apkg / .txt / .tsv)</span>
              <input type="file" accept=".apkg,.tsv,.txt" onChange={handleImportTsv} className="hidden" />
            </label>
          </div>
        </div>
      </div>

      {/* Software Updates & Releases (GitHub Actions Update Receiver) */}
      <div>
        <h2 className="text-xs font-semibold text-ink-muted uppercase tracking-widest mb-3">Software Updates &amp; Releases</h2>
        <div className="bento-card rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-ink-muted" />
                GitHub Actions Update Receiver
              </h3>
              <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                Seamless background downloading, live progress, and 1-click restart for new GitHub Releases.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono px-2.5 py-1 rounded-md bg-bg-alt border border-line text-ink-muted">
                v{appVersion}
              </span>
            </div>
          </div>

          <div className="pt-4 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <span className="text-xs font-medium text-ink">Automatic Update Checks</span>
              <p className="text-[11px] text-ink-muted">Automatically check for new releases in the background on startup</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoCheckUpdates !== false}
                onChange={(e) => updateSetting('autoCheckUpdates', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-bg-alt peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-accent peer-checked:bg-ink after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-surface after:border-line after:border after:rounded-full after:h-5 after:w-5 after:transition-all"></div>
            </label>
          </div>

          <div className="pt-3 border-t border-line flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleManualCheckUpdates}
              disabled={isCheckingUpdate}
              className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity flex items-center gap-2"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
              <span>{isCheckingUpdate ? 'Checking GitHub...' : 'Check for Updates'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const openFn = window.electronAPI?.openExternal || window.api?.openExternal
                if (openFn) {
                  openFn('https://github.com/yeripillivenkya4-del/Folio/releases')
                }
              }}
              className="px-4 py-2 rounded-lg border border-line text-ink text-xs font-medium hover:bg-bg-alt transition-colors flex items-center gap-2"
              title="View GitHub Releases"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>GitHub Releases</span>
            </button>

            {updateFeedback && (
              <span className={`text-xs ${updateFeedback.color || 'text-ink-muted'} flex items-center gap-1.5`}>
                {updateFeedback.text}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Danger Zone: Reset & Complete App Removal */}
      <div>
        <h2 className="text-xs font-semibold text-again uppercase tracking-widest mb-3 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Danger Zone</span>
        </h2>
        <div className="bento-card rounded-2xl divide-y divide-line overflow-hidden border-again/30">
          <SettingRow
            label="Clear All Data (Start Fresh)"
            description="Permanently wipe all vocabulary words, chapters, etymology roots, spaced repetition progress, study stats, stories, and AI tutor chats while keeping the app installed."
            icon={<RotateCcw className="w-4 h-4 text-again" />}
          >
            <button
              type="button"
              onClick={() => {
                setDangerConfirmText('')
                setDangerModal('clear')
              }}
              className="px-4 py-2 rounded-lg bg-again/15 border border-again/40 text-again text-xs font-semibold hover:bg-again/25 transition-colors flex items-center gap-2"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear All Data</span>
            </button>
          </SettingRow>

          <SettingRow
            label="Delete Entire App & Related Data"
            description="Completely uninstall LexiLearn from this computer, deleting the application executable, all SQLite databases, AppData caches, and desktop/Start Menu shortcuts."
            icon={<Trash2 className="w-4 h-4 text-again" />}
          >
            <button
              type="button"
              onClick={() => {
                setDangerConfirmText('')
                setDangerModal('uninstall')
              }}
              className="px-4 py-2 rounded-lg bg-again text-white text-xs font-semibold hover:opacity-90 transition-opacity flex items-center gap-2"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Entire App</span>
            </button>
          </SettingRow>
        </div>
      </div>

      {/* Confirmation Modal for Clear Data / Uninstall App */}
      {dangerModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] no-drag flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
            onClick={() => !dangerWorking && setDangerModal(null)}
          >
            <div
              className="bg-surface border border-again/40 rounded-2xl w-full max-w-md max-h-[88vh] overflow-y-auto p-6 space-y-4 shadow-deep"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-again/15 text-again flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-display font-bold text-ink">
                      {dangerModal === 'clear' ? 'Clear All Data & Start Fresh?' : 'Delete Entire App Completely?'}
                    </h3>
                    <p className="text-[11px] font-mono text-again uppercase tracking-wider">
                      Irreversible Action
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={dangerWorking}
                  onClick={() => setDangerModal(null)}
                  className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-bg-alt"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-ink-2 leading-relaxed">
                {dangerModal === 'clear'
                  ? 'This will permanently delete every vocabulary word, chapter, root family, review history, streak, story, and AI tutor conversation. Your app installation and settings remain intact.'
                  : 'This will permanently uninstall LexiLearn and delete the application files, all local SQLite databases, AppData caches, and desktop/Start Menu shortcuts.'}
              </p>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-mono text-ink-muted">
                  Type <strong className="text-ink">{dangerModal === 'clear' ? 'CLEAR' : 'DELETE'}</strong> to confirm:
                </label>
                <input
                  type="text"
                  autoFocus
                  value={dangerConfirmText}
                  onChange={(e) => setDangerConfirmText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && !dangerWorking) setDangerModal(null)
                  }}
                  placeholder={dangerModal === 'clear' ? 'CLEAR' : 'DELETE'}
                  className="w-full h-9 bg-bg-alt border border-line rounded-lg px-3 text-xs font-mono text-ink focus:outline-none focus:border-again"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={dangerWorking}
                  onClick={() => setDangerModal(null)}
                  className="px-4 py-2 rounded-lg border border-line text-xs font-medium text-ink hover:bg-bg-alt"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    dangerWorking ||
                    dangerConfirmText.trim().toUpperCase() !== (dangerModal === 'clear' ? 'CLEAR' : 'DELETE')
                  }
                  onClick={dangerModal === 'clear' ? handleClearAllData : handleUninstallApp}
                  className="px-4 py-2 rounded-lg bg-again text-white text-xs font-semibold disabled:opacity-40 flex items-center gap-2"
                >
                  {dangerWorking && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{dangerModal === 'clear' ? 'Wipe All Data' : 'Uninstall & Delete Everything'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

    </div>
  )
}
