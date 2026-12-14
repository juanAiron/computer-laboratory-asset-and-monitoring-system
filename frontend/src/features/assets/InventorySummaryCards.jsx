import { Download } from 'lucide-react'

export function InventorySummaryCards({ label, cards, loading, error, onExport }) {
  return (
    <section aria-label={label} className="flex items-center gap-3">
      <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ label: cardLabel, value }) => (
          <article key={cardLabel} className="rounded-xl border border-palm-leaf/20 bg-white px-4 py-3.5 shadow-sm">
            <div>
              <p className="text-xl font-bold leading-tight text-evergreen">
                {loading || error ? '—' : value}
              </p>
              <p className="mt-0.5 text-xs text-hunter-green">{cardLabel}</p>
            </div>
          </article>
        ))}
      </div>
      {onExport && (
        <button
          type="button"
          aria-label="Export hardware inventory"
          title="Export hardware inventory"
          disabled={loading || error}
          onClick={onExport}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-hunter-green text-white hover:bg-evergreen disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="h-5 w-5" aria-hidden="true" />
        </button>
      )}
    </section>
  )
}
