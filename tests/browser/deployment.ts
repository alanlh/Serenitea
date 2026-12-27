import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import type { AddressInfo } from 'node:net'

const subpath = '/Serenitea/'
const types: Record<string, string> = {
  html: 'text/html', css: 'text/css', js: 'text/javascript',
  json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png',
}

export async function startDeployment(profileRoot: string) {
  const root = await mkdtemp(join(profileRoot, 'release-'))
  const releases = ['prototype-one', 'prototype-two']
  try {
    for (const release of releases) {
      execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', join(root, release)], {
        env: { ...process.env, APP_VERSION: release },
        stdio: 'pipe',
      })
    }
  } catch (error) {
    await rm(root, { recursive: true, force: true })
    throw error
  }
  const latestAssets = join(root, releases[1], 'assets')
  const latestScript = (await readdir(latestAssets)).find(file => file.endsWith('.js'))
  if (!latestScript) throw new Error('Missing entry script in second release.')
  let release = releases[0]
  let failAsset = false
  let failedRequests = 0
  let unavailable = false

  const server = createServer(async (request, response) => {
    const path = new URL(request.url ?? '/', 'http://localhost').pathname
    const file = path.slice(subpath.length) || 'index.html'
    if (unavailable) return response.writeHead(503).end()
    if (!path.startsWith(subpath)) return response.writeHead(404).end()
    if (release === releases[1] && failAsset && file === 'assets/' + latestScript) {
      failedRequests++
      return response.writeHead(503).end()
    }
    try {
      const body = await readFile(join(root, release, file))
      const type = types[file.split('.').pop() ?? ''] ?? 'application/octet-stream'
      return response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(body)
    } catch {
      return response.writeHead(404).end()
    }
  })
  await new Promise<void>((done, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', done)
  })
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}${subpath}`,
    profilePath: (name: string) => resolve(root, name),
    release: (second: boolean, broken = false) => { release = releases[second ? 1 : 0]; failAsset = broken },
    failedRequests: () => failedRequests,
    outage: (offline: boolean) => { unavailable = offline },
    stop: async () => {
      server.closeAllConnections()
      await new Promise<void>((done, reject) => server.close(error => error ? reject(error) : done()))
      await rm(root, { recursive: true, force: true })
    },
  }
}
