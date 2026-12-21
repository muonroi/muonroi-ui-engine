/**
 * UiContract: the machine-readable description a Muonroi backend publishes
 * (GET /api/ui/contract) so any frontend — Studio, a customer app, or an AI
 * agent — can render a node palette, config forms and validation without
 * hard-coding node definitions.
 */

export interface LocalizedText {
  vi: string;
  en: string;
}

export interface UiPort {
  /** Port kind, e.g. "input", "output", "true", "false", "error". */
  kind: string;
  label: LocalizedText;
}

export type UiConfigFieldType = "string" | "number" | "boolean" | "select" | "text";

export interface UiConfigFieldOption {
  value: string | number | boolean;
  label?: LocalizedText;
}

export interface UiConfigFieldValidation {
  min?: number;
  max?: number;
  /** Regular expression source the value must match. */
  pattern?: string;
  message?: LocalizedText;
}

/**
 * Expression metadata for a config field whose value references workflow
 * data ("facts"). Renderers use it to offer a data/expression picker
 * (fact chips + operator chips) and to validate the expression in place,
 * without hard-coding which keys are expressions.
 */
export interface UiExpressionMeta {
  /**
   * Insert template; the standalone word `fact` is the placeholder for the
   * fact name, e.g. "{{fact}}" (templated text), "{fact}" (braced
   * expression) or "fact" (bare formula / bare fact name).
   */
  format: string;
  /**
   * Operator tokens offered as insert chips, e.g. ["+", "*", ">=", "and"].
   * Renderers insert them with surrounding spaces where that reads well
   * (" + "), except brackets/commas.
   */
  operators?: string[];
}

export interface UiConfigField {
  key: string;
  type: UiConfigFieldType;
  required: boolean;
  default?: unknown;
  /**
   * Static options. Prefer labeled options ({value, label:{vi,en}}) for
   * enums so renderers show a friendly label instead of the raw code
   * (e.g. value "gte", label "Lớn hơn hoặc bằng"); the stored value stays
   * the code. Plain strings remain accepted for simple/legacy fields.
   */
  options?: Array<string | UiConfigFieldOption>;
  /**
   * Named dynamic option source the host resolves from the backend at
   * runtime, e.g. "decisionTables" or "pdfTemplates" (see the client's
   * `uiOptions()`). When set, static `options` may be omitted; the host
   * supplies the current list (value + label) for this field.
   */
  optionsSource?: string;
  /** Present when the value is an expression referencing facts. */
  expression?: UiExpressionMeta;
  /**
   * Sensitive value (API key, webhook secret, token): renderers mask it
   * (password input with a show/hide toggle). The stored value is unchanged.
   */
  secret?: boolean;
  validation?: UiConfigFieldValidation;
  label: LocalizedText;
  description: LocalizedText;
  example?: unknown;
}

export interface UiNodeDef {
  /** Stable node type id, e.g. "condition", "http-request". */
  type: string;
  label: LocalizedText;
  /** Palette group this node belongs to. */
  group: LocalizedText;
  description: LocalizedText;
  ports: {
    inputs: UiPort[];
    outputs: UiPort[];
  };
  config: UiConfigField[];
  /** Optional icon name (inline SVG icon set key, not an emoji). */
  icon?: string;
}

export interface UiContractErrorCode {
  code: string;
  message: LocalizedText;
  guidance?: LocalizedText;
}

export interface UiContract {
  /** Semver-like contract version, e.g. "1.0". Major must be supported. */
  contractVersion: string;
  appId?: string;
  generatedAt?: string;
  nodes: UiNodeDef[];
  /** JSON Schema object describing a workflow graph document. */
  graphSchema: Record<string, unknown>;
  /** Human/agent-readable rules for facts, e.g. "fact names are dot paths". */
  factRules: string[];
  /** Human/agent-readable validation rules for graphs. */
  validationRules: string[];
  errorCodes: UiContractErrorCode[];
}

/** Contract version this package understands. */
export const CONTRACT_VERSION_SUPPORTED = "1.0";
