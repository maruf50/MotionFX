/* ==========================================================================
   Video asset store — keeps imported video files in IndexedDB.
   Layers only hold an asset id, so undo history, autosave (localStorage)
   and duplicated layers stay small. Object URLs are cached per asset.
   ========================================================================== */

const DB_NAME = 'motionfx-assets';
const STORE = 'videos';

export interface VideoAssetRecord {
  id: string;
  name: string;
  type: string;
  size: number;
  blob: Blob;
  createdAt: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;
const urlCache = new Map<string, Promise<string | null>>();

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open the asset database'));
  });
  dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
}

function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = run(t.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('Asset database request failed'));
      })
  );
}

const newId = () => `vid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

/** Stores a video file and returns its asset id. Pass `id` to restore an asset under a known id. */
export async function saveVideoAsset(blob: Blob, name: string, id: string = newId()): Promise<string> {
  const record: VideoAssetRecord = { id, name, type: blob.type || 'video/mp4', size: blob.size, blob, createdAt: Date.now() };
  try {
    await tx('readwrite', (s) => s.put(record));
  } catch (err) {
    const quota = (err as DOMException)?.name === 'QuotaExceededError';
    throw new Error(quota ? 'Not enough browser storage for this video. Free up space or use a smaller file.' : (err as Error).message);
  }
  urlCache.delete(id);
  return id;
}

export async function getVideoAsset(id: string): Promise<VideoAssetRecord | null> {
  try {
    return ((await tx('readonly', (s) => s.get(id))) as VideoAssetRecord | undefined) ?? null;
  } catch {
    return null;
  }
}

/** Object URL for an asset (cached for the session); null when the asset is missing. */
export function getVideoAssetUrl(id: string): Promise<string | null> {
  let p = urlCache.get(id);
  if (!p) {
    p = getVideoAsset(id).then((rec) => (rec ? URL.createObjectURL(rec.blob) : null));
    urlCache.set(id, p);
    p.then((url) => {
      if (!url) urlCache.delete(id); // allow a later restore (e.g. project open) to succeed
    });
  }
  return p;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the video file'));
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}
