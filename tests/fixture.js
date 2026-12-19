// Builds a throwaway copy of the repository for tests, with only the programs a test names.
// "Reviewed" programs made here are synthetic test fixtures in a temp folder: they never touch
// programs/ and never stand for a real BCBA approval.

import { cpSync, mkdtempSync, readFileSync, writeFileSync, symlinkSync, readdirSync, rmSync, statSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { load as yamlLoad, dump as yamlDump } from "js-yaml";
import { contentHash } from "../scripts/lib/review.js";
import { defaultsContentHash } from "../scripts/lib/defaults.js";

export const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");

/// `release` sets every kept program's release (default "launch", so a test sees them in drafts
/// builds); pass null to keep each program's own value.
export const TEST_REVIEWER = "Test Reviewer, BCBA";
export const TEST_REVIEWERS = `reviewers:
  - id: test-reviewer
    name: Test Reviewer
    credential: BCBA
    certifyingBody: BACB
    certificationNumber: "0-00-00000"
`;

export function makeFixture(slugs, { release = "launch" } = {}) {
  const root = mkdtempSync(join(tmpdir(), "aba-fixture-"));
  for (const d of ["scripts", "schema", "templates", "website", "programs"]) cpSync(join(REPO, d), join(root, d), { recursive: true });
  cpSync(join(REPO, "package.json"), join(root, "package.json"));
  // Synthetic reviewer: fixtures never carry a real person's name or certification.
  writeFileSync(join(root, "reviewers.yml"), TEST_REVIEWERS);
  for (const f of ["clinical-defaults.yml", "library.yml", "LICENSE", "LICENSE-CONTENT"]) {
    try { cpSync(join(REPO, f), join(root, f)); } catch {}
  }
  // Curated search terms, limited to the programs this fixture keeps (validate.js refuses unknown slugs).
  const termsFile = join(REPO, "search-terms.yml");
  if (existsSync(termsFile)) {
    const keep = (list) => (list || []).filter((s) => slugs.includes(s));
    const terms = (yamlLoad(readFileSync(termsFile, "utf8")).terms || []).map((t) => ({ ...t, programs: keep(t.programs), related: keep(t.related) }));
    writeFileSync(join(root, "search-terms.yml"), yamlDump({ terms }, { lineWidth: -1 }));
  }
  // Fixtures start with unapproved defaults, whatever state the real file is in.
  unapproveDefaultsSynthetic(root);
  symlinkSync(join(REPO, "node_modules"), join(root, "node_modules"), "dir");
  for (const domain of readdirSync(join(root, "programs"))) {
    const dir = join(root, "programs", domain);
    if (!statSync(dir).isDirectory()) continue;
    for (const f of readdirSync(dir)) if (!slugs.includes(f.replace(/\.md$/, ""))) rmSync(join(dir, f));
  }
  if (release) for (const slug of slugs) setRelease(root, slug, release);
  // Fixtures start every program as a draft, whatever its real review state.
  for (const slug of slugs) resetToDraft(root, slug);
  return root;
}

export function programPath(root, slug) {
  for (const domain of readdirSync(join(root, "programs"))) {
    const f = join(root, "programs", domain, `${slug}.md`);
    try { statSync(f); return f; } catch {}
  }
  throw new Error(`no program ${slug}`);
}

/// Changes only the release line, leaving the rest of the file as it is.
export function setRelease(root, slug, release) {
  const f = programPath(root, slug);
  writeFileSync(f, readFileSync(f, "utf8").replace(/^release: .*$/m, `release: ${release}`));
}

export function readProgram(root, slug) {
  const text = readFileSync(programPath(root, slug), "utf8");
  const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  return { data: yamlLoad(m[1]), body: m[2] };
}

export function writeProgram(root, slug, data, body) {
  writeFileSync(programPath(root, slug), `---\n${yamlDump(data, { lineWidth: -1 })}---\n${body}`);
}

/// Turns a program into a synthetic "reviewed" fixture: removes ⚑ markers, labels the title as a
/// test fixture and records the matching content hash.
/// Marks the fixture's copy of clinical-defaults.yml approved by the synthetic test reviewer, so
/// synthetic "reviewed" programs that use defaults are valid. Never touches the real file.
export function approveDefaultsSynthetic(root) {
  const f = join(root, "clinical-defaults.yml");
  if (!existsSync(f)) return;
  const data = yamlLoad(readFileSync(f, "utf8"));
  let text = readFileSync(f, "utf8")
    .replace(/^status: .*$/m, "status: approved")
    .replace(/^approvedBy: .*$/m, `approvedBy: "${TEST_REVIEWER}"`)
    .replace(/^approvedDate: .*$/m, "approvedDate: 2000-01-01");
  text = text.replace(/^approvedContentHash: .*\n/m, "").replace(/^(approvedDate: .*)$/m, `$1\napprovedContentHash: "${defaultsContentHash(data)}"`);
  writeFileSync(f, text);
}

/// Resets a fixture program to an unreviewed draft. Never touches the real file.
export function resetToDraft(root, slug) {
  const f = programPath(root, slug);
  const text = readFileSync(f, "utf8")
    .replace(/^status: reviewed$/m, "status: draft")
    .replace(/^reviewedBy: .*$/m, "reviewedBy: pending")
    .replace(/^reviewedDate: .*$/m, "reviewedDate: pending")
    .replace(/^reviewedContentHash: .*\n/m, "");
  writeFileSync(f, text);
}

/// Resets the fixture's copy of clinical-defaults.yml to unapproved. Never touches the real file.
export function unapproveDefaultsSynthetic(root) {
  const f = join(root, "clinical-defaults.yml");
  if (!existsSync(f)) return;
  const text = readFileSync(f, "utf8")
    .replace(/^status: .*$/m, "status: unapproved")
    .replace(/^approvedBy: .*$/m, "approvedBy: pending")
    .replace(/^approvedDate: .*$/m, "approvedDate: pending")
    .replace(/^approvedContentHash: .*\n/m, "");
  writeFileSync(f, text);
}

export function markSyntheticReviewed(root, slug) {
  approveDefaultsSynthetic(root);
  let { data, body } = readProgram(root, slug);
  const strip = (v) => (typeof v === "string" ? v.replace(/ ?⚑/g, "") : Array.isArray(v) ? v.map(strip) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, strip(x)])) : v);
  data = strip(data);
  body = body.replace(/ ?⚑/g, "");
  data.title = `Test fixture ${data.title}`;
  data.status = "reviewed";
  data.reviewedBy = TEST_REVIEWER;
  data.reviewedDate = "2000-01-01";
  data.reviewedContentHash = contentHash(data, body);
  writeProgram(root, slug, data, body);
  return data;
}

export function run(root, script, args = []) {
  const r = spawnSync(process.execPath, [join(root, "scripts", script), ...args], { cwd: root, encoding: "utf8" });
  return { code: r.status, out: (r.stdout || "") + (r.stderr || "") };
}

export { execFileSync };
