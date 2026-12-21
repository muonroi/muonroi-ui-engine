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
