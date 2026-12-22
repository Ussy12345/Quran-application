/**
 * Small Quranic signs that the old KFGQPC font (v0.09) draws as a black dot inside a dashed ring:
 *   U+06DF small high rounded zero (marks a silent letter)
 *   U+06ED small low meem (a tanween rule sign)
 *   U+06E3 small low seen, U+06EA empty centre low stop, U+06EB empty centre high stop
 * They are real parts of the Uthmani writing. Words that contain them are drawn with Amiri Quran, which draws them correctly.
 */
const SIGNS = /[\u06DF\u06ED\u06E3\u06EA\u06EB]/
const SIGNS_G = /[\u06DF\u06ED\u06E3\u06EA\u06EB]/g

export const hasSigns = (text: string): boolean => SIGNS.test(text)
export const stripSigns = (text: string): string => text.replace(SIGNS_G, "")
