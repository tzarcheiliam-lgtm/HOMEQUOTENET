#!/usr/bin/env node
/**
 * Generates the photos of Legacy Builders LA's ADU estimator (/estimator/legacy-builders,
 * experience 'funnel'). Reproducible record of how every file in
 * public/estimator/legacy-builders/ was made (same method as scripts/generate-adu-funnel-photos.mjs).
 *
 * Look: Buildoly's renders (eye-level, a bright new ADU across the middle of a landscaped
 * backyard, soft daylight), in Legacy Builders' own style taken from their real ADU at 4857
 * Lincoln Ave (Highland Park): a gabled single-story backyard home, vaulted ceilings, shaker
 * cabinets, floating wood shelves, glass pendants, black bath fixtures.
 *
 * Chains (every photo is an edit of the one before it, so the yard, camera and light never change):
 *   ext-1bed-standard (text to image, the master)
 *     -> ext-studio-standard / ext-2bed-standard -> ext-3bed-standard
 *     -> ext-<model>-luxe (an edit of that model's Standard: only the materials change)
 *   kitchen-standard (styled from the real Lincoln Ave kitchen photo)
 *     -> kitchen-luxe -> kitchen-<finish>-upgraded
 *   bedroom-standard / bath-standard (new rooms styled from kitchen-standard) -> -luxe -> options
 *
 * Inputs to an edit are passed as URLs: the result URL kie.ai returned for the source job
 * (results.json), or a public Google Drive download URL for a real Legacy Builders photo.
 * No file upload is needed. These are AI-generated example designs: the page labels them so.
 *
 * Usage
 *   node scripts/generate-legacy-builders-adu-photos.mjs credits
 *   node scripts/generate-legacy-builders-adu-photos.mjs generate [key ...] [--force]
 *   node scripts/generate-legacy-builders-adu-photos.mjs export [key ...]
 *   node scripts/generate-legacy-builders-adu-photos.mjs sheet
 *   KIE_API_KEY (or KIE_KEY_FILE) is read at run time and never printed.
 *
 * Env
 *   LB_RAW_DIR   raw downloads + results.json (default <os tmpdir>/legacy-builders-adu/raw).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const RAW_DIR = process.env.LB_RAW_DIR || path.join(tmpdir(), 'legacy-builders-adu', 'raw');
const OUT = path.join(ROOT, 'public', 'estimator', 'legacy-builders');
/** The floor plans are shared with HomeQuote's own ADU funnel (/estimator/adu), so they go to its folder. */
const PLAN_OUT = path.join(ROOT, 'public', 'estimator', 'adu', 'funnel');
const outDir = (key) => (key.startsWith('plan-') ? PLAN_OUT : OUT);
const API = 'https://api.kie.ai';
const MODEL = process.env.KIE_MODEL || 'nano-banana-pro';
const RESULTS = path.join(RAW_DIR, 'results.json');

/** Real Legacy Builders photos (Marty's Drive, shared by link), used only as style references. */
const DRIVE = (id) => `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`;
const REAL = {
  // 4857 Lincoln Ave back unit: sage shaker kitchen, vaulted ceiling, floating oak shelves, glass pendants.
  kitchen: DRIVE('1oJ_pvTqbgOEO-YSmy2VfUXq3OSJ4YCCR'),
};

// ------------------------------------------------------------------ prompts

const YARD =
  'a deep, sunny Los Angeles backyard: a lush green lawn in the foreground, a gently curving light concrete path leading from the bottom of the frame to the ADU, ' +
  'a low drought-tolerant planting bed with lavender and ornamental grasses along the path, a teak outdoor dining table with four chairs on a small gravel patio at the left foreground, ' +
  'a tall horizontal cedar-slat fence behind, a mature olive tree at the right edge and leafy trees beyond the fence, a soft blue sky with a few white clouds';

const CAMERA =
  'Photorealistic architectural visualization in the style of a premium ADU builder\'s website: eye-level camera about 5 feet high, standing on the lawn about 40 feet from the ADU, ' +
  'looking PERFECTLY straight at its long side (frontal, symmetrical, no corner of the side walls visible, the gable ends at the left and right), 28mm lens, ' +
  'the ADU centered and filling the middle 65 percent of the frame width, its base a little below the middle of the frame, lawn and the path below, sky and treetops above, ' +
  'bright late-morning daylight, soft natural shadows, crisp clean detail. No people, no text, no logos, no watermark.';

const STANDARD =
  'STANDARD finish: walls in light warm-white sand-finish stucco, WHITE vinyl windows and a white-framed sliding glass patio door, a natural wood front door, ' +
  'a simple dark charcoal asphalt-SHINGLE gable roof with white fascia, a small concrete landing with two lounge chairs';

const MASTER =
  `A brand-new single-story detached backyard ADU (accessory dwelling unit), a one-bedroom of about 500 square feet: a simple long rectangle about 32 feet wide and 16 feet deep, ` +
  `with a classic front-to-back GABLE roof (ridge running left to right) at a moderate 5/12 pitch with shallow eaves, its long side facing the camera with, from left to right: ` +
  `a wide sliding glass patio door, a natural wood entry door, and a tall window. ${STANDARD}. It stands in ${YARD}. ${CAMERA}`;

const KEEP =
  ' Keep EVERYTHING else exactly the same as the input photo: the same camera position, height, angle and lens, the same lawn, curving path, planting, dining set, fence, olive tree, ' +
  'trees, sky and daylight, the same framing. Photorealistic, no people, no text, no watermark.';

const SAME_STYLE = 'the same walls, windows, doors, trim, roof material and roof pitch as now';

const SIZE = {
  // First tries turned the roof to face the camera and did not shrink the studio: the roof direction and the cut are spelled out.
  studio:
    `Edit the photo: make the ADU a SMALLER studio of about 350 square feet by REMOVING its right part: the tall window at the right and the wall around it are gone, ` +
    `so the building now ends just right of the wood entry door and is only about TWO THIRDS as wide as now; it keeps its left end where it is. ` +
    `The roof keeps EXACTLY the same orientation and look as now (seen from the long side, the ridge running LEFT TO RIGHT, the long dark shingle roof slope facing the camera, NO gable end facing the camera), only shorter. ` +
    `Same height, ${SAME_STYLE}. More lawn and fence now show at the right.`,
  '2bed':
    `Edit the photo: make the ADU a LONGER two-bedroom of about 750 square feet: extend the building to the RIGHT by about 14 feet (and a little to the left), adding ONE more window identical to the tall window on the new wall part. ` +
    `The roof keeps EXACTLY the same orientation and look as now (the ridge running LEFT TO RIGHT, the long dark shingle roof slope facing the camera, NO gable end facing the camera), only longer. ` +
    `Same height, ${SAME_STYLE}.`,
  '3bed':
    `Edit the photo: make the ADU a BIGGER three-bedroom of about 1,000 square feet: keep its current front wall and add a WING at its right end that projects about 12 feet toward the camera, ` +
    `with its own gable roof facing the camera and one more window, so the building is an L shape. ${SAME_STYLE}.`,
};

const LUXE =
  'Change ONLY the materials of the ADU (its size, position, outline, roof shape, pitch and height stay EXACTLY the same, do not move or enlarge it): ' +
  'the LUXE finish: all walls become smooth bright-white stucco, every window frame, the patio door frame and the entry door become matte BLACK (same sizes and positions), ' +
  'and the roof becomes a slim dark charcoal STANDING-SEAM METAL roof with the same shape, pitch and height. Nothing else changes: no new deck, lights, plants or path.';

/** Interiors: the inside of the same ADU, eye level, styled from Legacy Builders' real Lincoln Ave unit. */
const INTERIOR =
  'Photorealistic interior photograph of a brand-new backyard ADU in Los Angeles, eye level, 20mm lens, bright natural daylight, ' +
  'a VAULTED white ceiling following the gable roof with small recessed lights, white walls, calm and lightly styled, clean and premium. No people, no text, no watermark.';

const KITCHEN_STANDARD =
  'The input photo is a real kitchen by the builder: use it as the STYLE reference for the room shape (vaulted ceiling, glass pendant lights, floating wood shelves, shaker cabinets, layout), ' +
  'but show the STANDARD finish: WHITE shaker cabinets, white quartz counters with a short 6-inch quartz backsplash, a stainless range, fridge and dishwasher (simple GE-style package), ' +
  'an undermount sink under a WHITE-framed window, a white-framed sliding glass door at the side, a light grey-oak vinyl plank floor, two simple glass pendant lights. ' + INTERIOR;

const KEEP_ROOM =
  ' Keep EVERYTHING else exactly the same as the input photo: the same room, camera position, angle, lens, vaulted ceiling, walls, light and layout. Photorealistic, no people, no text.';

const TO_LUXE_ROOM = (keep) =>
  'Edit the photo: give this room the LUXE finish: every window frame and door frame becomes matte BLACK, the floor becomes wide warm natural-oak engineered planks, ' +
  `the faucet and cabinet hardware become matte black. ${keep}`;

const KITCHEN_UPGRADE =
  'Edit the photo: upgrade the kitchen: the cabinets become warm natural white-OAK shaker cabinets, the backsplash becomes full-height quartz up to the shelves, ' +
  'and the appliances become a premium package (a professional-style stainless range with a sleek hood, a counter-depth fridge). Same layout and positions.';

const BEDROOM_STANDARD =
  'Using the input photo ONLY as the style reference (it is the kitchen of the same ADU): show the BEDROOM of the same ADU with the same vaulted ceiling, white walls, window frames, floor and light: ' +
  'a queen bed with linen bedding and two nightstands, TWO built-in white shaker wardrobe closets side by side along one wall, a window beside the bed. ';

const BEDROOM_MORE =
  'Edit the photo: there are now THREE built-in wardrobe closets side by side along the same wall instead of two (the wall of closets is wider), same doors, finish and handles. ' +
  'The bed, window and the rest of the room stay the same.';

const BATH_STANDARD =
  'Using the input photo ONLY as the style reference (it is the kitchen of the same ADU): show the BATHROOM of the same ADU with the same ceiling, wall colour, window frames and light: ' +
  'a white alcove bathtub with a shower over it and a clear glass panel, white 3x6 subway tile around the tub, a white shaker single vanity with a quartz top and a rounded-corner mirror, ' +
  'a white toilet, a small window, light grey-oak vinyl plank floor. ';

const BATH_UPGRADE =
  'Edit the photo: upgrade the bathroom: the tub-shower becomes a curbless WALK-IN shower behind a frameless clear glass panel, with large light porcelain tiles on the shower walls and floor, ' +
  'a rain shower head and a built-in niche. Same room, same window, vanity, mirror, toilet and positions.';

/**
 * Step 1 floor plans. The AI-only plans placed furniture at random (owner: "the couch is under the
 * tv? and two bathrooms across from each other?"), so each plan is a render of a hand-made layout
 * sketch (scripts/legacy-builders-plan-sketches.py), shared from Drive so kie.ai can read it.
 */
const SKETCH = {
  studio: DRIVE('1IWgRqfbOCiNiYQXhBEasGfMZW4xdhl8M'),
  '1bed': DRIVE('1urCNo8keshngu_TyoFwJskeZBhpMi4JO'),
  '2bed': DRIVE('1Kn-6ijSfsEt259_2u9UzClDg-Q4jHZXV'),
  '3bed': DRIVE('12XA2jr4gh8qIIYJ8z4iPMc_Atz7-lsn3'),
};

const PLAN_RENDER =
  'The input image is an architect\'s flat colored floor plan diagram of a backyard ADU. Render it as a photorealistic 3D architectural floor plan seen from straight above, ' +
  'the roof removed and the walls cut at waist height. FOLLOW THE DIAGRAM EXACTLY: the same outline and proportions, every wall, room, door opening and window in the same place, ' +
  'and every piece of furniture in the same place, size and orientation: the sofa faces the TV, each bed has its headboard against the same wall with a nightstand on each side, ' +
  'the kitchen counters, sink, cooktop, fridge, island and stools, dining table and chairs, tub, shower, toilet, vanity, closets, washer and dryer exactly where the diagram shows them. ' +
  'Do not add, remove, move, rotate or duplicate anything. Style: crisp thick off-white walls with soft drop shadows, light natural oak plank floors, light grey tile in the bathrooms and laundry, ' +
  'white shaker kitchen cabinets with white quartz, furnished in a calm modern style (beige and sage fabrics, light wood, a few green plants), black-framed windows and glass doors, ' +
  'a small wood deck outside the front sliding door, the whole plan centered on a pure white background with the same white margins as the diagram, soft even daylight. ' +
  'Doors are plain open doorways (no door swing arcs, no arrows). No text, no labels, no dimensions, no people, no watermark. ';

/** What each room is, so a laundry or closet never comes back as an extra bathroom. */
const PLAN_ROOMS = {
  studio:
    'A STUDIO: ONE open room. There is NO wall between the living area, the kitchen and the bed; the ONLY walled room is the small tiled bathroom at the front right ' +
    '(a glass shower in the corner, a toilet and a vanity). Between the kitchen counter and the bed, against the back wall, stands a white built-in WARDROBE with two sliding doors ' +
    '(a piece of furniture, not a room; no machines, no walls around it). The queen bed has its headboard on the right wall with a nightstand each side.',
  '1bed': 'Exactly ONE bathroom: the tiled room at the front right, with a bathtub along the right wall, a toilet and a vanity. One bedroom with a queen bed and a built-in closet.',
  '2bed':
    'Exactly ONE bathroom: the tiled room at the BACK of the hall, with a bathtub along the back wall, a vanity on its left wall and a toilet. ' +
    'The tiled room at the FRONT of the hall is a LAUNDRY room, NOT a bathroom: only a front-load washer and dryer side by side and a tall white storage cabinet; NO toilet, NO sink, NO shower, NO tub. ' +
    'Two bedrooms on the right, each with a queen bed and a built-in closet.',
  '3bed':
    'Exactly TWO bathrooms: the primary bath at the front left inside the primary suite (glass shower in the corner, vanity, toilet) and the hall bath at the back of the right hall (bathtub along the back wall, vanity, toilet). ' +
    'The tiled room at the FRONT of the right hall is a LAUNDRY room, NOT a bathroom: only a front-load washer and dryer side by side; NO toilet, NO sink, NO shower. ' +
    'The room beside the primary bath is a WALK-IN CLOSET with white built-in shelves and hanging rails. Three bedrooms, each with one queen bed.',
};

/** Order matters: a job's source must already exist. `ref` = an external style reference URL. */
const JOBS = [
  // Exteriors (step 2 "Choose your finish." and the landing).
  { key: 'ext-1bed-standard', prompt: MASTER, resolution: '2K' },
  { key: 'ext-studio-standard', from: 'ext-1bed-standard', prompt: SIZE.studio + KEEP, resolution: '2K' },
  { key: 'ext-2bed-standard', from: 'ext-1bed-standard', prompt: SIZE['2bed'] + KEEP, resolution: '2K' },
  { key: 'ext-3bed-standard', from: 'ext-2bed-standard', prompt: SIZE['3bed'] + KEEP, resolution: '2K' },
  { key: 'ext-1bed-luxe', from: 'ext-1bed-standard', prompt: LUXE + KEEP, resolution: '2K' },
  { key: 'ext-studio-luxe', from: 'ext-studio-standard', prompt: LUXE + KEEP, resolution: '2K' },
  { key: 'ext-2bed-luxe', from: 'ext-2bed-standard', prompt: LUXE + KEEP, resolution: '2K' },
  { key: 'ext-3bed-luxe', from: 'ext-3bed-standard', prompt: LUXE + KEEP, resolution: '2K' },
  // Kitchen (step 3).
  { key: 'kitchen-standard', ref: REAL.kitchen, prompt: KITCHEN_STANDARD, resolution: '2K' },
  { key: 'kitchen-luxe', from: 'kitchen-standard', prompt: TO_LUXE_ROOM('Keep the cabinets, counters, shelves and appliances as they are.') + KEEP_ROOM, resolution: '2K' },
  { key: 'kitchen-standard-upgraded', from: 'kitchen-standard', prompt: KITCHEN_UPGRADE + KEEP_ROOM, resolution: '2K' },
  { key: 'kitchen-luxe-upgraded', from: 'kitchen-luxe', prompt: KITCHEN_UPGRADE + KEEP_ROOM, resolution: '2K' },
  // Bathroom (step 4).
  { key: 'bath-standard', from: 'kitchen-standard', prompt: BATH_STANDARD + INTERIOR, resolution: '2K' },
  { key: 'bath-luxe', from: 'bath-standard', prompt: TO_LUXE_ROOM('The small window keeps EXACTLY its size, shape and position. The faucets, shower trim and mirror frame become matte black. Keep the tub, tile, vanity and toilet as they are.') + KEEP_ROOM, resolution: '2K' },
  { key: 'bath-standard-upgraded', from: 'bath-standard', prompt: BATH_UPGRADE + KEEP_ROOM, resolution: '2K' },
  { key: 'bath-luxe-upgraded', from: 'bath-luxe', prompt: BATH_UPGRADE + KEEP_ROOM, resolution: '2K' },
  // Bedroom (step 5, models with a bedroom).
  { key: 'bedroom-standard', from: 'kitchen-standard', prompt: BEDROOM_STANDARD + INTERIOR, resolution: '2K' },
  { key: 'bedroom-luxe', from: 'bedroom-standard', prompt: TO_LUXE_ROOM('Keep the bed, closets and furniture as they are.') + KEEP_ROOM, resolution: '2K' },
  { key: 'bedroom-standard-more', from: 'bedroom-standard', prompt: BEDROOM_MORE + KEEP_ROOM, resolution: '2K' },
  { key: 'bedroom-luxe-more', from: 'bedroom-luxe', prompt: BEDROOM_MORE + KEEP_ROOM, resolution: '2K' },
  // Floor plans (step 1, the models section): renders of the layout sketches.
  { key: 'plan-studio', ref: SKETCH.studio, prompt: PLAN_RENDER + PLAN_ROOMS.studio, resolution: '2K' },
  { key: 'plan-1bed', ref: SKETCH['1bed'], prompt: PLAN_RENDER + PLAN_ROOMS['1bed'], resolution: '2K' },
  { key: 'plan-2bed', ref: SKETCH['2bed'], prompt: PLAN_RENDER + PLAN_ROOMS['2bed'], resolution: '2K' },
  { key: 'plan-3bed', ref: SKETCH['3bed'], prompt: PLAN_RENDER + PLAN_ROOMS['3bed'], resolution: '2K' },
];

// ------------------------------------------------------------------ helpers

const W = 1800;
const W_SM = 1200;
const MAX_KB = 300;
const MAX_KB_SM = 140;
const raw = (key) => path.join(RAW_DIR, `${key}.png`);

function kieKey() {
  const k = process.env.KIE_API_KEY || (process.env.KIE_KEY_FILE ? readFileSync(process.env.KIE_KEY_FILE, 'utf8').trim() : '');
  if (!k) throw new Error('KIE_API_KEY (or KIE_KEY_FILE) is not set');
  return k;
}

async function kie(url, init = {}) {
  const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${kieKey()}`, ...(init.headers || {}) } });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || (json.code !== undefined && json.code !== 200)) {
    throw new Error(`kie.ai ${url} failed: ${res.status} ${JSON.stringify(json)?.slice(0, 300)}`);
  }
  return json;
}

const credits = async () => (await kie(`${API}/api/v1/chat/credit`)).data;
const loadResults = () => (existsSync(RESULTS) ? JSON.parse(readFileSync(RESULTS, 'utf8')) : {});

async function run(prompt, imageUrls, resolution) {
  const input = { prompt, aspect_ratio: '3:2', resolution, output_format: 'png' };
  if (imageUrls.length) input.image_input = imageUrls;
  const created = await kie(`${API}/api/v1/jobs/createTask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: MODEL, input }),
  });
  const taskId = created.data?.taskId;
  if (!taskId) throw new Error('no taskId');
  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const data = (await kie(`${API}/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(taskId)}`)).data ?? {};
    const state = String(data.state ?? '').toLowerCase();
    if (state === 'success') {
      const urls = JSON.parse(data.resultJson || '{}').resultUrls || [];
      if (!urls[0]) throw new Error('task finished without a result');
      return urls[0];
    }
    if (state === 'fail' || state === 'error') throw new Error(`task ${taskId} failed: ${data.failMsg || data.failCode || ''}`);
  }
  throw new Error(`task ${taskId} timed out`);
}

async function download(url, file) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download ${res.status}`);
  // Re-encode: strips any metadata the model host adds.
  await sharp(Buffer.from(await res.arrayBuffer())).png().toFile(file);
}

async function webpUnder(input, width, maxKb, file) {
  for (let q = 90; q >= 42; q -= 4) {
    const w = Math.min(width, (await sharp(input).metadata()).width ?? width);
    const buf = await sharp(input).resize({ width: w, height: Math.round(w / 1.5), fit: 'cover' }).webp({ quality: q, effort: 6 }).toBuffer();
    if (buf.length <= maxKb * 1024 || q <= 42) {
      writeFileSync(file, buf);
      return { q, kb: Math.round(buf.length / 1024) };
    }
  }
  throw new Error('unreachable');
}

// ------------------------------------------------------------------ commands

async function generateOne(job, results) {
  const t = Date.now();
  const inputs = [];
  if (job.from) {
    if (!results[job.from]) throw new Error(`${job.key}: source ${job.from} has no result URL yet`);
    inputs.push(results[job.from]);
  }
  if (job.ref) inputs.push(job.ref);
  // kie.ai sometimes fails a task with "Internal Error": try up to three times.
  let url;
  for (let attempt = 1; ; attempt++) {
    try {
      url = await run(job.prompt, inputs, job.resolution);
      break;
    } catch (e) {
      if (attempt >= 3 || !/internal error/i.test(String(e?.message))) throw e;
      console.log('retry', job.key, attempt);
    }
  }
  await download(url, raw(job.key));
  results[job.key] = url;
  writeFileSync(RESULTS, JSON.stringify(results, null, 2));
  console.log('done', job.key, `${Math.round((Date.now() - t) / 1000)}s`);
}

async function cmdGenerate(args) {
  const force = args.includes('--force');
  const only = args.filter((a) => !a.startsWith('--'));
  mkdirSync(RAW_DIR, { recursive: true });
  console.log('credits before', await credits());
  const results = loadResults();
  // Run in waves: every job whose source is ready runs in parallel with the others of its wave.
  let pending = JOBS.filter((j) => (only.length ? only.includes(j.key) : true)).filter((j) => force || only.includes(j.key) || !existsSync(raw(j.key)));
  while (pending.length) {
    const ready = pending.filter((j) => !j.from || (results[j.from] && !pending.some((p) => p.key === j.from)));
    if (!ready.length) throw new Error(`blocked: ${pending.map((j) => j.key).join(', ')}`);
    const settled = await Promise.allSettled(ready.map((j) => generateOne(j, results)));
    settled.forEach((s, i) => s.status === 'rejected' && console.error('FAILED', ready[i].key, s.reason?.message));
    if (settled.some((s) => s.status === 'rejected')) throw new Error('a job failed; fix and rerun (finished jobs are kept)');
    pending = pending.filter((j) => !ready.includes(j));
  }
  console.log('credits after', await credits());
}

async function cmdExport(only = []) {
  mkdirSync(OUT, { recursive: true });
  for (const { key } of JOBS) {
    if (only.length && !only.includes(key)) continue;
    if (!existsSync(raw(key))) { console.log('MISSING', key); continue; }
    const a = await webpUnder(raw(key), W, MAX_KB, path.join(outDir(key), `${key}.webp`));
    const b = await webpUnder(raw(key), W_SM, MAX_KB_SM, path.join(outDir(key), `${key}-sm.webp`));
    console.log(key.padEnd(26), `${a.kb} KB q${a.q}`, `| sm ${b.kb} KB q${b.q}`);
  }
}

async function cmdSheet() {
  const tw = 600, th = 400, label = 28, cols = 4;
  const tiles = [];
  for (const [i, { key }] of JOBS.entries()) {
    const file = raw(key);
    const x = (i % cols) * tw;
    const y = Math.floor(i / cols) * (th + label);
    if (existsSync(file)) tiles.push({ input: await sharp(file).resize(tw, th, { fit: 'cover' }).toBuffer(), left: x, top: y + label });
    tiles.push({
      input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${label}"><rect width="100%" height="100%" fill="#eee"/><text x="8" y="20" font-family="sans-serif" font-size="18">${key}${existsSync(file) ? '' : ' (missing)'}</text></svg>`),
      left: x,
      top: y,
    });
  }
  const out = path.join(RAW_DIR, '..', 'legacy-builders-sheet.jpg');
  await sharp({ create: { width: cols * tw, height: Math.ceil(JOBS.length / cols) * (th + label), channels: 3, background: '#ffffff' } })
    .composite(tiles).jpeg({ quality: 82 }).toFile(out);
  console.log('sheet', out);
}

const [cmd, ...args] = process.argv.slice(2);
const cmds = {
  credits: async () => console.log('credits', await credits()),
  generate: () => cmdGenerate(args),
  export: () => cmdExport(args),
  sheet: cmdSheet,
}[cmd];
if (!cmds) {
  console.log('usage: credits | generate [key ...] [--force] | export [key ...] | sheet');
  process.exit(1);
}
cmds().catch((e) => { console.error(e.message || e); process.exit(1); });
