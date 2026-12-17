import React from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { LayoutDashboard, Sparkles, Repeat, BrainCircuit, LayoutGrid } from 'lucide-react'
import { useWordStore } from '../../store/useWordStore'
import { triggerHaptic } from '../../mobile/haptics'

interface MobileBottomNavProps {
  onOpenMenu: () => void
}

const PRIMARY_ROUTES = new Set(['/', '/daily', '/review', '/quiz'])

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ onOpenMenu }) => {
  const dueCount = useWordStore((s) => s.dueReviews.length)
  const location = useLocation()
  const isHubActive = !PRIMARY_ROUTES.has(location.pathname)

  const tabs = [
    { to: '/', label: 'Home', icon: LayoutDashboard, end: true },
    { to: '/daily', label: 'Daily', icon: Sparkles },
    { to: '/review', label: 'Review', icon: Repeat, badge: dueCount > 0 ? dueCount : null },
    { to: '/quiz', label: 'Quiz', icon: BrainCircuit }
  ]

  return (
    <div className="md:hidden px-3 pt-1 pb-[max(0.55rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-bg via-bg/85 to-transparent flex-shrink-0 z-30 select-none">
      <nav
        aria-label="Primary mobile navigation"
        className="grid grid-cols-5 items-center rounded-2xl bg-surface/92 backdrop-blur-2xl border border-line/90 px-1.5 py-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.22),inset_0_1px_0_var(--rim-highlight)]"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              onClick={() => triggerHaptic('light')}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-1 py-1 text-[10.5px] tracking-tight transition-all active:scale-90 ${
                  isActive ? 'text-ink font-semibold' : 'text-ink-muted hover:text-ink font-medium'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div
                    className={`relative w-12 h-7 rounded-xl flex items-center justify-center transition-all duration-200 ${
                      isActive
                        ? 'bg-accent text-accent-contrast shadow-sm scale-105'
                        : 'bg-transparent text-current'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 2.25 : 1.85} />
                    {tab.badge != null && (
                      <span
                        className={`absolute -top-1 right-0.5 min-w-[17px] h-[17px] px-1 rounded-full text-[9px] font-mono font-bold flex items-center justify-center border ${
                          isActive
                            ? 'bg-surface text-accent border-accent'
                            : 'bg-accent text-accent-contrast border-surface'
                        }`}
                      >
                        {tab.badge > 99 ? '99+' : tab.badge}
                      </span>
                    )}
                  </div>
                  <span className="leading-none">{tab.label}</span>
                </>
              )}
            </NavLink>
          )
        })}

        <button
          type="button"
          onClick={() => {
            triggerHaptic('light')
            onOpenMenu()
          }}
          className={`relative flex flex-col items-center justify-center gap-1 py-1 text-[10.5px] tracking-tight transition-all active:scale-90 ${
            isHubActive ? 'text-ink font-semibold' : 'text-ink-muted hover:text-ink font-medium'
          }`}
        >
          <div
            className={`relative w-12 h-7 rounded-xl flex items-center justify-center transition-all duration-200 ${
              isHubActive ? 'bg-accent/15 text-accent border border-accent/30' : ''
            }`}
          >
            <LayoutGrid className="w-[18px] h-[18px]" strokeWidth={isHubActive ? 2.2 : 1.85} />
            {isHubActive && (
              <span className="absolute top-1 right-2.5 w-1.5 h-1.5 rounded-full bg-accent" />
            )}
          </div>
          <span className="leading-none">Hub</span>
        </button>
      </nav>
    </div>
  )
}
