import type { UiContract } from "./types.js";

export interface ValidateContractResult {
  valid: boolean;
  errors: string[];
}

const FIELD_TYPES = new Set(["string", "number", "boolean", "select", "text"]);
const VERSION_PATTERN = /^\d+\.\d+(\.\d+)?$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function checkLocalized(value: unknown, path: string, errors: string[]): void {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object {vi, en}`);
    return;
  }
  if (typeof value.vi !== "string") errors.push(`${path}.vi must be a string`);
  if (typeof value.en !== "string") errors.push(`${path}.en must be a string`);
}

function checkStringArray(value: unknown, path: string, errors: string[]): void {
  if (!Array.isArray(value)) {
    errors.push(`${path} must be an array of strings`);
    return;
  }
  value.forEach((item, i) => {
    if (typeof item !== "string") errors.push(`${path}[${i}] must be a string`);
  });
}

function checkPorts(value: unknown, path: string, errors: string[]): void {
  if (!Array.isArray(value)) {
    errors.push(`${path} must be an array`);
    return;
  }
  value.forEach((port, i) => {
    const p = `${path}[${i}]`;
    if (!isRecord(port)) {
      errors.push(`${p} must be an object`);
      return;
    }
    if (typeof port.kind !== "string" || port.kind.length === 0) {
      errors.push(`${p}.kind must be a non-empty string`);
    }
    checkLocalized(port.label, `${p}.label`, errors);
  });
}

/** optionsSource / secret / expression metadata shape (0.3.0). */
function checkFieldMeta(field: Record<string, unknown>, p: string, errors: string[]): void {
  // Present-but-null metadata (common from .NET serializers) means absent.
  if (field.secret !== undefined && field.secret !== null && typeof field.secret !== "boolean") {
    errors.push(`${p}.secret must be a boolean when present`);
  }
  if (field.optionsSource !== undefined && field.optionsSource !== null &&
      (typeof field.optionsSource !== "string" || field.optionsSource.length === 0)) {
    errors.push(`${p}.optionsSource must be a non-empty string when present`);
  }
  if (field.expression === undefined || field.expression === null) return;
  if (!isRecord(field.expression)) {
    errors.push(`${p}.expression must be an object {format, operators?}`);
    return;
  }
  const expr = field.expression;
  if (typeof expr.format !== "string" || expr.format.length === 0) {
    errors.push(`${p}.expression.format must be a non-empty string`);
  }
  if (expr.operators === undefined) return;
  if (!Array.isArray(expr.operators)) {
    errors.push(`${p}.expression.operators must be an array of strings`);
    return;
  }
  expr.operators.forEach((op, j) => {
    if (typeof op !== "string" || op.length === 0) {
      errors.push(`${p}.expression.operators[${j}] must be a non-empty string`);
    }
  });
}

function checkConfig(value: unknown, path: string, errors: string[]): void {
  if (!Array.isArray(value)) {
    errors.push(`${path} must be an array`);
    return;
  }
  const seenKeys = new Set<string>();
  value.forEach((field, i) => {
    const p = `${path}[${i}]`;
    if (!isRecord(field)) {
      errors.push(`${p} must be an object`);
      return;
    }
    if (typeof field.key !== "string" || field.key.length === 0) {
      errors.push(`${p}.key must be a non-empty string`);
    } else if (seenKeys.has(field.key)) {
      errors.push(`${p}.key duplicates config key "${field.key}"`);
    } else {
      seenKeys.add(field.key);
    }
    if (typeof field.type !== "string" || !FIELD_TYPES.has(field.type)) {
      errors.push(`${p}.type must be one of string|number|boolean|select|text`);
    }
    if (typeof field.required !== "boolean") {
      errors.push(`${p}.required must be a boolean`);
    }
    if (field.options !== undefined) {
      if (!Array.isArray(field.options)) {
        errors.push(`${p}.options must be an array`);
      } else {
        field.options.forEach((option, j) => {
          const ok =
            typeof option === "string" ||
            (isRecord(option) &&
              (typeof option.value === "string" ||
                typeof option.value === "number" ||
                typeof option.value === "boolean"));
          if (!ok) errors.push(`${p}.options[${j}] must be a string or {value, label?}`);
          if (isRecord(option) && option.label !== undefined) {
            checkLocalized(option.label, `${p}.options[${j}].label`, errors);
          }
        });
      }
    }
    checkFieldMeta(field, p, errors);
    if (field.validation !== undefined) {
      if (!isRecord(field.validation)) {
        errors.push(`${p}.validation must be an object`);
      } else {
        const v = field.validation;
        if (v.min !== undefined && typeof v.min !== "number") errors.push(`${p}.validation.min must be a number`);
        if (v.max !== undefined && typeof v.max !== "number") errors.push(`${p}.validation.max must be a number`);
        if (typeof v.min === "number" && typeof v.max === "number" && v.min > v.max) {
          errors.push(`${p}.validation.min must be <= max`);
        }
        if (v.pattern !== undefined) {
          if (typeof v.pattern !== "string") {
            errors.push(`${p}.validation.pattern must be a string`);
          } else {
            try {
              new RegExp(v.pattern);
            } catch {
              errors.push(`${p}.validation.pattern is not a valid regular expression`);
            }
          }
        }
        if (v.message !== undefined && typeof v.message !== "string") {
          checkLocalized(v.message, `${p}.validation.message`, errors);
        }
      }
    }
    checkLocalized(field.label, `${p}.label`, errors);
    checkLocalized(field.description, `${p}.description`, errors);
  });
}

/**
 * Hand-rolled, dependency-free structural validation of a UiContract payload.
 * Returns every problem found (path-prefixed) instead of failing fast.
 */
export function validateContract(data: unknown): ValidateContractResult {
  const errors: string[] = [];
  if (!isRecord(data)) {
    return { valid: false, errors: ["contract must be an object"] };
  }

  if (typeof data.contractVersion !== "string" || !VERSION_PATTERN.test(data.contractVersion)) {
    errors.push('contractVersion must be a version string like "1.0"');
  }
  if (data.appId !== undefined && typeof data.appId !== "string") {
    errors.push("appId must be a string when present");
  }
  if (data.generatedAt !== undefined && typeof data.generatedAt !== "string") {
    errors.push("generatedAt must be a string when present");
  }

  if (!Array.isArray(data.nodes)) {
    errors.push("nodes must be an array");
  } else {
    const seenTypes = new Set<string>();
    data.nodes.forEach((node, i) => {
      const p = `nodes[${i}]`;
      if (!isRecord(node)) {
        errors.push(`${p} must be an object`);
        return;
      }
      if (typeof node.type !== "string" || node.type.length === 0) {
        errors.push(`${p}.type must be a non-empty string`);
      } else if (seenTypes.has(node.type)) {
        errors.push(`${p}.type duplicates node type "${node.type}"`);
      } else {
        seenTypes.add(node.type);
      }
      checkLocalized(node.label, `${p}.label`, errors);
      checkLocalized(node.group, `${p}.group`, errors);
      checkLocalized(node.description, `${p}.description`, errors);
      if (!isRecord(node.ports)) {
        errors.push(`${p}.ports must be an object {inputs, outputs}`);
      } else {
        checkPorts(node.ports.inputs, `${p}.ports.inputs`, errors);
        checkPorts(node.ports.outputs, `${p}.ports.outputs`, errors);
      }
      checkConfig(node.config, `${p}.config`, errors);
      if (node.icon !== undefined && typeof node.icon !== "string") {
        errors.push(`${p}.icon must be a string when present`);
      }
    });
  }

  if (!isRecord(data.graphSchema)) {
    errors.push("graphSchema must be a JSON Schema object");
  }
  checkStringArray(data.factRules, "factRules", errors);
  checkStringArray(data.validationRules, "validationRules", errors);

  if (!Array.isArray(data.errorCodes)) {
    errors.push("errorCodes must be an array");
  } else {
    const seenCodes = new Set<string>();
    data.errorCodes.forEach((entry, i) => {
      const p = `errorCodes[${i}]`;
      if (!isRecord(entry)) {
        errors.push(`${p} must be an object`);
        return;
      }
      if (typeof entry.code !== "string" || entry.code.length === 0) {
        errors.push(`${p}.code must be a non-empty string`);
      } else if (seenCodes.has(entry.code)) {
        errors.push(`${p}.code duplicates error code "${entry.code}"`);
      } else {
        seenCodes.add(entry.code);
      }
      checkLocalized(entry.message, `${p}.message`, errors);
      if (entry.guidance !== undefined) checkLocalized(entry.guidance, `${p}.guidance`, errors);
    });
  }

  return { valid: errors.length === 0, errors };
}

/** Throws with all validation errors joined; returns the typed contract. */
export function assertContract(data: unknown): UiContract {
  const result = validateContract(data);
  if (!result.valid) {
    throw new Error(`Invalid UiContract: ${result.errors.join("; ")}`);
  }
  return data as UiContract;
}
