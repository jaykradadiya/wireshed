export type NavId = 'endpoints' | 'events' | 'tunnels' | 'settings'

type NavItem = {
  id: NavId
  label: string
}

const NAV_ITEMS: readonly NavItem[] = [
  { id: 'endpoints', label: 'Endpoints' },
  { id: 'events', label: 'Live Events' },
  { id: 'tunnels', label: 'Tunnels' },
  { id: 'settings', label: 'Settings' },
]

type Props = {
  activeNav: NavId
  onNavChange: (nav: NavId) => void
}

export function Sidebar({ activeNav, onNavChange }: Props) {
  return (
    <aside className="flex w-52 shrink-0 flex-col border-r border-zinc-200 bg-white">
      <div className="border-b border-zinc-200 px-3 py-3">
        <div className="text-sm font-semibold tracking-tight text-zinc-900">WireShed</div>
        <div className="mt-0.5 font-mono text-[11px] text-zinc-500">webhook console</div>
      </div>
      <nav className="flex flex-col gap-0.5 p-2">
        {NAV_ITEMS.map((item) => {
          const active = item.id === activeNav
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavChange(item.id)}
              className={`border-l-2 px-2.5 py-1.5 text-left text-sm ${
                active
                  ? 'border-zinc-900 bg-zinc-100 font-medium text-zinc-900'
                  : 'border-transparent text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900'
              }`}
            >
              {item.label}
            </button>
          )
        })}
      </nav>
    </aside>
  )
}
