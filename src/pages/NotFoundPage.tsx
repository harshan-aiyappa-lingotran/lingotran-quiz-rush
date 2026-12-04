import { motion } from 'framer-motion'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { PublicLayout } from '@/layouts/PublicLayout'
import { usePageTitle } from '@/hooks/usePageTitle'

export default function NotFoundPage() {
  usePageTitle('Page not found')
  return (
    <PublicLayout className="items-center justify-center gap-6 py-20 text-center">
      <motion.p
        initial={{ scale: 0.5, rotate: -10, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 200, damping: 12 }}
        className="text-electric text-8xl font-black md:text-9xl"
      >
        404
      </motion.p>
      <h1 className="text-2xl font-bold">This page took a wrong turn.</h1>
      <div className="flex gap-3">
        <Button asChild>
          <Link to="/join">Join a game</Link>
        </Button>
        <Button asChild variant="secondary">
          <Link to="/">Home</Link>
        </Button>
      </div>
    </PublicLayout>
  )
}
