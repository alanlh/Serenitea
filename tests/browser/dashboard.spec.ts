import { readFile } from 'node:fs/promises'
import { chromium, expect, test, type Page } from '@playwright/test'
import { startDeployment } from './deployment'

let deployment: Awaited<ReturnType<typeof startDeployment>>

test.beforeAll(async () => { deployment = await startDeployment(process.cwd()) })
test.afterAll(async () => { await deployment?.stop() })
test.beforeEach(() => deployment.release(false))

const nav = (page: Page, label: string) => page.getByRole('navigation').getByRole('button', { name: label, exact: true })

async function installed(page: Page) {
  await page.goto(deployment.url)
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
}

async function addTask(page: Page, name: string) {
  await page.getByRole('button', { name: 'New task' }).click()
  await page.getByLabel('Task name').fill(name)
  await page.getByRole('button', { name: 'Save task' }).click()
  await expect(page.getByRole('button', { name, exact: true })).toBeVisible()
}

test('offline calendar and task CRUD, reload, and Files-style backup round-trip', async ({ page, context }) => {
  await page.clock.setFixedTime(new Date('2026-12-27T10:00:00Z'))
  await installed(page)
  await context.setOffline(true)
  await nav(page, 'Calendar').click()
  const heading = page.locator('#month-heading')
  const initialMonth = await heading.textContent()
  await page.getByRole('button', { name: 'Next month' }).click()
  await expect(heading).not.toHaveText(initialMonth!)
  await page.getByRole('button', { name: 'Today', exact: true }).click()
  await expect(heading).toHaveText(initialMonth!)
  await page.getByRole('button', { name: 'New event' }).click()
  await page.getByLabel('Event name').fill('Family lunch')
  await page.getByRole('button', { name: 'Save event' }).click()
  const day = page.getByRole('region', { name: /\w+, \w+ \d+/ })
  await expect(day.getByText('Family lunch')).toBeVisible()
  await day.getByRole('button', { name: /Family lunch/ }).click()
  await page.getByLabel('Event name').fill('Sunday lunch')
  await page.getByLabel('All day').uncheck()
  await page.getByLabel('Start time').fill('12:30')
  await page.getByLabel('End time').fill('13:30')
  await page.getByRole('button', { name: 'Save event' }).click()
  await expect(day.getByRole('button', { name: /Sunday lunch.*12:30/ })).toBeVisible()

  await nav(page, 'To-do list').click()
  await addTask(page, 'Take bins out')
  await page.getByRole('button', { name: 'Take bins out' }).click()
  await page.getByLabel('Task name').fill('Take recycling out')
  await page.getByLabel('Due date').fill('2099-10-15')
  await page.getByRole('button', { name: 'Save task' }).click()
  await page.getByRole('checkbox', { name: 'Complete Take recycling out' }).click()
  await expect(page.getByRole('checkbox', { name: 'Reopen Take recycling out' })).toBeChecked()
  await page.getByRole('button', { name: 'Hide', exact: true }).click()
  await expect(page.getByText('Take recycling out')).toBeHidden()
  await page.getByRole('button', { name: 'Show', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: 'Reopen Take recycling out' })).toBeChecked()
  await addTask(page, 'Water plants')

  await page.reload()
  await expect(page.getByRole('button', { name: 'Water plants' })).toBeVisible()
  await nav(page, 'Settings').click()
  await expect(page.getByText('Ready', { exact: true })).toBeVisible()
  const downloadEvent = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export backup' }).click()
  const downloaded = await downloadEvent
  const backupFile = await downloaded.path()
  const backup = JSON.parse(await readFile(backupFile, 'utf8'))
  expect(backup.formatVersion).toBe(1)
  expect(backup.events.map((event: { title: string }) => event.title)).toEqual(['Sunday lunch'])
  expect(backup.tasks).toHaveLength(2)
  const picker = page.getByLabel('Choose backup')
  await picker.setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{"formatVersion":1}') })
  await expect(page.getByRole('alert')).toContainText('not a supported')
  await nav(page, 'To-do list').click()
  await expect(page.getByRole('checkbox', { name: 'Reopen Take recycling out' })).toBeChecked()
  await page.getByRole('button', { name: 'Water plants' }).click()
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Delete task' }).click()
  await expect(page.getByText('Water plants')).toBeHidden()
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Clear completed' }).click()
  await expect(page.getByText('No completed tasks yet.')).toBeVisible()
  await nav(page, 'Calendar').click()
  const lunchEntries = page.getByText('Sunday lunch', { exact: true })
  await expect(lunchEntries).toHaveCount(2)
  await day.getByRole('button', { name: /Sunday lunch/ }).click()
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Delete event' }).click()
  await expect(lunchEntries).toHaveCount(0)

  await nav(page, 'Settings').click()
  await picker.setInputFiles({ name: 'restore.json', mimeType: 'application/json', buffer: await readFile(backupFile) })
  await expect(page.getByText(/Restoring it replaces every event and task/)).toBeVisible()
  await page.getByRole('button', { name: 'Replace local data' }).click()
  await expect(page.getByText('Backup restored.')).toBeVisible()
  await nav(page, 'Calendar').click()
  await expect(day.getByText('Sunday lunch')).toBeVisible()
  await nav(page, 'To-do list').click()
  await expect(page.getByRole('checkbox', { name: 'Reopen Take recycling out' })).toBeChecked()
  await expect(page.getByRole('button', { name: 'Water plants' })).toBeVisible()
})

test('production starts with a closed browser profile and every required resource cached', async () => {
  const profile = deployment.profilePath('persistent-profile')
  const options = { channel: process.env.PW_CHANNEL, timezoneId: 'UTC' }
  let context = await chromium.launchPersistentContext(profile, options)
  try {
    const page = context.pages()[0]
    await installed(page)
    await nav(page, 'To-do list').click()
    await addTask(page, 'After restart')
    await context.close()
    deployment.outage(true)
    context = await chromium.launchPersistentContext(profile, { ...options, offline: true })
    const reopened = context.pages()[0]
    await reopened.goto(deployment.url)
    await expect(reopened.getByRole('button', { name: 'After restart' })).toBeVisible()
    expect(await reopened.evaluate(async () => {
      const manifestResponse = await fetch('./manifest.webmanifest')
      const manifest = await manifestResponse.json()
      const urls = [
        './index.html', './manifest.webmanifest', document.querySelector<HTMLLinkElement>('[rel=apple-touch-icon]')!.href,
        document.querySelector<HTMLLinkElement>('[rel=stylesheet]')!.href,
        document.querySelector<HTMLScriptElement>('script[type=module]')!.src,
        ...manifest.icons.map((icon: { src: string }) => icon.src),
      ]
      const results = await Promise.all(urls.map(async url => (await fetch(url)).ok))
      const scope = (await navigator.serviceWorker.getRegistration())?.scope
      const startUrl = new URL(manifest.start_url, manifestResponse.url)
      const id = manifest.id ? new URL(manifest.id, startUrl.origin) : startUrl
      return { cached: results.every(Boolean), standalone: manifest.display, scope, id: id.href }
    })).toEqual({ cached: true, standalone: 'standalone', scope: deployment.url, id: deployment.url })
    await nav(reopened, 'To-do list').click()
    await addTask(reopened, 'Created after offline launch')
  } finally {
    await context.close()
    deployment.outage(false)
  }
})

test('failed update keeps old app offline, recovered update waits during editing and preserves data', async ({ page, context }) => {
  await installed(page)
  await nav(page, 'To-do list').click()
  await addTask(page, 'Keep across releases')
  await nav(page, 'Settings').click()
  await expect(page.getByText('prototype-one', { exact: true })).toBeVisible()
  deployment.release(true, true)
  await page.getByRole('button', { name: 'Check for updates' }).click()
  await expect.poll(deployment.failedRequests).toBeGreaterThan(0)
  await expect(page.getByText(/app files could not be downloaded/)).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText('Keep across releases')).toBeVisible()
  await nav(page, 'Settings').click()
  await expect(page.getByText('prototype-one', { exact: true })).toBeVisible()
  await nav(page, 'To-do list').click()
  await page.getByRole('button', { name: 'Keep across releases' }).click()
  await page.getByLabel('Task name').fill('Keep my changes')
  deployment.release(true)
  await context.setOffline(false)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting))).toBe(true)
  await expect(page.getByLabel('Task name')).toHaveValue('Keep my changes')
  await page.getByRole('button', { name: 'Save task' }).click()
  await nav(page, 'Settings Update ready').click()
  await expect(page.getByText('prototype-one', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Apply update' }).click()
  await expect(page.getByRole('button', { name: 'Keep my changes' })).toBeVisible()
  await nav(page, 'Settings').click()
  await expect(page.getByText('prototype-two', { exact: true })).toBeVisible()
  await expect(page.getByText('No update ready', { exact: true })).toBeVisible()
})

for (const [width, height] of [[1024, 768], [768, 1024], [1366, 768], [390, 844]]) {
  test(`touch layout fits ${width}×${height}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true })
    try {
      const page = await context.newPage()
      await page.goto(deployment.url)
      await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible()
      for (const name of ['Calendar', 'To-do list', 'Settings']) {
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
        await nav(page, name).tap()
      }
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      await nav(page, 'Calendar').tap()
      await expect(page.getByRole('button', { name: 'Today', exact: true })).toHaveJSProperty('offsetHeight', 46)
      await page.getByRole('button', { name: 'New event' }).tap()
      await expect(page.getByRole('heading', { name: 'New event' })).toBeVisible()
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    } finally {
      await context.close()
    }
  })
}
