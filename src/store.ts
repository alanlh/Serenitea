import Dexie, { liveQuery, type Table } from 'dexie'
import { parseBackup, validateEvent, validateTask } from './domain'
import type { Backup, EventInput, FamilyEvent, Household, Task, TaskInput } from './domain'

function newId() {
  return Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), byte =>
    byte.toString(16).padStart(2, '0')).join('')
}

export function createHouseholdStore(name: string) {
  const db = new Dexie(name)
  // Keep version 1 declared when adding a later Dexie schema version.
  db.version(1).stores({ events: 'id', tasks: 'id' })
  const events: Table<FamilyEvent, string> = db.table('events')
  const tasks: Table<Task, string> = db.table('tasks')

  function snapshot(): Promise<Household> {
    return db.transaction('r', events, tasks, async () => ({
      events: await events.toArray(),
      tasks: await tasks.toArray(),
    }))
  }

  async function saveEvent(input: EventInput, id?: string) {
    const event = validateEvent(input)
    const now = new Date().toISOString()
    if (id) {
      if (!await events.update(id, { ...event, updatedAt: now })) throw new Error('This event has been removed.')
    } else {
      await events.add({ ...event, id: newId(), createdAt: now, updatedAt: now })
    }
  }

  async function saveTask(input: TaskInput, id?: string) {
    const task = validateTask(input)
    const now = new Date().toISOString()
    if (id) {
      if (!await tasks.update(id, { ...task, updatedAt: now })) throw new Error('This task has been removed.')
    } else {
      await tasks.add({ ...task, id: newId(), completed: false, createdAt: now, updatedAt: now })
    }
  }

  async function completeTask(id: string, completed: boolean) {
    if (!await tasks.update(id, { completed, updatedAt: new Date().toISOString() })) {
      throw new Error('This task has been removed.')
    }
  }

  async function exportBackup(): Promise<Backup> {
    return { formatVersion: 1, exportedAt: new Date().toISOString(), ...await snapshot() }
  }

  async function importBackup(text: string) {
    const backup = parseBackup(text)
    await db.transaction('rw', events, tasks, async () => {
      await events.clear()
      await tasks.clear()
      await events.bulkAdd(backup.events)
      await tasks.bulkAdd(backup.tasks)
    })
  }

  return {
    watch: () => liveQuery(snapshot),
    saveEvent,
    saveTask,
    completeTask,
    deleteEvent: (id: string) => events.delete(id),
    deleteTask: (id: string) => tasks.delete(id),
    clearCompleted: () => tasks.filter(task => task.completed).delete(),
    exportBackup,
    importBackup,
    close: () => db.close(),
  }
}

export type HouseholdStore = ReturnType<typeof createHouseholdStore>
