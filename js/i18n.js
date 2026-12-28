// كل نصوص الواجهة عربي/إنجليزي — منقولة من نسخة iOS/Android مع إضافات خاصة بالويب.

const AR = {
  switchLanguage: 'English',
  back: 'رجوع',
  close: 'إغلاق',
  cancel: 'إلغاء',
  ok: 'تمام',
  remove: 'شيل',

  // المعرض
  appTagline: 'مكتبتك الخاصة لفيديوهات النوم والاسترخاء',
  searchPlaceholder: 'ابحث باسم الفيديو...',
  clearSearch: 'مسح البحث',
  filterAll: 'الكل',
  filterFavorites: 'المفضلة',
  restore: (n) => `استكمال آخر قائمة (${n})`,
  videoCount: (n) => `${n} فيديو`,
  selectAll: 'تحديد الكل',
  clearSelection: 'مسح التحديد',
  emptyTitle: 'مفيش فيديوهات في مكتبتك',
  emptySubtitle: 'اضغط «إضافة فيديوهات» واختار فيديوهات ASMR أو أي فيديوهات تحبها من مكتبة الصور أو الملفات، وبعدها ارجع هنا.',
  noResultsTitle: 'مفيش نتائج',
  noResultsSubtitle: (q) => `مفيش فيديو اسمه فيه "${q}". جرّب كلمة تانية.`,
  noFavoritesTitle: 'مفيش فيديوهات مفضلة',
  noFavoritesSubtitle: 'اضغط على النجمة ☆ على أي فيديو عشان تلاقيه بسرعة هنا.',
  selectedCount: (n) => `تم اختيار ${n} فيديو`,
  selectedOrderHint: 'بالترتيب اللي اخترتهم بيه',
  okSetup: 'أوكيه، إعداد التشغيل',
  badgeSelected: 'مختار',
  playOrder: (n) => `رقم ${n} في التشغيل`,
  addFavorite: 'إضافة للمفضلة',
  removeFavorite: 'إزالة من المفضلة',
  addVideos: 'إضافة فيديوهات',
  addingVideos: (done, total) => `جاري إضافة الفيديوهات… (${done}/${total})`,
  addFailed: (name) => `تعذر قراءة الفيديو: ${name}`,
  sessionOnlyNote: 'المتصفح مش قادر يحفظ الفيديوهات بشكل دائم (المساحة مش كفاية) — هتشتغل في الجلسة دي بس.',
  sessionOnlyBadge: 'للجلسة فقط',
  removeVideo: 'شيل من المكتبة',
  removeVideoTitle: 'تشيل الفيديو من المكتبة؟',
  removeVideoBody: (name) => `«${name}» هيتشال من مكتبة التطبيق. الفيديو الأصلي في مكتبة الصور مش هيتأثر.`,
  storageNote: 'الفيديوهات محفوظة على جهازك بس ومش بتترفع لأي سيرفر',
  homeTip: 'على الآيفون: من Safari اضغط مشاركة ← «إضافة إلى الشاشة الرئيسية» عشان تفتحه زي التطبيق',

  // إعداد التشغيل
  setupTitle: 'إعداد التشغيل',
  setupSubtitle: 'اختار الوضع اللي يريحك قبل ما تنام',
  videosTitle: 'الفيديوهات اللي هتشتغل',
  videosSubtitle: (n) => (n > 2 ? `شيل العلامة من أي فيديو مش عايزه. لو عايز 2 بس من الـ ${n}، سيب علامتين بس.` : 'شيل العلامة من أي فيديو مش عايزه يتشغل.'),
  enabledCount: (enabled, total) => `هيشتغل ${enabled} من ${total}`,
  clearAll: 'مسح الكل',
  trimSubtitle: (start, end, length) => `مقطع: ${start} – ${end} • ${length}`,
  fullVideoSubtitle: (duration) => `الفيديو كامل • ${duration}`,
  trimDesc: 'تحديد مقطع من الفيديو',
  trimShort: 'قص',
  trimHint: 'عايز جزء معين بس من فيديو هو اللي يتعاد؟ اضغط على المقص قصاد الفيديو وحدد البداية والنهاية.',
  modeTitle: 'طريقة التكرار',
  modeSubtitle: 'الفيديوهات المختارة هتشتغل إزاي؟',
  modeLoopTitle: 'تكرار الكل بالترتيب',
  modeLoopDesc: 'الفيديوهات هتشتغل ورا بعض، ولما تخلص هترجع تتعاد من الأول.',
  modeShuffleTitle: 'عشوائي',
  modeShuffleDesc: 'ترتيب عشوائي في كل لفة، عشان التنويع.',
  modeOnceTitle: 'مرة واحدة',
  modeOnceDesc: 'كل فيديو يتشغل مرة واحدة وبعدها التشغيل يقف لوحده.',
  summaryLoop: 'تكرار بالترتيب',
  summaryShuffle: 'عشوائي',
  summaryOnce: 'مرة واحدة',
  timerTitle: 'مؤقت النوم',
  timerSubtitle: 'التشغيل هيقف لوحده بعد المدة اللي تختارها.',
  timerPreset: (minutes) => {
    switch (minutes) {
      case 5: return '5 دقائق';
      case 10: return '10 دقائق';
      case 15: return '15 دقيقة';
      case 30: return '30 دقيقة';
      case 45: return '45 دقيقة';
      case 60: return 'ساعة';
      case 90: return 'ساعة ونص';
      case 120: return 'ساعتين';
      default: return `${minutes} دقيقة`;
    }
  },
  customTimer: 'مخصص',
  customTimerSelected: (label) => `مخصص: ${label}`,
  timerInfoOn: (text) => `هيقف التشغيل بعد ${text} من بداية التشغيل.`,
  timerInfoOff: 'مفيش مؤقت — التشغيل هيكمل لحد ما تقفله بنفسك.',
  fadeTitle: 'تلاشي الصوت في الآخر',
  fadeSubtitle: 'الصوت يهدى تدريجيًا في آخر 20 ثانية قبل ما المؤقت يخلص.',
  lockTitle: 'اقفل الشاشة لما التشغيل يخلص',
  lockSubtitleUnavailable: 'متاح لما تختار مؤقت أو وضع "مرة واحدة".',
  lockSubtitleTimer: 'هيوقف التشغيل ويعتّم الشاشة، وبعدها الآيفون هيرجع يقفل لوحده حسب «القفل التلقائي».',
  lockSubtitleOnce: 'هيوقف التشغيل ويعتّم الشاشة لما الفيديوهات تخلص، وبعدها الآيفون هيرجع يقفل لوحده حسب «القفل التلقائي».',
  lockNote: 'المتصفح مش مسموح له يقفل شاشة الآيفون فورًا؛ التطبيق هيوقف التشغيل، يعتّم الشاشة، ويسيبها تقفل لوحدها. عشان تقفل بسرعة، خلي «القفل التلقائي» في الإعدادات ← الشاشة والقفل على 30 ثانية.',
  iosFadeNote: 'المتصفح مش بيسمح بالتحكم في الصوت هنا — استخدم أزرار الصوت الجانبية.',
  iosAudioNote: 'على الآيفون: الصوت والتلاشي شغالين من هنا. لو الصوت واطي، جرّب «تعزيز الصوت» أو أزرار الصوت الجانبية.',
  customTimerTitle: 'مؤقت مخصص',
  customTimerBody: 'اكتب عدد الدقايق من 1 لـ 720.',
  minuteUnit: 'دقيقة',
  timerShort: (m) => `${m} د`,
  customTimerInvalid: 'المؤقت من 1 لـ 720 دقيقة بس.',
  needOneVideo: 'اختار فيديو واحد على الأقل عشان تبدأ',
  startPlayback: 'ابدأ التشغيل',
  noTimer: 'بدون مؤقت',
  timerText: (minutes) => {
    if (minutes <= 0) return AR.noTimer;
    const hours = (h) => (h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : `${h} ساعات`);
    if (minutes < 60) return `${minutes} دقيقة`;
    if (minutes % 60 === 0) return hours(minutes / 60);
    return `${hours(Math.floor(minutes / 60))} و ${minutes % 60} دقيقة`;
  },
  summary: (enabledCount, modeText, timerStr, hasTimer) => {
    const timerPart = hasTimer ? `مؤقت ${timerStr}` : AR.noTimer;
    return `${enabledCount} فيديو • ${modeText} • ${timerPart}`;
  },

  // محرر المقطع
  trimTitle: 'تحديد مقطع من الفيديو',
  trimOpenError: 'مش قادر أفتح الفيديو ده للمعاينة.',
  trimPlayError: 'مش قادر أشغّل الفيديو ده للمعاينة، بس تقدر تحدد المقطع وتحفظه عادي.',
  previewBadge: 'معاينة المقطع المحدد',
  previewPlay: 'معاينة المقطع',
  previewPause: 'إيقاف المعاينة',
  chosenSegment: 'المقطع المختار',
  segmentRangeInfo: (start, end) => `من ${start} إلى ${end} — الجزء ده بس اللي هيتعاد.`,
  videoPosition: 'مكان الفيديو',
  markStart: 'البداية من هنا',
  markEnd: 'النهاية لحد هنا',
  fineTune: 'اضبط البداية والنهاية بالدقة اللي تناسبك',
  segmentStart: 'بداية المقطع',
  segmentEnd: 'نهاية المقطع',
  quickLengths: 'مدة سريعة تبدأ من بداية المقطع',
  quickLength: (sec) => (sec === 15 ? '15 ث' : sec === 30 ? '30 ث' : sec === 60 ? 'دقيقة' : 'دقيقتين'),
  clearSegment: 'مسح المقطع',
  saveSegment: 'حفظ المقطع',

  // المشغّل
  endPlayback: 'إنهاء التشغيل',
  videoOf: (n, total) => `فيديو ${n} من ${total}`,
  segmentMeta: (start, end) => `مقطع ${start}–${end}`,
  fullVideoMeta: 'الفيديو كامل',
  remainingText: (countdown) => `متبقي ${countdown}`,
  prevVideo: 'الفيديو السابق',
  back10: 'رجوع 10 ثواني',
  forward10: 'تقدم 10 ثواني',
  pause: 'إيقاف مؤقت',
  play: 'تشغيل',
  nextVideo: 'الفيديو التالي',
  brightness: 'السطوع',
  volume: 'الصوت',
  presetVeryLow: 'قليل جدًا',
  presetLow: 'منخفض',
  presetMedium: 'متوسط',
  presetMax: 'كامل',
  mute: 'كتم الصوت',
  unmute: 'إلغاء الكتم',
  fadeHint: 'الصوت بيتلاشى تدريجيًا قبل ما المؤقت يخلص',
  exitDialogTitle: 'تقفل التشغيل؟',
  exitDialogBody: 'لو قفلت دلوقتي، الفيديوهات هتوقف وهترجع لشاشة إعداد التشغيل.',
  exitConfirm: 'اقفل التشغيل',
  exitStay: 'كمّل',
  playError: (title) => `تعذر تشغيل: ${title}`,
  fitContain: 'احتواء',
  fitZoom: 'تكبير',
  fullscreen: 'ملء الشاشة',
  exitFullscreen: 'إنهاء ملء الشاشة',
  fullscreenUnsupported: 'ملء الشاشة مش متاح في المتصفح ده',
  brightnessNote: 'ده سطوع المشغّل نفسه بس — المتصفح مش مسموح له يتحكم في سطوع شاشة الآيفون. عشان تغيّر سطوع الشاشة كلها استخدم مركز التحكم.',
  volBoostNote: 'فوق 100% تعزيز للصوت (لحد 300%) مع حماية تلقائية من التشويش.',
  lockHint: 'الشاشة هتقفل لوحدها حسب «القفل التلقائي»…',
  speedLabel: (value) => `السرعة ${value}`,
  hintDoubleTap: 'اضغط مرتين للإيقاف المؤقت • اسحب الشريط للتنقل',
  endedTitle: 'خلصت جلسة النوم',
  endedBody: 'التشغيل وقف لوحده. نتمنى لك نوم هادئ.',
  backToSetup: 'الرجوع لإعداد التشغيل',
  iosVolShort: 'على الآيفون استخدم أزرار الصوت الجانبية',
};

const EN = {
  switchLanguage: 'العربية',
  back: 'Back',
  close: 'Close',
  cancel: 'Cancel',
  ok: 'OK',
  remove: 'Remove',

  // Gallery
  appTagline: 'Your private library for sleep & relaxation videos',
  searchPlaceholder: 'Search videos by name...',
  clearSearch: 'Clear search',
  filterAll: 'All',
  filterFavorites: 'Favorites',
  restore: (n) => `Restore last playlist (${n})`,
  videoCount: (n) => (n === 1 ? '1 video' : `${n} videos`),
  selectAll: 'Select all',
  clearSelection: 'Clear selection',
  emptyTitle: 'No videos in your library',
  emptySubtitle: 'Tap "Add videos" and pick ASMR or any relaxation videos from Photos or Files, then come back here.',
  noResultsTitle: 'No results',
  noResultsSubtitle: (q) => `No video matches "${q}". Try another word.`,
  noFavoritesTitle: 'No favorite videos yet',
  noFavoritesSubtitle: 'Tap the star ☆ on any video to find it quickly here.',
  selectedCount: (n) => (n === 1 ? '1 video selected' : `${n} videos selected`),
  selectedOrderHint: 'In the order you picked them',
  okSetup: 'OK, set up playback',
  badgeSelected: 'Selected',
  playOrder: (n) => `Play #${n}`,
  addFavorite: 'Add to favorites',
  removeFavorite: 'Remove from favorites',
  addVideos: 'Add videos',
  addingVideos: (done, total) => `Adding videos… (${done}/${total})`,
  addFailed: (name) => `Couldn't read this video: ${name}`,
  sessionOnlyNote: "This browser can't save your videos permanently (not enough space) — they'll work for this session only.",
  sessionOnlyBadge: 'Session only',
  removeVideo: 'Remove from library',
  removeVideoTitle: 'Remove this video from your library?',
  removeVideoBody: (name) => `"${name}" will be removed from the app's library. The original video in Photos is not affected.`,
  storageNote: 'Videos are stored on your device only and are never uploaded',
  homeTip: 'On iPhone: in Safari tap Share → "Add to Home Screen" to open it like an app',

  // Setup
  setupTitle: 'Playback setup',
  setupSubtitle: 'Pick what suits you before you sleep',
  videosTitle: 'Videos that will play',
  videosSubtitle: (n) => (n > 2 ? `Uncheck any video you don't want. Only want 2 of the ${n}? Leave just two checked.` : "Uncheck any video you don't want to play."),
  enabledCount: (enabled, total) => `${enabled} of ${total} will play`,
  clearAll: 'Clear all',
  trimSubtitle: (start, end, length) => `Segment: ${start} – ${end} • ${length}`,
  fullVideoSubtitle: (duration) => `Full video • ${duration}`,
  trimDesc: 'Trim this video',
  trimShort: 'Trim',
  trimHint: "Only want a certain part of a video? Tap the scissors next to it and choose the start and end.",
  modeTitle: 'Repeat mode',
  modeSubtitle: 'How should the selected videos play?',
  modeLoopTitle: 'Loop all in order',
  modeLoopDesc: 'Videos play one after another, then start over from the top.',
  modeShuffleTitle: 'Shuffle',
  modeShuffleDesc: 'A new random order every round for variety.',
  modeOnceTitle: 'Play once',
  modeOnceDesc: 'Each video plays once, then playback stops by itself.',
  summaryLoop: 'loop in order',
  summaryShuffle: 'shuffle',
  summaryOnce: 'play once',
  timerTitle: 'Sleep timer',
  timerSubtitle: 'Playback stops by itself after the time you choose.',
  timerPreset: (minutes) => {
    switch (minutes) {
      case 5: return '5 min';
      case 10: return '10 min';
      case 15: return '15 min';
      case 30: return '30 min';
      case 45: return '45 min';
      case 60: return '1 hour';
      case 90: return '1.5 hours';
      case 120: return '2 hours';
      default: return `${minutes} min`;
    }
  },
  customTimer: 'Custom',
  customTimerSelected: (label) => `Custom: ${label}`,
  timerInfoOn: (text) => `Playback will stop ${text} after it starts.`,
  timerInfoOff: 'No timer — playback continues until you stop it yourself.',
  fadeTitle: 'Fade audio at the end',
  fadeSubtitle: 'Volume gently fades out during the last 20 seconds before the timer ends.',
  lockTitle: 'Lock the screen when playback ends',
  lockSubtitleUnavailable: 'Available when a timer or "Play once" mode is selected.',
  lockSubtitleTimer: 'Stops playback and blacks out the screen; the iPhone then locks by itself using Auto-Lock.',
  lockSubtitleOnce: 'Stops playback and blacks out the screen when the videos finish; the iPhone then locks by itself using Auto-Lock.',
  lockNote: "Websites can't lock the iPhone screen instantly; the app stops playback, blacks out the screen and lets it lock by itself. For a quick lock, set Settings → Display & Brightness → Auto-Lock to 30 Seconds.",
  iosFadeNote: "This browser doesn't allow controlling volume here — use the side volume buttons.",
  iosAudioNote: "On iPhone, volume and fade work right here. If it's still quiet, try Volume Boost or the side volume buttons.",
  customTimerTitle: 'Custom timer',
  customTimerBody: 'Enter the number of minutes, from 1 to 720.',
  minuteUnit: 'min',
  timerShort: (m) => `${m} min`,
  customTimerInvalid: 'Timer must be between 1 and 720 minutes.',
  needOneVideo: 'Choose at least one video to start',
  startPlayback: 'Start playback',
  noTimer: 'No timer',
  timerText: (minutes) => {
    if (minutes <= 0) return EN.noTimer;
    if (minutes < 60) return `${minutes} min`;
    if (minutes % 60 === 0) {
      const h = minutes / 60;
      return h === 1 ? '1 hour' : `${h} hours`;
    }
    return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  },
  summary: (enabledCount, modeText, timerStr, hasTimer) => {
    const videos = enabledCount === 1 ? '1 video' : `${enabledCount} videos`;
    const timerPart = hasTimer ? `Timer: ${timerStr}` : EN.noTimer;
    return `${videos} • ${modeText} • ${timerPart}`;
  },

  // Trim editor
  trimTitle: 'Trim a segment',
  trimOpenError: "Couldn't open this video for preview.",
  trimPlayError: "Couldn't play this video for preview, but you can still pick and save the segment.",
  previewBadge: 'Previewing selected segment',
  previewPlay: 'Preview segment',
  previewPause: 'Pause preview',
  chosenSegment: 'Selected segment',
  segmentRangeInfo: (start, end) => `From ${start} to ${end} — only this part will play.`,
  videoPosition: 'Video position',
  markStart: 'Start here',
  markEnd: 'End here',
  fineTune: 'Fine-tune the start and end',
  segmentStart: 'Segment start',
  segmentEnd: 'Segment end',
  quickLengths: 'Quick length from segment start',
  quickLength: (sec) => (sec === 15 ? '15s' : sec === 30 ? '30s' : sec === 60 ? '1 min' : '2 min'),
  clearSegment: 'Clear segment',
  saveSegment: 'Save segment',

  // Player
  endPlayback: 'End playback',
  videoOf: (n, total) => `Video ${n} of ${total}`,
  segmentMeta: (start, end) => `Segment ${start}–${end}`,
  fullVideoMeta: 'Full video',
  remainingText: (countdown) => `${countdown} left`,
  prevVideo: 'Previous video',
  back10: 'Back 10 seconds',
  forward10: 'Forward 10 seconds',
  pause: 'Pause',
  play: 'Play',
  nextVideo: 'Next video',
  brightness: 'Brightness',
  volume: 'Volume',
  presetVeryLow: 'Very low',
  presetLow: 'Low',
  presetMedium: 'Medium',
  presetMax: 'Max',
  mute: 'Mute',
  unmute: 'Unmute',
  fadeHint: 'Volume is fading out before the timer ends',
  exitDialogTitle: 'Stop playback?',
  exitDialogBody: "If you stop now, the videos will pause and you'll go back to the playback setup screen.",
  exitConfirm: 'Stop playback',
  exitStay: 'Keep playing',
  playError: (title) => `Couldn't play: ${title}`,
  fitContain: 'Fit',
  fitZoom: 'Zoom',
  fullscreen: 'Fullscreen',
  exitFullscreen: 'Exit fullscreen',
  fullscreenUnsupported: "Fullscreen isn't available in this browser",
  brightnessNote: "This dims the player only — browsers can't change your iPhone's screen brightness. Use Control Center to change the whole screen's brightness.",
  volBoostNote: 'Above 100% boosts the sound (up to 300%) with automatic protection against distortion.',
  lockHint: 'The screen will lock by itself according to Auto-Lock…',
  speedLabel: (value) => `Speed ${value}`,
  hintDoubleTap: 'Double-tap to pause • Drag the bar to seek',
  endedTitle: 'Sleep session complete',
  endedBody: 'Playback stopped by itself. Sleep well.',
  backToSetup: 'Back to playback setup',
  iosVolShort: 'On iPhone use the side volume buttons',
};

export const STRINGS = { ar: AR, en: EN };
let current = 'ar';

export function getLang() { return current; }
export function setLang(lang) { current = lang === 'en' ? 'en' : 'ar'; }
export function S() { return STRINGS[current]; }
export function isRtl() { return current === 'ar'; }
