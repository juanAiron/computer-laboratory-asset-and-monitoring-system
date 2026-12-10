import { describe, expect, it } from 'vitest'
import {
  ASSET_CSV_COLUMNS,
  ASSET_CSV_SAMPLE_ROW,
  parseAssetCsv,
} from './assetCsvImport'

describe('parseAssetCsv', () => {
  it('parses quoted values, normalizes headers, and skips blank rows', () => {
    const records = parseAssetCsv(
      '\uFEFFAsset Name,Serial Number,Acquisition Date,Category ID,Comments\r\n' +
      '"Lab, desktop",SER-1,2025-08-16,2,"Needs ""inspection"""\r\n' +
      ',,,,\r\n',
    )

    expect(records).toEqual([
      {
        rowNumber: 2,
        payload: {
          name: 'Lab, desktop',
          serial_number: 'SER-1',
          acquisition_date: '2025-08-16',
          category_id: 2,
          comments: 'Needs "inspection"',
        },
      },
    ])
  })

  it('requires the required headers and values before importing', () => {
    expect(() => parseAssetCsv('name,serial_number\nDesktop,SER-1'))
      .toThrow('The CSV is missing required columns: acquisition_date.')

    expect(() => parseAssetCsv('name,serial_number,acquisition_date\nDesktop,,2025-08-16'))
      .toThrow('CSV row 2 is missing required values: serial_number.')
  })

  it('rejects unknown columns and malformed optional numeric values', () => {
    expect(() => parseAssetCsv('name,serial_number,acquisition_date,extra\nDesktop,SER-1,2025-08-16,value'))
      .toThrow('Unsupported CSV columns: extra.')

    expect(() => parseAssetCsv('name,serial_number,acquisition_date,category_id\nDesktop,SER-1,2025-08-16,abc'))
      .toThrow('CSV row 2: category_id must be a whole number.')
  })

  it('keeps the displayed sample row aligned with the downloadable template columns', () => {
    const records = parseAssetCsv(
      `${ASSET_CSV_COLUMNS.join(',')}\n${ASSET_CSV_SAMPLE_ROW}`,
    )

    expect(records[0].payload).toMatchObject({
      name: 'Lab Desktop',
      serial_number: 'SERIAL-EXAMPLE-001',
      acquisition_date: '2025-08-16',
      status: 'available',
      condition: 'working',
    })
  })
})
