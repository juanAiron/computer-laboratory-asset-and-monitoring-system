import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Archive,
  Cable,
  Cpu,
  Headphones,
  ImagePlus,
  Keyboard,
  Laptop,
  Monitor,
  Network,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import api from '../../api/client'
import { DatePicker } from '../../components/ui/DatePicker'
import { DropdownSelect } from '../../components/ui/DropdownSelect'
import { PopupPresence } from '../../components/ui/PopupPresence'
import { ToastFeedback } from '../../components/ui/ToastFeedback'
import { MAC_ADDRESS_PATTERN } from '../../utils/validation'
import { useAuth } from '../../hooks/useAuth'
import { hasAdminAccess, ROLES } from '../../utils/roles'
import { AssetFormModal } from './AssetFormModal'
import { AssetCsvImportModal } from './AssetCsvImportModal'
import { parseAssetCsv } from './assetCsvImport'
import { ConfirmationModal } from './ConfirmationModal'
import { InventorySelect, InventoryStatusSelect } from './InventorySelect'
import {
  isSupportedAssetImage,
  MAX_ASSET_IMAGE_BYTES,
  uploadAssetImage,
} from './assetImageUpload'
import { InventorySummaryCards } from './InventorySummaryCards'
import { createInventoryCsv } from './inventoryExport'
import {
  formatAcquisitionCost,
  formatLabDeploymentName,
  formatLabRoomName,
  getInventoryCategoryExamples,
  formatInventoryDate,
  getInventoryCondition,
  getInventoryStatus,
  getStoredAssetStatus,
  INVENTORY_CONDITION_OPTIONS,
} from './inventoryFormatters'
import { SoftwareAssetsTab } from './SoftwareAssetsTab'
import { InventoryAuditTab } from '../counts/InventoryAuditTab'

function getErrorMessage(error, fallback) {
  return error.response?.data?.detail || fallback
}

function isAssetEditLockConflict(error) {
  return error.response?.status === 409
    && /currently editing this item|edit lock/i.test(error.response?.data?.detail || '')
}

function displayStatus(value) {
  return getInventoryStatus(value)
}

function displayCondition(value) {
  const condition = getInventoryCondition(value)
  return INVENTORY_CONDITION_OPTIONS.find((option) => option.value === condition)?.label
    || condition.replaceAll('_', ' ')
}

function matchesDateRange(value, from, to) {
  if (!from && !to) return true
  const date = value?.slice(0, 10)
  return Boolean(date) && (!from || date >= from) && (!to || date <= to)
}

function displayField(field, value) {
  if (value === null) return '—'
  if (field === 'status') return displayStatus(value)
  if (field === 'condition') return displayCondition(value)
  if (field === 'acquisition_cost') return formatAcquisitionCost(value)
  if (field === 'acquisition_date' || field === 'last_audited_at') return formatInventoryDate(value)
  if (typeof value === 'string') return value.replaceAll('_', ' ')
  return String(value)
}

function displayAssetField(field, value, categoryNames, labRooms) {
  if (field === 'category_id') return categoryNames.get(value) || '—'
  if (field === 'lab_room_id') {
    const lab = labRooms.get(value)
    return formatLabRoomName(lab)
  }
  if (['acquisition_cost', 'acquisition_date', 'condition', 'last_audited_at', 'status'].includes(field)) {
    return displayField(field, value ?? null)
  }
  return value || '—'
}

function createAssetDraft(asset) {
  return {
    asset_tag: asset.asset_tag || '',
    name: asset.name || '',
    serial_number: asset.serial_number || '',
    brand_model: asset.brand_model || '',
    motherboard: asset.motherboard || '',
    video_card: asset.video_card || '',
    mac_address: asset.mac_address || '',
    operating_system: asset.operating_system || '',
    processor: asset.processor || '',
    ram: asset.ram || '',
    storage: asset.storage || '',
    acquisition_date: asset.acquisition_date || '',
    last_audited_at: asset.last_audited_at?.slice(0, 10) || '',
    assigned_department: asset.assigned_department || '',
    comments: asset.comments || '',
    category_id: asset.category_id == null ? '' : String(asset.category_id),
    lab_room_id: asset.lab_room_id == null ? '' : String(asset.lab_room_id),
    status: getInventoryStatus(asset.status),
    condition: getInventoryCondition(asset.condition),
  }
}

function nullableText(value) {
  return value.trim() || null
}

function nullableNumber(value) {
  return value === '' ? null : Number(value)
}

const INLINE_EDIT_SECTIONS = [
  {
    title: 'Basic Information',
    fields: [
      ['Asset name', 'name', 'text'],
      ['Serial Number', 'serial_number', 'text'],
      ['Tag Number', 'asset_tag', 'text'],
      ['Category', 'category_id', 'select'],
      ['Acquisition Date', 'acquisition_date', 'date'],
    ],
  },
  {
    title: 'Specifications',
    fields: [
      ['Brand / Model', 'brand_model', 'text'],
      ['MAC Address', 'mac_address', 'text'],
      ['Operating System', 'operating_system', 'text'],
      ['Processor', 'processor', 'text'],
      ['Motherboard', 'motherboard', 'text'],
      ['Video Card', 'video_card', 'text'],
      ['RAM', 'ram', 'text'],
      ['Storage', 'storage', 'text'],
    ],
  },
  {
    title: 'Assignment & Status',
    fields: [
      ['Status', 'status', 'select'],
      ['Condition', 'condition', 'select'],
      ['Department', 'assigned_department', 'text'],
      ['Lab Deployment', 'lab_room_id', 'select'],
      ['Last Physical Check', 'last_audited_at', 'date'],
      ['Comments / Remarks', 'comments', 'textarea'],
    ],
  },
]

const INVENTORY_CATEGORY_ICONS = {
  Computers: Laptop,
  'Monitors & Displays': Monitor,
  Peripherals: Keyboard,
  Networking: Network,
  'Audio/Visual': Headphones,
  'Components & Parts': Cpu,
  'Cables & Adapters': Cable,
}
const UNCATEGORIZED_FILTER = '__uncategorized__'

export function AssetsListPage() {
  const { user } = useAuth()
  const isSuperAdmin = hasAdminAccess(user)
  const isCustodian = user?.role === ROLES.CUSTODIAN
  const canManageInventory = isSuperAdmin || isCustodian
  const canRunAudits = isSuperAdmin || isCustodian
  const [assets, setAssets] = useState([])
  const [categories, setCategories] = useState([])
  const [labs, setLabs] = useState([])
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('')
  const [conditionFilter, setConditionFilter] = useState('')
  const [acquisitionDateFrom, setAcquisitionDateFrom] = useState('')
  const [acquisitionDateTo, setAcquisitionDateTo] = useState('')
  const [lastPhysicalCheckFrom, setLastPhysicalCheckFrom] = useState('')
  const [lastPhysicalCheckTo, setLastPhysicalCheckTo] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [labDeploymentFilter, setLabDeploymentFilter] = useState('')
  const [showMoreFilters, setShowMoreFilters] = useState(false)
  const moreFiltersRef = useRef(null)
  const [assetTypeTab, setAssetTypeTab] = useState('hardware')
  const [assetDrafts, setAssetDrafts] = useState({})
  const [viewingAssetId, setViewingAssetId] = useState(null)
  const [viewingAssetImage, setViewingAssetImage] = useState(null)
  const [deletingAsset, setDeletingAsset] = useState(null)
  const [archivingAsset, setArchivingAsset] = useState(null)
  const [savingAssetId, setSavingAssetId] = useState(null)
  const [creatingAsset, setCreatingAsset] = useState(false)
  const [importingAssets, setImportingAssets] = useState(false)
  const [assetCsvImportOpen, setAssetCsvImportOpen] = useState(false)
  const [assetCsvImportError, setAssetCsvImportError] = useState('')
  const [assetCsvImportMessage, setAssetCsvImportMessage] = useState('')
  const [assetEditLock, setAssetEditLock] = useState(null)
  const lockRequestVersionRef = useRef(0)
  const assetEditLockRef = useRef(null)
  assetEditLockRef.current = assetEditLock

  const releaseAssetEditLock = useCallback(async (assetId, token) => {
    try {
      await api.delete(`/assets/${assetId}/edit-lock`, {
        headers: { 'X-Asset-Edit-Lock-Token': token },
      })
    } catch (releaseError) {
      setError(getErrorMessage(releaseError, 'Unable to release the edit lock. It will expire automatically.'))
    }
  }, [])

  const closeAssetEditor = useCallback(async () => {
    lockRequestVersionRef.current += 1
    setViewingAssetId(null)
    const activeLock = assetEditLock
    setAssetEditLock(null)
    if (activeLock?.token) {
      await releaseAssetEditLock(activeLock.assetId, activeLock.token)
    }
  }, [assetEditLock, releaseAssetEditLock])

  useEffect(() => {
    if (!notice) return undefined
    const timeout = window.setTimeout(() => setNotice(''), 5000)
    return () => window.clearTimeout(timeout)
  }, [notice])

  const loadInventory = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const requestCall = isSuperAdmin
        ? api.get('/assets/edit-requests', { params: { status_filter: 'pending' } })
        : Promise.resolve({ data: [] })
      const [assetResult, categoryResult, requestResult, labResult] = await Promise.all([
        api.get('/assets'),
        api.get('/assets/categories'),
        requestCall,
        api.get('/labs'),
      ])
      setAssets(assetResult.data)
      setCategories(categoryResult.data)
      setLabs(labResult.data)
      setRequests(requestResult.data)
    } catch (loadError) {
      setError(getErrorMessage(loadError, 'Unable to load the inventory.'))
    } finally {
      setLoading(false)
    }
  }, [isSuperAdmin])

  const openAsset = async (asset) => {
    const requestVersion = ++lockRequestVersionRef.current
    const previousLock = assetEditLock?.assetId === asset.id ? assetEditLock : null
    setViewingAssetId(asset.id)
    setError('')
    if (!canManageInventory) {
      setAssetEditLock(null)
      return
    }

    setAssetEditLock({ assetId: asset.id, status: 'acquiring' })
    let lockToken = previousLock?.token || null
    try {
      let acquired = false
      if (lockToken) {
        try {
          await api.post(
            `/assets/${asset.id}/edit-lock/heartbeat`,
            {},
            { headers: { 'X-Asset-Edit-Lock-Token': lockToken } },
          )
          acquired = true
        } catch (heartbeatError) {
          if (heartbeatError.response?.status !== 409) throw heartbeatError
          lockToken = null
        }
      }
      if (!acquired) {
        const { data: lockResult } = await api.post(`/assets/${asset.id}/edit-lock`)
        lockToken = lockResult.lock_token || null
        acquired = lockResult.acquired
        if (!acquired) {
          setAssetEditLock({
            assetId: asset.id,
            status: 'busy',
            ownerId: lockResult.locked_by_user_id,
            ownerName: lockResult.locked_by_name,
          })
          return
        }
      }
      if (!lockToken) {
        throw new Error('The edit lock response did not include an ownership token.')
      }
      if (requestVersion !== lockRequestVersionRef.current) {
        if (lockToken) await releaseAssetEditLock(asset.id, lockToken)
        return
      }

      const { data: latestAssets } = await api.get('/assets')
      if (requestVersion !== lockRequestVersionRef.current) {
        await releaseAssetEditLock(asset.id, lockToken)
        return
      }
      setAssets(latestAssets)
      setAssetDrafts((current) => {
        const next = { ...current }
        delete next[asset.id]
        return next
      })
      setAssetEditLock({ assetId: asset.id, status: 'owned', token: lockToken })
    } catch (openError) {
      if (lockToken) await releaseAssetEditLock(asset.id, lockToken)
      if (requestVersion === lockRequestVersionRef.current) {
        setAssetEditLock({
          assetId: asset.id,
          status: 'error',
          message: getErrorMessage(openError, 'Unable to check edit availability.'),
        })
      }
    }
  }

  useEffect(() => {
    loadInventory()
  }, [loadInventory])

  useEffect(() => {
    if (!deletingAsset) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setDeletingAsset(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [deletingAsset])

  useEffect(() => {
    if (viewingAssetId === null) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') closeAssetEditor()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [closeAssetEditor, viewingAssetId])

  const ownedEditLock = assetEditLock?.status === 'owned' ? assetEditLock : null
  useEffect(() => {
    if (!ownedEditLock) return undefined
    let active = true
    const heartbeat = async () => {
      try {
        await api.post(
          `/assets/${ownedEditLock.assetId}/edit-lock/heartbeat`,
          {},
          { headers: { 'X-Asset-Edit-Lock-Token': ownedEditLock.token } },
        )
      } catch (heartbeatError) {
        if (active) {
          setAssetEditLock((current) => (
            current?.assetId === ownedEditLock.assetId && current.status === 'owned'
              ? {
                ...current,
                status: 'lost',
                message: getErrorMessage(heartbeatError, 'Your edit lock was lost. Refresh to edit again.'),
              }
              : current
          ))
        }
      }
    }
    const interval = window.setInterval(heartbeat, 25000)
    return () => {
      active = false
      window.clearInterval(interval)
    }
  }, [ownedEditLock?.assetId, ownedEditLock?.token])

  const busyLockAssetId = assetEditLock?.status === 'busy' ? assetEditLock.assetId : null
  useEffect(() => {
    if (busyLockAssetId === null) return undefined
    let active = true
    const checkAvailability = async () => {
      try {
        const { data: lockStatus } = await api.get(`/assets/${busyLockAssetId}/edit-lock`)
        if (!active) return
        setAssetEditLock((current) => {
          if (current?.assetId !== busyLockAssetId || current.status !== 'busy') return current
          return lockStatus.locked
            ? {
              ...current,
              ownerId: lockStatus.locked_by_user_id,
              ownerName: lockStatus.locked_by_name,
            }
            : { assetId: busyLockAssetId, status: 'available' }
        })
      } catch (availabilityError) {
        if (active) {
          setAssetEditLock((current) => (
            current?.assetId === busyLockAssetId && current.status === 'busy'
              ? {
                ...current,
                status: 'error',
                message: getErrorMessage(availabilityError, 'Unable to check edit availability.'),
              }
              : current
          ))
        }
      }
    }
    const interval = window.setInterval(checkAvailability, 5000)
    return () => {
      active = false
      window.clearInterval(interval)
    }
  }, [busyLockAssetId])

  useEffect(() => {
    if (!showMoreFilters) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setShowMoreFilters(false)
    }
    const closeOnOutsideClick = (event) => {
      if (!moreFiltersRef.current?.contains(event.target)) setShowMoreFilters(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
      document.removeEventListener('pointerdown', closeOnOutsideClick)
    }
  }, [showMoreFilters])

  useEffect(() => () => {
    lockRequestVersionRef.current += 1
    const activeLock = assetEditLockRef.current
    if (activeLock?.token) {
      api.delete(`/assets/${activeLock.assetId}/edit-lock`, {
        headers: { 'X-Asset-Edit-Lock-Token': activeLock.token },
      }).catch((releaseError) => {
        console.error('Unable to release the inventory edit lock after unmount.', releaseError)
      })
    }
  }, [])

  const categoryNames = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories],
  )
  const labRooms = useMemo(
    () => new Map(labs.map((lab) => [lab.id, lab])),
    [labs],
  )
  const scheduleLabs = useMemo(
    () => labs.filter((lab) => /^D[0-9]{3}/i.test(lab.code)),
    [labs],
  )
  const departmentOptions = useMemo(
    () => [...new Set(assets.map((asset) => asset.assigned_department?.trim()).filter(Boolean))]
      .sort((left, right) => left.localeCompare(right)),
    [assets],
  )

  const hardwareSummaryCards = [
    {
      label: 'Available',
      value: assets.filter((asset) => asset.status === 'available').length,
    },
    {
      label: 'Deployed',
      value: assets.filter((asset) => ['in_use', 'borrowed'].includes(asset.status)).length,
    },
    {
      label: 'Unavailable',
      value: assets.filter((asset) => ['under_repair', 'retired'].includes(asset.status)).length,
    },
    {
      label: 'Total Hardware Assets',
      value: assets.length,
    },
  ]

  const visibleAssets = useMemo(() => {
    const query = search.trim().toLowerCase()
    return assets.filter((asset) => {
      if (statusFilter && getInventoryStatus(asset.status) !== statusFilter) return false
      if (selectedCategoryFilter === UNCATEGORIZED_FILTER && asset.category_id != null) return false
      if (
        selectedCategoryFilter
        && selectedCategoryFilter !== UNCATEGORIZED_FILTER
        && String(asset.category_id) !== selectedCategoryFilter
      ) return false
      if (conditionFilter && getInventoryCondition(asset.condition) !== conditionFilter) return false
      if (!matchesDateRange(asset.acquisition_date, acquisitionDateFrom, acquisitionDateTo)) return false
      if (!matchesDateRange(asset.last_audited_at, lastPhysicalCheckFrom, lastPhysicalCheckTo)) return false
      if (departmentFilter === '__unassigned__' && asset.assigned_department?.trim()) return false
      if (departmentFilter && departmentFilter !== '__unassigned__'
        && asset.assigned_department?.trim() !== departmentFilter) return false
      if (labDeploymentFilter === '__unassigned__' && asset.lab_room_id != null) return false
      if (labDeploymentFilter && labDeploymentFilter !== '__unassigned__'
        && String(asset.lab_room_id) !== labDeploymentFilter) return false
      if (!query) return true
      return [
        asset.asset_tag,
        asset.name,
        asset.serial_number,
        asset.brand_model,
        asset.motherboard,
        asset.video_card,
        asset.mac_address,
        asset.operating_system,
        asset.processor,
        asset.assigned_department,
        categoryNames.get(asset.category_id),
      ].some((value) => value?.toLowerCase().includes(query))
    })
  }, [
    acquisitionDateFrom,
    acquisitionDateTo,
    assets,
    categoryNames,
    conditionFilter,
    departmentFilter,
    labDeploymentFilter,
    lastPhysicalCheckFrom,
    lastPhysicalCheckTo,
    search,
    selectedCategoryFilter,
    statusFilter,
  ])

  const toggleCategoryFilter = (categoryId) => {
    const filterValue = categoryId === null ? UNCATEGORIZED_FILTER : String(categoryId)
    setSelectedCategoryFilter((current) => (current === filterValue ? '' : filterValue))
  }

  const submitNewAsset = async (changes, _reason, imageFile) => {
    if (!creatingAsset) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const { data: createdAsset } = await api.post('/assets', changes)
      setCreatingAsset(false)
      let imageUploadError = ''
      if (imageFile) {
        try {
          await uploadAssetImage(createdAsset.id, imageFile)
        } catch (uploadError) {
          imageUploadError = getErrorMessage(uploadError, 'The item was added, but its image could not be uploaded.')
        }
      }
      await loadInventory()
      if (imageUploadError) {
        setError(imageUploadError)
      } else {
        setNotice(imageFile
          ? 'Hardware item added with its image.'
          : 'Hardware item added to inventory.')
      }
    } catch (submitError) {
      setError(getErrorMessage(submitError, 'Unable to submit the inventory changes.'))
    } finally {
      setSaving(false)
    }
  }

  const importAssetsCsv = async (file) => {
    if (!file) return

    setAssetCsvImportError('')
    setAssetCsvImportMessage('')
    let records
    try {
      if (!file.name.toLowerCase().endsWith('.csv')) {
        throw new Error('Choose a CSV file to import hardware assets.')
      }
      records = parseAssetCsv(await file.text())
    } catch (parseError) {
      setAssetCsvImportError(parseError.message || 'Unable to read the CSV file.')
      return
    }

    setImportingAssets(true)
    setAssetCsvImportMessage(`Importing ${records.length} hardware asset${records.length === 1 ? '' : 's'}…`)
    try {
      let imported = 0
      const failures = []
      for (const { rowNumber, payload } of records) {
        try {
          await api.post('/assets', payload)
          imported += 1
        } catch (importError) {
          const detail = importError.response?.data?.detail
          const message = typeof detail === 'string'
            ? detail
            : Array.isArray(detail)
              ? detail
                .map((issue) => issue?.msg)
                .filter((text) => typeof text === 'string')
                .join('; ')
              : ''
          failures.push(
            `Row ${rowNumber}: ${message || 'Unable to import this asset.'}`,
          )
        }
      }

      await loadInventory()
      if (failures.length > 0) {
        const errorDetails = failures.slice(0, 5).join(' ')
        const remainingCount = failures.length - 5
        setAssetCsvImportError(
          `Imported ${imported} of ${records.length} assets. ${errorDetails}` +
          (remainingCount > 0 ? ` ${remainingCount} more row(s) failed.` : ''),
        )
        setAssetCsvImportMessage('')
      } else {
        setNotice(`Imported ${imported} hardware asset${imported === 1 ? '' : 's'} from CSV.`)
        setAssetCsvImportOpen(false)
      }
    } catch (importError) {
      setAssetCsvImportError(getErrorMessage(importError, 'Unable to import the CSV file.'))
      setAssetCsvImportMessage('')
    } finally {
      setImportingAssets(false)
    }
  }

  const exportInventory = () => {
    try {
      const blob = new Blob([createInventoryCsv(assets, categoryNames, labRooms)], {
        type: 'text/csv;charset=utf-8',
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'TRIL_PORTAL_INVENTORY.csv'
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setNotice(`Exported ${assets.length} hardware asset${assets.length === 1 ? '' : 's'}.`)
    } catch (exportError) {
      setError(getErrorMessage(exportError, 'Unable to export the hardware inventory.'))
    }
  }

  const selectAssetImage = async (asset, event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!isSupportedAssetImage(file)) {
      setError(`Choose a JPG, PNG, or WebP image up to ${MAX_ASSET_IMAGE_BYTES / 1024 / 1024} MB.`)
      return
    }
    const activeLock = assetEditLock?.assetId === asset.id && assetEditLock.status === 'owned'
      ? assetEditLock
      : null
    if (!activeLock) {
      setError('You no longer have permission to edit this item. Refresh the inventory item to try again.')
      return
    }
    setSavingAssetId(asset.id)
    setError('')
    setNotice('')
    try {
      const { data: updatedAsset } = await uploadAssetImage(asset.id, file, activeLock.token)
      setAssets((current) => current.map((item) => (item.id === asset.id ? updatedAsset : item)))
      setNotice('Inventory image uploaded.')
    } catch (uploadError) {
      setError(getErrorMessage(uploadError, 'Unable to upload this inventory image.'))
      if (isAssetEditLockConflict(uploadError)) {
        setAssetEditLock((current) => (
          current?.assetId === asset.id
            ? {
              ...current,
              status: 'lost',
              message: getErrorMessage(uploadError, 'Your edit lock was lost. Refresh to edit again.'),
            }
            : current
        ))
      }
    } finally {
      setSavingAssetId(null)
    }
  }

  const updateAssetDraft = (asset, field, value) => {
    setAssetDrafts((current) => ({
      ...current,
      [asset.id]: {
        ...(current[asset.id] || createAssetDraft(asset)),
        [field]: value,
      },
    }))
  }

  const saveAsset = async (asset) => {
    const activeLock = assetEditLock?.assetId === asset.id && assetEditLock.status === 'owned'
      ? assetEditLock
      : null
    if (!activeLock) {
      setError('You no longer have permission to edit this item. Refresh the inventory item to try again.')
      return
    }
    const draft = assetDrafts[asset.id] || createAssetDraft(asset)
    if (!draft.name.trim()) {
      setError('Asset name is required.')
      return
    }

    setSavingAssetId(asset.id)
    setError('')
    setNotice('')
    try {
      const { data: updatedAsset } = await api.patch(`/assets/${asset.id}`, {
        asset_tag: nullableText(draft.asset_tag)?.toUpperCase() || null,
        name: draft.name.trim(),
        serial_number: nullableText(draft.serial_number),
        brand_model: nullableText(draft.brand_model),
        motherboard: nullableText(draft.motherboard),
        video_card: nullableText(draft.video_card),
        mac_address: nullableText(draft.mac_address),
        operating_system: nullableText(draft.operating_system),
        processor: nullableText(draft.processor),
        ram: nullableText(draft.ram),
        storage: nullableText(draft.storage),
        acquisition_date: draft.acquisition_date || null,
        last_audited_at: draft.last_audited_at
          ? `${draft.last_audited_at}T00:00:00Z`
          : null,
        assigned_department: nullableText(draft.assigned_department),
        comments: nullableText(draft.comments),
        category_id: nullableNumber(draft.category_id),
        lab_room_id: nullableNumber(draft.lab_room_id),
        status: getStoredAssetStatus(draft.status, asset.status),
        condition: draft.condition,
      }, {
        headers: { 'X-Asset-Edit-Lock-Token': activeLock.token },
      })
      setAssets((current) => current.map((item) => (item.id === asset.id ? updatedAsset : item)))
      setAssetDrafts((current) => {
        const next = { ...current }
        delete next[asset.id]
        return next
      })
      lockRequestVersionRef.current += 1
      setViewingAssetId(null)
      setAssetEditLock(null)
      await releaseAssetEditLock(asset.id, activeLock.token)
      setNotice('Inventory item updated.')
    } catch (saveError) {
      setError(getErrorMessage(saveError, 'Unable to save this inventory item.'))
      if (isAssetEditLockConflict(saveError)) {
        setAssetEditLock((current) => (
          current?.assetId === asset.id
            ? {
              ...current,
              status: 'lost',
              message: getErrorMessage(saveError, 'Your edit lock was lost. Refresh to edit again.'),
            }
            : current
        ))
      }
    } finally {
      setSavingAssetId(null)
    }
  }

  const archiveAsset = async (asset) => {
    const activeLock = assetEditLock?.assetId === asset.id && assetEditLock.status === 'owned'
      ? assetEditLock
      : null
    if (!activeLock) {
      setArchivingAsset(null)
      setError('You no longer have permission to edit this item. Refresh the inventory item to try again.')
      return
    }
    setArchivingAsset(null)
    setError('')
    setNotice('')
    setSavingAssetId(asset.id)
    try {
      await api.post(`/assets/${asset.id}/archive`, {}, {
        headers: { 'X-Asset-Edit-Lock-Token': activeLock.token },
      })
      lockRequestVersionRef.current += 1
      setViewingAssetId(null)
      setAssetEditLock(null)
      setNotice('Hardware item archived.')
      await loadInventory()
    } catch (archiveError) {
      setError(getErrorMessage(archiveError, 'Unable to archive this hardware item.'))
      if (isAssetEditLockConflict(archiveError)) {
        setAssetEditLock((current) => (
          current?.assetId === asset.id
            ? { ...current, status: 'lost', message: getErrorMessage(archiveError, 'Your edit lock was lost.') }
            : current
        ))
      }
    } finally {
      setSavingAssetId(null)
    }
  }

  const deleteAsset = async (asset) => {
    const activeLock = assetEditLock?.assetId === asset.id && assetEditLock.status === 'owned'
      ? assetEditLock
      : null
    if (!activeLock) {
      setDeletingAsset(null)
      setError('You no longer have permission to edit this item. Refresh the inventory item to try again.')
      return
    }
    setDeletingAsset(null)
    setSavingAssetId(asset.id)
    setError('')
    setNotice('')
    try {
      await api.delete(`/assets/${asset.id}`, {
        headers: { 'X-Asset-Edit-Lock-Token': activeLock.token },
      })
      lockRequestVersionRef.current += 1
      setViewingAssetId(null)
      setAssetEditLock(null)
      setAssets((current) => current.filter((item) => item.id !== asset.id))
      setAssetDrafts((current) => {
        const next = { ...current }
        delete next[asset.id]
        return next
      })
      setNotice('Hardware item permanently deleted.')
    } catch (deleteError) {
      setError(getErrorMessage(deleteError, 'Unable to delete this hardware item.'))
      if (isAssetEditLockConflict(deleteError)) {
        setAssetEditLock((current) => (
          current?.assetId === asset.id
            ? { ...current, status: 'lost', message: getErrorMessage(deleteError, 'Your edit lock was lost.') }
            : current
        ))
      }
    } finally {
      setSavingAssetId(null)
    }
  }

  const reviewRequest = async (request, decision) => {
    setError('')
    setNotice('')
    try {
      await api.post(`/assets/edit-requests/${request.id}/${decision}`, {})
      setNotice(decision === 'approve' ? 'Edit request approved and applied.' : 'Edit request rejected.')
      await loadInventory()
    } catch (reviewError) {
      setError(getErrorMessage(reviewError, 'Unable to review this edit request.'))
    }
  }

  const inputClass =
    'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal text-evergreen'
  const activeMoreFilterCount = [
    conditionFilter,
    acquisitionDateFrom || acquisitionDateTo,
    lastPhysicalCheckFrom || lastPhysicalCheckTo,
    departmentFilter,
    labDeploymentFilter,
  ].filter(Boolean).length

  return (
    <section className="flex h-full min-h-0 flex-col gap-5 overflow-hidden">
      <div className="flex justify-center border-b border-palm-leaf/25">
        <div role="tablist" aria-label="Inventory asset type" className="flex max-w-full flex-wrap justify-center gap-2">
          <button
            type="button"
            role="tab"
            aria-selected={assetTypeTab === 'hardware'}
            onClick={() => setAssetTypeTab('hardware')}
            className={`border-b-2 px-3 py-2 text-sm font-semibold ${assetTypeTab === 'hardware' ? 'border-hunter-green text-evergreen' : 'border-transparent text-hunter-green'}`}
          >
            Hardware Assets
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={assetTypeTab === 'software'}
            onClick={() => setAssetTypeTab('software')}
            className={`border-b-2 px-3 py-2 text-sm font-semibold ${assetTypeTab === 'software' ? 'border-hunter-green text-evergreen' : 'border-transparent text-hunter-green'}`}
          >
            Software &amp; Subscriptions
          </button>
          {canRunAudits && (
            <button
              type="button"
              role="tab"
              aria-selected={assetTypeTab === 'audits'}
              onClick={() => setAssetTypeTab('audits')}
              className={`border-b-2 px-3 py-2 text-sm font-semibold ${assetTypeTab === 'audits' ? 'border-hunter-green text-evergreen' : 'border-transparent text-hunter-green'}`}
            >
              Inventory Audits
            </button>
          )}
        </div>
      </div>

      <div key={assetTypeTab} className="tab-panel-enter flex min-h-0 flex-1 flex-col gap-5">
        <ToastFeedback error={error} success={notice} />

      {assetTypeTab === 'hardware' && (
        <InventorySummaryCards
          label="Hardware inventory summary"
          cards={hardwareSummaryCards}
          loading={loading}
          error={Boolean(error)}
          onExport={exportInventory}
        />
      )}

      {assetTypeTab === 'hardware' && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-palm-leaf/30 bg-white shadow-sm">
          <div className="shrink-0 border-b border-palm-leaf/20 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="relative min-w-[220px] flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-hunter-green" />
                <input
                  type="search"
                  value={search}
                  maxLength={255}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search tag, item, serial, MAC, department…"
                  className={`${inputClass} w-full pl-9`}
                />
              </label>
              <div role="group" aria-label="Filter inventory by category" className="flex shrink-0 items-center gap-1.5">
                <span className="mr-1 text-xs font-semibold text-hunter-green">Categories</span>
                {categories.map((category) => {
                  const CategoryIcon = INVENTORY_CATEGORY_ICONS[category.name] || Package
                  const selected = selectedCategoryFilter === String(category.id)
                  return (
                    <button
                      key={category.id}
                      type="button"
                      title={category.name}
                      aria-label={`Filter by ${category.name}`}
                      aria-pressed={selected}
                      onClick={() => toggleCategoryFilter(category.id)}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hunter-green ${
                        selected
                          ? 'border-gray-400 bg-gray-200 text-gray-700'
                          : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'
                      }`}
                    >
                      <CategoryIcon className="h-5 w-5" aria-hidden="true" />
                    </button>
                  )
                })}
                {assets.some((asset) => asset.category_id == null) && (
                  <button
                    type="button"
                    title="Uncategorized"
                    aria-label="Filter by uncategorized"
                    aria-pressed={selectedCategoryFilter === UNCATEGORIZED_FILTER}
                    onClick={() => toggleCategoryFilter(null)}
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hunter-green ${
                      selectedCategoryFilter === UNCATEGORIZED_FILTER
                        ? 'border-gray-400 bg-gray-200 text-gray-700'
                        : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'
                    }`}
                  >
                    <Package className="h-5 w-5" aria-hidden="true" />
                  </button>
                )}
                {selectedCategoryFilter && (
                  <button
                    type="button"
                    title="Clear category filter"
                    aria-label="Clear category filter"
                    onClick={() => setSelectedCategoryFilter('')}
                    className="ml-1 flex h-8 w-8 items-center justify-center rounded-full border border-gray-300 text-gray-600 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-500"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
              <InventoryStatusSelect
                value={statusFilter}
                onValueChange={setStatusFilter}
                includeAll
                menuAlign="right"
                className={`${inputClass} ${statusFilter ? 'w-40' : 'w-32'}`}
                ariaLabel="Filter inventory by status"
              />
              <div ref={moreFiltersRef} className="relative">
                <button
                  type="button"
                  aria-expanded={showMoreFilters}
                  aria-controls="inventory-more-filters"
                  onClick={() => setShowMoreFilters((open) => !open)}
                  className={`${inputClass} inline-flex items-center gap-2 whitespace-nowrap hover:bg-gray-50`}
                >
                  <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                  More filters
                  {activeMoreFilterCount > 0 && (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-hunter-green px-1 text-[10px] font-semibold text-white">
                      {activeMoreFilterCount}
                    </span>
                  )}
                </button>
                <PopupPresence show={showMoreFilters} duration={160}>
                  {showMoreFilters && (
                    <div
                      id="inventory-more-filters"
                      role="region"
                      aria-label="Additional inventory filters"
                      className="absolute right-0 top-full z-30 mt-2 w-[min(44rem,calc(100vw-2rem))] rounded-xl border border-gray-200 bg-white p-4 shadow-xl"
                    >
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <h3 className="text-sm font-bold text-evergreen">More filters</h3>
                      {activeMoreFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setConditionFilter('')
                            setAcquisitionDateFrom('')
                            setAcquisitionDateTo('')
                            setLastPhysicalCheckFrom('')
                            setLastPhysicalCheckTo('')
                            setDepartmentFilter('')
                            setLabDeploymentFilter('')
                          }}
                          className="rounded px-2 py-1 text-xs font-semibold text-hunter-green hover:bg-lime-cream"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <label className="block text-xs font-semibold text-evergreen">
                        Condition
                        <DropdownSelect
                          value={conditionFilter}
                          onValueChange={setConditionFilter}
                          className={`${inputClass} mt-1 w-full`}
                        >
                          <option value="">All conditions</option>
                          {INVENTORY_CONDITION_OPTIONS.map(({ value, label }) => (
                            <option key={value} value={value}>{label}</option>
                          ))}
                        </DropdownSelect>
                      </label>
                      <fieldset className="min-w-0">
                        <legend className="text-xs font-semibold text-evergreen">Acquisition date (From – To)</legend>
                        <div className="mt-1 grid grid-cols-2 gap-2">
                          <DatePicker
                            label="Acquisition date from"
                            aria-label="Acquisition date from"
                            value={acquisitionDateFrom}
                            maxDate={acquisitionDateTo || undefined}
                            onValueChange={setAcquisitionDateFrom}
                            className={`${inputClass} w-full`}
                          />
                          <DatePicker
                            label="Acquisition date to"
                            aria-label="Acquisition date to"
                            value={acquisitionDateTo}
                            minDate={acquisitionDateFrom || undefined}
                            onValueChange={setAcquisitionDateTo}
                            className={`${inputClass} w-full`}
                          />
                        </div>
                      </fieldset>
                      <fieldset className="min-w-0">
                        <legend className="text-xs font-semibold text-evergreen">Last Physical Check (From – To)</legend>
                        <div className="mt-1 grid grid-cols-2 gap-2">
                          <DatePicker
                            label="Last Physical Check from"
                            aria-label="Last Physical Check from"
                            value={lastPhysicalCheckFrom}
                            maxDate={lastPhysicalCheckTo || undefined}
                            onValueChange={setLastPhysicalCheckFrom}
                            className={`${inputClass} w-full`}
                          />
                          <DatePicker
                            label="Last Physical Check to"
                            aria-label="Last Physical Check to"
                            value={lastPhysicalCheckTo}
                            minDate={lastPhysicalCheckFrom || undefined}
                            onValueChange={setLastPhysicalCheckTo}
                            className={`${inputClass} w-full`}
                          />
                        </div>
                      </fieldset>
                      <label className="block text-xs font-semibold text-evergreen">
                        Assigned department
                        <DropdownSelect
                          value={departmentFilter}
                          onValueChange={setDepartmentFilter}
                          className={`${inputClass} mt-1 w-full`}
                        >
                          <option value="">All departments</option>
                          <option value="__unassigned__">Not assigned</option>
                          {departmentOptions.map((department) => (
                            <option key={department} value={department}>{department}</option>
                          ))}
                        </DropdownSelect>
                      </label>
                      <label className="block text-xs font-semibold text-evergreen">
                        Lab deployment
                        <DropdownSelect
                          value={labDeploymentFilter}
                          onValueChange={setLabDeploymentFilter}
                          className={`${inputClass} mt-1 w-full`}
                        >
                          <option value="">All lab deployments</option>
                          <option value="__unassigned__">Not assigned to a room</option>
                          {scheduleLabs.map((lab) => (
                            <option key={lab.id} value={String(lab.id)}>{formatLabDeploymentName(lab)}</option>
                          ))}
                        </DropdownSelect>
                      </label>
                    </div>
                    </div>
                  )}
                </PopupPresence>
              </div>
              {canManageInventory && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Import hardware assets from CSV"
                    title="Import hardware assets from CSV"
                    disabled={importingAssets || loading}
                    onClick={() => {
                      setAssetCsvImportError('')
                      setAssetCsvImportMessage('')
                      setAssetCsvImportOpen(true)
                    }}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-hunter-green text-hunter-green hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Upload className="h-5 w-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Add item"
                    title="Add item"
                    onClick={() => setCreatingAsset(true)}
                    disabled={importingAssets}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-hunter-green text-white hover:bg-evergreen disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Plus className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {loading ? (
            <p className="flex min-h-0 flex-1 items-center justify-center p-8 text-center text-sm text-hunter-green">Loading inventory…</p>
          ) : visibleAssets.length === 0 ? (
            <p className="flex min-h-0 flex-1 items-center justify-center p-8 text-center text-sm text-hunter-green">No inventory items match your search.</p>
          ) : (
            <div className="min-h-0 flex-1 divide-y divide-palm-leaf/20 overflow-y-auto">
              {visibleAssets.map((asset) => {
                const status = displayStatus(asset.status)
                const categoryName = categoryNames.get(asset.category_id)
                const draft = assetDrafts[asset.id] || createAssetDraft(asset)
                const labRoom = asset.lab_room_id == null ? null : labRooms.get(asset.lab_room_id)
                const currentEditLock = assetEditLock?.assetId === asset.id ? assetEditLock : null
                const canEditAsset = canManageInventory && currentEditLock?.status === 'owned'

                return (
                  <div key={asset.id}>
                    <button
                      type="button"
                      onClick={() => openAsset(asset)}
                      aria-label={`View ${asset.name} inventory details`}
                      className="flex w-full cursor-pointer items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-cornsilk/40 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-hunter-green"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                            <span className="text-base font-semibold text-evergreen">
                              {asset.name}{asset.lab_room_id != null
                                ? ` - ${labRoom ? formatLabRoomName(labRoom) : asset.lab_room_id}`
                                : ''}
                            </span>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                            <span className="text-hunter-green">
                              Department: {asset.assigned_department || 'Not assigned'}
                            </span>
                            <span className="text-hunter-green">
                              Condition: {displayCondition(asset.condition)}
                            </span>
                            <span className="text-hunter-green">
                              Category: {categoryName || 'Uncategorized'}
                            </span>
                          </div>
                        </div>
                        <span
                          role="img"
                          aria-label={status}
                          title={status}
                          className={`h-3 w-3 shrink-0 self-center rounded-full ${status === 'available' ? 'bg-fern' : status === 'deployed' ? 'bg-orange-500' : 'bg-red-600'}`}
                        />
                      </div>
                    </button>
                    {viewingAssetId === asset.id && createPortal(
                        <div
                          className="fixed inset-0 z-[90] flex items-center justify-center bg-evergreen/50 p-3 sm:p-5"
                          onMouseDown={(event) => {
                            if (event.target === event.currentTarget) closeAssetEditor()
                          }}
                        >
                        <section
                          role="dialog"
                          aria-modal="true"
                          aria-labelledby={`asset-detail-title-${asset.id}`}
                          onMouseDown={(event) => event.stopPropagation()}
                          className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-palm-leaf/25 bg-white sm:max-h-[calc(100dvh-2.5rem)]"
                        >
                          <header className="flex shrink-0 items-start justify-between gap-4 border-b border-gray-200 px-5 py-4">
                            <div className="min-w-0">
                              <h2 id={`asset-detail-title-${asset.id}`} className="text-lg font-bold text-evergreen">{asset.name}</h2>
                              <p className="mt-1 text-sm text-hunter-green">
                                Department: {asset.assigned_department || 'Not assigned'}
                                <span className="mx-2" aria-hidden="true">·</span>
                                Condition: {displayCondition(asset.condition)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={closeAssetEditor}
                              aria-label="Close inventory item details"
                              className="shrink-0 rounded-lg p-2 text-hunter-green hover:bg-palm-leaf/10"
                            >
                              <X className="h-5 w-5" />
                            </button>
                          </header>
                          {canManageInventory && currentEditLock && currentEditLock.status !== 'owned' && (
                            <div
                              role={currentEditLock.status === 'error' || currentEditLock.status === 'lost' ? 'alert' : 'status'}
                              className={`shrink-0 border-b px-5 py-3 text-sm ${
                                currentEditLock.status === 'error' || currentEditLock.status === 'lost'
                                  ? 'border-red-200 bg-red-50 text-red-800'
                                  : 'border-amber-200 bg-amber-50 text-amber-900'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <p>
                                  {currentEditLock.status === 'acquiring' && 'Checking edit availability…'}
                                  {currentEditLock.status === 'busy' && (
                                    <>This item is currently being edited by <strong>{currentEditLock.ownerName || 'another user'}</strong>. You can view it, but not edit it.</>
                                  )}
                                  {currentEditLock.status === 'available' && 'This item is now available. Refresh it before editing.'}
                                  {(currentEditLock.status === 'error' || currentEditLock.status === 'lost')
                                    && (currentEditLock.message || 'Your edit lock is no longer active. Refresh to try again.')}
                                </p>
                                {(currentEditLock.status === 'available'
                                  || currentEditLock.status === 'error'
                                  || currentEditLock.status === 'lost') && (
                                  <button
                                    type="button"
                                    onClick={() => openAsset(asset)}
                                    className="shrink-0 rounded-lg border border-current px-3 py-1.5 text-xs font-semibold hover:bg-white/60"
                                  >
                                    Refresh and edit
                                  </button>
                                )}
                              </div>
                              </div>
                            )}
                          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-white px-4 py-4 sm:px-6">
                      <form
                        id={`asset-editor-form-${asset.id}`}
                        onSubmit={(event) => {
                        event.preventDefault()
                        saveAsset(asset)
                      }}>
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {INLINE_EDIT_SECTIONS.map(({ title, fields }) => (
                          <section
                            key={title}
                            className={`min-w-0 space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3 sm:p-4 ${title === 'Assignment & Status' ? 'flex min-h-0 flex-col' : ''}`}
                          >
                            <h3 className="border-b border-palm-leaf/20 pb-2 text-sm font-bold text-evergreen">{title}</h3>
                            {title === 'Basic Information' && (
                              <div>
                                <input
                                  id={`asset-image-${asset.id}`}
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  onChange={(event) => selectAssetImage(asset, event)}
                                  className="sr-only"
                                />
                                {asset.image_url ? (
                                  <div className="relative">
                                    <button
                                      type="button"
                                      aria-label={`View ${asset.name} image`}
                                      onClick={() => setViewingAssetImage({ url: asset.image_url, name: asset.name })}
                                      className="h-48 w-full overflow-hidden rounded-lg border border-gray-300 bg-white focus-visible:outline-2 focus-visible:outline-hunter-green"
                                    >
                                      <img src={asset.image_url} alt="" className="h-full w-full object-contain" />
                                    </button>
                                    {canEditAsset && (
                                      <button
                                        type="button"
                                        aria-label={`Replace ${asset.name} image`}
                                        title="Replace image"
                                        disabled={savingAssetId === asset.id}
                                        onClick={() => document.getElementById(`asset-image-${asset.id}`)?.click()}
                                        className="absolute right-2 top-2 rounded-full border border-palm-leaf/40 bg-cornsilk p-2 text-evergreen shadow-sm hover:bg-lime-cream disabled:cursor-not-allowed disabled:opacity-60"
                                      >
                                        <ImagePlus className="h-4 w-4" />
                                      </button>
                                    )}
                                  </div>
                                ) : canEditAsset ? (
                                  <button
                                    type="button"
                                    aria-label={`Upload ${asset.name} image`}
                                    title="Upload image"
                                    disabled={savingAssetId === asset.id}
                                    onClick={() => document.getElementById(`asset-image-${asset.id}`)?.click()}
                                    className="flex h-48 w-full items-center justify-center rounded-lg border border-dashed border-palm-leaf/50 text-hunter-green hover:bg-lime-cream/50 focus-visible:outline-2 focus-visible:outline-hunter-green disabled:cursor-not-allowed disabled:opacity-60"
                                  >
                                    {savingAssetId === asset.id
                                      ? <span className="text-sm">Uploading…</span>
                                      : <Plus className="h-8 w-8" aria-hidden="true" />}
                                  </button>
                                ) : (
                                  <div className="flex h-48 w-full items-center justify-center rounded-lg border border-dashed border-palm-leaf/40 text-hunter-green">
                                    <ImagePlus className="h-7 w-7" aria-hidden="true" />
                                  </div>
                                )}
                              </div>
                            )}
                            <div className={title === 'Assignment & Status'
                              ? 'flex min-h-0 flex-1 flex-col gap-4'
                              : 'grid grid-cols-1 gap-x-4 gap-y-4'}
                            >
                              {fields.map(([label, field, type]) => {
                                if (!canEditAsset || type === 'readonly') {
                                  return (
                                    <div key={field} className="min-w-0">
                                      <p className="text-xs font-semibold text-evergreen">{label}</p>
                                      <p className="mt-1 break-words text-sm text-evergreen">
                                        {displayAssetField(field, asset[field], categoryNames, labRooms)}
                                      </p>
                                    </div>
                                  )
                                }

                                const options = field === 'category_id'
                                  ? categories.map((category) => ({
                                    value: String(category.id),
                                    label: category.name,
                                    description: getInventoryCategoryExamples(category.name),
                                  }))
                                  : field === 'lab_room_id'
                                    ? scheduleLabs.map((lab) => ({
                                      value: String(lab.id),
                                      label: formatLabDeploymentName(lab),
                                    }))
                                  : field === 'condition'
                                      ? INVENTORY_CONDITION_OPTIONS
                                      : []

                                return (
                                  <label
                                    key={field}
                                    className={`min-w-0 text-xs font-semibold text-evergreen ${field === 'comments' && title === 'Assignment & Status' ? 'flex min-h-0 flex-1 flex-col' : 'block'}`}
                                  >
                                    {label}
                                    {type === 'textarea' ? (
                                      <textarea
                                        value={draft[field]}
                                        onChange={(event) => updateAssetDraft(asset, field, event.target.value)}
                                        maxLength={field === 'comments' ? 2000 : 255}
                                        rows={2}
                                        className={`${inputClass} mt-1 w-full ${field === 'comments' && title === 'Assignment & Status' ? 'min-h-0 flex-1 resize-none' : ''}`}
                                      />
                                    ) : type === 'select' ? (
                                      field === 'status' ? (
                                        <InventoryStatusSelect
                                          value={draft[field]}
                                          required
                                          onValueChange={(value) => updateAssetDraft(asset, field, value)}
                                          className={`${inputClass} mt-1 w-full`}
                                        />
                                      ) : (
                                        <InventorySelect
                                          value={draft[field]}
                                          onChange={(value) => updateAssetDraft(asset, field, value)}
                                          className={`${inputClass} w-full`}
                                          wrapperClassName="mt-1"
                                          menuMinWidth={field === 'category_id' ? 320 : 0}
                                        >
                                          {field === 'category_id' && <option value="">No category</option>}
                                          {field === 'lab_room_id' && <option value="">Not assigned to a room</option>}
                                          {options.map(({ value, label: optionLabel, description }) => (
                                            <option key={value} value={value} data-description={description}>
                                              {optionLabel}
                                            </option>
                                          ))}
                                        </InventorySelect>
                                      )
                                    ) : type === 'date' ? (
                                      <DatePicker
                                        label={label}
                                        name={field}
                                        value={draft[field]}
                                        onValueChange={(value) => updateAssetDraft(asset, field, value)}
                                        className={`${inputClass} mt-1 w-full`}
                                      />
                                    ) : (
                                      <input
                                        type={type}
                                        min={type === 'number' ? '0' : undefined}
                                        maxLength={field === 'asset_tag' ? 60 : field === 'mac_address' ? 17 : 255}
                                        pattern={field === 'name' ? '.*\\S.*' : field === 'mac_address' ? MAC_ADDRESS_PATTERN.source : undefined}
                                        title={field === 'mac_address' ? 'Use AA:BB:CC:DD:EE:FF, AA-BB-CC-DD-EE-FF, or 12 plain hexadecimal digits.' : field === 'name' ? 'Enter an asset name (up to 255 characters).' : undefined}
                                        value={draft[field]}
                                        onChange={(event) => updateAssetDraft(asset, field, event.target.value)}
                                        required={field === 'name'}
                                        className={`${inputClass} mt-1 w-full`}
                                      />
                                    )}
                                  </label>
                                )
                              })}
                            </div>
                          </section>
                        ))}
                      </div>
                      </form>
                          </div>
                          {canEditAsset && (
                            <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-palm-leaf/20 bg-white px-4 py-3 sm:px-6">
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => setDeletingAsset(asset)}
                                  disabled={savingAssetId === asset.id}
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  <Trash2 className="h-3.5 w-3.5" /> Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setArchivingAsset(asset)}
                                  disabled={savingAssetId === asset.id}
                                  className="inline-flex items-center gap-1 rounded-lg border border-palm-leaf/40 px-2.5 py-1.5 text-xs font-semibold text-hunter-green hover:bg-lime-cream/50 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  Archive
                                </button>
                              </div>
                              <button
                                type="submit"
                                form={`asset-editor-form-${asset.id}`}
                                disabled={savingAssetId === asset.id}
                                className="inline-flex items-center gap-1 rounded-lg bg-hunter-green px-3 py-1.5 text-xs font-semibold text-white hover:bg-evergreen disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                {savingAssetId === asset.id ? 'Saving…' : 'Save'}
                              </button>
                            </footer>
                          )}
                        </section>
                      </div>,
                        document.body,
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {assetTypeTab === 'hardware' && isSuperAdmin && (
        <section className="flex max-h-48 shrink-0 flex-col gap-3 overflow-hidden">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-evergreen">
              Pending edit requests
              <span className="ml-2 text-sm font-medium text-hunter-green">({requests.length})</span>
            </h2>
          </div>
          {loading ? (
            <p className="rounded-xl border border-palm-leaf/30 bg-white p-6 text-center text-sm text-hunter-green">
              Loading edit requests…
            </p>
          ) : requests.length === 0 ? (
            <p className="rounded-xl border border-palm-leaf/30 bg-white p-6 text-center text-sm text-hunter-green">
              There are no pending edit requests.
            </p>
          ) : (
            <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-palm-leaf/30 bg-white shadow-sm">
              <table className="w-full min-w-[1100px] text-left text-sm">
                <thead className="bg-cornsilk/70 text-xs uppercase tracking-wide text-hunter-green">
                  <tr>
                    <th className="px-4 py-3">Asset</th>
                    <th className="px-4 py-3">Requested by</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Proposed changes</th>
                    <th className="px-4 py-3">Status</th>
                    {isSuperAdmin && <th className="px-4 py-3 text-right">Review</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-palm-leaf/15">
                  {requests.map((request) => (
                    <tr key={request.id} className="align-top">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-evergreen">{request.asset_name}</p>
                        <p className="text-xs text-hunter-green">{request.asset_tag || 'No tag assigned'}</p>
                        <p className="mt-1 text-xs text-hunter-green">{new Date(request.created_at).toLocaleString()}</p>
                      </td>
                      <td className="px-4 py-3 text-evergreen">
                        {request.requested_by_name}
                      </td>
                      <td className="max-w-[220px] whitespace-normal px-4 py-3 text-evergreen">{request.reason}</td>
                      <td className="max-w-[380px] whitespace-normal px-4 py-3">
                        <div className="space-y-1">
                          {Object.entries(request.proposed_changes).map(([field, value]) => (
                            <p key={field} className="text-evergreen">
                              <span className="font-semibold capitalize">{field.replaceAll('_', ' ')}:</span>{' '}
                              <span className="text-hunter-green">{displayField(field, value)}</span>
                            </p>
                          ))}
                        </div>
                        {request.review_note && <p className="mt-2 text-xs text-hunter-green">Review note: {request.review_note}</p>}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${request.status === 'pending' ? 'bg-amber-100 text-amber-900' : request.status === 'approved' ? 'bg-emerald-100 text-emerald-900' : 'bg-red-100 text-red-900'}`}>
                          {request.status}
                        </span>
                      </td>
                      {isSuperAdmin && (
                        <td className="px-4 py-3">
                          {request.status === 'pending' && (
                            <div className="flex justify-end gap-2">
                              <button type="button" onClick={() => reviewRequest(request, 'reject')} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50">
                                Reject
                              </button>
                              <button type="button" onClick={() => reviewRequest(request, 'approve')} className="rounded-lg bg-hunter-green px-3 py-2 text-xs font-semibold text-white hover:bg-evergreen">
                                Approve
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {assetTypeTab === 'software' && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <SoftwareAssetsTab
            isSuperAdmin={isSuperAdmin}
            isCustodian={isCustodian}
          />
        </div>
      )}
      {assetTypeTab === 'audits' && canRunAudits && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <InventoryAuditTab />
        </div>
      )}
      </div>

      <PopupPresence show={Boolean(viewingAssetImage)}>
        {viewingAssetImage && (
          <div
            role="presentation"
            onClick={() => setViewingAssetImage(null)}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-evergreen/80 p-4"
          >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={`${viewingAssetImage.name} image`}
            onClick={(event) => event.stopPropagation()}
            className="relative max-h-[90vh] max-w-[90vw] rounded-xl bg-cornsilk p-3 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setViewingAssetImage(null)}
              aria-label="Close image"
              className="absolute right-2 top-2 rounded-full bg-evergreen/80 p-2 text-cornsilk hover:bg-evergreen"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={viewingAssetImage.url}
              alt={`${viewingAssetImage.name} inventory`}
              className="max-h-[calc(90vh-1.5rem)] max-w-[calc(90vw-1.5rem)] rounded-lg object-contain"
            />
          </section>
          </div>
        )}
      </PopupPresence>

      <PopupPresence show={Boolean(deletingAsset)}>
        {deletingAsset && (
          <ConfirmationModal
            title="Permanently delete asset?"
            itemName={`${deletingAsset.name} (${deletingAsset.asset_tag || 'no tag assigned'})`}
            description="This action cannot be undone."
            note="Assets with linked history cannot be deleted. Return borrowed items before archiving them."
            confirmLabel="Delete permanently"
            confirmIcon={Trash2}
            tone="danger"
            onCancel={() => setDeletingAsset(null)}
            onConfirm={() => deleteAsset(deletingAsset)}
          />
        )}
      </PopupPresence>
      <PopupPresence show={Boolean(archivingAsset)}>
        {archivingAsset && (
          <ConfirmationModal
            title="Archive this asset?"
            itemName={`${archivingAsset.name} (${archivingAsset.asset_tag || 'no tag assigned'})`}
            description="This item will be removed from active inventory."
            confirmLabel="Archive"
            confirmIcon={Archive}
            tone="primary"
            onCancel={() => setArchivingAsset(null)}
            onConfirm={() => archiveAsset(archivingAsset)}
          />
        )}
      </PopupPresence>

      <PopupPresence show={creatingAsset}>
        {creatingAsset && (
          <AssetFormModal
            activeAssets={assets}
            categories={categories}
            labs={scheduleLabs}
            mode="create"
            saving={saving}
            onClose={() => {
              setCreatingAsset(false)
            }}
            onSubmit={submitNewAsset}
          />
        )}
      </PopupPresence>
      <PopupPresence show={assetCsvImportOpen}>
        {assetCsvImportOpen && (
          <AssetCsvImportModal
            error={assetCsvImportError}
            importing={importingAssets}
            message={assetCsvImportMessage}
            onClose={() => setAssetCsvImportOpen(false)}
            onFileSelected={importAssetsCsv}
          />
        )}
      </PopupPresence>
    </section>
  )
}