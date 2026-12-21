import { describe, expect, it } from "vitest";
import type { UiNodeDef } from "@muonroi/ui-engine-contract";
import {
  buildFormFields, fieldTypeFor, normalizeOptions, operatorInsert,
  validateExpression, validateFormFields
} from "../src/index.js";

const facts = ["total", "tier", "order.total", "discount"];

describe("validateExpression: templated {{fact}}", () => {
  const meta = { format: "{{fact}}" };

  it("accepts known facts and plain text", () => {
    expect(validateExpression("Tổng: {{total}} cho {{tier}}", meta, facts)).toEqual([]);
    expect(validateExpression("không có placeholder", meta, facts)).toEqual([]);
    expect(validateExpression("", meta, facts)).toEqual([]);
    expect(validateExpression("{{order.total}}", meta, facts)).toEqual([]);
  });

  it("names the unknown fact", () => {
    const errors = validateExpression("Xin chào {{tenKhach}}", meta, facts, "vi");
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("tenKhach");
    expect(validateExpression("{{nope}}", meta, facts, "en")[0]).toContain("nope");
  });

  it("reports unbalanced braces with position", () => {
    const unclosed = validateExpression("abc {{total", meta, facts, "vi");
    expect(unclosed[0]).toContain("}}");
    expect(unclosed[0]).toContain("vị trí 5");
    const stray = validateExpression("abc }}", meta, facts, "en");
    expect(stray[0]).toContain("position 5");
    expect(validateExpression("{{}}", meta, facts)[0]).toContain("{{}}");
  });

  it("skips unknown-fact checks when no facts are known", () => {
    expect(validateExpression("{{anything}}", meta, [])).toEqual([]);
    expect(validateExpression("{{anything", meta, [])).toHaveLength(1); // syntax still checked
  });
});

describe("validateExpression: braced {fact}", () => {
  const meta = { format: "{fact}" };
  it("checks placeholders", () => {
    expect(validateExpression("{total} * 2", meta, facts)).toEqual([]);
    expect(validateExpression("{sai}", meta, facts)[0]).toContain("sai");
    expect(validateExpression("{total", meta, facts)).toHaveLength(1);
  });
});

describe("validateExpression: bare formula (fact)", () => {
  const meta = { format: "fact", operators: ["+", "*", ">="] };

  it("accepts formulas with facts, numbers, functions, strings", () => {
    expect(validateExpression("total * 0.9 + round(discount)", meta, facts)).toEqual([]);
    expect(validateExpression("max(total, 100) >= 50", meta, facts)).toEqual([]);
    expect(validateExpression("tier", meta, facts)).toEqual([]); // bare fact name
    expect(validateExpression("order.total / 1e3", meta, facts)).toEqual([]);
    expect(validateExpression("tier == 'gold'", meta, facts)).toEqual([]);
  });

  it("names unknown identifiers, once each", () => {
    const errors = validateExpression("gia * soLuong + gia", meta, facts, "vi");
    expect(errors).toHaveLength(2);
    expect(errors[0]).toContain("gia");
    expect(errors[1]).toContain("soLuong");
  });

  it("reports unbalanced parens and stray characters with position", () => {
    expect(validateExpression("(total + 1", meta, facts, "vi")[0]).toContain("vị trí 1");
    expect(validateExpression("total + 1)", meta, facts, "en")[0]).toContain("position 10");
    const stray = validateExpression("total $ 2", meta, facts, "vi");
    expect(stray.some((e) => e.includes("$") && e.includes("vị trí 7"))).toBe(true);
  });

  it("rejects unsupported functions, naming them", () => {
    expect(validateExpression("sqrt(total)", meta, facts)[0]).toContain("sqrt");
  });

  it("no meta / empty value is always valid", () => {
    expect(validateExpression("whatever $", undefined, facts)).toEqual([]);
    expect(validateExpression(null, meta, facts)).toEqual([]);
  });
});

describe("operatorInsert", () => {
  it("pads symbolic and word operators, not brackets/commas", () => {
    expect(operatorInsert("+")).toBe(" + ");
    expect(operatorInsert(">=")).toBe(" >= ");
    expect(operatorInsert("and")).toBe(" and ");
    expect(operatorInsert("(")).toBe("(");
    expect(operatorInsert(")")).toBe(")");
    expect(operatorInsert(",")).toBe(", ");
    expect(operatorInsert(" + ")).toBe(" + "); // already padded: untouched
  });
});

const def: UiNodeDef = {
  type: "condition",
  label: { vi: "Điều kiện", en: "Condition" },
  group: { vi: "Logic", en: "Logic" },
  description: { vi: "", en: "" },
  ports: { inputs: [], outputs: [] },
  config: [
    {
      key: "operator", type: "select", required: true, default: "gte",
      options: [
        { value: "gte", label: { vi: "Lớn hơn hoặc bằng", en: "Greater than or equal" } },
        { value: "eq", label: { vi: "Bằng", en: "Equal" } },
        "legacy"
      ],
      label: { vi: "So sánh", en: "Operator" }, description: { vi: "", en: "" }
    },
    {
      key: "customFormula", type: "text", required: false,
      expression: { format: "fact", operators: ["+", "*"] },
      label: { vi: "Công thức", en: "Formula" }, description: { vi: "", en: "" }
    },
    {
      key: "tableId", type: "string", required: false, optionsSource: "decisionTables",
      label: { vi: "Bảng", en: "Table" }, description: { vi: "", en: "" }
    },
    {
      key: "secret", type: "string", required: false, secret: true,
      label: { vi: "Khoá bí mật", en: "Secret" }, description: { vi: "", en: "" }
    }
  ]
};

describe("form schema: expression / optionsSource / secret / labeled options", () => {
  it("passes metadata through and picks select for optionsSource", () => {
    const fields = buildFormFields(def, {}, "vi");
    expect(fields.find((f) => f.key === "customFormula")?.expression)
      .toEqual({ format: "fact", operators: ["+", "*"] });
    const table = fields.find((f) => f.key === "tableId");
    expect(table?.optionsSource).toBe("decisionTables");
    expect(table?.type).toBe("select");
    expect(fields.find((f) => f.key === "secret")?.secret).toBe(true);
    expect(fieldTypeFor(def.config[3]!)).toBe("text");
  });

  it("normalizeOptions shows localized labels, keeps raw values", () => {
    const vi = normalizeOptions(def.config[0]!, "vi");
    expect(vi[0]).toEqual({ value: "gte", label: "Lớn hơn hoặc bằng" });
    expect(vi[2]).toEqual({ value: "legacy", label: "legacy" }); // raw string still works
    const en = normalizeOptions(def.config[0]!, "en");
    expect(en[0]).toEqual({ value: "gte", label: "Greater than or equal" });
  });

  it("validateFormFields adds expression errors under the field key", () => {
    const fields = buildFormFields(def, { customFormula: "gia * 2" }, "vi");
    const errors = validateFormFields(fields, "vi", facts);
    expect(errors).toEqual([
      { key: "customFormula", message: expect.stringContaining("gia") }
    ]);
    const ok = buildFormFields(def, { customFormula: "total * 2" }, "vi");
    expect(validateFormFields(ok, "vi", facts)).toEqual([]);
  });
});
