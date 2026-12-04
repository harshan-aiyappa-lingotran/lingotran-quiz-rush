import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'framer-motion'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ErrorBoundary } from '@/components/Feedback'
import { AuthProvider } from '@/hooks/useAuth'
import { ThemeProvider } from '@/hooks/useTheme'
import { reloadOntoNewBuild } from '@/lib/staleBuild'
import App from './App'
import './index.css'

// Vite fires this when a code-split file (or one of its preloads) fails to
// load — typically a tab left open across a deploy. Reload onto the new build.
window.addEventListener('vite:preloadError', (event) => {
  if (reloadOntoNewBuild()) event.preventDefault()
})

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: false },
    mutations: { retry: 0 },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <BrowserRouter>
              <MotionConfig reducedMotion="user">
                <TooltipProvider>
                  <App />
                  <Toaster position="top-center" richColors />
                </TooltipProvider>
              </MotionConfig>
            </BrowserRouter>
          </AuthProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </ThemeProvider>
  </StrictMode>,
)
