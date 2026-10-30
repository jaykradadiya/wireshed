import { useEffect, useState } from 'react'
import { PlusIcon, TrashIcon } from 'lucide-react'
import { useIPRules } from '../../hooks/useIPRules'
import { isValidCIDR } from '../../lib/endpointControls'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

type DraftRule = { cidr: string; action: 'allow' | 'block' }

type Props = {
  endpointId: string
}

export function IPRulesEditor({ endpointId }: Props) {
  const { rules, replace, isLoading } = useIPRules(endpointId)
  const [draft, setDraft] = useState<DraftRule[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setDraft(rules.map((r) => ({ cidr: r.cidr, action: r.action })))
  }, [rules])

  function addRow() {
    setDraft((prev) => [...prev, { cidr: '', action: 'allow' }])
  }

  function removeRow(index: number) {
    setDraft((prev) => prev.filter((_, i) => i !== index))
  }

  async function handleSave() {
    setError(null)
    for (const rule of draft) {
      if (!isValidCIDR(rule.cidr)) {
        setError(`Invalid CIDR: ${rule.cidr || '(empty)'}`)
        return
      }
    }
    setBusy(true)
    try {
      await replace(draft.map((r) => ({ cidr: r.cidr.trim(), action: r.action })))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save IP rules')
    } finally {
      setBusy(false)
    }
  }

  return (
    <FieldGroup>
      <FieldDescription>
        Allow or block source IPs by CIDR. Saved separately from the endpoint form.
      </FieldDescription>
      {isLoading && draft.length === 0 ? (
        <p className="text-xs text-muted-foreground">Loading rules…</p>
      ) : null}
      {draft.map((rule, index) => (
        <div key={index} className="flex items-end gap-2">
          <Field className="flex-1">
            <FieldLabel>CIDR</FieldLabel>
            <Input
              className="font-mono text-xs"
              value={rule.cidr}
              placeholder="10.0.0.0/8"
              spellCheck={false}
              autoComplete="off"
              aria-label={`CIDR pattern for rule ${index + 1}`}
              onChange={(e) => {
                const value = e.target.value
                setDraft((prev) => prev.map((r, i) => (i === index ? { ...r, cidr: value } : r)))
              }}
            />
          </Field>
          <Field className="w-28">
            <FieldLabel>Action</FieldLabel>
            <Select
              value={rule.action}
              onValueChange={(val) => {
                if (val !== 'allow' && val !== 'block') return
                setDraft((prev) => prev.map((r, i) => (i === index ? { ...r, action: val } : r)))
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="allow">Allow</SelectItem>
                <SelectItem value="block">Block</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Remove rule ${index + 1}`}
            onClick={() => removeRow(index)}
          >
            <TrashIcon className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      ))}
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={addRow} className="gap-1">
          <PlusIcon className="size-3.5" aria-hidden="true" /> Add rule
        </Button>
        <Button type="button" size="sm" onClick={() => void handleSave()} disabled={busy}>
          {busy ? 'Saving…' : 'Save rules'}
        </Button>
      </div>
      {error ? <p className="m-0 text-xs text-destructive">{error}</p> : null}
    </FieldGroup>
  )
}
