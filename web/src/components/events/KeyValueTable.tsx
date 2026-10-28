import type { ReactNode } from 'react'
import { CopyButton } from '../ui/CopyButton'

export type KeyValueRow = {
  label: string
  value: ReactNode
  copyValue?: string
}

type Props = {
  title: string
  rows: readonly KeyValueRow[]
  trailing?: ReactNode
  emptyText?: string
}

export function KeyValueTable({ title, rows, trailing, emptyText = 'No data.' }: Props) {
  return (
    <section className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <h3 className="m-0 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {title}
        </h3>
        {trailing}
      </div>
      {rows.length === 0 ? (
        <p className="m-0 px-3 py-4 text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <dl className="m-0">
          {rows.map((row) => (
            <div
              key={row.label}
              className="grid grid-cols-[minmax(7rem,9rem)_1fr_auto] items-start gap-2 border-b border-border/70 px-3 py-1.5 last:border-b-0"
            >
              <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                {row.label}
              </dt>
              <dd className="m-0 min-w-0 break-all font-mono text-xs text-foreground">{row.value}</dd>
              {row.copyValue ? (
                <CopyButton
                  value={row.copyValue}
                  label="Copy"
                  title={`Copy ${row.label}`}
                />
              ) : (
                <span />
              )}
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}

type HeadersProps = {
  title: string
  headers: Record<string, string>
}

export function HeadersTable({ title, headers }: HeadersProps) {
  const entries = Object.entries(headers)
  return (
    <KeyValueTable
      title={`${title}${entries.length ? ` · ${entries.length}` : ''}`}
      trailing={
        entries.length > 0 ? (
          <CopyButton value={JSON.stringify(headers, null, 2)} label="Copy all" />
        ) : undefined
      }
      rows={entries.map(([key, value]) => ({
        label: key,
        value,
        copyValue: value,
      }))}
      emptyText="No headers."
    />
  )
}
