import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

// Expected SHA-256 of every file in the winCodeSign/ folder: see
// winCodeSign-checksums.json.
//
// Source: computed on 2026-12-31 from GitHub's ZIP of the winCodeSign-2.6.0 tag,
// then compared with the winCodeSign-2.6.0.7z release asset, whose own SHA-256
// (cdaec7154dda7cc31f88d886e2489379a0625a737d610b5ae7f62a12f16743a4) is pinned
// inside electron-builder. All Windows binaries, rcedit included, are identical in
// both. Four files differ, so only the ZIP vouches for them: linux/Dockerfile,
// linux/build.sh, linux/osslsigncode and "openssl-ia32/OpenSSL License.txt"
// (line endings only). The two macOS symlinks, libcrypto.dylib and libssl.dylib, are
// pinned as the link text that the ZIP stores for them.
//
// The files are pinned rather than the ZIP, because GitHub generates the ZIP on
// demand and does not promise that its bytes stay the same.
//
// To move to a new version: change VERSION in prefetch-winCodeSign.mjs, hash the
// files of the new tag, compare them with that release's .7z asset, and replace the
// JSON. Never copy the "got" value of a failed check into the JSON without that
// comparison.

// electron-builder expects rcedit in the toolset root on Windows
const ROOT_COPIES = ['rcedit-x64.exe', 'rcedit-ia32.exe']

export function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex')
}

/**
 * Throws unless `files` (Map of relative path -> Buffer) holds exactly the pinned
 * files with exactly the pinned contents.
 */
export function verifyFiles(files, expected) {
  const problems = []
  for (const [rel, want] of Object.entries(expected)) {
    const data = files.get(rel)
    if (!data) {
      problems.push(`missing: ${rel}`)
      continue
    }
    const got = sha256(data)
    if (got !== want) problems.push(`SHA-256 mismatch: ${rel} (expected ${want}, got ${got})`)
  }
  for (const rel of files.keys()) {
    if (!Object.hasOwn(expected, rel)) problems.push(`unexpected file: ${rel}`)
  }
  if (problems.length) {
    throw new Error(`winCodeSign checksum verification failed:\n  ${problems.join('\n  ')}`)
  }
}

function listFiles(dir) {
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => !e.isDirectory())
    .map((e) => path.join(e.parentPath, e.name))
}

/** Returns true only if the cached toolset is complete and every file matches. */
export function isCacheValid(targetDir, expected) {
  try {
    const outBase = path.join(targetDir, 'winCodeSign')
    const files = new Map(
      listFiles(outBase).map((p) => [
        path.relative(outBase, p).split(path.sep).join('/'),
        fs.readFileSync(p),
      ]),
    )
    verifyFiles(files, expected)
    return ROOT_COPIES.every(
      (exe) => sha256(fs.readFileSync(path.join(targetDir, exe))) === expected[exe],
    )
  } catch {
    return false
  }
}

/**
 * Verifies `files` and only then writes them to `targetDir`. Everything goes to a
 * staging folder first, so an interrupted run never leaves a half-written toolset.
 */
export function installToolset(files, targetDir, expected) {
  verifyFiles(files, expected)

  const stagingDir = `${targetDir}.tmp`
  fs.rmSync(stagingDir, { recursive: true, force: true })
  try {
    const outBase = path.join(stagingDir, 'winCodeSign')
    for (const [rel, data] of files) {
      const outPath = path.resolve(outBase, rel)
      const relativeOutPath = path.relative(outBase, outPath)
      if (
        relativeOutPath === '..' ||
        relativeOutPath.startsWith(`..${path.sep}`) ||
        path.isAbsolute(relativeOutPath)
      ) {
        throw new Error(`Zip entry path escapes output directory: ${rel}`)
      }
      fs.mkdirSync(path.dirname(outPath), { recursive: true })
      fs.writeFileSync(outPath, data)
    }
    for (const exe of ROOT_COPIES) {
      fs.copyFileSync(path.join(outBase, exe), path.join(stagingDir, exe))
    }
    fs.rmSync(targetDir, { recursive: true, force: true })
    fs.renameSync(stagingDir, targetDir)
  } finally {
    fs.rmSync(stagingDir, { recursive: true, force: true })
  }
}

/**
 * Makes sure `targetDir` holds the verified toolset. `fetchFiles` downloads it and
 * resolves to a Map of relative path -> Buffer; it is only called when the cache is
 * missing or does not match the pinned checksums.
 */
export async function ensureToolset({ targetDir, expected, fetchFiles, log = console.log }) {
  if (fs.existsSync(targetDir)) {
    if (isCacheValid(targetDir, expected)) {
      log(`[prefetch] ok, checksums match: ${targetDir}`)
      return
    }
    log('[prefetch] cached files do not match the pinned checksums, downloading again')
    fs.rmSync(targetDir, { recursive: true, force: true })
  }
  installToolset(await fetchFiles(), targetDir, expected)
  log(`[prefetch] done, ${Object.keys(expected).length} files verified: ${targetDir}`)
}
