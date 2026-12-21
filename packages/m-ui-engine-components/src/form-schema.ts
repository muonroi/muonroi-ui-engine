/**
 * Schema-driven config forms: turns a contract node's config fields into
 * render-ready field descriptors for <mu-properties-panel> (and any host
 * that wants to render its own form). Adding a field on the backend makes it
 * appear here automatically — no frontend release needed.
 */
import type { UiConfigField, UiExpressionMeta, UiNodeDef } from "@muonroi/ui-engine-contract";
import { validateExpression } from "./expression.js";
import { localized, type MuLang } from "./i18n.js";

export type MuFieldType = "text" | "number" | "select" | "boolean" | "textarea";

export interface MuFieldOption {
  value: string | number | boolean;
  label: string;
}

export interface MuFormField {
  key: string;
  type: MuFieldType;
  label: string;
  description: string;
  required: boolean;
  options: MuFieldOption[];
  value: unknown;
  example?: unknown;
  validation?: UiConfigField["validation"];
  /** Dynamic option source name from the contract, e.g. "decisionTables". */
  optionsSource?: string;
  /** Expression metadata from the contract (fact/operator picker + checks). */
  expression?: UiExpressionMeta;
  /** Mask the value (password input + show/hide toggle). */
  secret?: boolean;
}

/** Keys that read better as a multi-line textarea even when typed string. */
const TEXTAREA_KEYS = new Set([
  "message", "body", "headers", "formula", "template", "prompt", "note", "description"
]);

export function fieldTypeFor(field: UiConfigField): MuFieldType {
  if (field.type === "boolean") return "boolean";
  if (field.type === "number") return "number";
  if (field.secret) return "text"; // masked password input, never a select
  if (field.type === "select") return "select";
  if (field.type === "text") return "textarea";
  // type "string": a select when the contract lists options (or names a
  // dynamic optionsSource the host resolves), textarea for long-form keys,
  // plain text otherwise.
  if (field.options && field.options.length > 0) return "select";
  if (field.optionsSource) return "select";
  if (TEXTAREA_KEYS.has(field.key)) return "textarea";
  return "text";
}

export function normalizeOptions(field: UiConfigField, lang: MuLang): MuFieldOption[] {
  return (field.options ?? []).map((opt) =>
    typeof opt === "string"
      ? { value: opt, label: opt }
      : { value: opt.value, label: opt.label ? localized(opt.label, lang) : String(opt.value) }
  );
}

/** Builds the field list for a node definition + its current config values. */
export function buildFormFields(
  def: UiNodeDef | undefined,
  config: Record<string, unknown> | undefined,
  lang: MuLang = "vi"
): MuFormField[] {
  return (def?.config ?? []).map((field) => ({
    key: field.key,
    type: fieldTypeFor(field),
    label: localized(field.label, lang) || field.key,
    description: localized(field.description, lang),
    required: field.required,
    options: normalizeOptions(field, lang),
    value: config && field.key in config ? config[field.key] : field.default,
    example: field.example,
    validation: field.validation,
    optionsSource: field.optionsSource,
    expression: field.expression,
    secret: field.secret
  }));
}

/**
 * Coerces a raw form value (string from an <input>/<select>, boolean from a
 * checkbox) back to the config value type the backend expects.
 */
export function coerceFieldValue(field: MuFormField, raw: unknown): unknown {
  if (field.type === "boolean") return raw === true || raw === "true";
  if (field.type === "number") {
    if (raw === "" || raw === null || raw === undefined) return null;
    const num = Number(raw);
    return Number.isNaN(num) ? null : num;
  }
  if (field.type === "select") {
    // Preserve the option's original value type (number/boolean options).
    const match = field.options.find((o) => String(o.value) === String(raw));
    return match ? match.value : raw;
  }
  return raw === null || raw === undefined ? "" : String(raw);
}

export interface MuFieldError {
  key: string;
  message: string;
}

function rangeErrors(field: MuFormField, lang: MuLang): MuFieldError[] {
  const errors: MuFieldError[] = [];
  const v = field.validation;
  const value = field.value;
  if (!v) return errors;
  const msg = v.message ? localized(v.message, lang) : null;
  if (typeof value === "number") {
    if (v.min !== undefined && value < v.min) errors.push({ key: field.key, message: msg ?? `${field.label} ≥ ${v.min}` });
    if (v.max !== undefined && value > v.max) errors.push({ key: field.key, message: msg ?? `${field.label} ≤ ${v.max}` });
  }
  if (v.pattern && typeof value === "string" && !new RegExp(v.pattern).test(value)) {
    errors.push({ key: field.key, message: msg ?? `${field.label}: ${v.pattern}` });
  }
  return errors;
}

/**
 * Required/min/max/pattern validation from the contract field metadata,
 * plus in-place expression checks for fields with expression metadata.
 * `factNames` (the host's known facts) enables unknown-fact errors; omit it
 * to check expression syntax only.
 */
export function validateFormFields(
  fields: MuFormField[],
  lang: MuLang = "vi",
  factNames: string[] = []
): MuFieldError[] {
  const errors: MuFieldError[] = [];
  for (const field of fields) {
    const value = field.value;
    const empty = value === undefined || value === null || value === "";
    if (field.required && empty) {
      errors.push({
        key: field.key,
        message: lang === "vi" ? `“${field.label}” là bắt buộc.` : `"${field.label}" is required.`
      });
      continue;
    }
    if (!empty) {
      errors.push(...rangeErrors(field, lang));
      for (const message of validateExpression(value, field.expression, factNames, lang)) {
        errors.push({ key: field.key, message });
      }
    }
  }
  return errors;
}

/** Host-supplied dynamic option for one field (overrides contract options). */
export type MuFieldOptionInput = string | { value: string | number | boolean; label: string };

export interface MuFieldOverrides {
  /** Per-key options; a text field with host options renders as a select. */
  fieldOptions?: Record<string, MuFieldOptionInput[]> | null;
  /** Per-key visibility; `false` hides the field. */
  fieldVisibility?: Record<string, boolean> | null;
}

export function normalizeHostOptions(options: MuFieldOptionInput[]): MuFieldOption[] {
  return options.map((opt) =>
    typeof opt === "string" ? { value: opt, label: opt } : { value: opt.value, label: opt.label }
  );
}

/**
 * Applies host fieldOptions/fieldVisibility to built form fields. Returns a
 * new array; the input fields are not mutated.
 */
export function applyFieldOverrides(
  fields: MuFormField[],
  overrides?: MuFieldOverrides | null
): MuFormField[] {
  if (!overrides) return fields;
  const { fieldOptions, fieldVisibility } = overrides;
  return fields
    .filter((field) => !fieldVisibility || fieldVisibility[field.key] !== false)
    .map((field) => {
      const hostOptions = fieldOptions?.[field.key];
      if (!hostOptions) return field;
      return {
        ...field,
        options: normalizeHostOptions(hostOptions),
        type: field.type === "boolean" ? field.type : ("select" as MuFieldType)
      };
    });
}
