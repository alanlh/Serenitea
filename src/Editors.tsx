import { useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, CalendarDays, ListTodo, Trash2 } from 'lucide-react'
import type { EventInput, FamilyEvent, Task, TaskInput } from './domain'
import type { HouseholdStore } from './store'

export type Editing =
  | { kind: 'event'; date: string; record?: FamilyEvent }
  | { kind: 'task'; record?: Task }

export function Editor({ editing, close, store }: { editing: Editing; close: () => void; store: HouseholdStore }) {
  const event = editing.kind === 'event' ? editing.record : undefined
  const task = editing.kind === 'task' ? editing.record : undefined
  const [title, setTitle] = useState(event?.title ?? task?.title ?? '')
  const [date, setDate] = useState(editing.kind === 'event' ? event?.date ?? editing.date : task?.due ?? '')
  const [allDay, setAllDay] = useState(event?.allDay ?? true)
  const [start, setStart] = useState(event?.start || '09:00')
  const [end, setEnd] = useState(event?.end || '10:00')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const isEvent = editing.kind === 'event'
  const noun = isEvent ? 'event' : 'task'

  async function commit(action: () => Promise<unknown>) {
    setError('')
    setBusy(true)
    try {
      await action()
      close()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not save the change.')
    } finally {
      setBusy(false)
    }
  }

  function submit(formEvent: FormEvent) {
    formEvent.preventDefault()
    const eventInput: EventInput = { title, date, allDay, start, end }
    const taskInput: TaskInput = { title, due: date }
    void commit(() => isEvent ? store.saveEvent(eventInput, event?.id) : store.saveTask(taskInput, task?.id))
  }

  function remove() {
    const record = editing.record
    if (!record || !window.confirm(`Delete “${record.title}”?`)) return
    void commit(() => isEvent ? store.deleteEvent(record.id) : store.deleteTask(record.id))
  }

  return (
    <section className="editor">
      <button className="button quiet" onClick={close} disabled={busy}><ArrowLeft size={19} /> Back</button>
      <form className="panel editor-form" onSubmit={submit} aria-labelledby="editor-heading">
        <div className="panel-icon">{isEvent ? <CalendarDays /> : <ListTodo />}</div>
        <h1 id="editor-heading">{editing.record ? 'Edit' : 'New'} {noun}</h1>
        <fieldset disabled={busy}>
          <Field label={isEvent ? 'Event name' : 'Task name'}>
            <input type="text" required maxLength={120} value={title} onChange={e => setTitle(e.target.value)} />
          </Field>
          <Field label={isEvent ? 'Date' : 'Due date'} optional={!isEvent}>
            <input type="date" required={isEvent} value={date} onChange={e => setDate(e.target.value)} />
          </Field>
          {!isEvent && date && <button type="button" className="button quiet" onClick={() => setDate('')}>Remove due date</button>}
          {isEvent && <>
            <label className="toggle"><input type="checkbox" checked={allDay} onChange={e => setAllDay(e.target.checked)} /> All day</label>
            {!allDay && <div className="time-fields">
              <Field label="Start time"><input type="time" required value={start} onChange={e => setStart(e.target.value)} /></Field>
              <Field label="End time"><input type="time" required value={end} onChange={e => setEnd(e.target.value)} /></Field>
            </div>}
          </>}
          {error && <p className="error" role="alert">{error}</p>}
          <div className="form-actions">
            <button type="submit" className="button primary">{busy ? 'Saving…' : `Save ${noun}`}</button>
            <button type="button" className="button secondary" onClick={close}>Cancel</button>
            {editing.record && <button type="button" className="button danger" onClick={remove}><Trash2 size={18} /> Delete {noun}</button>}
          </div>
        </fieldset>
      </form>
    </section>
  )
}

function Field({ label, optional, children }: { label: string; optional?: boolean; children: ReactNode }) {
  return <label className="field"><span>{label} {optional && <small>(optional)</small>}</span>{children}</label>
}
