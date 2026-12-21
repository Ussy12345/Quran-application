export type Lang = "en" | "ar"

const en = {
  appName: "Quran Hifz AI",
  tagline: "Read · Memorize · Improve",
  home: "Home", quran: "Quran", recite: "Recite", hifz: "Hifz", profile: "Profile",
  greeting: "Assalamu Alaikum",
  continueReading: "Continue reading",
  dailyHifzTarget: "Daily Hifz target",
  revisionDue: "Revision due",
  startRecitation: "Start recitation",
  yourProgress: "Your progress",
  viewAll: "View all",
  signIn: "Sign in", signUp: "Create account", signOut: "Sign out",
  email: "Email address", password: "Password",
  forgotPassword: "Forgot password?",
  continueAsGuest: "Continue as guest",
  language: "Language", theme: "Theme", light: "Light", dark: "Dark",
  settings: "Settings", downloads: "Offline downloads", subscription: "Subscription",
  privacy: "Privacy & security", terms: "Terms of service",
  progress: "My progress", reciters: "Reciter library",
  surahs: "Surahs", juz: "Juz", pages: "Pages", bookmarks: "Bookmarks",
  search: "Search", mushaf: "Mushaf", flexible: "Flexible",
  listen: "Listen", memorize: "Memorize", bookmark: "Bookmark",
  hide: "Hide text", reveal: "Reveal text", repeat: "Repeat",
  save: "Save", cancel: "Cancel", delete: "Delete", remove: "Remove",
  loading: "Loading…", retry: "Try again", notFound: "Page not found",
  aiDisclaimer: "AI feedback is an aid for practice, not an authoritative religious judgment. Please check your recitation with a qualified teacher.",
  noData: "Nothing here yet",
}
export type Key = keyof typeof en

const ar: Partial<Record<Key, string>> = {
  appName: "حفظ القرآن بالذكاء الاصطناعي",
  tagline: "اقرأ · احفظ · تحسّن",
  home: "الرئيسية", quran: "المصحف", recite: "التلاوة", hifz: "الحفظ", profile: "حسابي",
  greeting: "السلام عليكم",
  continueReading: "تابع القراءة",
  dailyHifzTarget: "هدف الحفظ اليومي",
  revisionDue: "المراجعة المستحقة",
  startRecitation: "ابدأ التلاوة",
  yourProgress: "تقدمك",
  viewAll: "عرض الكل",
  signIn: "تسجيل الدخول", signUp: "إنشاء حساب", signOut: "تسجيل الخروج",
  email: "البريد الإلكتروني", password: "كلمة المرور",
  forgotPassword: "نسيت كلمة المرور؟",
  continueAsGuest: "المتابعة كضيف",
  language: "اللغة", theme: "المظهر", light: "فاتح", dark: "داكن",
  settings: "الإعدادات", downloads: "التنزيلات دون اتصال", subscription: "الاشتراك",
  privacy: "الخصوصية والأمان", terms: "شروط الخدمة",
  progress: "تقدمي", reciters: "مكتبة القرّاء",
  surahs: "السور", juz: "الأجزاء", pages: "الصفحات", bookmarks: "العلامات",
  search: "بحث", mushaf: "المصحف", flexible: "مرن",
  listen: "استماع", memorize: "حفظ", bookmark: "علامة",
  hide: "إخفاء النص", reveal: "إظهار النص", repeat: "تكرار",
  save: "حفظ", cancel: "إلغاء", delete: "حذف", remove: "إزالة",
  loading: "جارٍ التحميل…", retry: "أعد المحاولة", notFound: "الصفحة غير موجودة",
  aiDisclaimer: "ملاحظات الذكاء الاصطناعي وسيلة للتدريب وليست حكمًا شرعيًا. يُرجى عرض تلاوتك على معلم مؤهل.",
  noData: "لا يوجد شيء بعد",
}

export function translate(lang: Lang, key: Key): string {
  return (lang === "ar" ? ar[key] : undefined) ?? en[key]
}
