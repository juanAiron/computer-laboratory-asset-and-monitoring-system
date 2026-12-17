import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Plus, X } from 'lucide-react'
import api from '../../api/client'
import { toast } from '../../components/ui/toast'
import { DatePicker } from '../../components/ui/DatePicker'
import { DropdownSelect } from '../../components/ui/DropdownSelect'
import { PopupPresence } from '../../components/ui/PopupPresence'
import { TimePicker } from '../../components/ui/TimePicker'
import { formatLabRoomName } from '../assets/inventoryFormatters'
import { useAuth } from '../../hooks/useAuth'
import { ROLES } from '../../utils/roles'

const MAX_PARTICIPANTS = 12
const MAX_INSTRUCTOR_DAYS = 3
const MIN_DURATION_MINUTES = 60
const MAX_DURATION_MINUTES = 150
const DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
]
const DAY_ABBREVIATIONS = ['M', 'T', 'W', 'Th', 'F', 'Sa']

function getErrorMessage(error, fallback) {
  const detail = error.response?.data?.detail
  return typeof detail === 'string' ? detail : fallback
}

function toLocalDateTimeValue(date) {
  const localTime = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return localTime.toISOString().slice(0, 16)
}

function getReservationDateValues(startDateValue, daysOfWeek) {
  const startDate = new Date(`${startDateValue}T00:00`)
  const startWeekday = (startDate.getDay() + 6) % 7

  return daysOfWeek.map((day) => {
    const date = new Date(startDate)
    date.setDate(date.getDate() + ((day - startWeekday + 7) % 7))
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const dayOfMonth = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${dayOfMonth}`
  })
}

function getNextAllowedDateValue(dateValue, daysOfWeek) {
  const date = new Date(`${dateValue}T00:00`)
  if (Number.isNaN(date.valueOf()) || !daysOfWeek.length) {
    return dateValue
  }
  const allowedWeekdays = new Set(
    daysOfWeek.map((day) => (day + 1) % 7),
  )
  for (let offset = 0; offset <= 7; offset += 1) {
    const candidate = new Date(date)
    candidate.setDate(candidate.getDate() + offset)
    if (allowedWeekdays.has(candidate.getDay())) {
      const year = candidate.getFullYear()
      const month = String(candidate.getMonth() + 1).padStart(2, '0')
      const day = String(candidate.getDate()).padStart(2, '0')
      return `${year}-${month}-${day}`
    }
  }
  return dateValue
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
    days_of_week: [0],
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
  const [participantsOpen, setParticipantsOpen] = useState(false)
  const participantDialogRef = useRef(null)
  const participantTriggerRef = useRef(null)
  const selectedLab = labs.find((lab) => String(lab.id) === form.lab_room_id)
  const inputClass =
    'mt-1 w-full rounded-lg border border-palm-leaf/35 bg-white px-3 py-2.5 text-sm font-normal text-evergreen outline-none transition focus:border-hunter-green focus:ring-2 focus:ring-palm-leaf/20'

  useEffect(() => {
    if (!participantsOpen) return undefined

    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setParticipantsOpen(false)
    }

    window.addEventListener('keydown', closeOnEscape)
    participantDialogRef.current?.querySelector('input')?.focus()
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
      participantTriggerRef.current?.focus()
    }
  }, [participantsOpen])

  useEffect(() => {
    if (!form.date || !form.days_of_week.length) return
    const nextDate = getNextAllowedDateValue(
      form.date,
      form.days_of_week,
    )
    if (nextDate !== form.date) {
      setForm((current) => ({ ...current, date: nextDate }))
    }
  }, [form.date, form.days_of_week])

  const update = (field, value) =>
    setForm((current) => ({ ...current, [field]: value }))
  const toggleDay = (day) => {
    setError('')
    const selected = form.days_of_week.includes(day)
    if (isStudent) {
      if (!selected) {
        setForm((current) => ({ ...current, days_of_week: [day] }))
      }
      return
    }
    if (selected) {
      setForm((current) => ({
        ...current,
        days_of_week: current.days_of_week.filter(
          (selectedDay) => selectedDay !== day,
        ),
      }))
      return
    }
    if (form.days_of_week.length >= MAX_INSTRUCTOR_DAYS) {
      setError(`Instructors can select up to ${MAX_INSTRUCTOR_DAYS} days.`)
      return
    }
    setForm((current) => ({
      ...current,
      days_of_week: [...current.days_of_week, day].sort(
        (left, right) => left - right,
      ),
    }))
  }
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

  const finishParticipantEditing = () => {
    const invalidInput = [
      ...(participantDialogRef.current?.querySelectorAll('input') || []),
    ].find((input) => !input.checkValidity())
    if (invalidInput) {
      invalidInput.reportValidity()
      return
    }
    setParticipantsOpen(false)
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    if (!form.days_of_week.length) {
      setError('Select at least one reservation day.')
      return
    }
    const startMinutes =
      Number(form.start_time.slice(0, 2)) * 60 +
      Number(form.start_time.slice(3, 5))
    const endMinutes =
      Number(form.end_time.slice(0, 2)) * 60 +
      Number(form.end_time.slice(3, 5))
    const durationMinutes = endMinutes - startMinutes
    if (
      durationMinutes < MIN_DURATION_MINUTES ||
      durationMinutes > MAX_DURATION_MINUTES
    ) {
      setError('Reservation duration must be at least 1 hour and no more than 2 hours 30 minutes.')
      return
    }
    const reservationDates = getReservationDateValues(
      form.date,
      form.days_of_week,
    )
    const reservationTimes = reservationDates.map((date) => ({
      startAt: new Date(`${date}T${form.start_time}`),
      endAt: new Date(`${date}T${form.end_time}`),
    }))
    if (
      !form.date ||
      reservationTimes.some(
        ({ startAt, endAt }) =>
          Number.isNaN(startAt.valueOf()) ||
          Number.isNaN(endAt.valueOf()),
      )
    ) {
      setError('Choose a valid utilization date and time.')
      return
    }
    if (
      reservationTimes.some(
        ({ startAt, endAt }) => startAt <= new Date() || endAt <= startAt,
      )
    ) {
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
      await Promise.all(
        reservationTimes.map(({ startAt, endAt }) =>
          api.post('/labs/reservations', {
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
          }),
        ),
      )
      setForm(getInitialForm(user, isStudent))
      await onCreated()
    } catch (submitError) {
      const message = getErrorMessage(submitError, 'Unable to submit the lab reservation.')
      setError(message)
      toast.error(message)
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
                <DropdownSelect
                  required
                  value={form.activity_type}
                  onValueChange={(value) => update('activity_type', value)}
                  className={inputClass}
                >
                  <option value="">Select an activity type</option>
                  <option value="IT Project-related">IT Project-related</option>
                  <option value="Research-related">Research-related</option>
                  <option value="Other">Other (please specify)</option>
                </DropdownSelect>
              </label>
              <label className="block text-xs font-semibold text-evergreen">
                {form.activity_type === 'Other'
                  ? 'Other activity details'
                  : 'Activity details'}
                <textarea
                  required
                  minLength={5}
                  maxLength={2000}
                  title="Describe the activity in at least 5 characters."
                  rows={3}
                  value={form.purpose}
                  onChange={(event) => update('purpose', event.target.value)}
                  onInput={(event) => event.currentTarget.setCustomValidity(
                    event.currentTarget.value.trim().length < 5
                      ? 'Describe the activity in at least 5 non-space characters.'
                      : '',
                  )}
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
              <DropdownSelect
                required
                value={form.lab_room_id}
                onValueChange={(value) => update('lab_room_id', value)}
                className={inputClass}
              >
                <option value="">Select a lab room</option>
                {labs.map((lab) => (
                  <option key={lab.id} value={lab.id}>
                    {formatLabRoomName(lab)}
                  </option>
                ))}
              </DropdownSelect>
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
                  maxLength={150}
                  pattern=".*\S.*"
                  title="Enter an adviser or faculty endorser name."
                  value={form.endorser_name}
                  onChange={(event) =>
                    update('endorser_name', event.target.value)
                  }
                  className={inputClass}
                />
              </label>
              <fieldset>
                <legend className="text-xs font-semibold text-evergreen">
                  Reservation day{isStudent ? '' : 's'}
                </legend>
                {!form.days_of_week.length && (
                  <p role="alert" className="mb-2 text-xs font-medium text-red-700">
                    Select at least one day.
                  </p>
                )}
                <div className="schedule-day-buttons reservation-day-buttons">
                  {DAYS.map((day, index) => {
                    const selected = form.days_of_week.includes(index)
                    return (
                      <button
                        key={day}
                        type="button"
                        aria-pressed={selected}
                        aria-label={day}
                        title={day}
                        onClick={() => toggleDay(index)}
                        className="schedule-day-btn"
                      >
                        <span
                          className="schedule-day-btn__shadow"
                          aria-hidden="true"
                        />
                        <span
                          className="schedule-day-btn__edge"
                          aria-hidden="true"
                        />
                        <span className="schedule-day-btn__front">
                          {DAY_ABBREVIATIONS[index]}
                        </span>
                      </button>
                    )
                  })}
                </div>
                <p className="mt-2 text-xs text-hunter-green">
                  {isStudent
                    ? 'Students can select one day for this reservation session.'
                    : `Instructors can select up to ${MAX_INSTRUCTOR_DAYS} days for this reservation session.`}
                </p>
              </fieldset>
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block text-xs font-semibold text-evergreen">
                  Start date for reservation week
                  <DatePicker
                    id="reservation-utilization-date"
                    label="Start date for reservation week"
                    required
                    minDate={toLocalDateTimeValue(new Date()).slice(0, 10)}
                    value={form.date}
                    allowedWeekdays={form.days_of_week.map(
                      (day) => (day + 1) % 7,
                    )}
                    onValueChange={(value) => update('date', value)}
                    className={inputClass}
                  />
                </label>
                <label className="block text-xs font-semibold text-evergreen">
                  Start time
                  <TimePicker
                    id="reservation-start-time"
                    label="Start time"
                    value={form.start_time}
                    required
                    onChange={(value) => update('start_time', value)}
                  />
                </label>
                <label className="block text-xs font-semibold text-evergreen">
                  End time
                  <TimePicker
                    id="reservation-end-time"
                    label="End time"
                    value={form.end_time}
                    required
                    onChange={(value) => update('end_time', value)}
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
          {!isStudent && (
            <label className="block text-xs font-semibold text-evergreen">
              Number of attendees
              <input
                type="number"
                required
                min={1}
                max={selectedLab?.capacity || undefined}
                step={1}
                title={`Enter a whole number from 1 to ${selectedLab?.capacity || 'the room capacity'}.`}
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
                  maxLength={150}
                  className={`${inputClass} bg-cornsilk/60`}
                />
              </label>
              <label className="block text-xs font-semibold text-evergreen">
                Course &amp; Year
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  pattern=".*\S.*"
                  title="Enter your course and year."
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
                <DropdownSelect
                  required
                  value={form.department_choice}
                  onValueChange={(value) => update('department_choice', value)}
                  className={inputClass}
                >
                  <option value="">Select a department</option>
                  <option value="IT/CS">IT/CS</option>
                  <option value="MMA">MMA</option>
                  <option value="Other">Other</option>
                </DropdownSelect>
              </label>
              {form.department_choice === 'Other' && (
                <label className="block text-xs font-semibold text-evergreen">
                  Specify department
                  <input
                    required
                    minLength={2}
                    maxLength={100}
                    pattern=".*\S.*"
                    title="Enter a department name."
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
          {isStudent && (
            <section className="flex flex-col gap-3 rounded-xl border border-palm-leaf/25 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-evergreen">
                  Participants
                </h3>
                <p className="break-words text-xs text-hunter-green">
                  {form.participants
                    .map((participant) => participant.name.trim())
                    .filter(Boolean)
                    .join(', ') || 'No participant names entered yet.'}
                </p>
                <p className="text-xs text-hunter-green/75">
                  Add up to {MAX_PARTICIPANTS} participants.
                </p>
              </div>
              <button
                ref={participantTriggerRef}
                type="button"
                onClick={() => setParticipantsOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-hunter-green/40 px-3 py-2 text-sm font-semibold text-hunter-green transition hover:bg-lime-cream/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hunter-green"
              >
                Manage participants
              </button>
            </section>
          )}
        </div>
      </div>

      {isStudent && typeof document !== 'undefined' && createPortal(
        <PopupPresence show={participantsOpen}>
          {participantsOpen && (
            <div
              className="fixed inset-0 z-[130] flex items-center justify-center bg-evergreen/60 p-4"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                  setParticipantsOpen(false)
                }
              }}
            >
          <section
            ref={participantDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="reservation-participants-title"
            className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-palm-leaf/30 bg-white shadow-2xl"
          >
            <header className="flex shrink-0 items-center justify-between gap-4 border-b border-palm-leaf/20 px-5 py-4">
              <div>
                <h2
                  id="reservation-participants-title"
                  className="text-lg font-bold text-evergreen"
                >
                  Participants
                </h2>
                <p className="mt-1 text-sm text-hunter-green">
                  Add up to {MAX_PARTICIPANTS} students with their ID numbers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setParticipantsOpen(false)}
                aria-label="Close participants"
                className="rounded-lg p-2 text-hunter-green transition hover:bg-palm-leaf/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hunter-green"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </header>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 md:p-5">
              <div className="grid gap-3 md:grid-cols-2">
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
                        pattern=".*\S.*"
                        title="Enter a participant name."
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
              </div>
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
            <footer className="flex shrink-0 justify-end border-t border-palm-leaf/20 px-5 py-4">
              <button
                type="button"
                onClick={finishParticipantEditing}
                className="rounded-lg bg-hunter-green px-4 py-2 text-sm font-semibold text-white transition hover:bg-evergreen focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hunter-green focus-visible:ring-offset-2"
              >
                Done
              </button>
            </footer>
          </section>
            </div>
          )}
        </PopupPresence>,
        document.body,
      )}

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
