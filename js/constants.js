// ثوابت مشتركة بين الشاشات (نفس قيم نسخ الأندرويد/الآيفون).

/** خيارات مؤقت النوم بالدقائق (0 = بدون مؤقت). */
export const TIMER_PRESETS = [0, 5, 10, 15, 30, 45, 60, 90, 120];

/** أطوال سريعة جوه نافذة المؤقت المخصص. */
export const CUSTOM_QUICK = [15, 25, 45, 60];

/** درجات سرعة التشغيل. */
export const SPEED_STEPS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];

/** آخر 20 ثانية من المؤقت بيتلاشى فيها الصوت. */
export const FADE_WINDOW_MS = 20000;

/** أقل طول مسموح للمقطع المقصوص. */
export const TRIM_MIN_MS = 500;

/** أزرار السطوع السريعة (نسبة مئوية). */
export const BRIGHTNESS_PRESETS = [2, 15, 45, 100];

/** أطوال المقاطع السريعة في محرر القص (ثواني). */
export const QUICK_LENGTHS = [15, 30, 60, 120];

export const DEFAULT_BRIGHTNESS = 0.35;
export const DEFAULT_TIMER_MINUTES = 30;
export const DEFAULT_CUSTOM_TIMER = 25;
export const DEFAULT_VOLUME = 1.0;
export const DEFAULT_SPEED = 1.0;

/** أقصى تعزيز للصوت (300% = 3 أضعاف) عن طريق محرك الصوت مع Limiter يمنع التشويش. */
export const MAX_VOLUME = 3.0;

/** اختصارات تعزيز الصوت (نسبة مئوية). */
export const VOLUME_PRESETS = [100, 150, 200, 300];
