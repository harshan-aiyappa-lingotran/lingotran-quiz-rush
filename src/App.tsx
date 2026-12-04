import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router'
import { PageLoader } from '@/components/Feedback'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { isSupabaseConfigured } from '@/data/supabase'
import LandingPage from '@/pages/LandingPage'
import NotFoundPage from '@/pages/NotFoundPage'

// Route-level code splitting keeps the player's first load small on mobile.
const LoginPage = lazy(() => import('@/pages/LoginPage'))
const DashboardPage = lazy(() => import('@/pages/DashboardPage'))
const GamesPage = lazy(() => import('@/pages/GamesPage'))
const GameModePage = lazy(() => import('@/pages/GameModePage'))
const ContentPage = lazy(() => import('@/pages/ContentPage'))
const JoinPage = lazy(() => import('@/pages/JoinPage'))
const LobbyPage = lazy(() => import('@/pages/LobbyPage'))
const HostPage = lazy(() => import('@/pages/HostPage'))
const PlayPage = lazy(() => import('@/pages/PlayPage'))
const LeaderboardPage = lazy(() => import('@/pages/LeaderboardPage'))
const ResultsPage = lazy(() => import('@/pages/ResultsPage'))

export default function App() {
  return (
    <>
      {!isSupabaseConfigured && (
        <div className="bg-warning px-4 py-2 text-center text-sm font-semibold text-navy-950" role="alert">
          Setup needed: add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (see ENVIRONMENT_SETUP.md).
        </div>
      )}
      <Suspense fallback={<PageLoader />}>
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
