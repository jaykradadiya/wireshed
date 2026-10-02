import { useState } from 'react'
import { CheckIcon, CopyIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'

type Props = {
  value: string
  label?: string
  copiedLabel?: string
  title?: string
  size?: 'default' | 'xs' | 'sm' | 'lg' | 'icon' | 'icon-xs' | 'icon-sm' | 'icon-lg'
  className?: string
  showIcon?: boolean
}

export function CopyButton({
  value,
  label = 'Copy',
  copiedLabel = 'Copied!',
  title,
  size = 'xs',
  className,
  showIcon = true,
}: Props) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(value)
      } else if (typeof document !== 'undefined') {
        const ta = document.createElement('textarea')
        ta.value = value
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.focus()
        ta.select()
        document.execCommand('copy')
        document.body.removeChild(ta)
      }
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size={size}
      title={title}
      className={className}
      onClick={() => {
        void handleCopy()
      }}
    >
      {showIcon ? (
        copied ? (
          <CheckIcon className="size-3 text-emerald-600" />
        ) : (
          <CopyIcon className="size-3 text-muted-foreground" />
        )
      ) : null}
      <span>{copied ? copiedLabel : label}</span>
    </Button>
  )
}

