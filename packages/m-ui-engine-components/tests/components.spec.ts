import { describe, expect, it } from "vitest";
import type { UiContract, UiNodeDef } from "@muonroi/ui-engine-contract";
import {
  addNodeToGraph, buildFormFields, coerceFieldValue, connectNodes,
  defineMuComponents, duplicateNode, emptyGraph, fieldTypeFor,
  filterPaletteGroups, foldSearchText, isBranchDef, moveNode, removeNode,
  updateNodeConfig, validateFormFields
} from "../src/index.js";

const triggerDef: UiNodeDef = {
  type: "webhook-trigger",
  label: { vi: "Nhận webhook", en: "Receive webhook" },
  group: { vi: "Bắt đầu", en: "Start" },
  description: { vi: "Hệ thống khác gửi dữ liệu tới", en: "Another system sends data" },
  icon: "link",
  ports: {
    inputs: [],
    outputs: [{ kind: "dependsOn", label: { vi: "Tiếp theo", en: "Next" } }]
  },
  config: [
    {
      key: "secret", type: "string", required: false, default: "",
      label: { vi: "Khoá bí mật", en: "Secret" },
      description: { vi: "Tuỳ chọn", en: "Optional" }
    }
  ]
};

const conditionDef: UiNodeDef = {
  type: "condition",
  label: { vi: "Điều kiện Đúng/Sai", en: "True/False condition" },
  group: { vi: "Kiểm tra & rẽ nhánh", en: "Check & branch" },
  description: { vi: "Rẽ nhánh theo dữ liệu", en: "Branch on data" },
  icon: "branch",
  ports: {
    inputs: [{ kind: "input", label: { vi: "Đầu vào", en: "Input" } }],
    outputs: [
      { kind: "true", label: { vi: "Đúng", en: "True" } },
      { kind: "false", label: { vi: "Sai", en: "False" } }
    ]
  },
  config: [
    {
      key: "field", type: "string", required: true, default: "tier",
      label: { vi: "Trường dữ liệu", en: "Field" },
      description: { vi: "Ví dụ tier", en: "e.g. tier" }
    },
    {
      key: "operator", type: "string", required: true, default: "eq",
      options: ["eq", "gt", "lt"],
      label: { vi: "So sánh", en: "Operator" },
      description: { vi: "", en: "" }
    },
    {
      key: "threshold", type: "number", required: false, default: 100,
      validation: { min: 0, max: 1000 },
      label: { vi: "Ngưỡng", en: "Threshold" },
      description: { vi: "", en: "" }
    },
    {
      key: "message", type: "string", required: false,
      label: { vi: "Thông điệp", en: "Message" },
      description: { vi: "", en: "" }
    },
    {
      key: "enabled", type: "boolean", required: false, default: true,
      label: { vi: "Bật", en: "Enabled" },
      description: { vi: "", en: "" }
    }
  ]
};

const notifyDef: UiNodeDef = {
  type: "notification",
  label: { vi: "Gửi thông báo", en: "Send notification" },
  group: { vi: "Hành động", en: "Actions" },
  description: { vi: "Ghi vào hộp thư đi", en: "Writes to the outbox" },
  icon: "bell",
  ports: {
    inputs: [{ kind: "input", label: { vi: "Đầu vào", en: "Input" } }],
    outputs: [{ kind: "dependsOn", label: { vi: "Tiếp theo", en: "Next" } }]
  },
  config: []
};

const endDef: UiNodeDef = {
  ...notifyDef,
  type: "end",
  label: { vi: "Kết thúc", en: "End" },
  ports: { inputs: notifyDef.ports.inputs, outputs: [] }
};

const contract: UiContract = {
  contractVersion: "1.0",
  nodes: [triggerDef, conditionDef, notifyDef, endDef],
  graphSchema: {},
  factRules: [],
  validationRules: [],
  errorCodes: []
};

describe("graph ops", () => {
  it("adds nodes with contract defaults and localized labels", () => {
    const { graph, node } = addNodeToGraph(emptyGraph(), conditionDef, { lang: "vi" });
    expect(graph.nodes).toHaveLength(1);
    expect(node.label).toBe("Điều kiện Đúng/Sai");
    expect(node.config).toEqual({ field: "tier", operator: "eq", threshold: 100, enabled: true });
  });

  it("connects plain and branch (true/false) edges", () => {
    let { graph, node: trigger } = addNodeToGraph(emptyGraph(), triggerDef);
    ({ graph } = addNodeToGraph(graph, conditionDef, { id: "cond" }));
    ({ graph } = addNodeToGraph(graph, notifyDef, { id: "yes" }));
    ({ graph } = addNodeToGraph(graph, endDef, { id: "no" }));
    expect(connectNodes(graph, trigger.id, "cond", "dependsOn", contract).ok).toBe(true);
    graph = connectNodes(graph, trigger.id, "cond", "dependsOn", contract).graph;
    graph = connectNodes(graph, "cond", "yes", "true", contract).graph;
    const done = connectNodes(graph, "cond", "no", "false", contract);
    expect(done.ok).toBe(true);
    expect(done.graph.edges.map((e) => e.kind)).toEqual(["dependsOn", "true", "false"]);
    expect(isBranchDef(conditionDef)).toBe(true);
  });

  it("rejects self, duplicate, trigger-input, terminal-output and bad kind", () => {
    let { graph } = addNodeToGraph(emptyGraph(), triggerDef, { id: "trig" });
    ({ graph } = addNodeToGraph(graph, conditionDef, { id: "cond" }));
    ({ graph } = addNodeToGraph(graph, endDef, { id: "end" }));
    expect(connectNodes(graph, "cond", "cond", "true", contract).reason).toBe("self");
    expect(connectNodes(graph, "cond", "trig", "true", contract).reason).toBe("no-input");
    expect(connectNodes(graph, "end", "cond", "dependsOn", contract).reason).toBe("no-output");
    expect(connectNodes(graph, "cond", "end", "dependsOn", contract).reason).toBe("invalid-kind");
    expect(connectNodes(graph, "cond", "missing", "true", contract).reason).toBe("unknown-node");
    const once = connectNodes(graph, "trig", "cond", "dependsOn", contract);
    expect(connectNodes(once.graph, "trig", "cond", "dependsOn", contract).reason).toBe("duplicate");
  });

  it("duplicates a node without copying edges, and removes cleanly", () => {
    let { graph } = addNodeToGraph(emptyGraph(), conditionDef, { id: "cond", x: 10, y: 20 });
    ({ graph } = addNodeToGraph(graph, notifyDef, { id: "note" }));
    graph = connectNodes(graph, "cond", "note", "true", contract).graph;
    const dup = duplicateNode(graph, "cond");
    expect(dup.node).not.toBeNull();
    expect(dup.node?.id).not.toBe("cond");
    expect(dup.node?.x).toBe(46);
    expect(dup.graph.nodes).toHaveLength(3);
    expect(dup.graph.edges).toHaveLength(1);
    // Config is deep-copied.
    dup.node!.config.field = "total";
    expect(graph.nodes[0].config.field).toBe("tier");
    const removed = removeNode(dup.graph, "cond");
    expect(removed.nodes.map((n) => n.id)).not.toContain("cond");
    expect(removed.edges).toHaveLength(0);
  });

  it("moves and reconfigures immutably", () => {
    const { graph } = addNodeToGraph(emptyGraph(), conditionDef, { id: "cond" });
    const moved = moveNode(graph, "cond", 300, 240);
    expect(moved.nodes[0]).toMatchObject({ x: 300, y: 240 });
    expect(graph.nodes[0].x).not.toBe(300);
    const edited = updateNodeConfig(moved, "cond", { threshold: 5 });
    expect(edited.nodes[0].config).toMatchObject({ threshold: 5, field: "tier" });
  });

  it("inserts after a node, rewiring outgoing edges", () => {
    let { graph } = addNodeToGraph(emptyGraph(), triggerDef, { id: "trig" });
    ({ graph } = addNodeToGraph(graph, endDef, { id: "end" }));
    graph = connectNodes(graph, "trig", "end", "dependsOn", contract).graph;
    const inserted = addNodeToGraph(graph, notifyDef, { id: "mid", afterId: "trig" });
    expect(inserted.graph.edges).toEqual([
      { from: "trig", to: "mid", kind: "dependsOn" },
      { from: "mid", to: "end", kind: "dependsOn" }
    ]);
  });
});

describe("schema form generation", () => {
  it("maps contract field types to form controls", () => {
    const fields = buildFormFields(conditionDef, { field: "total" }, "vi");
    expect(fields.map((f) => [f.key, f.type])).toEqual([
      ["field", "text"],
      ["operator", "select"], // string + options -> select
      ["threshold", "number"],
      ["message", "textarea"], // long-form key
      ["enabled", "boolean"]
    ]);
    expect(fields[0].value).toBe("total"); // config wins over default
    expect(fields[1].options.map((o) => o.value)).toEqual(["eq", "gt", "lt"]);
    expect(fields[1].label).toBe("So sánh");
    expect(fieldTypeFor({ ...conditionDef.config[0], type: "text" })).toBe("textarea");
    expect(fieldTypeFor({ ...conditionDef.config[0], type: "select" })).toBe("select");
  });

  it("a backend-added field appears automatically", () => {
    const extended: UiNodeDef = {
      ...conditionDef,
      config: [...conditionDef.config, {
        key: "brandNew", type: "string", required: false, default: "x",
        label: { vi: "Trường mới", en: "Brand new" },
        description: { vi: "", en: "" }
      }]
    };
    const fields = buildFormFields(extended, {}, "en");
    expect(fields.at(-1)).toMatchObject({ key: "brandNew", label: "Brand new", value: "x" });
  });

  it("coerces raw form values and validates required/min/max", () => {
    const fields = buildFormFields(conditionDef, {}, "vi");
    const byKey = Object.fromEntries(fields.map((f) => [f.key, f]));
    expect(coerceFieldValue(byKey.threshold, "42")).toBe(42);
    expect(coerceFieldValue(byKey.threshold, "")).toBeNull();
    expect(coerceFieldValue(byKey.enabled, "true")).toBe(true);
    expect(coerceFieldValue(byKey.operator, "gt")).toBe("gt");

    const invalid = buildFormFields(conditionDef, { field: "", threshold: 5000 }, "vi");
    const errors = validateFormFields(invalid, "vi");
    expect(errors.map((e) => e.key)).toEqual(["field", "threshold"]);
    expect(validateFormFields(buildFormFields(conditionDef, {}, "vi"), "vi")).toEqual([]);
  });
});

describe("palette grouping + search", () => {
  it("groups by contract group, preserving order", () => {
    const groups = filterPaletteGroups(contract, "", "vi");
    expect(groups.map((g) => g.group.vi)).toEqual(["Bắt đầu", "Kiểm tra & rẽ nhánh", "Hành động"]);
    expect(groups[2].nodes.map((n) => n.type)).toEqual(["notification", "end"]);
  });

  it("searches diacritic-insensitively across languages", () => {
    expect(foldSearchText("Điều kiện Đúng")).toBe("dieu kien dung");
    const byVi = filterPaletteGroups(contract, "dieu kien", "vi");
    expect(byVi.flatMap((g) => g.nodes.map((n) => n.type))).toEqual(["condition"]);
    const byEn = filterPaletteGroups(contract, "webhook", "en");
    expect(byEn.flatMap((g) => g.nodes.map((n) => n.type))).toEqual(["webhook-trigger"]);
    expect(filterPaletteGroups(contract, "khong-co", "vi")).toEqual([]);
    expect(filterPaletteGroups(null, "", "vi")).toEqual([]);
  });
});

describe("registration", () => {
  it("is a safe no-op without a DOM", () => {
    expect(() => defineMuComponents()).not.toThrow();
  });
});

describe("i18n robustness (regression: reading 'vi' of undefined)", () => {
  it("t() never throws on a missing key", async () => {
    const { t } = await import("../src/i18n.js");
    expect(t("vi", "connectHint")).toContain("Kéo");
    // Simulates a stale cached i18n module missing newer keys.
    expect(t("vi", "noSuchKey" as never)).toBe("noSuchKey");
  });
  it("localized() tolerates undefined/string/partial labels", async () => {
    const { localized } = await import("../src/i18n.js");
    expect(localized(undefined, "vi")).toBe("");
    expect(localized("Nhãn", "vi")).toBe("Nhãn");
    expect(localized({ en: "Only EN" } as never, "vi")).toBe("Only EN");
  });
  it("palette search tolerates nodes missing label/description/group", async () => {
    const { filterPaletteGroups } = await import("../src/palette.js");
    const contract = { contractVersion: "x", nodes: [
      { type: "a" }, { type: "b", label: { vi: "B" }, group: { vi: "G", en: "G" } }
    ] } as never;
    expect(() => filterPaletteGroups(contract, "b", "vi")).not.toThrow();
  });
});
