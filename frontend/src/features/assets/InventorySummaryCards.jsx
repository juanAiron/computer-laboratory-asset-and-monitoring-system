export function InventorySummaryCards({ label, cards, loading, error }) {
  return (
    <section aria-label={label} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
    </section>
  )
}
