import { useEffect, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { DatePicker } from '../../components/ui/DatePicker'
import { InventorySelect, InventoryStatusSelect } from './InventorySelect'
import { isSupportedAssetImage, MAX_ASSET_IMAGE_BYTES } from './assetImageUpload'
import {
  getInventoryCondition,
  getInventoryStatus,
  getStoredAssetStatus,
  formatLabDeploymentName,
  getInventoryCategoryExamples,
  INVENTORY_CONDITION_OPTIONS,
} from './inventoryFormatters'
import { MAC_ADDRESS_PATTERN } from '../../utils/validation'

const EMPTY_FORM = {
  asset_tag: '',
  serial_number: '',
  name: '',
  brand_model: '',
  motherboard: '',
  video_card: '',
  mac_address: '',
  operating_system: '',
  processor: '',
  ram: '',
  storage: '',
  acquisition_date: '',
  last_audited_at: '',
  assigned_department: '',
  comments: '',
  category_id: '',
  lab_room_id: '',
  status: 'available',
  condition: 'working',
  reason: '',
}

const MAX_TEXT_LENGTH = 50
const MAX_NOTES_LENGTH = 50

const TECHNICAL_SPEC_FIELDS = [
  'brand_model',
  'mac_address',
  'operating_system',
  'processor',
  'motherboard',
  'video_card',
  'ram',
  'storage',
]

const CATEGORY_SPECIFICATION_FIELDS = {
  Computers: TECHNICAL_SPEC_FIELDS,
  'Monitors & Displays': ['brand_model'],
  Peripherals: ['brand_model'],
  Networking: ['brand_model', 'mac_address', 'operating_system', 'processor', 'ram', 'storage'],
  'Audio/Visual': ['brand_model', 'mac_address', 'operating_system'],
  'Components & Parts': ['brand_model', 'processor', 'motherboard', 'video_card', 'ram', 'storage'],
  'Cables & Adapters': ['brand_model'],
}

function nullableText(value) {
  return value.trim() || null
}

function nullableNumber(value) {
  return value === '' ? null : Number(value)
}

function normalizeIdentifier(value) {
  return value?.trim().toLowerCase() || ''
}

export function AssetFormModal({
  asset,
  activeAssets = [],
  categories,
  labs,
  mode,
  saving,
  onClose,
  onSubmit,
  popupPresence = false,
}) {
  const [imageFile, setImageFile] = useState(null)
  const [imageError, setImageError] = useState('')
  const [imagePreview, setImagePreview] = useState('')
  const [form, setForm] = useState({
    ...EMPTY_FORM,
    ...asset,
    asset_tag: asset?.asset_tag || '',
    serial_number: asset?.serial_number || '',
    brand_model: asset?.brand_model || '',
    motherboard: asset?.motherboard || '',
    video_card: asset?.video_card || '',
    mac_address: asset?.mac_address || '',
    operating_system: asset?.operating_system || '',
    processor: asset?.processor || '',
    ram: asset?.ram || '',
    storage: asset?.storage || '',
    acquisition_date: asset?.acquisition_date || '',
    last_audited_at: asset?.last_audited_at?.slice(0, 10) || '',
    assigned_department: asset?.assigned_department || '',
    comments: asset?.comments || '',
    category_id: asset?.category_id == null ? '' : String(asset.category_id),
    lab_room_id: asset?.lab_room_id == null ? '' : String(asset.lab_room_id),
    status: getInventoryStatus(asset?.status),
    condition: getInventoryCondition(asset?.condition),
  })
  const selectedCategory = categories.find((category) => String(category.id) === form.category_id)
  const applicableSpecificationFields = CATEGORY_SPECIFICATION_FIELDS[selectedCategory?.name]
  const isSpecificationFieldDisabled = (field) => (
    mode === 'create'
    && applicableSpecificationFields
    && !applicableSpecificationFields.includes(field)
  )

  useEffect(() => {
    if (!imageFile) {
      setImagePreview('')
      return undefined
    }

    const previewUrl = URL.createObjectURL(imageFile)
    setImagePreview(previewUrl)
    return () => URL.revokeObjectURL(previewUrl)
  }, [imageFile])

  const duplicateIdentifiers = mode === 'create'
    ? [
      ['asset_tag', 'Tag Number', form.asset_tag],
      ['name', 'Asset name', form.name],
      ['serial_number', 'Serial Number', form.serial_number],
      ['mac_address', 'MAC address', form.mac_address],
    ].filter(([field, , value]) => {
      const normalizedValue = normalizeIdentifier(value)
      return normalizedValue && activeAssets.some(
        (activeAsset) => normalizeIdentifier(activeAsset[field]) === normalizedValue,
      )
    }).map(([, label]) => label)
    : []

  const change = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  const changeCategory = (categoryId) => {
    const categoryName = categories.find((category) => String(category.id) === categoryId)?.name
    const applicableFields = CATEGORY_SPECIFICATION_FIELDS[categoryName]
    setForm((current) => ({
      ...current,
      category_id: categoryId,
      ...(mode === 'create' && applicableFields
        ? Object.fromEntries(
          TECHNICAL_SPEC_FIELDS
            .filter((field) => !applicableFields.includes(field))
            .map((field) => [field, '']),
        )
        : {}),
    }))
  }

  const submit = (event) => {
    event.preventDefault()
    if (duplicateIdentifiers.length > 0) return
    const values = {
      ...(mode === 'create' ? { asset_tag: nullableText(form.asset_tag)?.toUpperCase() || null } : {}),
      serial_number: nullableText(form.serial_number),
      name: form.name.trim(),
      brand_model: nullableText(form.brand_model),
      motherboard: nullableText(form.motherboard),
      video_card: nullableText(form.video_card),
      mac_address: nullableText(form.mac_address),
      operating_system: nullableText(form.operating_system),
      processor: nullableText(form.processor),
      ram: nullableText(form.ram),
      storage: nullableText(form.storage),
      acquisition_date: form.acquisition_date || null,
      ...(mode !== 'create' && {
        last_audited_at: form.last_audited_at
          ? `${form.last_audited_at}T00:00:00Z`
          : null,
      }),
      assigned_department: nullableText(form.assigned_department),
      comments: nullableText(form.comments),
      category_id: nullableNumber(form.category_id),
      lab_room_id: nullableNumber(form.lab_room_id),
      status: getStoredAssetStatus(form.status, asset?.status),
      condition: form.condition,
    }
    const changes = mode === 'create'
      ? values
      : Object.fromEntries(
        Object.entries(values).filter(([key, value]) => {
          const existing = key === 'last_audited_at'
            ? (asset[key]?.slice(0, 10) || null)
            : (asset[key] == null ? null : asset[key])
          return value !== existing
        }),
      )
    if (mode !== 'create' && Object.keys(changes).length === 0) return
    onSubmit(changes, form.reason.trim(), imageFile)
  }

  const selectImage = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!isSupportedAssetImage(file)) {
      setImageFile(null)
      setImageError(`Choose a JPG, PNG, or WebP image up to ${MAX_ASSET_IMAGE_BYTES / 1024 / 1024} MB.`)
      return
    }
    setImageError('')
    setImageFile(file)
  }

  const inputClass =
    'mt-1 w-full rounded-lg border border-palm-leaf/40 bg-white px-3 py-2 text-sm font-normal text-evergreen disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-400'
  const selectClass = inputClass.replace('mt-1 ', '')
  const labelClass = 'block text-xs font-semibold text-evergreen'

  return (
    <div
      data-popup-presence={popupPresence ? 'exiting' : undefined}
      aria-hidden={popupPresence || undefined}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-evergreen/50 p-4 md:left-[var(--app-sidebar-width)]"
    >
      <form
        onSubmit={submit}
        className="max-h-[90vh] w-full max-w-7xl overflow-y-auto rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-evergreen">
              {mode === 'create' ? 'Add hardware asset' : mode === 'request' ? 'Request inventory change' : 'Edit inventory item'}
            </h2>
            <p className="mt-1 text-sm text-hunter-green">
              {asset ? `${asset.asset_tag || 'No tag assigned'} · ${asset.name}` : 'Register a new hardware item'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-hunter-green hover:bg-palm-leaf/10">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:items-stretch">
          <section className="min-w-0 rounded-xl border border-gray-200 bg-gray-50 p-4 lg:h-full">
            <h3 className="mb-3 border-b border-palm-leaf/20 pb-2 text-sm font-bold text-evergreen">Basic Information</h3>
            <div className="mb-4">
              <input
                id="asset-image-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={selectImage}
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => document.getElementById('asset-image-upload')?.click()}
                className="flex h-48 w-full items-center justify-center overflow-hidden rounded-lg border border-dashed border-gray-300 bg-white text-hunter-green hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-hunter-green"
              >
                {imagePreview ? (
                  <img src={imagePreview} alt="Inventory image preview" className="h-full w-full object-contain" />
                ) : (
                  <span className="flex flex-col items-center gap-2 text-sm">
                    <ImagePlus className="h-8 w-8" />
                    Choose inventory image
                  </span>
                )}
              </button>
              {imageFile && <p className="mt-1 truncate text-xs text-hunter-green">{imageFile.name}</p>}
              {imageError && <p role="alert" className="mt-1 text-xs text-red-700">{imageError}</p>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {mode === 'create' && (
                <label className={labelClass}>
                  Tag Number
                  <input name="asset_tag" value={form.asset_tag} onChange={change} maxLength={MAX_TEXT_LENGTH} className={inputClass} />
                </label>
              )}
              <label className={labelClass}>
                Asset name
                <input name="name" value={form.name} onChange={change} pattern=".*\S.*" maxLength={MAX_TEXT_LENGTH} required title="Enter an asset name (up to 50 characters)." className={inputClass} />
              </label>
              <label className={labelClass}>
                Serial Number
                <input name="serial_number" value={form.serial_number} onChange={change} maxLength={MAX_TEXT_LENGTH} required={mode === 'create'} className={inputClass} />
              </label>
              <label className={labelClass}>
                MAC Address
                <input
                  name="mac_address"
                  value={form.mac_address}
                  onChange={change}
                  maxLength={17}
                  pattern={MAC_ADDRESS_PATTERN.source}
                  title="Use AA:BB:CC:DD:EE:FF, AA-BB-CC-DD-EE-FF, or 12 plain hexadecimal digits."
                  disabled={isSpecificationFieldDisabled('mac_address')}
                  className={inputClass}
                />
              </label>
              <label className={labelClass}>
                Category
                <InventorySelect
                  name="category_id"
                  value={form.category_id}
                  onChange={changeCategory}
                  className={selectClass}
                  wrapperClassName="mt-1"
                  menuMinWidth={320}
                >
                  <option value="">No category</option>
                  {categories.map((category) => (
                    <option
                      key={category.id}
                      value={category.id}
                      data-description={getInventoryCategoryExamples(category.name)}
                    >
                      {category.name}
                    </option>
                  ))}
                </InventorySelect>
              </label>
              <label className={labelClass}>
                Acquisition date
                <DatePicker
                  id="asset-acquisition-date"
                  label="Acquisition date"
                  name="acquisition_date"
                  value={form.acquisition_date}
                  onValueChange={(value) =>
                    setForm((current) => ({ ...current, acquisition_date: value }))
                  }
                  required={mode === 'create'}
                  className={inputClass}
                />
              </label>
            </div>
          </section>

          <section className="min-w-0 rounded-xl border border-gray-200 bg-gray-50 p-4 lg:h-full">
            <h3 className="mb-3 border-b border-palm-leaf/20 pb-2 text-sm font-bold text-evergreen">Specifications</h3>
            <div className="grid gap-4">
              <label className={labelClass}>
                Brand / Model
                <input name="brand_model" value={form.brand_model} onChange={change} maxLength={MAX_TEXT_LENGTH} disabled={isSpecificationFieldDisabled('brand_model')} className={inputClass} />
              </label>
              <label className={labelClass}>
                Processor
                <input name="processor" value={form.processor} onChange={change} maxLength={MAX_TEXT_LENGTH} disabled={isSpecificationFieldDisabled('processor')} className={inputClass} />
              </label>
              <label className={labelClass}>
                Motherboard
                <input name="motherboard" value={form.motherboard} onChange={change} maxLength={MAX_TEXT_LENGTH} disabled={isSpecificationFieldDisabled('motherboard')} className={inputClass} />
              </label>
              <label className={labelClass}>
                Video Card
                <input name="video_card" value={form.video_card} onChange={change} maxLength={MAX_TEXT_LENGTH} disabled={isSpecificationFieldDisabled('video_card')} className={inputClass} />
              </label>
              <label className={labelClass}>
                Storage
                <input name="storage" value={form.storage} onChange={change} maxLength={MAX_TEXT_LENGTH} disabled={isSpecificationFieldDisabled('storage')} className={inputClass} />
              </label>
              <label className={labelClass}>
                Operating System
                <input name="operating_system" value={form.operating_system} onChange={change} maxLength={MAX_TEXT_LENGTH} disabled={isSpecificationFieldDisabled('operating_system')} className={inputClass} />
              </label>
              <label className={labelClass}>
                RAM
                <input name="ram" value={form.ram} onChange={change} maxLength={MAX_TEXT_LENGTH} disabled={isSpecificationFieldDisabled('ram')} className={inputClass} />
              </label>
            </div>
          </section>

          <section className="min-w-0 rounded-xl border border-gray-200 bg-gray-50 p-4 lg:h-full">
            <h3 className="mb-3 border-b border-palm-leaf/20 pb-2 text-sm font-bold text-evergreen">Assignment &amp; Status</h3>
            <div className="grid gap-4">
              <label className={labelClass}>
                Department
                <input name="assigned_department" value={form.assigned_department} onChange={change} maxLength={MAX_TEXT_LENGTH} className={inputClass} />
              </label>
              <label className={labelClass}>
                Lab Deployment
                <InventorySelect
                  name="lab_room_id"
                  value={form.lab_room_id}
                  onChange={(value) =>
                    setForm((current) => ({ ...current, lab_room_id: value }))
                  }
                  className={selectClass}
                  wrapperClassName="mt-1"
                >
                  <option value="">No lab deployment</option>
                  {labs.map((lab) => (
                    <option key={lab.id} value={lab.id}>{formatLabDeploymentName(lab)}</option>
                  ))}
                </InventorySelect>
              </label>
              <label className={labelClass}>
                Status
                <InventoryStatusSelect
                  value={form.status}
                  required
                  onValueChange={(value) => setForm((current) => ({ ...current, status: value }))}
                  className={selectClass}
                  wrapperClassName="mt-1"
                />
              </label>
              <label className={labelClass}>
                Condition
                <InventorySelect
                  name="condition"
                  value={form.condition}
                  onChange={(value) =>
                    setForm((current) => ({ ...current, condition: value }))
                  }
                  className={selectClass}
                  wrapperClassName="mt-1"
                >
                  {INVENTORY_CONDITION_OPTIONS.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </InventorySelect>
              </label>
              {mode !== 'create' && (
                <label className={labelClass}>
                  Last Physical Check
                  <DatePicker
                    id="asset-last-audited-date"
                    label="Last Physical Check"
                    name="last_audited_at"
                    value={form.last_audited_at}
                    onValueChange={(value) =>
                      setForm((current) => ({ ...current, last_audited_at: value }))
                    }
                    className={inputClass}
                  />
                </label>
              )}
              <label className={labelClass}>
                Comments / Remarks
                <textarea name="comments" value={form.comments} onChange={change} maxLength={MAX_NOTES_LENGTH} rows={3} className={inputClass} />
              </label>
              {mode === 'request' && (
                <label className={labelClass}>
                  Reason for the requested change
                  <textarea name="reason" value={form.reason} onChange={change} maxLength={MAX_NOTES_LENGTH} rows={3} required className={inputClass} />
                </label>
              )}
            </div>
          </section>
          {duplicateIdentifiers.length > 0 && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 lg:col-span-3">
              These details already exist in active inventory: {duplicateIdentifiers.join(', ')}.
            </p>
          )}
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-palm-leaf/40 px-4 py-2 text-sm font-semibold text-evergreen">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || duplicateIdentifiers.length > 0 || (mode === 'request' && !form.reason.trim())}
            className="rounded-lg bg-hunter-green px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? 'Saving…' : mode === 'request' ? 'Send for approval' : mode === 'create' ? 'Add item' : 'Save changes'}
          </button>
        </div>
      </form>
    </div>
  )
}