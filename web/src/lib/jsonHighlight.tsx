import type { ReactNode } from 'react'

export function highlightJson(value: unknown, indent = 0): ReactNode[] {
  const pad = '  '.repeat(indent)
  const nodes: ReactNode[] = []

  if (value === null) {
    nodes.push(
      <span key={`${indent}-null`} className="text-orange-700">
        null
      </span>,
    )
    return nodes
  }

  if (typeof value === 'boolean') {
    nodes.push(
      <span key={`${indent}-bool`} className="text-orange-700">
        {String(value)}
      </span>,
    )
    return nodes
  }

  if (typeof value === 'number') {
    nodes.push(
      <span key={`${indent}-num`} className="text-blue-700">
        {String(value)}
      </span>,
    )
    return nodes
  }

  if (typeof value === 'string') {
    nodes.push(
      <span key={`${indent}-str`} className="text-emerald-700">
        {JSON.stringify(value)}
      </span>,
    )
    return nodes
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      nodes.push(<span key={`${indent}-arr`}>[]</span>)
      return nodes
    }
    nodes.push(<span key={`${indent}-ao`}>{'[\n'}</span>)
    value.forEach((entry, i) => {
      nodes.push(
        <span key={`${indent}-ai-${i}`}>
          {pad}{'  '}
          {highlightJson(entry, indent + 1)}
          {i < value.length - 1 ? ',\n' : '\n'}
        </span>,
      )
    })
    nodes.push(
      <span key={`${indent}-ac`}>
        {pad}
        {']'}
      </span>,
    )
    return nodes
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
    if (entries.length === 0) {
      nodes.push(<span key={`${indent}-obj`}>{'{}'}</span>)
      return nodes
    }
    nodes.push(<span key={`${indent}-oo`}>{'{\n'}</span>)
    entries.forEach(([key, val], i) => {
      nodes.push(
        <span key={`${indent}-ok-${key}`}>
          {pad}{'  '}
          <span className="text-sky-800">{JSON.stringify(key)}</span>
          {': '}
          {highlightJson(val, indent + 1)}
          {i < entries.length - 1 ? ',\n' : '\n'}
        </span>,
      )
    })
    nodes.push(
      <span key={`${indent}-oc`}>
        {pad}
        {'}'}
      </span>,
    )
    return nodes
  }

  nodes.push(<span key={`${indent}-unk`}>{String(value)}</span>)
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
