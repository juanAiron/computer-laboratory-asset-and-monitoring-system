import { describe, expect, it } from 'vitest'
import {
  getInventoryCondition,
  getInventoryStatus,
  getStoredAssetStatus,
  formatLabDeploymentName,
  formatInventoryCategoryOption,
  getInventoryCategoryExamples,
  formatLabRoomName,
} from './inventoryFormatters'

describe('inventory display status mapping', () => {
  it('groups the existing operational states into the inventory status labels', () => {
    expect(getInventoryStatus('available')).toBe('available')
    expect(getInventoryStatus('in_use')).toBe('deployed')
    expect(getInventoryStatus('borrowed')).toBe('deployed')
    expect(getInventoryStatus('under_repair')).toBe('unavailable')
    expect(getInventoryStatus('retired')).toBe('unavailable')
  })

  it('preserves borrowed and retired state when saving grouped status values', () => {
    expect(getStoredAssetStatus('deployed', 'borrowed')).toBe('borrowed')
    expect(getStoredAssetStatus('unavailable', 'retired')).toBe('retired')
    expect(getStoredAssetStatus('deployed', 'available')).toBe('in_use')
    expect(getStoredAssetStatus('unavailable', 'available')).toBe('under_repair')
  })

  it('shows legacy good and fair conditions as working', () => {
    expect(getInventoryCondition('good')).toBe('working')
    expect(getInventoryCondition('fair')).toBe('working')
    expect(getInventoryCondition('for_warranty')).toBe('for_warranty')
  })

  it('displays the full lab name instead of a room-code suffix', () => {
    expect(formatLabRoomName({ code: 'D424-KC', name: 'Knowledge Center' }))
      .toBe('D424 (Knowledge Center)')
    expect(formatLabRoomName({ code: 'D522', name: 'D522' })).toBe('D522')
  })

  it('formats lab deployment options with the room name in parentheses', () => {
    expect(formatLabDeploymentName({ code: 'D424-KC', name: 'Knowledge Center' }))
      .toBe('D424 (Knowledge Center)')
    expect(formatLabDeploymentName({ code: 'D522', name: 'D522' })).toBe('D522')
  })

  it('shows examples in category options without changing custom category names', () => {
    const categories = [
      ['Computers', 'Desktop Computer, System Unit, Laptop'],
      ['Monitors & Displays', 'Monitors, Display Screens'],
      ['Peripherals', 'Keyboard, Mouse, Webcams, Docking Stations'],
      ['Networking', 'Routers, Switches, Access Points'],
      ['Audio/Visual', 'Speakers, Headsets, Projectors, Microphones'],
      ['Components & Parts', 'RAM, SSDs, Power Supplies, Replacement Parts'],
      ['Cables & Adapters', 'HDMI, Ethernet, Power Cords'],
    ]

    categories.forEach(([name, examples]) => {
      expect(formatInventoryCategoryOption({ name })).toBe(`${name} (e.g., ${examples})`)
      expect(getInventoryCategoryExamples(name)).toBe(examples)
    })
    expect(formatInventoryCategoryOption({ name: 'Custom Category' })).toBe('Custom Category')
    expect(getInventoryCategoryExamples('Custom Category')).toBeUndefined()
  })
})
