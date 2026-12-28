// أدوات مساعدة عامة: تنسيق الوقت والأحجام، أيقونات SVG، تنبيهات، حماية النصوص.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function clamp(value, low, high) {
  return Math.min(Math.max(value, low), high);
}

export function uid() {
  if (globalThis.crypto && typeof crypto.randomUUID === 'function') {
    try { return crypto.randomUUID(); } catch (_) { /* fall through */ }
  }
  let out = '';
  for (let i = 0; i < 4; i++) out += Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, '0');
  return out;
}

/** يهرب النص قبل وضعه داخل HTML. */
export function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 0:10 / 1:02:03 — نفس تنسيق تطبيق الأندرويد والآيفون. */
export function formatDuration(ms) {
  const safe = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  const total = Math.floor(safe / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/** عدّاد مؤقت النوم: يقرّب لفوق عشان ميعرضش 00:00 والمؤقت لسه شغال. */
export function formatCountdown(ms) {
  const safe = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  const total = Math.floor((safe + 999) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}

/** 1x / 0.75x / 1.25x ... */
export function formatSpeed(value) {
  const rounded = Math.round(value * 100) / 100;
  if (Math.abs(rounded - Math.round(rounded)) < 0.01) return `${Math.round(rounded)}x`;
  let text = rounded.toFixed(2);
  while (text.endsWith('0')) text = text.slice(0, -1);
  if (text.endsWith('.')) text = text.slice(0, -1);
  return `${text}x`;
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/** "1080p" من أبعاد الفيديو (أصغر ضلع). */
export function resolutionText(width, height) {
  const short = Math.min(Number(width) || 0, Number(height) || 0);
  return short > 0 ? `${short}p` : '';
}

/** يحول الأرقام العربية/الفارسية لإنجليزية ويشيل أي حاجة تانية. */
export function normalizeDigits(input, maxLength = 3) {
  let out = '';
  for (const ch of String(input || '')) {
    const code = ch.codePointAt(0);
    let digit = null;
    if (code >= 48 && code <= 57) digit = String.fromCharCode(code);
    else if (code >= 0x0660 && code <= 0x0669) digit = String.fromCharCode(code - 0x0660 + 48);
    else if (code >= 0x06F0 && code <= 0x06F9) digit = String.fromCharCode(code - 0x06F0 + 48);
    if (digit !== null) {
      out += digit;
      if (out.length >= maxLength) break;
    }
  }
  return out;
}

/** هل المتصفح/الجهاز آيفون أو آيباد؟ (لتلميحات الصوت واللمس) */
export function isIOS() {
  const ua = navigator.userAgent || '';
  const touchMac = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return /iPad|iPhone|iPod/.test(ua) || touchMac;
}

export function prefersReducedMotion() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; }
}

// ---------------------------------------------------------------------------
// أيقونات SVG (خطية بنفس أسلوب التطبيق)
// ---------------------------------------------------------------------------

const ICONS = {
  play: { fill: true, body: '<polygon points="6 3.5 20 12 6 20.5 6 3.5"/>' },
  pause: { fill: true, body: '<rect x="6" y="4" width="4.2" height="16" rx="1"/><rect x="13.8" y="4" width="4.2" height="16" rx="1"/>' },
  plus: { body: '<path d="M12 5v14M5 12h14"/>' },
  x: { body: '<path d="M6 6l12 12M18 6L6 18"/>' },
  check: { body: '<path d="M4.5 12.5l5 5L19.5 7"/>' },
  'chevron-left': { body: '<path d="M15 18l-6-6 6-6"/>' },
  'chevron-right': { body: '<path d="M9 18l6-6-6-6"/>' },
  search: { body: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>' },
  star: { body: '<path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9L12 2.6z"/>' },
  'star-filled': { fill: true, body: '<path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9L12 2.6z"/>' },
  trash: { body: '<path d="M3.5 6h17M9 6V4.2h6V6M6.2 6l.9 13.8h9.8L17.8 6M10 10.5v5.5M14 10.5v5.5"/>' },
  scissors: { body: '<circle cx="6" cy="6" r="2.8"/><circle cx="6" cy="18" r="2.8"/><path d="M20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12"/>' },
  repeat: { body: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>' },
  shuffle: { body: '<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>' },
  timer: { body: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.8 1.8M9 2.5h6"/>' },
  lock: { body: '<rect x="4" y="10.5" width="16" height="10.5" rx="2.2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>' },
  info: { body: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v5.5M12 7.6v.4"/>' },
  sun: { body: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.2M12 19.8V22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2 12h2.2M19.8 12H22M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/>' },
  volume: { body: '<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>' },
  'volume-mute': { body: '<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M22 9l-6 6M16 9l6 6"/>' },
  speed: { fill: true, body: '<polygon points="13 19 22 12 13 5 13 19"/><polygon points="2 19 11 12 2 5 2 19"/>' },
  expand: { body: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>' },
  contract: { body: '<path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/>' },
  'zoom-in': { body: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>' },
  'zoom-out': { body: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/>' },
  fullscreen: { body: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>' },
  'fullscreen-exit': { body: '<path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/>' },
  bolt: { fill: true, body: '<path d="M13 2L4.5 13.5H11L9.5 22 19 10h-6.5L13 2z"/>' },
  globe: { body: '<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5a14.5 14.5 0 0 1 4 9.5 14.5 14.5 0 0 1-4 9.5 14.5 14.5 0 0 1-4-9.5 14.5 14.5 0 0 1 4-9.5z"/>' },
  film: { body: '<rect x="2.5" y="4" width="19" height="16" rx="2.5"/><path d="M7.5 4v16M16.5 4v16M2.5 9h5M2.5 15h5M16.5 9h5M16.5 15h5"/>' },
  pencil: { body: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>' },
  moon: { body: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>' },
  restore: { body: '<path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5"/>' },
  previous: { fill: true, body: '<polygon points="19 20 9 12 19 4 19 20"/><rect x="5" y="4" width="2.2" height="16" rx="1"/>' },
  next: { fill: true, body: '<polygon points="5 4 15 12 5 20 5 4"/><rect x="16.8" y="4" width="2.2" height="16" rx="1"/>' },
  back10: { body: '<path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5"/><text x="12" y="15.2" text-anchor="middle" font-size="7.4" font-weight="700" fill="currentColor" stroke="none" font-family="Arial, sans-serif">10</text>' },
  forward10: { body: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/><text x="12" y="15.2" text-anchor="middle" font-size="7.4" font-weight="700" fill="currentColor" stroke="none" font-family="Arial, sans-serif">10</text>' },
  'volume-off': { body: '<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M22 9l-6 6M16 9l6 6"/>' },
  home: { body: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>' },
};

/** يرجع وسم <svg> جاهز. */
export function icon(name, size = 20, extraClass = '') {
  const def = ICONS[name] || ICONS.info;
  const cls = `ic ${extraClass}`.trim();
  if (def.fill) {
    return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true">${def.body}</svg>`;
  }
  return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${def.body}</svg>`;
}

// ---------------------------------------------------------------------------
// التنبيهات (Toast)
// ---------------------------------------------------------------------------

let toastTimer = 0;

/** يعرض رسالة قصيرة أسفل الشاشة. النوع: info | error | success */
export function toast(message, kind = 'info', durationMs = 2600) {
  let host = document.getElementById('toast-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'toast-host';
    host.className = 'toast-host';
    host.setAttribute('role', 'status');
    host.setAttribute('aria-live', 'polite');
    document.body.appendChild(host);
  }
  host.innerHTML = `<div class="toast toast-${kind}">${esc(message)}</div>`;
  const node = host.firstElementChild;
  // إعادة تشغيل حركة الظهور
  void node.offsetWidth;
  node.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    node.classList.remove('show');
    setTimeout(() => { if (node.parentNode === host) host.innerHTML = ''; }, 260);
  }, durationMs);
}

/** ينسخ نص للحافظة (مع بديل للمتصفحات القديمة). */
export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) { /* fall through */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (_) {
    return false;
  }
}

/** انتظار بسيط. */
export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** يحدّث الجزء الملوّن من شريط التمرير (متغير --fill في CSS). */
export function paintRange(input) {
  if (!input) return;
  const min = Number(input.min) || 0;
  const max = Number(input.max);
  const value = Number(input.value) || 0;
  const span = Number.isFinite(max) ? max - min : 0;
  const pct = span > 0 ? ((value - min) / span) * 100 : 0;
  input.style.setProperty('--fill', `${Math.max(0, Math.min(100, pct))}%`);
}

/** يحدّث كل شرائط التمرير الظاهرة جوه عنصر. */
export function paintRanges(root) {
  if (!root) return;
  root.querySelectorAll('input[type="range"]').forEach(paintRange);
}
