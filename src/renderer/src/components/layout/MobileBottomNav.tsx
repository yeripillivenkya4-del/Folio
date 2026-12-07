import React from 'react'
import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Sparkles, Repeat, BrainCircuit, LayoutGrid } from 'lucide-react'
import { useWordStore } from '../../store/useWordStore'

interface MobileBottomNavProps {
  onOpenMenu: () => void
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ onOpenMenu }) => {
  const dueCount = useWordStore((s) => s.dueReviews.length)

  const tabs = [
    { to: '/', label: 'Home', icon: LayoutDashboard, end: true },
    { to: '/daily', label: 'Daily', icon: Sparkles },
    { to: '/review', label: 'Review', icon: Repeat, badge: dueCount > 0 ? dueCount : null },
    { to: '/quiz', label: 'Quiz', icon: BrainCircuit }
  ]

  return (
    <nav
      aria-label="Primary mobile navigation"
      className="md:hidden grid grid-cols-5 items-center bg-bg-alt/90 backdrop-blur-xl border-t border-line/80 px-2 pt-1.5 pb-[max(0.55rem,env(safe-area-inset-bottom))] flex-shrink-0 z-30 select-none shadow-[0_-8px_24px_rgba(0,0,0,0.18)]"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon
        return (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `relative flex flex-col items-center justify-center gap-1 py-1 text-[11px] tracking-tight transition-colors active:scale-95 ${
                isActive ? 'text-ink font-semibold' : 'text-ink-muted hover:text-ink font-medium'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <div
                  className={`relative w-14 h-7 rounded-full flex items-center justify-center transition-all duration-200 ${
                    isActive
                      ? 'bg-accent text-accent-contrast shadow-sm'
                      : 'bg-transparent text-current'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 2.25 : 1.9} />
                  {tab.badge != null && (
                    <span
                      className={`absolute -top-1 right-1.5 min-w-[17px] h-[17px] px-1 rounded-full text-[9px] font-mono font-bold flex items-center justify-center border ${
                        isActive
                          ? 'bg-surface text-accent border-accent'
                          : 'bg-accent text-accent-contrast border-bg-alt'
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
        onClick={onOpenMenu}
        className="relative flex flex-col items-center justify-center gap-1 py-1 text-[11px] font-medium tracking-tight text-ink-muted hover:text-ink transition-colors active:scale-95"
      >
        <div className="w-14 h-7 rounded-full flex items-center justify-center">
          <LayoutGrid className="w-[18px] h-[18px]" strokeWidth={1.9} />
        </div>
        <span className="leading-none">More</span>
      </button>
    </nav>
  )
}
