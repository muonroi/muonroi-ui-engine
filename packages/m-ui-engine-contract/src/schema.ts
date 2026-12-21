/**
 * JSON Schema (draft 2020-12 subset) describing UiContract, for backends and
 * tooling that prefer schema-driven validation. `validateContract` in this
 * package is the dependency-free runtime equivalent.
 */

const localizedText = {
  type: "object",
  required: ["vi", "en"],
  properties: {
    vi: { type: "string" },
    en: { type: "string" }
  },
  additionalProperties: false
} as const;

const port = {
  type: "object",
  required: ["kind", "label"],
  properties: {
    kind: { type: "string", minLength: 1 },
    label: localizedText
  }
} as const;

const configField = {
  type: "object",
  required: ["key", "type", "required", "label", "description"],
  properties: {
    key: { type: "string", minLength: 1 },
    type: { type: "string", enum: ["string", "number", "boolean", "select", "text"] },
    required: { type: "boolean" },
    default: {},
    options: {
      type: "array",
      items: {
        anyOf: [
          { type: "string" },
          {
            type: "object",
            required: ["value"],
            properties: {
              value: { type: ["string", "number", "boolean"] },
              label: localizedText
            }
          }
        ]
      }
    },
    optionsSource: { type: "string", minLength: 1 },
    secret: { type: "boolean" },
    expression: {
      type: "object",
      required: ["format"],
      properties: {
        format: { type: "string", minLength: 1 },
        operators: { type: "array", items: { type: "string" } }
      }
    },
    validation: {
      type: "object",
      properties: {
        min: { type: "number" },
        max: { type: "number" },
        pattern: { type: "string" },
        message: localizedText
      }
    },
    label: localizedText,
    description: localizedText,
    example: {}
  }
} as const;

export const uiContractJsonSchema: Record<string, unknown> = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://muonroi.com/schemas/ui-contract-1.0.json",
  title: "Muonroi UiContract",
  type: "object",
  required: ["contractVersion", "nodes", "graphSchema", "factRules", "validationRules", "errorCodes"],
  properties: {
    contractVersion: { type: "string", pattern: "^\\d+\\.\\d+(\\.\\d+)?$" },
    appId: { type: "string" },
    generatedAt: { type: "string" },
    nodes: {
      type: "array",
      items: {
        type: "object",
        required: ["type", "label", "group", "description", "ports", "config"],
        properties: {
          type: { type: "string", minLength: 1 },
          label: localizedText,
          group: localizedText,
          description: localizedText,
          ports: {
            type: "object",
            required: ["inputs", "outputs"],
            properties: {
              inputs: { type: "array", items: port },
              outputs: { type: "array", items: port }
            }
          },
          config: { type: "array", items: configField },
          icon: { type: "string" }
        }
      }
    },
    graphSchema: { type: "object" },
    factRules: { type: "array", items: { type: "string" } },
    validationRules: { type: "array", items: { type: "string" } },
    errorCodes: {
      type: "array",
      items: {
        type: "object",
        required: ["code", "message"],
        properties: {
          code: { type: "string", minLength: 1 },
          message: localizedText,
          guidance: localizedText
        }
      }
    }
  }
};
