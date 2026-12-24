import { app, BrowserWindow } from 'electron';
import { autoUpdater } from 'electron-updater';

export interface UpdaterStatusPayload {
  state:
    | 'idle'
    | 'checking'
    | 'available'
    | 'not-available'
    | 'downloading'
    | 'downloaded'
    | 'error';
  currentVersion: string;
  availableVersion?: string;
  releaseNotes?: string;
  progress?: number;
  message?: string;
  repoUrl?: string;
}

let currentStatus: UpdaterStatusPayload = {
  state: 'idle',
  currentVersion: app.getVersion(),
};

let boundWindow: BrowserWindow | null = null;
let configuredOwner = 'tekkenimp-cloud';
let configuredRepo = 'kafi-alkhat-pos';

function emitStatus(next: Partial<UpdaterStatusPayload>): void {
  currentStatus = {
    ...currentStatus,
    ...next,
    currentVersion: app.getVersion(),
    repoUrl: `https://github.com/${configuredOwner}/${configuredRepo}`,
  };
  if (boundWindow && !boundWindow.isDestroyed()) {
    boundWindow.webContents.send('updater:status', currentStatus);
  }
}

export function configureUpdaterRepo(owner: string, repo: string): void {
  const cleanOwner = String(owner || '').trim() || 'tekkenimp-cloud';
  const cleanRepo = String(repo || '').trim() || 'kafi-alkhat-pos';
  configuredOwner = cleanOwner;
  configuredRepo = cleanRepo;
  try {
    autoUpdater.setFeedURL({
      provider: 'github',
      owner: cleanOwner,
      repo: cleanRepo,
      releaseType: 'release',
    });
  } catch {
    // Ignore in unpackaged dev mode
  }
  emitStatus({});
}

export function initAutoUpdater(win: BrowserWindow, owner: string, repo: string): void {
  boundWindow = win;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  configureUpdaterRepo(owner, repo);

  autoUpdater.on('checking-for-update', () => {
    emitStatus({ state: 'checking', message: 'جاري البحث عن تحديثات جديدة على GitHub...' });
  });

  autoUpdater.on('update-available', (info) => {
    const notes =
      typeof info.releaseNotes === 'string'
        ? info.releaseNotes
        : Array.isArray(info.releaseNotes)
          ? info.releaseNotes.map((n) => n.note || '').join('\n')
          : '';
    emitStatus({
      state: 'available',
      availableVersion: info.version,
      releaseNotes: notes,
      message: `تم العثور على إصدار جديد (${info.version}) — جاري التحميل تلقائياً...`,
    });
  });

  autoUpdater.on('update-not-available', () => {
    emitStatus({
      state: 'not-available',
      message: `المنظومة محدثة على آخر إصدار (${app.getVersion()})`,
    });
  });

  autoUpdater.on('download-progress', (prog) => {
    emitStatus({
      state: 'downloading',
      progress: Math.round(prog.percent || 0),
      message: `جاري تحميل التحديث... ${Math.round(prog.percent || 0)}%`,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    emitStatus({
      state: 'downloaded',
      availableVersion: info.version,
      progress: 100,
      message: `التحديث (${info.version}) جاهز للتثبيت — اضغط إعادة التشغيل للتطبيق الآن`,
    });
  });

  autoUpdater.on('error', (err) => {
    emitStatus({
      state: 'error',
      message: `تعذر التحقق من التحديثات: ${err?.message || 'تحقق من الاتصال بالإنترنت أو إعدادات مستودع GitHub'}`,
    });
  });

  if (app.isPackaged) {
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch(() => {
        // Silent auto-check failure if offline
      });
    }, 6000);
  }
}

export function getUpdaterStatus(): UpdaterStatusPayload {
  return {
    ...currentStatus,
    currentVersion: app.getVersion(),
    repoUrl: `https://github.com/${configuredOwner}/${configuredRepo}`,
  };
}

export async function checkForUpdatesManual(): Promise<UpdaterStatusPayload> {
  if (!app.isPackaged) {
    emitStatus({
      state: 'not-available',
      message: `وضع التطوير — التحديث التلقائي يعمل مباشرة داخل نسخة التطبيق المثبتة (.exe) من GitHub (${configuredOwner}/${configuredRepo})`,
    });
    return getUpdaterStatus();
  }
  try {
    emitStatus({ state: 'checking', message: 'جاري الاتصال بـ GitHub للبحث عن تحديثات...' });
    await autoUpdater.checkForUpdates();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    emitStatus({ state: 'error', message: `تعذر الفحص: ${msg}` });
  }
  return getUpdaterStatus();
}

export function quitAndInstallUpdate(): void {
  autoUpdater.quitAndInstall(false, true);
}
