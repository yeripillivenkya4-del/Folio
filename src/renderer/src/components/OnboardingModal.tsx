import React, { useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import {
  Sparkles,
  Check,
  ArrowRight,
  ArrowLeft,
  X,
  Search,
  Loader2,
  Globe,
  User,
  Sliders
} from 'lucide-react'
import {
  AVATAR_SWATCHES,
  NATIVE_LANGUAGE_SUGGESTIONS,
  resolveLanguageOption,
  SUPPORTED_LANGUAGES
} from '../../../shared/languages'
import { CEFR_LEVELS } from '../../../shared/constants'
import { useSettingsStore } from '../store/useSettingsStore'
import { BrandLogo } from './layout/BrandLogo'

export const OnboardingModal: React.FC = () => {
  const {
    onboardingOpen,
    onboardingMode,
    accounts,
    settings,
    createAccount,
    switchAccount,
    completeOnboarding,
    closeOnboardingModal,
    refreshWorkspace
  } = useSettingsStore()

  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [usernameTouched, setUsernameTouched] = useState(false)
  const [avatarColor, setAvatarColor] = useState(AVATAR_SWATCHES[0])
  const [nativeLanguage, setNativeLanguage] = useState(settings.nativeLanguage || 'English')
  const [targetLanguage, setTargetLanguage] = useState('en')
  const [langSearch, setLangSearch] = useState('')
  const [customLangInput, setCustomLangInput] = useState('')
  const [dailyGoal, setDailyGoal] = useState<number>(10)
  const [selectedLevel, setSelectedLevel] = useState<string>('ALL')
  const [fetchStarterTopic, setFetchStarterTopic] = useState(false)
  const [starterTopic, setStarterTopic] = useState('')
  const [starterCount, setStarterCount] = useState(6)
  const [submitting, setSubmitting] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!onboardingOpen) return
    setStep(1)
    setDisplayName('')
    setUsername('')
    setUsernameTouched(false)
    setAvatarColor(AVATAR_SWATCHES[0])
    setNativeLanguage(settings.nativeLanguage || 'English')
    setTargetLanguage(onboardingMode === 'initial' ? settings.targetLanguage || 'en' : 'de')
    setLangSearch('')
    setCustomLangInput('')
    setDailyGoal(settings.dailyNewWordsGoal || 10)
    setSelectedLevel('ALL')
    setFetchStarterTopic(false)
    setStarterTopic('')
    setStatusMessage(null)
    setError(null)
  }, [onboardingOpen, onboardingMode])

  useEffect(() => {
    if (!usernameTouched) {
      const slug = displayName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
      setUsername(slug)
    }
  }, [displayName, usernameTouched])

  const filteredLanguages = useMemo(() => {
    const q = langSearch.trim().toLowerCase()
    if (!q) return SUPPORTED_LANGUAGES
    return SUPPORTED_LANGUAGES.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q) ||
        l.aliases?.some((a) => a.includes(q))
    )
  }, [langSearch])

  const selectedLangMeta = useMemo(() => resolveLanguageOption(targetLanguage), [targetLanguage])

  if (!onboardingOpen) return null

  const canClose = onboardingMode === 'new-account'
  const initials = (displayName.trim() || 'L').slice(0, 2).toUpperCase()

  const handleFinish = async () => {
    const cleanName = displayName.trim()
    if (!cleanName) {
      setError('Please enter your name to create an account.')
      setStep(1)
      return
    }

    setError(null)
    setSubmitting(true)
    setStatusMessage(`Setting up ${cleanName}'s workspace...`)

    try {
      const created = await createAccount({
        username: username.trim() || undefined,
        displayName: cleanName,
        avatarColor,
        nativeLanguage: nativeLanguage.trim() || 'English',
        targetLanguage: selectedLangMeta.code,
        dailyNewWordsGoal: dailyGoal,
        selectedLevel,
        reuseDefaultIfFresh: onboardingMode === 'initial'
      })

      if (!created) {
        setError('Could not save account. Please try again.')
        setSubmitting(false)
        setStatusMessage(null)
        return
      }

      if (fetchStarterTopic && starterTopic.trim() && window.api?.generateLiveTopicPack) {
        setStatusMessage(`Fetching live ${selectedLangMeta.name} words...`)
        await window.api
          .generateLiveTopicPack({
            topic: starterTopic.trim(),
            level: selectedLevel === 'ALL' ? 'B1' : selectedLevel,
            count: starterCount,
            language: selectedLangMeta.code
          })
          .catch(() => null)
      }

      await completeOnboarding()
      await refreshWorkspace()
    } catch (err: any) {
      setError(err?.message || 'Setup failed. Please try again.')
    } finally {
      setSubmitting(false)
      setStatusMessage(null)
    }
  }

  const handleSkipInitial = async () => {
    setSubmitting(true)
    try {
      await completeOnboarding()
      await refreshWorkspace()
    } finally {
      setSubmitting(false)
    }
  }

  const stepTabs = [
    { num: 1 as const, label: 'Profile', icon: User },
    { num: 2 as const, label: 'Language', icon: Globe },
    { num: 3 as const, label: 'Goals', icon: Sliders }
  ]

  return createPortal(
    <div className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4 animate-in fade-in duration-150">
      <div className="w-full h-[100dvh] sm:h-auto sm:max-w-2xl sm:max-h-[90vh] sm:rounded-2xl bg-surface sm:border border-line shadow-deep flex flex-col overflow-hidden pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:pt-0 sm:pb-0">
        {/* Top Header */}
        <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-line flex items-center justify-between gap-3 flex-shrink-0 bg-bg-alt/40">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size="md" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-ink tracking-tight truncate">
                {onboardingMode === 'new-account' ? 'New Learner Profile' : 'Welcome to Folio'}
              </h2>
              <p className="text-[11px] sm:text-xs text-ink-muted truncate">
                {step === 1 && 'Create your profile & native language'}
                {step === 2 && 'Pick your target learning language'}
                {step === 3 && 'Set daily study pace & launch'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {onboardingMode === 'initial' && (
              <button
                type="button"
                onClick={handleSkipInitial}
                disabled={submitting}
                className="px-3 py-1.5 rounded-lg bg-bg-alt border border-line text-xs font-medium text-ink-muted hover:text-ink transition-colors"
              >
                Skip
              </button>
            )}
            {canClose && (
              <button
                type="button"
                onClick={closeOnboardingModal}
                disabled={submitting}
                className="p-2 rounded-lg text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Step Pill Stepper */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-line bg-bg/40 flex items-center gap-2 flex-shrink-0">
          {stepTabs.map((t) => {
            const Icon = t.icon
            const active = step === t.num
            const done = step > t.num
            return (
              <button
                key={t.num}
                type="button"
                onClick={() => {
                  if (t.num < step || (t.num === 2 && displayName.trim())) {
                    setError(null)
                    setStep(t.num)
                  }
                }}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-medium transition-all border ${
                  active
                    ? 'bg-accent text-accent-contrast border-ink font-semibold shadow-xs'
                    : done
                    ? 'bg-bg-alt border-line text-ink'
                    : 'bg-transparent border-transparent text-ink-muted'
                }`}
              >
                {done ? <Check className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
                <span>{t.label}</span>
              </button>
            )
          })}
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto overscroll-y-contain space-y-5 flex-1">
          {error && (
            <div className="p-3 rounded-xl bg-again/10 border border-again/30 text-again text-xs font-medium">
              {error}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              {onboardingMode === 'new-account' && accounts.length > 0 && (
                <div className="p-3.5 rounded-xl bg-bg-alt border border-line space-y-2">
                  <p className="text-[10px] font-mono uppercase tracking-widest text-ink-muted">
                    Or Switch Existing Account
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {accounts.map((acc) => {
                      const langMeta = resolveLanguageOption(acc.targetLanguage)
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => switchAccount(acc.id)}
                          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-surface border border-line hover:border-ink/40 text-xs text-ink transition-colors"
                        >
                          <span
                            className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono font-bold text-white"
                            style={{ backgroundColor: acc.avatarColor || '#18181b' }}
                          >
                            {acc.displayName.slice(0, 1).toUpperCase()}
                          </span>
                          <span className="font-semibold">{acc.displayName}</span>
                          <span className="text-[10px] font-mono text-ink-muted">
                            {langMeta.badge}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Avatar & Name Card */}
              <div className="p-4 rounded-2xl bg-bg-alt/60 border border-line space-y-4">
                <div className="flex items-center gap-3.5">
                  <div
                    className="w-14 h-14 rounded-2xl flex items-center justify-center font-display text-xl font-bold text-white border border-white/15 flex-shrink-0 shadow-sm"
                    style={{ backgroundColor: avatarColor }}
                  >
                    {initials}
                  </div>
                  <div className="flex-1 min-w-0">
                    <label className="block text-[10px] font-mono uppercase tracking-widest text-ink-muted mb-1">
                      Your Name *
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => {
                        setDisplayName(e.target.value)
                        if (error) setError(null)
                      }}
                      placeholder="Enter your name..."
                      autoFocus
                      className="w-full h-11 bg-surface border border-line rounded-xl px-3.5 text-sm text-ink focus:outline-none focus:border-ink/50"
                    />
                  </div>
                </div>

                {/* Avatar Color Dots */}
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-widest text-ink-muted mb-2">
                    Avatar Theme
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {AVATAR_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setAvatarColor(hex)}
                        className={`w-8 h-8 rounded-full transition-transform border-2 ${
                          avatarColor === hex ? 'border-ink scale-110' : 'border-transparent opacity-75 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: hex }}
                        title={hex}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Native Language */}
              <div className="p-4 rounded-2xl bg-bg-alt/60 border border-line space-y-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-widest text-ink-muted mb-1">
                    Native / Translation Language
                  </label>
                  <p className="text-[11px] text-ink-muted">
                    Definitions and instant translations will appear in this language.
                  </p>
                </div>
                <input
                  type="text"
                  value={nativeLanguage}
                  onChange={(e) => setNativeLanguage(e.target.value)}
                  placeholder="e.g. Telugu, English, Hindi, Spanish"
                  className="w-full h-11 bg-surface border border-line rounded-xl px-3.5 text-sm text-ink focus:outline-none focus:border-ink/50"
                />
                <div className="flex flex-wrap gap-1.5">
                  {NATIVE_LANGUAGE_SUGGESTIONS.slice(0, 8).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setNativeLanguage(lang)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        nativeLanguage.toLowerCase() === lang.toLowerCase()
                          ? 'bg-accent text-accent-contrast border-ink'
                          : 'bg-surface border-line text-ink-muted hover:text-ink'
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="relative">
                <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={langSearch}
                  onChange={(e) => setLangSearch(e.target.value)}
                  placeholder="Search language (English, German, Japanese...)"
                  className="w-full h-11 bg-bg-alt border border-line rounded-xl pl-10 pr-4 text-sm text-ink focus:outline-none focus:border-ink/50"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {filteredLanguages.map((lang) => {
                  const active = selectedLangMeta.code === lang.code
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => setTargetLanguage(lang.code)}
                      className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 min-h-[58px] ${
                        active
                          ? 'bg-accent text-accent-contrast border-ink shadow-xs'
                          : 'bg-bg-alt/60 border-line text-ink hover:border-ink/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold truncate">{lang.name}</p>
                        <p className={`text-[11px] truncate ${active ? 'text-accent-contrast/75' : 'text-ink-muted'}`}>
                          {lang.nativeName}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded flex-shrink-0 ${
                          active ? 'bg-accent-contrast/15 text-accent-contrast' : 'bg-surface border border-line text-ink-muted'
                        }`}
                      >
                        {lang.badge}
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={customLangInput}
                  onChange={(e) => setCustomLangInput(e.target.value)}
                  placeholder="Or type any custom ISO code (e.g. fi, uk, vi)..."
                  className="flex-1 h-10 bg-bg-alt border border-line rounded-xl px-3 text-xs text-ink focus:outline-none focus:border-ink/40"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (customLangInput.trim()) {
                      setTargetLanguage(resolveLanguageOption(customLangInput).code)
                    }
                  }}
                  className="h-10 px-4 rounded-xl bg-surface border border-line hover:border-ink/40 text-xs font-medium text-ink"
                >
                  Apply
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              {/* Daily Goal & Level */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="p-4 rounded-2xl bg-bg-alt/60 border border-line space-y-2.5">
                  <label className="block text-[10px] font-mono uppercase tracking-widest text-ink-muted">
                    Daily New Words Goal
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[5, 10, 15, 25].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setDailyGoal(n)}
                        className={`h-10 rounded-xl text-xs font-mono font-semibold border transition-colors ${
                          dailyGoal === n
                            ? 'bg-accent text-accent-contrast border-ink'
                            : 'bg-surface border-line text-ink-muted hover:text-ink'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-bg-alt/60 border border-line space-y-2.5">
                  <label className="block text-[10px] font-mono uppercase tracking-widest text-ink-muted">
                    CEFR Level Focus
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {CEFR_LEVELS.map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setSelectedLevel(lvl)}
                        className={`px-2.5 h-9 rounded-xl text-[11px] font-mono font-semibold border transition-colors ${
                          selectedLevel === lvl
                            ? 'bg-accent text-accent-contrast border-ink'
                            : 'bg-surface border-line text-ink-muted hover:text-ink'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Optional Live Starter Batch */}
              <div className="rounded-2xl bg-bg-alt/60 border border-line p-4 space-y-3">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-ink flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      Fetch Live {selectedLangMeta.name} Starter Words (Optional)
                    </p>
                    <p className="text-[11px] text-ink-muted mt-0.5">
                      Queries real-time dictionary &amp; translation APIs. Leave off to start blank.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={fetchStarterTopic}
                    onChange={(e) => setFetchStarterTopic(e.target.checked)}
                    className="w-5 h-5 accent-ink flex-shrink-0"
                  />
                </label>

                {fetchStarterTopic && (
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      value={starterTopic}
                      onChange={(e) => setStarterTopic(e.target.value)}
                      placeholder="Topic (e.g. Travel, Coffee, Science)..."
                      className="flex-1 h-10 bg-surface border border-line rounded-xl px-3 text-xs text-ink focus:outline-none focus:border-ink/40"
                    />
                    <select
                      value={starterCount}
                      onChange={(e) => setStarterCount(Number(e.target.value))}
                      className="h-10 bg-surface border border-line rounded-xl px-3 text-xs font-mono text-ink"
                    >
                      <option value={4}>4 words</option>
                      <option value={6}>6 words</option>
                      <option value={10}>10 words</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Summary Card */}
              <div className="rounded-2xl border border-line p-4 flex items-center justify-between gap-3 bg-bg/70">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center font-mono text-sm font-bold text-white flex-shrink-0"
                    style={{ backgroundColor: avatarColor }}
                  >
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink truncate">{displayName.trim() || 'Learner'}</p>
                    <p className="text-[11px] text-ink-muted font-mono truncate">
                      {selectedLangMeta.name} ({selectedLangMeta.badge}) → {nativeLanguage || 'English'}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-bg-alt border border-line text-ink flex-shrink-0">
                  {dailyGoal}/day
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-line bg-bg-alt/80 backdrop-blur-md flex items-center justify-between gap-3 flex-shrink-0">
          <div className="text-[11px] text-ink-muted truncate hidden sm:block">
            {statusMessage ? (
              <span className="inline-flex items-center gap-1.5 text-ink font-medium">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {statusMessage}
              </span>
            ) : (
              <span>Switch accounts &amp; languages anytime.</span>
            )}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                disabled={submitting}
                className="h-11 sm:h-9 px-4 rounded-xl bg-surface border border-line hover:border-ink/40 text-xs font-medium text-ink flex items-center justify-center gap-1.5 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={() => {
                  if (step === 1 && !displayName.trim()) {
                    setError('Please enter your name first.')
                    return
                  }
                  setError(null)
                  setStep((s) => (s === 1 ? 2 : 3))
                }}
                className="flex-1 sm:flex-initial h-11 sm:h-9 px-5 rounded-xl bg-accent text-accent-contrast text-xs font-semibold hover:opacity-90 flex items-center justify-center gap-1.5 transition-opacity"
              >
                <span>Continue</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                disabled={submitting}
                className="flex-1 sm:flex-initial h-11 sm:h-9 px-5 rounded-xl bg-accent text-accent-contrast text-xs font-semibold hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-1.5 transition-opacity"
              >
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>{submitting ? 'Setting up...' : 'Enter Dashboard'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
