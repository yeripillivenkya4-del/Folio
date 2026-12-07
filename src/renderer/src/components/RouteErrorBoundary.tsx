import React from 'react'
import { useRouteError, isRouteErrorResponse, useNavigate } from 'react-router-dom'
import { AlertTriangle, RotateCcw, Home } from 'lucide-react'

export const RouteErrorBoundary: React.FC = () => {
  const error = useRouteError()
  const navigate = useNavigate()

  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText || 'Page Error'}`
    : error instanceof Error
      ? error.message
      : 'An unexpected error occurred while rendering this page.'

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="bento-card rounded-2xl p-8 max-w-md w-full text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-again/10 border border-again/30 flex items-center justify-center mx-auto text-again">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="font-display text-xl font-bold text-ink">Something went wrong</h2>
          <p className="text-xs text-ink-muted leading-relaxed break-words">{message}</p>
        </div>
        <div className="flex items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-lg border border-line bg-surface hover:bg-bg-alt text-xs font-medium text-ink flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reload</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-90 flex items-center gap-1.5 transition-opacity"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Dashboard</span>
          </button>
        </div>
      </div>
    </div>
  )
}
