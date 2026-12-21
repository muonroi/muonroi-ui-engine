/**
 * <mu-properties-panel> — config form generated from the contract schema of
 * the selected node. Field types: text / number / select / boolean /
 * textarea (string fields with contract options become selects).
 *
 *   panel.contract = contract;           // or contract-url attribute
 *   panel.node = graph.nodes[0];
 *   panel.addEventListener("change", e => { // {nodeId, config, key, value}
 *     canvas.updateNode(e.detail.nodeId, { config: e.detail.config });
 *   });
 *   panel.addEventListener("label-change", e => // {nodeId, label}
 *     canvas.updateNode(e.detail.nodeId, { label: e.detail.label }));
 *
 * The panel never mutates the host's node object: it keeps an internal copy
 * and only emits events. Host extensions: `readonly`, `lockedTypes` +
 * `lockedMessage` (system nodes: no delete button, explanation shown, form
 * still editable), `facts` + `factFields`/`factFormats`/`extraChips`
 * (insert-at-cursor data chips; facts may carry a `source` group label),
 * `fieldOptions` (dynamic options overriding the contract — resolve a
 * field's contract `optionsSource` here), `fieldVisibility` (show/hide
 * fields without losing input focus), `infoText` (multi-line plain-text
 * guidance under the form; long URLs wrap) + `infoActions` (host buttons
 * under it, emitting `panel-action` {nodeId, actionId}). Contract fields
 * marked `secret` render as a masked password input with a show/hide
 * toggle. Fields with contract expression metadata get the
 * data/expression picker automatically (fact chips in the contract format
 * + operator chips), even when the host never set `factFields`; an explicit
 * `factFields` list overrides that. Enum selects show the localized option
 * label; the stored value stays the raw code. Validation runs
 * on every change: errors render under fields (including precise
 * expression errors naming the wrong fact/token) and a `validate` event
 * {nodeId, errors} fires when the error set changes. A delete button emits
 * `delete-node` {nodeId}. Contract resolution emits `contract-loaded`
 * {contract} / `contract-error` {error}.
 *
 * A config field added on the backend renders here automatically.
 */
import type { UiContract, UiNodeDef } from "@muonroi/ui-engine-contract";
import { nodeByType } from "@muonroi/ui-engine-contract";
import {
  ContractSource, HTMLElementBase, emit, esc,
  type MuContractErrorDetail, type MuContractLoadedDetail
} from "./base.js";
import { operatorInsert } from "./expression.js";
import {
  DEFAULT_FACT_FIELDS, DEFAULT_FACT_FORMATS, FALLBACK_FACT_FORMAT,
  formatFactInsert, insertAtCursor,
  type MuExtraChip, type MuFact
} from "./facts.js";
import {
  applyFieldOverrides, buildFormFields, coerceFieldValue, validateFormFields,
  type MuFieldError, type MuFieldOptionInput, type MuFormField
} from "./form-schema.js";
import { isLockedType, type MuGraphNode } from "./graph.js";
import { iconSvg } from "./icons.js";
import { localized, normalizeLang, t, type MuLang } from "./i18n.js";
import { MU_HOST_CSS } from "./tokens.js";

export interface MuPropertiesChangeDetail {
  nodeId: string;
  config: Record<string, unknown>;
  key: string;
  value: unknown;
}
export interface MuLabelChangeDetail { nodeId: string; label: string }
export interface MuValidateDetail { nodeId: string; errors: MuFieldError[] }
export interface MuDeleteNodeDetail { nodeId: string }
/** Host action button rendered under `infoText` (e.g. "Send test webhook"). */
export interface MuPanelAction {
  id: string;
  label: string;
  kind?: "primary" | "secondary";
}
export interface MuPanelActionDetail { nodeId: string; actionId: string }
export type { MuExtraChip, MuFact };

const CSS = `${MU_HOST_CSS}
:host { min-width: 0; max-width: 100%; }
.body { min-width: 0; max-width: 100%; }
.head { display: flex; align-items: center; gap: 8px; font-weight: 800; margin-bottom: 4px;
  min-width: 0; overflow-wrap: anywhere; }
.head .ic { color: var(--_brand-dark); line-height: 0; flex: none; }
.sub { color: var(--_muted); font-size: 13px; margin: 0 0 12px; line-height: 1.45;
  overflow-wrap: anywhere; }
.field { margin-bottom: 11px; min-width: 0; max-width: 100%; }
.field label { display: block; font-size: 13px; font-weight: 700; margin-bottom: 4px;
  overflow-wrap: anywhere; }
.field .req { color: var(--_bad); font-weight: 800; }
.field input, .field select, .field textarea {
  width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box; }
.field textarea { min-height: 72px; resize: vertical; }
.field .hint { font-size: 12px; color: var(--_muted); margin-top: 3px; line-height: 1.4;
  overflow-wrap: anywhere; }
.field .error { font-size: 12.5px; color: var(--_bad); font-weight: 650; margin-top: 3px;
  overflow-wrap: anywhere; }
.field.invalid input, .field.invalid select, .field.invalid textarea {
  border-color: var(--_bad); }
.field.check { display: flex; align-items: center; gap: 9px; }
.field.check label { margin: 0; }
.field.check input { width: 20px; height: 20px; }
.chips { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; margin-top: 6px;
  min-width: 0; max-width: 100%; }
.chips .chips-label { font-size: 12px; color: var(--_muted); font-weight: 650; }
.chips .chips-group-label { flex: 1 1 100%; font-size: 11.5px; color: var(--_muted);
  font-weight: 800; text-transform: uppercase; letter-spacing: .04em; margin-top: 3px;
  overflow-wrap: anywhere; }
.chip { border: 1px solid var(--_border); background: var(--_brand-soft);
  color: var(--_brand-dark); border-radius: 999px; padding: 2px 9px;
  font-size: 12px; font-weight: 700; max-width: 100%; overflow-wrap: anywhere;
  white-space: normal; text-align: left; }
.chip-operator { background: var(--_surface); font-family: ui-monospace, monospace; }
.chip:hover { border-color: var(--_brand); }
.locked-note, .info-text { font-size: 13px; line-height: 1.45; border-radius: 10px;
  padding: 9px 11px; margin: 0 0 12px; white-space: pre-line; overflow-wrap: anywhere; }
.locked-note { background: var(--_brand-soft); color: var(--_brand-dark); font-weight: 650; }
.info-text { background: var(--_bg); color: var(--_muted); margin-top: 12px; }
.secret-wrap { display: flex; gap: 6px; align-items: stretch; min-width: 0; max-width: 100%; }
.secret-wrap input { flex: 1 1 auto; min-width: 0; }
.secret-toggle { flex: none; display: inline-flex; align-items: center; justify-content: center;
  gap: 5px; padding: 0 10px; border: 1px solid var(--_border); border-radius: 9px;
  background: var(--_surface); color: var(--_muted); font-size: 12.5px; font-weight: 700; }
.secret-toggle:hover { color: var(--_brand-dark); border-color: var(--_brand); }
.info-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; min-width: 0; }
.info-action { border-radius: 9px; padding: 8px 13px; font-weight: 700; max-width: 100%;
  overflow-wrap: anywhere; white-space: normal; text-align: left; }
.info-action.primary { border: 1px solid var(--_brand); background: var(--_brand);
  color: var(--_surface); }
.info-action.secondary { border: 1px solid var(--_border); background: var(--_surface);
  color: var(--_brand-dark); }
.info-action:hover { border-color: var(--_brand-dark); }
.delete-node { display: inline-flex; align-items: center; gap: 6px; margin-top: 14px;
  border: 1px solid var(--_bad); color: var(--_bad); background: var(--_surface);
  border-radius: 9px; padding: 8px 12px; font-weight: 700; }
.delete-node:hover { background: color-mix(in srgb, var(--_bad) 8%, transparent); }
.muted { color: var(--_muted); font-size: 13px; }
input:disabled, select:disabled, textarea:disabled { opacity: .65; }
`;

function cloneNode(node: MuGraphNode): MuGraphNode {
  return JSON.parse(JSON.stringify(node)) as MuGraphNode;
}

function shallowEqualRecord(
  a: Record<string, unknown> | null,
  b: Record<string, unknown> | null
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length &&
    keys.every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));
}

export class MuPropertiesPanel extends HTMLElementBase {
  static observedAttributes = ["contract-url", "lang", "readonly"];

  private readonly source = new ContractSource(() => this.render(), {
    onLoaded: (contract) => emit<MuContractLoadedDetail>(this, "contract-loaded", { contract }),
    onError: (error) => emit<MuContractErrorDetail>(this, "contract-error", { error })
  });
  private currentNode: MuGraphNode | null = null;
  private explicitDef: UiNodeDef | null = null;
  private root: ShadowRoot | null = null;
  private isReadonly = false;
  private locked: string[] = [];
  private lockedMsg: string | null = null;
  private factList: MuFact[] = [];
  private factFieldKeys: string[] = [...DEFAULT_FACT_FIELDS];
  /** True once the host set factFields: then it fully decides chip fields. */
  private factFieldsExplicit = false;
  private factFormatMap: Record<string, string> | null = null;
  private extraChipList: MuExtraChip[] = [];
  private optionsOverride: Record<string, MuFieldOptionInput[]> | null = null;
  private visibilityOverride: Record<string, boolean> | null = null;
  private info: string | null = null;
  private infoActionList: MuPanelAction[] = [];
  private lastValidateKey = "";

  get contract(): UiContract | null { return this.source.contract; }
  set contract(value: UiContract | null | undefined) { this.source.setContract(value); }

  get contractUrl(): string | null { return this.getAttribute("contract-url"); }
  set contractUrl(value: string | null) {
    if (value) this.setAttribute("contract-url", value);
    else this.removeAttribute("contract-url");
  }

  get lang(): MuLang { return normalizeLang(this.getAttribute("lang")); }
  set lang(value: string) { this.setAttribute("lang", value); }

  /** Internal copy; the host's object is never mutated. Getter returns a copy. */
  get node(): MuGraphNode | null {
    return this.currentNode ? cloneNode(this.currentNode) : null;
  }
  set node(value: MuGraphNode | null | undefined) {
    const sameNode = !!value && value.id === this.currentNode?.id;
    this.currentNode = value ? cloneNode(value) : null;
    if (!sameNode) this.lastValidateKey = "";
    // Hosts often echo the updated node back after each change; re-rendering
    // then would steal focus mid-typing, so keep the live DOM in that case.
    if (sameNode && this.root?.activeElement) {
      this.refreshValidation();
      return;
    }
    this.render();
  }

  /** Optional explicit definition; otherwise resolved from the contract. */
  get nodeDef(): UiNodeDef | null { return this.explicitDef ?? this.resolvedDef(); }
  set nodeDef(value: UiNodeDef | null | undefined) {
    this.explicitDef = value ?? null;
    this.render();
  }

  /** Read-only: inputs disabled, no chips/delete; values still shown. */
  get readonly(): boolean { return this.isReadonly; }
  set readonly(value: boolean) {
    this.isReadonly = !!value;
    this.render();
  }

  /** System node types: no delete button; explanation text is shown. */
  get lockedTypes(): string[] { return [...this.locked]; }
  set lockedTypes(value: string[] | null | undefined) {
    this.locked = value ? [...value] : [];
    this.render();
  }

  /** Overrides the default locked-node explanation (null = i18n default). */
  get lockedMessage(): string | null { return this.lockedMsg; }
  set lockedMessage(value: string | null | undefined) {
    this.lockedMsg = value ?? null;
    this.render();
  }

  /** Data fields offered as insert chips, e.g. [{name:"total",label:"Tổng tiền"}]. */
  get facts(): MuFact[] { return [...this.factList]; }
  set facts(value: MuFact[] | null | undefined) {
    this.factList = value ? [...value] : [];
    this.render();
  }

  /**
   * Field keys that show fact chips (text/textarea only). When the host
   * never sets this, chips show on the default expression keys plus every
   * field carrying contract expression metadata. Setting it (even to [])
   * overrides that completely; setting null restores the default behavior.
   */
  get factFields(): string[] { return [...this.factFieldKeys]; }
  set factFields(value: string[] | null | undefined) {
    this.factFieldsExplicit = value !== null && value !== undefined;
    this.factFieldKeys = value ? [...value] : [...DEFAULT_FACT_FIELDS];
    this.render();
  }

  /** Insert template per field key, standalone "fact" placeholder ("{{fact}}", "{fact}", "fact"). */
  get factFormats(): Record<string, string> | null {
    return this.factFormatMap ? { ...this.factFormatMap } : null;
  }
  set factFormats(value: Record<string, string> | null | undefined) {
    this.factFormatMap = value ? { ...value } : null;
    this.render();
  }

  /** Extra insert chips shown next to facts, e.g. {label:"env:API_KEY", insert:"env:API_KEY"}. */
  get extraChips(): MuExtraChip[] { return [...this.extraChipList]; }
  set extraChips(value: MuExtraChip[] | null | undefined) {
    this.extraChipList = value ? [...value] : [];
    this.render();
  }

  /** Dynamic options per field key, overriding contract options. */
  get fieldOptions(): Record<string, MuFieldOptionInput[]> | null {
    return this.optionsOverride ? { ...this.optionsOverride } : null;
  }
  set fieldOptions(value: Record<string, MuFieldOptionInput[]> | null | undefined) {
    const next = value ? { ...value } : null;
    if (shallowEqualRecord(this.optionsOverride, next)) return;
    this.optionsOverride = next;
    this.render();
  }

  /** Show/hide fields per key. Unchanged maps do not re-render (focus-safe). */
  get fieldVisibility(): Record<string, boolean> | null {
    return this.visibilityOverride ? { ...this.visibilityOverride } : null;
  }
  set fieldVisibility(value: Record<string, boolean> | null | undefined) {
    const next = value ? { ...value } : null;
    if (shallowEqualRecord(this.visibilityOverride, next)) return;
    this.visibilityOverride = next;
    this.render();
  }

  /**
   * Plain-text guidance shown under the form (e.g. webhook URL help).
   * Line breaks are preserved (pre-line) and long URLs wrap instead of
   * overflowing the panel.
   */
  get infoText(): string | null { return this.info; }
  set infoText(value: string | null | undefined) {
    this.info = value ?? null;
    this.render();
  }

  /**
   * Host action buttons under `infoText`, e.g.
   * [{id:"test-webhook", label:"Gửi thử", kind:"primary"}]. Clicking emits
   * `panel-action` {nodeId, actionId}; the host does the work.
   */
  get infoActions(): MuPanelAction[] { return [...this.infoActionList]; }
  set infoActions(value: MuPanelAction[] | null | undefined) {
    this.infoActionList = value ? [...value] : [];
    this.render();
  }

  connectedCallback(): void {
    if (!this.root) {
      this.root = this.attachShadow({ mode: "open" });
      this.root.innerHTML = `<style>${CSS}</style><div class="body"></div>`;
    }
    if (this.hasAttribute("readonly")) this.isReadonly = true;
    this.source.setUrl(this.contractUrl);
    this.render();
  }

  attributeChangedCallback(name: string): void {
    if (name === "readonly") this.isReadonly = this.hasAttribute("readonly");
    if (!this.root) return;
    if (name === "contract-url") this.source.setUrl(this.contractUrl);
    this.render();
  }

  /** Runs validation now, renders errors and emits `validate`. Returns errors. */
  validate(): MuFieldError[] {
    const errors = this.currentErrors();
    this.lastValidateKey = ""; // force the validate event from render()
    this.render();
    return errors;
  }

  private resolvedDef(): UiNodeDef | null {
    if (!this.currentNode || !this.source.contract) return null;
    return nodeByType(this.source.contract, this.currentNode.type) ?? null;
  }

  private isLocked(): boolean {
    return !!this.currentNode && isLockedType(this.locked, this.currentNode.type);
  }

  private visibleFields(): MuFormField[] {
    const node = this.currentNode;
    if (!node) return [];
    const fields = buildFormFields(this.nodeDef ?? undefined, node.config, this.lang);
    return applyFieldOverrides(fields, {
      fieldOptions: this.optionsOverride,
      fieldVisibility: this.visibilityOverride
    });
  }

  private currentErrors(fields?: MuFormField[]): MuFieldError[] {
    return validateFormFields(
      fields ?? this.visibleFields(),
      this.lang,
      this.factList.map((fact) => fact.name)
    );
  }

  private emitValidate(errors: MuFieldError[]): void {
    if (!this.currentNode) return;
    const key = `${this.currentNode.id}:${JSON.stringify(errors)}`;
    if (key === this.lastValidateKey) return;
    this.lastValidateKey = key;
    emit<MuValidateDetail>(this, "validate", { nodeId: this.currentNode.id, errors });
  }

  /** Updates error lines in place (no re-render, focus untouched). */
  private refreshValidation(): void {
    const errors = this.currentErrors();
    this.paintErrors(errors);
    this.emitValidate(errors);
  }

  private paintErrors(errors: MuFieldError[]): void {
    if (!this.root) return;
    const byKey = new Map<string, string[]>();
    for (const e of errors) byKey.set(e.key, [...(byKey.get(e.key) ?? []), e.message]);
    this.root.querySelectorAll<HTMLElement>("[data-field]").forEach((wrap) => {
      const messages = byKey.get(wrap.dataset.field ?? "") ?? [];
      wrap.classList.toggle("invalid", messages.length > 0);
      const slot = wrap.querySelector<HTMLElement>(".error-slot");
      if (slot) {
        slot.innerHTML = messages
          .map((m) => `<div class="error">${esc(m)}</div>`)
          .join("");
      }
    });
  }

  private chipsHtml(field: MuFormField): string {
    if (this.isReadonly) return "";
    if (field.type !== "text" && field.type !== "textarea") return "";
    const listed = this.factFieldKeys.includes(field.key);
    // Contract expression metadata opts the field in automatically, unless
    // the host explicitly set factFields (then that list decides alone).
    if (this.factFieldsExplicit ? !listed : !listed && !field.expression) return "";
    const operators = field.expression?.operators ?? [];
    if (!this.factList.length && !this.extraChipList.length && !operators.length) return "";
    // Insert format: host factFormats wins, then contract expression format,
    // then the per-key default.
    const template = this.factFormatMap?.[field.key] ??
      field.expression?.format ??
      DEFAULT_FACT_FORMATS[field.key] ??
      FALLBACK_FACT_FORMAT;
    const factChip = (fact: MuFact) =>
      `<button type="button" class="chip" data-chip-field="${esc(field.key)}"
         data-chip-insert="${esc(formatFactInsert(template, fact.name))}"
         title="${esc(fact.name)}">${esc(fact.label ?? fact.name)}</button>`;
    // Group facts by source (first-seen order); unsourced facts stay flat.
    const groups = new Map<string, MuFact[]>();
    for (const fact of this.factList) {
      const source = fact.source ?? "";
      groups.set(source, [...(groups.get(source) ?? []), fact]);
    }
    const grouped = [...groups.entries()].map(([source, facts]) =>
      (source ? `<span class="chips-group-label">${esc(source)}</span>` : "") +
      facts.map(factChip).join("")
    ).join("");
    const extra = this.extraChipList.map((chip) =>
      `<button type="button" class="chip" data-chip-field="${esc(field.key)}"
         data-chip-insert="${esc(chip.insert)}">${esc(chip.label)}</button>`
    ).join("");
    const operatorChips = operators.map((op) =>
      `<button type="button" class="chip chip-operator" data-chip-field="${esc(field.key)}"
         data-chip-insert="${esc(operatorInsert(op))}">${esc(op)}</button>`
    ).join("");
    return `<div class="chips"><span class="chips-label">${esc(t(this.lang, "insertFact"))}</span>` +
      `${grouped}${extra}${operatorChips}</div>`;
  }

  private infoActionsHtml(): string {
    if (!this.infoActionList.length) return "";
    const buttons = this.infoActionList.map((action) =>
      `<button type="button" class="info-action ${action.kind === "primary" ? "primary" : "secondary"}"
         data-panel-action="${esc(action.id)}">${esc(action.label)}</button>`
    ).join("");
    return `<div class="info-actions">${buttons}</div>`;
  }

  private fieldHtml(field: MuFormField): string {
    const lang = this.lang;
    const req = field.required ? ` <span class="req" title="${esc(t(lang, "required"))}">*</span>` : "";
    const hint = field.description ? `<div class="hint">${esc(field.description)}</div>` : "";
    const value = field.value ?? "";
    const disabled = this.isReadonly ? " disabled" : "";
    if (field.type === "boolean") {
      return `<div class="field check" data-field="${esc(field.key)}">
        <input type="checkbox" data-key="${esc(field.key)}" ${value ? "checked" : ""}${disabled}/>
        <label>${esc(field.label)}${req}</label></div>${hint}
        <div class="error-slot"></div>`;
    }
    let control: string;
    if (field.type === "select") {
      const hasValue = field.options.some((o) => String(o.value) === String(value));
      const options = (hasValue ? "" : `<option value="${esc(value)}" selected>${esc(value)}</option>`) +
        field.options.map((o) =>
          `<option value="${esc(o.value)}" ${String(o.value) === String(value) ? "selected" : ""}>${esc(o.label)}</option>`
        ).join("");
      control = `<select data-key="${esc(field.key)}"${disabled}>${options}</select>`;
    } else if (field.type === "textarea") {
      control = `<textarea data-key="${esc(field.key)}"${disabled}
        placeholder="${esc(field.example ?? "")}">${esc(value)}</textarea>`;
    } else if (field.type === "number") {
      control = `<input type="number" step="any" data-key="${esc(field.key)}"${disabled}
        value="${esc(value)}" placeholder="${esc(field.example ?? "")}"/>`;
    } else if (field.secret) {
      control = `<div class="secret-wrap">
        <input type="password" data-key="${esc(field.key)}"${disabled}
          value="${esc(value)}" placeholder="${esc(field.example ?? "")}"
          autocomplete="off" spellcheck="false"/>
        <button type="button" class="secret-toggle" data-secret-toggle="${esc(field.key)}"
          aria-label="${esc(t(lang, "showSecret"))}" aria-pressed="false"
          title="${esc(t(lang, "showSecret"))}">${iconSvg("eye", 17)}<span>${esc(t(lang, "show"))}</span></button></div>`;
    } else {
      control = `<input type="text" data-key="${esc(field.key)}"${disabled}
        value="${esc(value)}" placeholder="${esc(field.example ?? "")}"/>`;
    }
    return `<div class="field" data-field="${esc(field.key)}">
      <label>${esc(field.label)}${req}</label>${control}${hint}
      ${this.chipsHtml(field)}<div class="error-slot"></div></div>`;
  }

  private render(): void {
    if (!this.root) return;
    const body = this.root.querySelector<HTMLElement>(".body");
    if (!body) return;
    const lang = this.lang;
    const node = this.currentNode;
    // Preserve focus + caret across re-renders (fieldVisibility/options
    // updates from the host must not interrupt typing).
    const active = this.root.activeElement as HTMLInputElement | null;
    const focusKey = active?.dataset?.key ?? (active?.classList.contains("label-input") ? "__label" : null);
    const selStart = active?.selectionStart ?? null;
    const selEnd = active?.selectionEnd ?? null;

    if (!node) {
      body.innerHTML = `<p class="muted">${esc(t(lang, "selectStepToEdit"))}</p>`;
      return;
    }
    const def = this.nodeDef;
    const allFields = buildFormFields(def ?? undefined, node.config, lang);
    const fields = applyFieldOverrides(allFields, {
      fieldOptions: this.optionsOverride,
      fieldVisibility: this.visibilityOverride
    });
    const locked = this.isLocked();
    const disabled = this.isReadonly ? " disabled" : "";
    let formHtml: string;
    if (!def && this.source.loading) {
      formHtml = `<p class="muted">${esc(t(lang, "loadingContract"))}</p>`;
    } else if (!def && this.source.error) {
      formHtml = `<p class="muted">${esc(t(lang, "contractError"))}</p>`;
    } else if (!allFields.length) {
      formHtml = `<p class="muted">${esc(t(lang, "noFields"))}</p>`;
    } else {
      formHtml = fields.map((f) => this.fieldHtml(f)).join("");
    }
    body.innerHTML =
      `<div class="head"><span class="ic">${iconSvg(def?.icon, 18)}</span>` +
      `<span>${esc(node.label || (def ? localized(def.label, lang) : node.type))}</span></div>` +
      (def ? `<p class="sub">${esc(localized(def.description, lang))}</p>` : "") +
      (locked
        ? `<p class="locked-note">${esc(this.lockedMsg ?? t(lang, "lockedNode"))}</p>`
        : "") +
      `<div class="field"><label>${esc(t(lang, "stepName"))}</label>` +
      `<input type="text" class="label-input" value="${esc(node.label ?? "")}"${disabled}/></div>` +
      formHtml +
      (this.info ? `<p class="info-text">${esc(this.info)}</p>` : "") +
      this.infoActionsHtml() +
      (!this.isReadonly && !locked
        ? `<button type="button" class="delete-node">${iconSvg("trash", 15)}` +
          `<span>${esc(t(lang, "deleteStep"))}</span></button>`
        : "");
    this.wireForm(body, fields);
    const errors = this.currentErrors(fields);
    this.paintErrors(errors);
    this.emitValidate(errors);
    if (focusKey) {
      const target = focusKey === "__label"
        ? body.querySelector<HTMLInputElement>(".label-input")
        : body.querySelector<HTMLInputElement>(`[data-key="${focusKey}"]`);
      if (target && !target.disabled) {
        target.focus();
        try { target.setSelectionRange(selStart, selEnd); } catch { /* select/number */ }
      }
    }
  }

  private emitFieldChange(field: MuFormField, raw: unknown): void {
    const node = this.currentNode;
    if (!node) return;
    const value = coerceFieldValue(field, raw);
    if (JSON.stringify(node.config[field.key]) === JSON.stringify(value)) return;
    const config = { ...node.config, [field.key]: value };
    node.config = config; // internal copy only; host object untouched
    emit<MuPropertiesChangeDetail>(this, "change", {
      nodeId: node.id, config: { ...config }, key: field.key, value
    });
    this.refreshValidation();
  }

  private wireForm(body: HTMLElement, fields: MuFormField[]): void {
    const node = this.currentNode;
    if (!node) return;
    body.querySelector<HTMLInputElement>(".label-input")?.addEventListener("input", (e) => {
      const label = (e.target as HTMLInputElement).value;
      node.label = label;
      const head = body.querySelector<HTMLElement>(".head span:last-child");
      if (head) head.textContent = label;
      emit<MuLabelChangeDetail>(this, "label-change", { nodeId: node.id, label });
    });
    body.querySelector<HTMLElement>(".delete-node")?.addEventListener("click", () => {
      emit<MuDeleteNodeDetail>(this, "delete-node", { nodeId: node.id });
    });
    body.querySelectorAll<HTMLElement>("[data-panel-action]").forEach((button) => {
      button.addEventListener("click", () => {
        emit<MuPanelActionDetail>(this, "panel-action", {
          nodeId: node.id,
          actionId: button.dataset.panelAction as string
        });
      });
    });
    body.querySelectorAll<HTMLElement>("[data-secret-toggle]").forEach((button) => {
      button.addEventListener("click", () => {
        const input = body.querySelector<HTMLInputElement>(
          `[data-key="${button.dataset.secretToggle}"]`
        );
        if (!input) return;
        const reveal = input.type === "password";
        input.type = reveal ? "text" : "password";
        button.innerHTML = iconSvg(reveal ? "eyeOff" : "eye", 17) +
          `<span>${esc(t(this.lang, reveal ? "hide" : "show"))}</span>`;
        const label = t(this.lang, reveal ? "hideSecret" : "showSecret");
        button.setAttribute("aria-label", label);
        button.setAttribute("title", label);
        button.setAttribute("aria-pressed", String(reveal));
      });
    });
    body.querySelectorAll<HTMLElement>("[data-key]").forEach((el) => {
      const field = fields.find((f) => f.key === el.dataset.key);
      if (!field) return;
      const onInput = () => {
        const input = el as HTMLInputElement;
        const raw = field.type === "boolean" ? input.checked : input.value;
        this.emitFieldChange(field, raw);
      };
      // Text-like fields report on every keystroke; select/checkbox on change
      // (listening to both would double-emit for those controls).
      if (field.type === "select" || field.type === "boolean") {
        el.addEventListener("change", onInput);
      } else {
        el.addEventListener("input", onInput);
        el.addEventListener("change", onInput);
      }
    });
    body.querySelectorAll<HTMLElement>("[data-chip-field]").forEach((chip) => {
      // mousedown preventDefault keeps the input's focus + selection alive.
      chip.addEventListener("mousedown", (e) => e.preventDefault());
      chip.addEventListener("click", () => {
        const key = chip.dataset.chipField as string;
        const field = fields.find((f) => f.key === key);
        const input = body.querySelector<HTMLInputElement | HTMLTextAreaElement>(
          `[data-key="${key}"]`
        );
        if (!field || !input) return;
        const result = insertAtCursor(
          input.value, input.selectionStart, input.selectionEnd,
          chip.dataset.chipInsert ?? ""
        );
        input.value = result.value;
        input.focus();
        try { input.setSelectionRange(result.cursor, result.cursor); } catch { /* noop */ }
        this.emitFieldChange(field, result.value);
      });
    });
  }
}
