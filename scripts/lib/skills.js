// Skill types for the Search filter: the `skillType` tags the programs already have, with a plain
// word after the behavior-analytic one. Only tags that a shown program uses appear in the filter.
// Keep in sync with SkillFilter in ios/ProgramKit/Sources/ProgramKit/Models.swift.
// tests/usability.test.js fails when a published program has a tag that is not listed here.

export const SKILL_GROUPS = [
  ["Verbal behavior", [
    ["Mand", "Mand (requesting)"],
    ["Tact", "Tact (naming)"],
    ["Listener", "Listener responding"],
    ["Echoic", "Echoic (repeating)"],
    ["Intraverbal", "Intraverbal (answering)"],
  ]],
  ["Other skill types", [
    ["Chaining", "Chaining (multi-step routines)"],
    ["Help seeking", "Help seeking"],
    ["Imitation", "Imitation"],
    ["Matching", "Matching"],
    ["Play", "Play"],
    ["Safety", "Safety"],
    ["Self-care", "Self-care"],
    ["Self-management", "Self-management"],
    ["Social", "Social"],
  ]],
];

export const SKILL_LABELS = new Map(SKILL_GROUPS.flatMap(([, skills]) => skills));
