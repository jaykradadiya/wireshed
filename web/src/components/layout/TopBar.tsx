import type { Endpoint } from '../../types'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'

type Props = {
  endpoints: readonly Endpoint[]
  activeId: string | null
  onSelect: (id: string) => void
  onEdit: () => void
  onNew: () => void
  onDelete: () => void
  onSettings: () => void
}

export function TopBar({
  endpoints,
  activeId,
  onSelect,
  onEdit,
  onNew,
  onDelete,
  onSettings,
}: Props) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border bg-card px-4">
      <div className="shrink-0 text-sm font-semibold tracking-tight text-foreground">WireShed</div>
      <Separator orientation="vertical" className="h-5" />
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Switch
        </span>
        <Select
          value={activeId ?? undefined}
          onValueChange={(value) => {
            if (value) onSelect(value)
          }}
          disabled={endpoints.length === 0}
        >
          <SelectTrigger size="sm" className="min-w-0 max-w-xs flex-1 font-mono">
            <SelectValue placeholder="No endpoints" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {endpoints.map((ep) => (
                <SelectItem key={ep.id} value={ep.id} className="font-mono text-xs">
                  {ep.name} · /h/{ep.slug}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button type="button" variant="outline" size="sm" onClick={onEdit} disabled={!activeId}>
          Edit
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onNew}>
          New
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={onDelete}
          disabled={!activeId}
        >
          Delete
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onSettings}>
          Settings
        </Button>
      </div>
    </header>
  )
}
