import { describe, expect, it } from 'vitest'
import { createInventoryCsv } from './inventoryExport'

describe('inventory CSV export', () => {
  it('exports inventory fields with grouped status and safe CSV cells', () => {
    const csv = createInventoryCsv(
      [{
        asset_tag: '=TAG',
        name: 'Desktop "One"',
        status: 'in_use',
        condition: 'good',
        category_id: 4,
        lab_room_id: 2,
      }],
      new Map([[4, 'Computers']]),
      new Map([[2, { code: 'D424-KC', name: 'Knowledge Center' }]]),
    )

    expect(csv).toContain('"Asset Tag","Name","Serial Number"')
    expect(csv).toContain('"\'=TAG","Desktop ""One"""')
    expect(csv).toContain('"Computers","deployed","working",""')
    expect(csv).toContain('"D424 (Knowledge Center)"')
  })
})
