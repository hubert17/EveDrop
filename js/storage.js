const DB_NAME = 'EveDropDB';
const DB_VERSION = 1;
const STORE_NAME = 'assets';
const STATE_KEY = 'evedrop_state_v1';
const SAVED_EVENTS_KEY = 'evedrop_saved_events_v1';

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
  return dbPromise;
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image'));
    img.src = src;
  });
}

async function optimizeImageFile(file, { maxDim = 2560, preserveAlpha = false } = {}) {
  // Keep SVGs and small GIFs intact without rasterizing
  if (file.type === 'image/svg+xml' || (file.type === 'image/gif' && file.size < 4 * 1024 * 1024)) {
    return { blob: file, type: file.type, name: file.name || 'image' };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const longest = Math.max(w, h);

    // Keep original if already reasonably sized and small on disk
    if (longest <= maxDim && file.size <= 2.2 * 1024 * 1024) {
      return { blob: file, type: file.type || 'image/jpeg', name: file.name || 'image' };
    }

    const scale = longest > maxDim ? maxDim / longest : 1;
    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const outType = preserveAlpha && (file.type === 'image/png' || file.type === 'image/webp')
      ? 'image/png'
      : 'image/jpeg';
    const quality = outType === 'image/jpeg' ? 0.88 : undefined;

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, outType, quality));
    if (!blob) {
      return { blob: file, type: file.type || 'image/jpeg', name: file.name || 'image' };
    }
    return { blob, type: outType, name: file.name || 'image' };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function saveAssetImage(key, file, options = {}) {
  const optimized = await optimizeImageFile(file, options);
  const record = {
    blob: optimized.blob,
    name: optimized.name,
    type: optimized.type,
    size: optimized.blob.size,
    updatedAt: Date.now(),
  };
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save asset'));
  });
  return record;
}

export async function saveAssetBlob(key, blob, name = 'image') {
  const record = {
    blob,
    name,
    type: blob.type || 'image/png',
    size: blob.size,
    updatedAt: Date.now(),
  };
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save blob'));
  });
  return record;
}

export async function getAssetRecord(key) {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteAsset(key) {
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore storage errors
  }
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl) {
  const res = await fetch(dataUrl);
  return await res.blob();
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveState(stateObj) {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(stateObj));
    return true;
  } catch {
    return false;
  }
}

export function loadSavedEvents() {
  try {
    const raw = localStorage.getItem(SAVED_EVENTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSavedEvents(list) {
  try {
    localStorage.setItem(SAVED_EVENTS_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export async function exportBundle({ config, includeImages = true }) {
  const bundle = {
    app: 'EveDrop',
    version: 1,
    exportedAt: new Date().toISOString(),
    config,
    images: {},
  };

  if (includeImages) {
    const bgRec = await getAssetRecord('background');
    if (bgRec && bgRec.blob) {
      bundle.images.background = {
        name: bgRec.name || 'background',
        dataUrl: await blobToDataUrl(bgRec.blob),
      };
    }
    const logoRec = await getAssetRecord('logo');
    if (logoRec && logoRec.blob) {
      bundle.images.logo = {
        name: logoRec.name || 'logo',
        dataUrl: await blobToDataUrl(logoRec.blob),
      };
    }
  }

  const json = JSON.stringify(bundle, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const slug = (config.eventName || 'evedrop-event')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'evedrop-event';
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}-evedrop.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export async function importBundle(jsonText) {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object' || !parsed.config || typeof parsed.config !== 'object') {
    throw new Error('Invalid EveDrop backup file format.');
  }
  const hasBg = Boolean(parsed.images && parsed.images.background && parsed.images.background.dataUrl);
  const hasLogo = Boolean(parsed.images && parsed.images.logo && parsed.images.logo.dataUrl);

  if (hasBg) {
    const blob = await dataUrlToBlob(parsed.images.background.dataUrl);
    await saveAssetBlob('background', blob, parsed.images.background.name || 'background');
  }
  if (hasLogo) {
    const blob = await dataUrlToBlob(parsed.images.logo.dataUrl);
    await saveAssetBlob('logo', blob, parsed.images.logo.name || 'logo');
  }

  return {
    config: parsed.config,
    importedBackground: hasBg,
    importedLogo: hasLogo,
  };
}
