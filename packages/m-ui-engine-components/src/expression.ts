/**
 * Expression validation for fields carrying contract expression metadata
 * (`UiConfigField.expression`). Pure and DOM-free so hosts can reuse it and
 * tests can pin the exact messages. The goal is a precise, in-place error:
 * name the wrong fact/token and, for unbalanced delimiters, the position.
 *
 * Modes, by `meta.format`:
 *  - "{{fact}}" templated text: `{{ … }}` placeholders must balance; a
 *    placeholder naming a fact that is not in `factNames` is an error.
 *  - "{fact}" braced expression: same checks for single-brace placeholders.
 *  - "fact" bare formula / bare fact name: parentheses must balance, stray
 *    characters are errors, and identifiers must be known facts (numbers,
 *    string literals, keywords and round/min/max/abs/floor/ceil are fine).
 *
 * Unknown-fact checks only run when `factNames` is non-empty: with no fact
 * list the host has not told us what exists, so we only check syntax.
 */
import type { UiExpressionMeta } from "@muonroi/ui-engine-contract";
import type { MuLang } from "./i18n.js";

export type { UiExpressionMeta };

const FUNCTIONS = new Set(["round", "min", "max", "abs", "floor", "ceil"]);
const KEYWORDS = new Set(["true", "false", "null", "and", "or", "not", "in"]);
const IDENT_RE = /[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*/y;

function msg(lang: MuLang, vi: string, en: string): string {
  return lang === "vi" ? vi : en;
}

/** A name is known when it matches a fact, a fact's parent, or a sub-path. */
function isKnownFact(name: string, factNames: string[]): boolean {
  return factNames.some(
    (fact) => fact === name || fact.startsWith(`${name}.`) || name.startsWith(`${fact}.`)
  );
}

function unknownFactError(name: string, lang: MuLang): string {
  return msg(
    lang,
    `Không có dữ liệu “${name}”. Kiểm tra lại tên dữ liệu trong biểu thức.`,
    `Unknown data field "${name}". Check the field name in the expression.`
  );
}

/** Identifiers inside a placeholder/formula fragment that are not facts. */
function unknownIdentifiers(
  fragment: string,
  factNames: string[],
  lang: MuLang,
  seen: Set<string>
): string[] {
  const errors: string[] = [];
  if (!factNames.length) return errors;
  let i = 0;
  while (i < fragment.length) {
    const ch = fragment[i] as string;
    if (ch === "'" || ch === '"') {
      const end = fragment.indexOf(ch, i + 1);
      i = end === -1 ? fragment.length : end + 1;
      continue;
    }
    IDENT_RE.lastIndex = i;
    const match = IDENT_RE.exec(fragment);
    if (!match) {
      i += 1;
      continue;
    }
    const name = match[0];
    const afterDigit = i > 0 && /[0-9]/.test(fragment[i - 1] as string);
    i += name.length;
    if (afterDigit) continue; // exponent part of a number, e.g. 1e5
    const root = name.split(".")[0] as string;
    const isCall = fragment.slice(i).trimStart().startsWith("(");
    if (KEYWORDS.has(root) || (isCall && FUNCTIONS.has(root))) continue;
    if (isCall && !name.includes(".")) {
      if (!seen.has(name)) {
        seen.add(name);
        errors.push(msg(
          lang,
          `Hàm “${name}” không được hỗ trợ. Chỉ dùng round, min, max, abs.`,
          `Function "${name}" is not supported. Use round, min, max or abs.`
        ));
      }
      continue;
    }
    if (!isKnownFact(name, factNames) && !seen.has(name)) {
      seen.add(name);
      errors.push(unknownFactError(name, lang));
    }
  }
  return errors;
}

/** Validates `{{ … }}` (open/close = "{{"/"}}") or `{ … }` placeholders. */
function validatePlaceholders(
  value: string,
  open: string,
  close: string,
  factNames: string[],
  lang: MuLang
): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  let i = 0;
  while (i < value.length) {
    const openAt = value.indexOf(open, i);
    const closeAt = value.indexOf(close, i);
    if (closeAt !== -1 && (openAt === -1 || closeAt < openAt)) {
      errors.push(msg(
        lang,
        `Dấu “${close}” thừa ở vị trí ${closeAt + 1}: không có “${open}” mở trước đó.`,
        `Stray "${close}" at position ${closeAt + 1}: no matching "${open}" before it.`
      ));
      i = closeAt + close.length;
      continue;
    }
    if (openAt === -1) break;
    const end = value.indexOf(close, openAt + open.length);
    if (end === -1) {
      errors.push(msg(
        lang,
        `Thiếu dấu “${close}” đóng cho “${open}” ở vị trí ${openAt + 1}.`,
        `Missing closing "${close}" for "${open}" at position ${openAt + 1}.`
      ));
      break;
    }
    const inner = value.slice(openAt + open.length, end).trim();
    if (!inner) {
      errors.push(msg(
        lang,
        `Chỗ trống “${open}${close}” ở vị trí ${openAt + 1}: hãy ghi tên dữ liệu vào giữa.`,
        `Empty placeholder "${open}${close}" at position ${openAt + 1}: put a data field name inside.`
      ));
    } else {
      errors.push(...unknownIdentifiers(inner, factNames, lang, seen));
    }
    i = end + close.length;
  }
  return errors;
}

/** Validates a bare formula ("fact" format): parens, characters, identifiers. */
function validateBareFormula(
  value: string,
  factNames: string[],
  lang: MuLang
): string[] {
  const errors: string[] = [];
  const parenStack: number[] = [];
  let i = 0;
  while (i < value.length) {
    const ch = value[i] as string;
    if (ch === "'" || ch === '"') {
      const end = value.indexOf(ch, i + 1);
      if (end === -1) {
        errors.push(msg(
          lang,
          `Thiếu dấu ${ch} đóng chuỗi ở vị trí ${i + 1}.`,
          `Unterminated string starting at position ${i + 1}.`
        ));
        break;
      }
      i = end + 1;
      continue;
    }
    if (ch === "(") parenStack.push(i);
    else if (ch === ")") {
      if (!parenStack.length) {
        errors.push(msg(
          lang,
          `Dấu “)” thừa ở vị trí ${i + 1}: không có “(” mở trước đó.`,
          `Stray ")" at position ${i + 1}: no matching "(" before it.`
        ));
      } else parenStack.pop();
    } else if (!/[A-Za-z0-9_.\s+\-*/%<>=!&|?:,^]/.test(ch)) {
      errors.push(msg(
        lang,
        `Ký tự “${ch}” ở vị trí ${i + 1} không dùng được trong công thức.`,
        `Character "${ch}" at position ${i + 1} cannot be used in a formula.`
      ));
    }
    i += 1;
  }
  for (const at of parenStack) {
    errors.push(msg(
      lang,
      `Thiếu dấu “)” đóng cho “(” ở vị trí ${at + 1}.`,
      `Missing closing ")" for "(" at position ${at + 1}.`
    ));
  }
  errors.push(...unknownIdentifiers(value, factNames, lang, new Set()));
  return errors;
}

/**
 * Validates one expression field value against its contract metadata.
 * Returns localized error messages (empty = valid). Empty values are the
 * required-field check's job, not this function's.
 */
export function validateExpression(
  value: unknown,
  meta: UiExpressionMeta | null | undefined,
  factNames: string[] = [],
  lang: MuLang = "vi"
): string[] {
  if (!meta || typeof value !== "string" || value.trim() === "") return [];
  const format = meta.format ?? "";
  if (format.includes("{{")) return validatePlaceholders(value, "{{", "}}", factNames, lang);
  if (format.includes("{")) return validatePlaceholders(value, "{", "}", factNames, lang);
  return validateBareFormula(value, factNames, lang);
}

/**
 * Text inserted when an operator chip is clicked: symbolic/word operators
 * get surrounding spaces (" + ", " >= ", " and "); brackets and commas do
 * not ("(", ")", ", "). Operators already containing spaces pass through.
 */
export function operatorInsert(operator: string): string {
  if (operator.includes(" ")) return operator;
  if (operator === "(") return "(";
  if (operator === ")") return ")";
  if (operator === ",") return ", ";
  return ` ${operator} `;
}
