/**
 * <mu-node-palette> — contract-driven step palette.
 *
 *   <mu-node-palette contract-url="https://demo.muonroi.com/api/ui/contract" lang="vi">
 *   </mu-node-palette>
 *   palette.addEventListener("add-node", e => canvas.addNodeByType(e.detail.type));
 *
 * Or set the `contract` property to a UiContract object. Filter by context
 * with the `visibleTypes` / `hiddenTypes` properties (e.g. pricing-only vs
 * generic steps). Emits `contract-loaded` {contract} / `contract-error`
 * {error} when the contract resolves or fails. Items are grouped
 * and searchable; click emits `add-node`, drag sets `text/node-type` (and
 * `application/x-mu-node-type`) on the DataTransfer for canvas drop targets.
 * A node type added on the backend appears here with no frontend change.
 */
import type { UiContract, UiNodeDef } from "@muonroi/ui-engine-contract";
import {
  ContractSource, HTMLElementBase, emit, esc,
  type MuContractErrorDetail, type MuContractLoadedDetail
} from "./base.js";
import { iconSvg } from "./icons.js";
import { localized, normalizeLang, t, type MuLang } from "./i18n.js";
import { filterPaletteGroups } from "./palette.js";
import { MU_HOST_CSS } from "./tokens.js";

export interface MuAddNodeDetail {
  type: string;
  def: UiNodeDef;
}

const CSS = `${MU_HOST_CSS}
.search { width: 100%; margin-bottom: 8px; }
.group { font-size: 12px; font-weight: 800; text-transform: uppercase;
  color: var(--_muted); margin: 14px 0 6px; }
.item { display: flex; gap: 9px; align-items: center; width: 100%; text-align: left;
  background: var(--_surface); border: 1px solid var(--_border); border-radius: 11px;
  padding: 11px 12px; margin-bottom: 7px; font-weight: 650; cursor: grab; min-height: 48px;
  color: var(--_text); }
.item:hover { border-color: var(--_brand); }
.item .ic { color: var(--_brand-dark); line-height: 0; }
.item .desc { display: block; font-size: 12px; color: var(--_muted); font-weight: 400; }
.muted { color: var(--_muted); font-size: 13px; }
.error { color: var(--_bad); font-size: 13px; font-weight: 650; }
`;

export class MuNodePalette extends HTMLElementBase {
  static observedAttributes = ["contract-url", "lang"];

  private readonly source = new ContractSource(() => this.renderList(), {
    onLoaded: (contract) => emit<MuContractLoadedDetail>(this, "contract-loaded", { contract }),
    onError: (error) => emit<MuContractErrorDetail>(this, "contract-error", { error })
  });
  private query = "";
  private visibleList: string[] | null = null;
  private hiddenList: string[] = [];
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

  /** Only these node types are shown; null shows everything. */
  get visibleTypes(): string[] | null { return this.visibleList ? [...this.visibleList] : null; }
  set visibleTypes(value: string[] | null | undefined) {
    this.visibleList = value ? [...value] : null;
    this.renderList();
  }

  /** Node types to hide (applied after visibleTypes). */
  get hiddenTypes(): string[] { return [...this.hiddenList]; }
  set hiddenTypes(value: string[] | null | undefined) {
    this.hiddenList = value ? [...value] : [];
    this.renderList();
  }

  connectedCallback(): void {
    if (!this.root) {
      this.root = this.attachShadow({ mode: "open" });
      this.root.innerHTML = `<style>${CSS}</style>
        <input class="search" type="search" part="search"/>
        <div class="list" part="list"></div>`;
      const search = this.root.querySelector<HTMLInputElement>(".search");
      search?.addEventListener("input", () => {
        this.query = search.value;
        this.renderList();
      });
    }
    this.source.setUrl(this.contractUrl);
    this.renderList();
  }

  attributeChangedCallback(name: string): void {
    if (!this.root) return;
    if (name === "contract-url") this.source.setUrl(this.contractUrl);
    this.renderList();
  }

  private renderList(): void {
    if (!this.root) return;
    const lang = this.lang;
    const search = this.root.querySelector<HTMLInputElement>(".search");
    if (search) search.placeholder = t(lang, "searchSteps");
    const list = this.root.querySelector<HTMLElement>(".list");
    if (!list) return;
    if (this.source.loading && !this.source.contract) {
      list.innerHTML = `<p class="muted">${esc(t(lang, "loadingContract"))}</p>`;
      return;
    }
    if (this.source.error && !this.source.contract) {
      list.innerHTML = `<p class="error">${esc(t(lang, "contractError"))}</p>
        <p class="muted">${esc(this.source.error)}</p>`;
      return;
    }
    const groups = filterPaletteGroups(this.source.contract, this.query, lang, {
      visibleTypes: this.visibleList, hiddenTypes: this.hiddenList
    });
    if (!groups.length) {
      list.innerHTML = `<p class="muted">${esc(t(lang, "noStepsFound"))}</p>`;
      return;
    }
    list.innerHTML = groups.map((group) =>
      `<div class="group">${esc(localized(group.group, lang))}</div>` +
      group.nodes.map((def) =>
        `<button class="item" draggable="true" data-type="${esc(def.type)}"
           title="${esc(localized(def.description, lang))}. ${esc(t(lang, "dragOrClick"))}.">
           <span class="ic" aria-hidden="true">${iconSvg(def.icon, 19)}</span>
           <span>${esc(localized(def.label, lang))}
             <span class="desc">${esc(localized(def.description, lang))}</span></span>
         </button>`).join("")
    ).join("");
    list.querySelectorAll<HTMLElement>("[data-type]").forEach((el) => {
      const def = this.source.contract?.nodes.find((n) => n.type === el.dataset.type);
      if (!def) return;
      el.addEventListener("click", () =>
        emit<MuAddNodeDetail>(this, "add-node", { type: def.type, def }));
      el.addEventListener("dragstart", (event) => {
        const dt = (event as DragEvent).dataTransfer;
        dt?.setData("text/node-type", def.type);
        dt?.setData("application/x-mu-node-type", def.type);
        if (dt) dt.effectAllowed = "copy";
      });
    });
  }
}
