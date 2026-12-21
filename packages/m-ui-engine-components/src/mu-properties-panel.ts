/**
 * <mu-properties-panel> — config form generated from the contract schema of
 * the selected node. Field types: text / number / select / boolean /
 * textarea (string fields with contract options become selects).
 *
 *   panel.contract = contract;           // or contract-url attribute
 *   panel.node = graph.nodes[0];
 *   panel.addEventListener("change", e => { // {nodeId, config, key, value}
 *     graph = updateNodeConfig(graph, e.detail.nodeId, e.detail.config);
 *   });
 *
 * A config field added on the backend renders here automatically.
 */
import type { UiContract, UiNodeDef } from "@muonroi/ui-engine-contract";
import { nodeByType } from "@muonroi/ui-engine-contract";
import { ContractSource, HTMLElementBase, emit, esc } from "./base.js";
import { buildFormFields, coerceFieldValue, type MuFormField } from "./form-schema.js";
import type { MuGraphNode } from "./graph.js";
import { iconSvg } from "./icons.js";
import { localized, normalizeLang, t, type MuLang } from "./i18n.js";
import { MU_HOST_CSS } from "./tokens.js";

export interface MuPropertiesChangeDetail {
  nodeId: string;
  config: Record<string, unknown>;
  key: string;
  value: unknown;
}

const CSS = `${MU_HOST_CSS}
.head { display: flex; align-items: center; gap: 8px; font-weight: 800; margin-bottom: 4px; }
.head .ic { color: var(--_brand-dark); line-height: 0; }
.sub { color: var(--_muted); font-size: 13px; margin: 0 0 12px; line-height: 1.45; }
.field { margin-bottom: 11px; }
.field label { display: block; font-size: 13px; font-weight: 700; margin-bottom: 4px; }
.field .req { color: var(--_bad); font-weight: 800; }
.field input, .field select, .field textarea { width: 100%; }
.field textarea { min-height: 72px; resize: vertical; }
.field .hint { font-size: 12px; color: var(--_muted); margin-top: 3px; line-height: 1.4; }
.field.check { display: flex; align-items: center; gap: 9px; }
.field.check label { margin: 0; }
.field.check input { width: 20px; height: 20px; }
.muted { color: var(--_muted); font-size: 13px; }
`;

export class MuPropertiesPanel extends HTMLElementBase {
  static observedAttributes = ["contract-url", "lang"];

  private readonly source = new ContractSource(() => this.render());
  private currentNode: MuGraphNode | null = null;
  private explicitDef: UiNodeDef | null = null;
  private root: ShadowRoot | null = null;

  get contract(): UiContract | null { return this.source.contract; }
  set contract(value: UiContract | null | undefined) { this.source.setContract(value); }

  get contractUrl(): string | null { return this.getAttribute("contract-url"); }
  set contractUrl(value: string | null) {
    if (value) this.setAttribute("contract-url", value);
    else this.removeAttribute("contract-url");
  }

  get lang(): MuLang { return normalizeLang(this.getAttribute("lang")); }
  set lang(value: string) { this.setAttribute("lang", value); }

  get node(): MuGraphNode | null { return this.currentNode; }
  set node(value: MuGraphNode | null | undefined) {
    this.currentNode = value ?? null;
    this.render();
  }

  /** Optional explicit definition; otherwise resolved from the contract. */
  get nodeDef(): UiNodeDef | null { return this.explicitDef ?? this.resolvedDef(); }
  set nodeDef(value: UiNodeDef | null | undefined) {
    this.explicitDef = value ?? null;
    this.render();
  }

  connectedCallback(): void {
    if (!this.root) {
      this.root = this.attachShadow({ mode: "open" });
      this.root.innerHTML = `<style>${CSS}</style><div class="body"></div>`;
    }
    this.source.setUrl(this.contractUrl);
    this.render();
  }

  attributeChangedCallback(name: string): void {
    if (!this.root) return;
    if (name === "contract-url") this.source.setUrl(this.contractUrl);
    this.render();
  }

  private resolvedDef(): UiNodeDef | null {
    if (!this.currentNode || !this.source.contract) return null;
    return nodeByType(this.source.contract, this.currentNode.type) ?? null;
  }

  private fieldHtml(field: MuFormField): string {
    const lang = this.lang;
    const req = field.required ? ` <span class="req" title="${esc(t(lang, "required"))}">*</span>` : "";
    const hint = field.description ? `<div class="hint">${esc(field.description)}</div>` : "";
    const value = field.value ?? "";
    if (field.type === "boolean") {
      return `<div class="field check">
        <input type="checkbox" data-key="${esc(field.key)}" ${value ? "checked" : ""}/>
        <label>${esc(field.label)}${req}</label></div>${hint}`;
    }
    let control: string;
    if (field.type === "select") {
      const options = field.options.map((o) =>
        `<option value="${esc(o.value)}" ${String(o.value) === String(value) ? "selected" : ""}>${esc(o.label)}</option>`
      ).join("");
      control = `<select data-key="${esc(field.key)}">${options}</select>`;
    } else if (field.type === "textarea") {
      control = `<textarea data-key="${esc(field.key)}"
        placeholder="${esc(field.example ?? "")}">${esc(value)}</textarea>`;
    } else if (field.type === "number") {
      control = `<input type="number" step="any" data-key="${esc(field.key)}"
        value="${esc(value)}" placeholder="${esc(field.example ?? "")}"/>`;
    } else {
      control = `<input type="text" data-key="${esc(field.key)}"
        value="${esc(value)}" placeholder="${esc(field.example ?? "")}"/>`;
    }
    return `<div class="field"><label>${esc(field.label)}${req}</label>${control}${hint}</div>`;
  }

  private render(): void {
    if (!this.root) return;
    const body = this.root.querySelector<HTMLElement>(".body");
    if (!body) return;
    const lang = this.lang;
    const node = this.currentNode;
    if (!node) {
      body.innerHTML = `<p class="muted">${esc(t(lang, "selectStepToEdit"))}</p>`;
      return;
    }
    const def = this.nodeDef;
    const fields = buildFormFields(def ?? undefined, node.config, lang);
    body.innerHTML =
      `<div class="head"><span class="ic">${iconSvg(def?.icon, 18)}</span>` +
      `<span>${esc(node.label || (def ? localized(def.label, lang) : node.type))}</span></div>` +
      (def ? `<p class="sub">${esc(localized(def.description, lang))}</p>` : "") +
      (fields.length ? fields.map((f) => this.fieldHtml(f)).join("")
        : `<p class="muted">${esc(t(lang, "selectStepToEdit"))}</p>`);
    body.querySelectorAll<HTMLElement>("[data-key]").forEach((el) => {
      const field = fields.find((f) => f.key === el.dataset.key);
      if (!field) return;
      const onInput = () => {
        const input = el as HTMLInputElement;
        const raw = field.type === "boolean" ? input.checked : input.value;
        const value = coerceFieldValue(field, raw);
        const config = { ...node.config, [field.key]: value };
        node.config = config; // keep the panel's copy in sync without re-render
        emit<MuPropertiesChangeDetail>(this, "change", {
          nodeId: node.id, config, key: field.key, value
        });
      };
      // Text-like fields report on every keystroke; select/checkbox on change
      // (listening to both would double-emit for those controls).
      if (field.type === "select" || field.type === "boolean") {
        el.addEventListener("change", onInput);
      } else {
        el.addEventListener("input", onInput);
      }
    });
  }
}
