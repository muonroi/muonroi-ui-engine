/**
 * <mu-workflow-canvas> — drag-and-drop workflow canvas, contract-driven.
 *
 *   <mu-workflow-canvas contract-url="https://demo.muonroi.com/api/ui/contract"
 *                       lang="vi" style="height:560px"></mu-workflow-canvas>
 *   canvas.graph = { nodes: [], edges: [] };
 *   palette.addEventListener("add-node", e => canvas.addNodeByType(e.detail.type));
 *   canvas.addEventListener("change", e => save(e.detail.graph, e.detail.reason));
 *   canvas.addEventListener("select", e => { panel.node = e.detail.node; });
 *
 * Interactions (extracted from the Studio canvas): drag nodes, drag from an
 * output port to a target node to connect (output ports come from the
 * contract definition: plain steps one unlabelled port, condition steps
 * Đúng/Sai — True/False, loop steps Mỗi mục/Xong vòng lặp — Each item/After
 * loop, any future multi-port type likewise), drag backwards from an input
 * port to a previous node (multi-port steps must be dropped on the intended
 * port), click-port-
 * then-click-node as a fallback, click an edge to select it and Delete to
 * remove it, pan by dragging the background, zoom with the toolbar/wheel,
 * drop palette items, Delete key / buttons to remove or duplicate the
 * selected node. Rejected connections emit `connect-error` with a
 * machine-readable reason.
 *
 * Host state properties: `lockedTypes` (system nodes: badge, no
 * delete/duplicate, still drag/connect/select), `readonly` (select + pan/zoom
 * only), `nodeStates` (run status + effect text), `nodeIssues` (error badge
 * + tooltip), `nodeSummary` (per-node summary line; `metadata.ruleCode` is
 * also shown), `selectedEdgeIndex`, `fitOnGraphSet`. Events: `change`
 * {graph, reason}, `select` {nodeId, node}, `select-edge` {index, edge},
 * `connect-error`, `contract-loaded` {contract}, `contract-error` {error}.
 */
import type { UiContract, UiNodeDef } from "@muonroi/ui-engine-contract";
import { nodeByType } from "@muonroi/ui-engine-contract";
import {
  ContractSource, HTMLElementBase, emit, esc,
  type MuContractErrorDetail, type MuContractLoadedDetail
} from "./base.js";
import {
  addNodeToGraph, cloneGraph, connectNodes, duplicateNode, emptyGraph,
  hasInput, hasOutput, isBranchDef, isEmptyishGraph, isLockedType,
  nodeRuleCode, nodeSummaryText, removeEdge, removeNode,
  resolveReverseConnectKind,
  type ConnectRejectReason, type MuCanvasChangeReason, type MuGraphEdge,
  type MuGraphNode, type MuNodeState, type MuWorkflowGraph
} from "./graph.js";
import { iconSvg } from "./icons.js";
import { localized, normalizeLang, t, type MuLang } from "./i18n.js";
import {
  outputEdgeColor, outputPortAnchorFraction, outputPortColor, outputPortFraction,
  outputPortLabel, portLabelText, resolveOutputPorts
} from "./ports.js";
import { MU_HOST_CSS } from "./tokens.js";

export interface MuCanvasChangeDetail {
  graph: MuWorkflowGraph;
  reason: MuCanvasChangeReason;
}
export interface MuCanvasSelectDetail { nodeId: string | null; node: MuGraphNode | null }
export interface MuCanvasSelectEdgeDetail { index: number | null; edge: MuGraphEdge | null }
export interface MuConnectErrorDetail {
  reason: ConnectRejectReason; fromId: string; toId: string; kind: string;
}
export type { MuCanvasChangeReason, MuNodeState };

const NODE_W = 190;
const NODE_H = 84;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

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
svg.edges path.edge-hit { pointer-events: stroke; cursor: pointer; }
.edge-label { font-size: 12px; font-weight: 800; fill: var(--_muted); }
.node { position: absolute; width: ${NODE_W}px; min-height: ${NODE_H}px; background: var(--_surface);
  border: 2px solid var(--_border); border-radius: 14px; padding: 11px 12px;
  box-shadow: 0 2px 8px rgba(0,0,0,.10); cursor: grab; user-select: none; }
.node.readonly { cursor: pointer; }
.node.selected { border-color: var(--_brand); box-shadow: 0 0 0 3px color-mix(in srgb, var(--_brand) 25%, transparent); }
.node.connecting { border-color: var(--_warn); }
.node.state-running { border-color: var(--_warn); box-shadow: 0 0 0 3px color-mix(in srgb, var(--_warn) 30%, transparent); }
.node.state-ok { border-color: var(--_ok); }
.node.state-error, .node.has-issues { border-color: var(--_bad); }
.node.state-skipped { opacity: .55; }
.node.highlighted { box-shadow: 0 0 0 4px color-mix(in srgb, var(--_warn) 45%, transparent); }
.node .title { font-weight: 800; line-height: 1.3; display: flex; gap: 6px; align-items: center; }
.node .title .ic { color: var(--_brand-dark); line-height: 0; }
.node .type { font-size: 11px; color: var(--_muted); text-transform: uppercase; letter-spacing: .04em; }
.node .summary { font-size: 12px; color: var(--_muted); margin-top: 3px; line-height: 1.35;
  overflow-wrap: anywhere; }
.node .rule-code { font-size: 11px; font-weight: 700; color: var(--_brand-dark); margin-top: 2px; }
.node .effect { font-size: 12px; font-weight: 650; margin-top: 4px; line-height: 1.35;
  overflow-wrap: anywhere; }
.node.state-ok .effect { color: var(--_ok); }
.node.state-error .effect, .node.has-issues .effect { color: var(--_bad); }
.node.state-running .effect { color: var(--_warn); }
.badge { display: inline-block; font-size: 10.5px; font-weight: 800; border-radius: 999px;
  padding: 1px 7px; background: var(--_brand-soft); color: var(--_brand-dark);
  text-transform: uppercase; letter-spacing: .04em; white-space: nowrap; }
.badge-issue { background: var(--_bad); color: #fff; }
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
.port-each { background: var(--_brand); }
.port-done { background: var(--_muted); }
.port-plain { top: calc(50% - 9px); }
.port-label { position: absolute; left: 22px; background: var(--_surface); padding: 0 4px; border-radius: 6px; top: 50%; transform: translateY(-50%);
  font-size: 11px; font-weight: 800; white-space: nowrap; }
.port-true .port-label { color: var(--_ok); }
.port-false .port-label { color: var(--_bad); }
.port-each .port-label { color: var(--_brand); }
.port-done .port-label { color: var(--_muted); }
.empty { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  text-align: center; color: var(--_muted); padding: 24px; pointer-events: none; font-weight: 650; }
.empty[hidden] { display: none; }
.empty.single { align-items: flex-end; padding-bottom: 28px; }
`;

type PendingConnect =
  | { mode: "forward"; fromId: string; kind: string }
  | { mode: "reverse"; toId: string };

interface TempEdge { x1: number; y1: number; x2: number; y2: number; kind: string }

export class MuWorkflowCanvas extends HTMLElementBase {
  static observedAttributes = ["contract-url", "lang", "readonly"];

  private readonly source = new ContractSource(() => this.renderNodes(), {
    onLoaded: (contract) => emit<MuContractLoadedDetail>(this, "contract-loaded", { contract }),
    onError: (error) => emit<MuContractErrorDetail>(this, "contract-error", { error })
  });
  private currentGraph: MuWorkflowGraph = emptyGraph();
  private selectedId: string | null = null;
  private selectedEdge: number | null = null;
  private zoom = 0.85;
  private panX = 0;
  private panY = 0;
  private pending: PendingConnect | null = null;
  private root: ShadowRoot | null = null;
  private locked: string[] = [];
  private isReadonly = false;
  private states: Record<string, MuNodeState> = {};
  private issues: Record<string, string[]> = {};
  private summaryFn: ((node: MuGraphNode) => string) | null = null;
  private highlightedId: string | null = null;
  private fitOnSet = false;
  /** Rendered node heights (offsetHeight), measured after each render. */
  private nodeHeights = new Map<string, number>();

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
    if (this.selectedEdge !== null && this.selectedEdge >= this.currentGraph.edges.length) {
      this.selectedEdge = null;
    }
    this.renderNodes();
    if (this.fitOnSet && this.root) this.fitToView();
  }

  get selectedNodeId(): string | null { return this.selectedId; }
  set selectedNodeId(value: string | null) { this.select(value, false); }

  /** System node types: badge shown, delete/duplicate disabled. */
  get lockedTypes(): string[] { return [...this.locked]; }
  set lockedTypes(value: string[] | null | undefined) {
    this.locked = value ? [...value] : [];
    this.renderNodes();
  }

  /** Read-only: select + pan/zoom only (no drag/connect/add/delete/duplicate). */
  get readonly(): boolean { return this.isReadonly; }
  set readonly(value: boolean) {
    this.isReadonly = !!value;
    if (this.isReadonly) this.pending = null;
    this.renderNodes();
  }

  /** Per-node run state: status highlight + effect text line. */
  get nodeStates(): Record<string, MuNodeState> { return { ...this.states }; }
  set nodeStates(value: Record<string, MuNodeState> | null | undefined) {
    this.states = value ? { ...value } : {};
    this.renderNodes();
  }

  /** Per-node validation issues: error badge/style + tooltip. */
  get nodeIssues(): Record<string, string[]> { return { ...this.issues }; }
  set nodeIssues(value: Record<string, string[]> | null | undefined) {
    this.issues = value ? { ...value } : {};
    this.renderNodes();
  }

  /** Host summary line per node (shown under the label, above ruleCode). */
  get nodeSummary(): ((node: MuGraphNode) => string) | null { return this.summaryFn; }
  set nodeSummary(value: ((node: MuGraphNode) => string) | null | undefined) {
    this.summaryFn = value ?? null;
    this.renderNodes();
  }

  /** Selected edge index (setting it does not emit; user clicks do). */
  get selectedEdgeIndex(): number | null { return this.selectedEdge; }
  set selectedEdgeIndex(value: number | null) {
    this.selectedEdge =
      value !== null && value >= 0 && value < this.currentGraph.edges.length ? value : null;
    this.renderNodes();
  }

  /** When true, fitToView() runs after every `graph` set. */
  get fitOnGraphSet(): boolean { return this.fitOnSet; }
  set fitOnGraphSet(value: boolean) {
    this.fitOnSet = !!value;
    if (this.fitOnSet && this.root && this.currentGraph.nodes.length) this.fitToView();
  }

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
          <div class="viewport" part="viewport" tabindex="0">
            <div class="world">
              <svg class="edges" viewBox="0 0 2200 1100" aria-hidden="true"></svg>
              <div class="nodes"></div>
            </div>
            <div class="empty" hidden></div>
          </div>
        </div>`;
      this.wireChrome();
    }
    if (this.hasAttribute("readonly")) this.isReadonly = true;
    this.source.setUrl(this.contractUrl);
    this.renderNodes();
    if (this.fitOnSet) this.fitToView();
  }

  attributeChangedCallback(name: string): void {
    if (name === "readonly") this.isReadonly = this.hasAttribute("readonly");
    if (!this.root) return;
    if (name === "contract-url") this.source.setUrl(this.contractUrl);
    this.renderNodes();
  }

  /**
   * Adds a node of `type` (from the loaded contract) and selects it.
   * `options.afterId` inserts after that node, rewiring its outgoing edges
   * through the new node (position defaults to right of it).
   */
  addNodeByType(
    type: string,
    x?: number,
    y?: number,
    options?: { afterId?: string }
  ): MuGraphNode | null {
    if (this.isReadonly) return null;
    const def = this.source.contract ? nodeByType(this.source.contract, type) : undefined;
    if (!def) return null;
    const after = options?.afterId
      ? this.currentGraph.nodes.find((n) => n.id === options.afterId)
      : undefined;
    const result = addNodeToGraph(this.currentGraph, def, {
      x: x ?? (after ? after.x + NODE_W + 60 : undefined),
      y: y ?? (after ? after.y : undefined),
      lang: this.lang,
      afterId: after?.id
    });
    this.currentGraph = result.graph;
    this.selectedId = result.node.id;
    this.selectedEdge = null;
    this.renderNodes();
    this.emitChange("add");
    this.emitSelect();
    return result.node;
  }

  deleteSelected(): void {
    if (this.selectedId) this.deleteNodeById(this.selectedId);
  }

  /** Deletes a node unless readonly or its type is locked. Returns success. */
  deleteNodeById(nodeId: string): boolean {
    const node = this.currentGraph.nodes.find((n) => n.id === nodeId);
    if (!node || this.isReadonly || isLockedType(this.locked, node.type)) return false;
    this.currentGraph = removeNode(this.currentGraph, nodeId);
    if (this.selectedId === nodeId) this.selectedId = null;
    this.selectedEdge = null;
    this.renderNodes();
    this.emitChange("delete");
    this.emitSelect();
    return true;
  }

  duplicateSelected(): void {
    if (!this.selectedId || this.isReadonly) return;
    const source = this.currentGraph.nodes.find((n) => n.id === this.selectedId);
    if (!source || isLockedType(this.locked, source.type)) return;
    const result = duplicateNode(this.currentGraph, this.selectedId);
    if (!result.node) return;
    this.currentGraph = result.graph;
    this.selectedId = result.node.id;
    this.selectedEdge = null;
    this.renderNodes();
    this.emitChange("duplicate");
    this.emitSelect();
  }

  /** Deletes the selected edge (no-op when readonly or none selected). */
  deleteSelectedEdge(): void {
    if (this.isReadonly || this.selectedEdge === null) return;
    if (this.selectedEdge >= this.currentGraph.edges.length) {
      this.selectedEdge = null;
      return;
    }
    this.currentGraph = removeEdge(this.currentGraph, this.selectedEdge);
    this.selectedEdge = null;
    this.renderNodes();
    this.emitChange("delete-edge");
    this.emitSelectEdge();
  }

  /** Highlights one node (run focus); null clears. Does not change selection. */
  highlightNode(nodeId: string | null): void {
    this.highlightedId = nodeId;
    this.renderNodes();
  }

  /**
   * Patches a node's label/config in place (panel integration without a full
   * graph reset) and emits `change` with reason "graph".
   */
  updateNode(
    nodeId: string,
    patch: { label?: string; config?: Record<string, unknown> }
  ): void {
    const node = this.currentGraph.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    if (patch.label !== undefined) node.label = patch.label;
    if (patch.config !== undefined) node.config = { ...patch.config };
    this.renderNodes();
    this.emitChange("graph");
  }

  private fitPending = false;

  fitToView(): void {
    const viewport = this.root?.querySelector<HTMLElement>(".viewport");
    if (viewport && this.currentGraph.nodes.length &&
        (viewport.clientWidth < 50 || viewport.clientHeight < 50)) {
      // Canvas is hidden (inactive tab): fitting now would use a bogus
      // size and park nodes off-screen. Retry once it becomes visible.
      if (!this.fitPending && typeof ResizeObserver !== "undefined") {
        this.fitPending = true;
        const ro = new ResizeObserver(() => {
          if (viewport.clientWidth >= 50 && viewport.clientHeight >= 50) {
            ro.disconnect();
            this.fitPending = false;
            this.fitToView();
          }
        });
        ro.observe(viewport);
      }
      return;
    }
    if (!viewport || !this.currentGraph.nodes.length) {
      this.zoom = 0.85; this.panX = 0; this.panY = 0; this.applyTransform();
      return;
    }
    const pad = 36;
    const minX = Math.min(...this.currentGraph.nodes.map((n) => n.x)) - 16;
    const minY = Math.min(...this.currentGraph.nodes.map((n) => n.y));
    const maxX = Math.max(...this.currentGraph.nodes.map((n) => n.x + NODE_W)) + 30;
    const maxY = Math.max(...this.currentGraph.nodes.map((n) => n.y + this.heightOf(n)));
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

  /** Kinds of the node's existing outgoing edges (port fallback pre-contract). */
  private outgoingKinds(node: MuGraphNode): string[] {
    return this.currentGraph.edges.filter((e) => e.from === node.id).map((e) => e.kind);
  }

  private isBranchNode(node: MuGraphNode): boolean {
    return isBranchDef(this.defOf(node)) ||
      this.outgoingKinds(node).some((kind) => kind !== "dependsOn");
  }

  private emitChange(reason: MuCanvasChangeReason): void {
    emit<MuCanvasChangeDetail>(this, "change", { graph: this.graph, reason });
  }

  private emitSelect(): void {
    const node = this.currentGraph.nodes.find((n) => n.id === this.selectedId) ?? null;
    emit<MuCanvasSelectDetail>(this, "select", {
      nodeId: this.selectedId,
      node: node ? (JSON.parse(JSON.stringify(node)) as MuGraphNode) : null
    });
  }

  private emitSelectEdge(): void {
    const edge = this.selectedEdge !== null
      ? this.currentGraph.edges[this.selectedEdge] ?? null
      : null;
    emit<MuCanvasSelectEdgeDetail>(this, "select-edge", {
      index: edge ? this.selectedEdge : null,
      edge: edge ? { ...edge } : null
    });
  }

  private select(id: string | null, announce = true): void {
    const hadEdge = this.selectedEdge !== null;
    this.selectedId = id;
    this.selectedEdge = null;
    this.renderNodes();
    if (announce) {
      if (hadEdge) this.emitSelectEdge();
      this.emitSelect();
    }
  }

  private selectEdge(index: number | null): void {
    const hadNode = this.selectedId !== null;
    this.selectedEdge = index;
    this.selectedId = null;
    this.renderNodes();
    this.emitSelectEdge();
    if (hadNode) this.emitSelect();
  }

  private applyTransform(): void {
    const world = this.root?.querySelector<HTMLElement>(".world");
    if (world) world.style.transform = `translate(${this.panX}px,${this.panY}px) scale(${this.zoom})`;
    const label = this.root?.querySelector<HTMLElement>(".zoom-label");
    if (label) label.textContent = `${Math.round(this.zoom * 100)}%`;
  }

  /**
   * Rendered height of a node. Ports are positioned by percentage of the
   * real height (summary/effect lines make nodes taller than NODE_H), so
   * anchors must use the measured height, not the NODE_H minimum.
   */
  private heightOf(node: MuGraphNode): number {
    return this.nodeHeights.get(node.id) ?? NODE_H;
  }

  private outAnchor(node: MuGraphNode, kind: string): [number, number] {
    const frac = outputPortAnchorFraction(this.defOf(node), kind, this.outgoingKinds(node));
    return [node.x + NODE_W, round2(node.y + this.heightOf(node) * frac)];
  }

  private inAnchor(node: MuGraphNode): [number, number] {
    return [node.x, round2(node.y + this.heightOf(node) / 2)];
  }

  private edgePath(from: MuGraphNode, to: MuGraphNode, kind: string): string {
    const [x1, y1] = this.outAnchor(from, kind);
    const [x2, y2] = this.inAnchor(to);
    const mid = Math.max(50, Math.abs(x2 - x1) / 2);
    return `M ${x1} ${y1} C ${x1 + mid} ${y1}, ${x2 - mid} ${y2}, ${x2} ${y2}`;
  }

  private renderEdges(temp?: TempEdge): void {
    const svg = this.root?.querySelector<SVGSVGElement>("svg.edges");
    if (!svg) return;
    const byId = new Map(this.currentGraph.nodes.map((n) => [n.id, n]));
    const lang = this.lang;
    let html = this.currentGraph.edges.map((edge, index) => {
      const from = byId.get(edge.from);
      const to = byId.get(edge.to);
      if (!from || !to) return "";
      const color = outputEdgeColor(edge.kind);
      const selected = index === this.selectedEdge;
      const label = outputPortLabel(this.defOf(from), edge.kind, lang);
      const [x1, y1] = this.outAnchor(from, edge.kind);
      const [x2, y2] = this.inAnchor(to);
      const labelHtml = label
        ? `<text class="edge-label" x="${round2((x1 + x2) / 2)}" y="${round2((y1 + y2) / 2 - 6)}"
             text-anchor="middle" fill="${color}">${esc(label)}</text>`
        : "";
      const d = this.edgePath(from, to, edge.kind);
      const halo = selected
        ? `<path d="${d}" fill="none" stroke="var(--_brand)" stroke-width="7" opacity="0.35"/>`
        : "";
      return `${halo}<path d="${d}" fill="none" stroke="${selected ? "var(--_brand)" : color}"
        stroke-width="${selected ? 4 : 2.5}"/>${labelHtml}
        <path class="edge-hit" data-edge-index="${index}" d="${d}" fill="none"
          stroke="transparent" stroke-width="16"><title>${esc(t(lang, "deleteEdge"))}</title></path>`;
    }).join("");
    if (temp) {
      const mid = Math.max(50, Math.abs(temp.x2 - temp.x1) / 2);
      const color = outputEdgeColor(temp.kind);
      html += `<path d="M ${temp.x1} ${temp.y1} C ${temp.x1 + mid} ${temp.y1}, ${temp.x2 - mid} ${temp.y2}, ${temp.x2} ${temp.y2}"
        fill="none" stroke="${color}" stroke-width="2.5" stroke-dasharray="6 4"/>`;
    }
    svg.innerHTML = html;
    svg.querySelectorAll<SVGPathElement>("[data-edge-index]").forEach((path) => {
      path.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        this.selectEdge(Number(path.dataset.edgeIndex));
        this.root?.querySelector<HTMLElement>(".viewport")?.focus();
      });
    });
  }

  private nodeHtml(node: MuGraphNode): string {
    const lang = this.lang;
    const def = this.defOf(node);
    const locked = isLockedType(this.locked, node.type);
    const state = this.states[node.id];
    const nodeIssues = this.issues[node.id] ?? [];
    const summary = nodeSummaryText(node, this.summaryFn);
    const ruleCode = nodeRuleCode(node);
    const ports: string[] = [];
    if (!this.isReadonly && hasInput(def)) {
      ports.push(`<button class="port-in" data-port-in="${esc(node.id)}"
        aria-label="${esc(t(lang, "inputPort"))}: ${esc(node.label)}"></button>`);
    }
    if (!this.isReadonly && hasOutput(def)) {
      // Ports come from the contract definition (any count/kinds); without
      // one they are inferred from existing edges, else a plain port.
      const outputs = resolveOutputPorts(def, this.outgoingKinds(node));
      outputs.forEach((port, index) => {
        const label = portLabelText(port, lang);
        const color = outputPortColor(port.kind);
        const top = Math.round(outputPortFraction(index, outputs.length) * 10000) / 100;
        const cls = port.kind === "dependsOn" ? "port-plain"
          : `port-${port.kind.replace(/[^A-Za-z0-9_-]/g, "-")}`;
        ports.push(
          `<button class="port ${esc(cls)}" data-port="${esc(node.id)}" data-kind="${esc(port.kind)}"
             style="top:calc(${top}% - 9px);background:${color}"
             aria-label="${esc(label || t(lang, "nextStep"))}: ${esc(node.label)}">` +
          (label
            ? `<span class="port-label" style="color:${color}">${esc(label)}</span>`
            : "") +
          `</button>`
        );
      });
    }
    const actions = this.isReadonly || locked ? "" : `<div class="actions">
        <button data-act="duplicate" title="${esc(t(lang, "duplicateStep"))}">${iconSvg("copy", 14)}</button>
        <button data-act="delete" title="${esc(t(lang, "deleteStep"))}">${iconSvg("trash", 14)}</button>
      </div>`;
    const classes = [
      "node",
      node.id === this.selectedId ? "selected" : "",
      this.pending?.mode === "forward" && this.pending.fromId === node.id ? "connecting" : "",
      this.pending?.mode === "reverse" && this.pending.toId === node.id ? "connecting" : "",
      state?.status ? `state-${state.status}` : "",
      nodeIssues.length ? "has-issues" : "",
      node.id === this.highlightedId ? "highlighted" : "",
      this.isReadonly ? "readonly" : ""
    ].join(" ");
    const tooltip = nodeIssues.length ? ` title="${esc(nodeIssues.join("\n"))}"` : "";
    return `<div class="${classes}" data-node="${esc(node.id)}" tabindex="0" role="button"
        aria-label="${esc(node.label)}"${tooltip} style="left:${node.x}px;top:${node.y}px">
      ${actions}
      <div class="title"><span class="ic">${iconSvg(def?.icon, 17)}</span>
        <span>${esc(node.label || (def ? localized(def.label, lang) : node.type))}</span>
        ${locked ? `<span class="badge">${esc(t(lang, "systemBadge"))}</span>` : ""}
        ${nodeIssues.length
          ? `<span class="badge badge-issue" title="${esc(nodeIssues.join("\n"))}">! ${nodeIssues.length}</span>`
          : ""}
      </div>
      <div class="type">${esc(node.type)}</div>
      ${summary ? `<div class="summary">${esc(summary)}</div>` : ""}
      ${ruleCode ? `<div class="rule-code">${esc(ruleCode)}</div>` : ""}
      ${state?.effectText ? `<div class="effect">${esc(state.effectText)}</div>` : ""}
      ${ports.join("")}
    </div>`;
  }

  private renderNodes(): void {
    if (!this.root) return;
    const lang = this.lang;
    const hint = this.root.querySelector<HTMLElement>(".hint");
    if (hint) hint.textContent = this.isReadonly ? "" : t(lang, "connectHint");
    const fitLabel = this.root.querySelector<HTMLElement>(".fit-label");
    if (fitLabel) fitLabel.textContent = t(lang, "fitView");
    this.root.querySelector('[data-act="zoom-in"]')?.setAttribute("aria-label", t(lang, "zoomIn"));
    this.root.querySelector('[data-act="zoom-out"]')?.setAttribute("aria-label", t(lang, "zoomOut"));
    const empty = this.root.querySelector<HTMLElement>(".empty");
    if (empty) {
      const emptyish = isEmptyishGraph(this.currentGraph, this.source.contract);
      empty.hidden = !emptyish || this.isReadonly;
      empty.classList.toggle("single", this.currentGraph.nodes.length === 1);
      empty.textContent = this.currentGraph.nodes.length === 1
        ? t(lang, "emptySingleTrigger")
        : t(lang, "emptyCanvas");
    }
    const nodesEl = this.root.querySelector<HTMLElement>(".nodes");
    if (!nodesEl) return;
    nodesEl.innerHTML = this.currentGraph.nodes.map((n) => this.nodeHtml(n)).join("");
    // Measure real rendered heights before drawing edges: output ports sit
    // at a fraction of the actual height, which grows with summary/effect
    // lines. offsetHeight is layout height in world units (the zoom
    // transform on .world does not affect it); 0 means not laid out yet.
    const measured = new Map<string, number>();
    nodesEl.querySelectorAll<HTMLElement>(".node").forEach((el) => {
      const id = el.dataset.node;
      if (id && el.offsetHeight > 0) measured.set(id, el.offsetHeight);
    });
    if (measured.size) this.nodeHeights = measured;
    this.renderEdges();
    this.applyTransform();
    nodesEl.querySelectorAll<HTMLElement>(".node").forEach((el) => this.wireNode(el));
  }

  private tryConnect(fromId: string, toId: string, kind: string): void {
    if (this.isReadonly) { this.pending = null; return; }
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
    this.emitChange("connect");
  }

  /** Reverse connect: previous node (body or output port) -> target input. */
  private tryReverseConnect(sourceId: string, toId: string, droppedKind: string | null): void {
    const source = this.currentGraph.nodes.find((n) => n.id === sourceId);
    if (!source) { this.pending = null; this.renderNodes(); return; }
    const resolved = resolveReverseConnectKind(
      this.defOf(source), droppedKind, this.isBranchNode(source)
    );
    if (!resolved.ok) {
      this.pending = null;
      this.renderNodes();
      emit<MuConnectErrorDetail>(this, "connect-error", {
        reason: resolved.reason, fromId: sourceId, toId, kind: "dependsOn"
      });
      return;
    }
    this.tryConnect(sourceId, toId, resolved.kind);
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
        if (this.pending?.mode === "reverse") {
          this.tryReverseConnect(id, this.pending.toId, port.dataset.kind ?? "dependsOn");
          return;
        }
        this.startConnectDrag(e as PointerEvent, id, port.dataset.kind ?? "dependsOn");
      });
    });
    el.querySelector<HTMLElement>("[data-port-in]")?.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (this.pending?.mode === "forward") {
        this.tryConnect(this.pending.fromId, id, this.pending.kind);
        return;
      }
      this.startReverseConnectDrag(e as PointerEvent, id);
    });
    el.addEventListener("pointerdown", (e) => {
      const event = e as PointerEvent;
      if ((event.target as HTMLElement).closest("[data-port],[data-port-in],.actions")) return;
      if (this.pending?.mode === "forward" && this.pending.fromId !== id) {
        this.tryConnect(this.pending.fromId, id, this.pending.kind);
        return;
      }
      if (this.pending?.mode === "reverse" && this.pending.toId !== id) {
        this.tryReverseConnect(id, this.pending.toId, null);
        return;
      }
      this.select(id);
      if (!this.isReadonly) {
        // select() re-rendered the node list; drag the fresh element.
        const fresh = [...(this.root?.querySelectorAll<HTMLElement>(".node") ?? [])]
          .find((n) => n.dataset.node === id) ?? el;
        this.startNodeDrag(event, fresh, id);
      }
    });
    el.addEventListener("keydown", (e) => {
      const event = e as KeyboardEvent;
      if (event.key === "Delete" || event.key === "Backspace") {
        event.stopPropagation();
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
      if (moved) this.emitChange("move");
    };
    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerup", up);
  }

  private worldPoint(ev: PointerEvent): { x: number; y: number } | null {
    const viewport = this.root?.querySelector<HTMLElement>(".viewport");
    if (!viewport) return null;
    const rect = viewport.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left - this.panX) / this.zoom,
      y: (ev.clientY - rect.top - this.panY) / this.zoom
    };
  }

  private startConnectDrag(event: PointerEvent, fromId: string, kind: string): void {
    this.pending = { mode: "forward", fromId, kind };
    this.renderNodes();
    const startX = event.clientX;
    const startY = event.clientY;
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - startX) + Math.abs(ev.clientY - startY) > 5) moved = true;
      if (!moved) return;
      const from = this.currentGraph.nodes.find((n) => n.id === fromId);
      const point = this.worldPoint(ev);
      if (!from || !point) return;
      const [x1, y1] = this.outAnchor(from, kind);
      this.renderEdges({ x1, y1, x2: point.x, y2: point.y, kind });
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

  private startReverseConnectDrag(event: PointerEvent, toId: string): void {
    this.pending = { mode: "reverse", toId };
    this.renderNodes();
    const startX = event.clientX;
    const startY = event.clientY;
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - startX) + Math.abs(ev.clientY - startY) > 5) moved = true;
      if (!moved) return;
      const to = this.currentGraph.nodes.find((n) => n.id === toId);
      const point = this.worldPoint(ev);
      if (!to || !point) return;
      const [x2, y2] = this.inAnchor(to);
      this.renderEdges({ x1: point.x, y1: point.y, x2, y2, kind: "dependsOn" });
    };
    const up = (ev: PointerEvent) => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      if (!moved) return; // click-to-connect: pending stays until a port/node click
      const target = this.root?.elementFromPoint?.(ev.clientX, ev.clientY) as HTMLElement | null;
      const portEl = target?.closest?.("[data-port]") as HTMLElement | null;
      const nodeEl = target?.closest?.("[data-node]") as HTMLElement | null;
      if (portEl?.dataset.port && portEl.dataset.port !== toId) {
        this.tryReverseConnect(portEl.dataset.port, toId, portEl.dataset.kind ?? "dependsOn");
      } else if (nodeEl?.dataset.node && nodeEl.dataset.node !== toId) {
        this.tryReverseConnect(nodeEl.dataset.node, toId, null);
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
    viewport.addEventListener("keydown", (e) => {
      const event = e as KeyboardEvent;
      if (event.key === "Delete" || event.key === "Backspace") {
        if (this.selectedEdge !== null) this.deleteSelectedEdge();
        else if (this.selectedId) this.deleteSelected();
      }
      if (event.key === "Escape") {
        this.pending = null;
        this.renderNodes();
      }
    });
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
      if (target.closest("[data-edge-index]")) return; // edge handler selects
      this.pending = null;
      if (this.selectedEdge !== null) this.selectEdge(null);
      else this.select(null);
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
      if (this.isReadonly) return;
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
