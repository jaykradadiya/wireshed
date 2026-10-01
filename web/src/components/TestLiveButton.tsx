type Props = {
  onClick: () => void
  disabled?: boolean
}

export function TestLiveButton({ onClick, disabled }: Props) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--bg)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
    >
      Send Test
    </button>
  )
}
