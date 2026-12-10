import { useRef } from 'react'
import { Download, Import, X } from 'lucide-react'
import { ASSET_CSV_COLUMNS, ASSET_CSV_SAMPLE_ROW } from './assetCsvImport'

function downloadCsvTemplate() {
  const content = `${ASSET_CSV_COLUMNS.join(',')}\r\n${ASSET_CSV_COLUMNS.map(() => '').join(',')}\r\n`
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'hardware-assets-template.csv'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function AssetCsvImportModal({
  error,
  importing,
  message,
  onClose,
  onFileSelected,
  popupPresence = false,
}) {
  const fileInputRef = useRef(null)

  const selectFile = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onFileSelected(file)
  }

  return (
    <div
      data-popup-presence={popupPresence ? 'exiting' : undefined}
      aria-hidden={popupPresence || undefined}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-evergreen/50 p-4"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="asset-csv-import-title"
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-palm-leaf/30 bg-white p-5 shadow-2xl md:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 id="asset-csv-import-title" className="text-lg font-bold text-evergreen">
              Import hardware assets
            </h2>
            <p className="mt-1 text-sm text-hunter-green">
              Use a CSV file with one asset per row. Required columns are name, serial_number, and acquisition_date.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            disabled={importing}
            onClick={onClose}
            className="rounded-lg p-2 text-hunter-green hover:bg-palm-leaf/10 disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <h3 className="mb-1 text-sm font-semibold text-evergreen">CSV column order</h3>
            <p className="mb-2 text-xs text-hunter-green">
              Keep these headers in the first row. Optional columns may be left blank.
              Dates use YYYY-MM-DD; category_id and lab_room_id use numeric IDs.
            </p>
            <div className="overflow-x-auto rounded-lg border border-palm-leaf/30 bg-cornsilk/40 p-3">
              <code className="block min-w-max text-xs leading-6 text-evergreen">
                {ASSET_CSV_COLUMNS.join(', ')}
              </code>
            </div>
          </div>

          <div>
            <h3 className="mb-1 text-sm font-semibold text-evergreen">Example row</h3>
            <div className="overflow-x-auto rounded-lg border border-palm-leaf/30 bg-cornsilk/40 p-3">
              <pre className="min-w-max whitespace-pre-wrap break-all text-xs leading-6 text-evergreen">
                {ASSET_CSV_SAMPLE_ROW}
              </pre>
            </div>
            <p className="mt-1 text-xs text-hunter-green">
              The downloaded template contains the column headers and a blank row. Fill it with your first asset, then add one asset per row.
            </p>
          </div>

          {message && (
            <p role="status" className="rounded-lg bg-lime-cream/60 p-3 text-sm text-evergreen">
              {message}
            </p>
          )}
          {error && (
            <p role="alert" className="whitespace-pre-line rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
              {error}
            </p>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          onChange={selectFile}
          className="sr-only"
        />
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={downloadCsvTemplate}
            className="inline-flex items-center gap-2 rounded-lg border border-hunter-green px-4 py-2 text-sm font-semibold text-hunter-green hover:bg-lime-cream"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download template
          </button>
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-hunter-green px-4 py-2 text-sm font-semibold text-white hover:bg-evergreen disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Import className="h-4 w-4" aria-hidden="true" />
            {importing ? 'Importing…' : 'Choose CSV file'}
          </button>
        </div>
      </section>
    </div>
  )
}
