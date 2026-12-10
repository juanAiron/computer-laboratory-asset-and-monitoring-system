import { DropdownSelect } from '../../components/ui/DropdownSelect'
import { StatusSelect } from '../../components/ui/StatusSelect'
import { INVENTORY_STATUS_OPTIONS } from './inventoryFormatters'

export function InventorySelect({
  onChange,
  ...selectProps
}) {
  return <DropdownSelect {...selectProps} onValueChange={onChange} />
}

const INVENTORY_STATUS_DOT_CLASSES = {
  available: 'bg-emerald-700',
  deployed: 'bg-orange-500',
  unavailable: 'bg-red-600',
}

export function InventoryStatusSelect(props) {
  return (
    <StatusSelect
      {...props}
      options={INVENTORY_STATUS_OPTIONS}
      statusDotClasses={INVENTORY_STATUS_DOT_CLASSES}
      ariaLabel={props.ariaLabel || 'Inventory status'}
      requiredMessage={props.requiredMessage || 'Select a status before continuing.'}
    />
  )
}
