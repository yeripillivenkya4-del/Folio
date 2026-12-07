import React from 'react'

interface StreakBadgeProps {
  days: number
  className?: string
}

export const StreakBadge: React.FC<StreakBadgeProps> = ({ days, className = '' }) => {
  return (
    <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full bg-accent text-white font-semibold text-xs shadow-soft ${className}`}>
      <span>🔥</span>
      <span>{days} day streak</span>
    </div>
  )
}
