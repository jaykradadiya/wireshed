import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { byteSize, formatBytes } from '../../lib/bytes'
import { tryHighlightJson } from '../../lib/jsonHighlight'
import { JsonTreeViewer } from './JsonTreeViewer'
import { CopyButton } from '../ui/CopyButton'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

type ViewMode = 'tree' | 'raw'

type Props = {
  title: string
  rawBody: string
}

function tryParseJson(raw: string): unknown | undefined {
  if (!raw.trim()) return undefined
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return undefined
  }
}

export function JsonBodyPanel({ title, rawBody }: Props) {
  const parsed = useMemo(() => tryParseJson(rawBody), [rawBody])
  const isJson = parsed !== undefined
  const [mode, setMode] = useState<ViewMode>(isJson ? 'tree' : 'raw')
  const [search, setSearch] = useState('')
  const [showFormatted, setShowFormatted] = useState(false)

  useEffect(() => {
    setShowFormatted(false)
    setSearch('')
    setMode(tryParseJson(rawBody) !== undefined ? 'tree' : 'raw')
  }, [rawBody])

  const formattedText = useMemo(() => {
    if (!isJson || parsed === undefined) return null
    return JSON.stringify(parsed, null, 2)
  }, [isJson, parsed])

  const displayRaw = showFormatted && formattedText !== null ? formattedText : rawBody
  const sizeLabel = formatBytes(byteSize(rawBody))
  const highlightedFormatted = useMemo(() => {
    if (!showFormatted || !formattedText) return null
    return tryHighlightJson(formattedText)
  }, [showFormatted, formattedText])

  function handleModeChange(next: string) {
    if (next !== 'tree' && next !== 'raw') return
    if (next === 'tree' && !isJson) {
      toast.error('Body is not valid JSON')
      return
    }
    setMode(next)
  }

  function handleFormatJson() {
    if (!isJson || formattedText === null) {
      toast.error('Cannot format — body is not valid JSON')
      return
    }
    setShowFormatted(true)
    toast.success('Showing formatted JSON')
  }

  function handleShowOriginal() {
    setShowFormatted(false)
    toast.success('Showing original received body')
  }

  async function handleCopyData() {
    try {
      await navigator.clipboard.writeText(displayRaw)
      toast.success('Copied body')
    } catch {
      toast.error('Copy failed')
    }
  }

  return (
    <section className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div className="flex items-center gap-2">
          <h3 className="m-0 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {title}
          </h3>
          <Badge variant="outline" className="rounded-md font-mono text-[10px]">
            {isJson ? 'JSON' : 'TEXT'}
          </Badge>
          <span className="font-mono text-[11px] text-muted-foreground">{sizeLabel}</span>
          {showFormatted ? (
            <Badge variant="secondary" className="rounded-md text-[10px]">
              Formatted
            </Badge>
          ) : null}
        </div>
        <CopyButton value={rawBody} />
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
        <ToggleGroup
          type="single"
          size="sm"
          variant="outline"
          value={mode}
          onValueChange={handleModeChange}
        >
          <ToggleGroupItem value="tree" disabled={!isJson} className="px-2.5 text-xs">
            Tree
          </ToggleGroupItem>
          <ToggleGroupItem value="raw" className="px-2.5 text-xs">
            Raw
          </ToggleGroupItem>
        </ToggleGroup>

        {mode === 'tree' ? (
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search keys or values…"
            className="h-7 max-w-xs flex-1 text-xs"
          />
        ) : (
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {showFormatted ? (
              <Button type="button" variant="outline" size="xs" onClick={handleShowOriginal}>
                Show original
              </Button>
            ) : (
              <Button type="button" variant="outline" size="xs" onClick={handleFormatJson}>
                Format JSON
              </Button>
            )}
            <Button type="button" variant="outline" size="xs" onClick={() => void handleCopyData()}>
              Copy Data
            </Button>
          </div>
        )}
      </div>

      <div className="min-h-[8rem]">
        {!rawBody ? (
          <p className="m-0 px-3 py-4 text-sm text-muted-foreground">No body.</p>
        ) : mode === 'tree' && parsed !== undefined ? (
          <JsonTreeViewer value={parsed} search={search} />
        ) : showFormatted && highlightedFormatted ? (
          <pre className="m-0 overflow-x-auto whitespace-pre p-3 font-mono text-xs text-foreground">
            {highlightedFormatted}
          </pre>
        ) : (
          <pre className="m-0 overflow-x-auto whitespace-pre-wrap break-all p-3 font-mono text-xs text-foreground">
            {displayRaw}
          </pre>
        )}
      </div>
    </section>
  )
}
