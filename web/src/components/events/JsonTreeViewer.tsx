import { useMemo, useState, type ReactNode } from 'react'
import { ChevronDownIcon, ChevronRightIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

type Props = {
  value: unknown
  search?: string
}

function typeLabel(value: unknown): string {
  if (value === null) return 'NULL'
  if (typeof value === 'boolean') return 'BOOL'
  if (typeof value === 'number') return 'NUMBER'
  if (typeof value === 'string') return 'STRING'
  if (Array.isArray(value)) return 'ARRAY'
  if (typeof value === 'object') return 'OBJECT'
  return 'UNKNOWN'
}

function matchesSearch(search: string, key: string | null, value: unknown): boolean {
  if (!search.trim()) return false
  const q = search.trim().toLowerCase()
  if (key && key.toLowerCase().includes(q)) return true
  if (value === null) return 'null'.includes(q)
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value).toLowerCase().includes(q)
  }
  return false
}

function subtreeMatches(search: string, key: string | null, value: unknown): boolean {
  if (!search.trim()) return false
  if (matchesSearch(search, key, value)) return true
  if (Array.isArray(value)) {
    return value.some((entry, i) => subtreeMatches(search, String(i), entry))
  }
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).some(([k, v]) =>
      subtreeMatches(search, k, v),
    )
  }
  return false
}

function highlightText(text: string, search: string): ReactNode {
  if (!search.trim()) return text
  const q = search.trim()
  const lower = text.toLowerCase()
  const idx = lower.indexOf(q.toLowerCase())
  if (idx < 0) return text
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded-sm bg-amber-200 px-0.5 text-foreground">{text.slice(idx, idx + q.length)}</mark>
      {text.slice(idx + q.length)}
    </>
  )
}

function PrimitiveValue({ value, search }: { value: unknown; search: string }) {
  if (value === null) {
    return <span className="text-orange-600 dark:text-orange-400">null</span>
  }
  if (typeof value === 'boolean') {
    return <span className="text-violet-600 dark:text-violet-400">{String(value)}</span>
  }
  if (typeof value === 'number') {
    return <span className="text-orange-600 dark:text-orange-400">{String(value)}</span>
  }
  if (typeof value === 'string') {
    return (
      <span className="text-emerald-600 dark:text-emerald-400">
        &quot;{highlightText(value, search)}&quot;
      </span>
    )
  }
  return <span>{String(value)}</span>
}

function TreeNode({
  nodeKey,
  value,
  depth,
  search,
  defaultOpen,
}: {
  nodeKey: string | null
  value: unknown
  depth: number
  search: string
  defaultOpen: boolean
}) {
  const isContainer = value !== null && typeof value === 'object'
  const forceOpen = Boolean(search.trim() && subtreeMatches(search, nodeKey, value))
  const [open, setOpen] = useState(defaultOpen || depth < 2)
  const expanded = forceOpen || open
  const hit = matchesSearch(search, nodeKey, value)

  const summary = useMemo(() => {
    if (Array.isArray(value)) {
      return `[ Array · ${value.length} ${value.length === 1 ? 'item' : 'items'} ]`
    }
    if (value && typeof value === 'object') {
      const n = Object.keys(value as Record<string, unknown>).length
      return `{ Object · ${n} ${n === 1 ? 'key' : 'keys'} }`
    }
    return null
  }, [value])

  const pad = depth * 14

  if (!isContainer) {
    return (
      <div
        className={cn('flex flex-wrap items-baseline gap-2 py-0.5 font-mono text-xs', hit && 'bg-amber-50')}
        style={{ paddingLeft: pad }}
      >
        {nodeKey !== null ? (
          <span className="text-foreground">
            {highlightText(nodeKey, search)}
            <span className="text-muted-foreground">:</span>
          </span>
        ) : null}
        <PrimitiveValue value={value} search={search} />
        <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          {typeLabel(value)}
        </span>
      </div>
    )
  }

  const entries = Array.isArray(value)
    ? value.map((entry, i) => [String(i), entry] as const)
    : Object.entries(value as Record<string, unknown>)

  return (
    <div>
      <button
        type="button"
        className={cn(
          'flex w-full items-center gap-1 py-0.5 text-left font-mono text-xs hover:bg-muted/50',
          hit && 'bg-amber-50',
        )}
        style={{ paddingLeft: pad }}
        onClick={() => setOpen((v) => !v)}
      >
        {expanded ? (
          <ChevronDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRightIcon className="size-3.5 shrink-0 text-muted-foreground" />
        )}
        {nodeKey !== null ? (
          <span className="text-foreground">
            {highlightText(nodeKey, search)}
            <span className="text-muted-foreground">:</span>
          </span>
        ) : null}
        <span className="text-muted-foreground">{summary}</span>
        <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          {typeLabel(value)}
        </span>
      </button>
      {expanded
        ? entries.map(([k, v]) => (
            <TreeNode
              key={`${depth}-${k}`}
              nodeKey={k}
              value={v}
              depth={depth + 1}
              search={search}
              defaultOpen={depth < 1}
            />
          ))
        : null}
    </div>
  )
}

export function JsonTreeViewer({ value, search = '' }: Props) {
  return (
    <div className="p-3">
      <TreeNode nodeKey={null} value={value} depth={0} search={search} defaultOpen />
    </div>
  )
}
