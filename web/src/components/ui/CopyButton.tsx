import { useState } from 'react'
import { Button } from '@/components/ui/button'

type Props = {
  value: string
  label?: string
}

export function CopyButton({ value, label = 'Copy' }: Props) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1200)
    } catch {
      setCopied(false)
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="xs"
      onClick={() => {
        void handleCopy()
      }}
    >
      {copied ? 'Copied' : label}
    </Button>
  )
}
