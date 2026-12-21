// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { UiContract, UiNodeDef } from "@muonroi/ui-engine-contract";
import { defineMuComponents } from "../src/index.js";
import type { MuPropertiesPanel } from "../src/mu-properties-panel.js";
import type { MuWorkflowCanvas } from "../src/mu-workflow-canvas.js";

const conditionDef: UiNodeDef = {
  type: "condition",
  label: { vi: "Điều kiện", en: "Condition" },
  group: { vi: "Logic", en: "Logic" },
  description: { vi: "Rẽ nhánh", en: "Branch" },
  icon: "branch",
  ports: {
    inputs: [{ kind: "input", label: { vi: "Vào", en: "In" } }],
    outputs: [
      { kind: "true", label: { vi: "Đúng", en: "True" } },
      { kind: "false", label: { vi: "Sai", en: "False" } }
    ]
  },
  config: [
    {
      key: "operator", type: "select", required: true, default: "eq",
      options: [
        { value: "eq", label: { vi: "Bằng", en: "Equal" } },
        { value: "gte", label: { vi: "Lớn hơn hoặc bằng", en: "Greater than or equal" } }
      ],
      label: { vi: "So sánh", en: "Operator" }, description: { vi: "", en: "" }
    },
    {
      // Not in DEFAULT_FACT_FIELDS: chips must come from expression metadata.
      key: "customFormula", type: "text", required: false,
      expression: { format: "{fact}", operators: ["+", "*"] },
      label: { vi: "Công thức", en: "Formula" }, description: { vi: "", en: "" }
    },
    {
      key: "secret", type: "string", required: false, secret: true,
      label: { vi: "Khoá bí mật", en: "Secret" }, description: { vi: "", en: "" }
    }
  ]
};

const notifyDef: UiNodeDef = {
  ...conditionDef,
  type: "notification",
  label: { vi: "Thông báo", en: "Notify" },
  ports: {
    inputs: conditionDef.ports.inputs,
    outputs: [{ kind: "dependsOn", label: { vi: "Tiếp", en: "Next" } }]
  },
  config: []
};

const contract: UiContract = {
  contractVersion: "1.0",
  nodes: [conditionDef, notifyDef],
  graphSchema: {},
  factRules: [],
  validationRules: [],
  errorCodes: []
};

beforeAll(() => defineMuComponents());
afterEach(() => {
  document.body.innerHTML = "";
});

function makePanel(config: Record<string, unknown> = {}): MuPropertiesPanel {
  const panel = document.createElement("mu-properties-panel") as MuPropertiesPanel;
  panel.setAttribute("lang", "vi");
  document.body.appendChild(panel);
  panel.contract = contract;
  panel.node = {
    id: "n1", type: "condition", label: "Điều kiện", x: 0, y: 0,
    config: { operator: "eq", customFormula: "", secret: "s3cr3t", ...config }
  };
  return panel;
}

function shadow(panel: MuPropertiesPanel): ShadowRoot {
  if (!panel.shadowRoot) throw new Error("no shadow root");
  return panel.shadowRoot;
}

describe("canvas edge anchors use measured node height", () => {
  it("false edge starts at node.y + height*0.68, input at height/2", () => {
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight");
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
      configurable: true,
      get(this: HTMLElement) {
        return this.classList?.contains("node") ? 140 : 0; // taller than NODE_H=84
      }
    });
    try {
      const canvas = document.createElement("mu-workflow-canvas") as MuWorkflowCanvas;
      canvas.setAttribute("lang", "vi");
      document.body.appendChild(canvas);
      canvas.contract = contract;
      canvas.graph = {
        nodes: [
          { id: "cond", type: "condition", label: "Điều kiện", x: 100, y: 100, config: {} },
          { id: "yes", type: "notification", label: "Đúng", x: 400, y: 40, config: {} },
          { id: "no", type: "notification", label: "Sai", x: 400, y: 220, config: {} }
        ],
        edges: [
          { from: "cond", to: "yes", kind: "true" },
          { from: "cond", to: "no", kind: "false" }
        ]
      };
      const paths = [...canvas.shadowRoot!.querySelectorAll("svg.edges path")]
        .filter((p) => !p.classList.contains("edge-hit"))
        .map((p) => p.getAttribute("d") ?? "");
      // true: y = 100 + 140*0.32 = 144.8, ends at yes input y = 40 + 70 = 110
      expect(paths[0]).toContain("M 290 144.8 C");
      expect(paths[0]).toContain(", 400 110");
      // false: y = 100 + 140*0.68 = 195.2 (the red port), ends 220 + 70 = 290
      expect(paths[1]).toContain("M 290 195.2 C");
      expect(paths[1]).toContain(", 400 290");
      const labels = [...canvas.shadowRoot!.querySelectorAll(".edge-label")];
      expect(labels.map((l) => l.textContent)).toEqual(["Đúng", "Sai"]);
      // Sai label sits midway between the measured anchors.
      expect(labels[1]!.getAttribute("y")).toBe(String((195.2 + 290) / 2 - 6));
    } finally {
      if (original) Object.defineProperty(HTMLElement.prototype, "offsetHeight", original);
    }
  });
});

describe("properties panel: enum select labels", () => {
  it("shows friendly vi/en labels, stores the raw code", () => {
    const panel = makePanel();
    const root = shadow(panel);
    const select = root.querySelector<HTMLSelectElement>('[data-key="operator"]')!;
    expect([...select.options].map((o) => o.textContent))
      .toEqual(["Bằng", "Lớn hơn hoặc bằng"]);
    expect([...select.options].map((o) => o.value)).toEqual(["eq", "gte"]);

    const changes: Array<{ config: Record<string, unknown> }> = [];
    panel.addEventListener("change", (e) =>
      changes.push((e as CustomEvent).detail as { config: Record<string, unknown> }));
    select.value = "gte";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    expect(changes.at(-1)?.config.operator).toBe("gte");

    panel.setAttribute("lang", "en");
    const enSelect = shadow(panel).querySelector<HTMLSelectElement>('[data-key="operator"]')!;
    expect([...enSelect.options].map((o) => o.textContent))
      .toEqual(["Equal", "Greater than or equal"]);
  });
});

describe("properties panel: expression picker", () => {
  it("auto-shows grouped fact chips + operator chips from contract metadata", () => {
    const panel = makePanel();
    panel.facts = [
      { name: "total", label: "Tổng tiền", source: "Dữ liệu đầu vào" },
      { name: "tier", source: "Dữ liệu đầu vào" },
      { name: "httpStatus", label: "Mã HTTP", source: "HTTP" }
    ];
    const root = shadow(panel);
    const wrap = root.querySelector('[data-field="customFormula"]')!;
    expect([...wrap.querySelectorAll(".chips-group-label")].map((e) => e.textContent))
      .toEqual(["Dữ liệu đầu vào", "HTTP"]);
    const chips = [...wrap.querySelectorAll<HTMLButtonElement>("[data-chip-insert]")];
    // Insert format comes from expression.format ("{fact}"), not the default.
    expect(chips.map((c) => c.dataset.chipInsert))
      .toEqual(["{total}", "{tier}", "{httpStatus}", " + ", " * "]);
    expect(chips[3]!.classList.contains("chip-operator")).toBe(true);

    const input = wrap.querySelector<HTMLInputElement>('[data-key="customFormula"]')!;
    input.focus();
    chips[0]!.click();
    expect(input.value).toBe("{total}");
    chips[3]!.click();
    expect(input.value).toBe("{total} + ");
  });

  it("explicit host factFields overrides the automatic picker", () => {
    const panel = makePanel();
    panel.facts = [{ name: "total" }];
    const chipCount = () =>
      shadow(panel).querySelectorAll('[data-field="customFormula"] [data-chip-insert]').length;
    expect(chipCount()).toBeGreaterThan(0); // automatic via expression meta
    panel.factFields = [];
    expect(chipCount()).toBe(0); // host said: no chip fields
    panel.factFields = ["customFormula"];
    expect(chipCount()).toBeGreaterThan(0);
    panel.factFields = null;
    expect(chipCount()).toBeGreaterThan(0); // back to automatic
  });

  it("expression error renders under the field and emits validate", () => {
    const panel = makePanel({ customFormula: "{gia} + {total}" });
    const validates: Array<{ errors: Array<{ key: string; message: string }> }> = [];
    panel.addEventListener("validate", (e) =>
      validates.push((e as CustomEvent).detail as never));
    panel.facts = [{ name: "total" }];
    const errorSlot = shadow(panel)
      .querySelector('[data-field="customFormula"] .error-slot')!;
    expect(errorSlot.textContent).toContain("gia");
    expect(shadow(panel).querySelector('[data-field="customFormula"]')!.classList)
      .toContain("invalid");
    const errors = panel.validate();
    expect(errors.some((e) => e.key === "customFormula" && e.message.includes("gia"))).toBe(true);
    expect(validates.length).toBeGreaterThan(0);
  });
});

describe("properties panel: secret field + info actions", () => {
  it("secret renders masked with a show/hide toggle, emits plain value", () => {
    const panel = makePanel();
    const root = shadow(panel);
    const input = root.querySelector<HTMLInputElement>('[data-key="secret"]')!;
    expect(input.type).toBe("password");
    expect(input.value).toBe("s3cr3t");
    const toggle = root.querySelector<HTMLButtonElement>("[data-secret-toggle]")!;
    expect(toggle.getAttribute("aria-label")).toBe("Hiện giá trị");
    expect(toggle.textContent).toContain("Hiện");
    toggle.click();
    expect(input.type).toBe("text");
    expect(toggle.getAttribute("aria-label")).toBe("Ẩn giá trị");
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(toggle.textContent).toContain("Ẩn");
    toggle.click();
    expect(input.type).toBe("password");

    const changes: Array<{ key: string; value: unknown }> = [];
    panel.addEventListener("change", (e) =>
      changes.push((e as CustomEvent).detail as never));
    input.value = "new-secret";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    expect(changes.at(-1)).toMatchObject({ key: "secret", value: "new-secret" });
  });

  it("infoActions render under infoText and emit panel-action", () => {
    const panel = makePanel();
    panel.infoText =
      "URL webhook:\nhttps://demo.muonroi.com/hooks/very/long/path/that/must/wrap/not/overflow";
    panel.infoActions = [
      { id: "test-webhook", label: "Gửi thử", kind: "primary" },
      { id: "copy-url", label: "Sao chép URL" }
    ];
    const root = shadow(panel);
    expect(root.querySelector(".info-text")?.textContent).toContain("https://demo.muonroi.com");
    const buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-panel-action]")];
    expect(buttons.map((b) => b.textContent)).toEqual(["Gửi thử", "Sao chép URL"]);
    expect(buttons[0]!.classList.contains("primary")).toBe(true);
    expect(buttons[1]!.classList.contains("secondary")).toBe(true);

    const actions: Array<{ nodeId: string; actionId: string }> = [];
    panel.addEventListener("panel-action", (e) =>
      actions.push((e as CustomEvent).detail as never));
    buttons[0]!.click();
    expect(actions).toEqual([{ nodeId: "n1", actionId: "test-webhook" }]);
  });

  it("panel CSS prevents horizontal overflow", () => {
    const panel = makePanel();
    const css = shadow(panel).querySelector("style")?.textContent ?? "";
    expect(css).toContain("overflow-wrap: anywhere");
    expect(css).toContain("min-width: 0");
    expect(css).toContain("box-sizing: border-box");
    expect(css).toContain("flex-wrap: wrap");
  });
});
