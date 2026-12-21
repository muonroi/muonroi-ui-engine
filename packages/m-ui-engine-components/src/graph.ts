/**
 * Headless workflow-graph logic shared by <mu-workflow-canvas> and any host
 * app. Extracted from the Muonroi Studio frontend modules (canvas.js /
 * palette-config.js) and made framework-free + immutable: every operation
 * returns a new graph, so React/Angular/vanilla hosts can diff or undo.
 *
 * Graph document shape (the BE↔FE contract graphSchema):
 *   { workflow?, metadata?, nodes: [{id,type,label,x,y,config,order?}],
 *     edges: [{from,to,kind}] }   kind: "dependsOn" | "true" | "false"
 */
import type { UiContract, UiNodeDef } from "@muonroi/ui-engine-contract";
import { nodeByType } from "@muonroi/ui-engine-contract";
import { localized, type MuLang } from "./i18n.js";

export interface MuGraphNode {
  id: string;
  type: string;
  label: string;
  x: number;
  y: number;
  config: Record<string, unknown>;
  order?: number;
  metadata?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface MuGraphEdge {
  from: string;
  to: string;
  /** "dependsOn" for a plain next-step edge, "true"/"false" for branches. */
  kind: string;
  [key: string]: unknown;
}

export interface MuWorkflowGraph {
  workflow?: string;
  metadata?: Record<string, unknown>;
  nodes: MuGraphNode[];
  edges: MuGraphEdge[];
  [key: string]: unknown;
}

export function emptyGraph(): MuWorkflowGraph {
  return { nodes: [], edges: [] };
}

/** Deep clone via structuredClone when available, JSON otherwise. */
export function cloneGraph(graph: MuWorkflowGraph): MuWorkflowGraph {
  const g = graph ?? emptyGraph();
  const nodes = Array.isArray(g.nodes) ? g.nodes : [];
  const edges = Array.isArray(g.edges) ? g.edges : [];
  return JSON.parse(JSON.stringify({ ...g, nodes, edges })) as MuWorkflowGraph;
}

let uidCounter = 0;
export function nodeUid(type: string): string {
  uidCounter += 1;
  return `${type}-${Date.now().toString(36)}-${uidCounter}`;
}

/** Default config for a node type, taken from the contract field defaults. */
export function defaultConfigFor(def: UiNodeDef | undefined): Record<string, unknown> {
  const config: Record<string, unknown> = {};
  for (const field of def?.config ?? []) {
    if ("default" in field && field.default !== undefined) config[field.key] = field.default;
  }
  return config;
}

/** Output port kinds a node definition offers, e.g. ["true","false"]. */
export function outputKinds(def: UiNodeDef | undefined): string[] {
  return (def?.ports.outputs ?? []).map((p) => p.kind);
}

export function isBranchDef(def: UiNodeDef | undefined): boolean {
  const kinds = outputKinds(def);
  return kinds.includes("true") && kinds.includes("false");
}

export function hasInput(def: UiNodeDef | undefined): boolean {
  // Unknown def (contract not loaded yet): assume a normal step with input.
  return def ? def.ports.inputs.length > 0 : true;
}

export function hasOutput(def: UiNodeDef | undefined): boolean {
  return def ? def.ports.outputs.length > 0 : true;
}

/** Grid position for the next palette-added node (Studio layout constants). */
export function nextNodePosition(graph: MuWorkflowGraph): { x: number; y: number } {
  const n = graph.nodes.length;
  return { x: 120 + (n % 5) * 230, y: 120 + Math.floor(n / 5) * 150 };
}

export interface AddNodeOptions {
  x?: number;
  y?: number;
  lang?: MuLang;
  id?: string;
  /** Insert after this node, rewiring its outgoing edges through the new node. */
  afterId?: string;
}

export function addNodeToGraph(
  graph: MuWorkflowGraph,
  def: UiNodeDef,
  opts: AddNodeOptions = {}
): { graph: MuWorkflowGraph; node: MuGraphNode } {
  const next = cloneGraph(graph);
  const pos = nextNodePosition(next);
  const maxOrder = Math.max(0, ...next.nodes.map((n) => n.order ?? 0));
  const node: MuGraphNode = {
    id: opts.id ?? nodeUid(def.type),
    type: def.type,
    label: localized(def.label, opts.lang ?? "vi"),
    x: opts.x ?? pos.x,
    y: opts.y ?? pos.y,
    order: maxOrder + 10,
    config: defaultConfigFor(def),
    metadata: {}
  };
  next.nodes.push(node);
  if (opts.afterId) {
    const rewired = next.edges.filter((e) => e.from === opts.afterId);
    next.edges = next.edges.filter((e) => e.from !== opts.afterId);
    next.edges.push({ from: opts.afterId, to: node.id, kind: "dependsOn" });
    for (const e of rewired) next.edges.push({ from: node.id, to: e.to, kind: e.kind });
  }
  return { graph: next, node };
}

export type ConnectRejectReason =
  | "self"
  | "duplicate"
  | "unknown-node"
  | "no-input"
  | "no-output"
  | "invalid-kind";

export interface ConnectResult {
  ok: boolean;
  graph: MuWorkflowGraph;
  edge?: MuGraphEdge;
  reason?: ConnectRejectReason;
}

/**
 * Connects two nodes. Branch nodes connect with kind "true"/"false", plain
 * steps with "dependsOn". Rejects self-loops, duplicates, edges into trigger
 * nodes (no input port), out of terminal nodes (no output port) and kinds
 * the source definition does not offer. Without a contract, only the
 * structural checks (self/duplicate/unknown) apply.
 */
export function connectNodes(
  graph: MuWorkflowGraph,
  fromId: string,
  toId: string,
  kind = "dependsOn",
  contract?: UiContract | null
): ConnectResult {
  const fail = (reason: ConnectRejectReason): ConnectResult => ({ ok: false, graph, reason });
  const from = graph.nodes.find((n) => n.id === fromId);
  const to = graph.nodes.find((n) => n.id === toId);
  if (!from || !to) return fail("unknown-node");
  if (fromId === toId) return fail("self");
  if (graph.edges.some((e) => e.from === fromId && e.to === toId && e.kind === kind)) {
    return fail("duplicate");
  }
  if (contract) {
    const fromDef = nodeByType(contract, from.type);
    const toDef = nodeByType(contract, to.type);
    if (fromDef && !hasOutput(fromDef)) return fail("no-output");
    if (toDef && !hasInput(toDef)) return fail("no-input");
    if (fromDef && !outputKinds(fromDef).includes(kind)) return fail("invalid-kind");
  }
  const next = cloneGraph(graph);
  const edge: MuGraphEdge = { from: fromId, to: toId, kind };
  next.edges.push(edge);
  return { ok: true, graph: next, edge };
}

export function removeNode(graph: MuWorkflowGraph, nodeId: string): MuWorkflowGraph {
  const next = cloneGraph(graph);
  next.nodes = next.nodes.filter((n) => n.id !== nodeId);
  next.edges = next.edges.filter((e) => e.from !== nodeId && e.to !== nodeId);
  return next;
}

export function removeEdge(graph: MuWorkflowGraph, index: number): MuWorkflowGraph {
  const next = cloneGraph(graph);
  next.edges.splice(index, 1);
  return next;
}

/**
 * Duplicates a node (config deep-copied, offset position). Edges are NOT
 * copied — the copy starts unconnected so the user wires it deliberately.
 */
export function duplicateNode(
  graph: MuWorkflowGraph,
  nodeId: string
): { graph: MuWorkflowGraph; node: MuGraphNode | null } {
  const source = graph.nodes.find((n) => n.id === nodeId);
  if (!source) return { graph, node: null };
  const next = cloneGraph(graph);
  const copy = JSON.parse(JSON.stringify(source)) as MuGraphNode;
  copy.id = nodeUid(source.type);
  copy.x = (source.x ?? 0) + 36;
  copy.y = (source.y ?? 0) + 36;
  copy.order = Math.max(0, ...next.nodes.map((n) => n.order ?? 0)) + 10;
  next.nodes.push(copy);
  return { graph: next, node: copy };
}

export function moveNode(
  graph: MuWorkflowGraph,
  nodeId: string,
  x: number,
  y: number
): MuWorkflowGraph {
  const next = cloneGraph(graph);
  const node = next.nodes.find((n) => n.id === nodeId);
  if (node) {
    node.x = Math.max(0, Math.round(x));
    node.y = Math.max(0, Math.round(y));
  }
  return next;
}

export function updateNodeConfig(
  graph: MuWorkflowGraph,
  nodeId: string,
  config: Record<string, unknown>
): MuWorkflowGraph {
  const next = cloneGraph(graph);
  const node = next.nodes.find((n) => n.id === nodeId);
  if (node) node.config = { ...node.config, ...config };
  return next;
}
