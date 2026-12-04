export function InventorySummaryCards({ label, cards, loading, error }) {
  return (
    <section aria-label={label} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(({ label: cardLabel, value, detail }) => (
        <article key={cardLabel} className="rounded-xl border border-palm-leaf/30 bg-white p-4 shadow-sm">
          <div>
            <p className="text-sm font-medium text-hunter-green">{cardLabel}</p>
            <p className="mt-2 text-2xl font-bold text-evergreen">
              {loading || error ? '—' : value}
            </p>
          </div>
          <p className="mt-2 text-xs text-hunter-green">{detail}</p>
        </article>
      ))}
    </section>
  )
}
