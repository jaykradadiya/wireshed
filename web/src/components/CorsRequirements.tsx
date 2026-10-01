export function CorsRequirements() {
  return (
    <div className="mt-2 border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-900">
      <div className="font-semibold">Local forwarding tip</div>
      <p className="mt-1 mb-0 text-orange-800">
        Browser bridge calls <span className="font-mono">forward_to</span> with{' '}
        <span className="font-mono">fetch()</span>. Your local API must allow origin{' '}
        <span className="font-mono">http://localhost:5173</span> (CORS). Prefer{' '}
        <span className="font-mono">http://127.0.0.1:3000/…</span> for your app — not another
        WireShed URL unless you need chaining.
      </p>
    </div>
  )
}
