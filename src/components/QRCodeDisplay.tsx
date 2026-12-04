import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { motion } from 'framer-motion'
import { Check, Link2 } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { QuizRushMark } from './BrandLogo'

/**
 * White, printable join card: QR code + short link, Lingotran branded.
 * Generated locally with the `qrcode` library (no external service).
 */
export function QRCodeDisplay({ url, size = 220, className }: { url: string; size?: number; className?: string }) {
  const [dataUrl, setDataUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let cancelled = false
    QRCode.toDataURL(url, {
      width: size * 2,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#410099', light: '#ffffff' }, // Lingotran brand purple — ~12:1 contrast, scans reliably
    })
      .then((d) => !cancelled && setDataUrl(d))
      .catch(() => !cancelled && setDataUrl(null))
    return () => {
      cancelled = true
    }
  }, [url, size])

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      toast.success('Join link copied')
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error('Could not copy link')
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9, rotate: -2 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 220, damping: 20 }}
      className={cn('flex flex-col items-center gap-3 rounded-3xl border border-lingotran-100 bg-white p-4 text-navy-950 shadow-sm', className)}
    >
      <div className="grid place-items-center" style={{ width: size, height: size }}>
        {dataUrl ? (
          <img src={dataUrl} alt="QR code to join the game" width={size} height={size} />
        ) : (
          <div className="size-full animate-pulse rounded-xl bg-lingotran-100" />
        )}
      </div>
      <p className="text-center text-sm font-semibold">Scan to join</p>
      <button
        type="button"
        onClick={copyLink}
        className="flex max-w-full items-center gap-1.5 rounded-full bg-lingotran-50 px-3 py-1 text-xs font-medium text-lingotran-900 ring-1 ring-lingotran-100 hover:bg-lingotran-100"
      >
        {copied ? <Check className="size-3.5" /> : <Link2 className="size-3.5" />}
        <span className="truncate">{url.replace(/^https?:\/\//, '')}</span>
      </button>
      <QuizRushMark size="sm" tone="light" />
    </motion.div>
  )
}
