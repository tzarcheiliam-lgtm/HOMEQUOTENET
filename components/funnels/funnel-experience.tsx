'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ClipboardList, UserPlus, LockKeyhole, MapPin, ShieldCheck, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { DEFAULT_PLACEHOLDERS, MAX_ANSWER_LENGTH, calendlyEmbedUrl, consentText, contactSchema, hasCalendarStep, isRequired, isTextQuestion, resolveStep, serviceAreaValid, usesNativeCalendar, validateAnswer, visibleQuestions, type FunnelConfig, type Session } from '@/lib/funnels/schema';
import { previewAdvance, previewAnswersForStep } from '@/lib/funnels/builder';
import { trackFunnel } from '@/lib/funnels/tracking';
import { buildContactVCard, vcardFileName } from '@/lib/funnels/vcard';
import { BookingFlow } from '@/components/booking/booking-flow';

const STATE_NAMES: Record<string, string> = { CA: 'California' };

/** Downloads (iOS/Android open it straight into Contacts) the business's vCard. */
function saveToContacts(config: FunnelConfig) {
  const vcard = buildContactVCard(config);
  if (!vcard) return;
  const url = URL.createObjectURL(new Blob([vcard], { type: 'text/vcard;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = vcardFileName(config.clientName);
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * `previewMode` (used only by the funnel builder's live preview, never the
 * public /estimate route) skips the network entirely: no session is created,
 * no lead is ever saved. Step navigation is simulated locally with
 * `previewAdvance`, the same rules the real PATCH endpoint enforces.
 * `jumpToStep` lets the builder's step list open any step directly, bypassing
 * the "answer earlier questions first" gate that a real visitor faces.
 */
export function FunnelExperience({ slug, initialConfig, demo, previewMode, jumpToStep }: { slug: string; initialConfig: FunnelConfig; demo: boolean; previewMode?: boolean; jumpToStep?: string }) {
  const [config, setConfig] = useState(initialConfig);
  const [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [wideLogo, setWideLogo] = useState(false);
  const [zip, setZip] = useState('');
  const [checking, setChecking] = useState(true);
  const [tracking, setTracking] = useState(false);
  const initialized = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const endpoint = `/api/funnels/${slug}/session`;
  // Live edits (headline/options/branding text) show immediately; the visitor's
  // place in the funnel is untouched so typing never jumps the preview back to step 1.
  useEffect(() => { if (previewMode) setConfig(initialConfig); }, [previewMode, initialConfig]);

  const start = useCallback(async () => {
    if (previewMode) {
      setSession({ id: 'preview', answers: {}, current_step: config.questions[0].id, version: 0, qualified: null, contact_submitted_at: null, booked_at: null, attribution: {}, service_area_valid: null });
      return;
    }
    setError(''); setBusy(true);
    try {
      const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        url: location.href, referrer: document.referrer, device: innerWidth < 768 ? 'mobile' : innerWidth < 1024 ? 'tablet' : 'desktop',
      }) });
      const data = await res.json(); if (!res.ok) throw new Error(data.error);
      setConfig(data.config); setSession(data.session);
    } catch (e) { setError(e instanceof Error ? e.message : 'Please try again.'); }
    finally { setBusy(false); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint, previewMode]);
  useEffect(() => { if (!initialized.current) { initialized.current = true; void start(); } }, [start]);
  useEffect(() => {
    if (!previewMode || !jumpToStep || !session) return;
    // Preview the happy path: qualified from 'qualification' on; a real visitor
    // only ever reaches 'calendar'/'thanks' after contact_submitted_at is set.
    const qualifiedFrom = ['qualification', 'contact', 'calendar', 'thanks'].includes(jumpToStep);
    const submitted = ['calendar', 'thanks'].includes(jumpToStep);
    setSession(s => s && { ...s, current_step: jumpToStep, answers: previewAnswersForStep(config, jumpToStep), qualified: qualifiedFrom ? true : s.qualified, booked_at: null, contact_submitted_at: submitted ? new Date().toISOString() : null });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewMode, jumpToStep]);

  const save = useCallback(async (body: Record<string, unknown>) => {
    if (!session || busy) return;
    if (previewMode) {
      setError('');
      if ('contact' in body) {
        const nextStep = session.qualified && hasCalendarStep(config) ? 'calendar' : 'thanks';
        setSession({ ...session, contact_submitted_at: new Date().toISOString(), current_step: nextStep });
        return;
      }
      if ('simulateBooking' in body) { setSession({ ...session, booked_at: new Date().toISOString() }); return; }
      if ('calendarViewed' in body || 'calendlyBooking' in body) return;
      const result = previewAdvance(config, { answers: session.answers, step: session.current_step, qualified: session.qualified }, body as { answer?: { question: string; value: string } } | { step: string });
      if ('error' in result) { setError(result.error); return; }
      setSession({ ...session, answers: result.answers, current_step: result.step, qualified: result.qualified, version: session.version + 1 });
      return;
    }
    setBusy(true); setError('');
    try {
      const res = await fetch(endpoint, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, ...('contact' in body || 'calendlyBooking' in body ? { measurement: tracking } : {}), version: session.version }) });
      const data = await res.json(); if (!res.ok) throw new Error(data.error);
      setSession(data.session);
    } catch (e) { setError(e instanceof Error ? e.message : 'Please try again.'); }
    finally { setBusy(false); }
  }, [session, busy, endpoint, previewMode, config, tracking]);

  const savedStep = session?.current_step ?? config.questions[0].id;
  // Never render a step that names a hidden or missing question (that would be a blank screen).
  const step = resolveStep(config, session?.answers ?? {}, savedStep);
  const questions = visibleQuestions(config, session?.answers ?? {});
  const index = questions.findIndex(q => q.id === step);
  const question = questions[index];
  const calendarStep = hasCalendarStep(config);
  // HomeQuote's own calendar: the booking flow renders in the page (no embed, no polling).
  const native = usesNativeCalendar(config);
  const total = questions.length + 2 + (calendarStep ? 1 : 0);
  const current = index >= 0 ? index + 1 : step === 'qualification' ? questions.length + 1 : step === 'contact' ? questions.length + 2 : total;
  // Repair a saved step that no longer matches a visible question, so the next click works too.
  useEffect(() => {
    if (session && !busy && savedStep !== step && !jumpToStep) void save({ step });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.current_step, step]);
  useEffect(() => {
    setZip(session?.answers[step] ?? '');
    heading.current?.focus({ preventScroll: true });
    if (step === 'qualification') { setChecking(true); const timer = setTimeout(() => setChecking(false), 700); return () => clearTimeout(timer); }
  // Focus only when the screen changes; never disrupt typing.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  useEffect(() => {
    if (!session?.id) return;
    const optOut = config.trackingPixels.consentMode === 'opt_out';
    try {
      const saved = localStorage.getItem(`hqn-measurement:${session.id}`);
      setTracking(saved === 'yes' || (optOut && saved !== 'no'));
    } catch { setTracking(optOut); /* Storage blocked: fall back to the funnel's default. */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.id]);
  useEffect(() => {
    if (!session || !tracking || demo || previewMode) return;
    trackFunnel(session.id, slug, 'PageView', config.trackingPixels.metaPixelId, config.industry);
    trackFunnel(session.id, slug, 'ViewContent', config.trackingPixels.metaPixelId, config.industry);
    // Never a Meta "Lead" for a submission that failed this funnel's (optional) hard
    // service-area gate — null/undefined means the gate doesn't apply to this funnel.
    if (session.contact_submitted_at && session.service_area_valid !== false) trackFunnel(session.id, slug, 'Lead', config.trackingPixels.metaPixelId, config.industry);
    if (session.booked_at) trackFunnel(session.id, slug, 'Schedule', config.trackingPixels.metaPixelId, config.industry);
  }, [session, tracking, config, slug, demo, previewMode]);
  useEffect(() => {
    if (previewMode || !session?.contact_submitted_at || !calendarStep || step !== 'calendar') return;
    void fetch(endpoint, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: session.version, calendarViewed: true }) });
    // The external calendars confirm a booking on their own side; the native flow reports it (onBooked).
    if (native) return;
    const timer = setInterval(async () => {
      try { const res = await fetch(endpoint); if (res.ok) { const data = await res.json(); setSession(data.session); } } catch { /* A later poll retries. */ }
    }, 10000);
    return () => clearInterval(timer);
  }, [previewMode, session?.contact_submitted_at, session?.version, calendarStep, native, step, endpoint]);

  // Calendly reports a completed booking to the embedding page via postMessage.
  // Only messages from calendly.com are accepted; the server re-checks the session.
  // Preview never loads real calendly.com, so there is nothing to listen for.
  const calendly = config.calendarProvider === 'calendly';
  useEffect(() => {
    if (previewMode || !calendly || step !== 'calendar' || !session?.contact_submitted_at || session.booked_at) return;
    function onMessage(event: MessageEvent) {
      if (event.origin !== 'https://calendly.com' || event.data?.event !== 'calendly.event_scheduled') return;
      const eventUri = event.data.payload?.event?.uri; const inviteeUri = event.data.payload?.invitee?.uri;
      if (typeof eventUri === 'string' && typeof inviteeUri === 'string') void save({ calendlyBooking: { eventUri, inviteeUri } });
    }
    addEventListener('message', onMessage);
    return () => removeEventListener('message', onMessage);
  }, [previewMode, calendly, step, session?.contact_submitted_at, session?.booked_at, save]);
  // Keep the first prefill so later polls never change the iframe src (which would reload it).
  const prefill = useRef<Session['prefill']>(undefined);
  if (session?.prefill && !prefill.current) prefill.current = session.prefill;
  const calendlySrc = useMemo(() => calendly && config.calendarUrl && session && step === 'calendar'
    ? calendlyEmbedUrl(config.calendarUrl, location.hostname, prefill.current, session.attribution) : null,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [calendly, config.calendarUrl, session?.id, step]);

  function back() {
    const previous = index > 0 ? questions[index - 1].id : step === 'contact' || step === 'qualification' ? questions.at(-1)!.id : null;
    if (previous) void save({ step: previous });
  }
  function submitContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const contact = contactSchema.safeParse({ firstName: form.get('firstName'), lastName: form.get('lastName'), phone: form.get('phone'), email: form.get('email'), consent: form.get('consent') === 'on', website: form.get('website') });
    if (!contact.success) { setError(contact.error.issues[0].message); return; }
    // Read Meta's own cookies at submit time (set by fbevents.js once the visitor opted in);
    // used server-side only, to match the browser Lead event for Conversions API dedup.
    const cookie = (name: string) => document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))?.[1];
    const meta = tracking ? { fbp: cookie('_fbp'), fbc: cookie('_fbc') } : undefined;
    void save({ contact: contact.data, ...(meta && (meta.fbp || meta.fbc) ? { meta } : {}) });
  }
  // A call booked on the HomeQuote calendar stays on the calendar step, which shows it (time, add to calendar, change link).
  const nativeBooked = native && step === 'calendar' && !!session?.booked_at;
  const done = (!!session?.booked_at && !nativeBooked) || step === 'thanks';
  // Purely a copy decision (which reviewMessage to show); the real enforcement is
  // server-side in qualify()/serviceAreaValid() — see lib/funnels/schema.ts.
  const zipQuestionId = config.questions.find(q => q.type === 'zip')?.id;
  // Defensive: a config snapshot from an older cached response may predate this field.
  const strictStates = config.serviceArea.strictStates ?? [];
  const outOfServiceArea = !!strictStates.length && !!zipQuestionId && !!session?.answers[zipQuestionId]
    && !serviceAreaValid(config, session.answers[zipQuestionId]);
  const title = done ? session?.booked_at ? 'You’re on the calendar.' : config.thankYouPage.headline
    : nativeBooked ? 'You’re on the calendar.'
    : step === 'calendar' ? config.calendarHeadline ?? (native ? 'Book your free call' : 'Choose a time for your free estimate')
    : step === 'qualification' ? checking ? 'Checking availability in your area…' : session?.qualified ? config.qualifiedMessage : outOfServiceArea ? 'Outside our current service area' : config.reviewMessage
    : step === 'contact' ? 'Who should we reach out to?' : question?.headline;
  const calendarUrl = config.calendarUrl ? new URL(config.calendarUrl) : null;
  if (calendarUrl && session && !calendly) calendarUrl.searchParams.set('hqn_session_id', session.id);
  const vcard = buildContactVCard(config);

  // Funnels still carrying the pre-rebrand default colours render in the HomeQuote brand blue/navy; custom colours are respected.
  const primaryColor = config.primaryColor.toLowerCase() === '#196dcc' ? '#0038B8' : config.primaryColor;
  const secondaryColor = config.secondaryColor.toLowerCase() === '#042247' ? '#0A1B3D' : config.secondaryColor;

  return <main className="hqn-funnel" style={{ '--funnel-primary': primaryColor, '--funnel-secondary': secondaryColor } as CSSProperties}>
    <div className="funnel-shell">
      <header className="funnel-header">
        <div className="funnel-brand">{config.clientLogo && <Image src={config.clientLogo} alt="" width={44} height={44} unoptimized className={config.logoIncludesName ? 'funnel-logo-wordmark' : wideLogo ? 'funnel-logo-wide' : undefined} onLoad={e => setWideLogo(e.currentTarget.naturalWidth > e.currentTarget.naturalHeight * 1.3)} />}{config.logoIncludesName && config.clientLogo ? <span className="sr-only">{config.clientName}</span> : <span>{config.clientName}<small>YOUR NEXT HOME PROJECT</small></span>}</div>
        <span className="funnel-secure"><LockKeyhole size={14} /> Private & secure</span>
      </header>
      {demo && !previewMode && <div className="funnel-demo">Interactive demo · No contractor is contacted and no appointment is booked.</div>}
      {previewMode && <div className="funnel-demo">Live preview · Nothing here is saved.</div>}
      <div className="funnel-progress-copy"><span>{config.industry}</span><span>{done || nativeBooked ? 'Complete' : `${current} of ${total}`}</span></div>
      <div className="funnel-progress" role="progressbar" aria-label="Your progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done || nativeBooked ? total : current}><span style={{ width: `${(done || nativeBooked ? 1 : current / total) * 100}%` }} /></div>
      <div className="funnel-toolbar">{session && !session.contact_submitted_at && (index > 0 || ['qualification', 'contact'].includes(step))
        ? <button onClick={back} disabled={busy} className="funnel-back"><ArrowLeft size={17} /> Back</button> : <span />}
        <span>About a minute. Built around you.</span></div>
      <section className="funnel-screen" key={step} aria-busy={busy}>
        <div className="funnel-eyebrow">{done || nativeBooked ? <CheckCircle2 size={19} /> : step === 'qualification' ? <Sparkles size={19} /> : <ClipboardList size={19} />}<span>{done || nativeBooked ? 'THANK YOU' : 'A LITTLE ABOUT YOUR PROJECT'}</span></div>
        <h1 ref={heading} tabIndex={-1}>{title}</h1>
        {question?.description && <p className="funnel-description">{question.description}</p>}
        {!session && <p className="funnel-description" role="status">{busy ? 'Getting things ready…' : 'Let’s get started.'}</p>}
        {question?.type === 'choice' && <div className="funnel-answers">{question.options.map((option, i) => <button className={option.featured ? 'funnel-answer funnel-answer-featured' : 'funnel-answer'} key={option.value}
          disabled={!session || busy} aria-pressed={session?.answers[question.id] === option.value} onClick={() => void save({ answer: { question: question.id, value: option.value } })}>
          <span className="funnel-answer-number">{session?.answers[question.id] === option.value ? <Check size={17} /> : String(i + 1).padStart(2, '0')}</span>
          <span>{option.label}{option.detail && <small>{option.detail}</small>}</span>{option.featured && <span className="funnel-featured-tag">Popular</span>}<ArrowRight size={18} className="funnel-arrow" />
        </button>)}</div>}
        {question?.type === 'zip' && <form className="funnel-form" onSubmit={e => { e.preventDefault(); void save({ answer: { question: question.id, value: zip } }); }}>
          <Label htmlFor="project-zip">Project ZIP code</Label><div className="funnel-zip"><MapPin size={21} /><Input id="project-zip" name="zip" autoComplete="postal-code" inputMode="numeric" pattern="[0-9]{5}" maxLength={5} required value={zip} onChange={e => { setZip(e.target.value.replace(/\D/g, '')); setError(''); }} placeholder="e.g. 91301" /></div>
          <Button className="funnel-primary" type="submit" disabled={busy || !session}>Check my project <ArrowRight size={18} /></Button>
        </form>}
        {question && isTextQuestion(question) && <form className="funnel-form" noValidate onSubmit={e => {
          e.preventDefault();
          const checked = validateAnswer(question, zip);
          if (!checked.ok) { setError(checked.error); return; }
          void save({ answer: { question: question.id, value: checked.value } });
        }}>
          <Label htmlFor="funnel-answer" className="sr-only">{question.headline}{isRequired(question) ? '' : ' (optional)'}</Label>
          {question.type === 'long_text'
            ? <Textarea id="funnel-answer" name="answer" rows={5} maxLength={MAX_ANSWER_LENGTH} value={zip} placeholder={question.placeholder ?? DEFAULT_PLACEHOLDERS.long_text} aria-invalid={!!error} onChange={e => { setZip(e.target.value); setError(''); }} />
            : <Input id="funnel-answer" name={question.type === 'address' ? 'address' : 'answer'} aria-invalid={!!error} value={zip} onChange={e => { setZip(e.target.value); setError(''); }}
              placeholder={question.placeholder ?? DEFAULT_PLACEHOLDERS[question.type]}
              type={question.type === 'email' ? 'email' : question.type === 'phone' ? 'tel' : 'text'}
              inputMode={question.type === 'email' ? 'email' : question.type === 'phone' ? 'tel' : question.type === 'number' ? 'decimal' : undefined}
              autoComplete={question.type === 'address' ? 'street-address' : question.type === 'email' ? 'email' : question.type === 'phone' ? 'tel' : 'off'}
              autoCapitalize={question.type === 'email' ? 'none' : question.type === 'address' ? 'words' : undefined}
              enterKeyHint="next" maxLength={question.type === 'address' ? 300 : question.type === 'email' ? 254 : 200} />}
          {!isRequired(question) && <p className="funnel-optional">Optional — leave blank to skip.</p>}
          <Button className="funnel-primary" type="submit" disabled={busy || !session}>Continue <ArrowRight size={18} /></Button>
        </form>}
        {step === 'qualification' && <div className="funnel-result">
          {checking ? <div className="funnel-checking" role="status"><span /> Reviewing your answers and {config.serviceArea.label}</div> : <>
            <p>{session?.qualified ? 'Share your details so we can help you take the next step. Availability will be confirmed by the team.'
              : outOfServiceArea ? `It looks like this project is outside our current service area. We’re currently serving projects in ${strictStates.map(s => STATE_NAMES[s] ?? s).join(', ')}.`
              : 'Your project needs a personal review before we can confirm a fit.'}</p>
            {(session?.qualified || config.unqualifiedAction === 'review') && <Button className="funnel-primary" disabled={busy} onClick={() => void save({ step: 'contact' })}>Continue <ArrowRight size={18} /></Button>}
            {!session?.qualified && config.unqualifiedAction === 'stop' && <p>We’re unable to offer an estimate for these details right now. You can go back to correct an answer.</p>}
          </>}
        </div>}
        {step === 'contact' && <form className="funnel-form" onSubmit={submitContact} onChange={() => setError('')}>
          <p className="funnel-description">Your project, your pace. Let’s talk about what’s possible.</p>
          <div className="funnel-name-row"><div><Label htmlFor="firstName">First name</Label><Input id="firstName" name="firstName" autoComplete="given-name" maxLength={80} required /></div>
          <div><Label htmlFor="lastName">Last name</Label><Input id="lastName" name="lastName" autoComplete="family-name" maxLength={80} required /></div></div>
          <div><Label htmlFor="phone">Phone number</Label><Input id="phone" name="phone" type="tel" autoComplete="tel" placeholder="(555) 123-4567" required /></div>
          <div><Label htmlFor="email">Email address</Label><Input id="email" name="email" type="email" autoComplete="email" maxLength={254} required /></div>
          <div className="funnel-honeypot" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
          <label className="funnel-consent"><input type="checkbox" name="consent" required /><span>{consentText(config)} <a href="/privacy" target="_blank" rel="noreferrer">Privacy policy</a> · <a href="/terms" target="_blank" rel="noreferrer">Terms</a></span></label>
          <Button type="submit" className="funnel-primary" disabled={busy}>{busy ? 'Saving your request…' : demo ? 'Preview the next step' : session?.qualified && calendarStep ? native ? 'Pick a time for my call' : 'Choose my estimate time' : 'Request my free estimate'}<ArrowRight size={18} /></Button>
        </form>}
        {step === 'calendar' && !done && native && previewMode && <div className="funnel-calendar">
          <p className="funnel-description">Your request is saved. Pick a time for a quick call with the team.</p>
          <div className="funnel-preview-calendar">The HomeQuote calendar shows open times here for a real visitor{session?.booked_at ? ' (preview: booked)' : ''}.</div>
          {!session?.booked_at && <Button className="funnel-primary" onClick={() => void save({ simulateBooking: true })}>Preview: simulate a booking</Button>}
        </div>}
        {step === 'calendar' && !done && native && !previewMode && <div className="funnel-calendar funnel-calendar-native" data-funnel-native-calendar="">
          {demo ? <p className="funnel-description">In a published funnel, open times from the calendar show here. Nothing is booked in the demo.</p>
            : session?.bookingTicket ? <BookingFlow grant={session.bookingTicket} heading={null} headingLevel={2}
              intro={session.booked_at ? null : 'Your request is saved. Pick a time for a quick {minutes}-minute call with {host}.'}
              onBooked={() => setSession(s => s && { ...s, booked_at: s.booked_at ?? new Date().toISOString() })} />
            : <p className="funnel-description">Your request is saved. Online booking isn’t available right now, so the team will call you to set up a time.</p>}
          {nativeBooked && vcard && <><p>Save our number so you recognise us when we call.</p><Button className="funnel-primary" type="button" onClick={() => saveToContacts(config)}><UserPlus size={18} /> Save {config.clientName} to my contacts</Button></>}
        </div>}
        {step === 'calendar' && !done && !native && calendarUrl && previewMode && <div className="funnel-calendar">
          <p className="funnel-description">{calendly ? 'Your request is saved. Pick the day and time that works for you.' : 'Pick the day and time that works for you.'}</p>
          <div className="funnel-preview-calendar">{calendly ? 'Calendly' : 'GHL'} calendar embeds here for a real visitor.<br />{calendarUrl.toString()}</div>
          <Button className="funnel-primary" onClick={() => void save({ simulateBooking: true })}>Preview: simulate a booking</Button>
          <p>Booking confirmation will appear here after the calendar confirms your appointment. If no times work, the team has your request and can follow up.</p>
        </div>}
        {step === 'calendar' && !done && !native && calendarUrl && !previewMode && <div className="funnel-calendar">
          <p className="funnel-description">{calendly ? 'Your request is saved. Pick the day and time that works for you.' : 'Pick the day and time that works for you.'}</p>
          <iframe title={`Book an estimate with ${config.clientName}`} src={calendlySrc ?? calendarUrl.toString()} referrerPolicy="strict-origin-when-cross-origin" allow="payment" />
          <p>Booking confirmation will appear here after the calendar confirms your appointment. If no times work, the team has your request and can follow up.</p>
        </div>}
        {done && <div className="funnel-result"><div className="funnel-success"><CheckCircle2 size={36} /></div><p>{demo ? 'You’ve completed the demo. In a published client funnel, these details reach HomeQuote and the connected CRM.' : session?.booked_at ? 'Your appointment has been confirmed. Please check your calendar confirmation for the details.' : config.thankYouPage.message}</p>
          {vcard && <><p>Save our number so you recognise us when we call about your estimate.</p><Button className="funnel-primary" type="button" onClick={() => saveToContacts(config)}><UserPlus size={18} /> Save {config.clientName} to my contacts</Button></>}</div>}
        {error && <div className="funnel-error" role="alert">{error}{!session && <button onClick={() => void start()} disabled={busy}>Try again</button>}</div>}
        {busy && session && <span className="sr-only" role="status">Saving your progress</span>}
      </section>
      <footer className="funnel-footer"><div><ShieldCheck size={16} /><span>Your details stay with the team helping with your project.</span></div>
        {config.trust.license && <p>License: {config.trust.license}</p>}
        {config.trust.rating && config.trust.reviewCount && <p>{config.trust.rating}/5 Google rating · {config.trust.reviewCount} reviews</p>}
        {config.trust.yearsInBusiness && <p>{config.trust.yearsInBusiness} years in business</p>}
        {config.trust.financing && <p>{config.trust.financing}</p>}{config.trust.warranty && <p>{config.trust.warranty}</p>}
        {config.trust.testimonial && <blockquote>{config.trust.testimonial}</blockquote>}
        {config.trust.projectPhoto && <Image src={config.trust.projectPhoto} alt="Contractor project" width={480} height={280} unoptimized className="funnel-trust-photo" />}
        <p>Powered by <strong>HomeQuote Network</strong></p>
        {config.trackingPixels.metaPixelId && !demo && <label className="funnel-tracking"><input type="checkbox" checked={tracking} onChange={e => {
          setTracking(e.target.checked);
          try { if (session) localStorage.setItem(`hqn-measurement:${session.id}`, e.target.checked ? 'yes' : 'no'); } catch { /* Optional storage. */ }
        }} /> Allow optional advertising measurement</label>}
      </footer>
    </div>
  </main>;
}
