/**
 * Native Tauri v2 Bridge with transparent browser fallback (localStorage / file download)
 * Keeps development & browser preview 100% functional while enabling native Windows APIs in .exe
 */

export type ResizeDirection =
  | 'East'
  | 'North'
  | 'NorthEast'
  | 'NorthWest'
  | 'South'
  | 'SouthEast'
  | 'SouthWest'
  | 'West';

const STORAGE_KEY_USERDATA = 'cogniatlas.userdata.v1';
const STORAGE_KEY_PACKS = 'cogniatlas.packs.v1';
// In Tauri v2, BaseDirectory.AppData already resolves to %APPDATA%/<identifier> (%APPDATA%/com.cogniatlas.app)
const USERDATA_FILE = 'userdata.json';
const USERDATA_TMP = 'userdata.json.tmp';
const PACKS_DIR = 'packs';
const LEGACY_NESTED_USERDATA_FILE = 'com.cogniatlas.app/userdata.json';
const LEGACY_NESTED_PACKS_DIR = 'com.cogniatlas.app/packs';

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    '__TAURI_INTERNALS__' in (window as unknown as Record<string, unknown>)
  );
}

/* ==========================================================================
   Window Controls
   ========================================================================== */

export async function minimizeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().minimize();
}

export async function toggleMaximizeWindow(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  const win = getCurrentWindow();
  await win.toggleMaximize();
  return win.isMaximized();
}

export async function isWindowMaximized(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  return getCurrentWindow().isMaximized();
}

export async function closeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().close();
}

export async function setWindowTitle(title: string): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    await getCurrentWindow().setTitle(title);
  } catch {
    // Ignore if window handle is not yet ready
  }
}

export async function startWindowDragging(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().startDragging();
}

export async function startWindowResizeDragging(direction: ResizeDirection): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().startResizeDragging(direction);
}

export async function subscribeWindowResized(cb: () => void): Promise<() => void> {
  if (!isTauriRuntime()) {
    window.addEventListener('resize', cb);
    return () => window.removeEventListener('resize', cb);
  }
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  const unlisten = await getCurrentWindow().onResized(() => cb());
  return unlisten;
}

/* ==========================================================================
   External Links (http / https only — Section 8.2)
   ========================================================================== */

export async function openExternalUrl(url: string): Promise<void> {
  if (!/^https?:\/\//i.test(url)) return;
  if (isTauriRuntime()) {
    try {
      const { openUrl } = await import('@tauri-apps/plugin-opener');
      await openUrl(url);
      return;
    } catch {
      // Fall through to window.open if opener fails
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

/* ==========================================================================
   User Data Persistence (Atomic write with temp file + rename — Section 8.3)
   ========================================================================== */

let pendingSaveTimer: ReturnType<typeof setTimeout> | null = null;
let lastSerializedPayload: string | null = null;

async function ensureAppDataDirs(): Promise<void> {
  const { mkdir, exists, BaseDirectory } = await import('@tauri-apps/plugin-fs');
  if (!(await exists('', { baseDir: BaseDirectory.AppData }))) {
    await mkdir('', { baseDir: BaseDirectory.AppData, recursive: true });
  }
  if (!(await exists(PACKS_DIR, { baseDir: BaseDirectory.AppData }))) {
    await mkdir(PACKS_DIR, { baseDir: BaseDirectory.AppData, recursive: true });
  }
}

export async function readUserDataRaw(): Promise<string | null> {
  if (!isTauriRuntime()) {
    try {
      return window.localStorage.getItem(STORAGE_KEY_USERDATA);
    } catch {
      return null;
    }
  }
  try {
    const { readTextFile, exists, BaseDirectory } = await import('@tauri-apps/plugin-fs');
    if (await exists(USERDATA_FILE, { baseDir: BaseDirectory.AppData })) {
      return await readTextFile(USERDATA_FILE, { baseDir: BaseDirectory.AppData });
    }
    // Seamless migration fallback if a previous build wrote under double-nested com.cogniatlas.app/
    if (await exists(LEGACY_NESTED_USERDATA_FILE, { baseDir: BaseDirectory.AppData })) {
      const legacy = await readTextFile(LEGACY_NESTED_USERDATA_FILE, { baseDir: BaseDirectory.AppData });
      await flushUserDataNow(legacy);
      return legacy;
    }
    return null;
  } catch (err) {
    console.error('[tauriBridge] Failed to read userdata:', err);
    return null;
  }
}

async function flushUserDataNow(json: string): Promise<void> {
  if (!isTauriRuntime()) {
    try {
      window.localStorage.setItem(STORAGE_KEY_USERDATA, json);
    } catch (err) {
      console.error('[tauriBridge] localStorage write error:', err);
    }
    return;
  }
  try {
    const { writeTextFile, rename, BaseDirectory } = await import('@tauri-apps/plugin-fs');
    await ensureAppDataDirs();
    await writeTextFile(USERDATA_TMP, json, { baseDir: BaseDirectory.AppData });
    await rename(USERDATA_TMP, USERDATA_FILE, {
      oldPathBaseDir: BaseDirectory.AppData,
      newPathBaseDir: BaseDirectory.AppData,
    });
  } catch (err) {
    console.error('[tauriBridge] Atomic write failed, attempting direct write:', err);
    try {
      const { writeTextFile, BaseDirectory } = await import('@tauri-apps/plugin-fs');
      await writeTextFile(USERDATA_FILE, json, { baseDir: BaseDirectory.AppData });
    } catch (inner) {
      console.error('[tauriBridge] Direct write also failed:', inner);
    }
  }
}

export function scheduleSaveUserData(data: unknown, debounceMs = 500): void {
  const json = JSON.stringify(data, null, 2);
  lastSerializedPayload = json;
  if (pendingSaveTimer) clearTimeout(pendingSaveTimer);
  pendingSaveTimer = setTimeout(() => {
    pendingSaveTimer = null;
    if (lastSerializedPayload !== null) {
      void flushUserDataNow(lastSerializedPayload);
    }
  }, debounceMs);
}

export async function flushPendingUserData(): Promise<void> {
  if (pendingSaveTimer) {
    clearTimeout(pendingSaveTimer);
    pendingSaveTimer = null;
  }
  if (lastSerializedPayload !== null) {
    await flushUserDataNow(lastSerializedPayload);
  }
}

/* ==========================================================================
   Imported Knowledge Packs Storage ($APPDATA/com.cogniatlas.app/packs/)
   ========================================================================== */

export async function saveImportedPackFile(packId: string, jsonText: string): Promise<void> {
  const safeName = packId.replace(/[^a-zA-Z0-9_-]/g, '_');
  if (!isTauriRuntime()) {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY_PACKS);
      const map: Record<string, string> = raw ? JSON.parse(raw) : {};
      map[safeName] = jsonText;
      window.localStorage.setItem(STORAGE_KEY_PACKS, JSON.stringify(map));
    } catch (err) {
      console.error('[tauriBridge] Failed to cache imported pack:', err);
    }
    return;
  }
  const { writeTextFile, BaseDirectory } = await import('@tauri-apps/plugin-fs');
  await ensureAppDataDirs();
  await writeTextFile(`${PACKS_DIR}/${safeName}.kpack.json`, jsonText, {
    baseDir: BaseDirectory.AppData,
  });
}

export async function readAllImportedPackFiles(): Promise<Array<{ filename: string; text: string }>> {
  if (!isTauriRuntime()) {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY_PACKS);
      if (!raw) return [];
      const map: Record<string, string> = JSON.parse(raw);
      return Object.entries(map).map(([k, v]) => ({ filename: `${k}.kpack.json`, text: v }));
    } catch {
      return [];
    }
  }
  try {
    const { readDir, readTextFile, exists, BaseDirectory } = await import('@tauri-apps/plugin-fs');
    const dirsToCheck = [PACKS_DIR, LEGACY_NESTED_PACKS_DIR];
    const seen = new Set<string>();
    const out: Array<{ filename: string; text: string }> = [];
    for (const dir of dirsToCheck) {
      if (!(await exists(dir, { baseDir: BaseDirectory.AppData }))) continue;
      const entries = await readDir(dir, { baseDir: BaseDirectory.AppData });
      for (const entry of entries) {
        if (entry.name && entry.name.endsWith('.json') && !seen.has(entry.name)) {
          seen.add(entry.name);
          const text = await readTextFile(`${dir}/${entry.name}`, {
            baseDir: BaseDirectory.AppData,
          });
          out.push({ filename: entry.name, text });
        }
      }
    }
    return out;
  } catch (err) {
    console.error('[tauriBridge] Failed to read imported packs:', err);
    return [];
  }
}

export async function removeImportedPackFile(packId: string): Promise<void> {
  const safeName = packId.replace(/[^a-zA-Z0-9_-]/g, '_');
  if (!isTauriRuntime()) {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY_PACKS);
      if (!raw) return;
      const map: Record<string, string> = JSON.parse(raw);
      delete map[safeName];
      window.localStorage.setItem(STORAGE_KEY_PACKS, JSON.stringify(map));
    } catch {
      // ignore
    }
    return;
  }
  try {
    const { remove, exists, BaseDirectory } = await import('@tauri-apps/plugin-fs');
    const p = `${PACKS_DIR}/${safeName}.kpack.json`;
    if (await exists(p, { baseDir: BaseDirectory.AppData })) {
      await remove(p, { baseDir: BaseDirectory.AppData });
    }
  } catch (err) {
    console.error('[tauriBridge] Failed to remove pack file:', err);
  }
}

/* ==========================================================================
   File Dialogs (Save GIF / Import & Export JSON)
   ========================================================================== */

export async function saveBinaryFileWithDialog(
  bytes: Uint8Array,
  defaultFilename: string,
  filterName: string,
  extensions: string[]
): Promise<{ saved: boolean; path?: string }> {
  if (isTauriRuntime()) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const { writeFile } = await import('@tauri-apps/plugin-fs');
    const selected = await save({
      defaultPath: defaultFilename,
      filters: [{ name: filterName, extensions }],
    });
    if (!selected) return { saved: false };
    await writeFile(selected, bytes);
    return { saved: true, path: selected };
  }

  // Browser preview download fallback
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = defaultFilename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { saved: true, path: defaultFilename };
}

export async function saveTextFileWithDialog(
  content: string,
  defaultFilename: string,
  filterName = 'JSON',
  extensions = ['json']
): Promise<{ saved: boolean; path?: string }> {
  const bytes = new TextEncoder().encode(content);
  return saveBinaryFileWithDialog(bytes, defaultFilename, filterName, extensions);
}

export async function openTextFileWithDialog(
  filterName = 'Knowledge Pack / JSON',
  extensions = ['json', 'kpack.json']
): Promise<{ name: string; content: string } | null> {
  if (isTauriRuntime()) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const { readTextFile } = await import('@tauri-apps/plugin-fs');
    const selected = await open({
      multiple: false,
      directory: false,
      filters: [{ name: filterName, extensions: extensions.map((e) => e.replace(/^\./, '')) }],
    });
    if (!selected || Array.isArray(selected)) return null;
    const content = await readTextFile(selected);
    const parts = selected.split(/[\\/]/);
    return { name: parts[parts.length - 1] || 'file.json', content };
  }

  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,.kpack.json';
    let settled = false;
    let focusTimer: ReturnType<typeof setTimeout> | null = null;

    const finish = (result: { name: string; content: string } | null) => {
      if (settled) return;
      settled = true;
      if (focusTimer) clearTimeout(focusTimer);
      window.removeEventListener('focus', onWindowFocus);
      resolve(result);
    };

    const onWindowFocus = () => {
      // Fallback for browsers where cancelling the native picker does not emit `cancel`
      focusTimer = setTimeout(() => {
        if (!input.files || input.files.length === 0) {
          finish(null);
        }
      }, 350);
    };

    input.addEventListener('cancel', () => finish(null));
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        finish(null);
        return;
      }
      try {
        const content = await file.text();
        finish({ name: file.name, content });
      } catch {
        finish(null);
      }
    };

    window.addEventListener('focus', onWindowFocus, { once: true });
    input.click();
  });
}
