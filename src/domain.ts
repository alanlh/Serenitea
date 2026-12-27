export interface EventInput {
  title: string
  date: string
  allDay: boolean
  start: string
  end: string
}

export interface TaskInput {
  title: string
  due: string
}

interface RecordMetadata {
  id: string
  createdAt: string
  updatedAt: string
}

export type FamilyEvent = EventInput & RecordMetadata
export type Task = TaskInput & RecordMetadata & { completed: boolean }
export type Household = { events: FamilyEvent[]; tasks: Task[] }
export type Backup = Household & { formatVersion: 1; exportedAt: string }

const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/

export function dateKey(date: Date): string {
  return [
    String(date.getFullYear()).padStart(4, '0'),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

export function localDate(value: string) {
  return new Date(value + 'T12:00:00')
}

function validDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && value.slice(0, 4) !== '0000' && dateKey(localDate(value)) === value
}

function validTimestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value
}

export function validateEvent(input: EventInput): EventInput {
  const title = validateTitle(input.title)
  if (!validDate(input.date)) throw new Error('Choose a valid event date.')
  if (typeof input.allDay !== 'boolean') throw new Error('Choose whether the event is all day.')
  if (input.allDay) return { title, date: input.date, allDay: true, start: '', end: '' }
  if (typeof input.start !== 'string' || typeof input.end !== 'string'
    || !timePattern.test(input.start) || !timePattern.test(input.end) || input.end <= input.start) {
    throw new Error('Choose start and end times, with the end after the start on the same day.')
  }
  return { title, date: input.date, allDay: false, start: input.start, end: input.end }
}

export function validateTask(input: TaskInput): TaskInput {
  const title = validateTitle(input.title)
  if (input.due !== '' && !validDate(input.due)) throw new Error('Choose a valid due date or leave it blank.')
  return { title, due: input.due }
}

function validateTitle(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 120) {
    throw new Error('Enter a name between 1 and 120 characters.')
  }
  return value.trim()
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readMetadata(record: Record<string, unknown>, ids: Set<string>): RecordMetadata {
  const { id, createdAt, updatedAt } = record
  if (typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id) || ids.has(id)
    || !validTimestamp(createdAt) || !validTimestamp(updatedAt)) {
    throw new Error('A record has an invalid ID or timestamp, or its ID appears twice.')
  }
  ids.add(id)
  return { id, createdAt, updatedAt }
}

export function parseBackup(text: string): Backup {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new Error('Choose a valid Serenitea JSON backup.')
  }
  if (!isObject(value) || value.formatVersion !== 1 || !validTimestamp(value.exportedAt)
    || !Array.isArray(value.events) || !Array.isArray(value.tasks)) {
    throw new Error('This file is not a supported Serenitea backup.')
  }
  const eventIds = new Set<string>()
  const taskIds = new Set<string>()
  const events = value.events.map((record: unknown): FamilyEvent => {
    if (!isObject(record) || typeof record.title !== 'string' || typeof record.date !== 'string'
      || typeof record.allDay !== 'boolean' || typeof record.start !== 'string' || typeof record.end !== 'string'
      || (record.allDay && (record.start !== '' || record.end !== ''))) {
      throw new Error('The backup contains an invalid event.')
    }
    const { title, date, allDay, start, end } = record
    return { ...readMetadata(record, eventIds), ...validateEvent({ title, date, allDay, start, end }) }
  })
  const tasks = value.tasks.map((record: unknown): Task => {
    if (!isObject(record) || typeof record.title !== 'string' || typeof record.due !== 'string'
      || typeof record.completed !== 'boolean') {
      throw new Error('The backup contains an invalid task.')
    }
    return { ...readMetadata(record, taskIds), ...validateTask({ title: record.title, due: record.due }), completed: record.completed }
  })
  return { formatVersion: 1, exportedAt: value.exportedAt, events, tasks }
}

export function compareEvents(a: FamilyEvent, b: FamilyEvent) {
  return a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.title.localeCompare(b.title)
}

export function upcomingEvents(events: FamilyEvent[], now: Date) {
  const today = dateKey(now)
  const time = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0')
  return events.filter(event => event.date > today || (event.date === today && (event.allDay || event.end > time)))
    .sort(compareEvents)
}

export function outstandingTasks(tasks: Task[]) {
  return tasks.filter(task => !task.completed).sort((a, b) =>
    (a.due || '\uffff').localeCompare(b.due || '\uffff') || a.createdAt.localeCompare(b.createdAt))
}

const shortDateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

export function shortDate(value: string) {
  return shortDateFormat.format(localDate(value))
}

export function eventTime(event: FamilyEvent) {
  if (event.allDay) return 'All day'
  const format = (value: string) => timeFormat.format(new Date('2000-01-01T' + value))
  return format(event.start) + ' – ' + format(event.end)
}
