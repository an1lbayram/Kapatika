import { app, BrowserWindow, ipcMain, shell } from 'electron'
import path from 'node:path'
import fs from 'node:fs'
import { execFile } from 'node:child_process'
import { SHUTDOWN_STATE_FILE_NAME, type ApiResult, type ShutdownPlan, type ShutdownState } from './shared'

let mainWindow: BrowserWindow | null = null

let prewaitTimer: NodeJS.Timeout | null = null
let state: ShutdownState = { kind: 'idle' }

function getStateFilePath(): string {
  return path.join(app.getPath('userData'), SHUTDOWN_STATE_FILE_NAME)
}

// Durumu diske yazar (idle ise dosyayı temizler). Hatalar sessizce yutulur:
// bu kalıcılık en iyi çaba ile çalışan, kritik olmayan bir yardımcıdır.
function persistState(): void {
  try {
    if (state.kind === 'idle') {
      fs.rmSync(getStateFilePath(), { force: true })
    } else {
      fs.writeFileSync(getStateFilePath(), JSON.stringify(state))
    }
  } catch {
    // Diske yazılamazsa uygulama normal çalışmasına devam eder.
  }
}

// Önceki oturumdan kalan durumu okur. Sadece OS seviyesinde hâlâ süren bir
// "scheduled" shutdown /t zamanlayıcısı varsa ve hedef zaman henüz geçmemişse
// geri yüklenir; "prewait" durumu OS'e hiç ulaşmadığı için kurtarılamaz.
function restorePersistedState(): void {
  try {
    const raw = fs.readFileSync(getStateFilePath(), 'utf-8')
    const loaded = JSON.parse(raw) as ShutdownState
    if (loaded.kind === 'scheduled' && loaded.targetEpochMs > Date.now()) {
      state = loaded
      return
    }
  } catch {
    // Dosya yoksa veya bozuksa kurtarılacak bir şey yoktur.
  }
  persistState()
}

function runShutdown(args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    execFile('shutdown', args, { windowsHide: true }, (error, stdout, stderr) => {
      const anyErr = error as (Error & { code?: number }) | null
      resolve({
        code: typeof anyErr?.code === 'number' ? anyErr.code : 0,
        stdout: (stdout ?? '').toString(),
        stderr: (stderr ?? '').toString(),
      })
    })
  })
}

function planLikeLegacy(totalSeconds: number): ShutdownPlan {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    throw new Error('Süre 0\'dan büyük olmalı.')
  }
  if (totalSeconds > 600) {
    return { totalSeconds, preWaitSeconds: totalSeconds - 600, shutdownTSeconds: 600 }
  }
  return { totalSeconds, preWaitSeconds: 0, shutdownTSeconds: totalSeconds }
}

async function scheduleShutdown(totalSeconds: number): Promise<ShutdownPlan> {
  // Always cancel any existing timer or OS-level shutdown before scheduling new one
  await cancelShutdown()

  const plan = planLikeLegacy(totalSeconds)

  if (plan.preWaitSeconds > 0) {
    const endsAt = Date.now() + plan.preWaitSeconds * 1000
    state = { kind: 'prewait', endsAtEpochMs: endsAt, totalSeconds: plan.totalSeconds }
    prewaitTimer = setTimeout(async () => {
      prewaitTimer = null
      await runShutdown(['/s', '/t', String(plan.shutdownTSeconds)])
      const targetEpochMs = Date.now() + plan.shutdownTSeconds * 1000
      state = {
        kind: 'scheduled',
        shutdownTSeconds: plan.shutdownTSeconds,
        targetEpochMs,
        totalSeconds: plan.totalSeconds,
      }
      persistState()
      mainWindow?.webContents.send('shutdown:state', state)
    }, plan.preWaitSeconds * 1000)
  } else {
    await runShutdown(['/s', '/t', String(plan.shutdownTSeconds)])
    const targetEpochMs = Date.now() + plan.shutdownTSeconds * 1000
    state = {
      kind: 'scheduled',
      shutdownTSeconds: plan.shutdownTSeconds,
      targetEpochMs,
      totalSeconds: plan.totalSeconds,
    }
  }

  persistState()
  return plan
}

async function cancelShutdown(): Promise<void> {
  if (prewaitTimer) {
    clearTimeout(prewaitTimer)
    prewaitTimer = null
  }
  await runShutdown(['/a'])
  state = { kind: 'idle' }
  persistState()
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 980,
    height: 640,
    minWidth: 860,
    minHeight: 560,
    show: false,
    backgroundColor: '#0b1020',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  mainWindow.once('ready-to-show', () => mainWindow?.show())

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url)
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        shell.openExternal(url)
      }
    } catch {
      // Malformed URL: ignore.
    }
    return { action: 'deny' }
  })

  const devUrl = process.env.VITE_DEV_SERVER_URL
  if (devUrl) {
    mainWindow.loadURL(devUrl)
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist-renderer', 'index.html'))
  }
}

app.whenReady().then(() => {
  restorePersistedState()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

const MAX_SHUTDOWN_TOTAL_SECONDS = 24 * 60 * 60

ipcMain.handle('shutdown:schedule', async (_evt, totalSeconds: number): Promise<ApiResult<ShutdownPlan>> => {
  try {
    if (process.platform !== 'win32') return { ok: false, error: 'Bu uygulama Windows için tasarlandı.' }
    if (!Number.isInteger(totalSeconds)) {
      return { ok: false, error: 'Süre tam sayı (saniye) olmalı.' }
    }
    if (totalSeconds > MAX_SHUTDOWN_TOTAL_SECONDS) {
      return { ok: false, error: 'Süre 24 saati aşamaz.' }
    }
    const plan = await scheduleShutdown(totalSeconds)
    mainWindow?.webContents.send('shutdown:state', state)
    return { ok: true, value: plan }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
})

ipcMain.handle('shutdown:cancel', async (): Promise<ApiResult<true>> => {
  try {
    if (process.platform !== 'win32') return { ok: false, error: 'Bu uygulama Windows için tasarlandı.' }
    await cancelShutdown()
    mainWindow?.webContents.send('shutdown:state', state)
    return { ok: true, value: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
})

ipcMain.handle('shutdown:status', async (): Promise<ApiResult<{ state: ShutdownState; raw: string }>> => {
  try {
    if (process.platform !== 'win32') return { ok: false, error: 'Bu uygulama Windows için tasarlandı.' }

    let raw = ''
    if (state.kind === 'idle') {
      raw = 'Durum: Zamanlayıcı pasif. Herhangi bir bilgisayar kapatma işlemi kurulmamış.'
    } else if (state.kind === 'prewait') {
      const remainingSec = Math.max(0, Math.ceil((state.endsAtEpochMs - Date.now()) / 1000))
      raw = `Durum: Ön bekleme aktif. Kalan ön bekleme: ${remainingSec} saniye. (Son 600 saniyede Windows shutdown /s /t 600 komutu tetiklenecek)`
    } else if (state.kind === 'scheduled') {
      const remainingSec = Math.max(0, Math.ceil((state.targetEpochMs - Date.now()) / 1000))
      raw = `Durum: Windows kapatma zamanlandı (/s /t ${state.shutdownTSeconds}). Kalan süre: ~${remainingSec} saniye.`
    }

    return { ok: true, value: { state, raw } }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
})
