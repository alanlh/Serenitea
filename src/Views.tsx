import { useState, type ReactNode } from 'react'
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, ListTodo, Plus, Sparkles, Trash2 } from 'lucide-react'
import { compareEvents, dateKey, eventTime, localDate, outstandingTasks, shortDate, upcomingEvents } from './domain'
import type { FamilyEvent, Household, Task } from './domain'

type EventActions = { addEvent: (date: string) => void; editEvent: (event: FamilyEvent) => void }
type TaskActions = { addTask: () => void; editTask: (task: Task) => void; toggleTask: (task: Task) => void }

const weekdayDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
const monthYear = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })
const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const clockFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

export function Dashboard({ data, now, addEvent, editEvent, addTask, editTask, toggleTask, openCalendar, openTasks }:
  EventActions & TaskActions & { data: Household; now: Date; openCalendar: () => void; openTasks: () => void }) {
  const events = upcomingEvents(data.events, now).slice(0, 4)
  const tasks = outstandingTasks(data.tasks).slice(0, 4)
  const clock = clockFormat.formatToParts(now)
  const dayPeriod = clock.find(part => part.type === 'dayPeriod')?.value
  const clockDigits = clock.filter(part => part.type !== 'dayPeriod').map(part => part.value).join('').trim()
  const hour = now.getHours()
  const greeting = hour < 12 ? 'Good morning.' : hour < 18 ? 'Good afternoon.' : 'Good evening.'
  return <>
    <section className="hero" aria-labelledby="greeting">
      <div className="hero-copy">
        <p className="hero-date">{weekdayDate.format(now)}</p>
        <h1 id="greeting">{greeting}</h1>
      </div>
      <div className="hero-time">
        <time dateTime={now.toISOString()} aria-label={clockFormat.format(now)}>{clockDigits} {dayPeriod && <small>{dayPeriod}</small>}</time>
      </div>
    </section>
    <div className="dashboard-grid">
      <section className="panel overview" aria-labelledby="events-overview">
        <PanelHeading icon={<CalendarDays size={22} />} title="Upcoming events" id="events-overview"
          action={<button className="button secondary compact" onClick={() => addEvent(dateKey(now))}><Plus size={19} /> Event</button>} />
        <div className="overview-body">{events.length
          ? <EventList events={events} editEvent={editEvent} />
          : <Empty title="No upcoming events" detail="Add a date to the family calendar." />}</div>
        <button className="button quiet panel-link" onClick={openCalendar}>Open calendar <ArrowRight size={18} /></button>
      </section>
      <section className="panel overview" aria-labelledby="tasks-overview">
        <PanelHeading icon={<ListTodo size={22} />} title="To-do list" id="tasks-overview"
          action={<button className="button secondary compact" onClick={addTask}><Plus size={19} /> Task</button>} />
        <div className="overview-body">{tasks.length
          ? <TaskList tasks={tasks} editTask={editTask} toggleTask={toggleTask} today={dateKey(now)} />
          : <Empty title="You’re all caught up" detail="Add something for the household to do." />}</div>
        <button className="button quiet panel-link" onClick={openTasks}>Open to-do list <ArrowRight size={18} /></button>
      </section>
    </div>
  </>
}

export function Calendar({ events, now, addEvent, editEvent }:
  EventActions & { events: FamilyEvent[]; now: Date }) {
  const today = dateKey(now)
  const [selected, setSelected] = useState(today)
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1, 12))
  const counts = new Map<string, number>()
  for (const event of events) counts.set(event.date, (counts.get(event.date) ?? 0) + 1)
  const days = Array.from({ length: 42 }, (_, index) =>
    new Date(month.getFullYear(), month.getMonth(), index - month.getDay() + 1, 12))
  const selectedEvents = events.filter(event => event.date === selected).sort(compareEvents)
  const nextEvents = upcomingEvents(events, now).slice(0, 5)

  function move(step: number) {
    const next = new Date(month.getFullYear(), month.getMonth() + step, 1, 12)
    setMonth(next)
    setSelected(dateKey(next))
  }

  function select(day: Date) {
    setSelected(dateKey(day))
    setMonth(new Date(day.getFullYear(), day.getMonth(), 1, 12))
  }

  return <>
    <header className="page-heading">
      <h1>Calendar</h1>
      <button className="button primary" onClick={() => addEvent(selected)}><Plus size={21} /> New event</button>
    </header>
    <div className="calendar-layout">
      <section className="panel calendar-panel" aria-labelledby="month-heading">
        <div className="calendar-heading">
          <h2 id="month-heading" aria-live="polite">{monthYear.format(month)}</h2>
          <div className="button-row calendar-controls">
            <button className="button secondary compact" onClick={() => select(now)}>Today</button>
            <button className="button secondary icon-button" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft /></button>
            <button className="button secondary icon-button" aria-label="Next month" onClick={() => move(1)}><ChevronRight /></button>
          </div>
        </div>
        <div className="month-grid">
          {weekdayNames.map(name => <span className="weekday" key={name}>{name}</span>)}
          {days.map(day => {
            const key = dateKey(day)
            const count = counts.get(key) ?? 0
            return <button type="button" key={key} className={`day${day.getMonth() !== month.getMonth() ? ' other-month' : ''}`}
              aria-current={key === today ? 'date' : undefined} aria-pressed={key === selected}
              aria-label={`${weekdayDate.format(day)}${count ? `, ${count} ${count === 1 ? 'event' : 'events'}` : ''}`}
              onClick={() => select(day)}>
              <span>{day.getDate()}</span><span className={count ? 'event-dot visible' : 'event-dot'} />
            </button>
          })}
        </div>
      </section>
      <div className="calendar-agenda">
        <section className="panel agenda-panel" aria-labelledby="day-heading">
          <h2 id="day-heading">{weekdayDate.format(localDate(selected))}</h2>
          {selectedEvents.length
            ? <EventList events={selectedEvents} editEvent={editEvent} showDate={false} />
            : <p className="muted">No events on this day.</p>}
          <button className="button quiet agenda-add" onClick={() => addEvent(selected)}><Plus size={18} /> Add to this day</button>
        </section>
        <section className="panel agenda-panel" aria-labelledby="upcoming-heading">
          <h2 id="upcoming-heading">Coming up</h2>
          {nextEvents.length ? <EventList events={nextEvents} editEvent={editEvent} /> : <p className="muted">No upcoming events.</p>}
        </section>
      </div>
    </div>
  </>
}

export function Tasks({ tasks, today, addTask, editTask, toggleTask, clearCompleted }:
  TaskActions & { tasks: Task[]; today: string; clearCompleted: () => void }) {
  const [showCompleted, setShowCompleted] = useState(true)
  const outstanding = outstandingTasks(tasks)
  const completed = tasks.filter(task => task.completed).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  return <>
    <header className="page-heading">
      <h1>To-do list</h1>
      <button className="button primary" onClick={addTask}><Plus size={21} /> New task</button>
    </header>
    <div className="task-sections">
      <section className="panel task-panel" aria-labelledby="outstanding-heading">
        <div className="list-heading"><h2 id="outstanding-heading">To do <span className="count">{outstanding.length}</span></h2></div>
        {outstanding.length
          ? <TaskList tasks={outstanding} editTask={editTask} toggleTask={toggleTask} today={today} />
          : <Empty title="Nothing on the list" detail="Add a task when there’s something to do." />}
      </section>
      <section className="panel task-panel" aria-labelledby="completed-heading">
        <div className="list-heading">
          <h2 id="completed-heading">Completed <span className="count">{completed.length}</span></h2>
          <div className="button-row">
            <button className="button secondary compact" onClick={() => setShowCompleted(!showCompleted)} aria-expanded={showCompleted} aria-controls="completed-tasks">
              {showCompleted ? 'Hide' : 'Show'}
            </button>
            {completed.length > 0 && <button className="button danger compact" onClick={clearCompleted}><Trash2 size={17} /> Clear completed</button>}
          </div>
        </div>
        <div id="completed-tasks" hidden={!showCompleted}>
          {completed.length
            ? <TaskList tasks={completed} editTask={editTask} toggleTask={toggleTask} today={today} />
            : <p className="muted list-empty">No completed tasks yet.</p>}
        </div>
      </section>
    </div>
  </>
}

function PanelHeading({ icon, title, id, action }: { icon: ReactNode; title: string; id: string; action: ReactNode }) {
  return <div className="panel-heading">
    <div className="panel-title"><span className="panel-icon">{icon}</span><h2 id={id}>{title}</h2></div>
    {action}
  </div>
}

function Empty({ title, detail }: { title: string; detail: string }) {
  return <div className="empty">
    <span className="empty-icon"><Sparkles size={23} strokeWidth={1.5} /></span>
    <div><p>{title}</p><p className="muted">{detail}</p></div>
  </div>
}

function EventList({ events, editEvent, showDate = true }: Pick<EventActions, 'editEvent'> & { events: FamilyEvent[]; showDate?: boolean }) {
  return <ul className="entry-list">{events.map(event => <li key={event.id}>
    <button className="entry-button event-entry" onClick={() => editEvent(event)}>
      {showDate && <span className="date-chip">{shortDate(event.date)}</span>}
      <span className="entry-label"><strong>{event.title}</strong><small>{eventTime(event)}</small></span>
      <ChevronRight size={18} className="entry-chevron" />
    </button>
  </li>)}</ul>
}

function TaskList({ tasks, editTask, toggleTask, today }: Pick<TaskActions, 'editTask' | 'toggleTask'> & { tasks: Task[]; today: string }) {
  return <ul className="entry-list">{tasks.map(task => {
    const overdue = !task.completed && task.due && task.due < today
    return <li key={task.id} className={task.completed ? 'task-entry done' : 'task-entry'}>
      <label className="task-check">
        <input type="checkbox" checked={task.completed} onChange={() => toggleTask(task)}
          aria-label={`${task.completed ? 'Reopen' : 'Complete'} ${task.title}`} />
      </label>
      <button className="entry-button" onClick={() => editTask(task)}>
        <span className="entry-label"><strong>{task.title}</strong>
          {task.due && <small className={overdue ? 'overdue' : undefined}>{overdue ? 'Overdue · ' : 'Due '}{shortDate(task.due)}</small>}
        </span>
        <ChevronRight size={18} className="entry-chevron" />
      </button>
    </li>
  })}</ul>
}
