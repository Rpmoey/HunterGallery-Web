// المشغّل: طابور التشغيل، أوضاع التكرار، المقاطع المقصوصة، مؤقت النوم،
// التلاشي، السرعة، الاحتواء/الملء، السطوع، الصوت، وقفل الشاشة في الآخر.
// منقول بنفس منطق PlayerViewModel في نسخة الآيفون/الأندرويد.

import {
  esc, formatDuration, formatCountdown, formatSpeed, icon, clamp, paintRange,
} from './util.js';
import {
  SPEED_STEPS, FADE_WINDOW_MS, BRIGHTNESS_PRESETS, MAX_VOLUME, VOLUME_PRESETS,
} from './constants.js';

function shuffledIndices(count) {
  const list = [];
  for (let i = 0; i < count; i++) list.push(i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = list[i]; list[i] = list[j]; list[j] = tmp;
  }
  return list;
}

/** ترتيب عشوائي جديد بشرط إن أول عنصر ميكونش هو نفس العنصر السابق. */
function shuffledOrder(count, previousIndex) {
  if (count <= 1) return count === 1 ? [0] : [];
  const list = shuffledIndices(count);
  if (list[0] === previousIndex) {
    const tmp = list[0]; list[0] = list[1]; list[1] = tmp;
  }
  return list;
}

function effectiveDuration(entry) {
  const trim = entry.trim;
  if (trim && trim.endMs > trim.startMs) return Math.max(1, trim.endMs - trim.startMs);
  return Math.max(1, Math.round(entry.video.durationMs || 0));
}

export class Player {
  constructor(app, config) {
    this.app = app;
    this.config = config;
    this.entries = config.entries;
    this.mode = config.mode || 'loopAll';
    this.timerTotalMs = Math.max(0, Number(config.timerMinutes) || 0) * 60000;
    this.fadeEnabled = !!config.fadeOut && this.timerTotalMs > 0;
    this.lockAtEnd = !!config.lockScreen;
    this.nativeVolumeSupported = !!app.nativeVolumeSupported;
    this.volumeSupported = !!app.volumeSupported;

    const prefs = app.getPlaybackPrefs ? app.getPlaybackPrefs() : { brightness: 0.35, speed: 1, zoomToFill: false, volume: 1 };
    this.brightness = clamp(Number(config.startBrightness ?? prefs.brightness ?? 0.35), 0.01, 1);
    this.speed = clamp(Number(prefs.speed ?? 1), 0.25, 2);
    this.zoomToFill = !!prefs.zoomToFill;
    const startVolume = Number(prefs.volume);
    this.volume = clamp(Number.isFinite(startVolume) ? startVolume : 1, 0, MAX_VOLUME);
    this.lastNonZeroVolume = this.volume > 0.005 ? this.volume : 1.0;

    // محرك الصوت (Web Audio): تحكم كامل + تعزيز لحد 300% + تلاشي، وبيشتغل كمان على الآيفون.
    this.audio = null;
    this.audioState = 'idle'; // idle | ready | failed
    this.nativeVideoFs = false;

    // حالة التشغيل
    this.queue = this.mode === 'shuffle' ? shuffledIndices(this.entries.length) : this.entries.map((_, i) => i);
    this.pos = 0;
    this.progressMs = 0;
    this.durationMs = effectiveDuration(this.entries[0]);
    this.isPlaying = false;
    this.buffering = false;
    this.itemLoading = true;
    this.itemReady = false;
    this.awaitingItemLoad = true;
    this.ended = false;
    this.blackout = false;
    this.cleanedUp = false;

    this.remainingMs = this.timerTotalMs;
    this.timerActive = this.timerTotalMs > 0;
    this.startedAt = Date.now();
    this.fadeFactor = 1;

    this.loadToken = 0;
    this.toastToken = 0;
    this.consecutiveErrors = 0;
    this.scrubMs = null;

    this.controlsVisible = true;
    this.activeTool = null;
    this.exitDialogOpen = false;
    this.showHint = true;

    this.objectUrl = null;
    this.wakeLock = null;
    this.rafId = 0;
    this.intervalId = 0;
    this.hideTimer = 0;
    this.hintTimer = 0;
    this.singleTapTimer = 0;
    this.boHintTimer = 0;
    this.lastTap = null;

    this._buildDom();
    this._bind();
    this._startSession();
  }

  // -------------------------------------------------------------------------
  // بناء الواجهة
  // -------------------------------------------------------------------------

  _buildDom() {
    const s = this.app.s();
    const root = document.createElement('div');
    root.className = 'player-root';
    root.id = 'p-root';
    root.innerHTML = `
      <div class="player-stage" id="p-stage">
        <video id="p-video" playsinline webkit-playsinline preload="auto" disablepictureinpicture></video>
        <div class="player-dim" id="p-dim"></div>
        <div class="player-loading" id="p-loading"><span class="spinner"></span></div>
      </div>

      <div class="player-fadehint" id="p-fadehint" hidden>
        <span>${icon('volume', 14)}${esc(s.fadeHint)}</span>
      </div>
      <div class="player-toast" id="p-toast"><span id="p-toast-text"></span></div>

      <div class="player-controls" id="p-controls">
        <div class="player-top">
          <button class="icon-btn glass" type="button" id="p-exit" aria-label="${esc(s.endPlayback)}">${icon('x', 21)}</button>
          <div class="meta">
            <div class="m1" id="p-meta1"></div>
            <div class="m2" id="p-meta2"></div>
            <div class="timer-chip off" id="p-timer-chip">${icon('timer', 13)}<span id="p-timer-text"></span></div>
          </div>
          <button class="icon-btn glass" type="button" id="p-fs" aria-label="${esc(s.fullscreen)}" aria-pressed="false">${icon('fullscreen', 19)}</button>
        </div>

        <div class="player-center">
          <button class="p-btn" type="button" id="p-prev" aria-label="${esc(s.prevVideo)}">${icon('previous', 26)}</button>
          <button class="p-btn" type="button" id="p-back10" aria-label="${esc(s.back10)}">${icon('back10', 27)}</button>
          <button class="p-btn big" type="button" id="p-play" aria-label="${esc(s.play)}">${icon('play', 32)}</button>
          <button class="p-btn" type="button" id="p-fwd10" aria-label="${esc(s.forward10)}">${icon('forward10', 27)}</button>
          <button class="p-btn" type="button" id="p-next" aria-label="${esc(s.nextVideo)}">${icon('next', 26)}</button>
        </div>

        <div class="player-bottom">
          <div class="seek-row">
            <span class="t" id="p-cur">0:00</span>
            <input type="range" id="p-seek" min="0" max="1000" step="1" value="0" aria-label="${esc(s.videoPosition)}">
            <span class="t" id="p-dur">0:00</span>
          </div>
          <div class="player-hint" id="p-hint">${esc(s.hintDoubleTap)}</div>
          <div class="tools-row">
            <button class="tool-btn" type="button" id="p-fit"></button>
            <button class="tool-btn" type="button" id="p-speed"></button>
            <button class="tool-btn" type="button" id="p-bright" aria-label="${esc(s.brightness)}"></button>
            <button class="tool-btn" type="button" id="p-vol" aria-label="${esc(s.volume)}"></button>
          </div>
        </div>
      </div>

      <div class="tool-panel" id="p-panel" hidden></div>

      <div class="player-ended" id="p-ended" hidden>
        <div class="moon">${icon('moon', 42)}</div>
        <h2>${esc(s.endedTitle)}</h2>
        <p>${esc(s.endedBody)}</p>
        <button class="btn btn-primary" type="button" id="p-ended-back">
          ${icon('chevron-left', 19)}<span>${esc(s.backToSetup)}</span>
        </button>
      </div>

      <div class="player-blackout" id="p-blackout" hidden aria-label="${esc(s.endedTitle)}">
        <span class="bo-hint" id="p-blackout-hint"></span>
      </div>

      <div class="player-dialog" id="p-dialog" hidden>
        <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="p-dialog-title">
          <div class="d-icon">${icon('x', 26)}</div>
          <h3 id="p-dialog-title">${esc(s.exitDialogTitle)}</h3>
          <p>${esc(s.exitDialogBody)}</p>
          <div class="d-actions">
            <button class="btn btn-ghost" type="button" id="p-exit-stay">${esc(s.exitStay)}</button>
            <button class="btn btn-danger" type="button" id="p-exit-confirm">${esc(s.exitConfirm)}</button>
          </div>
        </div>
      </div>`;

    const el = this.app.playerEl;
    el.innerHTML = '';
    el.appendChild(root);

    this.root = root;
    this.stage = root.querySelector('#p-stage');
    this.vid = root.querySelector('#p-video');
    this.dim = root.querySelector('#p-dim');
    this.loadingEl = root.querySelector('#p-loading');
    this.fadeHintEl = root.querySelector('#p-fadehint');
    this.toastEl = root.querySelector('#p-toast');
    this.toastText = root.querySelector('#p-toast-text');
    this.controlsEl = root.querySelector('#p-controls');
    this.exitBtn = root.querySelector('#p-exit');
    this.fsBtn = root.querySelector('#p-fs');
    this.meta1 = root.querySelector('#p-meta1');
    this.meta2 = root.querySelector('#p-meta2');
    this.timerChip = root.querySelector('#p-timer-chip');
    this.timerText = root.querySelector('#p-timer-text');
    this.prevBtn = root.querySelector('#p-prev');
    this.back10Btn = root.querySelector('#p-back10');
    this.playBtn = root.querySelector('#p-play');
    this.fwd10Btn = root.querySelector('#p-fwd10');
    this.nextBtn = root.querySelector('#p-next');
    this.curEl = root.querySelector('#p-cur');
    this.durEl = root.querySelector('#p-dur');
    this.seek = root.querySelector('#p-seek');
    this.hintEl = root.querySelector('#p-hint');
    this.fitBtn = root.querySelector('#p-fit');
    this.speedBtn = root.querySelector('#p-speed');
    this.brightBtn = root.querySelector('#p-bright');
    this.volBtn = root.querySelector('#p-vol');
    this.panelEl = root.querySelector('#p-panel');
    this.endedEl = root.querySelector('#p-ended');
    this.endedBackBtn = root.querySelector('#p-ended-back');
    this.blackoutEl = root.querySelector('#p-blackout');
    this.blackoutHint = root.querySelector('#p-blackout-hint');
    this.dialogEl = root.querySelector('#p-dialog');
    this.exitStayBtn = root.querySelector('#p-exit-stay');
    this.exitConfirmBtn = root.querySelector('#p-exit-confirm');
  }

  get currentEntry() {
    return this.entries[this.queue[this.pos]];
  }

  // -------------------------------------------------------------------------
  // ربط الأحداث
  // -------------------------------------------------------------------------

  _bind() {
    const v = this.vid;

    this.onLoadedMetadata = () => this._onMetadata();
    this.onDurationChange = () => {
      if (!this.itemReady && Number.isFinite(v.duration) && v.duration > 0 && v.readyState >= 1) this._onMetadata();
    };
    this.onPlaying = () => {
      if (this.ended || this.cleanedUp) return;
      this._resumeAudio();
      this.isPlaying = true;
      this.buffering = false;
      this.consecutiveErrors = 0;
      this._paintTransport();
      this._paintLoading();
      this._updateMediaSessionState('playing');
      this._scheduleAutoHide();
    };
    this.onPlay = () => {
      if (this.ended || this.cleanedUp) return;
      this._resumeAudio();
      this.isPlaying = true;
      this._paintTransport();
      this._scheduleAutoHide();
    };
    this.onPause = () => {
      if (this.ended || this.cleanedUp) return;
      if (this.itemLoading || v.ended) return;
      this.isPlaying = false;
      this.buffering = false;
      this._paintTransport();
      this._paintLoading();
      this._updateMediaSessionState('paused');
      if (!this.exitDialogOpen) this._revealControls(false);
    };
    this.onWaiting = () => {
      if (this.ended || this.cleanedUp || v.paused) return;
      this.buffering = true;
      this._paintLoading();
    };
    this.onCanPlay = () => {
      if (this.ended || this.cleanedUp) return;
      this.buffering = false;
      this._paintLoading();
    };
    this.onEnded = () => {
      if (this.ended || this.cleanedUp || this.awaitingItemLoad || this.itemLoading) return;
      this._handleItemFinished();
    };
    this.onError = () => {
      if (this.ended || this.cleanedUp) return;
      if (!v.getAttribute('src')) return; // مسح المصدر وقت التنظيف مش خطأ حقيقي
      const entry = this.currentEntry;
      this._handleLoadError(entry ? entry.video.title : '');
    };
    this.onTimeUpdate = () => this._checkSegmentEnd();

    v.addEventListener('loadedmetadata', this.onLoadedMetadata);
    v.addEventListener('durationchange', this.onDurationChange);
    v.addEventListener('playing', this.onPlaying);
    v.addEventListener('play', this.onPlay);
    v.addEventListener('pause', this.onPause);
    v.addEventListener('waiting', this.onWaiting);
    v.addEventListener('canplay', this.onCanPlay);
    v.addEventListener('ended', this.onEnded);
    v.addEventListener('error', this.onError);
    v.addEventListener('timeupdate', this.onTimeUpdate);

    // ملء الشاشة: Fullscreen API على أندرويد/الكمبيوتر، ومشغّل الفيديو الأصلي على آيفون.
    this.onFullscreenChange = () => this._paintFullscreen();
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', this.onFullscreenChange);
    this.onNativeFsBegin = () => {
      this.nativeVideoFs = true;
      this._paintFullscreen();
    };
    this.onNativeFsEnd = () => {
      this.nativeVideoFs = false;
      this._paintFullscreen();
      if (!this.ended && !this.cleanedUp) {
        this._applyZoom();
        this._applyBrightness();
        this._applyVolumeNow();
        this._revealControls(true);
      }
    };
    v.addEventListener('webkitbeginfullscreen', this.onNativeFsBegin);
    v.addEventListener('webkitendfullscreen', this.onNativeFsEnd);

    // نقرات عامة: ضغطة واحدة = إظهار/إخفاء الأدوات، ضغطتين = إيقاف/تشغيل
    this.onRootClick = (ev) => this._onRootClick(ev);
    this.root.addEventListener('click', this.onRootClick);

    // أزرار التحكم
    this.onExitClick = () => this._openExitDialog();
    this.onStayClick = () => this._closeExitDialog();
    this.onConfirmClick = () => { this._closeExitDialog(); this.app.exitPlayer(); };
    this.onEndedBackClick = () => this.app.exitPlayer();
    this.onBlackoutClick = () => this.dismissBlackout();
    this.onPlayClick = () => { this._closeToolPanel(); this.togglePlayPause(); this._bumpControls(); };
    this.onPrevClick = () => { this._closeToolPanel(); this.previousOrRestart(); this._bumpControls(); };
    this.onNextClick = () => { this._closeToolPanel(); this.next(); this._bumpControls(); };
    this.onBack10Click = () => { this.seekBy(-10); this._bumpControls(); };
    this.onFwd10Click = () => { this.seekBy(10); this._bumpControls(); };
    this.onFitClick = () => {
      this._closeToolPanel();
      const zoomed = this.toggleZoom();
      // زر "تكبير" بيكبّر الفيديو لملء الشاشة، ويطلب ملء الشاشة الحقيقي كمان.
      if (zoomed) this.enterFullscreen();
      this._bumpControls();
    };
    this.onSpeedClick = () => { this._closeToolPanel(); this.cycleSpeed(); this._bumpControls(); };
    this.onBrightClick = () => { this.setTool('brightness'); };
    this.onVolClick = () => { this.setTool('volume'); };
    this.onFsClick = () => { this._closeToolPanel(); this.toggleFullscreen(); this._bumpControls(); };

    this.exitBtn.addEventListener('click', this.onExitClick);
    this.fsBtn.addEventListener('click', this.onFsClick);
    this.exitStayBtn.addEventListener('click', this.onStayClick);
    this.exitConfirmBtn.addEventListener('click', this.onConfirmClick);
    this.endedBackBtn.addEventListener('click', this.onEndedBackClick);
    this.blackoutEl.addEventListener('click', this.onBlackoutClick);
    this.playBtn.addEventListener('click', this.onPlayClick);
    this.prevBtn.addEventListener('click', this.onPrevClick);
    this.nextBtn.addEventListener('click', this.onNextClick);
    this.back10Btn.addEventListener('click', this.onBack10Click);
    this.fwd10Btn.addEventListener('click', this.onFwd10Click);
    this.fitBtn.addEventListener('click', this.onFitClick);
    this.speedBtn.addEventListener('click', this.onSpeedClick);
    this.brightBtn.addEventListener('click', this.onBrightClick);
    this.volBtn.addEventListener('click', this.onVolClick);

    // شريط التقدم
    this.onSeekInput = () => {
      const value = clamp(Number(this.seek.value) || 0, 0, Math.max(this.durationMs, 1));
      this.scrubMs = value;
      this.seekTo(value);
      this._paintProgressUi(value);
    };
    this.onSeekChange = () => { this.scrubMs = null; this._paintProgressUi(this.progressMs); };
    this.onSeekRelease = () => { if (this.scrubMs != null) { this.scrubMs = null; this._paintProgressUi(this.progressMs); } };
    this.seek.addEventListener('input', this.onSeekInput);
    this.seek.addEventListener('change', this.onSeekChange);
    window.addEventListener('pointerup', this.onSeekRelease);
    window.addEventListener('touchend', this.onSeekRelease);
    window.addEventListener('pointercancel', this.onSeekRelease);

    // لوحة الأدوات (سطوع/صوت)
    this.onPanelInput = (ev) => {
      const t = ev.target;
      if (!t) return;
      if (t.id === 'tp-bright') { this.setBrightnessPct(Number(t.value)); }
      else if (t.id === 'tp-vol') { this.setVolumePct(Number(t.value)); }
    };
    this.onPanelClick = (ev) => {
      const preset = ev.target.closest('[data-pct]');
      if (preset) { this.setBrightnessPct(Number(preset.dataset.pct)); return; }
      const volPreset = ev.target.closest('[data-vol]');
      if (volPreset) { this.setVolumePct(Number(volPreset.dataset.vol)); return; }
      if (ev.target.closest('#tp-mute')) { this.toggleMute(); return; }
      if (ev.target.closest('#tp-close')) { this._closeToolPanel(); this._bumpControls(); }
    };
    this.panelEl.addEventListener('input', this.onPanelInput);
    this.panelEl.addEventListener('click', this.onPanelClick);

    // رجوع التطبيق للمقدمة/الخلفية
    this.onVisibility = () => {
      if (this.ended || this.cleanedUp) return;
      if (document.visibilityState === 'visible') {
        this._resumeAudio();
        if (this.isPlaying) {
          this.requestWakeLock();
          this._startRaf();
        }
        this._tickTimer(true);
        this._tickProgress();
      } else {
        this._stopRaf();
      }
    };
    this.onKeyDown = (ev) => {
      if (ev.key === 'Escape') {
        if (this.exitDialogOpen) { this._closeExitDialog(); }
        else if (this.activeTool) { this._closeToolPanel(); this._bumpControls(); }
      } else if (ev.key === ' ' || ev.key === 'k') {
        const tag = (ev.target && ev.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
        ev.preventDefault();
        this.togglePlayPause();
      } else if (ev.key === 'f' || ev.key === 'F') {
        const tag = (ev.target && ev.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        this.toggleFullscreen();
      }
    };
    document.addEventListener('visibilitychange', this.onVisibility);
    document.addEventListener('keydown', this.onKeyDown);

    // إغلاق الصفحة/إخفاؤها
    this.onPageHide = () => { this._stopRaf(); };
    window.addEventListener('pagehide', this.onPageHide);
  }

  // -------------------------------------------------------------------------
  // بدء الجلسة
  // -------------------------------------------------------------------------

  _startSession() {
    const v = this.vid;
    v.controls = false;
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.setAttribute('webkit-playsinline', '');

    this._applyBrightness();
    this._applyZoom();
    this._initAudio();
    this._paintFullscreen();
    this._paintTools();
    this._paintMeta();
    this._paintHint();
    this._paintTimer();
    this._paintTransport();
    this._paintProgressUi(0);
    this.setupMediaSession();
    this.requestWakeLock();
    // ملء الشاشة الحقيقي مع بداية التشغيل (على الآيفون: من زر ملء الشاشة عشان مشغّل الفيديو الأصلي).
    this.enterFullscreen({ auto: true });
    this._loadCurrent(true);

    this.intervalId = setInterval(() => {
      if (this.ended || this.cleanedUp) return;
      this._tickTimer(false);
      this._checkSegmentEnd();
      this._tickProgress();
    }, 200);

    this.hintTimer = setTimeout(() => {
      if (this.ended || this.cleanedUp) return;
      this.setHint(false);
    }, 7000);
  }

  // -------------------------------------------------------------------------
  // تحميل العنصر الحالي
  // -------------------------------------------------------------------------

  _loadCurrent(fromGesture = false) {
    if (this.ended || this.cleanedUp) return;
    this.loadToken += 1;
    const token = this.loadToken;
    this.failedHandled = false;
    this.awaitingItemLoad = true;
    this.itemLoading = true;
    this.itemReady = false;
    this.buffering = true;
    this.progressMs = 0;
    this.scrubMs = null;

    const entry = this.currentEntry;
    if (!entry) { this._finishSession(); return; }
    this.durationMs = effectiveDuration(entry);

    const v = this.vid;
    this._closeToolPanel();
    this._closeExitDialog();
    this.toolPanelClosed = true;
    v.pause();
    this._releaseObjectUrl();

    const url = this.app.getPlaybackUrl(entry.video.id);
    if (url) {
      this._setSource(url, entry, token, fromGesture);
    } else {
      // بديل احتياطي: نجيب البلوب من التخزين مباشرة (مثلاً لو الكاش لسه مجهّز)
      this._paintLoading();
      (async () => {
        let blob = null;
        try { blob = await this.app.getVideoBlob(entry.video.id); } catch (_) { blob = null; }
        if (token !== this.loadToken || this.ended || this.cleanedUp) return;
        if (!blob) { this._handleLoadError(entry.video.title); return; }
        const made = URL.createObjectURL(blob);
        this.objectUrl = made;
        this._setSource(made, entry, token, false);
      })();
    }

    this._paintMeta();
    this._paintProgressUi(0);
    this._paintTransport();
    this._paintLoading();
    this._paintSpeed();
    if (fromGesture) this._revealControls(true);
    else if (this.controlsVisible) this._revealControls(true);
    this._updateMediaSessionTitle();
  }

  _setSource(url, entry, token, fromGesture) {
    const v = this.vid;
    this.currentUrl = url;
    const trim = entry.trim && entry.trim.endMs > entry.trim.startMs ? entry.trim : null;
    const startMs = trim ? Math.max(0, trim.startMs) : 0;

    try { v.src = url; } catch (_) { this._handleLoadError(entry.video.title); return; }
    try { v.load(); } catch (_) { /* ignore */ }
    // نضبط مكان البداية قبل التحميل (لو المتصفح سمعها) وبرضه بعد loadedmetadata.
    try { v.currentTime = startMs / 1000; } catch (_) { /* مش مشكلة */ }
    this._applyVolumeNow();
    try { v.playbackRate = this.speed; } catch (_) { /* يتظبط بعد التحميل */ }
    this._resumeAudio();

    // play() جوه نفس مهمة الضغطة على "ابدأ التشغيل" عشان iOS يسمح بالصوت.
    try {
      const p = v.play();
      if (p && typeof p.catch === 'function') {
        p.catch((err) => {
          if (token !== this.loadToken) return;
          if (err && err.name === 'AbortError') return;
          this._onPlayRejected(err);
        });
      }
    } catch (_) { /* المعالج بيحاول تاني بعد التحميل */ }
  }

  _onMetadata() {
    if (this.ended || this.cleanedUp) return;
    const v = this.vid;
    const entry = this.currentEntry;
    if (!entry) return;

    const wasReady = this.itemReady;
    const realMs = Number.isFinite(v.duration) && v.duration > 0 ? Math.round(v.duration * 1000) : 0;
    const trim = entry.trim && entry.trim.endMs > entry.trim.startMs ? entry.trim : null;

    if (realMs > 0) {
      if (trim) this.durationMs = Math.max(1, Math.min(trim.endMs, realMs) - trim.startMs);
      else this.durationMs = Math.max(1, realMs);
    }

    let wantMs = trim ? trim.startMs : 0;
    if (realMs > 0) wantMs = clamp(wantMs, 0, Math.max(realMs - 10, 0));

    this.itemReady = true;
    this.itemLoading = false;
    this.awaitingItemLoad = false;

    if (!wasReady || Math.abs((v.currentTime || 0) * 1000 - wantMs) > 80) {
      const target = wantMs / 1000;
      if (Math.abs((v.currentTime || 0) - target) > 0.08) {
        try { v.currentTime = target; } catch (_) { /* ignore */ }
      }
    }

    try { v.playbackRate = this.speed; } catch (_) { /* ignore */ }
    this._applyVolumeNow();
    this._resumeAudio();

    // لو المتصفح وقف التشغيل التلقائي قبل التحميل، نحاول تاني (هيشتغل بعد أول لمسة).
    if (v.paused && !this.ended) {
      const token = this.loadToken;
      try {
        const p = v.play();
        if (p && typeof p.catch === 'function') {
          p.catch((err) => {
            if (token !== this.loadToken) return;
            if (err && err.name === 'AbortError') return;
            this._onPlayRejected(err);
          });
        }
      } catch (_) { /* ignore */ }
    }

    this._paintMeta();
    this._paintProgressUi(this.progressMs);
    this._paintTransport();
    this._paintLoading();
    this._updateMediaSessionTitle();
  }

  _onPlayRejected(err) {
    if (this.ended || this.cleanedUp) return;
    this.isPlaying = false;
    this.buffering = false;
    this.awaitingItemLoad = false;
    this._paintTransport();
    this._paintLoading();
    // المتصفح رفض التشغيل التلقائي: نعرض الأدوات عشان المستخدم يضغط تشغيل بنفسه.
    this._revealControls(false);
  }

  _handleLoadError(title) {
    if (this.ended || this.cleanedUp) return;
    this.itemLoading = false;
    this.awaitingItemLoad = false;
    this.consecutiveErrors += 1;
    if (title) this._showToast(this.app.s().playError(title));
    if (this.consecutiveErrors >= this.entries.length) this._finishSession();
    else this._advance();
  }

  _showToast(message) {
    this.toastToken += 1;
    const token = this.toastToken;
    this.toastText.textContent = message;
    this.toastEl.classList.add('show');
    setTimeout(() => {
      if (this.toastToken === token && this.toastEl) this.toastEl.classList.remove('show');
    }, 2400);
  }

  // -------------------------------------------------------------------------
  // المؤقت الدوري: التقدم، نهاية المقطع، مؤقت النوم
  // -------------------------------------------------------------------------

  _startRaf() {
    if (this.rafId || this.cleanedUp) return;
    const loop = () => {
      this.rafId = 0;
      if (this.cleanedUp || this.ended) return;
      if (document.visibilityState === 'hidden' || this.vid.paused) return;
      this._checkSegmentEnd();
      this._tickProgress();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  _stopRaf() {
    if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = 0; }
  }

  _checkSegmentEnd() {
    if (this.ended || this.cleanedUp || this.awaitingItemLoad || this.itemLoading) return;
    const v = this.vid;
    if (v.paused) return;
    const entry = this.currentEntry;
    const trim = entry ? entry.trim : null;
    if (!trim || trim.endMs <= trim.startMs) return;
    const cur = Number.isFinite(v.currentTime) ? v.currentTime * 1000 : 0;
    if (cur >= trim.endMs - 20) this._handleItemFinished();
  }

  _handleItemFinished() {
    if (this.ended || this.cleanedUp || this.awaitingItemLoad) return;
    this._advance();
  }

  _tickProgress() {
    if (this.ended || this.cleanedUp || !this.itemReady) return;
    const v = this.vid;
    const entry = this.currentEntry;
    if (!entry) return;
    const cur = Number.isFinite(v.currentTime) ? Math.max(0, v.currentTime * 1000) : 0;
    const trim = entry.trim;
    if (trim && trim.endMs > trim.startMs) {
      const rel = cur - trim.startMs;
      if (rel >= 0) this.progressMs = clamp(rel, 0, this.durationMs);
    } else {
      this.progressMs = clamp(cur, 0, this.durationMs);
    }
    if (this.scrubMs == null) this._paintProgressUi(this.progressMs);
  }

  _tickTimer(silent) {
    if (!this.timerActive || this.ended || this.cleanedUp) return;
    const remaining = Math.max(0, this.timerTotalMs - (Date.now() - this.startedAt));
    this.remainingMs = remaining;

    const prevFade = this.fadeFactor;
    if (this.fadeEnabled && remaining < FADE_WINDOW_MS) {
      this.fadeFactor = clamp(remaining / FADE_WINDOW_MS, 0, 1);
    } else {
      this.fadeFactor = 1;
    }
    if (this.fadeFactor !== prevFade) this._applyVolumeNow();

    this._paintTimer();

    if (remaining <= 0) { this._finishSession(); return; }
    if (!silent) this._applyVolumeNow();
  }

  // -------------------------------------------------------------------------
  // التنقل في القائمة
  // -------------------------------------------------------------------------

  _advance() {
    if (this.ended || this.cleanedUp) return;
    if (!this.queue.length) { this._finishSession(); return; }
    const last = this.pos >= this.queue.length - 1;
    if (this.mode === 'once' && last) { this._finishSession(); return; }
    if (last) {
      if (this.mode === 'shuffle') {
        const previous = this.queue[this.pos];
        this.queue = shuffledOrder(this.entries.length, previous);
        this.pos = 0;
      } else {
        this.pos = 0;
      }
    } else {
      this.pos += 1;
    }
    this._revealControls(true);
    this._loadCurrent(false);
  }

  _previous() {
    if (this.ended || this.cleanedUp) return;
    if (this.pos > 0) {
      this.pos -= 1;
      this._loadCurrent(false);
      return;
    }
    if (this.mode === 'loopAll') {
      this.pos = this.queue.length - 1;
      this._loadCurrent(false);
    } else if (this.mode === 'shuffle') {
      const previous = this.queue[this.pos];
      this.queue = shuffledOrder(this.entries.length, previous);
      this.pos = 0;
      this._loadCurrent(false);
    } else {
      this.seekTo(0);
    }
  }

  /** زر "السابق": يرجع لأول الفيديو الحالي لو عدّينا 4 ثواني، وإلا يرجع للي قبله. */
  previousOrRestart() {
    if (this.ended || this.cleanedUp) return;
    if (this.progressMs > 4000) this.seekTo(0);
    else this._previous();
  }

  next() {
    if (this.ended || this.cleanedUp) return;
    this._advance();
  }

  // -------------------------------------------------------------------------
  // التحكم في التشغيل
  // -------------------------------------------------------------------------

  togglePlayPause() {
    if (this.ended || this.cleanedUp || !this.itemReady) return;
    const v = this.vid;
    if (!v.paused) {
      v.pause();
      return;
    }
    if (this.progressMs >= this.durationMs - 120) this.seekTo(0);
    this._applyVolumeNow();
    this._callPlay();
    this._revealControls(true);
  }

  _callPlay() {
    const v = this.vid;
    const token = this.loadToken;
    try { v.playbackRate = this.speed; } catch (_) { /* ignore */ }
    this._applyVolumeNow();
    this._resumeAudio();
    try {
      const p = v.play();
      if (p && typeof p.catch === 'function') {
        p.catch((err) => {
          if (token !== this.loadToken) return;
          if (err && err.name === 'AbortError') return;
          this._onPlayRejected(err);
        });
      }
    } catch (err) {
      this._onPlayRejected(err);
    }
  }

  seekBy(deltaSeconds) {
    this.seekTo(this.progressMs + deltaSeconds * 1000);
  }

  /** التنقل جوه الفيديو الحالي (أو المقطع الحالي)؛ القيمة من 0 لـ مدة الفيديو الفعلية. */
  seekTo(target) {
    if (this.ended || this.cleanedUp || !this.itemReady) return;
    const clamped = clamp(target, 0, Math.max(this.durationMs, 1));
    const entry = this.currentEntry;
    if (!entry) return;
    const base = entry.trim && entry.trim.endMs > entry.trim.startMs ? entry.trim.startMs : 0;
    const absoluteMs = base + Math.round(clamped);
    try { this.vid.currentTime = Math.max(0, absoluteMs / 1000); } catch (_) { /* ignore */ }
    this.progressMs = clamped;
  }

  // -------------------------------------------------------------------------
  // السرعة، الملء، السطوع، الصوت
  // -------------------------------------------------------------------------

  cycleSpeed() {
    let index = SPEED_STEPS.findIndex((value) => Math.abs(value - this.speed) < 0.01);
    if (index >= 0) index = (index + 1) % SPEED_STEPS.length;
    else index = 0;
    this.speed = SPEED_STEPS[index];
    this.app.setPlaybackPref('speed', this.speed);
    if (this.itemReady) {
      try { this.vid.playbackRate = this.speed; } catch (_) { /* ignore */ }
    }
    this._paintSpeed();
  }

  toggleZoom() {
    this.zoomToFill = !this.zoomToFill;
    this.app.setPlaybackPref('zoomToFill', this.zoomToFill);
    this._applyZoom();
    return this.zoomToFill;
  }

  _applyZoom() {
    this.stage.classList.toggle('zoom', this.zoomToFill);
    this._paintFit();
  }

  // ---- ملء الشاشة الحقيقي ----
  // أندرويد/كمبيوتر: Fullscreen API على الصفحة كلها.
  // آيفون: Fullscreen API مش مدعوم، فبنستخدم مشغّل الفيديو الأصلي (webkitEnterFullscreen) اللي بيملا الشاشة ويدعم التدوير.

  _fullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  get isElementFullscreen() {
    return !!this._fullscreenElement();
  }

  _elementFullscreenSupported() {
    try {
      const enabled = document.fullscreenEnabled === true || document.webkitFullscreenEnabled === true;
      const root = document.documentElement;
      return !!(enabled && root && (root.requestFullscreen || root.webkitRequestFullscreen));
    } catch (_) { return false; }
  }

  _nativeVideoFullscreenSupported() {
    return !!(this.vid && typeof this.vid.webkitEnterFullscreen === 'function');
  }

  /** مشغّل الفيديو الأصلي ده احتياطي للآيفون/الأندرويد بس (لو Fullscreen API مش متاح أو مرفوض على لمس). */
  _nativeFallbackAllowed() {
    if (!this._nativeVideoFullscreenSupported()) return false;
    if (!this._elementFullscreenSupported()) return true;
    try {
      return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    } catch (_) { return false; }
  }

  _enterNativeVideoFullscreen() {
    if (!this._nativeVideoFullscreenSupported()) return false;
    try {
      this.nativeVideoFs = true;
      this.vid.webkitEnterFullscreen();
      this._paintFullscreen();
      return true;
    } catch (_) {
      this.nativeVideoFs = false;
      return false;
    }
  }

  /** يدخل ملء الشاشة. auto=true معناها مع بداية التشغيل من غير مشغّل الفيديو الأصلي على الآيفون. */
  enterFullscreen(opts = {}) {
    const auto = !!(opts && opts.auto);
    if (this.cleanedUp || this.ended) return Promise.resolve(false);
    if (this.isElementFullscreen || this.nativeVideoFs) return Promise.resolve(true);

    if (this._elementFullscreenSupported()) {
      try {
        const root = document.documentElement;
        const fn = root.requestFullscreen || root.webkitRequestFullscreen;
        const res = fn.call(root);
        if (res && typeof res.then === 'function') {
          return res
            .then(() => { this._paintFullscreen(); return true; })
            .catch(() => {
              this._paintFullscreen();
              return (!auto && this._nativeFallbackAllowed()) ? this._enterNativeVideoFullscreen() : false;
            });
        }
        this._paintFullscreen();
        return Promise.resolve(true);
      } catch (_) {
        return Promise.resolve((!auto && this._nativeFallbackAllowed()) ? this._enterNativeVideoFullscreen() : false);
      }
    }

    if (!auto && this._nativeFallbackAllowed() && this._enterNativeVideoFullscreen()) return Promise.resolve(true);
    return Promise.resolve(false);
  }

  exitFullscreen() {
    if (this.nativeVideoFs) {
      try { if (this.vid && typeof this.vid.webkitExitFullscreen === 'function') this.vid.webkitExitFullscreen(); } catch (_) { /* ignore */ }
      this.nativeVideoFs = false;
      this._paintFullscreen();
      return Promise.resolve();
    }
    const el = this._fullscreenElement();
    if (el) {
      try {
        const fn = document.exitFullscreen || document.webkitExitFullscreen;
        const res = fn.call(document);
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (_) { /* ignore */ }
    }
    return Promise.resolve();
  }

  async toggleFullscreen() {
    if (this.nativeVideoFs || this.isElementFullscreen) {
      await this.exitFullscreen();
      return;
    }
    const ok = await this.enterFullscreen();
    if (!ok && !this.isElementFullscreen && !this.nativeVideoFs) {
      this._showToast(this.app.s().fullscreenUnsupported);
    }
  }

  _paintFullscreen() {
    if (!this.fsBtn) return;
    const s = this.app.s();
    const on = this.isElementFullscreen || this.nativeVideoFs;
    this.fsBtn.innerHTML = icon(on ? 'fullscreen-exit' : 'fullscreen', 19);
    this.fsBtn.setAttribute('aria-label', on ? s.exitFullscreen : s.fullscreen);
    this.fsBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  // ---- السطوع (داخل المشغّل بس) ----

  _applyBrightness() {
    const dim = clamp(1 - this.brightness, 0, 0.99);
    this.dim.style.opacity = String(dim);
  }

  /** السطوع بنسبة مئوية (1...100). */
  setBrightnessPct(pct) {
    const value = clamp(pct / 100, 0.01, 1);
    this.brightness = value;
    if (!this.blackout) this._applyBrightness();
    this.app.setPlaybackPref('brightness', value);
    this._paintBrightnessLive();
  }

  // ---- محرك الصوت: تحكم كامل + تعزيز لحد 300% + تلاشي ----

  _maxVolumePct() {
    return this.audio ? Math.round(MAX_VOLUME * 100) : 100;
  }

  _initAudio() {
    if (this.audioState !== 'idle') return;
    this.audioState = 'failed';
    let ctx = null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new Error('no-webaudio');
      // على iOS 17+: نخلي جلسة الصوت "تشغيل وسائط" عشان الصوت يشتغل زي أي فيديو.
      try {
        if (navigator.audioSession && !this.nativeVolumeSupported) navigator.audioSession.type = 'playback';
      } catch (_) { /* ignore */ }
      ctx = new AC();
      const source = ctx.createMediaElementSource(this.vid);
      const gain = ctx.createGain();
      const limiter = ctx.createDynamicsCompressor();
      // Limiter خفيف: مبيغيّرش الصوت العادي، بس بيمنع التشويش/التقطيع وقت التعزيز.
      limiter.threshold.value = -3;
      limiter.knee.value = 3;
      limiter.ratio.value = 16;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.25;
      gain.gain.value = 1;
      source.connect(gain);
      gain.connect(limiter);
      limiter.connect(ctx.destination);
      this.audio = { ctx, source, gain, limiter };
      this.audioState = 'ready';
      this.volumeSupported = true;
      try { this.vid.volume = 1; } catch (_) { /* ignore */ }
      this._resumeAudio();
      this._applyVolumeNow();
    } catch (_) {
      if (ctx) { try { const p = ctx.close(); if (p && p.catch) p.catch(() => {}); } catch (_) { /* ignore */ } }
      this.audio = null;
      this.audioState = 'failed';
      this.volumeSupported = this.nativeVolumeSupported;
      if (!this.nativeVolumeSupported) {
        // مفيش أي طريقة للتحكم في الصوت: نعرض القيمة الأصلية.
        this.volume = 1;
      } else if (this.volume > 1) {
        this.volume = 1;
      }
    }
  }

  _resumeAudio() {
    if (!this.audio) return;
    try {
      if (this.audio.ctx.state === 'suspended') {
        const p = this.audio.ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch (_) { /* ignore */ }
  }

  _closeAudio() {
    const a = this.audio;
    this.audio = null;
    this.audioState = 'idle';
    if (!a) return;
    try { a.source.disconnect(); } catch (_) { /* ignore */ }
    try { a.gain.disconnect(); } catch (_) { /* ignore */ }
    try { a.limiter.disconnect(); } catch (_) { /* ignore */ }
    try { const p = a.ctx.close(); if (p && typeof p.catch === 'function') p.catch(() => {}); } catch (_) { /* ignore */ }
  }

  /** صوت المشغّل بنسبة مئوية (0...300). */
  setVolumePct(pct) {
    if (!this.volumeSupported) return;
    const maxPct = this._maxVolumePct();
    const safe = Number.isFinite(Number(pct)) ? Number(pct) : 100;
    const value = clamp(safe / 100, 0, maxPct / 100);
    this.volume = value;
    // الكتم المؤقت مش بيتحفظ؛ بنحفظ آخر مستوى مسموع عشان الجلسة الجاية تبدأ بصوت.
    if (value > 0.005) {
      this.lastNonZeroVolume = value;
      this.app.setPlaybackPref('volume', value);
    }
    this._applyVolumeNow();
    this._paintVolumeLive();
  }

  toggleMute() {
    if (!this.volumeSupported) return;
    if (this.volume <= 0.005) {
      const restore = clamp(this.lastNonZeroVolume || 1, 0.05, this._maxVolumePct() / 100);
      this.setVolumePct(restore * 100);
    } else {
      this.setVolumePct(0);
    }
  }

  _applyVolumeNow() {
    if (this.cleanedUp || this.ended) return;
    const fade = this.fadeEnabled && this.timerTotalMs > 0 && this.remainingMs < FADE_WINDOW_MS
      ? clamp(this.remainingMs / FADE_WINDOW_MS, 0, 1)
      : 1;
    const target = clamp(this.volume * fade, 0, MAX_VOLUME);

    if (this.audio) {
      // الصوت كله بيمر على الـ GainNode (بيشتغل على الآيفون كمان).
      try { if (this.vid.volume !== 1) this.vid.volume = 1; } catch (_) { /* ignore */ }
      try { this.audio.gain.gain.value = target; } catch (_) { /* ignore */ }
      return;
    }

    if (!this.nativeVolumeSupported) return;
    try { this.vid.volume = clamp(target, 0, 1); } catch (_) { /* مش مدعوم */ }
  }

  // -------------------------------------------------------------------------
  // النقرات: ضغطة = أدوات، ضغطتين = إيقاف/تشغيل
  // -------------------------------------------------------------------------

  _onRootClick(ev) {
    if (this.ended || this.cleanedUp) return;
    const interactive = ev.target.closest('button, input, .tool-panel, .player-dialog, .player-ended, .player-blackout');
    if (interactive) return;
    if (this.exitDialogOpen) return;

    if (this.activeTool) {
      this._closeToolPanel();
      this._bumpControls();
      return;
    }

    const now = performance.now();
    const last = this.lastTap;
    const x = ev.clientX || 0;
    const y = ev.clientY || 0;
    if (last && now - last.time < 330 && Math.hypot(x - last.x, y - last.y) < 70) {
      clearTimeout(this.singleTapTimer);
      this.singleTapTimer = 0;
      this.lastTap = null;
      this.togglePlayPause();
      this._bumpControls();
      return;
    }
    this.lastTap = { time: now, x, y };
    clearTimeout(this.singleTapTimer);
    this.singleTapTimer = setTimeout(() => {
      this.singleTapTimer = 0;
      this.lastTap = null;
      if (this.ended || this.cleanedUp) return;
      if (this.controlsVisible) this._hideControlsNow();
      else this._revealControls(true);
    }, 300);
  }

  _revealControls(allowAutoHide) {
    if (this.ended || this.cleanedUp) return;
    this.controlsVisible = true;
    this.root.classList.remove('controls-hidden');
    clearTimeout(this.hideTimer);
    this.hideTimer = 0;
    if (allowAutoHide) this._scheduleAutoHide();
  }

  _hideControlsNow() {
    if (this.ended || this.cleanedUp) return;
    clearTimeout(this.hideTimer);
    this.hideTimer = 0;
    this.controlsVisible = false;
    this.root.classList.add('controls-hidden');
    this._closeToolPanel();
  }

  _scheduleAutoHide() {
    clearTimeout(this.hideTimer);
    this.hideTimer = 0;
    if (!this.isPlaying || this.activeTool || this.exitDialogOpen || this.ended || this.cleanedUp) return;
    this.hideTimer = setTimeout(() => {
      this.hideTimer = 0;
      if (this.isPlaying && !this.activeTool && !this.exitDialogOpen && !this.ended && !this.cleanedUp && this.controlsVisible) {
        this._hideControlsNow();
      }
    }, 5000);
  }

  _bumpControls() {
    if (this.ended || this.cleanedUp) return;
    if (!this.controlsVisible) return;
    if (this.activeTool || this.exitDialogOpen) return;
    this._scheduleAutoHide();
  }

  setHint(visible) {
    this.showHint = visible;
    if (this.hintEl) this.hintEl.classList.toggle('hide', !visible);
    if (!visible) { clearTimeout(this.hintTimer); this.hintTimer = 0; }
  }

  _paintHint() {
    if (!this.hintEl) return;
    this.hintEl.textContent = this.app.s().hintDoubleTap;
    this.hintEl.classList.toggle('hide', !this.showHint);
  }

  // -------------------------------------------------------------------------
  // لوحة الأدوات
  // -------------------------------------------------------------------------

  setTool(name) {
    if (this.ended || this.cleanedUp) return;
    const next = this.activeTool === name ? null : name;
    this._closeToolPanel();
    if (!next) { this._bumpControls(); return; }
    this.activeTool = next;
    clearTimeout(this.hideTimer);
    this.hideTimer = 0;
    this.controlsVisible = true;
    this.root.classList.remove('controls-hidden');
    this._renderPanel();
    this.panelEl.hidden = false;
    this._paintTools();
  }

  _closeToolPanel() {
    this.activeTool = null;
    if (this.panelEl) {
      this.panelEl.hidden = true;
      this.panelEl.innerHTML = '';
    }
    if (this.root) this._paintTools();
  }

  _renderPanel() {
    const s = this.app.s();
    if (this.activeTool === 'brightness') {
      const pct = Math.round(this.brightness * 100);
      this.panelEl.innerHTML = `
        <div class="tp-title">${icon('sun', 17)}<span>${esc(s.brightness)}</span><span class="tv" id="tp-val">${pct}%</span></div>
        <input type="range" id="tp-bright" class="gold" min="1" max="100" step="1" value="${pct}" aria-label="${esc(s.brightness)}">
        <div class="preset-row">
          ${BRIGHTNESS_PRESETS.map((value) => `<button class="chip gold${Math.abs(pct - value) <= 2.5 ? ' selected' : ''}" type="button" data-pct="${value}">${esc(value === 2 ? s.presetVeryLow : value === 15 ? s.presetLow : value === 45 ? s.presetMedium : s.presetMax)}</button>`).join('')}
        </div>
        <div class="tp-note">${esc(s.brightnessNote)}</div>`;
      const slider = this.panelEl.querySelector('#tp-bright');
      if (slider) paintRange(slider);
    } else if (this.activeTool === 'volume') {
      const maxPct = this._maxVolumePct();
      const pct = Math.round(this.volume * 100);
      const muted = this.volume <= 0.005;
      const disabled = this.volumeSupported ? '' : 'disabled';
      const presets = VOLUME_PRESETS.filter((v) => v <= maxPct);
      this.panelEl.innerHTML = `
        <div class="tp-title">${icon(muted || !this.volumeSupported ? 'volume-mute' : 'volume', 17)}<span>${esc(s.volume)}</span><span class="tv" id="tp-val">${pct}%</span></div>
        <input type="range" id="tp-vol" min="0" max="${maxPct}" step="5" value="${Math.min(pct, maxPct)}" aria-label="${esc(s.volume)}" ${disabled}>
        <div class="preset-row vol-presets">
          ${presets.map((v) => {
            const on = Math.abs(pct - v) <= 2.5;
            return `<button class="chip${on ? ' selected' : ''}" type="button" data-vol="${v}" aria-pressed="${on ? 'true' : 'false'}" ${disabled}>${v}%</button>`;
          }).join('')}
        </div>
        <div class="mute-row">
          <button class="chip${muted ? ' selected' : ''}" type="button" id="tp-mute" ${disabled}>
            ${icon(muted ? 'volume' : 'volume-mute', 15)}<span id="tp-mute-text">${esc(muted ? s.unmute : s.mute)}</span>
          </button>
        </div>
        ${!this.volumeSupported ? `<div class="tp-note">${esc(s.iosVolShort)}</div>` : (this.audio ? `<div class="tp-note">${esc(s.volBoostNote)}</div>` : '')}`;
      const slider = this.panelEl.querySelector('#tp-vol');
      if (slider) paintRange(slider);
    }
  }

  _paintBrightnessLive() {
    if (this.activeTool !== 'brightness') return;
    const pct = Math.round(this.brightness * 100);
    const slider = this.panelEl.querySelector('#tp-bright');
    const val = this.panelEl.querySelector('#tp-val');
    if (slider) { slider.value = String(pct); paintRange(slider); }
    if (val) val.textContent = `${pct}%`;
    this.panelEl.querySelectorAll('[data-pct]').forEach((btn) => {
      const on = Math.abs(pct - Number(btn.dataset.pct)) <= 2.5;
      btn.classList.toggle('selected', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  _paintVolumeLive() {
    if (this.activeTool !== 'volume') { this._paintTools(); return; }
    const pct = Math.round(this.volume * 100);
    const maxPct = this._maxVolumePct();
    const muted = this.volume <= 0.005;
    const slider = this.panelEl.querySelector('#tp-vol');
    const val = this.panelEl.querySelector('#tp-val');
    const muteBtn = this.panelEl.querySelector('#tp-mute');
    const titleIcon = this.panelEl.querySelector('.tp-title .ic');
    if (slider) { slider.max = String(maxPct); slider.value = String(Math.min(pct, maxPct)); paintRange(slider); }
    if (val) val.textContent = `${pct}%`;
    this.panelEl.querySelectorAll('[data-vol]').forEach((btn) => {
      const on = Math.abs(pct - Number(btn.dataset.vol)) <= 2.5;
      btn.classList.toggle('selected', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (muteBtn) {
      muteBtn.classList.toggle('selected', muted);
      const txt = muteBtn.querySelector('#tp-mute-text');
      if (txt) txt.textContent = muted ? this.app.s().unmute : this.app.s().mute;
      const ic = muteBtn.querySelector('.ic');
      if (ic) ic.outerHTML = icon(muted ? 'volume' : 'volume-mute', 15);
    }
    if (titleIcon) titleIcon.outerHTML = icon(muted || !this.volumeSupported ? 'volume-mute' : 'volume', 17);
    this._paintTools();
  }

  // -------------------------------------------------------------------------
  // رسم التفاصيل
  // -------------------------------------------------------------------------

  _paintMeta() {
    const s = this.app.s();
    const entry = this.currentEntry;
    if (!entry) return;
    const trim = entry.trim && entry.trim.endMs > entry.trim.startMs ? entry.trim : null;
    const part = trim ? s.segmentMeta(formatDuration(trim.startMs), formatDuration(trim.endMs)) : s.fullVideoMeta;
    this.meta1.textContent = `${s.videoOf(this.pos + 1, this.entries.length)} • ${part}`;
    this.meta2.textContent = entry.video.title;
  }

  _paintTransport() {
    const s = this.app.s();
    const playing = this.isPlaying && !this.vid.paused;
    this.playBtn.innerHTML = icon(playing ? 'pause' : 'play', 32);
    this.playBtn.setAttribute('aria-label', playing ? s.pause : s.play);
    this._startRaf();
  }

  _paintLoading() {
    const show = this.buffering && !this.ended && !this.cleanedUp;
    this.loadingEl.classList.toggle('show', show);
  }

  _paintFit() {
    const s = this.app.s();
    // النص بيوصف اللي هيحصل لما تدوس: "تكبير" (يكبّر ويملا الشاشة) أو "احتواء" (يرجع الفيديو كامل).
    this.fitBtn.innerHTML = `${icon(this.zoomToFill ? 'zoom-out' : 'zoom-in', 19)}<span class="tv">${esc(this.zoomToFill ? s.fitContain : s.fitZoom)}</span>`;
  }

  _paintSpeed() {
    const s = this.app.s();
    if (!this.speedBtn) return;
    this.speedBtn.innerHTML = `${icon('speed', 19)}<span class="tv">${esc(s.speedLabel(formatSpeed(this.speed)))}</span>`;
  }

  _paintTools() {
    if (!this.root) return;
    const s = this.app.s();
    const muted = this.volume <= 0.005;
    const boosted = this.volume > 1.005;
    this._paintFit();
    this._paintSpeed();
    this.brightBtn.innerHTML = `${icon('sun', 19)}<span class="tv">${esc(s.brightness)}</span>`;
    const volText = boosted ? `${Math.round(this.volume * 100)}%` : s.volume;
    this.volBtn.innerHTML = `${icon(muted || !this.volumeSupported ? 'volume-mute' : 'volume', 19)}<span class="tv">${esc(volText)}</span>`;
    this.brightBtn.classList.toggle('active', this.activeTool === 'brightness');
    this.volBtn.classList.toggle('active', this.activeTool === 'volume');
    this.volBtn.classList.toggle('boosted', boosted);
  }

  _paintTimer() {
    if (!this.timerChip) return;
    const s = this.app.s();
    this.timerChip.classList.remove('off', 'fading');
    this.timerChip.classList.add('show');
    if (this.timerActive) {
      this.timerText.textContent = s.remainingText(formatCountdown(this.remainingMs));
      const fading = this.fadeEnabled && this.volumeSupported && this.remainingMs <= FADE_WINDOW_MS && this.remainingMs > 0;
      this.timerChip.classList.toggle('fading', fading);
      this.fadeHintEl.hidden = !fading;
    } else {
      this.timerChip.classList.add('off');
      this.timerText.textContent = s.noTimer;
      this.fadeHintEl.hidden = true;
    }
  }

  _paintProgressUi(ms) {
    const dur = Math.max(this.durationMs, 1);
    const value = clamp(ms, 0, dur);
    this.seek.max = String(Math.round(dur));
    this.seek.value = String(Math.round(value));
    paintRange(this.seek);
    this.curEl.textContent = formatDuration(value);
    this.durEl.textContent = formatDuration(dur);
  }

  // -------------------------------------------------------------------------
  // نهاية الجلسة
  // -------------------------------------------------------------------------

  _finishSession() {
    if (this.ended || this.cleanedUp) return;
    this.ended = true;
    this.isPlaying = false;
    this.buffering = false;
    this.remainingMs = 0;

    clearInterval(this.intervalId); this.intervalId = 0;
    clearTimeout(this.hideTimer); this.hideTimer = 0;
    clearTimeout(this.hintTimer); this.hintTimer = 0;
    clearTimeout(this.singleTapTimer); this.singleTapTimer = 0;
    clearTimeout(this.boHintTimer); this.boHintTimer = 0;
    this._stopRaf();
    this._closeToolPanel();

    const v = this.vid;
    try { v.pause(); } catch (_) { /* ignore */ }
    this._releaseObjectUrl();
    try { v.removeAttribute('src'); v.load(); } catch (_) { /* ignore */ }
    // لو كنا في مشغّل الفيديو الأصلي على الآيفون، نرجع للصفحة عشان شاشة النهاية/التعتيم تظهر.
    if (this.nativeVideoFs) {
      this.nativeVideoFs = false;
      try { if (typeof v.webkitExitFullscreen === 'function') v.webkitExitFullscreen(); } catch (_) { /* ignore */ }
    }

    this._paintLoading();
    this._updateMediaSessionState('none');
    // أهم خطوة للقفل: نسيب Wake Lock عشان الشاشة ترجع تقفل لوحدها (Auto-Lock).
    this._releaseWakeLock();

    if (this.lockAtEnd) {
      // نخرج من ملء الشاشة كمان عشان النظام يقدر يقفل الجهاز بشكل طبيعي (Auto-Lock).
      if (this.isElementFullscreen) this.exitFullscreen();
      this.blackout = true;
      this.blackoutEl.hidden = false;
      this.blackoutEl.classList.remove('show-hint');
      this.root.classList.add('controls-hidden');
      this.endedEl.hidden = true;
      if (this.blackoutHint) {
        this.blackoutHint.textContent = this.app.s().lockHint;
        // نظهر التلميح ثواني بسيطة وبعدها الشاشة تبقى سودة خالص لحد ما تقفل.
        requestAnimationFrame(() => {
          if (!this.blackout || !this.blackoutEl) return;
          this.blackoutEl.classList.add('show-hint');
        });
        this.boHintTimer = setTimeout(() => {
          this.boHintTimer = 0;
          if (this.blackoutEl) this.blackoutEl.classList.remove('show-hint');
        }, 3600);
      }
    } else {
      this.blackout = false;
      this.blackoutEl.hidden = true;
      this.blackoutEl.classList.remove('show-hint');
      this._showEndedOverlay();
    }
  }

  _showEndedOverlay() {
    this.root.classList.add('controls-hidden');
    this.endedEl.hidden = false;
  }

  /** بيند عليه المستخدم بعد "قفل الشاشة في الآخر" عشان يشوف شاشة النهاية. */
  dismissBlackout() {
    if (!this.blackout) return;
    this.blackout = false;
    clearTimeout(this.boHintTimer); this.boHintTimer = 0;
    this.blackoutEl.classList.remove('show-hint');
    this.blackoutEl.hidden = true;
    if (this.ended) this._showEndedOverlay();
  }

  // -------------------------------------------------------------------------
  // نافذة تأكيد الخروج
  // -------------------------------------------------------------------------

  _openExitDialog() {
    if (this.ended || this.cleanedUp) return;
    this.exitDialogOpen = true;
    this._closeToolPanel();
    clearTimeout(this.hideTimer); this.hideTimer = 0;
    this.controlsVisible = true;
    this.root.classList.remove('controls-hidden');
    this.dialogEl.hidden = false;
  }

  _closeExitDialog() {
    if (!this.exitDialogOpen) return;
    this.exitDialogOpen = false;
    if (this.dialogEl) this.dialogEl.hidden = true;
    if (this.isPlaying) this._scheduleAutoHide();
  }

  // -------------------------------------------------------------------------
  // شاشة القفل (Wake Lock) + Media Session
  // -------------------------------------------------------------------------

  async requestWakeLock() {
    try {
      if (!('wakeLock' in navigator) || !navigator.wakeLock) return;
      if (document.visibilityState !== 'visible' || this.ended || this.cleanedUp) return;
      if (this.wakeLock) return;
      this.wakeLock = await navigator.wakeLock.request('screen');
      if (this.wakeLock) {
        this.wakeLock.addEventListener('release', () => { this.wakeLock = null; });
      }
    } catch (_) { this.wakeLock = null; }
  }

  _releaseWakeLock() {
    try { if (this.wakeLock) this.wakeLock.release(); } catch (_) { /* ignore */ }
    this.wakeLock = null;
  }

  setupMediaSession() {
    this.ms = null;
    if (!('mediaSession' in navigator)) return;
    try {
      const ms = navigator.mediaSession;
      this.ms = ms;
      ms.setActionHandler('play', () => { if (!this.ended) { this.togglePlayPause(); } });
      ms.setActionHandler('pause', () => { if (!this.ended) { this.vid.pause(); } });
      ms.setActionHandler('previoustrack', () => { if (!this.ended) this.previousOrRestart(); });
      ms.setActionHandler('nexttrack', () => { if (!this.ended) this.next(); });
      ms.setActionHandler('seekbackward', () => { if (!this.ended) this.seekBy(-10); });
      ms.setActionHandler('seekforward', () => { if (!this.ended) this.seekBy(10); });
      ms.setActionHandler('seekto', (details) => {
        if (!this.ended && details && typeof details.seekTime === 'number') this.seekTo(details.seekTime * 1000);
      });
      this._updateMediaSessionTitle();
      this._updateMediaSessionState('playing');
    } catch (_) { this.ms = null; }
  }

  _updateMediaSessionTitle() {
    if (!this.ms || typeof MediaMetadata === 'undefined') return;
    try {
      const entry = this.currentEntry;
      this.ms.metadata = new MediaMetadata({
        title: entry ? entry.video.title : 'HunterGallery',
        artist: 'HunterGallery',
        album: 'HunterGallery',
      });
    } catch (_) { /* ignore */ }
  }

  _updateMediaSessionState(state) {
    if (!this.ms) return;
    try { this.ms.playbackState = state; } catch (_) { /* ignore */ }
  }

  // -------------------------------------------------------------------------
  // موارد الفيديو
  // -------------------------------------------------------------------------

  _releaseObjectUrl() {
    // اللينكات بقت جزء من كاش التطبيق (app.urlCache) فمش بنلغيها هنا.
    this.currentUrl = null;
  }

  // -------------------------------------------------------------------------
  // تحديث النصوص عند تغيير اللغة (لو حصل)
  // -------------------------------------------------------------------------

  refreshStrings() {
    if (this.cleanedUp) return;
    const s = this.app.s();
    this.exitBtn.setAttribute('aria-label', s.endPlayback);
    this.prevBtn.setAttribute('aria-label', s.prevVideo);
    this.nextBtn.setAttribute('aria-label', s.nextVideo);
    this.back10Btn.setAttribute('aria-label', s.back10);
    this.fwd10Btn.setAttribute('aria-label', s.forward10);
    this.seek.setAttribute('aria-label', s.videoPosition);
    this._paintHint();
    this._paintFullscreen();
    this._paintMeta();
    this._paintTimer();
    this._paintProgressUi(this.progressMs);
    this._paintTransport();
    this._paintTools();
    if (this.activeTool) this._renderPanel();
  }

  // -------------------------------------------------------------------------
  // التنظيف النهائي
  // -------------------------------------------------------------------------

  destroy() {
    if (this.cleanedUp) return;
    this.cleanedUp = true;

    clearInterval(this.intervalId); this.intervalId = 0;
    clearTimeout(this.hideTimer); this.hideTimer = 0;
    clearTimeout(this.hintTimer); this.hintTimer = 0;
    clearTimeout(this.singleTapTimer); this.singleTapTimer = 0;
    clearTimeout(this.boHintTimer); this.boHintTimer = 0;
    this._stopRaf();
    this._releaseWakeLock();
    // نخرج من ملء الشاشة ونقفل محرك الصوت قبل ما نمشي.
    this.exitFullscreen();

    const v = this.vid;
    if (v) {
      v.removeEventListener('loadedmetadata', this.onLoadedMetadata);
      v.removeEventListener('durationchange', this.onDurationChange);
      v.removeEventListener('playing', this.onPlaying);
      v.removeEventListener('play', this.onPlay);
      v.removeEventListener('pause', this.onPause);
      v.removeEventListener('waiting', this.onWaiting);
      v.removeEventListener('canplay', this.onCanPlay);
      v.removeEventListener('ended', this.onEnded);
      v.removeEventListener('error', this.onError);
      v.removeEventListener('timeupdate', this.onTimeUpdate);
      v.removeEventListener('webkitbeginfullscreen', this.onNativeFsBegin);
      v.removeEventListener('webkitendfullscreen', this.onNativeFsEnd);
      try { v.pause(); } catch (_) { /* ignore */ }
      try { v.removeAttribute('src'); v.load(); } catch (_) { /* ignore */ }
    }
    this._closeAudio();
    window.removeEventListener('pointerup', this.onSeekRelease);
    window.removeEventListener('touchend', this.onSeekRelease);
    window.removeEventListener('pointercancel', this.onSeekRelease);
    window.removeEventListener('pagehide', this.onPageHide);
    document.removeEventListener('visibilitychange', this.onVisibility);
    document.removeEventListener('keydown', this.onKeyDown);
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    document.removeEventListener('webkitfullscreenchange', this.onFullscreenChange);

    if (this.ms) {
      try {
        ['play','pause','previoustrack','nexttrack','seekbackward','seekforward','seekto'].forEach((a) => this.ms.setActionHandler(a, null));
        this.ms.playbackState = 'none';
      } catch (_) { /* ignore */ }
      this.ms = null;
    }

    if (this.root && this.root.parentNode) this.root.parentNode.removeChild(this.root);
    this.root = null;
    this.vid = null;
  }
}
