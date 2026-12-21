/** All editor state (graph, selection, catalog, versions, UI, dry-run) plus derived values. */
import React, { useMemo, useRef, useState } from "react";
import { useRuleFlowHistory } from "../../../hooks/useRuleFlowHistory.js";
import type { MDecisionTableModel, MRuleCatalogGroup, MRuleFlowEdgeType, MRuleFlowGraph } from "../../../models.js";
import type { MConnectorMetadata } from "../../../services/connector-service.js";
import { MRuleCatalogService } from "../../../services/rule-catalog-service.js";
import { MRuleEngineApi } from "../../../services/rule-engine-api.js";
import { MRuleFlowContractService } from "../../../services/rule-flow-contract-service.js";
import type { MDryRunResult } from "../dry-run/MDryRunPanel.js";
import { MApplyRuleFlowAuthoringLayers, MValidateGraphForPublish } from "../rule-flow-authoring.js";
import type { MContractLoadState } from "../rule-flow-inspector.js";
import { type MCanvasNodeData, MCreateRuleFlowGraphSignature, MEnsureExpression, MEnsureRuleFlowGraph, MGraphToCanvasEdges, MGraphToCanvasNodes, type MInspectorTab } from "../rule-flow-runtime.js";
import { type MFlowTheme, MGetThemeTokens, M_EDGE_COLORS, M_EDGE_COLORS_DARK } from "../rule-flow-theme.js";
import { MBuildDependencyOverlay, canvasEdgeToGraphEdge, canvasNodeToGraphNode } from "./editor-graph-utils.js";
import { type MDecisionTableLoadState, type MPublishConfirmState, type MSidebarSection, type MVersionItem, M_COMPACT_LAYOUT_BREAKPOINT, M_EDGE_CHIP_DARK, M_EDGE_CHIP_LIGHT, M_EDGE_TYPE_LABELS, type MuRuleFlowEditorProps } from "./editor-types.js";
import type { Edge, Node } from "@xyflow/react";

export function useEditorState({
  graph,
  onGraphChange,
  readOnly = false,
  theme = "light",
  height = 640,
  apiBaseUrl,
  catalogApiBase,
  tenantId,
  workflowCode,
  onPublish,
  licenseStatus = "licensed",
  showHeader = true,
  version = null,
  onVersionChange,
  editorRoot
}: MuRuleFlowEditorProps) {
  const initialGraph = useMemo(() => MEnsureRuleFlowGraph(graph), [graph]);
  const history = useRuleFlowHistory(initialGraph);

  function MInjectTheme(canvasNodes: Node<MCanvasNodeData>[]): Node<MCanvasNodeData>[] {
    return canvasNodes.map((node) => ({ ...node, data: { ...node.data, _theme: theme as MFlowTheme } }));
  }

  function MStyleEdges(rawEdges: Edge[]): Edge[] {
    const colors = theme === "dark" ? M_EDGE_COLORS_DARK : M_EDGE_COLORS;
    const chips = theme === "dark" ? M_EDGE_CHIP_DARK : M_EDGE_CHIP_LIGHT;
    return rawEdges.map((edge) => {
      const edgeType = (edge.data as { edgeType?: string } | undefined)?.edgeType ?? "always";
      const color = colors[edgeType as keyof typeof colors] ?? colors.always;
      const chip = chips[edgeType as MRuleFlowEdgeType] ?? chips.always;
      const labelText = M_EDGE_TYPE_LABELS[edgeType as MRuleFlowEdgeType] ?? "Always";
      return {
        ...edge,
        label: labelText,
        style: { stroke: color, strokeWidth: 2 },
        labelStyle: { fill: chip.text, fontWeight: 600, fontSize: 12, letterSpacing: "0.02em" },
        labelBgStyle: { fill: chip.bg },
        labelBgPadding: [4, 8] as [number, number],
        labelBgBorderRadius: 999,
      };
    });
  }

  const [nodes, setNodes] = useState<Node<MCanvasNodeData>[]>(() => MInjectTheme(MGraphToCanvasNodes(history.present)));
  const [edges, setEdges] = useState<Edge[]>(() => MStyleEdges(MGraphToCanvasEdges(history.present)));
  const [selectedNodeId, setSelectedNodeId] = useState("");
  const [selectedEdgeId, setSelectedEdgeId] = useState("");
  const [inspectorTab, setInspectorTab] = useState<MInspectorTab>("basic-info");
  const [contractLoadState, setContractLoadState] = useState<MContractLoadState>({ status: "idle" });
  const [flowOptions, setFlowOptions] = useState<Array<{ code: string; label: string }>>([]);
  const [decisionTableOptions, setDecisionTableOptions] = useState<Array<{ code: string; label: string }>>([]);
  const [selectedDecisionTable, setSelectedDecisionTable] = useState<MDecisionTableModel | null>(null);
  const [decisionTableLoadState, setDecisionTableLoadState] = useState<MDecisionTableLoadState>({ status: "idle" });
  const [connectorCatalog, setConnectorCatalog] = useState<MConnectorMetadata[]>([]);
  const [catalogGroups, setCatalogGroups] = useState<MRuleCatalogGroup[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [publishConfirmState, setPublishConfirmState] = useState<MPublishConfirmState | null>(null);
  const [mPoliteAnnouncement, setPoliteAnnouncement] = useState<string>("");
  const [mAssertiveAnnouncement, setAssertiveAnnouncement] = useState<string>("");
  const metadataRef = useRef(history.present.metadata);
  const lastGraphSignatureRef = useRef(MCreateRuleFlowGraphSignature(history.present));
  const [viewportSyncToken, setViewportSyncToken] = useState(0);
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const nodeContractCacheRef = useRef(new Map<string, Awaited<ReturnType<MRuleFlowContractService["MGetNodeAuthoringContract"]>>>());
  const flowContractCacheRef = useRef(new Map<string, Awaited<ReturnType<MRuleFlowContractService["MGetFlowContract"]>>>());
  const expressionInsertRef = useRef<{ insert: (text: string) => void } | null>(null);
  const decisionTableCacheRef = useRef(new Map<string, MDecisionTableModel>());
  const contractService = useMemo(
    () => (apiBaseUrl ? new MRuleFlowContractService({ baseUrl: apiBaseUrl, tenantId }) : null),
    [apiBaseUrl, tenantId]
  );
  const catalogService = useMemo(
    () => (catalogApiBase ? new MRuleCatalogService({ baseUrl: catalogApiBase, tenantId }) : null),
    [catalogApiBase, tenantId]
  );
  const ruleEngineApi = useMemo(() => (apiBaseUrl ? new MRuleEngineApi({ baseUrl: apiBaseUrl, tenantId }) : null), [apiBaseUrl, tenantId]);
  const shellRef = useRef<HTMLElement | null>(null);
  const canvasPanelRef = useRef<HTMLDivElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const allowAutoFitRef = useRef(true);
  const isRestoringRef = useRef(false);
  const restoreUnlockRef = useRef<number | null>(null);
  const [shellWidth, setShellWidth] = useState(0);
  const [openSection, setOpenSection] = useState<MSidebarSection | null>("inspector");
  const [depOverlayOpen, setDepOverlayOpen] = useState(false);
  const pendingCommitRef = useRef<number | null>(null);
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    try { const v = localStorage.getItem("muonroi-rule-studio-sidebar-width"); return v ? Math.max(240, Math.min(400, Number(v))) : 280; } catch { return 280; }
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem("muonroi-rule-studio-sidebar-collapsed") === "true"; } catch { return false; }
  });
  const isDraggingSidebarRef = useRef(false);
  const [toolbarCollapsed, setToolbarCollapsed] = useState<Record<string, boolean>>(() => {
    try { const v = localStorage.getItem("muonroi-rule-studio-toolbar-groups"); return v ? JSON.parse(v) : {}; } catch { return {}; }
  });
  const isGroupCollapsed = (group: string) => toolbarCollapsed[group] === true;
  const toggleGroup = (group: string) => setToolbarCollapsed(prev => {
    const next = { ...prev, [group]: !prev[group] };
    try { localStorage.setItem("muonroi-rule-studio-toolbar-groups", JSON.stringify(next)); } catch { /* noop */ }
    return next;
  });
  const [toolbarOverflow, setToolbarOverflow] = useState(false);
  const [kebabOpen, setKebabOpen] = useState(false);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const kebabContainerRef = useRef<HTMLDivElement>(null);
  const [versions, setVersions] = useState<MVersionItem[]>([]);
  const [versionOffset, setVersionOffset] = useState(0);
  const [hasMoreVersions, setHasMoreVersions] = useState(false);
  const [loadingMoreVersions, setLoadingMoreVersions] = useState(false);
  const activeVersion = useMemo(() => versions.find((v) => v.isActive) ?? null, [versions]);
  const isViewingNonActive = version != null && activeVersion != null && version !== activeVersion.version;
  const effectiveReadOnly = readOnly || isViewingNonActive;
  const [authoringVersion, setAuthoringVersion] = useState(0);
  const currentGraph = useMemo(() => buildGraph(nodes, edges, false), [nodes, edges]);
  const derivedGraph = useMemo(
    () =>
      MApplyRuleFlowAuthoringLayers(currentGraph, {
        flowCode: workflowCode,
        currentFlowContract: workflowCode ? flowContractCacheRef.current.get(workflowCode) : undefined,
        flowContractsByCode: flowContractCacheRef.current,
        nodeContractsById: nodeContractCacheRef.current
      }),
    [authoringVersion, currentGraph, workflowCode]
  );
  const selectedNode = useMemo(() => (selectedNodeId ? MInjectTheme(MGraphToCanvasNodes(derivedGraph)).find((node) => node.id === selectedNodeId) ?? null : null), [derivedGraph, selectedNodeId, theme]);
  const selectedEdge = useMemo(
    () => (selectedEdgeId ? edges.find((edge) => edge.id === selectedEdgeId) ?? null : null),
    [edges, selectedEdgeId]
  );
  const selectedExpression = selectedNode ? MEnsureExpression(selectedNode.data) : { language: "feel" as const, body: "" };
  const currentValidation = useMemo(
    () =>
      MValidateGraphForPublish(currentGraph, {
        flowCode: workflowCode,
        currentFlowContract: workflowCode ? flowContractCacheRef.current.get(workflowCode) : undefined,
        flowContractsByCode: flowContractCacheRef.current,
        nodeContractsById: nodeContractCacheRef.current
      }),
    [authoringVersion, currentGraph, workflowCode]
  );
  const validationErrors = useMemo(
    () => currentValidation.issues.filter((issue) => issue.severity === "error"),
    [currentValidation.issues]
  );
  const validationWarnings = useMemo(
    () => currentValidation.issues.filter((issue) => issue.severity === "warning"),
    [currentValidation.issues]
  );
  const canPublish = !effectiveReadOnly && Boolean(onPublish) && validationErrors.length === 0;
  const dependencyOverlay = useMemo(() => MBuildDependencyOverlay(derivedGraph), [derivedGraph]);
  function buildGraph(nextNodes: Node<MCanvasNodeData>[], nextEdges: Edge[], touchMetadata = true): MRuleFlowGraph {
    return {
      nodes: nextNodes.map(canvasNodeToGraphNode),
      edges: nextEdges.map(canvasEdgeToGraphEdge),
      metadata: {
        ...metadataRef.current,
        version: Math.max(1, metadataRef.current.version ?? 1),
        lastModifiedAt: touchMetadata ? new Date().toISOString() : metadataRef.current.lastModifiedAt
      }
    };
  }
  const computedHeight = typeof height === "number" ? `${height}px` : height;
  const isCompactLayout = shellWidth > 0 && shellWidth < M_COMPACT_LAYOUT_BREAKPOINT;
  const resolvedCanvasHeight = isCompactLayout ? "min(52vh, 520px)" : computedHeight;
  const tokens = MGetThemeTokens(theme as MFlowTheme);
  const themeStyles: React.CSSProperties = { color: tokens.textPrimary };
  const envLabel = apiBaseUrl ? (apiBaseUrl.includes("localhost") || apiBaseUrl.includes("127.0.0.1") ? "DEV" : "PROD") : null;
  const [headerInfoOpen, setHeaderInfoOpen] = useState(false);
  const [diffModalOpen, setDiffModalOpen] = useState(false);

  // Dry-run state
  const [dryRunOpen, setDryRunOpen] = useState(false);
  const [dryRunInput, setDryRunInput] = useState("{}");
  const [dryRunResult, setDryRunResult] = useState<MDryRunResult | null>(null);
  const [dryRunLoading, setDryRunLoading] = useState(false);
  const [dryRunError, setDryRunError] = useState<string | null>(null);
  const [dryRunPanelHeight, setDryRunPanelHeight] = useState(40);
  const isDraggingDryRunRef = useRef(false);
  const [dryRunTraversedNodes, setDryRunTraversedNodes] = useState<Set<string>>(new Set());
  const [dryRunHoverNode, setDryRunHoverNode] = useState<{ nodeId: string; mousePos: { x: number; y: number } } | null>(null);

  return {
    graph, onGraphChange, readOnly, theme, height, apiBaseUrl, catalogApiBase, tenantId, workflowCode, onPublish, licenseStatus, showHeader, version, onVersionChange, editorRoot, initialGraph, history, nodes, setNodes, edges, setEdges, selectedNodeId, setSelectedNodeId, selectedEdgeId, setSelectedEdgeId, inspectorTab, setInspectorTab, contractLoadState, setContractLoadState, flowOptions, setFlowOptions, decisionTableOptions, setDecisionTableOptions, selectedDecisionTable, setSelectedDecisionTable, decisionTableLoadState, setDecisionTableLoadState, connectorCatalog, setConnectorCatalog, catalogGroups, setCatalogGroups, catalogLoading, setCatalogLoading, publishConfirmState, setPublishConfirmState, mPoliteAnnouncement, setPoliteAnnouncement, mAssertiveAnnouncement, setAssertiveAnnouncement, metadataRef, lastGraphSignatureRef, viewportSyncToken, setViewportSyncToken, nodesRef, edgesRef, nodeContractCacheRef, flowContractCacheRef, expressionInsertRef, decisionTableCacheRef, contractService, catalogService, ruleEngineApi, shellRef, canvasPanelRef, importInputRef, allowAutoFitRef, isRestoringRef, restoreUnlockRef, shellWidth, setShellWidth, openSection, setOpenSection, depOverlayOpen, setDepOverlayOpen, pendingCommitRef, sidebarWidth, setSidebarWidth, sidebarCollapsed, setSidebarCollapsed, isDraggingSidebarRef, toolbarCollapsed, setToolbarCollapsed, isGroupCollapsed, toggleGroup, toolbarOverflow, setToolbarOverflow, kebabOpen, setKebabOpen, toolbarRef, kebabContainerRef, versions, setVersions, versionOffset, setVersionOffset, hasMoreVersions, setHasMoreVersions, loadingMoreVersions, setLoadingMoreVersions, activeVersion, isViewingNonActive, effectiveReadOnly, authoringVersion, setAuthoringVersion, currentGraph, derivedGraph, selectedNode, selectedEdge, selectedExpression, currentValidation, validationErrors, validationWarnings, canPublish, dependencyOverlay, computedHeight, isCompactLayout, resolvedCanvasHeight, tokens, themeStyles, envLabel, headerInfoOpen, setHeaderInfoOpen, diffModalOpen, setDiffModalOpen, dryRunOpen, setDryRunOpen, dryRunInput, setDryRunInput, dryRunResult, setDryRunResult, dryRunLoading, setDryRunLoading, dryRunError, setDryRunError, dryRunPanelHeight, setDryRunPanelHeight, isDraggingDryRunRef, dryRunTraversedNodes, setDryRunTraversedNodes, dryRunHoverNode, setDryRunHoverNode, MInjectTheme, MStyleEdges, buildGraph
  };
}
