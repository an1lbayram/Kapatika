import https from 'node:https'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import AdmZip from 'adm-zip'
import { ensureToolset } from './winCodeSign-toolset.mjs'

const VERSION = '2.6.0'
const URL =
  'https://github.com/electron-userland/electron-builder-binaries/archive/refs/tags/winCodeSign-2.6.0.zip'

function localAppData() {
  return process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
}

const cacheRoot = path.join(localAppData(), 'electron-builder', 'Cache', 'winCodeSign')
const targetDir = path.join(cacheRoot, `winCodeSign-${VERSION}`)

function download(url, destFile) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(destFile)
    https
      .get(url, (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          file.close()
          fs.unlinkSync(destFile)
          resolve(download(res.headers.location, destFile))
          return
        }
        if (res.statusCode !== 200) {
          reject(new Error(`Download failed: ${res.statusCode}`))
          return
        }
        res.pipe(file)
        file.on('finish', () => file.close(resolve))
      })
      .on('error', (err) => reject(err))
  })
}

const checksums = JSON.parse(
  fs.readFileSync(new globalThis.URL('./winCodeSign-checksums.json', import.meta.url), 'utf8'),
)

async function fetchFiles() {
  fs.mkdirSync(cacheRoot, { recursive: true })
  const zipPath = path.join(cacheRoot, `winCodeSign-${VERSION}.zip`)
  try {
    console.log(`[prefetch] downloading ${URL}`)
    await download(URL, zipPath)

    const prefix = `electron-builder-binaries-winCodeSign-${VERSION}/winCodeSign/`
    const entries = new AdmZip(zipPath)
      .getEntries()
      .filter((e) => e.entryName.startsWith(prefix) && !e.isDirectory)
    if (!entries.length) throw new Error('Zip icinde winCodeSign icerigi bulunamadi.')
    return new Map(entries.map((e) => [e.entryName.slice(prefix.length), e.getData()]))
  } finally {
    fs.rmSync(zipPath, { force: true })
  }
}

async function main() {
  if (checksums.version !== VERSION) {
    throw new Error(`winCodeSign-checksums.json is for ${checksums.version}, not ${VERSION}`)
  }
  await ensureToolset({ targetDir, expected: checksums.files, fetchFiles })
}

main().catch((e) => {
  console.error(`[prefetch] failed: ${e instanceof Error ? e.message : String(e)}`)
  process.exit(1)
})

