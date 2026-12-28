// شاشة إعداد التشغيل: الفيديوهات المفعلة، قص المقاطع، وضع التكرار، مؤقت النوم، التلاشي وقفل الشاشة.

import { $, esc, formatDuration, icon, normalizeDigits, isIOS } from './util.js';
import { TIMER_PRESETS, CUSTOM_QUICK } from './constants.js';

const TRIM_MIN_MS = 500;
const pad2 = (n) => String(n).padStart(2, '0');

export function initSetup(app) {
  app.setupEl.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-action]');
    if (!el || !app.setupEl.contains(el)) return;
    const action = el.dataset.action;
    const id = el.dataset.id;
    switch (action) {
      case 'back': app.actions.backToGallery(); return;
      case 'toggle-lang': app.toggleLanguage(); return;
      case 'toggle-enabled': if (id) app.actions.toggleEnabled(id); return;
      case 'enable-all': app.actions.setAllEnabled(true); return;
      case 'disable-all': app.actions.setAllEnabled(false); return;
      case 'open-trim': if (id) app.actions.openTrim(id); return;
      case 'set-mode': app.actions.setMode(el.dataset.mode); return;
      case 'set-timer': app.actions.setTimer(Number(el.dataset.minutes)); return;
      case 'open-custom-timer': openCustomTimer(app); return;
      case 'toggle-fade': app.actions.setFade(!app.state.fadeOut); return;
      case 'toggle-lock': app.actions.setLock(!app.state.lockScreen); return;
      case 'start': app.actions.startPlaybackFromSetup(); return;
      default: return;
    }
  });
}

export function renderSetup(app) {
  const root = app.setupEl;
  const s = app.s();
  const state = app.state;
  const sp = $('.scroll', root);
  const prevScroll = sp ? sp.scrollTop : 0;

  const videos = state.setupIds
    .map((id) => state.videos.find((v) => v.id === id))
    .filter(Boolean);

  // لو كل الفيديوهات اتشالت من المكتبة، نرجع للمعرض.
  if (videos.length === 0) {
    app.setScreen('gallery');
    return;
  }

  const enabledCount = videos.filter((v) => state.enabledIds.has(v.id)).length;
  const isCustomTimer = state.timerMinutes > 0 && !TIMER_PRESETS.includes(state.timerMinutes);
  const lockAvailable = state.timerMinutes > 0 || state.mode === 'once';
  const modeText = state.mode === 'loopAll' ? s.summaryLoop : state.mode === 'shuffle' ? s.summaryShuffle : s.summaryOnce;
  const timerText = s.timerText(state.timerMinutes);
  const summaryText = s.summary(enabledCount, modeText, timerText, state.timerMinutes > 0);

  let lockSubtitle = s.lockSubtitleUnavailable;
  if (lockAvailable) lockSubtitle = state.timerMinutes > 0 ? s.lockSubtitleTimer : s.lockSubtitleOnce;

  const videoItems = videos.map((video, index) => {
    const enabled = state.enabledIds.has(video.id);
    const trim = state.trims[video.id];
    const hasTrim = !!(trim && trim.endMs - trim.startMs >= TRIM_MIN_MS);
    const sub = hasTrim
      ? s.trimSubtitle(formatDuration(trim.startMs), formatDuration(trim.endMs), formatDuration(trim.endMs - trim.startMs))
      : s.fullVideoSubtitle(formatDuration(video.durationMs));
    return `
      <div class="setup-video${enabled ? '' : ' off'}" data-id="${esc(video.id)}">
        <button class="check" type="button" role="checkbox" aria-checked="${enabled ? 'true' : 'false'}"
                data-action="toggle-enabled" data-id="${esc(video.id)}"
                aria-label="${esc(video.title)}">${icon('check', 15)}</button>
        <div class="v-text">
          <div class="v-title">${index + 1}. ${esc(video.title)}</div>
          <div class="v-sub${hasTrim ? ' trimmed' : ''}">${esc(sub)}</div>
        </div>
        <button class="trim-btn${hasTrim ? ' has-trim' : ''}" type="button" data-action="open-trim" data-id="${esc(video.id)}"
                aria-label="${esc(s.trimDesc)} — ${esc(video.title)}">
          ${icon('scissors', 15)}<span>${esc(s.trimShort)}</span>
        </button>
      </div>`;
  }).join('');

  const modeOption = (mode, iconName, title, desc) => `
    <button class="mode-option${state.mode === mode ? ' selected' : ''}" type="button" role="radio"
            aria-checked="${state.mode === mode ? 'true' : 'false'}" data-action="set-mode" data-mode="${mode}">
      <span class="tile">${icon(iconName, 19)}</span>
      <span class="m-text">
        <span class="m-title" style="display:block">${esc(title)}</span>
        <span class="m-desc" style="display:block">${esc(desc)}</span>
      </span>
      <span class="radio">${icon('check', 13)}</span>
    </button>`;

  const presetChips = TIMER_PRESETS.map((minutes) => {
    const label = minutes === 0 ? s.noTimer : s.timerPreset(minutes);
    const selected = state.timerMinutes === minutes;
    return `<button class="chip gold${selected ? ' selected' : ''}" type="button" aria-pressed="${selected ? 'true' : 'false'}"
              data-action="set-timer" data-minutes="${minutes}">${esc(label)}</button>`;
  }).join('');

  const customChip = isCustomTimer
    ? `<button class="chip gold selected" type="button" aria-pressed="true" data-action="open-custom-timer">
         ${icon('pencil', 14)}<span>${esc(s.customTimerSelected(timerText))}</span></button>`
    : `<button class="chip gold" type="button" aria-pressed="false" data-action="open-custom-timer">
         ${icon('pencil', 14)}<span>${esc(s.customTimer)}</span></button>`;

  const allEnabled = enabledCount === videos.length;

  root.innerHTML = `
    <div class="topbar">
      <button class="icon-btn" type="button" data-action="back" aria-label="${esc(s.back)}">${icon('chevron-left', 22)}</button>
      <div class="topbar-title">
        <h1>${esc(s.setupTitle)}</h1>
        <p>${esc(s.setupSubtitle)}</p>
      </div>
      <button class="lang-btn" type="button" data-action="toggle-lang" aria-label="${esc(s.switchLanguage)}">
        ${icon('globe', 17)}<span>${esc(s.switchLanguage)}</span>
      </button>
    </div>

    <div class="scroll" id="setup-scroll">
      <div class="card">
        <div class="section-head">
          <span class="tile">${icon('film', 18)}</span>
          <div>
            <h2>${esc(s.videosTitle)}</h2>
            <p>${esc(s.videosSubtitle(videos.length))}</p>
          </div>
        </div>
        <div>${videoItems}</div>
        <div class="info-note gold" style="margin-top:10px">
          ${icon('scissors', 15)}<span>${esc(s.trimHint)}</span>
        </div>
        <div class="setup-divider"></div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:6px;flex-wrap:wrap">
          <span class="badge-count">${esc(s.enabledCount(enabledCount, videos.length))}</span>
          <span style="display:flex;gap:2px">
            <button class="text-btn" type="button" data-action="enable-all" ${allEnabled ? 'disabled' : ''}>${esc(s.selectAll)}</button>
            <button class="text-btn" type="button" data-action="disable-all" ${enabledCount === 0 ? 'disabled' : ''}>${esc(s.clearAll)}</button>
          </span>
        </div>
      </div>

      <div class="card">
        <div class="section-head">
          <span class="tile teal">${icon('repeat', 18)}</span>
          <div>
            <h2>${esc(s.modeTitle)}</h2>
            <p>${esc(s.modeSubtitle)}</p>
          </div>
        </div>
        <div role="radiogroup" aria-label="${esc(s.modeTitle)}">
          ${modeOption('loopAll', 'repeat', s.modeLoopTitle, s.modeLoopDesc)}
          ${modeOption('shuffle', 'shuffle', s.modeShuffleTitle, s.modeShuffleDesc)}
          ${modeOption('once', 'play', s.modeOnceTitle, s.modeOnceDesc)}
        </div>
      </div>

      <div class="card">
        <div class="section-head">
          <span class="tile gold">${icon('timer', 18)}</span>
          <div>
            <h2>${esc(s.timerTitle)}</h2>
            <p>${esc(s.timerSubtitle)}</p>
          </div>
        </div>

        <div class="chip-row" role="group" aria-label="${esc(s.timerTitle)}">
          ${presetChips}
          ${customChip}
        </div>

        <div class="info-note gold" style="margin-top:10px;background:transparent;padding:0 2px">
          ${icon('timer', 14)}<span>${esc(state.timerMinutes > 0 ? s.timerInfoOn(timerText) : s.timerInfoOff)}</span>
        </div>

        ${state.timerMinutes > 0 ? `
          <div class="toggle-row" style="margin-top:6px">
            <span style="color: var(--gold); display:inline-flex">${icon('volume', 19)}</span>
            <div class="toggle-text">
              <div class="toggle-title">${esc(s.fadeTitle)}</div>
              <div class="toggle-sub">${esc(s.fadeSubtitle)}</div>
            </div>
            <button class="switch" type="button" role="switch" aria-checked="${state.fadeOut ? 'true' : 'false'}"
                    aria-label="${esc(s.fadeTitle)}" data-action="toggle-fade"></button>
          </div>` : ''}

        ${!app.volumeSupported ? `
          <div class="info-note warn" style="margin-top:8px">
            ${icon('volume-mute', 15)}<span>${esc(s.iosFadeNote)}</span>
          </div>` : (isIOS() ? `
          <div class="info-note" style="margin-top:8px">
            ${icon('volume', 15)}<span>${esc(s.iosAudioNote)}</span>
          </div>` : '')}

        <div class="setup-divider"></div>

        <div class="toggle-row">
          <span style="color: ${lockAvailable ? 'var(--violet-soft)' : 'var(--muted)'}; display:inline-flex">${icon('lock', 19)}</span>
          <div class="toggle-text">
            <div class="toggle-title">${esc(s.lockTitle)}</div>
            <div class="toggle-sub">${esc(lockSubtitle)}</div>
          </div>
          <button class="switch" type="button" role="switch" aria-checked="${state.lockScreen && lockAvailable ? 'true' : 'false'}"
                  aria-label="${esc(s.lockTitle)}" data-action="toggle-lock" ${lockAvailable ? '' : 'disabled'}></button>
        </div>

        ${lockAvailable && state.lockScreen ? `
          <div class="info-note" style="margin-top:6px">
            ${icon('info', 15)}<span>${esc(s.lockNote)}</span>
          </div>` : ''}
      </div>
    </div>

    <div class="bottom-bar">
      <div class="bar-text${enabledCount === 0 ? ' warn' : ''}">${esc(enabledCount === 0 ? s.needOneVideo : summaryText)}</div>
      <button class="btn btn-primary btn-block" type="button" data-action="start" ${enabledCount === 0 ? 'disabled' : ''}>
        ${icon('play', 19)}<span>${esc(s.startPlayback)}</span>
      </button>
    </div>
  `;

  const scroller = $('#setup-scroll', root);
  if (scroller) scroller.scrollTop = prevScroll;
}

// ---------------------------------------------------------------------------
// نافذة المؤقت المخصص
// ---------------------------------------------------------------------------

function openCustomTimer(app) {
  const s = app.s();
  const state = app.state;
  const isCustom = state.timerMinutes > 0 && !TIMER_PRESETS.includes(state.timerMinutes);
  let minutes = isCustom ? state.timerMinutes : state.customTimerMinutes;

  const wrap = document.createElement('div');
  wrap.className = 'dialog-wrap';
  wrap.innerHTML = `
    <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="ct-title">
      <div class="d-icon gold">${icon('timer', 26)}</div>
      <h3 id="ct-title">${esc(s.customTimerTitle)}</h3>
      <p>${esc(s.customTimerBody)}</p>
      <div class="minute-field">
        <input id="ct-input" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off"
               aria-label="${esc(s.customTimerTitle)}" value="${minutes}">
        <span>${esc(s.minuteUnit)}</span>
      </div>
      <div class="chip-row quick-row">
        ${CUSTOM_QUICK.map((m) => `<button class="chip${m === minutes ? ' selected' : ''}" type="button" data-quick="${m}">${esc(s.timerShort(m))}</button>`).join('')}
      </div>
      <div class="error-text" id="ct-error" role="alert"></div>
      <div class="d-actions">
        <button class="btn btn-ghost" type="button" data-ct="cancel">${esc(s.cancel)}</button>
        <button class="btn btn-primary" type="button" data-ct="ok">${esc(s.ok)}</button>
      </div>
    </div>`;
  app.overlayRoot.appendChild(wrap);

  const input = $('#ct-input', wrap);
  const errorEl = $('#ct-error', wrap);

  const close = () => {
    document.removeEventListener('keydown', onKey, true);
    wrap.remove();
  };

  const syncQuick = () => {
    wrap.querySelectorAll('[data-quick]').forEach((b) => {
      b.classList.toggle('selected', Number(b.dataset.quick) === minutes);
    });
  };

  const confirm = () => {
    const raw = normalizeDigits(input.value, 3);
    const value = raw ? parseInt(raw, 10) : NaN;
    if (!Number.isFinite(value) || value < 1 || value > 720) {
      errorEl.textContent = s.customTimerInvalid;
      input.focus();
      return;
    }
    close();
    app.actions.setCustomTimer(value);
    app.actions.setTimer(value);
  };

  function onKey(ev) {
    if (ev.key === 'Escape') { ev.preventDefault(); close(); }
    else if (ev.key === 'Enter') { ev.preventDefault(); confirm(); }
  }

  input.addEventListener('input', () => {
    const clean = normalizeDigits(input.value, 3);
    if (input.value !== clean) input.value = clean;
    minutes = clean ? parseInt(clean, 10) : 0;
    errorEl.textContent = '';
    syncQuick();
  });

  wrap.addEventListener('click', (ev) => {
    if (ev.target === wrap) { close(); return; }
    const quick = ev.target.closest('[data-quick]');
    if (quick) {
      minutes = Number(quick.dataset.quick);
      input.value = String(minutes);
      errorEl.textContent = '';
      syncQuick();
      return;
    }
    const btn = ev.target.closest('[data-ct]');
    if (!btn) return;
    if (btn.dataset.ct === 'cancel') close();
    else if (btn.dataset.ct === 'ok') confirm();
  });

  document.addEventListener('keydown', onKey, true);
  setTimeout(() => { try { input.focus(); input.select(); } catch (_) { /* ignore */ } }, 60);
}

export { TRIM_MIN_MS };
