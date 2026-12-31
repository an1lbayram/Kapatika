import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ensureToolset, sha256 } from '../../scripts/winCodeSign-toolset.mjs'

const good = (): Map<string, Buffer> =>
  new Map([
    ['rcedit-x64.exe', Buffer.from('rcedit 64')],
    ['rcedit-ia32.exe', Buffer.from('rcedit 32')],
    ['windows-10/x64/signtool.exe', Buffer.from('signtool')],
  ])

const expected = Object.fromEntries([...good()].map(([rel, data]) => [rel, sha256(data)]))

describe('winCodeSign toolset verification', () => {
  let cacheRoot: string
  let targetDir: string

  beforeEach(() => {
    cacheRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'kapatika-wcs-'))
    targetDir = path.join(cacheRoot, 'winCodeSign-2.6.0')
  })
  afterEach(() => fs.rmSync(cacheRoot, { recursive: true, force: true }))

  const run = (files: Map<string, Buffer>) => {
    const fetchFiles = vi.fn(async () => files)
    const done = ensureToolset({ targetDir, expected, fetchFiles, log: () => {} })
    return { done, fetchFiles }
  }

  it('installs files that match the pinned checksums', async () => {
    await run(good()).done
    expect(fs.readFileSync(path.join(targetDir, 'rcedit-x64.exe'), 'utf8')).toBe('rcedit 64')
    expect(
      fs.readFileSync(path.join(targetDir, 'winCodeSign/windows-10/x64/signtool.exe'), 'utf8'),
    ).toBe('signtool')
    expect(fs.readdirSync(cacheRoot)).toEqual(['winCodeSign-2.6.0'])
  })

  it.each(['rcedit-x64.exe', 'windows-10/x64/signtool.exe'])(
    'stops on a tampered %s and leaves nothing in the cache',
    async (rel) => {
      const files = good()
      files.set(rel, Buffer.from('tampered'))
      await expect(run(files).done).rejects.toThrow(`SHA-256 mismatch: ${rel}`)
      expect(fs.readdirSync(cacheRoot)).toEqual([])
    },
  )

  it('stops on a missing file', async () => {
    const files = good()
    files.delete('rcedit-ia32.exe')
    await expect(run(files).done).rejects.toThrow('missing: rcedit-ia32.exe')
    expect(fs.readdirSync(cacheRoot)).toEqual([])
  })

  it('stops on an extra file, including one that points outside the folder', async () => {
    const files = good()
    files.set('../../evil.exe', Buffer.from('evil'))
    await expect(run(files).done).rejects.toThrow('unexpected file: ../../evil.exe')
    expect(fs.readdirSync(cacheRoot)).toEqual([])
  })

  it('does not download again when the cached files match', async () => {
    await run(good()).done
    const second = run(good())
    await second.done
    expect(second.fetchFiles).not.toHaveBeenCalled()
  })

  it.each(['rcedit-x64.exe', 'winCodeSign/rcedit-x64.exe'])(
    'replaces a tampered cached %s with a verified download',
    async (rel) => {
      await run(good()).done
      fs.writeFileSync(path.join(targetDir, rel), 'tampered')
      const second = run(good())
      await second.done
      expect(second.fetchFiles).toHaveBeenCalledOnce()
      expect(fs.readFileSync(path.join(targetDir, rel), 'utf8')).toBe('rcedit 64')
    },
  )

  it('removes a tampered cache even when the new download is bad too', async () => {
    await run(good()).done
    fs.writeFileSync(path.join(targetDir, 'rcedit-x64.exe'), 'tampered')
    await expect(run(new Map()).done).rejects.toThrow('checksum verification failed')
    expect(fs.readdirSync(cacheRoot)).toEqual([])
  })
})

describe('pinned winCodeSign checksums', () => {
  const pinned = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../../scripts/winCodeSign-checksums.json'), 'utf8'),
  )

  it('covers both rcedit files with well-formed SHA-256 values', () => {
    expect(Object.keys(pinned.files)).toEqual(
      expect.arrayContaining(['rcedit-x64.exe', 'rcedit-ia32.exe']),
    )
    for (const hash of Object.values(pinned.files)) expect(hash).toMatch(/^[0-9a-f]{64}$/)
  })
})
