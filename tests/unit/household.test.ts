import 'fake-indexeddb/auto'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHouseholdStore } from '../../src/store'
import { parseBackup, upcomingEvents, validateEvent } from '../../src/domain'

const event = { title: 'Lunch', date: '2028-02-29', allDay: false, start: '12:00', end: '13:00' }

test('CRUD persists across IndexedDB connections and preserves metadata', async () => {
  const name = 'crud-test'
  const first = createHouseholdStore(name)
  await first.saveEvent(event)
  await first.saveTask({ title: 'Call home', due: '' })
  const initial = await first.exportBackup()
  first.close()

  const second = createHouseholdStore(name)
  const [savedEvent] = initial.events
  const [savedTask] = initial.tasks
  await second.completeTask(savedTask.id, true)
  await second.saveTask({ title: 'Call the neighbours', due: event.date }, savedTask.id)
  await second.saveEvent({ ...event, title: 'Family lunch' }, savedEvent.id)
  const updated = await second.exportBackup()
  assert.equal(updated.events[0].createdAt, savedEvent.createdAt)
  assert.equal(updated.events[0].title, 'Family lunch')
  assert.equal(updated.tasks[0].title, 'Call the neighbours')
  assert.equal(updated.tasks[0].completed, true)
  await second.deleteEvent(savedEvent.id)
  await second.clearCompleted()
  const empty = await second.exportBackup()
  assert.deepEqual([empty.events, empty.tasks], [[], []])
  second.close()
})

test('backup replacement round-trips records and rejects invalid imports before writing', async () => {
  const source = createHouseholdStore('backup-source')
  const target = createHouseholdStore('backup-target')
  await source.saveEvent(event)
  await source.saveTask({ title: 'Take bins out', due: event.date })
  await target.saveTask({ title: 'Replace me', due: '' })
  const backup = await source.exportBackup()
  assert.deepEqual(parseBackup(JSON.stringify(backup)), backup)
  await target.importBackup(JSON.stringify(backup))
  await assert.rejects(target.importBackup(JSON.stringify({ ...backup, events: [backup.events[0], backup.events[0]] })))
  await assert.rejects(target.importBackup(JSON.stringify({ ...backup, tasks: [{ ...backup.tasks[0], due: '2027-02-29' }] })))
  await assert.rejects(target.importBackup('broken-json'))
  const after = await target.exportBackup()
  assert.deepEqual(after.events, backup.events)
  assert.deepEqual(after.tasks, backup.tasks)
  source.close()
  target.close()
})

test('calendar rejects impossible dates and reversed times and filters past events', () => {
  assert.throws(() => validateEvent({ ...event, date: '2027-02-29' }))
  assert.throws(() => validateEvent({ ...event, start: '14:00' }))
  assert.equal(validateEvent({ ...event, allDay: true }).start, '')
  const saved = { ...event, id: '0', createdAt: '', updatedAt: '' }
  const allDay = { ...saved, id: '1', allDay: true, start: '', end: '' }
  const tomorrow = { ...saved, id: '2', date: '2028-03-01' }
  assert.deepEqual(upcomingEvents([saved, tomorrow, allDay], new Date(2028, 1, 29, 13)), [allDay, tomorrow])
})
