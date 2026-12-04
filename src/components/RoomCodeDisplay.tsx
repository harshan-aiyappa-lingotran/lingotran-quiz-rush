import { useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Copy } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

export function RoomCodeDisplay({ pin, size = 'lg', className }: { pin: string; size?: 'md' | 'lg' | 'xl'; className?: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pin)
      setCopied(true)
      toast.success('PIN copied')
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error('Could not copy')
    }
  }
  // Sized so all six tiles fit: small phones, the single-column tablet layout, and the
  // lobby's left column on wide screens (LobbyPage). Checked in tests/e2e/controls.spec.ts.
  const text = {
    md: 'text-3xl',
    lg: 'text-4xl min-[400px]:text-5xl md:text-6xl',
    xl: 'text-3xl min-[360px]:text-4xl min-[400px]:text-5xl sm:text-6xl md:text-7xl lg:text-5xl xl:text-6xl 2xl:text-7xl',
  }[size]
  return (
    <div className={cn('flex flex-col items-center gap-2', className)}>
      <span className="text-xs font-semibold tracking-[0.3em] text-muted-foreground uppercase">Game PIN</span>
      <button
        type="button"
        onClick={copy}
        className="group flex items-center gap-1.5 rounded-2xl focus-visible:ring-2"
        aria-label={`Game PIN ${pin.split('').join(' ')}. Click to copy.`}
      >
        {pin.split('').map((ch, i) => (
          <motion.span
            key={`${i}-${ch}`}
            initial={{ rotateX: 90, opacity: 0 }}
            animate={{ rotateX: 0, opacity: 1 }}
            transition={{ delay: i * 0.07, type: 'spring', stiffness: 300, damping: 20 }}
            className={cn(
              'glass grid place-items-center rounded-xl px-2 py-1 font-mono font-black tabular-nums min-[400px]:px-2.5 md:px-3',
              text,
              i === 2 && 'mr-2 md:mr-3',
            )}
          >
            {ch}
          </motion.span>
        ))}
        <span className="ml-1 text-muted-foreground transition group-hover:text-foreground">
          {copied ? <Check className="size-5 text-success" /> : <Copy className="size-5" />}
        </span>
      </button>
    </div>
  )
}
