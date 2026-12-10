const REQUIRED_COLUMNS = ['name', 'serial_number', 'acquisition_date']
const INTEGER_COLUMNS = new Set(['category_id', 'lab_room_id', 'station_id'])
const HEADER_ALIASES = {
  asset_name: 'name',
  tag_number: 'asset_tag',
  serial: 'serial_number',
  serial_no: 'serial_number',
}
export const ASSET_CSV_COLUMNS = [
  'asset_tag',
  'serial_number',
  'name',
  'brand_model',
  'motherboard',
  'video_card',
  'specs',
  'mac_address',
  'operating_system',
  'processor',
  'ram',
  'storage',
  'acquisition_date',
  'acquisition_cost',
  'last_audited_at',
  'assigned_department',
  'comments',
  'category_id',
  'lab_room_id',
  'station_id',
  'status',
  'condition',
]
export const ASSET_CSV_SAMPLE_ROW =
  'PC-EXAMPLE-001,SERIAL-EXAMPLE-001,Lab Desktop,Example Model,,,,00:11:22:33:44:55,Windows 11,Intel Core i5,16 GB,512 GB SSD,2025-08-16,75000,,IT Department,Example only,,,,available,working'
const ALLOWED_COLUMNS = new Set(ASSET_CSV_COLUMNS)

function normalizeHeader(header) {
  const normalized = header
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
  return HEADER_ALIASES[normalized] || normalized
}

function parseCsvRows(content) {
  const rows = []
  let row = []
  let cell = ''
  let quoted = false

  for (let index = 0; index < content.length; index += 1) {
    const character = content[index]

    if (quoted) {
      if (character === '"') {
        if (content[index + 1] === '"') {
          cell += '"'
          index += 1
        } else {
          quoted = false
        }
      } else {
        cell += character
      }
      continue
    }

    if (character === '"') {
      if (cell.length > 0) throw new Error('The CSV contains an unexpected quote.')
      quoted = true
    } else if (character === ',') {
      row.push(cell)
      cell = ''
    } else if (character === '\n' || character === '\r') {
      row.push(cell)
      if (row.some((value) => value.trim())) rows.push(row)
      row = []
      cell = ''
      if (character === '\r' && content[index + 1] === '\n') index += 1
    } else {
      cell += character
    }
  }

  if (quoted) throw new Error('The CSV contains an unclosed quoted field.')
  if (cell.length > 0 || row.length > 0) {
    row.push(cell)
    if (row.some((value) => value.trim())) rows.push(row)
  }

  return rows
}

export function parseAssetCsv(content) {
  const rows = parseCsvRows(content)
  if (rows.length < 2) {
    throw new Error('The CSV must include a header row and at least one asset.')
  }

  const headers = rows[0].map(normalizeHeader)
  if (headers.some((header) => !header)) {
    throw new Error('The CSV header row contains an empty column name.')
  }

  const duplicateHeaders = headers.filter(
    (header, index) => headers.indexOf(header) !== index,
  )
  if (duplicateHeaders.length > 0) {
    throw new Error(`The CSV contains duplicate columns: ${[...new Set(duplicateHeaders)].join(', ')}.`)
  }

  const unknownHeaders = headers.filter((header) => !ALLOWED_COLUMNS.has(header))
  if (unknownHeaders.length > 0) {
    throw new Error(`Unsupported CSV columns: ${unknownHeaders.join(', ')}.`)
  }

  const missingColumns = REQUIRED_COLUMNS.filter((column) => !headers.includes(column))
  if (missingColumns.length > 0) {
    throw new Error(`The CSV is missing required columns: ${missingColumns.join(', ')}.`)
  }

  const assets = []
  rows.slice(1).forEach((values, index) => {
    const rowNumber = index + 2
    if (values.length > headers.length && values.slice(headers.length).some((value) => value.trim())) {
      throw new Error(`CSV row ${rowNumber} contains more values than the header row.`)
    }

    const payload = {}
    headers.forEach((header, columnIndex) => {
      const value = (values[columnIndex] || '').trim()
      if (!value) return

      if (INTEGER_COLUMNS.has(header)) {
        if (!/^\d+$/.test(value)) {
          throw new Error(`CSV row ${rowNumber}: ${header} must be a whole number.`)
        }
        payload[header] = Number(value)
      } else if (header === 'acquisition_cost') {
        const cost = Number(value)
        if (!Number.isFinite(cost) || cost < 0) {
          throw new Error(`CSV row ${rowNumber}: acquisition_cost must be a non-negative number.`)
        }
        payload[header] = cost
      } else {
        payload[header] = value
      }
    })

    const missingValues = REQUIRED_COLUMNS.filter((column) => !payload[column])
    if (missingValues.length > 0) {
      throw new Error(`CSV row ${rowNumber} is missing required values: ${missingValues.join(', ')}.`)
    }

    assets.push({ rowNumber, payload })
  })

  if (assets.length === 0) {
    throw new Error('The CSV must include at least one asset.')
  }

  return assets
}
