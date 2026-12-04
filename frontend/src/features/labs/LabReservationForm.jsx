import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import api from '../../api/client'
import { formatLabRoomName } from '../assets/inventoryFormatters'
import { useAuth } from '../../hooks/useAuth'
import { ROLES } from '../../utils/roles'

const MAX_PARTICIPANTS = 12

function getErrorMessage(error, fallback) {
  const detail = error.response?.data?.detail
  return typeof detail === 'string' ? detail : fallback
}

function toLocalDateTimeValue(date) {
  const localTime = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return localTime.toISOString().slice(0, 16)
}

function getDepartmentDefaults(department) {
  const normalized = department?.trim().toUpperCase()
  if (['IT', 'CS', 'IT/CS'].includes(normalized)) {
    return { department_choice: 'IT/CS', department_other: '' }
  }
  if (normalized === 'MMA') {
    return { department_choice: 'MMA', department_other: '' }
  }
  return {
    department_choice: normalized ? 'Other' : '',
    department_other: department?.trim() || '',
  }
}

function getInitialForm(user, isStudent) {
  const departmentDefaults = getDepartmentDefaults(user?.department)
  return {
    lab_room_id: '',
    date: '',
    start_time: '09:00',
    end_time: '11:00',
    course_name: user?.course_year || '',
    purpose: '',
    activity_type: '',
    department_choice: departmentDefaults.department_choice,
    department_other: departmentDefaults.department_other,
    endorser_name: '',
    equipment_brought: '',
    remarks: '',
    attendee_count: '',
    participants: isStudent
      ? [{ id_number: user?.id_number || '', name: user?.full_name || '' }]
      : [],
  }
}

export function LabReservationForm({
  labs,
  onCreated,
  className = 'space-y-4',
}) {
  const { user } = useAuth()
  const isStudent = user?.role === ROLES.STUDENT
  const [form, setForm] = useState(() => getInitialForm(user, isStudent))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const selectedLab = labs.find((lab) => String(lab.id) === form.lab_room_id)
  const inputClass =
    'mt-1 w-full rounded-lg border border-palm-leaf/35 bg-white px-3 py-2.5 text-sm font-normal text-evergreen outline-none transition focus:border-hunter-green focus:ring-2 focus:ring-palm-leaf/20'

  const update = (field, value) =>
    setForm((current) => ({ ...current, [field]: value }))
  const updateParticipant = (index, field, value) => {
    setForm((current) => ({
      ...current,
      participants: current.participants.map((participant, participantIndex) =>
        participantIndex === index
          ? { ...participant, [field]: value }
          : participant,
      ),
    }))
  }

  const addParticipant = () => {
    setForm((current) =>
      current.participants.length >= MAX_PARTICIPANTS
        ? current
        : {
            ...current,
            participants: [
              ...current.participants,
              { id_number: '', name: '' },
            ],
          },
    )
  }

  const removeParticipant = (index) => {
    setForm((current) => ({
      ...current,
      participants: current.participants.filter(
        (_, participantIndex) => participantIndex !== index,
      ),
    }))
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    const startAt = new Date(`${form.date}T${form.start_time}`)
    const endAt = new Date(`${form.date}T${form.end_time}`)
    if (
      !form.date ||
      Number.isNaN(startAt.valueOf()) ||
      Number.isNaN(endAt.valueOf())
    ) {
      setError('Choose a valid utilization date and time.')
      return
    }
    if (startAt <= new Date() || endAt <= startAt) {
      setError(
        'Choose a future time and make sure the finish time is after the start time.',
      )
      return
    }
    if (
      form.department_choice === 'Other' &&
      form.department_other.trim().length < 2
    ) {
      setError('Enter your department.')
      return
    }
    const participants = isStudent
      ? form.participants.map((participant) => ({
          id_number: participant.id_number.trim(),
          name: participant.name.trim(),
        }))
      : []
    if (
      isStudent &&
      (participants.length === 0 ||
        participants.some(
          (participant) =>
            !/^\d{7}$/.test(participant.id_number) || !participant.name,
        ))
    ) {
      setError(
        'Enter a valid 7-digit ID number and name for every participant.',
      )
      return
    }

    setSubmitting(true)
    try {
      await api.post('/labs/reservations', {
        lab_room_id: Number(form.lab_room_id),
        start_at: startAt.toISOString(),
        end_at: endAt.toISOString(),
        course_name: form.course_name.trim(),
        purpose: form.purpose.trim(),
        activity_type: form.activity_type,
        department:
          form.department_choice === 'Other'
            ? form.department_other.trim()
            : form.department_choice,
        endorser_name: form.endorser_name.trim(),
        equipment_brought: form.equipment_brought.trim() || 'None',
        remarks: form.remarks.trim(),
        participants,
        attendee_count: isStudent
          ? participants.length
          : Number(form.attendee_count),
      })
      setForm(getInitialForm(user, isStudent))
      await onCreated()
    } catch (submitError) {
      setError(
        getErrorMessage(submitError, 'Unable to submit the lab reservation.'),
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={submit} className={className}>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <div className="space-y-5">
          <fieldset className="rounded-xl border border-palm-leaf/25 p-4">
            <legend className="px-2 text-sm font-bold text-evergreen">
              Purpose / Type of Activity
            </legend>
            <div className="space-y-4">
              <label className="block text-xs font-semibold text-evergreen">
                Type
                <select
                  required
                  value={form.activity_type}
                  onChange={(event) =>
                    update('activity_type', event.target.value)
                  }
                  className={inputClass}
                >
                  <option value="">Select an activity type</option>
                  <option value="IT Project-related">IT Project-related</option>
                  <option value="Research-related">Research-related</option>
                  <option value="Other">Other (please specify)</option>
                </select>
              </label>
              <label className="block text-xs font-semibold text-evergreen">
                {form.activity_type === 'Other'
                  ? 'Other activity details'
                  : 'Activity details'}
                <textarea
                  required
                  minLength={5}
                  maxLength={2000}
                  rows={3}
                  value={form.purpose}
                  onChange={(event) => update('purpose', event.target.value)}
                  placeholder="Describe the purpose of the lab utilization."
                  className={`${inputClass} resize-y`}
                />
              </label>
            </div>
          </fieldset>

          <fieldset className="rounded-xl border border-palm-leaf/25 p-4">
            <legend className="px-2 text-sm font-bold text-evergreen">
              Room
            </legend>
            <label className="block text-xs font-semibold text-evergreen">
              Laboratory room
              <select
                required
                value={form.lab_room_id}
                onChange={(event) => update('lab_room_id', event.target.value)}
                className={inputClass}
              >
                <option value="">Select a lab room</option>
                {labs.map((lab) => (
                  <option key={lab.id} value={lab.id}>
                    {formatLabRoomName(lab)}
                  </option>
                ))}
              </select>
              {labs.length === 0 && (
                <span className="mt-1 block font-normal text-red-700">
                  No active lab rooms are available. Contact a lab
                  administrator.
                </span>
              )}
            </label>
            <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Reminder: Food and beverages that may damage equipment are not
              allowed inside the laboratories.
            </p>
          </fieldset>

          <fieldset className="rounded-xl border border-palm-leaf/25 p-4">
            <legend className="px-2 text-sm font-bold text-evergreen">
              Monitoring
            </legend>
            <div className="space-y-4">
              <label className="block text-xs font-semibold text-evergreen">
                Name of Adviser / Faculty Endorser
                <input
                  required
                  minLength={2}
                  maxLength={150}
                  value={form.endorser_name}
                  onChange={(event) =>
                    update('endorser_name', event.target.value)
                  }
                  className={inputClass}
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block text-xs font-semibold text-evergreen">
                  Date of utilization
                  <input
                    type="date"
                    required
                    min={toLocalDateTimeValue(new Date()).slice(0, 10)}
                    value={form.date}
                    onChange={(event) => update('date', event.target.value)}
                    className={inputClass}
                  />
                </label>
                <label className="block text-xs font-semibold text-evergreen">
                  Time started
                  <input
                    type="time"
                    required
                    value={form.start_time}
                    onChange={(event) =>
                      update('start_time', event.target.value)
                    }
                    className={inputClass}
                  />
                </label>
                <label className="block text-xs font-semibold text-evergreen">
                  Time finished
                  <input
                    type="time"
                    required
                    value={form.end_time}
                    onChange={(event) => update('end_time', event.target.value)}
                    className={inputClass}
                  />
                </label>
              </div>
              <label className="block text-xs font-semibold text-evergreen">
                Equipment or gadgets to be brought inside
                <textarea
                  maxLength={2000}
                  rows={2}
                  value={form.equipment_brought}
                  onChange={(event) =>
                    update('equipment_brought', event.target.value)
                  }
                  placeholder="List equipment, or leave blank for None."
                  className={`${inputClass} resize-y`}
                />
              </label>
              <p className="rounded-lg bg-cornsilk/60 px-3 py-2 text-xs leading-5 text-hunter-green">
                TRIL personnel are not responsible for personal equipment or
                gadgets that are lost or damaged inside the facilities.
              </p>
            </div>
          </fieldset>
        </div>

        <div className="space-y-5">
          {isStudent && (
            <fieldset className="rounded-xl border border-palm-leaf/25 p-4">
              <legend className="px-2 text-sm font-bold text-evergreen">
                Participants
              </legend>
              <div className="space-y-4">
                <p className="text-xs text-hunter-green">
                  Add each student participant with their ID number and full
                  name (up to {MAX_PARTICIPANTS}).
                </p>
                {form.participants.map((participant, index) => (
                  <div
                    key={index}
                    className="grid gap-3 rounded-lg bg-cornsilk/35 p-3 sm:grid-cols-[1fr_1.5fr_auto]"
                  >
                    <label className="block text-xs font-semibold text-evergreen">
                      ID Number
                      <input
                        required
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]{7}"
                        title="Enter a 7-digit student ID number."
                        maxLength={7}
                        value={participant.id_number}
                        onChange={(event) =>
                          updateParticipant(
                            index,
                            'id_number',
                            event.target.value.replace(/\D/g, '').slice(0, 7),
                          )
                        }
                        className={inputClass}
                      />
                    </label>
                    <label className="block text-xs font-semibold text-evergreen">
                      Name
                      <input
                        required
                        maxLength={150}
                        value={participant.name}
                        onChange={(event) =>
                          updateParticipant(index, 'name', event.target.value)
                        }
                        className={inputClass}
                      />
                    </label>
                    <div className="flex items-end">
                      {form.participants.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeParticipant(index)}
                          aria-label={`Remove participant ${index + 1}`}
                          title="Remove participant"
                          className="rounded-full border border-red-200 p-2 text-red-700 transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={addParticipant}
                    disabled={form.participants.length >= MAX_PARTICIPANTS}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-hunter-green/40 px-3 py-2 text-xs font-semibold text-hunter-green transition hover:bg-lime-cream/50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add Participant
                  </button>
                </div>
              </div>
            </fieldset>
          )}

          {!isStudent && (
            <label className="block text-xs font-semibold text-evergreen">
              Number of attendees
              <input
                type="number"
                required
                min={1}
                max={selectedLab?.capacity || undefined}
                value={form.attendee_count}
                onChange={(event) =>
                  update('attendee_count', event.target.value)
                }
                placeholder="Number of attendees"
                className={inputClass}
              />
            </label>
          )}

          <fieldset className="rounded-xl border border-palm-leaf/25 p-4">
            <legend className="px-2 text-sm font-bold text-evergreen">
              Requested by
            </legend>
            <div className="space-y-4">
              <label className="block text-xs font-semibold text-evergreen">
                Name
                <input
                  readOnly
                  value={user?.full_name || ''}
                  className={`${inputClass} bg-cornsilk/60`}
                />
              </label>
              <label className="block text-xs font-semibold text-evergreen">
                Course &amp; Year
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  value={form.course_name}
                  onChange={(event) =>
                    update('course_name', event.target.value)
                  }
                  placeholder="e.g. BSIT · 3rd Year"
                  className={inputClass}
                />
              </label>
              <label className="block text-xs font-semibold text-evergreen">
                Department
                <select
                  required
                  value={form.department_choice}
                  onChange={(event) =>
                    update('department_choice', event.target.value)
                  }
                  className={inputClass}
                >
                  <option value="">Select a department</option>
                  <option value="IT/CS">IT/CS</option>
                  <option value="MMA">MMA</option>
                  <option value="Other">Other</option>
                </select>
              </label>
              {form.department_choice === 'Other' && (
                <label className="block text-xs font-semibold text-evergreen">
                  Specify department
                  <input
                    required
                    minLength={2}
                    maxLength={100}
                    value={form.department_other}
                    onChange={(event) =>
                      update('department_other', event.target.value)
                    }
                    className={inputClass}
                  />
                </label>
              )}
            </div>
          </fieldset>

          <fieldset className="rounded-xl border border-palm-leaf/25 p-4">
            <legend className="px-2 text-sm font-bold text-evergreen">
              Remarks
            </legend>
            <label className="block text-xs font-semibold text-evergreen">
              Additional notes
              <textarea
                maxLength={2000}
                rows={3}
                value={form.remarks}
                onChange={(event) => update('remarks', event.target.value)}
                placeholder="Add any other information for the lab supervisor."
                className={`${inputClass} resize-y`}
              />
            </label>
          </fieldset>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-palm-leaf/20 pt-4">
        <p className="text-xs text-hunter-green">
          Your reservation will be sent for approval.
        </p>
        <button
          type="submit"
          disabled={submitting || labs.length === 0}
          className="inline-flex items-center gap-2 rounded-lg bg-hunter-green px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-evergreen disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? 'Reserving…' : 'Reserve'}
        </button>
      </div>
    </form>
  )
}
