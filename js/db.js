// تخزين الفيديوهات على الجهاز فقط (IndexedDB) + إعدادات صغيرة (localStorage).
// مفيش أي رفع لأي سيرفر: كل حاجة بتفضل على المتصفح بتاع المستخدم.

const DB_NAME = 'huntergallery';
const DB_VERSION = 1;
const LS_PREFIX = 'hg.';

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') { resolve(null); return; }
    let request;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (_) {
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('videos')) db.createObjectStore('videos', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
  return dbPromise;
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('تعذر حفظ البيانات'));
    tx.onabort = () => reject(tx.error || new Error('تم إلغاء الحفظ'));
  });
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('request failed'));
  });
}

/** قائمة الميتاداتا المحفوظة (من غير البلوبات). */
export async function listVideos() {
  const db = await openDb();
  if (!db) return [];
  try {
    const tx = db.transaction('videos', 'readonly');
    const all = await requestResult(tx.objectStore('videos').getAll());
    return Array.isArray(all) ? all : [];
  } catch (_) {
    return [];
  }
}

/**
 * حفظ فيديو جديد (ميتاداتا + البلوب) في معاملة واحدة.
 * لو المساحة مش كفاية أو IndexedDB مش متاح، بيرمي خطأ والمستدعي بيتعامل معاه كفيديو للجلسة بس.
 */
export async function putVideo(meta, blob) {
  const db = await openDb();
  if (!db) {
    const err = new Error('IndexedDB غير متاح');
    err.name = 'NoStorage';
    throw err;
  }
  const tx = db.transaction(['videos', 'blobs'], 'readwrite');
  tx.objectStore('videos').put(meta);
  tx.objectStore('blobs').put({ id: meta.id, blob });
  await txDone(tx);
}

/** تحديث الميتاداتا بس (المفضلة مثلًا). */
export async function updateVideoMeta(meta) {
  const db = await openDb();
  if (!db) return false;
  try {
    const tx = db.transaction('videos', 'readwrite');
    tx.objectStore('videos').put(meta);
    await txDone(tx);
    return true;
  } catch (_) {
    return false;
  }
}

/** قراءة البلوب الخاص بفيديو. */
export async function getVideoBlob(id) {
  const db = await openDb();
  if (!db) return null;
  try {
    const tx = db.transaction('blobs', 'readonly');
    const row = await requestResult(tx.objectStore('blobs').get(id));
    return row && row.blob ? row.blob : null;
  } catch (_) {
    return null;
  }
}

/** مسح فيديو من الجهاز (الميتاداتا + البلوب). */
export async function deleteVideo(id) {
  const db = await openDb();
  if (!db) return false;
  try {
    const tx = db.transaction(['videos', 'blobs'], 'readwrite');
    tx.objectStore('videos').delete(id);
    tx.objectStore('blobs').delete(id);
    await txDone(tx);
    return true;
  } catch (_) {
    return false;
  }
}

/** يطلب من المتصفح إنه ما يمسحش البيانات تلقائيًا (لو مدعوم). */
export async function requestPersistentStorage() {
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      const already = await navigator.storage.persisted();
      if (already) return true;
      return await navigator.storage.persist();
    }
  } catch (_) { /* غير مدعوم */ }
  return false;
}

/** تقدير المساحة المستخدمة والمتاحة. */
export async function storageEstimate() {
  try {
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate();
      return { usage: est.usage || 0, quota: est.quota || 0 };
    }
  } catch (_) { /* غير مدعوم */ }
  return null;
}

// ---------------------------------------------------------------------------
// إعدادات صغيرة في localStorage
// ---------------------------------------------------------------------------

export function loadSetting(key, fallback) {
  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch (_) {
    return fallback;
  }
}

export function saveSetting(key, value) {
  try {
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
  } catch (_) { /* التخزين ممتلئ أو محظور */ }
}

export function removeSetting(key) {
  try { localStorage.removeItem(LS_PREFIX + key); } catch (_) { /* ignore */ }
}
