// محرر قص المقطع: معاينة المقطع المحدد + تحديد البداية والنهاية + أطوال سريعة.
// نفس منطق TrimViewModel في نسخة الآيفون/الأندرويد.

import { esc, formatDuration, icon, clamp, paintRange } from './util.js';
import { TRIM_MIN_MS, QUICK_LENGTHS } from './constants.js';

export function openTrim(app, videoId, initialTrim, onSave) {
  const s = app.s();
  const video = app.state.videos.find((v) => v.id === videoId);
  if (!video) return;

  const hadTrim = !!initialTrim;
  const minSeg = TRIM_MIN_MS;

  let durationMs = Math.max(0, Math.round(video.durationMs || 0));
  let startMs = clamp(initialTrim ? initialTrim.startMs : 0, 0, Math.max(durationMs - minSeg, 0));
  let endMs = durationMs;
  if (initialTrim) {
    const minEnd = Math.min(startMs + minSeg, durationMs);
    endMs = clamp(initialTrim.endMs, minEnd, Math.max(durationMs, minEnd));
  }
  let positionMs = startMs;

  let ready = false;
  let error = null;
  let playing = false;
  let previewing = false;
  let closed = false;
  let initialSeekDone = false;
  let rafId = 0;
  let objectUrl = null;

  const el = document.createElement('div');
  el.className = 'overlay';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.innerHTML = `
    <div class="full">
      <div class="ov-head">
        <button class="icon-btn" type="button" data-t="close" aria-label="${esc(s.close)}">${icon('x', 21)}</button>
        <div class="ov-title">
          <h2>${esc(s.trimTitle)}</h2>
          <p>${esc(video.title)}</p>
        </div>
      </div>

      <div class="scroll" style="flex:1;padding-top:2px">
        <div class="trim-preview">
          <video id="t-video" playsinline webkit-playsinline preload="auto" disablepictureinpicture></video>
          <span class="tp-badge" id="t-badge" hidden>${esc(s.previewBadge)}</span>
          <div class="tp-status" id="t-status"><span class="spinner"></span></div>
          <button class="tp-play" type="button" id="t-play" aria-label="${esc(s.previewPlay)}" disabled>${icon('play', 24)}</button>
        </div>

        <div class="card gold">
          <div class="seg-summary">
            ${icon('scissors', 15)}<span>${esc(s.chosenSegment)}</span><span class="len" id="t-len"></span>
          </div>
          <div class="seg-desc" id="t-range-info"></div>

          <div class="row-label" style="display:flex;align-items:center;justify-content:space-between;gap:6px">
            <span class="lbl" style="font-size:14px;font-weight:800">${esc(s.videoPosition)}</span>
            <span class="val violet" id="t-pos-label" style="font-size:12.5px;font-weight:800;color:var(--violet-soft);direction:ltr"></span>
          </div>
          <input type="range" id="t-pos" min="0" max="1000" step="50" value="0" aria-label="${esc(s.videoPosition)}">

          <div class="mark-row">
            <button class="mark-btn teal" type="button" id="t-mark-start">${esc(s.markStart)}</button>
            <button class="mark-btn pink" type="button" id="t-mark-end">${esc(s.markEnd)}</button>
          </div>
        </div>

        <div class="card">
          <div style="font-size:14px;font-weight:800;margin-bottom:2px">${esc(s.fineTune)}</div>

          <div class="row-label" style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:6px">
            <span class="lbl" style="font-size:13.5px;font-weight:800">${esc(s.segmentStart)}</span>
            <span class="stepper-row">
              <button class="mini-btn" type="button" data-step="start:-1000" aria-label="-1s">-1s</button>
              <span class="val teal" id="t-start-label" style="font-size:13.5px;font-weight:800;color:var(--teal);direction:ltr;min-width:44px;text-align:center"></span>
              <button class="mini-btn" type="button" data-step="start:1000" aria-label="+1s">+1s</button>
            </span>
          </div>
          <input type="range" id="t-start" class="teal" min="0" max="1000" step="50" value="0" aria-label="${esc(s.segmentStart)}">

          <div class="row-label" style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:8px">
            <span class="lbl" style="font-size:13.5px;font-weight:800">${esc(s.segmentEnd)}</span>
            <span class="stepper-row">
              <button class="mini-btn" type="button" data-step="end:-1000" aria-label="-1s">-1s</button>
              <span class="val pink" id="t-end-label" style="font-size:13.5px;font-weight:800;color:var(--pink);direction:ltr;min-width:44px;text-align:center"></span>
              <button class="mini-btn" type="button" data-step="end:1000" aria-label="+1s">+1s</button>
            </span>
          </div>
          <input type="range" id="t-end" class="pink" min="0" max="1000" step="50" value="0" aria-label="${esc(s.segmentEnd)}">

          <div style="font-size:12px;color:var(--text2);margin-top:8px">${esc(s.quickLengths)}</div>
          <div class="chip-row" id="t-quick" style="margin-top:6px">
            ${QUICK_LENGTHS.map((sec) => `<button class="chip" type="button" data-sec="${sec}">${esc(s.quickLength(sec))}</button>`).join('')}
          </div>
        </div>
      </div>

      <div class="bottom-bar" style="flex-direction:row;align-items:center">
        <button class="btn btn-danger-ghost" type="button" id="t-clear" hidden>${esc(s.clearSegment)}</button>
        <button class="btn btn-primary" type="button" id="t-save" style="flex:1">${icon('check', 19)}<span>${esc(s.saveSegment)}</span></button>
      </div>
    </div>`;

  app.overlayRoot.appendChild(el);

  const q = (sel) => el.querySelector(sel);
  const vid = q('#t-video');
  const badge = q('#t-badge');
  const status = q('#t-status');
  const playBtn = q('#t-play');
  const lenEl = q('#t-len');
  const rangeInfo = q('#t-range-info');
  const posLabel = q('#t-pos-label');
  const posSlider = q('#t-pos');
  const markStartBtn = q('#t-mark-start');
  const markEndBtn = q('#t-mark-end');
  const startSlider = q('#t-start');
  const endSlider = q('#t-end');
  const startLabel = q('#t-start-label');
  const endLabel = q('#t-end-label');
  const quickWrap = q('#t-quick');
  const clearBtn = q('#t-clear');
  const saveBtn = q('#t-save');

  // -------------------------------------------------------------------------
  // رسم الحالة
  // -------------------------------------------------------------------------

  function paintPosition() {
    const maxDur = Math.max(durationMs, 1);
    const pos = clamp(positionMs, 0, maxDur);
    posLabel.textContent = `${formatDuration(pos)} / ${formatDuration(durationMs)}`;
    posSlider.max = String(maxDur);
    posSlider.value = String(pos);
    paintRange(posSlider);
    markStartBtn.disabled = !(positionMs <= endMs - minSeg);
    markEndBtn.disabled = !(positionMs >= startMs + minSeg);
  }

  function paint() {
    const maxDur = Math.max(durationMs, 1);

    lenEl.textContent = formatDuration(Math.max(0, endMs - startMs));
    rangeInfo.textContent = s.segmentRangeInfo(formatDuration(startMs), formatDuration(endMs));

    // شريط مكان الفيديو
    paintPosition();

    // شريط بداية المقطع
    const maxStart = Math.max(endMs - minSeg, 0);
    startSlider.min = '0';
    startSlider.max = String(Math.max(maxStart, 1));
    startSlider.value = String(clamp(startMs, 0, Math.max(maxStart, 1)));
    startSlider.disabled = maxStart <= 0;
    paintRange(startSlider);
    startLabel.textContent = formatDuration(startMs);

    // شريط نهاية المقطع
    const minEnd = Math.min(startMs + minSeg, durationMs);
    endSlider.min = String(minEnd);
    endSlider.max = String(Math.max(durationMs, minEnd, 1));
    endSlider.value = String(clamp(endMs, minEnd, Math.max(durationMs, minEnd)));
    endSlider.disabled = durationMs - minEnd <= 0;
    paintRange(endSlider);
    endLabel.textContent = formatDuration(endMs);

    // أزرار الأطوال السريعة
    quickWrap.querySelectorAll('[data-sec]').forEach((btn) => {
      const lengthMs = Number(btn.dataset.sec) * 1000;
      const targetEnd = Math.min(startMs + lengthMs, durationMs);
      const on = Math.abs(endMs - targetEnd) <= 400 && targetEnd - startMs >= minSeg;
      btn.classList.toggle('selected', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    // زر المسح
    clearBtn.hidden = !(hadTrim || startMs > 250 || endMs < durationMs - 250);

    // المعاينة
    badge.hidden = !previewing;
    playBtn.classList.toggle('playing', playing);
    playBtn.innerHTML = icon(playing ? 'pause' : 'play', 24);
    playBtn.setAttribute('aria-label', playing ? s.previewPause : s.previewPlay);
    playBtn.disabled = !ready || !!error;

    if (error) {
      status.hidden = false;
      status.innerHTML = `<span>${esc(error)}</span>`;
    } else if (!ready) {
      status.hidden = false;
      status.innerHTML = '<span class="spinner sm"></span>';
    } else {
      status.hidden = true;
      status.innerHTML = '';
    }
  }

  // -------------------------------------------------------------------------
  // التشغيل والمعاينة
  // -------------------------------------------------------------------------

  function currentMs() {
    const t = vid.currentTime;
    return Number.isFinite(t) ? Math.max(0, t * 1000) : positionMs;
  }

  function rawSeek(ms) {
    const value = clamp(ms, 0, Math.max(durationMs, 0));
    try { vid.currentTime = value / 1000; } catch (_) { /* metadata لسه محمّلة */ }
  }

  function safePlay() {
    try {
      const p = vid.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => { playing = false; previewing = false; paint(); });
      }
      return p;
    } catch (_) {
      playing = false;
      previewing = false;
      paint();
      return null;
    }
  }

  function tick() {
    rafId = 0;
    if (closed || !playing) return;
    const cur = currentMs();
    if (previewing) {
      if (cur >= endMs - 30) {
        rawSeek(startMs);
        positionMs = startMs;
        safePlay();
      } else {
        positionMs = clamp(cur, 0, Math.max(durationMs, 1));
      }
    } else {
      positionMs = clamp(cur, 0, Math.max(durationMs, 1));
    }
    paintPosition();
    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  function togglePlay() {
    if (error || !ready) return;
    if (playing) {
      vid.pause();
      playing = false;
      paint();
      return;
    }
    const pos = currentMs();
    if (!previewing || pos < startMs || pos >= endMs - 40) {
      rawSeek(startMs);
      positionMs = startMs;
    }
    previewing = true;
    playing = true;
    paint();
    safePlay();
    startLoop();
  }

  function seek(ms) {
    previewing = false;
    if (playing) {
      vid.pause();
      playing = false;
    }
    const value = clamp(ms, 0, Math.max(durationMs, 0));
    positionMs = value;
    rawSeek(value);
    paint();
  }

  function adjustIfNeeded() {
    if (previewing && playing) {
      const pos = currentMs();
      if (pos < startMs - 80 || pos >= endMs - 40) {
        rawSeek(startMs);
        positionMs = startMs;
      }
    }
  }

  function setStart(ms) {
    const maxStart = Math.max(endMs - minSeg, 0);
    startMs = clamp(ms, 0, maxStart);
    adjustIfNeeded();
    paint();
  }

  function setEnd(ms) {
    const minEnd = Math.min(startMs + minSeg, durationMs);
    endMs = clamp(ms, minEnd, durationMs);
    adjustIfNeeded();
    paint();
  }

  function markStart() {
    const maxStart = Math.max(endMs - minSeg, 0);
    startMs = clamp(positionMs, 0, maxStart);
    adjustIfNeeded();
    paint();
  }

  function markEnd() {
    const minEnd = Math.min(startMs + minSeg, durationMs);
    endMs = clamp(positionMs, minEnd, durationMs);
    adjustIfNeeded();
    paint();
  }

  function handleReady() {
    if (closed) return;
    const real = Math.round((Number.isFinite(vid.duration) ? vid.duration : 0) * 1000);
    if (real > 0 && Math.abs(real - durationMs) > 80) {
      const oldEnd = endMs;
      durationMs = real;
      startMs = clamp(startMs, 0, Math.max(real - minSeg, 0));
      endMs = hadTrim ? clamp(oldEnd, Math.min(startMs + minSeg, real), real) : real;
      positionMs = clamp(positionMs, 0, real);
    } else if (durationMs <= 0 && real > 0) {
      durationMs = real;
      endMs = real;
    }
    if (!initialSeekDone) {
      initialSeekDone = true;
      rawSeek(startMs);
      positionMs = startMs;
    }
    ready = true;
    paint();
  }

  // -------------------------------------------------------------------------
  // الأحداث
  // -------------------------------------------------------------------------

  vid.addEventListener('loadedmetadata', handleReady);
  vid.addEventListener('durationchange', () => { if (!ready && Number.isFinite(vid.duration) && vid.duration > 0) handleReady(); });
  vid.addEventListener('error', () => {
    if (closed || error) return;
    error = ready ? s.trimPlayError : s.trimOpenError;
    ready = true;
    playing = false;
    previewing = false;
    paint();
  });
  vid.addEventListener('ended', () => {
    if (closed) return;
    rawSeek(startMs);
    positionMs = startMs;
    if (previewing && playing) safePlay();
    paintPosition();
  });
  vid.addEventListener('pause', () => {
    if (!closed && playing) {
      playing = false;
      paint();
    }
  });

  posSlider.addEventListener('input', () => seek(Number(posSlider.value)));
  startSlider.addEventListener('input', () => setStart(Number(startSlider.value)));
  endSlider.addEventListener('input', () => setEnd(Number(endSlider.value)));

  el.addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-t]');
    if (t) { close(); return; }

    const step = ev.target.closest('[data-step]');
    if (step) {
      const [which, delta] = step.dataset.step.split(':');
      const d = Number(delta) || 0;
      if (which === 'start') setStart(startMs + d);
      else setEnd(endMs + d);
      return;
    }

    const quick = ev.target.closest('[data-sec]');
    if (quick) {
      setEnd(startMs + Number(quick.dataset.sec) * 1000);
      return;
    }

    if (ev.target.closest('#t-play')) { togglePlay(); return; }
    if (ev.target.closest('#t-mark-start')) { markStart(); return; }
    if (ev.target.closest('#t-mark-end')) { markEnd(); return; }
    if (ev.target.closest('#t-clear')) {
      onSave(null);
      close();
      return;
    }
    if (ev.target.closest('#t-save')) {
      const whole = startMs <= 250 && endMs >= durationMs - 250;
      onSave(whole ? null : { startMs: Math.round(startMs), endMs: Math.round(endMs) });
      close();
    }
  });

  function onKey(ev) {
    if (ev.key === 'Escape') { ev.preventDefault(); close(); }
  }
  function onVisibility() {
    if (document.hidden && playing) {
      vid.pause();
      playing = false;
      paint();
    }
  }
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('visibilitychange', onVisibility);

  function close() {
    if (closed) return;
    closed = true;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('visibilitychange', onVisibility);
    try { vid.pause(); } catch (_) { /* ignore */ }
    try { vid.removeAttribute('src'); vid.load(); } catch (_) { /* ignore */ }
    if (objectUrl) { try { URL.revokeObjectURL(objectUrl); } catch (_) { /* ignore */ } objectUrl = null; }
    el.remove();
  }

  paint();

  // تحميل الفيديو من التخزين المحلي
  (async () => {
    let blob = null;
    try { blob = await app.getVideoBlob(videoId); } catch (_) { blob = null; }
    if (closed) return;
    if (!blob) {
      error = s.trimOpenError;
      ready = true;
      paint();
      return;
    }
    objectUrl = URL.createObjectURL(blob);
    vid.src = objectUrl;
    try { vid.load(); } catch (_) { /* ignore */ }
  })();
}
