/**
 * <mu-workflow-canvas> — drag-and-drop workflow canvas, contract-driven.
 *
 *   <mu-workflow-canvas contract-url="https://demo.muonroi.com/api/ui/contract"
 *                       lang="vi" style="height:560px"></mu-workflow-canvas>
 *   canvas.graph = { nodes: [], edges: [] };
 *   palette.addEventListener("add-node", e => canvas.addNodeByType(e.detail.type));
 *   canvas.addEventListener("change", e => save(e.detail.graph));
 *   canvas.addEventListener("select", e => { panel.node = e.detail.node; });
 *
 * Interactions (extracted from the Studio canvas): drag nodes, drag from an
 * output port to a target node to connect (condition steps expose Đúng/Sai —
 * True/False — branch ports), click-port-then-click-node as a fallback, pan
 * by dragging the background, zoom with the toolbar/wheel, drop palette
 * items, Delete key / buttons to remove or duplicate the selected node.
 * Rejected connections emit `connect-error` with a machine-readable reason.
 */
import type { UiContract, UiNodeDef } from "@muonroi/ui-engine-contract";
import { nodeByType } from "@muonroi/ui-engine-contract";
import { ContractSource, HTMLElementBase, emit, esc } from "./base.js";
import {
  addNodeToGraph, cloneGraph, connectNodes, duplicateNode, emptyGraph,
  hasInput, hasOutput, isBranchDef, removeNode,
  type ConnectRejectReason, type MuGraphNode, type MuWorkflowGraph
} from "./graph.js";
import { iconSvg } from "./icons.js";
import { localized, normalizeLang, t, type MuLang } from "./i18n.js";
import { MU_HOST_CSS } from "./tokens.js";

export interface MuCanvasChangeDetail { graph: MuWorkflowGraph }
export interface MuCanvasSelectDetail { nodeId: string | null; node: MuGraphNode | null }
export interface MuConnectErrorDetail {
  reason: ConnectRejectReason; fromId: string; toId: string; kind: string;
}

const NODE_W = 190;
const NODE_H = 84;

const CSS = `${MU_HOST_CSS}
:host { height: 100%; min-height: 320px; }
.wrap { display: flex; flex-direction: column; height: 100%; }
.tools { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; padding: 0 2px 8px; }
.tools button { background: var(--_surface); border: 1px solid var(--_border);
  border-radius: 9px; min-width: 38px; min-height: 36px; padding: 6px 10px;
  display: inline-flex; align-items: center; gap: 6px; font-weight: 700; color: var(--_text); }
.tools .hint { color: var(--_muted); font-size: 12.5px; }
.viewport { position: relative; flex: 1; overflow: hidden; border: 1px solid var(--_border);
  border-radius: var(--_radius); background-color: #fbfdfd;
  background-image: radial-gradient(circle, var(--_border) 1px, transparent 1px);
  background-size: 24px 24px; touch-action: none; }
.world { position: absolute; left: 0; top: 0; width: 2200px; height: 1100px;
  transform-origin: 0 0; }
svg.edges { position: absolute; inset: 0; width: 2200px; height: 1100px; pointer-events: none; }
svg.edges path { pointer-events: stroke; }
.edge-label { font-size: 12px; font-weight: 800; fill: var(--_muted); }
.node { position: absolute; width: ${NODE_W}px; min-height: ${NODE_H}px; background: var(--_surface);
  border: 2px solid var(--_border); border-radius: 14px; padding: 11px 12px;
  box-shadow: 0 2px 8px rgba(0,0,0,.10); cursor: grab; user-select: none; }
.node.selected { border-color: var(--_brand); box-shadow: 0 0 0 3px color-mix(in srgb, var(--_brand) 25%, transparent); }
.node.connecting { border-color: var(--_warn); }
.node .title { font-weight: 800; line-height: 1.3; display: flex; gap: 6px; align-items: center; }
.node .title .ic { color: var(--_brand-dark); line-height: 0; }
.node .type { font-size: 11px; color: var(--_muted); text-transform: uppercase; letter-spacing: .04em; }
.node .actions { position: absolute; top: 6px; right: 6px; display: none; gap: 2px; }
.node.selected .actions { display: flex; }
.node .actions button { border: 0; background: transparent; padding: 3px; line-height: 0; color: var(--_muted); }
.node .actions button:hover { color: var(--_bad); }
.port, .port-in { position: absolute; width: 18px; height: 18px; border-radius: 50%;
  border: 2px solid var(--_surface); background: var(--_brand); padding: 0; z-index: 2; }
.port { right: -10px; }
.port-in { left: -10px; top: calc(50% - 9px); background: var(--_muted); }
.port:hover, .port-in:hover { transform: scale(1.25); }
.port-true { top: calc(32% - 9px); background: var(--_ok); }
.port-false { top: calc(68% - 9px); background: var(--_bad); }
.port-plain { top: calc(50% - 9px); }
.port-label { position: absolute; right: 20px; top: 50%; transform: translateY(-50%);
  font-size: 11px; font-weight: 800; white-space: nowrap; }
.port-true .port-label { color: var(--_ok); }
.port-false .port-label { color: var(--_bad); }
.empty { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  text-align: center; color: var(--_muted); padding: 24px; pointer-events: none; font-weight: 650; }
`;

interface PendingConnect { fromId: string; kind: string }

export class MuWorkflowCanvas extends HTMLElementBase {
  static observedAttributes = ["contract-url", "lang"];

  private readonly source = new ContractSource(() => this.renderNodes());
  private currentGraph: MuWorkflowGraph = emptyGraph();
  private selectedId: string | null = null;
  private zoom = 0.85;
  private panX = 0;
  private panY = 0;
  private pending: PendingConnect | null = null;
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

  get graph(): MuWorkflowGraph { return cloneGraph(this.currentGraph); }
  set graph(value: MuWorkflowGraph | null | undefined) {
    this.currentGraph = cloneGraph(value ?? emptyGraph());
    if (this.selectedId && !this.currentGraph.nodes.some((n) => n.id === this.selectedId)) {
      this.selectedId = null;
    }
    this.renderNodes();
  }

  get selectedNodeId(): string | null { return this.selectedId; }
  set selectedNodeId(value: string | null) { this.select(value, false); }

  connectedCallback(): void {
    if (!this.root) {
      this.root = this.attachShadow({ mode: "open" });
      this.root.innerHTML = `<style>${CSS}</style>
        <div class="wrap">
          <div class="tools">
            <button data-act="zoom-out" aria-label="">${iconSvg("minus", 15)}</button>
            <span class="zoom-label">85%</span>
            <button data-act="zoom-in" aria-label="">${iconSvg("plus", 15)}</button>
            <button data-act="fit">${iconSvg("maximize", 15)}<span class="fit-label"></span></button>
            <span class="hint"></span>
          </div>
          <div class="viewport" part="viewport">
            <div class="world">
              <svg class="edges" viewBox="0 0 2200 1100" aria-hidden="true"></svg>
              <div class="nodes"></div>
            </div>
            <div class="empty" hidden></div>
          </div>
        </div>`;
      this.wireChrome();
    }
    this.source.setUrl(this.contractUrl);
    this.renderNodes();
  }

  attributeChangedCallback(name: string): void {
    if (!this.root) return;
    if (name === "contract-url") this.source.setUrl(this.contractUrl);
    this.renderNodes();
  }

  /** Adds a node of `type` (from the loaded contract) and selects it. */
  addNodeByType(type: string, x?: number, y?: number): MuGraphNode | null {
    const def = this.source.contract ? nodeByType(this.source.contract, type) : undefined;
    if (!def) return null;
    const result = addNodeToGraph(this.currentGraph, def, { x, y, lang: this.lang });
    this.currentGraph = result.graph;
    this.selectedId = result.node.id;
    this.renderNodes();
    this.emitChange();
    this.emitSelect();
    return result.node;
  }

  deleteSelected(): void {
    if (!this.selectedId) return;
    this.currentGraph = removeNode(this.currentGraph, this.selectedId);
    this.selectedId = null;
    this.renderNodes();
    this.emitChange();
    this.emitSelect();
  }

  duplicateSelected(): void {
    if (!this.selectedId) return;
    const result = duplicateNode(this.currentGraph, this.selectedId);
    if (!result.node) return;
    this.currentGraph = result.graph;
    this.selectedId = result.node.id;
    this.renderNodes();
    this.emitChange();
    this.emitSelect();
  }

  fitToView(): void {
    const viewport = this.root?.querySelector<HTMLElement>(".viewport");
    if (!viewport || !this.currentGraph.nodes.length) {
      this.zoom = 0.85; this.panX = 0; this.panY = 0; this.applyTransform();
      return;
    }
    const pad = 36;
    const minX = Math.min(...this.currentGraph.nodes.map((n) => n.x)) - 16;
    const minY = Math.min(...this.currentGraph.nodes.map((n) => n.y));
    const maxX = Math.max(...this.currentGraph.nodes.map((n) => n.x + NODE_W)) + 30;
    const maxY = Math.max(...this.currentGraph.nodes.map((n) => n.y + NODE_H));
    const bw = Math.max(1, maxX - minX);
    const bh = Math.max(1, maxY - minY);
    const w = viewport.clientWidth || 800;
    const h = viewport.clientHeight || 480;
    this.zoom = Math.min(1.2, Math.max(0.35, Math.min((w - pad * 2) / bw, (h - pad * 2) / bh)));
    this.panX = (w - bw * this.zoom) / 2 - minX * this.zoom;
    this.panY = Math.max(pad - minY * this.zoom, (h - bh * this.zoom) / 2 - minY * this.zoom);
    this.applyTransform();
  }

  private defOf(node: MuGraphNode): UiNodeDef | undefined {
    return this.source.contract ? nodeByType(this.source.contract, node.type) : undefined;
  }

  private emitChange(): void {
    emit<MuCanvasChangeDetail>(this, "change", { graph: this.graph });
  }

  private emitSelect(): void {
    const node = this.currentGraph.nodes.find((n) => n.id === this.selectedId) ?? null;
    emit<MuCanvasSelectDetail>(this, "select", {
      nodeId: this.selectedId,
      node: node ? (JSON.parse(JSON.stringify(node)) as MuGraphNode) : null
    });
  }

  private select(id: string | null, announce = true): void {
    this.selectedId = id;
    this.renderNodes();
    if (announce) this.emitSelect();
  }

  private applyTransform(): void {
    const world = this.root?.querySelector<HTMLElement>(".world");
    if (world) world.style.transform = `translate(${this.panX}px,${this.panY}px) scale(${this.zoom})`;
    const label = this.root?.querySelector<HTMLElement>(".zoom-label");
    if (label) label.textContent = `${Math.round(this.zoom * 100)}%`;
  }

  private outAnchor(node: MuGraphNode, kind: string): [number, number] {
    const frac = kind === "true" ? 0.32 : kind === "false" ? 0.68 : 0.5;
    return [node.x + NODE_W, node.y + NODE_H * frac];
  }

  private edgePath(from: MuGraphNode, to: MuGraphNode, kind: string): string {
    const [x1, y1] = this.outAnchor(from, kind);
    const x2 = to.x;
    const y2 = to.y + NODE_H / 2;
    const mid = Math.max(50, Math.abs(x2 - x1) / 2);
    return `M ${x1} ${y1} C ${x1 + mid} ${y1}, ${x2 - mid} ${y2}, ${x2} ${y2}`;
  }

  private renderEdges(temp?: { fromId: string; kind: string; x: number; y: number }): void {
    const svg = this.root?.querySelector<SVGSVGElement>("svg.edges");
    if (!svg) return;
    const byId = new Map(this.currentGraph.nodes.map((n) => [n.id, n]));
    const lang = this.lang;
    let html = this.currentGraph.edges.map((edge) => {
      const from = byId.get(edge.from);
      const to = byId.get(edge.to);
      if (!from || !to) return "";
      const color = edge.kind === "true" ? "var(--_ok)" : edge.kind === "false" ? "var(--_bad)" : "#7d9999";
      const label = edge.kind === "true" ? t(lang, "trueBranch")
        : edge.kind === "false" ? t(lang, "falseBranch") : "";
      const [x1, y1] = this.outAnchor(from, edge.kind);
      const labelHtml = label
        ? `<text class="edge-label" x="${(x1 + to.x) / 2}" y="${(y1 + to.y + NODE_H / 2) / 2 - 6}"
             text-anchor="middle" fill="${color}">${esc(label)}</text>`
        : "";
      return `<path d="${this.edgePath(from, to, edge.kind)}" fill="none"
        stroke="${color}" stroke-width="2.5"/>${labelHtml}`;
    }).join("");
    if (temp) {
      const from = byId.get(temp.fromId);
      if (from) {
        const [x1, y1] = this.outAnchor(from, temp.kind);
        const mid = Math.max(50, Math.abs(temp.x - x1) / 2);
        const color = temp.kind === "true" ? "var(--_ok)" : temp.kind === "false" ? "var(--_bad)" : "var(--_brand)";
        html += `<path d="M ${x1} ${y1} C ${x1 + mid} ${y1}, ${temp.x - mid} ${temp.y}, ${temp.x} ${temp.y}"
          fill="none" stroke="${color}" stroke-width="2.5" stroke-dasharray="6 4"/>`;
      }
    }
    svg.innerHTML = html;
  }

  private nodeHtml(node: MuGraphNode): string {
    const lang = this.lang;
    const def = this.defOf(node);
    const branch = isBranchDef(def) ||
      this.currentGraph.edges.some((e) => e.from === node.id && (e.kind === "true" || e.kind === "false"));
    const ports: string[] = [];
    if (hasInput(def)) {
      ports.push(`<button class="port-in" data-port-in="${esc(node.id)}"
        aria-label="${esc(t(lang, "inputPort"))}: ${esc(node.label)}"></button>`);
    }
    if (hasOutput(def)) {
      if (branch) {
        ports.push(
          `<button class="port port-true" data-port="${esc(node.id)}" data-kind="true"
             aria-label="${esc(t(lang, "trueBranch"))}: ${esc(node.label)}">
             <span class="port-label">${esc(t(lang, "trueBranch"))}</span></button>`,
          `<button class="port port-false" data-port="${esc(node.id)}" data-kind="false"
             aria-label="${esc(t(lang, "falseBranch"))}: ${esc(node.label)}">
             <span class="port-label">${esc(t(lang, "falseBranch"))}</span></button>`
        );
      } else {
        ports.push(`<button class="port port-plain" data-port="${esc(node.id)}" data-kind="dependsOn"
          aria-label="${esc(t(lang, "nextStep"))}: ${esc(node.label)}"></button>`);
      }
    }
    return `<div class="node ${node.id === this.selectedId ? "selected" : ""}
        ${this.pending?.fromId === node.id ? "connecting" : ""}"
        data-node="${esc(node.id)}" tabindex="0" role="button"
        aria-label="${esc(node.label)}" style="left:${node.x}px;top:${node.y}px">
      <div class="actions">
        <button data-act="duplicate" title="${esc(t(lang, "duplicateStep"))}">${iconSvg("copy", 14)}</button>
        <button data-act="delete" title="${esc(t(lang, "deleteStep"))}">${iconSvg("trash", 14)}</button>
      </div>
      <div class="title"><span class="ic">${iconSvg(def?.icon, 17)}</span>
        <span>${esc(node.label || (def ? localized(def.label, lang) : node.type))}</span></div>
      <div class="type">${esc(node.type)}</div>
      ${ports.join("")}
    </div>`;
  }

  private renderNodes(): void {
    if (!this.root) return;
    const lang = this.lang;
    const hint = this.root.querySelector<HTMLElement>(".hint");
    if (hint) hint.textContent = t(lang, "connectHint");
    const fitLabel = this.root.querySelector<HTMLElement>(".fit-label");
    if (fitLabel) fitLabel.textContent = t(lang, "fitView");
    this.root.querySelector('[data-act="zoom-in"]')?.setAttribute("aria-label", t(lang, "zoomIn"));
    this.root.querySelector('[data-act="zoom-out"]')?.setAttribute("aria-label", t(lang, "zoomOut"));
    const empty = this.root.querySelector<HTMLElement>(".empty");
    if (empty) {
      empty.hidden = this.currentGraph.nodes.length > 0;
      empty.textContent = t(lang, "emptyCanvas");
    }
    const nodesEl = this.root.querySelector<HTMLElement>(".nodes");
    if (!nodesEl) return;
    nodesEl.innerHTML = this.currentGraph.nodes.map((n) => this.nodeHtml(n)).join("");
    this.renderEdges();
    this.applyTransform();
    nodesEl.querySelectorAll<HTMLElement>(".node").forEach((el) => this.wireNode(el));
  }

  private tryConnect(fromId: string, toId: string, kind: string): void {
    const result = connectNodes(this.currentGraph, fromId, toId, kind, this.source.contract);
    this.pending = null;
    if (!result.ok) {
      this.renderNodes();
      emit<MuConnectErrorDetail>(this, "connect-error", {
        reason: result.reason ?? "unknown-node", fromId, toId, kind
      });
      return;
    }
    this.currentGraph = result.graph;
    this.renderNodes();
    this.emitChange();
  }

  private wireNode(el: HTMLElement): void {
    const id = el.dataset.node as string;
    el.querySelector('[data-act="delete"]')?.addEventListener("click", (e) => {
      e.stopPropagation();
      this.selectedId = id;
      this.deleteSelected();
    });
    el.querySelector('[data-act="duplicate"]')?.addEventListener("click", (e) => {
      e.stopPropagation();
      this.selectedId = id;
      this.duplicateSelected();
    });
    el.querySelectorAll<HTMLElement>("[data-port]").forEach((port) => {
      port.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.startConnectDrag(e as PointerEvent, id, port.dataset.kind ?? "dependsOn");
      });
    });
    el.addEventListener("pointerdown", (e) => {
      const event = e as PointerEvent;
      if ((event.target as HTMLElement).closest("[data-port],[data-port-in],.actions")) return;
      if (this.pending && this.pending.fromId !== id) {
        this.tryConnect(this.pending.fromId, id, this.pending.kind);
        return;
      }
      this.select(id);
      this.startNodeDrag(event, el, id);
    });
    el.addEventListener("keydown", (e) => {
      const event = e as KeyboardEvent;
      if (event.key === "Delete" || event.key === "Backspace") {
        this.selectedId = id;
        this.deleteSelected();
      }
      if (event.key === "Enter") this.select(id);
      if (event.key === "Escape") {
        this.pending = null;
        this.renderNodes();
      }
    });
  }

  private startNodeDrag(event: PointerEvent, el: HTMLElement, id: string): void {
    const node = this.currentGraph.nodes.find((n) => n.id === id);
    if (!node) return;
    const startX = event.clientX;
    const startY = event.clientY;
    const origX = node.x;
    const origY = node.y;
    let moved = false;
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / this.zoom;
      const dy = (ev.clientY - startY) / this.zoom;
      if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
      if (!moved) return;
      node.x = Math.max(0, Math.round(origX + dx));
      node.y = Math.max(0, Math.round(origY + dy));
      el.style.left = `${node.x}px`;
      el.style.top = `${node.y}px`;
      this.renderEdges();
    };
    const up = () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      if (moved) this.emitChange();
    };
    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerup", up);
  }

  private startConnectDrag(event: PointerEvent, fromId: string, kind: string): void {
    this.pending = { fromId, kind };
    this.renderNodes();
    const viewport = this.root?.querySelector<HTMLElement>(".viewport");
    const startX = event.clientX;
    const startY = event.clientY;
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - startX) + Math.abs(ev.clientY - startY) > 5) moved = true;
      if (!moved || !viewport) return;
      const rect = viewport.getBoundingClientRect();
      const x = (ev.clientX - rect.left - this.panX) / this.zoom;
      const y = (ev.clientY - rect.top - this.panY) / this.zoom;
      this.renderEdges({ fromId, kind, x, y });
    };
    const up = (ev: PointerEvent) => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      if (!moved) return; // click-to-connect: pending stays until a node click
      const target = this.root?.elementFromPoint?.(ev.clientX, ev.clientY) as HTMLElement | null;
      const nodeEl = target?.closest?.("[data-node]") as HTMLElement | null;
      if (nodeEl?.dataset.node && nodeEl.dataset.node !== fromId) {
        this.tryConnect(fromId, nodeEl.dataset.node, kind);
      } else {
        this.pending = null;
        this.renderNodes();
      }
    };
    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerup", up);
  }

  private wireChrome(): void {
    if (!this.root) return;
    this.root.querySelector('[data-act="zoom-in"]')?.addEventListener("click", () => {
      this.zoom = Math.min(1.6, this.zoom + 0.1);
      this.applyTransform();
    });
    this.root.querySelector('[data-act="zoom-out"]')?.addEventListener("click", () => {
      this.zoom = Math.max(0.35, this.zoom - 0.1);
      this.applyTransform();
    });
    this.root.querySelector('[data-act="fit"]')?.addEventListener("click", () => this.fitToView());
    const viewport = this.root.querySelector<HTMLElement>(".viewport");
    if (!viewport) return;
    viewport.addEventListener("wheel", (e) => {
      const event = e as WheelEvent;
      event.preventDefault();
      this.zoom = Math.min(1.6, Math.max(0.35, this.zoom + (event.deltaY < 0 ? 0.07 : -0.07)));
      this.applyTransform();
    }, { passive: false });
    viewport.addEventListener("pointerdown", (e) => {
      const event = e as PointerEvent;
      const target = event.target as HTMLElement;
      if (target.closest(".node")) return;
      this.pending = null;
      this.select(null);
      const startX = event.clientX - this.panX;
      const startY = event.clientY - this.panY;
      const move = (ev: PointerEvent) => {
        this.panX = ev.clientX - startX;
        this.panY = ev.clientY - startY;
        this.applyTransform();
      };
      const up = () => {
        document.removeEventListener("pointermove", move);
        document.removeEventListener("pointerup", up);
      };
      document.addEventListener("pointermove", move, { passive: true });
      document.addEventListener("pointerup", up);
    });
    viewport.addEventListener("dragover", (e) => e.preventDefault());
    viewport.addEventListener("drop", (e) => {
      const event = e as DragEvent;
      event.preventDefault();
      const type = event.dataTransfer?.getData("application/x-mu-node-type") ||
        event.dataTransfer?.getData("text/node-type");
      if (!type) return;
      const rect = viewport.getBoundingClientRect();
      const x = (event.clientX - rect.left - this.panX) / this.zoom - NODE_W / 2;
      const y = (event.clientY - rect.top - this.panY) / this.zoom - NODE_H / 2;
      this.addNodeByType(type, Math.max(0, x), Math.max(0, y));
    });
  }
}
