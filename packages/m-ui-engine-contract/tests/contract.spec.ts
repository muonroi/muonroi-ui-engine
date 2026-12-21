import { describe, expect, it } from "vitest";
import {
  CONTRACT_VERSION_SUPPORTED,
  assertContract,
  clearContractCache,
  loadContract,
  nodeByType,
  paletteGroups,
  uiContractJsonSchema,
  validateContract,
  type ContractFetchImpl,
  type UiContract
} from "../src/index.js";

function validContract(overrides: Partial<UiContract> = {}): UiContract {
  return {
    contractVersion: "1.0",
    appId: "demo",
    nodes: [
      {
        type: "condition",
        label: { vi: "Điều kiện", en: "Condition" },
        group: { vi: "Logic", en: "Logic" },
        description: { vi: "Rẽ nhánh", en: "Branch" },
        ports: {
          inputs: [{ kind: "input", label: { vi: "Vào", en: "In" } }],
          outputs: [
            { kind: "true", label: { vi: "Đúng", en: "True" } },
            { kind: "false", label: { vi: "Sai", en: "False" } }
          ]
        },
        config: [
          {
            key: "expression",
            type: "text",
            required: true,
            label: { vi: "Biểu thức", en: "Expression" },
            description: { vi: "Điều kiện", en: "Condition expression" },
            example: "total > 100"
          }
        ],
        icon: "branch"
      },
      {
        type: "set-fact",
        label: { vi: "Gán fact", en: "Set fact" },
        group: { vi: "Logic", en: "Logic" },
        description: { vi: "Gán giá trị", en: "Assign a value" },
        ports: { inputs: [], outputs: [{ kind: "output", label: { vi: "Ra", en: "Out" } }] },
        config: []
      },
      {
        type: "http-request",
        label: { vi: "Gọi HTTP", en: "HTTP request" },
        group: { vi: "Tích hợp", en: "Integration" },
        description: { vi: "Gọi API ngoài", en: "Call an external API" },
        ports: { inputs: [], outputs: [] },
        config: [
          {
            key: "method",
            type: "select",
            required: false,
            default: "GET",
            options: ["GET", { value: "POST", label: { vi: "POST", en: "POST" } }],
            validation: { pattern: "^(GET|POST)$" },
            label: { vi: "Phương thức", en: "Method" },
            description: { vi: "HTTP method", en: "HTTP method" }
          }
        ]
      }
    ],
    graphSchema: { type: "object", properties: { nodes: { type: "array" } } },
    factRules: ["Fact names are dot paths"],
    validationRules: ["Every node id must be unique"],
    errorCodes: [
      {
        code: "NODE_NOT_FOUND",
        message: { vi: "Không tìm thấy node", en: "Node not found" },
        guidance: { vi: "Kiểm tra type", en: "Check the node type" }
      }
    ],
    ...overrides
  };
}

function stubResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (name: string) => lower[name.toLowerCase()] ?? null },
    json: async () => body
  };
}

describe("validateContract", () => {
  it("accepts a well-formed contract", () => {
    expect(validateContract(validContract())).toEqual({ valid: true, errors: [] });
    expect(assertContract(validContract()).contractVersion).toBe(CONTRACT_VERSION_SUPPORTED);
  });

  it("rejects non-objects and reports path-prefixed errors", () => {
    expect(validateContract(null).valid).toBe(false);
    const bad = validContract() as unknown as Record<string, unknown>;
    bad.contractVersion = "v1";
    bad.nodes = [{ type: "x" }, { type: "x" }];
    bad.graphSchema = "nope";
    bad.factRules = [42];
    const result = validateContract(bad);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.startsWith("contractVersion"))).toBe(true);
    expect(result.errors.some((e) => e.includes("duplicates node type"))).toBe(true);
    expect(result.errors.some((e) => e.startsWith("graphSchema"))).toBe(true);
    expect(result.errors.some((e) => e.startsWith("factRules[0]"))).toBe(true);
    expect(() => assertContract(bad)).toThrowError(/Invalid UiContract/);
  });

  it("rejects bad config field types and invalid regex patterns", () => {
    const bad = validContract();
    (bad.nodes[0]!.config[0] as { type: string }).type = "date";
    bad.nodes[2]!.config[0]!.validation = { pattern: "([", min: 5, max: 1 };
    const result = validateContract(bad);
    expect(result.errors.some((e) => e.includes("config[0].type"))).toBe(true);
    expect(result.errors.some((e) => e.includes("not a valid regular expression"))).toBe(true);
    expect(result.errors.some((e) => e.includes("min must be <= max"))).toBe(true);
  });

  it("exports a JSON schema describing the contract", () => {
    expect(uiContractJsonSchema.type).toBe("object");
    expect(uiContractJsonSchema.required).toContain("nodes");
  });
});

describe("field metadata: optionsSource / expression / labeled options (0.3.0)", () => {
  function withFieldMeta(): UiContract {
    const contract = validContract();
    contract.nodes[0]!.config[0]!.expression = {
      format: "fact",
      operators: ["+", "*", ">="]
    };
    contract.nodes[0]!.config.push(
      {
        key: "tableId",
        type: "select",
        required: true,
        optionsSource: "decisionTables",
        label: { vi: "Bảng quyết định", en: "Decision table" },
        description: { vi: "", en: "" }
      },
      {
        key: "operator",
        type: "select",
        required: true,
        default: "gte",
        options: [
          { value: "gte", label: { vi: "Lớn hơn hoặc bằng", en: "Greater than or equal" } },
          { value: "eq", label: { vi: "Bằng", en: "Equal" } },
          "legacy-raw"
        ],
        label: { vi: "So sánh", en: "Operator" },
        description: { vi: "", en: "" }
      }
    );
    return contract;
  }

  it("accepts and preserves optionsSource, expression and labeled options", () => {
    const contract = withFieldMeta();
    expect(validateContract(contract)).toEqual({ valid: true, errors: [] });
    // assert/load return the payload untouched: nothing is stripped.
    const asserted = assertContract(JSON.parse(JSON.stringify(contract)) as unknown);
    const fields = asserted.nodes[0]!.config;
    expect(fields[0]!.expression).toEqual({ format: "fact", operators: ["+", "*", ">="] });
    expect(fields[1]!.optionsSource).toBe("decisionTables");
    expect(fields[2]!.options?.[0]).toEqual({
      value: "gte",
      label: { vi: "Lớn hơn hoặc bằng", en: "Greater than or equal" }
    });
  });

  it("loadContract keeps the new field metadata", async () => {
    clearContractCache();
    const fetchImpl: ContractFetchImpl = async () =>
      stubResponse(200, withFieldMeta(), { ETag: '"meta"' });
    const { contract } = await loadContract("https://demo.test/meta", { fetchImpl });
    expect(contract.nodes[0]!.config[0]!.expression?.format).toBe("fact");
    expect(contract.nodes[0]!.config[1]!.optionsSource).toBe("decisionTables");
  });

  it("treats present-but-null metadata as absent (.NET serializers)", () => {
    const c = structuredClone(withFieldMeta()) as unknown as Record<string, any>;
    c.nodes[0].config[0].optionsSource = null;
    c.nodes[0].config[0].expression = null;
    c.nodes[0].config[0].secret = null;
    expect(validateContract(c)).toEqual({ valid: true, errors: [] });
  });

  it("rejects malformed optionsSource / expression with paths", () => {
    const bad = withFieldMeta() as unknown as {
      nodes: Array<{ config: Array<Record<string, unknown>> }>;
    };
    bad.nodes[0]!.config[0]!.expression = { format: "", operators: ["+", 42] };
    bad.nodes[0]!.config[1]!.optionsSource = 7;
    const result = validateContract(bad);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("config[0].expression.format"))).toBe(true);
    expect(result.errors.some((e) => e.includes("config[0].expression.operators[1]"))).toBe(true);
    expect(result.errors.some((e) => e.includes("config[1].optionsSource"))).toBe(true);

    const bad2 = withFieldMeta() as unknown as {
      nodes: Array<{ config: Array<Record<string, unknown>> }>;
    };
    bad2.nodes[0]!.config[0]!.expression = "fact";
    expect(validateContract(bad2).errors.some((e) => e.includes(".expression must be an object")))
      .toBe(true);
  });

  it("accepts and preserves secret fields, rejects non-boolean secret", () => {
    const contract = withFieldMeta();
    contract.nodes[0]!.config.push({
      key: "webhookSecret",
      type: "string",
      required: false,
      secret: true,
      label: { vi: "Khoá bí mật", en: "Secret" },
      description: { vi: "", en: "" }
    });
    expect(validateContract(contract)).toEqual({ valid: true, errors: [] });
    const asserted = assertContract(JSON.parse(JSON.stringify(contract)) as unknown);
    expect(asserted.nodes[0]!.config.at(-1)!.secret).toBe(true);
    expect(JSON.stringify(uiContractJsonSchema)).toContain('"secret"');

    const bad = contract as unknown as {
      nodes: Array<{ config: Array<Record<string, unknown>> }>;
    };
    bad.nodes[0]!.config.at(-1)!.secret = "yes";
    expect(validateContract(bad).errors.some((e) => e.includes(".secret must be a boolean")))
      .toBe(true);
  });

  it("JSON schema describes optionsSource and expression", () => {
    const schema = JSON.stringify(uiContractJsonSchema);
    expect(schema).toContain('"optionsSource"');
    expect(schema).toContain('"expression"');
    expect(schema).toContain('"operators"');
  });
});

describe("helpers", () => {
  it("nodeByType and paletteGroups preserve order", () => {
    const contract = validContract();
    expect(nodeByType(contract, "condition")?.icon).toBe("branch");
    expect(nodeByType(contract, "missing")).toBeUndefined();
    const groups = paletteGroups(contract);
    expect(groups.map((g) => g.group.en)).toEqual(["Logic", "Integration"]);
    expect(groups[0]!.nodes.map((n) => n.type)).toEqual(["condition", "set-fact"]);
  });
});

describe("loadContract", () => {
  it("loads a 200 response, validates it and caches the ETag", async () => {
    clearContractCache();
    const calls: Array<{ url: string; headers?: Record<string, string> }> = [];
    const fetchImpl: ContractFetchImpl = async (url, init) => {
      calls.push({ url, headers: init?.headers });
      if (calls.length === 2) return stubResponse(304, null);
      return stubResponse(200, validContract(), { ETag: '"abc"' });
    };

    const first = await loadContract("https://demo.test/api/ui/contract", { fetchImpl });
    expect(first.fromCache).toBe(false);
    expect(first.etag).toBe('"abc"');
    expect(first.contract.nodes).toHaveLength(3);

    const second = await loadContract("https://demo.test/api/ui/contract", { fetchImpl });
    expect(calls[1]!.headers?.["If-None-Match"]).toBe('"abc"');
    expect(second.fromCache).toBe(true);
    expect(second.contract).toBe(first.contract);
  });

  it("throws a clear error on unsupported major version", async () => {
    const fetchImpl: ContractFetchImpl = async () =>
      stubResponse(200, validContract({ contractVersion: "2.0" }), { ETag: '"x"' });
    await expect(
      loadContract("https://demo.test/v2", { fetchImpl, cache: false })
    ).rejects.toThrowError(/Unsupported UiContract major version.*2\.0.*supports major 1/);
  });

  it("throws on HTTP errors and invalid payloads", async () => {
    const notFound: ContractFetchImpl = async () => stubResponse(404, { error: "nope" });
    await expect(loadContract("https://demo.test/404", { fetchImpl: notFound, cache: false })).rejects.toThrowError(
      /HTTP 404/
    );
    const invalid: ContractFetchImpl = async () => stubResponse(200, { contractVersion: "1.0" });
    await expect(loadContract("https://demo.test/bad", { fetchImpl: invalid, cache: false })).rejects.toThrowError(
      /Invalid UiContract/
    );
  });
});
