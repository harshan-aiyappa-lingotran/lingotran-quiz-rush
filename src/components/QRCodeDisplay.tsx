import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { motion } from 'framer-motion'
import { Check, Link2 } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { lingotranWordmarkPurple } from './BrandLogo'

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
      color: { dark: '#1b1145', light: '#ffffff' },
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
      className={cn('flex flex-col items-center gap-3 rounded-3xl bg-white p-4 text-navy-950 shadow-2xl shadow-violet/20', className)}
    >
      <div className="grid place-items-center" style={{ width: size, height: size }}>
        {dataUrl ? (
          <img src={dataUrl} alt="QR code to join the game" width={size} height={size} />
        ) : (
          <div className="size-full animate-pulse rounded-xl bg-slate-200" />
        )}
      </div>
      <p className="text-center text-sm font-semibold">Scan to join</p>
      <button
        type="button"
        onClick={copyLink}
        className="flex max-w-full items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
      >
        {copied ? <Check className="size-3.5" /> : <Link2 className="size-3.5" />}
        <span className="truncate">{url.replace(/^https?:\/\//, '')}</span>
      </button>
      <img src={lingotranWordmarkPurple} alt="Lingotran" className="h-5 w-auto opacity-90" />
    </motion.div>
  )
}
