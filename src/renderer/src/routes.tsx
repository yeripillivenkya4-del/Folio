import React, { Suspense, lazy } from 'react'
import { createHashRouter } from 'react-router-dom'
import { App } from './App'
import { RouteErrorBoundary } from './components/RouteErrorBoundary'

function lazyNamed<T extends Record<string, React.ComponentType<any>>, K extends keyof T>(
  loader: () => Promise<T>,
  exportName: K
): React.LazyExoticComponent<T[K]> {
  return lazy(() => loader().then((mod) => ({ default: mod[exportName] })))
}

const Dashboard = lazyNamed(() => import('./pages/Dashboard'), 'Dashboard')
const DailyWords = lazyNamed(() => import('./pages/DailyWords'), 'DailyWords')
const Review = lazyNamed(() => import('./pages/Review'), 'Review')
const Quiz = lazyNamed(() => import('./pages/Quiz'), 'Quiz')
const Stories = lazyNamed(() => import('./pages/Stories'), 'Stories')
const Packs = lazyNamed(() => import('./pages/Packs'), 'Packs')
const Chapters = lazyNamed(() => import('./pages/Chapters'), 'Chapters')
const WordLibrary = lazyNamed(() => import('./pages/WordLibrary'), 'WordLibrary')
const Stats = lazyNamed(() => import('./pages/Stats'), 'Stats')
const Achievements = lazyNamed(() => import('./pages/Achievements'), 'Achievements')
const Settings = lazyNamed(() => import('./pages/Settings'), 'Settings')
const GrammarLab = lazyNamed(() => import('./pages/GrammarLab'), 'GrammarLab')
const AiTutor = lazyNamed(() => import('./pages/AiTutor'), 'AiTutor')
const ReadingLab = lazyNamed(() => import('./pages/ReadingLab'), 'ReadingLab')
const FloatingWidget = lazyNamed(() => import('./pages/FloatingWidget'), 'FloatingWidget')
const QuickCapture = lazyNamed(() => import('./pages/QuickCapture'), 'QuickCapture')
const VisualStudio = lazyNamed(() => import('./pages/VisualStudio'), 'VisualStudio')
const PodcastLab = lazyNamed(() => import('./pages/PodcastLab'), 'PodcastLab')

const PageFallback: React.FC = () => (
  <div className="flex items-center justify-center h-full min-h-[240px] text-ink-muted text-xs font-mono">
    <div className="w-5 h-5 border-2 border-ink/30 border-t-ink rounded-full animate-spin mr-2.5" />
    Loading...
  </div>
)

const withSuspense = (node: React.ReactNode) => (
  <Suspense fallback={<PageFallback />}>{node}</Suspense>
)

export const router = createHashRouter([
  {
    path: '/widget',
    element: withSuspense(<FloatingWidget />)
  },
  {
    path: '/capture',
    element: withSuspense(<QuickCapture />)
  },
  {
    path: '/',
    element: <App />,
    errorElement: <RouteErrorBoundary />,
    children: [
      { index: true, element: withSuspense(<Dashboard />), errorElement: <RouteErrorBoundary /> },
      { path: 'daily', element: withSuspense(<DailyWords />), errorElement: <RouteErrorBoundary /> },
      { path: 'review', element: withSuspense(<Review />), errorElement: <RouteErrorBoundary /> },
      { path: 'quiz', element: withSuspense(<Quiz />), errorElement: <RouteErrorBoundary /> },
      { path: 'tutor', element: withSuspense(<AiTutor />), errorElement: <RouteErrorBoundary /> },
      { path: 'grammar', element: withSuspense(<GrammarLab />), errorElement: <RouteErrorBoundary /> },
      { path: 'reader', element: withSuspense(<ReadingLab />), errorElement: <RouteErrorBoundary /> },
      { path: 'visual-studio', element: withSuspense(<VisualStudio />), errorElement: <RouteErrorBoundary /> },
      { path: 'podcast', element: withSuspense(<PodcastLab />), errorElement: <RouteErrorBoundary /> },
      { path: 'stories', element: withSuspense(<Stories />), errorElement: <RouteErrorBoundary /> },
      { path: 'packs', element: withSuspense(<Packs />), errorElement: <RouteErrorBoundary /> },
      { path: 'chapters', element: withSuspense(<Chapters />), errorElement: <RouteErrorBoundary /> },
      { path: 'library', element: withSuspense(<WordLibrary />), errorElement: <RouteErrorBoundary /> },
      { path: 'stats', element: withSuspense(<Stats />), errorElement: <RouteErrorBoundary /> },
      { path: 'achievements', element: withSuspense(<Achievements />), errorElement: <RouteErrorBoundary /> },
      { path: 'settings', element: withSuspense(<Settings />), errorElement: <RouteErrorBoundary /> }
    ]
  }
])
