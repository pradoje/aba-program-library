// Versions that were approved and published, then withdrawn (withdrawn-versions.yml).

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { load as yamlLoad } from "js-yaml";
import { isIsoDate } from "./reviewers.js";

export const WITHDRAWN_FILE = "withdrawn-versions.yml";

/// { withdrawals: [{ date, note, commit, programs: [{ slug, version, approved, contentHash }] }], errors }
export function loadWithdrawn(root, knownSlugs) {
  const file = join(root, WITHDRAWN_FILE);
  if (!existsSync(file)) return { withdrawals: [], errors: [] };
  const errors = [];
  const withdrawals = yamlLoad(readFileSync(file, "utf8"))?.withdrawals || [];
  withdrawals.forEach((w, i) => {
    const where = `${WITHDRAWN_FILE} entry ${i + 1}`;
    if (!isIsoDate(w.date)) errors.push(`${where}: date must be a quoted YYYY-MM-DD date`);
    if (!w.note) errors.push(`${where}: needs a note`);
    for (const p of w.programs || []) {
      if (!p.slug || typeof p.version !== "string") errors.push(`${where}: every program needs a slug and a quoted version`);
      else if (knownSlugs && !knownSlugs.has(p.slug)) errors.push(`${where}: unknown program "${p.slug}"`);
    }
  });
  return { withdrawals, errors };
}

/// True when this version of the program was withdrawn, so its number must not be used again.
export const isWithdrawn = (withdrawals, slug, version) =>
  withdrawals.some((w) => (w.programs || []).some((p) => p.slug === slug && p.version === String(version)));
