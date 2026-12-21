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

export interface UiConfigField {
  key: string;
  type: UiConfigFieldType;
  required: boolean;
  default?: unknown;
  options?: Array<string | UiConfigFieldOption>;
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
