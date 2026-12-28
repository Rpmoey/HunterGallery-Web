// نقطة البداية: الحالة العامة، التخزين، التنقل بين الشاشات، إضافة الفيديوهات، واللغة.

import {
  $, esc, icon, clamp, uid, toast, formatDuration, resolutionText,
} from './util.js';
import { getLang, setLang, S } from './i18n.js';
import * as db from './db.js';
import { initGallery, renderGallery, updateGalleryDynamic } from './gallery.js';
import { initSetup, renderSetup, TRIM_MIN_MS } from './setup.js';
import { openTrim } from './trim.js';
import { Player } from './player.js';
import {
  DEFAULT_BRIGHTNESS, DEFAULT_TIMER_MINUTES, DEFAULT_CUSTOM_TIMER, DEFAULT_SPEED,
  DEFAULT_VOLUME, MAX_VOLUME,
} from './constants.js';

const MAX_TIMER_MINUTES = 720;
const PLAYLIST_KEY = 'lastPlaylist';
let persistRequested = false;

// ---------------------------------------------------------------------------
// الحالة
// ---------------------------------------------------------------------------

const state = {
  screen: 'gallery',
  lang: 'ar',
  videos: [],            // [{id, title, name, size, durationMs, width, height, addedAt, favorite, thumb, sessionOnly}]
  selectedIds: [],       // ترتيب الاختيار في المعرض
  filter: 'all',         // all | favorites
  query: '',
  // إعداد التشغيل
  setupIds: [],
  enabledIds: new Set(),
  trims: {},             // id -> {startMs, endMs}
  mode: 'loopAll',
  timerMinutes: DEFAULT_TIMER_MINUTES,
  customTimerMinutes: DEFAULT_CUSTOM_TIMER,
  lockScreen: true,
  fadeOut: true,
  // تفضيلات المشغّل المحفوظة
  prefs: { brightness: DEFAULT_BRIGHTNESS, speed: DEFAULT_SPEED, zoomToFill: false, volume: DEFAULT_VOLUME },
  lastPlaylist: [],      // [{id, trim}]
  player: null,
  busy: false,
};

const urlCache = new Map(); // id -> {url, blob}

// ---------------------------------------------------------------------------
// عناصر الصفحة
// ---------------------------------------------------------------------------

const galleryEl = $('#screen-gallery');
const setupEl = $('#screen-setup');
const playerEl = $('#screen-player');
const overlayRoot = $('#overlay-root');
const fileInput = $('#file-input');

// ---------------------------------------------------------------------------
// كشف دعم التحكم في مستوى الصوت (على iOS مش مدعوم)
// ---------------------------------------------------------------------------

function detectNativeVolumeSupport() {
  // على iOS Safari خاصية volume للفيديو للقراءة فقط (بترجع 1 دايمًا).
  try {
    const v = document.createElement('video');
    v.volume = 0.5;
    return Math.abs(v.volume - 0.5) < 0.01;
  } catch (_) {
    return false;
  }
}

function detectWebAudioSupport() {
  // Web Audio بيسمح بالتحكم في الصوت والتعزيز والتلاشي حتى على الآيفون.
  return !!(window.AudioContext || window.webkitAudioContext);
}

const nativeVolumeSupported = detectNativeVolumeSupport();
const webAudioSupported = detectWebAudioSupport();
const volumeSupported = nativeVolumeSupported || webAudioSupported;

// ---------------------------------------------------------------------------
// الإعدادات المحفوظة
// ---------------------------------------------------------------------------

function defaultLang() {
  const preferred = (navigator.languages && navigator.languages[0]) || navigator.language || 'ar';
  return String(preferred).toLowerCase().startsWith('en') ? 'en' : 'ar';
}

function intIn(value, low, high, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(Math.round(n), low), high);
}

function loadPrefs() {
  const langRaw = db.loadSetting('lang', null);
  state.lang = langRaw === 'en' || langRaw === 'ar' ? langRaw : defaultLang();
  setLang(state.lang);

  const modeRaw = db.loadSetting('mode', 'loopAll');
  state.mode = ['loopAll', 'shuffle', 'once'].includes(modeRaw) ? modeRaw : 'loopAll';
  state.timerMinutes = intIn(db.loadSetting('timer', DEFAULT_TIMER_MINUTES), 0, MAX_TIMER_MINUTES, DEFAULT_TIMER_MINUTES);
  state.customTimerMinutes = intIn(db.loadSetting('customTimer', DEFAULT_CUSTOM_TIMER), 1, MAX_TIMER_MINUTES, DEFAULT_CUSTOM_TIMER);
  state.lockScreen = db.loadSetting('lock', true) !== false;
  state.fadeOut = db.loadSetting('fade', true) !== false;

  const brightness = Number(db.loadSetting('brightness', DEFAULT_BRIGHTNESS));
  state.prefs.brightness = clamp(Number.isFinite(brightness) ? brightness : DEFAULT_BRIGHTNESS, 0.01, 1);
  const speed = Number(db.loadSetting('speed', DEFAULT_SPEED));
  state.prefs.speed = clamp(Number.isFinite(speed) ? speed : DEFAULT_SPEED, 0.25, 2);
  state.prefs.zoomToFill = db.loadSetting('zoomToFill', false) === true;
  const volumeStored = db.loadSetting('volume', DEFAULT_VOLUME);
  const volume = Number(volumeStored);
  state.prefs.volume = volumeStored != null && Number.isFinite(volume)
    ? clamp(volume, 0, MAX_VOLUME)
    : DEFAULT_VOLUME;

  const saved = db.loadSetting(PLAYLIST_KEY, []);
  if (Array.isArray(saved)) {
    state.lastPlaylist = saved
      .filter((row) => row && typeof row.id === 'string')
      .map((row) => ({
        id: row.id,
        trim: row.trim && Number.isFinite(row.trim.startMs) && Number.isFinite(row.trim.endMs) && row.trim.endMs > row.trim.startMs
          ? { startMs: Math.round(row.trim.startMs), endMs: Math.round(row.trim.endMs) }
          : null,
      }));
  } else {
    state.lastPlaylist = [];
  }
}

function applyDocumentLang() {
  document.documentElement.lang = state.lang;
  document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
}

function savePlaylist() {
  db.saveSetting(PLAYLIST_KEY, state.lastPlaylist.map((row) => ({ id: row.id, trim: row.trim })));
}

// ---------------------------------------------------------------------------
// كائن التطبيق المشترك
// ---------------------------------------------------------------------------

const app = {
  state,
  galleryEl,
  setupEl,
  playerEl,
  overlayRoot,
  volumeSupported,
  nativeVolumeSupported,
  webAudioSupported,
  actions: {},
  s: () => S(),
  getPlaybackPrefs: () => state.prefs,
  setPlaybackPref(key, value) {
    if (key === 'brightness') state.prefs.brightness = clamp(Number(value), 0.01, 1);
    else if (key === 'speed') state.prefs.speed = clamp(Number(value), 0.25, 2);
    else if (key === 'zoomToFill') state.prefs.zoomToFill = !!value;
    else if (key === 'volume') state.prefs.volume = clamp(Number(value), 0, MAX_VOLUME);
    else return;
    db.saveSetting(key, state.prefs[key]);
  },
  getPlaybackUrl(id) {
    const c = urlCache.get(id);
    return c ? c.url : null;
  },
  async getVideoBlob(id) {
    const c = urlCache.get(id);
    if (c && c.blob) return c.blob;
    const video = state.videos.find((v) => v.id === id);
    if (video && video.sessionOnly) return null;
    try { return await db.getVideoBlob(id); } catch (_) { return null; }
  },
  visibleVideos() {
    const q = (state.query || '').trim().toLowerCase();
    let list = state.videos;
    if (state.filter === 'favorites') list = list.filter((v) => v.favorite);
    if (q) list = list.filter((v) => String(v.title || '').toLowerCase().includes(q));
    return list;
  },
  restorableLast() {
    const entries = [];
    state.lastPlaylist.forEach((row) => {
      const video = state.videos.find((v) => v.id === row.id);
      if (video && !entries.some((e) => e.video.id === video.id)) {
        const trim = row.trim && row.trim.endMs - row.trim.startMs >= TRIM_MIN_MS ? row.trim : null;
        entries.push({ video, trim });
      }
    });
    return { entries, count: entries.length };
  },
  setScreen,
  refresh,
  toggleLanguage,
  startPlayback,
  exitPlayer,
  confirm: showConfirm,
};

function setScreen(name) {
  state.screen = name;
  galleryEl.hidden = name !== 'gallery';
  setupEl.hidden = name !== 'setup';
  playerEl.hidden = name !== 'player';
  // وقت التشغيل المشغّل بياخد الشاشة كلها (مش عمود الموبايل بعرض 560px).
  document.body.classList.toggle('player-open', name === 'player');
  if (name === 'gallery') window.scrollTo(0, 0);
}

function refresh() {
  if (state.screen === 'gallery') {
    renderGallery(app);
  } else if (state.screen === 'setup') {
    // نتأكد إن كل الفيديوهات المختارة لسه موجودة في المكتبة.
    state.setupIds = state.setupIds.filter((id) => state.videos.some((v) => v.id === id));
    if (state.setupIds.length === 0) {
      setScreen('gallery');
      renderGallery(app);
      return;
    }
    renderSetup(app);
  } else if (state.player) {
    state.player.refreshStrings();
  }
}

function toggleLanguage() {
  state.lang = state.lang === 'ar' ? 'en' : 'ar';
  setLang(state.lang);
  db.saveSetting('lang', state.lang);
  applyDocumentLang();
  refresh();
  if (state.player) state.player.refreshStrings();
}

// ---------------------------------------------------------------------------
// أكشنز المعرض
// ---------------------------------------------------------------------------

Object.assign(app.actions, {
  pickFiles() {
    if (state.busy) return;
    fileInput.value = '';
    fileInput.click();
  },

  toggleSelect(id) {
    if (!state.videos.some((v) => v.id === id)) return;
    const index = state.selectedIds.indexOf(id);
    if (index >= 0) state.selectedIds.splice(index, 1);
    else state.selectedIds.push(id);
    renderGallery(app);
  },

  selectAllVisible() {
    app.visibleVideos().forEach((v) => {
      if (!state.selectedIds.includes(v.id)) state.selectedIds.push(v.id);
    });
    renderGallery(app);
  },

  clearSelection() {
    state.selectedIds = [];
    renderGallery(app);
  },

  setFilter(filter) {
    state.filter = filter === 'favorites' ? 'favorites' : 'all';
    state.query = '';
    renderGallery(app);
  },

  setQuery(q) {
    state.query = String(q || '');
    renderGallery(app);
  },

  toggleFavorite(id) {
    const video = state.videos.find((v) => v.id === id);
    if (!video) return;
    video.favorite = !video.favorite;
    if (!video.sessionOnly) db.updateVideoMeta({ ...video });
    renderGallery(app);
  },

  askRemoveVideo(id) {
    const video = state.videos.find((v) => v.id === id);
    if (!video) return;
    const s = app.s();
    showConfirm({
      iconName: 'trash',
      tone: '',
      title: s.removeVideoTitle,
      body: s.removeVideoBody(video.title),
      confirmText: s.remove,
      cancelText: s.cancel,
      onConfirm: () => removeVideo(id),
    });
  },

  goSetupFromSelection() {
    const ids = state.selectedIds.filter((id) => state.videos.some((v) => v.id === id));
    if (ids.length === 0) return;
    state.setupIds = ids.slice();
    state.enabledIds = new Set(ids);
    state.query = '';
    setScreen('setup');
    renderSetup(app);
  },

  restoreLastPlaylist() {
    const { entries } = app.restorableLast();
    if (entries.length === 0) return;
    const ids = entries.map((e) => e.video.id);
    state.setupIds = ids;
    state.enabledIds = new Set(ids);
    state.trims = {};
    entries.forEach((e) => { if (e.trim) state.trims[e.video.id] = { startMs: e.trim.startMs, endMs: e.trim.endMs }; });
    state.selectedIds = ids.slice();
    state.query = '';
    setScreen('setup');
    renderSetup(app);
  },
});

async function removeVideo(id) {
  const index = state.videos.findIndex((v) => v.id === id);
  if (index < 0) return;
  const [video] = state.videos.splice(index, 1);
  state.selectedIds = state.selectedIds.filter((x) => x !== id);
  delete state.trims[id];
  state.enabledIds.delete(id);
  state.setupIds = state.setupIds.filter((x) => x !== id);
  const cached = urlCache.get(id);
  if (cached) {
    try { URL.revokeObjectURL(cached.url); } catch (_) { /* ignore */ }
    urlCache.delete(id);
  }
  if (!video.sessionOnly) {
    try { await db.deleteVideo(id); } catch (_) { /* ignore */ }
  }
  if (state.screen === 'gallery') renderGallery(app);
  else refresh();
}

// ---------------------------------------------------------------------------
// أكشنز إعداد التشغيل
// ---------------------------------------------------------------------------

Object.assign(app.actions, {
  backToGallery() {
    state.setupIds.forEach((id) => { if (!state.selectedIds.includes(id)) state.selectedIds.push(id); });
    // نرجع لاختيار المعرض زي ما هو (اللي اتفعل في الإعداد هو اللي هيتشغل).
    setScreen('gallery');
    renderGallery(app);
  },

  toggleEnabled(id) {
    if (state.enabledIds.has(id)) state.enabledIds.delete(id);
    else state.enabledIds.add(id);
    renderSetup(app);
  },

  setAllEnabled(enabled) {
    state.enabledIds = enabled ? new Set(state.setupIds) : new Set();
    renderSetup(app);
  },

  openTrim(id) {
    const trim = state.trims[id] || null;
    openTrim(app, id, trim, (range) => {
      if (range && range.endMs - range.startMs >= TRIM_MIN_MS) state.trims[id] = range;
      else delete state.trims[id];
      renderSetup(app);
    });
  },

  setMode(mode) {
    if (!['loopAll', 'shuffle', 'once'].includes(mode)) return;
    state.mode = mode;
    db.saveSetting('mode', mode);
    renderSetup(app);
  },

  setTimer(minutes) {
    const value = intIn(minutes, 0, MAX_TIMER_MINUTES, 0);
    state.timerMinutes = value;
    db.saveSetting('timer', value);
    renderSetup(app);
  },

  setCustomTimer(minutes) {
    const value = intIn(minutes, 1, MAX_TIMER_MINUTES, state.customTimerMinutes);
    state.customTimerMinutes = value;
    db.saveSetting('customTimer', value);
  },

  setLock(on) {
    state.lockScreen = !!on;
    db.saveSetting('lock', state.lockScreen);
    renderSetup(app);
  },

  setFade(on) {
    state.fadeOut = !!on;
    db.saveSetting('fade', state.fadeOut);
    renderSetup(app);
  },

  startPlaybackFromSetup() {
    const s = app.s();
    const entries = [];
    state.setupIds.forEach((id) => {
      if (!state.enabledIds.has(id)) return;
      const video = state.videos.find((v) => v.id === id);
      if (!video) return;
      const raw = state.trims[id];
      const trim = raw && raw.endMs - raw.startMs >= TRIM_MIN_MS
        ? { startMs: Math.round(raw.startMs), endMs: Math.round(raw.endMs) }
        : null;
      entries.push({ video, trim });
    });
    if (entries.length === 0) {
      toast(s.needOneVideo, 'error');
      return;
    }
    const lockAvailable = state.timerMinutes > 0 || state.mode === 'once';
    const config = {
      entries,
      mode: state.mode,
      timerMinutes: state.timerMinutes,
      lockScreen: state.lockScreen && lockAvailable,
      fadeOut: state.fadeOut && state.timerMinutes > 0,
      startBrightness: state.prefs.brightness,
    };
    app.startPlayback(config);
  },
});

function startPlayback(config) {
  state.lastPlaylist = config.entries.map((e) => ({ id: e.video.id, trim: e.trim ? { ...e.trim } : null }));
  savePlaylist();

  if (state.player) {
    try { state.player.destroy(); } catch (_) { /* ignore */ }
    state.player = null;
  }
  setScreen('player');
  state.player = new Player(app, config);
}

function exitPlayer() {
  if (state.player) {
    try { state.player.destroy(); } catch (_) { /* ignore */ }
    state.player = null;
  }
  state.screen = 'setup';
  setScreen('setup');
  renderSetup(app);
}

// ---------------------------------------------------------------------------
// نافذة تأكيد عامة
// ---------------------------------------------------------------------------

function showConfirm({ iconName = 'info', tone = '', title, body, confirmText, cancelText, onConfirm }) {
  const wrap = document.createElement('div');
  wrap.className = 'dialog-wrap';
  wrap.innerHTML = `
    <div class="dialog" role="dialog" aria-modal="true">
      <div class="d-icon ${tone}">${icon(iconName, 26)}</div>
      <h3>${esc(title)}</h3>
      <p>${esc(body)}</p>
      <div class="d-actions">
        <button class="btn btn-ghost" type="button" data-cancel>${esc(cancelText)}</button>
        <button class="btn btn-danger" type="button" data-ok>${esc(confirmText)}</button>
      </div>
    </div>`;
  overlayRoot.appendChild(wrap);

  const onKey = (ev) => {
    if (ev.key === 'Escape') { ev.preventDefault(); close(); }
  };
  function close() {
    document.removeEventListener('keydown', onKey, true);
    wrap.remove();
  }
  wrap.addEventListener('click', (ev) => {
    if (ev.target === wrap || ev.target.closest('[data-cancel]')) { close(); return; }
    if (ev.target.closest('[data-ok]')) { close(); if (onConfirm) onConfirm(); }
  });
  document.addEventListener('keydown', onKey, true);
  setTimeout(() => { const ok = wrap.querySelector('[data-ok]'); if (ok) { try { ok.focus(); } catch (_) { /* ignore */ } } }, 60);
}

// ---------------------------------------------------------------------------
// إضافة فيديوهات من الجهاز
// ---------------------------------------------------------------------------

function isVideoFile(file) {
  if (!file) return false;
  if (file.type && file.type.startsWith('video/')) return true;
  return /\.(mp4|m4v|mov|qt|webm|mkv|3gp|3g2|avi|ts|mts|m2ts|hevc)$/i.test(file.name || '');
}

function titleFromName(name) {
  let base = String(name || '').replace(/\.[^.]+$/, '');
  base = base.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return base || 'Video';
}

/** يقرأ مدة وأبعاد وصورة مصغّرة من ملف فيديو (من غير رفعه لأي مكان). */
function probeVideo(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    let settled = false;
    let timer = 0;

    const cleanup = () => {
      clearTimeout(timer);
      try { video.pause(); } catch (_) { /* ignore */ }
      try { video.removeAttribute('src'); video.load(); } catch (_) { /* ignore */ }
      try { if (video.parentNode) video.parentNode.removeChild(video); } catch (_) { /* ignore */ }
      try { URL.revokeObjectURL(url); } catch (_) { /* ignore */ }
    };
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn(value);
    };

    timer = setTimeout(() => finish(reject, new Error('timeout')), 30000);

    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    // على iOS Safari لازم الفيديو يكون جوه الصفحة (ولو مخفي) عشان يقدر يطلع صورة مصغّرة.
    video.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
    video.setAttribute('aria-hidden', 'true');
    document.body.appendChild(video);

    video.addEventListener('error', () => finish(reject, new Error('unreadable')), { once: true });

    /** يقرأ الأبعاد ويستخرج صورة مصغّرة بعد ما تكون المدة معروفة. */
    function extractInfo(real) {
      if (settled) return;
      const durationMs = Math.round(real * 1000);
      const width = video.videoWidth || 0;
      const height = video.videoHeight || 0;

      const result = { durationMs, width, height, thumb: null };
      let thumbDone = false;
      const finishProbe = () => {
        if (thumbDone) return;
        thumbDone = true;
        clearTimeout(thumbTimer);
        finish(resolve, result);
      };
      const thumbTimer = setTimeout(finishProbe, 6000);
      const thumbPos = Math.min(1, Math.max(0.1, real * 0.1));
      const onSeeked = () => {
        if (settled || thumbDone) return;
        // لو لسه المتصفح بيقفز لمكان تاني (مثلاً بعد حل مشكلة المدة) نستنى القفزة بتاعتنا.
        if (Math.abs(video.currentTime - thumbPos) > 0.75) return;
        video.removeEventListener('seeked', onSeeked);
        try {
          const canvasW = Math.min(480, width || 480);
          const ratio = width > 0 && height > 0 ? height / width : 9 / 16;
          const canvasH = Math.max(1, Math.round(canvasW * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = canvasW;
          canvas.height = canvasH;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(video, 0, 0, canvasW, canvasH);
          result.thumb = canvas.toDataURL('image/jpeg', 0.72);
        } catch (_) {
          result.thumb = null;
        }
        finishProbe();
      };
      video.addEventListener('seeked', onSeeked);

      try {
        video.currentTime = thumbPos;
      } catch (_) {
        finishProbe();
      }
    }

    video.addEventListener('loadedmetadata', () => {
      const real = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      if (real) { extractInfo(real); return; }

      // بعض الملفات (زي بعض التسجيلات) مبتعلنش مدتها غير لما المتصفح يوصل لآخرها.
      if (video.duration === Infinity || Number.isNaN(video.duration)) {
        let resolved = false;
        const onDur = () => {
          if (resolved || settled) return;
          if (Number.isFinite(video.duration) && video.duration > 0) {
            resolved = true;
            video.removeEventListener('durationchange', onDur);
            video.removeEventListener('timeupdate', onDur);
            extractInfo(video.duration);
          }
        };
        video.addEventListener('durationchange', onDur);
        video.addEventListener('timeupdate', onDur);
        try {
          video.currentTime = 1e7;
        } catch (_) {
          finish(reject, new Error('no-duration'));
          return;
        }
        setTimeout(() => {
          if (!resolved && !settled) finish(reject, new Error('no-duration'));
        }, 4000);
        return;
      }

      finish(reject, new Error('no-duration'));
    }, { once: true });

    try {
      video.src = url;
      video.load();
    } catch (_) {
      finish(reject, new Error('load-failed'));
    }
  });
}

function showBusy() {
  let el = document.getElementById('hg-busy');
  if (!el) {
    el = document.createElement('div');
    el.id = 'hg-busy';
    el.className = 'busy';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML = `
      <div class="box">
        <span class="spinner"></span>
        <p id="hg-busy-text"></p>
        <div class="bar"><i id="hg-busy-bar" style="width:0%"></i></div>
      </div>`;
    document.body.appendChild(el);
  }
  return el;
}

function updateBusy(el, text, pct) {
  if (!el) return;
  const t = el.querySelector('#hg-busy-text');
  const b = el.querySelector('#hg-busy-bar');
  if (t) t.textContent = text;
  if (b) b.style.width = `${clamp(pct, 0, 100)}%`;
}

function hideBusy() {
  const el = document.getElementById('hg-busy');
  if (el) el.remove();
}

/** يعالج الملفات اللي المستخدم اختارها ويضيفها لمكتبته (محليًا على الجهاز). */
async function handleFiles(fileList) {
  const files = Array.from(fileList || []).filter(isVideoFile);
  if (files.length === 0) return;

  state.busy = true;
  const s = app.s();
  const busyEl = showBusy();
  updateBusy(busyEl, s.addingVideos(0, files.length), 0);

  const failed = [];
  let addedPersisted = 0;
  let addedSession = 0;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    updateBusy(busyEl, s.addingVideos(i, files.length), (i / files.length) * 100);
    // نسمح للمتصفح يرسم شاشة الانتظار
    await new Promise((r) => setTimeout(r, 30));

    try {
      const info = await probeVideo(file);

      // نتجاهل نفس الملف لو اتضاف قبل كده (نفس الاسم والحجم والمدة)
      const duplicate = state.videos.find((v) => v.name === file.name && v.size === file.size && Math.abs((v.durationMs || 0) - info.durationMs) <= 500);
      if (duplicate) continue;

      const meta = {
        id: uid(),
        title: titleFromName(file.name),
        name: file.name || 'video',
        size: file.size || 0,
        durationMs: info.durationMs,
        width: info.width,
        height: info.height,
        addedAt: Date.now(),
        favorite: false,
        thumb: info.thumb,
        sessionOnly: false,
      };

      let persisted = false;
      try {
        await db.putVideo(meta, file);
        persisted = true;
      } catch (_) {
        persisted = false;
      }
      if (!persisted) {
        meta.sessionOnly = true;
        addedSession += 1;
      } else {
        addedPersisted += 1;
      }

      urlCache.set(meta.id, { url: URL.createObjectURL(file), blob: file });
      state.videos.unshift(meta);
      updateGalleryDynamic(app);
    } catch (_) {
      failed.push(file.name || 'video');
    }

    updateBusy(busyEl, s.addingVideos(i + 1, files.length), ((i + 1) / files.length) * 100);
  }

  hideBusy();
  state.busy = false;

  if (addedPersisted > 0 && !persistRequested) {
    persistRequested = true;
    db.requestPersistentStorage();
  }
  if (failed.length > 0) {
    toast(s.addFailed(failed[0]), 'error', 3200);
  }
  if (state.screen === 'gallery') renderGallery(app);
  else refresh();
}

// ---------------------------------------------------------------------------
// تجهيز روابط التشغيل مقدمًا (عشان أول تشغيل على iOS يبدأ من غير انتظار)
// ---------------------------------------------------------------------------

async function primeUrls() {
  const list = state.videos.slice();
  for (const video of list) {
    if (urlCache.has(video.id)) continue;
    if (video.sessionOnly) continue;
    try {
      const blob = await db.getVideoBlob(video.id);
      if (blob && !urlCache.has(video.id)) {
        urlCache.set(video.id, { url: URL.createObjectURL(blob), blob });
      }
    } catch (_) { /* نتجاهل */ }
  }
}

// ---------------------------------------------------------------------------
// التسجيل والبداية
// ---------------------------------------------------------------------------

async function boot() {
  loadPrefs();
  applyDocumentLang();

  // تحميل مكتبة الفيديوهات المحفوظة على الجهاز
  try {
    const rows = await db.listVideos();
    const seen = new Set();
    state.videos = rows
      .filter((row) => row && typeof row.id === 'string' && !seen.has(row.id) && (seen.add(row.id), true))
      .map((row) => ({
        id: row.id,
        title: row.title || titleFromName(row.name || ''),
        name: row.name || 'video',
        size: Number(row.size) || 0,
        durationMs: Number(row.durationMs) || 0,
        width: Number(row.width) || 0,
        height: Number(row.height) || 0,
        addedAt: Number(row.addedAt) || 0,
        favorite: !!row.favorite,
        thumb: typeof row.thumb === 'string' ? row.thumb : null,
        sessionOnly: false,
      }))
      .sort((a, b) => b.addedAt - a.addedAt);
  } catch (_) {
    state.videos = [];
  }

  initGallery(app);
  initSetup(app);

  fileInput.addEventListener('change', () => {
    const files = Array.from(fileInput.files || []);
    fileInput.value = '';
    if (files.length > 0) handleFiles(files);
  });

  setScreen('gallery');
  renderGallery(app);

  // نجهّز روابط التشغيل في الخلفية
  primeUrls();

  // Service Worker (يعمل على HTTPS أو localhost فقط)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    try {
      const hadController = !!navigator.serviceWorker.controller;
      const bootedAt = Date.now();
      let swReloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        // أول تثبيت مش محتاج إعادة تحميل. لكن لو نسخة جديدة أخدت مكان القديمة،
        // نعمل تحديث مرة واحدة عشان المستخدم يشوف أحدث الملفات فورًا (طالما مفيش تشغيل شغال).
        if (!hadController || swReloaded) return;
        if (Date.now() - bootedAt > 20000) return;
        if (state.player || document.getElementById('p-root')) return;
        swReloaded = true;
        try { window.location.reload(); } catch (_) { /* ignore */ }
      });
      navigator.serviceWorker.register('./sw.js').catch(() => { /* ignore */ });
    } catch (_) { /* ignore */ }
  }
  window.HG.booted = true;
}

// للاختبارات والتصحيح من الكونسول
window.HG = {
  booted: false,
  app,
  state,
  actions: app.actions,
  db,
  probeVideo,
  handleFiles,
  renderGallery,
  renderSetup,
  setLang,
  getLang,
  formatDuration,
  resolutionText,
};

boot().catch((err) => {
  // لو حصل خطأ غير متوقع في البداية، نعرض رسالة بسيطة بدل شاشة فاضية.
  try {
    galleryEl.hidden = false;
    galleryEl.innerHTML = `<div class="empty"><div class="glyph">${icon('info', 38)}</div><h3>HunterGallery</h3><p>${esc(String(err && err.message ? err.message : err))}</p></div>`;
  } catch (_) { /* ignore */ }
});
