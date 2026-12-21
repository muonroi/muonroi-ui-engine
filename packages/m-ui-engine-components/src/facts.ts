/**
 * Fact-chip helpers for <mu-properties-panel>: host apps list the data
 * fields ("facts") a workflow can reference, and the panel renders insert
 * chips under expression-like config fields. The insert format is a
 * template whose standalone word `fact` is the placeholder, per field key, so hosts can match
 * their backend syntax: "{{fact}}" (templating), "{fact}" (expression) or
 * "fact" (bare field name, e.g. a condition's field picker).
 */

export interface MuFact {
  name: string;
  label?: string;
  /**
   * Source group shown above the chips, e.g. "Dữ liệu đầu vào" (input data),
   * "Từ bước trước" (from a previous step) or "HTTP". Facts sharing a
   * source render under one group label, in first-seen order; facts without
   * a source render ungrouped.
   */
  source?: string;
}

export interface MuExtraChip {
  label: string;
  insert: string;
}

/** Config keys that get fact chips by default (text/textarea fields only). */
export const DEFAULT_FACT_FIELDS: string[] = [
  "field", "formula", "expression", "condition", "url", "headers", "body",
  "message", "template", "prompt", "value", "text", "content", "subject"
];

/**
 * Default insert template per field key. Templated text fields use
 * "{{fact}}"; the condition "field" key stores a bare fact name. Hosts
 * override per key via the panel's `factFormats` property, e.g.
 * `{ formula: "{fact}" }`.
 */
export const DEFAULT_FACT_FORMATS: Record<string, string> = {
  field: "fact",
  formula: "{{fact}}",
  expression: "{{fact}}",
  condition: "{{fact}}",
  url: "{{fact}}",
  headers: "{{fact}}",
  body: "{{fact}}",
  message: "{{fact}}",
  template: "{{fact}}",
  prompt: "{{fact}}",
  value: "{{fact}}",
  text: "{{fact}}",
  content: "{{fact}}",
  subject: "{{fact}}"
};

export const FALLBACK_FACT_FORMAT = "{{fact}}";

/** Renders one fact insert from a template ("{{fact}}" + "total" -> "{{total}}"). */
export function formatFactInsert(template: string | undefined, factName: string): string {
  const tpl = template && template.length ? template : FALLBACK_FACT_FORMAT;
  // The placeholder is the standalone word "fact": "{{fact}}" -> "{{total}}",
  // "{fact}" -> "{total}", "fact" -> "total", "env:fact" -> "env:total".
  return tpl.replace(/\bfact\b/g, factName);
}

/** Resolves the insert text for `factName` in field `key`. */
export function factInsertFor(
  key: string,
  factName: string,
  formats?: Record<string, string> | null
): string {
  const template = formats?.[key] ?? DEFAULT_FACT_FORMATS[key] ?? FALLBACK_FACT_FORMAT;
  return formatFactInsert(template, factName);
}

export interface InsertResult {
  value: string;
  /** Caret position after the inserted text. */
  cursor: number;
}

const WORD_CHAR = /[\p{L}\p{N}_]/u;

/**
 * Inserts `insert` into `value` replacing the [start, end) selection.
 * Out-of-range selections (no focus yet) append at the end. A space is
 * added around the inserted token when it would otherwise stick to a
 * neighbouring word (chip at the start of "price * 1.05" must give
 * "total price * 1.05", not "totalprice * 1.05"); no space is added next
 * to operators, brackets or slashes (URL paths, "price*total" stay tight).
 */
export function insertAtCursor(
  value: string,
  start: number | null | undefined,
  end: number | null | undefined,
  insert: string
): InsertResult {
  const len = value.length;
  const from = start === null || start === undefined || start < 0 || start > len ? len : start;
  const to = end === null || end === undefined || end < from || end > len ? from : end;
  const before = from > 0 ? value[from - 1] : "";
  const after = to < len ? value[to] : "";
  const first = insert.charAt(0);
  const last = insert.charAt(insert.length - 1);
  const padBefore = !!insert && !!before && !/\s/.test(before) && !/\s/.test(first) &&
    (WORD_CHAR.test(before) || "})*+=<>%&|".includes(before)) &&
    (WORD_CHAR.test(first) || first === "{");
  const padAfter = !!insert && !!after && !/\s/.test(after) && !/\s/.test(last) &&
    (WORD_CHAR.test(after) || after === "{") &&
    (WORD_CHAR.test(last) || last === "}");
  const text = (padBefore ? " " : "") + insert + (padAfter ? " " : "");
  return {
    value: value.slice(0, from) + text + value.slice(to),
    cursor: from + text.length - (padAfter ? 1 : 0)
  };
}
