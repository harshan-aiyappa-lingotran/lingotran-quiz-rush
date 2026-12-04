import { lazy, Suspense, type ComponentType } from 'react'
import { Route, Routes } from 'react-router'
import { RouteSkeleton } from '@/components/Skeletons'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { isSupabaseConfigured } from '@/data/supabase'
import { useNewVersionCheck } from '@/lib/newVersion'
import { isStaleBuildError, reloadOntoNewBuild } from '@/lib/staleBuild'
import LandingPage from '@/pages/LandingPage'
import NotFoundPage from '@/pages/NotFoundPage'

// Route-level code splitting keeps the player's first load small on mobile.
// If a deploy replaced the build while this tab was open, reload onto it
// (the loader stays on screen until the reload happens).
function page<T extends ComponentType<object>>(load: () => Promise<{ default: T }>) {
  return lazy(() =>
    load().catch((err: unknown) => {
      if (isStaleBuildError(err) && reloadOntoNewBuild()) return new Promise<never>(() => {})
      throw err
    }),
  )
}

const LoginPage = page(() => import('@/pages/LoginPage'))
const DashboardPage = page(() => import('@/pages/DashboardPage'))
const GamesPage = page(() => import('@/pages/GamesPage'))
const GameModePage = page(() => import('@/pages/GameModePage'))
const ContentPage = page(() => import('@/pages/ContentPage'))
const JoinPage = page(() => import('@/pages/JoinPage'))
const LobbyPage = page(() => import('@/pages/LobbyPage'))
const HostPage = page(() => import('@/pages/HostPage'))
const PlayPage = page(() => import('@/pages/PlayPage'))
const LeaderboardPage = page(() => import('@/pages/LeaderboardPage'))
const ResultsPage = page(() => import('@/pages/ResultsPage'))

export default function App() {
  useNewVersionCheck()
  return (
    <>
      {!isSupabaseConfigured && (
        <div className="bg-warning px-4 py-2 text-center text-sm font-semibold text-navy-950" role="alert">
          Setup needed: add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (see ENVIRONMENT_SETUP.md).
        </div>
      )}
      <Suspense fallback={<RouteSkeleton />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/join" element={<JoinPage />} />
          <Route path="/lobby/:sessionId" element={<LobbyPage />} />
          <Route path="/host/:sessionId" element={<HostPage />} />
          <Route path="/play/:sessionId" element={<PlayPage />} />
          <Route path="/leaderboard/:sessionId" element={<LeaderboardPage />} />
          <Route path="/results/:sessionId" element={<ResultsPage />} />
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/games" element={<GamesPage />} />
            <Route path="/games/:mode" element={<GameModePage />} />
            <Route path="/content" element={<ContentPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </>
  )
}
