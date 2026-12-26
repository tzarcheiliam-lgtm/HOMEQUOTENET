/**
 * Guardrails for follow-up texts the AI writes (lib/sms/followup-writer.ts). Pure, so it is tested on its own.
 * Anything that fails a check is never sent: the caller sends the fixed line instead.
 */
import { finalizeOutbound } from './rules';

export const MAX_FOLLOWUP_CHARS = 280;

export interface FollowUpCheck {
  /** The open-time labels the writer was given ("Tue, Nov 3 at 9:00 AM"). Empty: it may not mention any day or time. */
  times: string[];
  /** Our earlier texts in this conversation: a follow-up must not repeat one. */
  previous: string[];
}

const LINK = /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|us|ly|app)\b/i;
const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
const PHONE = /(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}|\b\d{3}[\s.-]\d{4}\b/;
/** Money, prices and promises: the team covers numbers at the estimate, and nothing is guaranteed by text. */
const MONEY = /\$|\b\d+(\.\d+)?\s?k\b|\b(dollars?|bucks|price[sd]?|pricing|costs?|cheap(est)?|discounts?|deals?|coupons?|promo|financing|finance|payments?|budget|guarantee[sd]?|warrant(y|ies)|promise[sd]?|%\s?off|percent off)\b/i;
/** Never claims to be a person or not a bot, and never brings the subject up on its own. */
const PERSON_CLAIM = /\b(real|actual) (person|human)\b|\bnot an? (bot|robot|ai|machine)\b|\b(i'?m|i am|this is) (a )?(human|person)\b|\b(bot|robot|chatbot|automated|a\.?i\.?)\b/i;
/** The system adds the opt-out line itself; a model writing its own could get it wrong. */
const OPT_OUT = /\b(stop|unsubscribe|opt[\s-]?out)\b/i;
/** Pressure and scare tactics have no place in a follow-up. */
const PRESSURE = /\b(last chance|act now|hurry|limited time|expir(es|ing)|only \d+ (spots?|slots?) left|final notice|urgent)\b/i;
const TEMPLATE_LEFTOVER = /[{}<>[\]]/;

const TIME = /\b(\d{1,2})(?::(\d{2}))?\s?([ap])\.?\s?m\.?(?![a-z])/gi;
const MONTH_DAY = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(st|nd|rd|th)?\b/gi;
const WEEKDAY = /\b(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(day|s|nesday|rsday|urday|sday)?\b/gi;
const RELATIVE_DAY = /\b(today|tonight|tomorrow|this (morning|afternoon|evening|week|weekend)|next (week|weekend|month)|in (a|an|\d+) (days?|hours?))\b/i;

const normTime = (h: string, m: string | undefined, ap: string) => `${Number(h)}:${m ?? '00'}${ap.toLowerCase()}`;
const normDay = (mon: string, d: string) => `${mon.slice(0, 3).toLowerCase()} ${Number(d)}`;
const weekday3 = (w: string) => w.slice(0, 3).toLowerCase();

/** What days and times the given labels allow ("Tue, Nov 3 at 9:00 AM" allows tue, nov 3 and 9:00am). */
function allowed(times: string[]) {
  const t = new Set<string>(), d = new Set<string>(), w = new Set<string>();
  for (const label of times) {
    for (const m of label.matchAll(TIME)) t.add(normTime(m[1], m[2], m[3]));
    for (const m of label.matchAll(MONTH_DAY)) d.add(normDay(m[1], m[2]));
    for (const m of label.matchAll(WEEKDAY)) w.add(weekday3(m[1]));
  }
  return { t, d, w };
}

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Why this AI-written follow-up can't be sent, or null when it can. */
export function followUpProblem(text: string, c: FollowUpCheck): string | null {
  const v = text.trim();
  if (!v) return 'empty';
  if (v.length > MAX_FOLLOWUP_CHARS) return 'too long';
  if (TEMPLATE_LEFTOVER.test(v)) return 'template or markup characters';
  if (LINK.test(v) || EMAIL.test(v)) return 'a link or email address';
  if (PHONE.test(v)) return 'a phone number';
  if (MONEY.test(v)) return 'money, prices or promises';
  if (PERSON_CLAIM.test(v)) return 'talks about being a person or a bot';
  if (OPT_OUT.test(v)) return 'writes its own opt-out line';
  if (PRESSURE.test(v)) return 'pressure language';
  if (RELATIVE_DAY.test(v)) return 'a relative day ("tomorrow") instead of an offered time';
  const ok = allowed(c.times);
  for (const m of v.matchAll(TIME)) if (!ok.t.has(normTime(m[1], m[2], m[3]))) return `a time that was not offered (${m[0]})`;
  for (const m of v.matchAll(MONTH_DAY)) if (!ok.d.has(normDay(m[1], m[2]))) return `a date that was not offered (${m[0]})`;
  for (const m of v.matchAll(WEEKDAY)) if (!ok.w.has(weekday3(m[1]))) return `a day that was not offered (${m[0]})`;
  const s = squash(v);
  for (const p of c.previous) {
    const q = squash(p);
    if (q && (q === s || (s.length > 40 && q.startsWith(s.slice(0, 40))))) return 'repeats an earlier text';
  }
  return null;
}

/** The AI's text, cleaned (links stripped, whitespace, length) and checked; null when it must not be sent. */
export function acceptFollowUp(text: string | null | undefined, c: FollowUpCheck): string | null {
  if (!text) return null;
  const cleaned = finalizeOutbound(text.trim().replace(/^["'“]+|["'”]+$/g, '').replace(/\s+/g, ' ').trim(), 1000);
  return followUpProblem(cleaned, c) ? null : cleaned;
}
