import { useEffect, useState } from 'react'
import { Database, Download, RefreshCw, Upload } from 'lucide-react'
import { dateKey, parseBackup } from './domain'
import { appVersion, storageStatus, type PwaState } from './pwa'
import type { HouseholdStore } from './store'

export function Settings({ pwa, store }: { pwa: PwaState; store: HouseholdStore }) {
  const [storage, setStorage] = useState('Checking browser storage…')
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<{ text: string; summary: string }>()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => { void storageStatus(false).then(setStorage) }, [])

  async function prepare(file: File) {
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const text = await file.text()
      const backup = parseBackup(text)
      setPending({ text, summary: `${backup.events.length} events and ${backup.tasks.length} tasks` })
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not read the backup.')
    } finally {
      setBusy(false)
    }
  }

  async function replace() {
    if (!pending) return
    setBusy(true)
    setError('')
    try {
      await store.importBackup(pending.text)
      setMessage('Backup restored.')
      setPending(undefined)
    } catch {
      setError('Could not restore the backup. Your current data is intact.')
    } finally {
      setBusy(false)
    }
  }

  async function download() {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const backup = await store.exportBackup()
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `serenitea-${dateKey(new Date())}.json`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch {
      setError('Could not export your backup.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <header className="page-heading"><h1>Settings</h1></header>
    <div className="settings-grid">
      <section className="panel settings-panel" aria-labelledby="backup-heading">
        <div className="panel-icon"><Database /></div>
        <h2 id="backup-heading">Data &amp; backup</h2>
        <p>Your events and tasks are saved on this device. Export a backup to keep a separate copy.</p>
        <div className="button-row">
          <button className="button primary" onClick={() => void download()} disabled={busy || pwa.applying}><Download size={19} /> Export backup</button>
          <label className="button secondary file-button">
            <Upload size={19} /> Choose backup
            <input type="file" aria-label="Choose backup" accept=".json,application/json" disabled={busy || pwa.applying}
              onChange={e => {
                const file = e.currentTarget.files?.[0]
                e.currentTarget.value = ''
                if (file) {
                  setPending(undefined)
                  void prepare(file)
                }
              }} />
          </label>
        </div>
        {pending && <div className="import-confirm">
          <p>This backup contains {pending.summary}. Restoring it replaces every event and task currently on this device.</p>
          <div className="button-row">
            <button className="button danger" disabled={busy} onClick={() => void replace()}>Replace local data</button>
            <button className="button secondary" disabled={busy} onClick={() => setPending(undefined)}>Cancel</button>
          </div>
        </div>}
        {message && <p role="status">{message}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="settings-divider">
          <p>{storage} Keep a backup in case the browser clears device data.</p>
          <button className="button secondary" onClick={() => void storageStatus(true).then(setStorage)}>Request storage protection</button>
        </div>
      </section>
      <section className="panel settings-panel" aria-labelledby="app-heading">
        <div className="panel-icon"><RefreshCw /></div>
        <h2 id="app-heading">Application</h2>
        <dl className="app-info">
          <dt>Version</dt><dd>{appVersion}</dd>
          <dt>Offline launch</dt><dd>{pwa.ready ? 'Ready' : 'Waiting for setup'}</dd>
          <dt>Updates</dt>
          <dd>{pwa.applying ? 'Applying update…' : pwa.waiting ? 'Update ready' : pwa.checking ? 'Checking…' : 'No update ready'}</dd>
        </dl>
        <div className="button-row">
          {pwa.waiting
            ? <button className="button primary" onClick={pwa.apply} disabled={busy || Boolean(pending) || pwa.applying}>Apply update</button>
            : <button className="button secondary" onClick={pwa.check} disabled={!pwa.online || pwa.checking || pwa.applying}>Check for updates</button>}
        </div>
        {pwa.issue && <p role="status">{pwa.issue}</p>}
      </section>
    </div>
  </>
}
