/** Graph mutation, toolbar, and canvas interaction handlers over the editor context. */
import React, { useCallback, useRef } from "react";
import type { MDecisionTableModel, MRuleCatalogItem, MRuleFlowGraph, MRuleFlowNodeType } from "../../../models.js";
import { MOrderRuleFlowGraph, MValidateGraphForPublish } from "../rule-flow-authoring.js";
import { type MCanvasNodeData, MCreateDefaultExpression, MCreateRuleFlowGraphSignature, MDefaultInspectorTabForNode, MEnsureRuleFlowGraph, MGraphToCanvasEdges, MGraphToCanvasNodes, MImportRuleFlowGraph, MIsNodeType, M_NODE_DEFAULT_LABELS } from "../rule-flow-runtime.js";
import type { MCanvasActions, MEditorContext, MGraphActions, MToolbarActions } from "./editor-context.js";
import { MCreateAutoLayoutGraph, MCreateDecisionTableContractSchema, exportGraph } from "./editor-graph-utils.js";
import { type MCommitOptions, M_DRAG_NODE_TYPE_KEY, M_DRAG_RULE_TEMPLATE_KEY } from "./editor-types.js";
import { type Edge, type EdgeChange, type Node, type NodeChange, applyEdgeChanges, applyNodeChanges } from "@xyflow/react";

export function createGraphActions(ctx: MEditorContext): MGraphActions {
  function flushPendingCommit(): void {
    if (ctx.pendingCommitRef.current !== null) {
      window.clearTimeout(ctx.pendingCommitRef.current);
      ctx.pendingCommitRef.current = null;
    }
  }

  function flushRestoreUnlock(): void {
    if (ctx.restoreUnlockRef.current !== null) {
      window.clearTimeout(ctx.restoreUnlockRef.current);
      ctx.restoreUnlockRef.current = null;
    }
  }

  function restoreCanvasState(nextGraph: MRuleFlowGraph): void {
    flushRestoreUnlock();
    ctx.isRestoringRef.current = true;
    ctx.setNodes(ctx.MInjectTheme(MGraphToCanvasNodes(nextGraph)));
    ctx.setEdges(ctx.MStyleEdges(MGraphToCanvasEdges(nextGraph)));
    ctx.restoreUnlockRef.current = window.setTimeout(() => {
      ctx.isRestoringRef.current = false;
      ctx.restoreUnlockRef.current = null;
    }, 0);
  }

  function commitGraph(nextGraph: MRuleFlowGraph, options?: MCommitOptions): void {
    flushPendingCommit();
    const ordering = MOrderRuleFlowGraph(nextGraph, {
      flowCode: ctx.workflowCode,
      currentFlowContract: ctx.workflowCode ? ctx.flowContractCacheRef.current.get(ctx.workflowCode) : undefined,
      flowContractsByCode: ctx.flowContractCacheRef.current,
      nodeContractsById: ctx.nodeContractCacheRef.current
    });
    const normalized = MEnsureRuleFlowGraph(ordering.graph);
    const nextSignature = MCreateRuleFlowGraphSignature(normalized);
    ctx.metadataRef.current = normalized.metadata;
    ctx.lastGraphSignatureRef.current = nextSignature;
    restoreCanvasState(normalized);
    if (options?.syncViewport) {
      ctx.allowAutoFitRef.current = true;
      ctx.setViewportSyncToken((current) => current + 1);
    }
    if (ordering.issues.length > 0) {
      const message = ordering.issues[0]?.message ?? "Rule flow ordering is invalid.";
      ctx.setContractLoadState({ status: "error", message });
    }
    if (options?.pushHistory !== false) {
      ctx.history.commit(normalized);
    }
    if (options?.notify !== false) {
      ctx.onGraphChange?.(normalized);
    }
  }
  function updateNodeNow(nodeId: string, updater: (node: Node<MCanvasNodeData>) => Node<MCanvasNodeData>, notify = true): void {
    const nextNodes = ctx.nodesRef.current.map((node) => (node.id === nodeId ? updater(node) : node));
    const nextGraph = MOrderRuleFlowGraph(ctx.buildGraph(nextNodes, ctx.edgesRef.current), {
      flowCode: ctx.workflowCode,
      currentFlowContract: ctx.workflowCode ? ctx.flowContractCacheRef.current.get(ctx.workflowCode) : undefined,
      flowContractsByCode: ctx.flowContractCacheRef.current,
      nodeContractsById: ctx.nodeContractCacheRef.current
    }).graph;
    ctx.metadataRef.current = nextGraph.metadata;
    ctx.lastGraphSignatureRef.current = MCreateRuleFlowGraphSignature(nextGraph);
    ctx.setNodes(ctx.MInjectTheme(MGraphToCanvasNodes(nextGraph)));
    if (notify) {
      ctx.onGraphChange?.(nextGraph);
    }
  }

  function updateSelectedNode(updater: (node: Node<MCanvasNodeData>) => Node<MCanvasNodeData>, commitMode: "immediate" | "debounced" = "debounced"): void {
    if (ctx.readOnly || !ctx.selectedNodeId) {
      return;
    }
    const nextNodes = ctx.nodesRef.current.map((node) => (node.id === ctx.selectedNodeId ? updater(node) : node));
    const nextGraph = MOrderRuleFlowGraph(ctx.buildGraph(nextNodes, ctx.edgesRef.current), {
      flowCode: ctx.workflowCode,
      currentFlowContract: ctx.workflowCode ? ctx.flowContractCacheRef.current.get(ctx.workflowCode) : undefined,
      flowContractsByCode: ctx.flowContractCacheRef.current,
      nodeContractsById: ctx.nodeContractCacheRef.current
    }).graph;
    ctx.metadataRef.current = nextGraph.metadata;
    ctx.lastGraphSignatureRef.current = MCreateRuleFlowGraphSignature(nextGraph);
    ctx.setNodes(ctx.MInjectTheme(MGraphToCanvasNodes(nextGraph)));
    ctx.onGraphChange?.(nextGraph);
    if (commitMode === "immediate") {
      ctx.history.commit(nextGraph);
      return;
    }

    flushPendingCommit();
    ctx.pendingCommitRef.current = window.setTimeout(() => {
      ctx.pendingCommitRef.current = null;
      ctx.history.commit(nextGraph);
    }, 300);
  }

  function deleteSelectedNode(): void {
    if (ctx.readOnly || !ctx.selectedNodeId) {
      return;
    }
    ctx.setSelectedNodeId("");
    ctx.setInspectorTab("basic-info");
    commitGraph(ctx.buildGraph(ctx.nodesRef.current.filter((node) => node.id !== ctx.selectedNodeId), ctx.edgesRef.current.filter((edge) => edge.source !== ctx.selectedNodeId && edge.target !== ctx.selectedNodeId)));
  }

  function deleteSelectedEdge(): void {
    if (ctx.readOnly || !ctx.selectedEdgeId) {
      return;
    }
    ctx.setSelectedEdgeId("");
    commitGraph(ctx.buildGraph(ctx.nodesRef.current, ctx.edgesRef.current.filter((edge) => edge.id !== ctx.selectedEdgeId)));
  }

  function updateSelectedEdge(updater: (edge: Edge) => Edge): void {
    if (ctx.readOnly || !ctx.selectedEdgeId) {
      return;
    }
    const nextEdges = ctx.edgesRef.current.map((edge) => (edge.id === ctx.selectedEdgeId ? updater(edge) : edge));
    commitGraph(ctx.buildGraph(ctx.nodesRef.current, nextEdges), { syncViewport: false });
  }

  function selectNodeById(nodeId: string): void {
    ctx.setSelectedNodeId(nodeId);
    ctx.setSelectedEdgeId("");
    const selected = ctx.nodesRef.current.find((node) => node.id === nodeId);
    if (selected) {
      ctx.setInspectorTab(MDefaultInspectorTabForNode(selected.data.nodeType));
    }
    ctx.setOpenSection("inspector");
  }

  function applyDecisionTableContracts(nodeId: string, table: MDecisionTableModel): void {
    const requestContract = MCreateDecisionTableContractSchema(table, "input");
    const responseContract = MCreateDecisionTableContractSchema(table, "output");
    updateNodeNow(nodeId, (node) => ({
      ...node,
      data: {
        ...node.data,
        description: node.data.description?.trim() ? node.data.description : table.description,
        requestContract,
        responseContract,
        contractRef: {
          sourceType: "decision-table",
          sourceCode: table.id,
          label: table.name
        }
      }
    }), false);
    ctx.setAuthoringVersion((current) => current + 1);
  }

  function applyAutoLayout(): void {
    const nextGraph = MCreateAutoLayoutGraph(ctx.buildGraph(ctx.nodesRef.current, ctx.edgesRef.current));
    ctx.allowAutoFitRef.current = true;
    commitGraph(nextGraph, { syncViewport: true });
  }

  function commitNewNode(nextNode: Node<MCanvasNodeData>): void {
    const nextEdges = [...ctx.edgesRef.current];
    if (ctx.selectedNodeId) {
      const nextEdgeId = `${ctx.selectedNodeId}-${nextNode.id}`;
      nextEdges.push({ id: nextEdgeId, source: ctx.selectedNodeId, target: nextNode.id, label: "always", data: { edgeType: "always" } });
      ctx.setSelectedEdgeId(nextEdgeId);
    }
    ctx.setSelectedNodeId(nextNode.id);
    ctx.setSelectedEdgeId("");
    ctx.setInspectorTab(MDefaultInspectorTabForNode(nextNode.data.nodeType));
    commitGraph(MCreateAutoLayoutGraph(ctx.buildGraph([...ctx.nodesRef.current, nextNode], nextEdges)), { syncViewport: true });
  }

  function addNode(nodeType: MRuleFlowNodeType, position?: { x: number; y: number }): void {
    if (ctx.readOnly) {
      return;
    }
    const nextNode: Node<MCanvasNodeData> = {
      id: `node-${nodeType}-${Math.random().toString(36).slice(2, 10)}`,
      type: nodeType,
      position: position ?? { x: 60 + ctx.nodesRef.current.length * 36, y: 80 + (ctx.nodesRef.current.length % 4) * 90 },
      data: {
        label: M_NODE_DEFAULT_LABELS[nodeType],
        nodeType,
        expression: MCreateDefaultExpression(nodeType),
        conditionConfig: nodeType === "condition" ? { successLabel: "Valid", failureLabel: "Rejected" } : undefined,
        subFlowConfig: nodeType === "sub-flow" ? { targetFlowCode: "", inputMappings: [], outputMappings: [] } : undefined,
        liquidConfig: nodeType === "liquid" ? { outputFormat: "json" } : undefined
      }
    };
    commitNewNode(nextNode);
  }

  function addCatalogRule(item: MRuleCatalogItem, position?: { x: number; y: number }): void {
    if (ctx.readOnly) {
      return;
    }

    const nextNode: Node<MCanvasNodeData> = {
      id: `node-rule-${Math.random().toString(36).slice(2, 10)}`,
      type: "condition",
      position: position ?? { x: 60 + ctx.nodesRef.current.length * 36, y: 80 + (ctx.nodesRef.current.length % 4) * 90 },
      data: {
        label: item.displayName,
        nodeType: "condition",
        ruleCode: item.code,
        description: item.description,
        expression: MCreateDefaultExpression("condition"),
        contractRef: {
          sourceType: "rule",
          sourceCode: item.code,
          label: item.displayName
        },
        requestContract: item.inputSchema,
        responseContract: item.outputSchema
      }
    };
    commitNewNode(nextNode);
  }

  /** Called by MEmptyCanvasOverlay CTA — drops a default trigger node at canvas center. */
  function handleAddTriggerNode(): void {
    addNode("trigger", { x: 200, y: 180 });
  }
  return { flushPendingCommit, flushRestoreUnlock, restoreCanvasState, commitGraph, updateNodeNow, updateSelectedNode, deleteSelectedNode, deleteSelectedEdge, updateSelectedEdge, selectNodeById, applyDecisionTableContracts, applyAutoLayout, commitNewNode, addNode, addCatalogRule, handleAddTriggerNode };
}

export function useToolbarActions(ctx: MEditorContext): MToolbarActions {
  const sidebarDragState = useRef<{ startX: number; startW: number } | null>(null);
  const handleSidebarPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    ctx.isDraggingSidebarRef.current = true;
    sidebarDragState.current = { startX: e.clientX, startW: ctx.sidebarWidth };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  }, [ctx.sidebarWidth]);
  const handleSidebarPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!ctx.isDraggingSidebarRef.current || !sidebarDragState.current) return;
    const newW = sidebarDragState.current.startW + (e.clientX - sidebarDragState.current.startX);
    ctx.setSidebarWidth(Math.max(240, Math.min(400, newW)));
  }, []);
  const handleSidebarPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!ctx.isDraggingSidebarRef.current) return;
    ctx.isDraggingSidebarRef.current = false;
    sidebarDragState.current = null;
    e.currentTarget.releasePointerCapture(e.pointerId);
  }, []);
  const handleImportClick = () => {
    // Create input in document.body (outside any Shadow DOM) and click it
    // synchronously to preserve user gesture / transient activation.
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json,.json";
    input.style.position = "fixed";
    input.style.top = "-9999px";
    document.body.appendChild(input);
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      document.body.removeChild(input);
      if (!file) return;
      void (async () => {
        try {
          const payload = await file.text();
          const importedGraph = MOrderRuleFlowGraph(MImportRuleFlowGraph(payload), {
            flowCode: ctx.workflowCode,
            currentFlowContract: ctx.workflowCode ? ctx.flowContractCacheRef.current.get(ctx.workflowCode) : undefined,
            flowContractsByCode: ctx.flowContractCacheRef.current,
            nodeContractsById: ctx.nodeContractCacheRef.current
          }).graph;
          ctx.metadataRef.current = importedGraph.metadata;
          ctx.lastGraphSignatureRef.current = MCreateRuleFlowGraphSignature(importedGraph);
          ctx.history.reset(importedGraph);
          ctx.restoreCanvasState(importedGraph);
          ctx.setSelectedNodeId("");
          ctx.setSelectedEdgeId("");
          ctx.setInspectorTab("basic-info");
          ctx.allowAutoFitRef.current = true;
          ctx.setViewportSyncToken((current) => current + 1);
          ctx.onGraphChange?.(importedGraph);
          ctx.setContractLoadState({ status: "ready", title: importedGraph.metadata.ruleSetCode ?? "Imported flow" });
        } catch (error) {
          ctx.setContractLoadState({ status: "error", message: (error as Error).message });
        }
      })();
    });
    // Synchronous click — preserves user gesture for file picker
    input.click();
  };
  const handleExportClick = () => exportGraph(ctx.buildGraph(ctx.nodesRef.current, ctx.edgesRef.current), ctx.metadataRef.current.ruleSetCode);
  const handleValidateClick = () => {
    const validation = MValidateGraphForPublish(ctx.buildGraph(ctx.nodesRef.current, ctx.edgesRef.current), {
      flowCode: ctx.workflowCode,
      currentFlowContract: ctx.workflowCode ? ctx.flowContractCacheRef.current.get(ctx.workflowCode) : undefined,
      flowContractsByCode: ctx.flowContractCacheRef.current,
      nodeContractsById: ctx.nodeContractCacheRef.current
    });
    ctx.setAuthoringVersion((current) => current + 1);
    if (validation.isValid) {
      ctx.setContractLoadState({ status: "ready", title: `Valid — ${validation.issues.filter((i) => i.severity === "warning").length} warning(s)` });
      ctx.setPoliteAnnouncement(`Validation passed with ${validation.issues.filter((i: { severity: string }) => i.severity === "warning").length} warning(s).`);
    } else {
      ctx.setContractLoadState({ status: "error", message: `${validation.issues.filter((i) => i.severity === "error").length} error(s) found.` });
      ctx.setPoliteAnnouncement(`Validation complete: ${validation.issues.filter((i: { severity: string }) => i.severity === "error").length} error(s), ${validation.issues.filter((i: { severity: string }) => i.severity === "warning").length} warning(s).`);
    }
  };
  const handlePublishClick = () => {
    const validation = MValidateGraphForPublish(ctx.buildGraph(ctx.nodesRef.current, ctx.edgesRef.current), {
      flowCode: ctx.workflowCode,
      currentFlowContract: ctx.workflowCode ? ctx.flowContractCacheRef.current.get(ctx.workflowCode) : undefined,
      flowContractsByCode: ctx.flowContractCacheRef.current,
      nodeContractsById: ctx.nodeContractCacheRef.current
    });
    ctx.setAuthoringVersion((current) => current + 1);
    if (!validation.isValid) {
      ctx.setContractLoadState({ status: "error", message: "Publish blocked because one or more nodes still have contract validation errors." });
      ctx.setAssertiveAnnouncement("Publish blocked: one or more nodes still have contract validation errors.");
      return;
    }
    ctx.setPublishConfirmState({
      graph: validation.graph,
      warnings: validation.issues.filter((issue) => issue.severity === "warning")
    });
  };
  return { handleSidebarPointerDown, handleSidebarPointerMove, handleSidebarPointerUp, handleImportClick, handleExportClick, handleValidateClick, handlePublishClick };
}

export function createCanvasActions(ctx: MEditorContext): MCanvasActions {
  function handleNodesChange(changes: NodeChange[]): void {
    if (ctx.readOnly) {
      return;
    }
    const nextNodes = applyNodeChanges(changes, ctx.nodesRef.current) as Node<MCanvasNodeData>[];
    if (ctx.isRestoringRef.current) {
      ctx.setNodes(nextNodes);
      return;
    }
    const selectedIds = nextNodes.filter((node) => node.selected).map((node) => node.id);
    ctx.setSelectedNodeId(selectedIds[0] ?? ctx.selectedNodeId);

    const hasStructuralChange = changes.some((change) => change.type === "add" || change.type === "remove" || change.type === "replace");
    const positionChanges = changes.filter((change) => change.type === "position");
    const hasPositionDragInProgress = positionChanges.some((change) => (change as NodeChange & { dragging?: boolean }).dragging);
    const hasPositionCommit = positionChanges.length > 0 && !hasPositionDragInProgress;

    if (!hasStructuralChange && !hasPositionCommit) {
      ctx.setNodes(nextNodes);
      return;
    }
    if (hasPositionCommit) {
      ctx.allowAutoFitRef.current = false;
    }
    ctx.commitGraph(ctx.buildGraph(nextNodes, ctx.edgesRef.current));
  }

  function handleEdgesChange(changes: EdgeChange[]): void {
    if (ctx.readOnly) {
      return;
    }
    const nextEdges = applyEdgeChanges(changes, ctx.edgesRef.current) as Edge[];
    if (ctx.isRestoringRef.current) {
      ctx.setEdges(ctx.MStyleEdges(nextEdges));
      return;
    }
    const selectedIds = nextEdges.filter((edge) => edge.selected).map((edge) => edge.id);
    ctx.setSelectedEdgeId(selectedIds[0] ?? ctx.selectedEdgeId);
    const hasSemanticChange = changes.some((change) => change.type === "add" || change.type === "remove" || change.type === "replace");
    if (!hasSemanticChange) {
      ctx.setEdges(ctx.MStyleEdges(nextEdges));
      return;
    }
    ctx.commitGraph(ctx.buildGraph(ctx.nodesRef.current, nextEdges));
  }

  function handlePaletteDragStart(event: React.DragEvent<HTMLButtonElement>, nodeType: MRuleFlowNodeType, catalogItem?: MRuleCatalogItem): void {
    if (ctx.readOnly) {
      return;
    }
    event.dataTransfer.setData(M_DRAG_NODE_TYPE_KEY, nodeType);
    event.dataTransfer.setData("text/plain", nodeType);
    if (catalogItem) {
      event.dataTransfer.setData(M_DRAG_RULE_TEMPLATE_KEY, JSON.stringify(catalogItem));
    }
    event.dataTransfer.effectAllowed = "move";
  }

  function handleCanvasDragOver(event: React.DragEvent<HTMLDivElement>): void {
    if (ctx.readOnly || !event.dataTransfer.types.includes(M_DRAG_NODE_TYPE_KEY)) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }

  function handleCanvasDrop(event: React.DragEvent<HTMLDivElement>): void {
    if (ctx.readOnly) {
      return;
    }
    const draggedType = event.dataTransfer.getData(M_DRAG_NODE_TYPE_KEY);
    const draggedTemplate = event.dataTransfer.getData(M_DRAG_RULE_TEMPLATE_KEY);
    if (!MIsNodeType(draggedType)) {
      return;
    }
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const position = { x: Math.max(32, event.clientX - rect.left - 84), y: Math.max(32, event.clientY - rect.top - 24) };
    if (draggedTemplate) {
      try {
        const parsed = JSON.parse(draggedTemplate) as MRuleCatalogItem;
        if (parsed.code) {
          ctx.addCatalogRule(parsed, position);
          return;
        }
      } catch {
      }
    }

    ctx.addNode(draggedType, position);
  }
  return { handleNodesChange, handleEdgesChange, handlePaletteDragStart, handleCanvasDragOver, handleCanvasDrop };
}
