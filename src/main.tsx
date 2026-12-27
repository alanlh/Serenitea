import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CalendarDays, House, ListTodo, Settings as SettingsIcon, Wifi, WifiOff } from 'lucide-react'
import { Editor, type Editing } from './Editors'
import { Settings } from './Settings'
import { Calendar, Dashboard, Tasks } from './Views'
import { dateKey, type FamilyEvent, type Household, type Task } from './domain'
import { appScope, storageStatus, usePwa } from './pwa'
import { createHouseholdStore } from './store'
import './styles.css'

const store = createHouseholdStore('serenitea:' + appScope)
const navigation = [
  { id: 'home', label: 'Home', icon: House },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'tasks', label: 'To-do list', icon: ListTodo },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
] as const
type View = typeof navigation[number]['id']

function App() {
  const [view, setView] = useState<View>('home')
  const [data, setData] = useState<Household>()
  const [dataError, setDataError] = useState(false)
  const [actionError, setActionError] = useState('')
  const [editing, setEditing] = useState<Editing>()
  const [now, setNow] = useState(() => new Date())
  const pwa = usePwa()
  const askedForStorage = useRef(false)
  const editorOpener = useRef<HTMLElement | null>(null)
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    const subscription = store.watch().subscribe({ next: setData, error: () => setDataError(true) })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    let timer: number
    function tick() {
      window.clearTimeout(timer)
      const date = new Date()
      setNow(date)
      timer = window.setTimeout(tick, 60000 - date.getTime() % 60000)
    }
    tick()
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])

  useEffect(() => { window.scrollTo(0, 0) }, [view, editing])

  function go(next: View) {
    if (editing || pwa.applying) return
    setActionError('')
    setView(next)
  }

  function openEditor(editor: Editing) {
    editorOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setActionError('')
    setEditing(editor)
    window.requestAnimationFrame(() => main.current?.focus())
  }

  function closeEditor() {
    setEditing(undefined)
    window.requestAnimationFrame(() => {
      if (editorOpener.current?.isConnected) editorOpener.current.focus()
      else main.current?.focus()
    })
  }

  async function run(action: () => Promise<unknown>) {
    setActionError('')
    try {
      await action()
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not save the change.')
    }
  }

  const eventActions = {
    addEvent: (date: string) => openEditor({ kind: 'event', date }),
    editEvent: (record: FamilyEvent) => openEditor({ kind: 'event', date: record.date, record }),
  }
  const taskActions = {
    addTask: () => openEditor({ kind: 'task' }),
    editTask: (record: Task) => openEditor({ kind: 'task', record }),
    toggleTask: (task: Task) => void run(() => store.completeTask(task.id, !task.completed)),
  }

  return <div className={editing ? 'app editing' : 'app'} onClick={() => {
    if (!askedForStorage.current) {
      askedForStorage.current = true
      void storageStatus(true)
    }
  }}>
    <aside className="sidebar">
      <div className="brand"><img src={import.meta.env.BASE_URL + 'icons/icon-192.png'} alt="" width="44" height="44" /><span>Serenitea</span></div>
      {!editing && <nav aria-label="Main navigation">{navigation.map(({ id, label, icon: Icon }) =>
        <button key={id} aria-current={view === id ? 'page' : undefined} disabled={pwa.applying} onClick={() => go(id)}>
          <Icon size={21} strokeWidth={1.8} /><span>{label}</span>
          {id === 'settings' && pwa.waiting && <span className="update-dot" aria-label="Update ready" />}
        </button>)}</nav>}
      <div className="connection" title={pwa.online ? 'Device reports a network connection' : 'Device is offline'}>
        {pwa.online ? <Wifi size={17} /> : <WifiOff size={17} />}
        <span>{pwa.online ? 'Online' : 'Offline'}</span>
      </div>
    </aside>
    <main ref={main} tabIndex={-1} className="content">
      {actionError && <p className="error" role="alert">{actionError}</p>}
      {dataError
        ? <p className="error" role="alert">Local data could not be opened. Check that browser storage is available and reopen Serenitea.</p>
        : !data && <p role="status">Opening your household data…</p>}
      {data && !dataError && <>
        {editing && <Editor editing={editing} close={closeEditor} store={store} />}
        <div hidden={Boolean(editing)}>
          {view === 'home' && <Dashboard data={data} now={now} {...eventActions} {...taskActions}
            openCalendar={() => go('calendar')} openTasks={() => go('tasks')} />}
          {view === 'calendar' && <Calendar events={data.events} now={now} {...eventActions} />}
          {view === 'tasks' && <Tasks tasks={data.tasks} today={dateKey(now)} {...taskActions} clearCompleted={() => {
            if (window.confirm('Delete all completed tasks?')) void run(store.clearCompleted)
          }} />}
        </div>
      </>}
      {view === 'settings' && <Settings pwa={pwa} store={store} />}
    </main>
  </div>
}

createRoot(document.getElementById('root')!).render(<App />)
