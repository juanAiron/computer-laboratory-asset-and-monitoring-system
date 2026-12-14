import {
  formatAcquisitionCost,
  formatInventoryDate,
  formatLabRoomName,
  getInventoryCondition,
  getInventoryStatus,
} from './inventoryFormatters'

function escapeCsvCell(value) {
  const text = String(value ?? '')
  const safeText = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text
  return `"${safeText.replaceAll('"', '""')}"`
}

export function createInventoryCsv(assets, categoryNames, labRooms) {
  const rows = [
    [
      'Asset Tag',
      'Name',
      'Serial Number',
      'Brand / Model',
      'MAC Address',
      'Operating System',
      'Processor',
      'Motherboard',
      'Video Card',
      'RAM',
      'Storage',
      'Category',
      'Status',
      'Condition',
      'Department',
      'Lab Deployment',
      'Acquisition Date',
      'Acquisition Cost',
      'Last Physical Check',
      'Comments',
    ],
    ...assets.map((asset) => [
      asset.asset_tag || '',
      asset.name || '',
      asset.serial_number || '',
      asset.brand_model || '',
      asset.mac_address || '',
      asset.operating_system || '',
      asset.processor || '',
      asset.motherboard || '',
      asset.video_card || '',
      asset.ram || '',
      asset.storage || '',
      categoryNames.get(asset.category_id) || '',
      getInventoryStatus(asset.status),
      getInventoryCondition(asset.condition).replaceAll('_', ' '),
      asset.assigned_department || '',
      formatLabRoomName(labRooms.get(asset.lab_room_id)),
      formatInventoryDate(asset.acquisition_date),
      formatAcquisitionCost(asset.acquisition_cost),
      formatInventoryDate(asset.last_audited_at),
      asset.comments || '',
    ]),
  ]

  return `\uFEFF${rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n')}`
}
