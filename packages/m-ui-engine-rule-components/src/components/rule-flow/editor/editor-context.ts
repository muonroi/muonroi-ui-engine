import React from "react";
import type { MDecisionTableModel, MRuleCatalogItem, MRuleFlowGraph, MRuleFlowNodeType } from "../../../models.js";
import type { MDryRunResult } from "../dry-run/MDryRunPanel.js";
import type { MCanvasNodeData } from "../rule-flow-runtime.js";
import { useEditorState } from "./editor-state.js";
import type { MCommitOptions } from "./editor-types.js";
import type { Edge, EdgeChange, Node, NodeChange } from "@xyflow/react";

export interface MGraphActions {
  flushPendingCommit: () => void;
  flushRestoreUnlock: () => void;
  restoreCanvasState: (nextGraph: MRuleFlowGraph) => void;
  commitGraph: (nextGraph: MRuleFlowGraph, options?: MCommitOptions) => void;
  updateNodeNow: (nodeId: string, updater: (node: Node<MCanvasNodeData>) => Node<MCanvasNodeData>, notify?: boolean) => void;
  updateSelectedNode: (updater: (node: Node<MCanvasNodeData>) => Node<MCanvasNodeData>, commitMode?: "immediate" | "debounced") => void;
  deleteSelectedNode: () => void;
  deleteSelectedEdge: () => void;
  updateSelectedEdge: (updater: (edge: Edge) => Edge) => void;
  selectNodeById: (nodeId: string) => void;
  applyDecisionTableContracts: (nodeId: string, table: MDecisionTableModel) => void;
  applyAutoLayout: () => void;
  commitNewNode: (nextNode: Node<MCanvasNodeData>) => void;
  addNode: (nodeType: MRuleFlowNodeType, position?: { x: number; y: number }) => void;
  addCatalogRule: (item: MRuleCatalogItem, position?: { x: number; y: number }) => void;
  handleAddTriggerNode: () => void;
}

export interface MCanvasActions {
  handleNodesChange: (changes: NodeChange[]) => void;
  handleEdgesChange: (changes: EdgeChange[]) => void;
  handlePaletteDragStart: (event: React.DragEvent<HTMLButtonElement>, nodeType: MRuleFlowNodeType, catalogItem?: MRuleCatalogItem) => void;
  handleCanvasDragOver: (event: React.DragEvent<HTMLDivElement>) => void;
  handleCanvasDrop: (event: React.DragEvent<HTMLDivElement>) => void;
}

export interface MDryRunActions {
  generateDefaultInputJson: () => string;
  handleDryRunOpen: () => void;
  executeDryRun: () => Promise<void>;
  applyDryRunHighlights: (result: MDryRunResult) => void;
  clearDryRunHighlights: () => void;
  closeDryRun: () => void;
  handleDryRunNodeHover: (event: React.MouseEvent, node: Node<MCanvasNodeData>) => void;
  handleDryRunNodeLeave: () => void;
  startDryRunResize: (e: React.PointerEvent) => void;
}

export interface MToolbarActions {
  handleSidebarPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  handleSidebarPointerMove: (e: React.PointerEvent<HTMLDivElement>) => void;
  handleSidebarPointerUp: (e: React.PointerEvent<HTMLDivElement>) => void;
  handleImportClick: () => void;
  handleExportClick: () => void;
  handleValidateClick: () => void;
  handlePublishClick: () => void;
}

export interface MVersionEffects {
  fetchVersionsPage: (offset: number, append: boolean) => void;
  handleLoadMoreVersions: () => void;
}

/**
 * The editor's shared context bag: state + derived values from
 * useEditorState, with action/effect handler groups assigned onto it by
 * MuRuleFlowEditor before any effect or event handler runs. Each module
 * (effects, actions, panels, shell) receives this single object instead of
 * dozens of individual props, keeping the split behavior-identical to the
 * original single-component closure.
 */
export type MEditorContext = ReturnType<typeof useEditorState> &
  MGraphActions &
  MToolbarActions &
  MCanvasActions &
  MDryRunActions &
  MVersionEffects;
