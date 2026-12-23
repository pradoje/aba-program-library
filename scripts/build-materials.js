#!/usr/bin/env node
// Printable data sheets and materials, PREVIEW ONLY.
//
//   npm run build:materials        -> dist/materials-preview/ (never part of the website build)
//
// Five blank general templates, then pilot sheets adapted to programs. Paper only: nothing here
// stores learner data, and every clinical number is a blank field the supervising BCBA fills in.
// Pilot sheets take their steps and items from the program's own approved targets; anything not
// in the approved program is marked "draft material, not reviewed". None of this is published
// until the maintainer decides to add a Materials tab (see docs/improvement-brief/HANDOFF.md).

import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { ROOT, loadPrograms } from "./lib/programs.js";
import { CREDIT_TEXT } from "./lib/library.js";

const args = process.argv.slice(2);
const outIndex = args.indexOf("--out");
const OUT = outIndex >= 0 ? resolve(args[outIndex + 1]) : join(ROOT, "dist/materials-preview");

const programs = Object.fromEntries(loadPrograms({ includeDrafts: true }).map((p) => [p.slug, p]));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const strip = (s) => String(s).replace(/^"|"$/g, "").replace(/\\"/g, '"');

const CSS = `
@page { margin: 12mm; }
* { box-sizing: border-box; }
body { font: 11pt/1.35 -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #000; margin: 0 auto; max-width: 190mm; padding: 8mm 0; }
h1 { font-size: 16pt; margin: 0 0 2mm; } h2 { font-size: 12pt; margin: 5mm 0 2mm; break-after: avoid; }
.meta { font-size: 9pt; margin: 0 0 3mm; }
.banner { border: 1.5pt solid #000; padding: 2mm 3mm; font-size: 9.5pt; margin: 0 0 3mm; }
.fields { display: grid; grid-template-columns: 1fr 1fr; gap: 1mm 6mm; font-size: 10pt; margin-bottom: 3mm; }
.fields div { border-bottom: 0.75pt solid #000; min-height: 8mm; padding-top: 3mm; }
table { width: 100%; border-collapse: collapse; font-size: 9.5pt; margin-bottom: 3mm; page-break-inside: auto; }
th, td { border: 0.75pt solid #000; padding: 1mm 1.5mm; text-align: left; vertical-align: top; }
th { background: #eee; } td { height: 9mm; } tr { break-inside: avoid; }
.key { font-size: 9pt; border: 0.75pt solid #000; padding: 2mm 3mm; margin-bottom: 3mm; }
.key b { display: inline-block; min-width: 9mm; }
.foot { font-size: 8pt; border-top: 0.75pt solid #000; margin-top: 4mm; padding-top: 1.5mm; }
.array { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; margin: 2mm 0 4mm; }
.array div { border: 1pt dashed #000; height: 30mm; display: flex; align-items: center; justify-content: center; font-size: 10pt; }
.cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; }
.cards div { border: 1pt solid #000; height: 45mm; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 14pt; padding: 3mm; }
.check { display: inline-block; width: 4.5mm; height: 4.5mm; border: 0.75pt solid #000; vertical-align: middle; margin-right: 1.5mm; }
.screen-only { font-size: 10pt; } @media print { .screen-only { display: none; } body { padding: 0; } th { background: #ddd !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
a { color: #000; }
`;

const PROMPT_KEY = `<p class="key"><strong>Key</strong> &nbsp; <b>I</b> independent &nbsp; <b>G</b> gesture &nbsp; <b>M</b> model &nbsp; <b>V</b> verbal &nbsp; <b>PP</b> partial physical &nbsp; <b>FP</b> full physical (only if the learner accepts touch) &nbsp; <b>–</b> no response &nbsp; <b>D</b> declined &nbsp; <b>X</b> excluded (not a valid opportunity; write why) &nbsp; <b>N/A</b> step not applicable. Use the prompt codes your BCBA wrote; cross out any that are not in this learner's plan.</p>`;

const header = (fields) => `<div class="fields">${fields.map((f) => `<div>${esc(f)}:</div>`).join("")}</div>`;
const COMMON = ["Learner code (no names)", "Staff initials", "Date", "Setting"];
const rows = (n, cols) => Array.from({ length: n }, (_, i) => `<tr>${cols.map((c, j) => `<td>${j === 0 && c === "#" ? i + 1 : ""}</td>`).join("")}</tr>`).join("");
const table = (cols, n) => `<table><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows(n, cols)}</tbody></table>`;

function sheet({ title, program, purpose, measurement, body, draft }) {
  const p = program ? programs[program] : null;
  const edition = p ? `${p.title} · version ${p.version} · ${p.status === "reviewed" ? `BCBA reviewed · 1 reviewer, ${p.reviewedDate}` : "BCBA review pending"}` : "General template, not tied to one program";
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)}</title><style>${CSS}</style></head><body>
<p class="screen-only"><a href="index.html">‹ All materials</a> · Print with your browser (US Letter or A4 both fit).</p>
<h1>${esc(title)}</h1>
<p class="meta">${esc(edition)}</p>
${draft ? `<p class="banner"><strong>Draft material, not reviewed.</strong> ${esc(draft)} Use only as your BCBA directs.</p>` : ""}
<p><strong>Purpose:</strong> ${esc(purpose)}</p>
<p><strong>What to record:</strong> ${esc(measurement)}</p>
${body}
<p class="foot">Blank paper form: keep completed sheets with the learner's records under your organization's privacy rules; never type them into this website. ${esc(CREDIT_TEXT)}</p>
</body></html>`;
}

const CLINICIAN = (extra = []) => `<h2>Set by the supervising BCBA</h2>${header(["Target(s)", "Response that counts (and accepted forms: speech, sign, card, AAC)", "Prompt hierarchy and delay", "Mastery criterion", "What makes an opportunity invalid (excluded)", "Stop rule", ...extra])}`;

const sheets = [];

// ---------- 1-5: blank general templates ----------
sheets.push(["template-1-trials", sheet({
  title: "Template 1 · Trial-by-trial responses",
  purpose: "Record each teaching or probe trial for one target set.",
  measurement: "One row per opportunity. Independent, prompted (with prompt code), incorrect, declined and excluded are recorded separately. Percent independent = independent ÷ (all opportunities − excluded − declined). Write declines and exclusions down; they are not errors.",
  body: `${header(COMMON)}${CLINICIAN()}${PROMPT_KEY}${table(["#", "Target / item", "Response (I, prompt code, –, D or X)", "Correct? (✓ / ✗)", "Notes (why excluded, what learner communicated)"], 15)}
<p>Totals: independent ____ · prompted ____ · incorrect ____ · declined ____ · excluded ____ · % independent ____ (denominator written out: ____ ÷ ____)</p>`,
})]);
sheets.push(["template-2-natural-opportunities", sheet({
  title: "Template 2 · Natural opportunities for communication",
  purpose: "Record communication during everyday activities, not arranged trials.",
  measurement: "One row per opportunity you noticed. Record the learner's communication separately from the partner's response: a clear request the adult missed still counts for the learner. Note motivation (did the learner want it at that moment?).",
  body: `${header(COMMON)}${CLINICIAN(["Which situations count as an opportunity"])}${PROMPT_KEY}${table(["Time", "Activity / context", "Motivation present? (Y / N / unsure)", "Learner's communication (form + I or prompt code)", "Partner noticed and responded? (Y / N)", "Outcome honored? (Y / N / not possible, why)"], 12)}`,
})]);
sheets.push(["template-3-task-analysis", sheet({
  title: "Template 3 · Task analysis",
  purpose: "Score each step of a routine (chain) on each run.",
  measurement: "Write the steps from the learner's written task analysis. Record the prompt level for each step on each run; N/A for a step that does not apply that day (write why). Step mastery and whole-routine mastery are scored on the rule your BCBA wrote.",
  body: `${header(COMMON)}${CLINICIAN(["Chaining method (forward, backward, total task)"])}${PROMPT_KEY}${table(["#", "Step (as written in the task analysis)", "Run 1", "Run 2", "Run 3", "Run 4", "Run 5"], 14)}
<p>Steps independent per run: ____ / ____ · ____ / ____ · ____ / ____ · ____ / ____ · ____ / ____</p>`,
})]);
sheets.push(["template-4-duration-interval", sheet({
  title: "Template 4 · Duration, interval engagement and transitions",
  purpose: "Measure how long the learner stays engaged, or whether they are engaged at set intervals, and how transitions go.",
  measurement: "Write the observation rule before you start: the interval length, whether you score at the moment the interval ends (momentary) or across the whole interval, and what counts as engaged. Record transitions in their own table.",
  body: `${header(COMMON)}${CLINICIAN(["Engaged means", "Interval length and method (momentary / whole / partial)", "Observation length"])}
<h2>Intervals (✓ engaged, – not engaged, X not observable)</h2>${table(["Interval", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"], 6)}
<p>Engaged intervals ____ ÷ observable intervals ____ = ____ %</p>
<h2>Duration</h2>${table(["Activity", "Start time", "Stop time", "Minutes", "Ended because (finished / learner chose to stop / adult ended)"], 4)}
<h2>Transitions</h2>${table(["From → to", "Cue given", "Independent? (I or prompt code)", "Seconds to start next activity", "Notes"], 5)}`,
})]);
sheets.push(["template-5-generalization-fidelity", sheet({
  title: "Template 5 · Generalization and maintenance probes, and staff fidelity",
  purpose: "Check the skill with new people, places and materials, and later in time; separately, check that staff ran the procedure as written.",
  measurement: "Probes: no prompts unless the plan says so; record the first response. Fidelity is about the adult, not the learner, and is kept on its own section so the two are never mixed.",
  body: `${header(COMMON)}${CLINICIAN(["Probe schedule (for example 2, 4 and 8 weeks)"])}
<h2>Generalization and maintenance probes</h2>${table(["Date", "New person / place / material", "Weeks since mastery", "Item", "First response (I, –, D, X)", "Notes"], 8)}
<h2>Staff implementation fidelity (separate from learner data)</h2>
<table><thead><tr><th>Procedure step (from the protocol)</th><th>Done as written? (Y / N / N/A)</th><th>Notes</th></tr></thead><tbody>${["Had materials and the learner's communication system ready", "Checked the learner was willing to start", "Gave the cue as written", "Waited the planned time before prompting", "Used the planned prompt level", "Gave reinforcement right away and as planned", "Followed the stop rule when the learner declined", "Recorded data right after each opportunity"].map((s) => `<tr><td>${esc(s)}</td><td></td><td></td></tr>`).join("")}</tbody></table>
<p>Fidelity: steps done ____ ÷ steps that applied ____ = ____ % · Observer initials ____</p>`,
})]);

// ---------- pilot sheets ----------
const targets = (slug) => (programs[slug]?.targets || []).map(strip);
const PILOT_NOTE = "Adapted from this program's approved targets and procedure; layout and any added wording are new and have not been reviewed.";

if (programs.handwashing) sheets.push(["pilot-handwashing", sheet({
  title: "Handwashing · editable task analysis", program: "handwashing", draft: PILOT_NOTE,
  purpose: "Score handwashing step by step at natural times.",
  measurement: "The program's 8 example targets group some steps. Split them into the steps you will score (about 10–11), write them in the right-hand column, and score those. Step mastery and whole-routine mastery follow the program's mastery criteria as your BCBA applies them.",
  body: `${header(COMMON)}${PROMPT_KEY}<table><thead><tr><th>Example target (program)</th><th>Steps you score (write one per line)</th><th>Run 1</th><th>Run 2</th><th>Run 3</th></tr></thead><tbody>${targets("handwashing").map((t) => `<tr><td>${esc(t)}</td><td style="height:14mm"></td><td></td><td></td><td></td></tr>`).join("")}</tbody></table>
<p>Second sink: ____ · Second adult: ____ (generalization, per the program)</p>
<h2>Picture sequence</h2><p>Draw or attach photos of this learner's own sink for each step you wrote. No illustrations are supplied yet (see the materials list).</p><div class="cards">${Array.from({ length: 6 }, (_, i) => `<div>Step ${i + 1}</div>`).join("")}</div>`,
})]);

if (programs.matching) {
  // Position layouts: each item appears in each position equally often, never the same
  // position more than twice in a row (fixed, so every printed copy is the same).
  const layout = ["L", "C", "R", "C", "L", "R", "R", "L", "C", "L", "R", "C"];
  sheets.push(["pilot-matching", sheet({
    title: "Matching · arrays, positions and probe record", program: "matching", draft: PILOT_NOTE,
    purpose: "Set up matching arrays with the correct item's position varied, and keep trained and probe items apart.",
    measurement: "Identical and non-identical matching are separate goals: use a separate sheet for each. Trained items and untaught probe items are recorded in separate tables.",
    body: `${header([...COMMON, "Goal: identical / non-identical (circle one)", "Array size (3, then 5+)"])}${PROMPT_KEY}
<h2>Array layout (field of 3)</h2><div class="array"><div>Left</div><div>Center</div><div>Right</div></div>
<h2>Trained items</h2><table><thead><tr><th>#</th><th>Sample item</th><th>Correct position</th><th>Distractors</th><th>Response</th></tr></thead><tbody>${layout.map((pos, i) => `<tr><td>${i + 1}</td><td></td><td>${pos}</td><td></td><td></td></tr>`).join("")}</tbody></table>
<h2>Untaught probe items (no prompts, no reinforcement for correctness unless the plan says so)</h2>${table(["#", "Probe item", "Correct position", "First response"], 6)}
<h2>Visual progression (program's targets, in order)</h2><ol>${targets("matching").map((t) => `<li>${esc(t)}</li>`).join("")}</ol>
<h2>Printable picture cards</h2><p>Cut out. Draw, glue or print matching pairs; no stock images are included.</p><div class="cards">${Array.from({ length: 6 }, () => "<div></div>").join("")}</div>`,
  })]);
}

if (programs["yes-and-no"]) sheets.push(["pilot-yes-and-no", sheet({
  title: "Yes and No · offers, pictures and facts", program: "yes-and-no", draft: PILOT_NOTE,
  purpose: "Record the three uses of yes and no separately, as the program requires.",
  measurement: "Offers are never scored right or wrong: record the answer, whether it was independent, any change of mind, and whether it was honored. Pictures and facts are scored for accuracy on the first daily probe.",
  body: `${header(COMMON)}${PROMPT_KEY}
<h2>1. Offers (never scored correct or incorrect)</h2>${table(["#", "Offer (\"Do you want ___?\")", "Answer (yes / no / other)", "Form (word, nod, sign, device)", "Independent? (I or prompt code)", "Changed mind? (Y / N)", "Honored? (Y / N, why not)"], 10)}
<h2>2. Pictures (scored)</h2>${table(["#", "Picture", "Question (\"Is this a ___?\")", "Correct answer", "First response", "✓ / ✗"], 6)}
<h2>3. Facts (scored)</h2>${table(["#", "Fact question", "Correct answer", "First response", "✓ / ✗", "Taught or untaught item"], 6)}`,
})]);

if (programs.toothbrushing) sheets.push(["pilot-toothbrushing", sheet({
  title: "Toothbrushing · step checklist", program: "toothbrushing", draft: PILOT_NOTE + " Brushing quality is not scored here: oral-health checks need a dental professional's guidance.",
  purpose: "Score sequence independence for each step of brushing.",
  measurement: "Score each step's independence. The spit step is scored only for learners able to spit (otherwise N/A). Mastery uses the one rule your BCBA chose: all steps independent in 2 of 3 sessions in a row, or 3 sessions in a row.",
  body: `${header([...COMMON, "Mastery rule chosen by BCBA (circle): 2 of 3 / 3 in a row"])}${PROMPT_KEY}${(() => {
    const t = targets("toothbrushing");
    return `<table><thead><tr><th>#</th><th>Step (program targets)</th><th>Morning</th><th>Bedtime</th><th>Next day</th></tr></thead><tbody>${t.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s)}</td><td></td><td></td><td></td></tr>`).join("")}</tbody></table>`;
  })()}`,
})]);

if (programs["asking-for-help"]) sheets.push(["pilot-asking-for-help", sheet({
  title: "Asking for Help · 12-trial session (worked layout)", program: "asking-for-help", draft: PILOT_NOTE,
  purpose: "Run the program's 12 mixed trials: 3 tasks, each 4 times, 2 'can't do it' and 2 'can do it', in random order.",
  measurement: "Two separate measures. (1) Asking: on 'can't do it' trials only. There are 6 per session; the program's 11 of 12 counts across two sessions (pending the reviewer's decision on proposal asking-for-help-denominator). (2) Independent performance: on 'can do it' trials only. A help request on a 'can do it' trial is honored and is not an error.",
  body: `${header(COMMON)}${PROMPT_KEY}<table><thead><tr><th>#</th><th>Task</th><th>Trial type</th><th>Asked for help? (I, prompt code, –)</th><th>Did the task alone? ('can do' trials)</th><th>Notes</th></tr></thead><tbody>${["Can't", "Can", "Can", "Can", "Can't", "Can't", "Can't", "Can", "Can't", "Can", "Can't", "Can"].map((t, i) => `<tr><td>${i + 1}</td><td>Task ${["A", "B", "C"][i % 3]}</td><td>${t} do it</td><td></td><td>${t === "Can" ? "" : "—"}</td><td></td></tr>`).join("")}</tbody></table>
<h2>Worked example (made-up numbers)</h2><table><thead><tr><th></th><th>Session 1</th><th>Session 2</th><th>Pooled</th></tr></thead><tbody>
<tr><td>Asked for help on 'can't do it' trials</td><td>5 of 6</td><td>6 of 6</td><td><strong>11 of 12</strong></td></tr>
<tr><td>Did 'can do it' tasks alone</td><td>5 of 6</td><td>5 of 6</td><td><strong>10 of 12 (83%)</strong></td></tr></tbody></table>
<p>Each task appears 4 times: twice as 'can't do it' and twice as 'can do it'. Help-request ideas from the program: ${targets("asking-for-help").filter((t) => !/^Response forms/.test(t)).map(esc).join("; ")}.</p>`,
})]);

if (programs["answering-wh-questions"]) sheets.push(["pilot-answering-wh-questions", sheet({
  title: "Answering WH Questions · question bank and probe record", program: "answering-wh-questions", draft: PILOT_NOTE,
  purpose: "Keep a bank of questions for each form and score each form on its own.",
  measurement: "First unprompted answer, scored per question form. Any plausible, accurate answer counts. No pictures that supply the answer; the learner's own communication system stays available.",
  body: `${header(COMMON)}${PROMPT_KEY}${["What", "Where", "When", "Who", "Why", "How"].map((f) => {
    const ex = targets("answering-wh-questions").find((t) => t.toLowerCase().startsWith(f.toLowerCase()));
    const m = ex && ex.match(/\("(.+)"\)/);
    return `<h2>${f} questions</h2><table><thead><tr><th>#</th><th>Question</th><th>Answers that count</th><th>First response</th><th>✓ / ✗</th></tr></thead><tbody>${[0, 1, 2, 3].map((i) => `<tr><td>${i + 1}</td><td>${i === 0 && m ? esc(m[1]) : ""}</td><td></td><td></td><td></td></tr>`).join("")}</tbody></table>`;
  }).join("")}`,
})]);

if (programs["naming-actions"]) sheets.push(["pilot-naming-actions", sheet({
  title: "Naming Actions · actor-by-action matrix", program: "naming-actions", draft: PILOT_NOTE,
  purpose: "Plan which actor + action combinations are taught and which are kept as untaught probes.",
  measurement: "Mark each cell T (taught) or P (untaught probe) before teaching. Record naming the action alone separately from naming actor and action together.",
  body: `${header(COMMON)}${PROMPT_KEY}<h2>Plan (T taught, P probe)</h2><table><thead><tr><th>Actor ↓ / Action →</th><th></th><th></th><th></th><th></th></tr></thead><tbody>${rows(4, ["", "", "", "", ""])}</tbody></table>
<h2>Action alone</h2>${table(["#", "Action shown", "Response", "✓ / ✗"], 6)}
<h2>Actor + action</h2>${table(["#", "Actor + action shown", "T or P", "Response", "✓ / ✗"], 6)}
<p>Example targets from the program: ${targets("naming-actions").map(esc).join("; ")}.</p>`,
})]);

if (programs["getting-dressed"]) {
  const garments = targets("getting-dressed").filter((t) => /^Put on/.test(t));
  sheets.push(["pilot-getting-dressed", sheet({
    title: "Getting Dressed · garment checklists", program: "getting-dressed", draft: PILOT_NOTE + " Motor access and assistance boundaries need the BCBA's (and, where involved, an OT's) input.",
    purpose: "Score one garment at a time, separately from the full routine.",
    measurement: "Print only the garments being taught. A single-garment goal is scored on its own table; the full routine is scored with Template 3. Offer a choice of clothing; dress in a private place; physical help only if the learner accepts it.",
    body: `${header(COMMON)}${PROMPT_KEY}${garments.map((g) => {
      const m = g.match(/^(Put on [^(]+)\(([^)]+)\)/);
      const steps = m ? m[2].split(/,\s*/) : [];
      return `<h2>${esc(m ? m[1].trim() : g)}</h2><table><thead><tr><th>Step</th><th>Run 1</th><th>Run 2</th><th>Run 3</th></tr></thead><tbody>${(steps.length ? steps : ["", "", ""]).map((s) => `<tr><td>${esc(s)}</td><td></td><td></td><td></td></tr>`).join("")}</tbody></table>`;
    }).join("")}`,
  })]);
}

if (programs["following-a-schedule"]) sheets.push(["pilot-following-a-schedule", sheet({
  title: "Following a Schedule · editable schedule and record", program: "following-a-schedule", draft: PILOT_NOTE,
  purpose: "Make a schedule strip and record three things separately: time engaged, going to the right place, and independent transitions.",
  measurement: "Time engaged uses Template 4's observation rule. Right location and independent transition are recorded per activity.",
  body: `${header(COMMON)}<h2>Schedule strip (draw, write or attach photos; cut out)</h2><div class="cards">${Array.from({ length: 6 }, (_, i) => `<div>${i + 1}</div>`).join("")}</div>
${PROMPT_KEY}${table(["#", "Activity", "Went to the right place? (Y / N)", "Started without a reminder? (I or prompt code)", "Engaged until done? (Y / N)", "Notes"], 6)}`,
})]);

if (programs["taking-turns-and-waiting"]) sheets.push(["pilot-taking-turns-and-waiting", sheet({
  title: "Taking Turns and Waiting · turn cards and three-part record", program: "taking-turns-and-waiting", draft: PILOT_NOTE,
  purpose: "Visual turn cues, and a record that keeps waiting, turn exchanges and the whole game apart.",
  measurement: "A high score for the game sequence can hide trouble with waiting: record wait time and exchanges separately. Looking at the partner is not required.",
  body: `<div class="cards"><div>MY TURN</div><div>YOUR TURN</div><div>WAIT</div></div>${header(COMMON)}${PROMPT_KEY}
${table(["Turn #", "Waited how many seconds", "Waited without prompts? (I or code)", "Handed over / took turn independently? (I or code)", "Notes"], 8)}
<p>Game sequence steps done independently: ____ of ____ · Longest wait ____ s</p>`,
})]);

// ---------- index ----------
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const [name, html] of sheets) writeFileSync(join(OUT, `${name}.html`), html);
writeFileSync(join(OUT, "index.html"), `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Materials preview</title><style>${CSS}</style></head><body>
<h1>Data sheets and materials (preview)</h1>
<p class="banner"><strong>Preview only, not published.</strong> General templates are blank. Pilot sheets are draft materials built from each program's approved targets; their layout and wording have not been reviewed.</p>
<h2>General templates</h2><ul>${sheets.filter(([n]) => n.startsWith("template")).map(([n]) => `<li><a href="${n}.html">${esc(n.replace(/^template-(\d)-/, "Template $1: ").replace(/-/g, " "))}</a></li>`).join("")}</ul>
<h2>Pilot program sheets</h2><ul>${sheets.filter(([n]) => n.startsWith("pilot")).map(([n]) => `<li><a href="${n}.html">${esc(programs[n.replace(/^pilot-/, "")]?.title || n)}</a></li>`).join("")}</ul>
<h2>Still missing</h2><ul><li>Illustrations or photos for picture sequences and cards (only blank frames are supplied).</li><li>Specialist review: oral health (toothbrushing), occupational therapy (dressing).</li><li>A one-click packet that prints a protocol, its sheets and its citations together.</li></ul>
</body></html>`);
console.log(`Built ${sheets.length} sheet(s) into ${OUT} (preview only).`);
