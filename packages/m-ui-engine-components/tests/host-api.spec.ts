import { describe, expect, it } from "vitest";
import type { UiContract, UiNodeDef } from "@muonroi/ui-engine-contract";
import {
  addNodeToGraph, applyFieldOverrides, buildFormFields, connectNodes,
  emptyGraph, factInsertFor, filterPaletteGroups, formatFactInsert,
  insertAtCursor, isEmptyishGraph, isLockedType, isTypeVisible,
  nodeRuleCode, nodeSummaryText, removeEdge, resolveReverseConnectKind,
  updateNodeLabel
} from "../src/index.js";
import { ContractSource } from "../src/base.js";

function def(type: string, outputs: string[], inputs = ["input"]): UiNodeDef {
  return {
    type,
    label: { vi: type, en: type },
    group: { vi: "Nhóm", en: "Group" },
    description: { vi: "", en: "" },
    icon: "box",
    ports: {
      inputs: inputs.map((kind) => ({ kind, label: { vi: kind, en: kind } })),
      outputs: outputs.map((kind) => ({ kind, label: { vi: kind, en: kind } }))
    },
    config: [
      {
        key: "url", type: "string", required: true,
        label: { vi: "URL", en: "URL" }, description: { vi: "", en: "" }
      },
      {
        key: "templateId", type: "string", required: false,
        label: { vi: "Mẫu", en: "Template" }, description: { vi: "", en: "" }
      },
      {
        key: "secret", type: "string", required: false,
        label: { vi: "Bí mật", en: "Secret" }, description: { vi: "", en: "" }
      }
    ]
  };
}

const triggerDef = def("webhook-trigger", ["dependsOn"], []);
const conditionDef = def("condition", ["true", "false"]);
const httpDef = def("http-request", ["dependsOn"]);
const contract: UiContract = {
  contractVersion: "1.0",
  nodes: [triggerDef, conditionDef, httpDef],
  graphSchema: {},
  factRules: [],
  validationRules: [],
  errorCodes: []
};

describe("palette type filter", () => {
  it("visibleTypes keeps only listed types, hiddenTypes removes", () => {
    const visible = filterPaletteGroups(contract, "", "vi", {
      visibleTypes: ["condition", "http-request"]
    });
    expect(visible.flatMap((g) => g.nodes.map((n) => n.type)))
      .toEqual(["condition", "http-request"]);
    const hidden = filterPaletteGroups(contract, "", "vi", {
      hiddenTypes: ["webhook-trigger"]
    });
    expect(hidden.flatMap((g) => g.nodes.map((n) => n.type)))
      .toEqual(["condition", "http-request"]);
    // visible + hidden compose; search still applies on top.
    const both = filterPaletteGroups(contract, "condition", "en", {
      visibleTypes: ["condition", "http-request"], hiddenTypes: ["http-request"]
    });
    expect(both.flatMap((g) => g.nodes.map((n) => n.type))).toEqual(["condition"]);
    expect(isTypeVisible("x", null)).toBe(true);
    expect(isTypeVisible("x", { visibleTypes: [] })).toBe(false);
  });
});

describe("reverse connect resolution", () => {
  it("plain node body -> dependsOn, branch body -> branch-port-required", () => {
    expect(resolveReverseConnectKind(httpDef, null)).toEqual({ ok: true, kind: "dependsOn" });
    expect(resolveReverseConnectKind(conditionDef, null))
      .toEqual({ ok: false, reason: "branch-port-required" });
    expect(resolveReverseConnectKind(conditionDef, "true")).toEqual({ ok: true, kind: "true" });
    expect(resolveReverseConnectKind(conditionDef, "false")).toEqual({ ok: true, kind: "false" });
    // No contract but existing branch edges mark the node as branch.
    expect(resolveReverseConnectKind(undefined, null, true).ok).toBe(false);
    expect(resolveReverseConnectKind(undefined, null)).toEqual({ ok: true, kind: "dependsOn" });
  });

  it("reverse-resolved kind connects through connectNodes", () => {
    let { graph } = addNodeToGraph(emptyGraph(), conditionDef, { id: "cond" });
    ({ graph } = addNodeToGraph(graph, httpDef, { id: "http" }));
    const resolved = resolveReverseConnectKind(conditionDef, "false");
    if (!resolved.ok) throw new Error("expected ok");
    const result = connectNodes(graph, "cond", "http", resolved.kind, contract);
    expect(result.ok).toBe(true);
    expect(result.graph.edges).toEqual([{ from: "cond", to: "http", kind: "false" }]);
  });
});

describe("canvas host-state helpers", () => {
  it("locked types, summary, ruleCode, empty-ish graphs", () => {
    expect(isLockedType(["pricing-start"], "pricing-start")).toBe(true);
    expect(isLockedType(["pricing-start"], "condition")).toBe(false);
    expect(isLockedType(null, "condition")).toBe(false);

    const { graph, node } = addNodeToGraph(emptyGraph(), triggerDef, { id: "trig" });
    expect(isEmptyishGraph(emptyGraph(), contract)).toBe(true);
    expect(isEmptyishGraph(graph, contract)).toBe(true); // single trigger
    expect(isEmptyishGraph(graph)).toBe(true); // type contains "trigger"
    const two = addNodeToGraph(graph, httpDef, { id: "http" }).graph;
    expect(isEmptyishGraph(two, contract)).toBe(false);
    const singleHttp = addNodeToGraph(emptyGraph(), httpDef).graph;
    expect(isEmptyishGraph(singleHttp, contract)).toBe(false);

    expect(nodeSummaryText(node, (n) => `Bước ${n.type}`)).toBe("Bước webhook-trigger");
    expect(nodeSummaryText(node, null)).toBe("");
    expect(nodeSummaryText(node, () => { throw new Error("boom"); })).toBe("");
    expect(nodeRuleCode({ ...node, metadata: { ruleCode: "PRICE-01" } })).toBe("PRICE-01");
    expect(nodeRuleCode(node)).toBe("");
  });

  it("removeEdge guards the index; updateNodeLabel is immutable", () => {
    let { graph } = addNodeToGraph(emptyGraph(), triggerDef, { id: "trig" });
    ({ graph } = addNodeToGraph(graph, httpDef, { id: "http" }));
    graph = connectNodes(graph, "trig", "http", "dependsOn", contract).graph;
    expect(removeEdge(graph, 0).edges).toEqual([]);
    expect(removeEdge(graph, 5).edges).toHaveLength(1);
    expect(removeEdge(graph, -1).edges).toHaveLength(1);
    const renamed = updateNodeLabel(graph, "http", "Gọi API");
    expect(renamed.nodes[1].label).toBe("Gọi API");
    expect(graph.nodes[1].label).not.toBe("Gọi API");
  });
});

describe("fact chips", () => {
  it("formats inserts per template and per field key", () => {
    expect(formatFactInsert("{{fact}}", "total")).toBe("{{total}}");
    expect(formatFactInsert("{fact}", "total")).toBe("{total}");
    expect(formatFactInsert("fact", "total")).toBe("total");
    expect(formatFactInsert(undefined, "total")).toBe("{{total}}");
    expect(factInsertFor("url", "total")).toBe("{{total}}");
    expect(factInsertFor("field", "tier")).toBe("tier"); // bare fact name
    expect(factInsertFor("formula", "total", { formula: "{fact}" })).toBe("{total}");
    expect(factInsertFor("anything", "total")).toBe("{{total}}");
  });

  it("inserts at the cursor, replacing the selection", () => {
    expect(insertAtCursor("Xin chào ", 9, 9, "{{name}}"))
      .toEqual({ value: "Xin chào {{name}}", cursor: 17 });
    expect(insertAtCursor("aXXb", 1, 3, "{{y}}"))
      .toEqual({ value: "a {{y}} b", cursor: 7 });
    expect(insertAtCursor("abc", null, null, "d"))
      .toEqual({ value: "abc d", cursor: 5 });
    expect(insertAtCursor("abc", 99, 99, "d"))
      .toEqual({ value: "abc d", cursor: 5 });
  });

  it("pads chip inserts so tokens never stick to neighbouring words", () => {
    // Caret at the start of a formula: "total" + "price…" needs a space.
    expect(insertAtCursor("price * 1.05", 0, 0, "total").value)
      .toBe("total price * 1.05");
    expect(insertAtCursor("price *", 7, 7, "total").value).toBe("price * total");
    expect(insertAtCursor("price*", 6, 6, "total").value).toBe("price* total");
    expect(insertAtCursor("https://x.test/", 15, 15, "{{id}}").value)
      .toBe("https://x.test/{{id}}");
    expect(insertAtCursor("Xin chào", 8, 8, "{{name}}").value)
      .toBe("Xin chào {{name}}");
    expect(insertAtCursor("total", 5, 5, " * ").value).toBe("total * ");
  });
});

describe("field overrides", () => {
  it("fieldOptions turn a text field into a select; visibility hides", () => {
    const fields = buildFormFields(httpDef, { templateId: "tpl-1" }, "vi");
    const overridden = applyFieldOverrides(fields, {
      fieldOptions: {
        templateId: [{ value: "tpl-1", label: "Hoá đơn" }, "tpl-2"]
      },
      fieldVisibility: { secret: false }
    });
    expect(overridden.map((f) => f.key)).toEqual(["url", "templateId"]);
    const tpl = overridden.find((f) => f.key === "templateId");
    expect(tpl?.type).toBe("select");
    expect(tpl?.options).toEqual([
      { value: "tpl-1", label: "Hoá đơn" },
      { value: "tpl-2", label: "tpl-2" }
    ]);
    // Original fields untouched.
    expect(fields.find((f) => f.key === "templateId")?.type).toBe("text");
    expect(applyFieldOverrides(fields, null)).toBe(fields);
    expect(applyFieldOverrides(fields, { fieldVisibility: { url: true } }))
      .toHaveLength(3);
  });
});

describe("contract source events", () => {
  it("setContract fires onLoaded; clearing does not", () => {
    const loaded: UiContract[] = [];
    const errors: string[] = [];
    const source = new ContractSource(() => undefined, {
      onLoaded: (c) => loaded.push(c),
      onError: (e) => errors.push(e)
    });
    source.setContract(contract);
    expect(loaded).toEqual([contract]);
    source.setContract(null);
    expect(loaded).toHaveLength(1);
    expect(errors).toEqual([]);
    expect(source.contract).toBeNull();
  });
});

describe("canvas empty-hint regression", () => {
  it("hidden empty hint is display:none (flex must not override [hidden])", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("../src/mu-workflow-canvas.ts", import.meta.url), "utf8");
    expect(src).toContain(".empty[hidden] { display: none; }");
  });
});
