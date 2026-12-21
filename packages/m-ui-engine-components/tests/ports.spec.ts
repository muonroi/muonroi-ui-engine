// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { UiContract, UiNodeDef } from "@muonroi/ui-engine-contract";
import {
  addNodeToGraph, connectNodes, defineMuComponents, emptyGraph,
  filterPaletteGroups, iconSvg, isBranchDef, MU_ICON_NAMES,
  outputEdgeColor, outputPortAnchorFraction, outputPortColor,
  outputPortFraction, outputPortLabel, portLabelText, resolveOutputPorts,
  resolveReverseConnectKind, type MuWorkflowGraph
} from "../src/index.js";
import type { MuWorkflowCanvas } from "../src/mu-workflow-canvas.js";

const input = [{ kind: "input", label: { vi: "Đầu vào", en: "Input" } }];
const plainOut = [{ kind: "dependsOn", label: { vi: "Tiếp theo", en: "Next" } }];

function def(
  type: string,
  outputs: UiNodeDef["ports"]["outputs"],
  icon?: string
): UiNodeDef {
  return {
    type,
    label: { vi: type, en: type },
    group: { vi: "Logic", en: "Logic" },
    description: { vi: type, en: type },
    icon,
    ports: { inputs: input, outputs },
    config: []
  };
}

const loopDef: UiNodeDef = {
  ...def("loop", [
    { kind: "each", label: { vi: "Mỗi mục", en: "Each item" } },
    { kind: "done", label: { vi: "Xong vòng lặp", en: "After loop" } }
  ], "loop"),
  label: { vi: "Vòng lặp", en: "Loop" }
};
const mergeDef = def("merge", plainOut, "merge");
const subWorkflowDef = def("subWorkflow", plainOut, "subWorkflow");
const notifyDef = def("notification", plainOut, "bell");
const conditionDef = def("condition", [
  { kind: "true", label: { vi: "Đúng", en: "True" } },
  { kind: "false", label: { vi: "Sai", en: "False" } }
], "branch");
const switchDef = def("switch", [
  { kind: "caseA", label: { vi: "Trường hợp A", en: "Case A" } },
  { kind: "caseB", label: { vi: "Trường hợp B", en: "Case B" } },
  { kind: "default", label: { vi: "Mặc định", en: "Default" } }
]);

const contract: UiContract = {
  contractVersion: "1.0",
  nodes: [loopDef, mergeDef, subWorkflowDef, notifyDef, conditionDef, switchDef],
  graphSchema: {},
  factRules: [],
  validationRules: [],
  errorCodes: []
};

beforeAll(() => defineMuComponents());
afterEach(() => {
  document.body.innerHTML = "";
});

function makeCanvas(graph: MuWorkflowGraph, lang = "vi"): MuWorkflowCanvas {
  const canvas = document.createElement("mu-workflow-canvas") as MuWorkflowCanvas;
  canvas.setAttribute("lang", lang);
  document.body.appendChild(canvas);
  canvas.contract = contract;
  canvas.graph = graph;
  return canvas;
}

function portsOf(canvas: MuWorkflowCanvas, nodeId: string): HTMLElement[] {
  return [...canvas.shadowRoot!.querySelectorAll<HTMLElement>(
    `[data-node="${nodeId}"] [data-port]`
  )];
}

describe("generic output ports: graph logic", () => {
  it("connects loop each/done, rejects dependsOn from a loop", () => {
    let { graph } = addNodeToGraph(emptyGraph(), loopDef, { id: "loop" });
    ({ graph } = addNodeToGraph(graph, notifyDef, { id: "body" }));
    ({ graph } = addNodeToGraph(graph, mergeDef, { id: "after" }));
    expect(isBranchDef(loopDef)).toBe(true);
    expect(isBranchDef(conditionDef)).toBe(true);
    expect(isBranchDef(notifyDef)).toBe(false);
    expect(isBranchDef(switchDef)).toBe(true);
    graph = connectNodes(graph, "loop", "body", "each", contract).graph;
    const done = connectNodes(graph, "loop", "after", "done", contract);
    expect(done.ok).toBe(true);
    expect(done.graph.edges.map((e) => e.kind)).toEqual(["each", "done"]);
    expect(connectNodes(graph, "loop", "after", "dependsOn", contract).reason)
      .toBe("invalid-kind");
    expect(connectNodes(graph, "loop", "after", "true", contract).reason)
      .toBe("invalid-kind");
  });

  it("reverse-connect onto a loop body requires dropping on a port", () => {
    expect(resolveReverseConnectKind(loopDef, null))
      .toEqual({ ok: false, reason: "branch-port-required" });
    expect(resolveReverseConnectKind(switchDef, null))
      .toEqual({ ok: false, reason: "branch-port-required" });
    expect(resolveReverseConnectKind(loopDef, "each")).toEqual({ ok: true, kind: "each" });
    expect(resolveReverseConnectKind(loopDef, "done")).toEqual({ ok: true, kind: "done" });
    // Plain steps keep the old body-drop behaviour.
    expect(resolveReverseConnectKind(notifyDef, null))
      .toEqual({ ok: true, kind: "dependsOn" });
    expect(resolveReverseConnectKind(undefined, null))
      .toEqual({ ok: true, kind: "dependsOn" });
    expect(resolveReverseConnectKind(undefined, null, true))
      .toEqual({ ok: false, reason: "branch-port-required" });
  });

  it("resolves ports from the contract, with legacy fallbacks", () => {
    expect(resolveOutputPorts(loopDef).map((p) => p.kind)).toEqual(["each", "done"]);
    expect(resolveOutputPorts(notifyDef).map((p) => p.kind)).toEqual(["dependsOn"]);
    expect(resolveOutputPorts(def("end", []))).toEqual([]);
    // No contract yet: infer from existing edges, else one plain port.
    expect(resolveOutputPorts(undefined).map((p) => p.kind)).toEqual(["dependsOn"]);
    expect(resolveOutputPorts(undefined, ["false"]).map((p) => p.kind))
      .toEqual(["true", "false"]);
    expect(resolveOutputPorts(undefined, ["each", "done"]).map((p) => p.kind))
      .toEqual(["each", "done"]);
    expect(resolveOutputPorts(undefined, ["dependsOn"]).map((p) => p.kind))
      .toEqual(["dependsOn"]);
  });

  it("spreads ports on the right edge: 1 centred, 2 at 32/68, 3+ even", () => {
    expect(outputPortFraction(0, 1)).toBe(0.5);
    expect([outputPortFraction(0, 2), outputPortFraction(1, 2)]).toEqual([0.32, 0.68]);
    expect([0, 1, 2].map((i) => outputPortFraction(i, 3))).toEqual([0.25, 0.5, 0.75]);
    expect([0, 1, 2, 3].map((i) => outputPortFraction(i, 4)))
      .toEqual([0.2, 0.4, 0.6, 0.8]);
    expect(outputPortAnchorFraction(loopDef, "each")).toBe(0.32);
    expect(outputPortAnchorFraction(loopDef, "done")).toBe(0.68);
    expect(outputPortAnchorFraction(loopDef, "dependsOn")).toBe(0.5);
    expect(outputPortAnchorFraction(undefined, "true")).toBe(0.32);
    expect(outputPortAnchorFraction(undefined, "false")).toBe(0.68);
    expect(outputPortAnchorFraction(switchDef, "default")).toBe(0.75);
  });

  it("labels ports from the contract, with true/false i18n fallback", () => {
    expect(outputPortLabel(loopDef, "each", "vi")).toBe("Mỗi mục");
    expect(outputPortLabel(loopDef, "done", "en")).toBe("After loop");
    expect(outputPortLabel(loopDef, "dependsOn", "vi")).toBe("");
    expect(outputPortLabel(notifyDef, "dependsOn", "vi")).toBe("");
    expect(outputPortLabel(conditionDef, "true", "vi")).toBe("Đúng");
    // Legacy defs without port labels still get Đúng/Sai; unknown kinds
    // fall back to the kind itself; partial labels never throw.
    expect(portLabelText({ kind: "true" }, "vi")).toBe("Đúng");
    expect(portLabelText({ kind: "false" }, "en")).toBe("False");
    expect(portLabelText({ kind: "each" }, "vi")).toBe("each");
    expect(portLabelText({ kind: "each", label: { en: "Each" } as never }, "vi"))
      .toBe("Each");
    expect(portLabelText(undefined, "vi")).toBe("");
  });

  it("colours each kind distinctly, plain edges keep their grey-teal", () => {
    expect(outputPortColor("true")).toBe("var(--_ok)");
    expect(outputPortColor("false")).toBe("var(--_bad)");
    expect(outputPortColor("each")).toBe("var(--_brand)");
    expect(outputPortColor("done")).toBe("var(--_muted)");
    expect(outputEdgeColor("each")).toBe("var(--_brand)");
    expect(outputEdgeColor("done")).toBe("var(--_muted)");
    expect(outputEdgeColor("true")).toBe("var(--_ok)");
    expect(outputEdgeColor("dependsOn")).toBe("#7d9999");
    expect(outputPortColor("someFutureKind")).toMatch(/^var\(--_/);
  });
});

describe("generic output ports: canvas rendering", () => {
  const loopGraph: MuWorkflowGraph = {
    nodes: [
      { id: "loop", type: "loop", label: "Vòng lặp", x: 100, y: 100, config: {} },
      { id: "body", type: "notification", label: "Thân vòng lặp", x: 420, y: 40, config: {} },
      { id: "after", type: "merge", label: "Gộp", x: 420, y: 240, config: {} }
    ],
    edges: [
      { from: "loop", to: "body", kind: "each" },
      { from: "loop", to: "after", kind: "done" },
      { from: "body", to: "after", kind: "dependsOn" }
    ]
  };

  it("renders two labelled loop ports and labelled each/done edges", () => {
    const canvas = makeCanvas(loopGraph);
    const ports = portsOf(canvas, "loop");
    expect(ports.map((p) => p.dataset.kind)).toEqual(["each", "done"]);
    expect(ports.map((p) => p.querySelector(".port-label")?.textContent))
      .toEqual(["Mỗi mục", "Xong vòng lặp"]);
    expect(ports[0]!.classList.contains("port-each")).toBe(true);
    expect(ports[1]!.classList.contains("port-done")).toBe(true);
    expect(ports[0]!.style.top).toBe("calc(32% - 9px)");
    expect(ports[1]!.style.top).toBe("calc(68% - 9px)");
    expect(ports[0]!.style.background).toContain("--_brand");
    expect(ports[1]!.style.background).toContain("--_muted");
    expect(ports[0]!.getAttribute("aria-label")).toBe("Mỗi mục: Vòng lặp");

    const root = canvas.shadowRoot!;
    const labels = [...root.querySelectorAll(".edge-label")];
    // dependsOn edge stays unlabelled, as before.
    expect(labels.map((l) => l.textContent)).toEqual(["Mỗi mục", "Xong vòng lặp"]);
    const paths = [...root.querySelectorAll("svg.edges path")]
      .filter((p) => !p.classList.contains("edge-hit"));
    // NODE_H=84 in jsdom: each anchors at 100+84*0.32, done at 100+84*0.68.
    expect(paths[0]!.getAttribute("d")).toContain("M 290 126.88 C");
    expect(paths[0]!.getAttribute("stroke")).toBe("var(--_brand)");
    expect(paths[1]!.getAttribute("d")).toContain("M 290 157.12 C");
    expect(paths[1]!.getAttribute("stroke")).toBe("var(--_muted)");
    expect(paths[2]!.getAttribute("stroke")).toBe("#7d9999");

    canvas.setAttribute("lang", "en");
    expect(portsOf(canvas, "loop").map(
      (p) => p.querySelector(".port-label")?.textContent
    )).toEqual(["Each item", "After loop"]);
  });

  it("keeps condition Đúng/Sai and plain dependsOn ports as before", () => {
    const canvas = makeCanvas({
      nodes: [
        { id: "cond", type: "condition", label: "Điều kiện", x: 100, y: 100, config: {} },
        { id: "note", type: "notification", label: "Thông báo", x: 420, y: 100, config: {} }
      ],
      edges: [{ from: "cond", to: "note", kind: "true" }]
    });
    const condPorts = portsOf(canvas, "cond");
    expect(condPorts.map((p) => p.dataset.kind)).toEqual(["true", "false"]);
    expect(condPorts[0]!.classList.contains("port-true")).toBe(true);
    expect(condPorts[1]!.classList.contains("port-false")).toBe(true);
    expect(condPorts.map((p) => p.querySelector(".port-label")?.textContent))
      .toEqual(["Đúng", "Sai"]);
    expect(condPorts[0]!.style.top).toBe("calc(32% - 9px)");
    expect(condPorts[1]!.style.top).toBe("calc(68% - 9px)");

    const plainPorts = portsOf(canvas, "note");
    expect(plainPorts).toHaveLength(1);
    expect(plainPorts[0]!.dataset.kind).toBe("dependsOn");
    expect(plainPorts[0]!.classList.contains("port-plain")).toBe(true);
    expect(plainPorts[0]!.querySelector(".port-label")).toBeNull();
    expect(plainPorts[0]!.style.top).toBe("calc(50% - 9px)");
  });

  it("renders three contract ports spread evenly", () => {
    const canvas = makeCanvas({
      nodes: [{ id: "sw", type: "switch", label: "Rẽ nhiều nhánh", x: 100, y: 100, config: {} }],
      edges: []
    });
    const ports = portsOf(canvas, "sw");
    expect(ports.map((p) => p.dataset.kind)).toEqual(["caseA", "caseB", "default"]);
    expect(ports.map((p) => p.style.top))
      .toEqual(["calc(25% - 9px)", "calc(50% - 9px)", "calc(75% - 9px)"]);
    expect(ports.map((p) => p.querySelector(".port-label")?.textContent))
      .toEqual(["Trường hợp A", "Trường hợp B", "Mặc định"]);
  });
});

describe("loop/merge/subWorkflow icons + palette", () => {
  it("has distinct SVG line icons, not the fallback box", () => {
    for (const name of ["loop", "merge", "subWorkflow"]) {
      expect(MU_ICON_NAMES).toContain(name);
      expect(iconSvg(name)).not.toBe(iconSvg("no-such-icon"));
      expect(iconSvg(name)).toContain("<svg");
    }
    expect(new Set(["loop", "merge", "subWorkflow"].map((n) => iconSvg(n))).size).toBe(3);
  });

  it("palette renders the new node types from the contract automatically", () => {
    const groups = filterPaletteGroups(contract, "", "vi");
    expect(groups.flatMap((g) => g.nodes.map((n) => n.type)))
      .toEqual(expect.arrayContaining(["loop", "merge", "subWorkflow"]));

    const palette = document.createElement("mu-node-palette") as HTMLElement & {
      contract: UiContract;
    };
    palette.setAttribute("lang", "vi");
    document.body.appendChild(palette);
    palette.contract = contract;
    const items = [...palette.shadowRoot!.querySelectorAll<HTMLElement>("[data-type]")];
    expect(items.map((i) => i.dataset.type))
      .toEqual(expect.arrayContaining(["loop", "merge", "subWorkflow"]));
    const loopItem = items.find((i) => i.dataset.type === "loop")!;
    expect(loopItem.textContent).toContain("Vòng lặp");
    expect(loopItem.querySelector("svg")).not.toBeNull();
  });
});
