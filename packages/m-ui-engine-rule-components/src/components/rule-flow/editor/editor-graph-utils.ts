/** Pure graph conversions, auto-layout, dependency overlay, and contract lookup helpers. */
import type { MDecisionTableModel, MRuleFlowGraph, MRuleFlowNode } from "../../../models.js";
import { MRuleFlowContractService } from "../../../services/rule-flow-contract-service.js";
import { type MCanvasNodeData, MEnsureExpression, MEnsureRuleFlowGraph, MInferContractReference, MNormalizeEdgeType, MNormalizeNodeData, MNormalizeNodeType, MSerializeRuleFlowGraph } from "../rule-flow-runtime.js";
import type { MDependencyOverlayItem } from "./editor-types.js";
import type { Edge, Node } from "@xyflow/react";

export async function MTryPrimeFlowContract(
  contractService: MRuleFlowContractService,
  cache: Map<string, Awaited<ReturnType<MRuleFlowContractService["MGetFlowContract"]>>>,
  flowCode: string
): Promise<Awaited<ReturnType<MRuleFlowContractService["MGetFlowContract"]>> | null> {
  if (cache.has(flowCode)) {
    return cache.get(flowCode) ?? null;
  }

  try {
    const contract = await contractService.MGetFlowContract(flowCode);
    cache.set(flowCode, contract);
    return contract;
  } catch {
    return null;
  }
}

export async function MTryGetNodeAuthoringContract(
  contractService: MRuleFlowContractService,
  flowCode: string,
  nodeId: string
): Promise<Awaited<ReturnType<MRuleFlowContractService["MGetNodeAuthoringContract"]>> | null> {
  try {
    return await contractService.MGetNodeAuthoringContract(flowCode, nodeId);
  } catch {
    return null;
  }
}

export async function MResolveNodeAuthoringContract(
  contractService: MRuleFlowContractService,
  workflowCode: string,
  node: MRuleFlowNode
): Promise<Awaited<ReturnType<MRuleFlowContractService["MGetNodeAuthoringContract"]>> | null> {
  const authored = await MTryGetNodeAuthoringContract(contractService, workflowCode, node.id);
  if (authored) {
    return authored;
  }

  const reference = node.ruleCode
    ? MInferContractReference(node.type, node.ruleCode, node.data.contractRef)
    : node.data.contractRef;
  if (!reference?.sourceCode?.trim()) {
    return null;
  }

  try {
    const contract = await contractService.MGetByReference(reference);
    return {
      flowCode: workflowCode,
      nodeId: node.id,
      nodeType: node.type,
      ruleCode: node.ruleCode,
      order: node.data.order,
      dependsOn: node.data.dependsOn ?? [],
      requestScope: contract.requestContract,
      responseDelta: contract.responseContract
    };
  } catch {
    return null;
  }
}

export function canvasNodeToGraphNode(node: Node<MCanvasNodeData>): MRuleFlowNode {
  const expression = MEnsureExpression(node.data);
  return {
    id: node.id,
    type: MNormalizeNodeType(node.type),
    label: node.data.label,
    ruleCode: node.data.ruleCode,
    feelExpression: expression.language === "feel" ? expression.body : undefined,
    position: { x: node.position.x, y: node.position.y },
    data: MNormalizeNodeData(node.data)
  };
}

export function canvasEdgeToGraphEdge(edge: Edge) {
  return { id: edge.id, source: edge.source, target: edge.target, label: typeof edge.label === "string" ? edge.label : undefined, edgeType: MNormalizeEdgeType(edge.data?.edgeType) };
}

export function MCreateAutoLayoutGraph(graph: MRuleFlowGraph): MRuleFlowGraph {
  const normalized = MEnsureRuleFlowGraph(graph);
  if (normalized.nodes.length === 0) {
    return normalized;
  }

  const incoming = new Map<string, string[]>();
  for (const node of normalized.nodes) {
    incoming.set(node.id, []);
  }

  for (const edge of normalized.edges) {
    const bucket = incoming.get(edge.target) ?? [];
    bucket.push(edge.source);
    incoming.set(edge.target, bucket);
  }

  const levelCache = new Map<string, number>();
  const visiting = new Set<string>();
  const getLevel = (nodeId: string): number => {
    const cached = levelCache.get(nodeId);
    if (cached !== undefined) {
      return cached;
    }

    if (visiting.has(nodeId)) {
      return 0;
    }

    visiting.add(nodeId);
    const parents = incoming.get(nodeId) ?? [];
    const level = parents.length === 0 ? 0 : Math.max(...parents.map((parentId) => getLevel(parentId))) + 1;
    visiting.delete(nodeId);
    levelCache.set(nodeId, level);
    return level;
  };

  const layers = new Map<number, MRuleFlowNode[]>();
  for (const node of normalized.nodes) {
    const level = node.type === "trigger" ? 0 : getLevel(node.id);
    const bucket = layers.get(level) ?? [];
    bucket.push(node);
    layers.set(level, bucket);
  }

  const nextNodes = normalized.nodes.map((node) => ({ ...node }));
  for (const [level, bucket] of layers) {
    bucket
      .sort((left, right) => {
        const leftOrder = left.data.order ?? Number.MAX_SAFE_INTEGER;
        const rightOrder = right.data.order ?? Number.MAX_SAFE_INTEGER;
        if (leftOrder !== rightOrder) {
          return leftOrder - rightOrder;
        }
        return (left.label ?? "").localeCompare(right.label ?? "");
      })
      .forEach((node, index) => {
        const target = nextNodes.find((candidate) => candidate.id === node.id);
        if (!target) {
          return;
        }
        target.position = {
          x: 80 + level * 260,
          y: 120 + index * 150
        };
      });
  }

  return {
    ...normalized,
    nodes: nextNodes
  };
}

export function MBuildDependencyOverlay(graph: MRuleFlowGraph): MDependencyOverlayItem[] {
  const executableNodes = graph.nodes.filter((node) => node.type !== "trigger" && node.type !== "end" && (node.ruleCode ?? "").trim().length > 0);
  const byRuleCode = new Map(executableNodes.map((node) => [node.ruleCode ?? node.id, node]));
  const dependents = new Map<string, string[]>();
  for (const node of executableNodes) {
    for (const dependency of node.data.dependsOn ?? []) {
      const bucket = dependents.get(dependency) ?? [];
      bucket.push(node.ruleCode ?? node.id);
      dependents.set(dependency, bucket);
    }
  }

  return executableNodes
    .map((node) => {
      const ruleCode = node.ruleCode ?? node.id;
      const nodeDependents = (dependents.get(ruleCode) ?? []).filter((item) => byRuleCode.has(item)).sort((left, right) => left.localeCompare(right));
      return {
        nodeId: node.id,
        label: node.label,
        ruleCode,
        order: node.data.order ?? 0,
        dependsOn: [...(node.data.dependsOn ?? [])].sort((left, right) => left.localeCompare(right)),
        dependents: nodeDependents
      };
    })
    .sort((left, right) => {
      if (left.order !== right.order) {
        return left.order - right.order;
      }
      return (left.label ?? "").localeCompare(right.label ?? "");
    });
}

export function MCreateDecisionTableContractSchema(table: MDecisionTableModel, kind: "input" | "output") {
  const columns = kind === "input" ? table.inputColumns : table.outputColumns;
  return {
    contractName: `${table.id}_${kind}`,
    title: kind === "input" ? "Decision Table Inputs" : "Decision Table Outputs",
    description: table.description,
    rootType: "object",
    fields: columns.map((column) => ({
      path: column.name,
      label: column.label,
      dataType: column.dataType,
      required: kind === "input",
      runtimeWritten: kind === "output",
      description: `${kind === "input" ? "Input" : "Output"} column from decision table '${table.name}'.`
    }))
  };
}

export function exportGraph(graph: MRuleFlowGraph, ruleSetCode?: string): void {
  const payload = MSerializeRuleFlowGraph(graph);
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.style.display = "none";
  anchor.href = url;
  anchor.download = `${ruleSetCode ?? "rule-flow"}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 100);
}
