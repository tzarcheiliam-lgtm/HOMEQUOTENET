/** Pure texting rules: opt-out detection, message hygiene, the opening message. No I/O. */

const STOP_WORDS = new Set(['stop', 'stopall', 'stop all', 'unsubscribe', 'cancel', 'end', 'quit', 'optout', 'opt out', 'remove me', 'do not text', "don't text", 'dont text', 'leave me alone']);
const HELP_WORDS = new Set(['help', 'info']);

const clean = (s: string) => s.toLowerCase().replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** True when the whole message is an opt-out keyword (carrier-standard), or plainly asks not to be texted. */
export function isOptOut(body: string): boolean {
  const t = clean(body);
  if (!t) return false;
  if (STOP_WORDS.has(t)) return true;
  return /\b(stop (texting|messaging|contacting) me|do not (text|contact) me|don'?t (text|contact) me|take me off|remove me from)\b/.test(t);
}
export const isHelp = (body: string) => HELP_WORDS.has(clean(body));

const URL_RE = /\b(?:https?:\/\/|www\.)\S+/gi;

/** What actually gets sent: no links, no line-break walls, hard length cap. */
export function finalizeOutbound(text: string, max = 320): string {
  let t = text.replace(URL_RE, '').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
  if (t.length > max) {
    const cut = t.slice(0, max);
    const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
    t = stop > max * 0.5 ? cut.slice(0, stop + 1) : `${cut.trimEnd()}…`;
  }
  return t;
}

export const SENDER_HOUSE = 'HomeQuote';

/**
 * No person's name to sign with: "it's {texter} with Pool Masters" reads "it's Pool Masters" (the {texter} fill-in then
 * falls back to the company name), so turning the name off never leaves "Pool Masters with Pool Masters".
 */
/** The person's name to sign with, or null when there is none or the company name already has it ("Liam at HomeQuote"). */
export function signingTexter(texter: string | null | undefined, company: string | null | undefined): string | null {
  const t = texter?.trim();
  if (!t) return null;
  const esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}])${esc}([^\\p{L}]|$)`, 'iu').test(company ?? '') ? null : t;
}

export function withoutTexter(template: string, texter: string | null | undefined): string {
  if (texter?.trim()) return template;
  return template.replace(/\{texter\} (with|from) (?=\{(host|sender|brand|business)\})/g, '');
}

/** The first text's wording. {first_name}, {texter} (the person texting), {sender} and {project} are filled in per lead. */
export const DEFAULT_OPENING_TEMPLATE =
  "Hey {first_name}, it's {texter} with {sender}. Saw your {project} request come in. Easier to hop on a quick call, or just knock it out here over text?";
export const OPENING_PLACEHOLDERS = ['{first_name}', '{texter}', '{sender}', '{project}'] as const;
export const MAX_OPENING_TEMPLATE = 300;

/** Why an opening template can't be used, or null when it can. It must say who is texting. */
export function openingTemplateProblem(template: string): string | null {
  const t = template.trim();
  if (!t) return null;
  if (t.length > MAX_OPENING_TEMPLATE) return `Keep the opening text under ${MAX_OPENING_TEMPLATE} characters.`;
  if (!t.includes('{sender}')) return 'The opening text must include {sender} so people know who is texting them.';
  const unknown = (t.match(/\{[^}]*\}/g) ?? []).filter((x) => !(OPENING_PLACEHOLDERS as readonly string[]).includes(x));
  if (unknown.length) return `Unknown placeholder ${unknown[0]}. Use ${OPENING_PLACEHOLDERS.join(', ')}.`;
  return null;
}

/** Fills a template for one lead. Missing first name reads "there"; missing project reads "project". */
export function renderOpening(template: string | null | undefined, input: { firstName?: string | null; senderName: string; project?: string | null; texterName?: string | null }): string {
  const t = template?.trim() && !openingTemplateProblem(template) ? template.trim() : DEFAULT_OPENING_TEMPLATE;
  const texter = signingTexter(input.texterName, input.senderName);
  const out = withoutTexter(t, texter)
    .replaceAll('{first_name}', input.firstName?.trim() || 'there')
    .replaceAll('{texter}', texter || input.senderName)
    .replaceAll('{sender}', input.senderName)
    .replaceAll('{project}', input.project?.trim() || 'project');
  return finalizeOutbound(out, 400);
}

/** The first text. Deterministic (not AI). Consent and STOP language are on the form, so it stays short and casual; STOP replies are still honored. */
export function openingMessage(input: { firstName?: string | null; senderName: string; project?: string | null; template?: string | null; texterName?: string | null }): string {
  return renderOpening(input.template, input);
}

export const optOutConfirmation = (senderName: string) => `You're unsubscribed from ${senderName} texts and won't get any more. Reply START if that was a mistake.`;
export const helpReply = (senderName: string) => `${senderName}: we're following up on your home project request. Reply STOP to stop texts, or just tell us what you need.`;

export const isStart = (body: string) => clean(body) === 'start' || clean(body) === 'unstop';

/** Project label for the opening text from the funnel's industry ("Bathroom remodeling" -> "bathroom remodel"). */
export function projectLabel(industry: string | null | undefined): string | null {
  const t = (industry ?? '').trim().toLowerCase();
  if (!t) return null;
  return t.replace(/remodeling$/, 'remodel').replace(/\s+/g, ' ');
}

/** "kitchen remodel" / "bathroom remodel" when an Instant Form answer mentions one; null otherwise. */
export function metaProject(answers: Record<string, string>): string | null {
  const text = Object.entries(answers).map(([k, v]) => `${k} ${v}`).join(' ').toLowerCase();
  return /kitchen/.test(text) ? 'kitchen remodel' : /bath/.test(text) ? 'bathroom remodel' : null;
}
