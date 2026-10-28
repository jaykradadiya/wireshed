import type { ReactNode } from 'react'

export function highlightJson(value: unknown, indent = 0, prefix = 'r'): ReactNode[] {
  const pad = '  '.repeat(indent)
  const nodes: ReactNode[] = []

  if (value === null) {
    nodes.push(
      <span key={`${prefix}-null`} className="text-orange-600 dark:text-orange-400">
        null
      </span>,
    )
    return nodes
  }

  if (typeof value === 'boolean') {
    nodes.push(
      <span key={`${prefix}-bool`} className="text-orange-600 dark:text-orange-400">
        {String(value)}
      </span>,
    )
    return nodes
  }

  if (typeof value === 'number') {
    nodes.push(
      <span key={`${prefix}-num`} className="text-blue-600 dark:text-blue-400">
        {String(value)}
      </span>,
    )
    return nodes
  }

  if (typeof value === 'string') {
    nodes.push(
      <span key={`${prefix}-str`} className="text-emerald-600 dark:text-emerald-400">
        {JSON.stringify(value)}
      </span>,
    )
    return nodes
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      nodes.push(<span key={`${prefix}-arr`}>[]</span>)
      return nodes
    }
    nodes.push(<span key={`${prefix}-ao`}>{'[\n'}</span>)
    value.forEach((entry, i) => {
      nodes.push(
        <span key={`${prefix}-ai-${i}`}>
          {pad}{'  '}
          {highlightJson(entry, indent + 1, `${prefix}-${i}`)}
          {i < value.length - 1 ? ',\n' : '\n'}
        </span>,
      )
    })
    nodes.push(
      <span key={`${prefix}-ac`}>
        {pad}
        {']'}
      </span>,
    )
    return nodes
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
    if (entries.length === 0) {
      nodes.push(<span key={`${prefix}-obj`}>{'{}'}</span>)
      return nodes
    }
    nodes.push(<span key={`${prefix}-oo`}>{'{\n'}</span>)
    entries.forEach(([key, val], i) => {
      nodes.push(
        <span key={`${prefix}-ok-${key}-${i}`}>
          {pad}{'  '}
          <span className="text-sky-700 dark:text-sky-300 font-medium">{JSON.stringify(key)}</span>
          {': '}
          {highlightJson(val, indent + 1, `${prefix}-${key}-${i}`)}
          {i < entries.length - 1 ? ',\n' : '\n'}
        </span>,
      )
    })
    nodes.push(
      <span key={`${prefix}-oc`}>
        {pad}
        {'}'}
      </span>,
    )
    return nodes
  }

  nodes.push(<span key={`${prefix}-unk`}>{String(value)}</span>)
  return nodes
}

export function tryHighlightJson(raw: string): ReactNode[] | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    return highlightJson(parsed)
  } catch {
    return null
  }
}
