/** Side effects grouped by concern: versions, graph/layout sync, contract loading, authoring layers. */
import { useCallback, useEffect } from "react";
import type { MDecisionTableModel } from "../../../models.js";
import { MBuildRuleComponentHeaders } from "../../../runtime/request-context.js";
import { MConnectorService } from "../../../services/connector-service.js";
import type { MRuleFlowSummary } from "../../../services/rule-flow-contract-service.js";
import { MCreateRuleFlowGraphSignature, MEnsureRuleFlowGraph, MEnsureSubFlowConfig } from "../rule-flow-runtime.js";
import type { MEditorContext, MVersionEffects } from "./editor-context.js";
import { MResolveNodeAuthoringContract, MTryGetNodeAuthoringContract, MTryPrimeFlowContract } from "./editor-graph-utils.js";
import { type MVersionItem, M_COMPACT_LAYOUT_BREAKPOINT } from "./editor-types.js";

export function useVersionEffects(ctx: MEditorContext): MVersionEffects {
  const fetchVersionsPage = useCallback((offset: number, append: boolean) => {
    if (!ctx.apiBaseUrl || !ctx.workflowCode) {
      if (!append) ctx.setVersions([]);
      return;
    }
    const baseUrl = ctx.apiBaseUrl.replace(/\/$/, "");
    const headers = MBuildRuleComponentHeaders(undefined, { tenantId: ctx.tenantId });
    if (append) ctx.setLoadingMoreVersions(true);
    fetch(`${baseUrl}/rulesets/${encodeURIComponent(ctx.workflowCode)}/versions?limit=10&offset=${offset}`, { headers })
      .then((res) => (res.ok ? res.json() : []))
      .then((data: MVersionItem[] | { items?: MVersionItem[] }) => {
        const items = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
        ctx.setHasMoreVersions(items.length === 10);
        if (append) {
          ctx.setVersions((prev) => [...prev, ...items].sort((a, b) => b.version - a.version));
        } else {
          ctx.setVersions(items.sort((a, b) => b.version - a.version));
        }
      })
      .catch((err) => { console.warn("[MVersionDropdown] Failed to fetch versions:", err); if (!append) ctx.setVersions([]); })
      .finally(() => { if (append) ctx.setLoadingMoreVersions(false); });
  }, [ctx.apiBaseUrl, ctx.workflowCode, ctx.tenantId]);

  useEffect(() => {
    ctx.setVersionOffset(0);
    ctx.setHasMoreVersions(false);
    fetchVersionsPage(0, false);
  }, [fetchVersionsPage]);

  const handleLoadMoreVersions = useCallback(() => {
    const nextOffset = ctx.versionOffset + 10;
    ctx.setVersionOffset(nextOffset);
    fetchVersionsPage(nextOffset, true);
  }, [ctx.versionOffset, fetchVersionsPage]);

  useEffect(() => {
    ctx.nodesRef.current = ctx.nodes;
  }, [ctx.nodes]);
  useEffect(() => {
    ctx.edgesRef.current = ctx.edges;
  }, [ctx.edges]);

  useEffect(() => {
    try { localStorage.setItem("muonroi-rule-studio-sidebar-width", String(ctx.sidebarWidth)); } catch { /* noop */ }
  }, [ctx.sidebarWidth]);
  useEffect(() => {
    try { localStorage.setItem("muonroi-rule-studio-sidebar-collapsed", String(ctx.sidebarCollapsed)); } catch { /* noop */ }
  }, [ctx.sidebarCollapsed]);

  return { fetchVersionsPage, handleLoadMoreVersions };
}

export function useEditorSyncEffects(ctx: MEditorContext): void {
  useEffect(() => {
    const el = ctx.toolbarRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width;
        const overflow = w < M_COMPACT_LAYOUT_BREAKPOINT;
        ctx.setToolbarOverflow(overflow);
        if (!overflow) ctx.setKebabOpen(false);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Click-outside to close kebab menu (use "click" not "mousedown" to avoid
  // cancelling user gesture before button onClick fires — fixes Import/Export/Publish in kebab)
  useEffect(() => {
    if (!ctx.kebabOpen) return;
    const handler = (e: MouseEvent) => {
      if (ctx.kebabContainerRef.current && !ctx.kebabContainerRef.current.contains(e.target as unknown as globalThis.Node)) {
        ctx.setKebabOpen(false);
      }
    };
    document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, [ctx.kebabOpen]);

  useEffect(() => () => {
    ctx.flushPendingCommit();
    ctx.flushRestoreUnlock();
  }, []);

  useEffect(() => {
    ctx.setNodes((prev) => ctx.MInjectTheme(prev));
    ctx.setEdges((prev) => ctx.MStyleEdges(prev));
  }, [ctx.theme]);

  useEffect(() => {
    const nextGraph = MEnsureRuleFlowGraph(ctx.graph);
    const nextSignature = MCreateRuleFlowGraphSignature(nextGraph);
    if (nextSignature === ctx.lastGraphSignatureRef.current) {
      return;
    }
    ctx.metadataRef.current = nextGraph.metadata;
    ctx.history.reset(nextGraph);
    ctx.lastGraphSignatureRef.current = nextSignature;
    ctx.allowAutoFitRef.current = true;
    ctx.setViewportSyncToken((current) => current + 1);
    ctx.setSelectedNodeId("");
    ctx.setSelectedEdgeId("");
    ctx.setInspectorTab("basic-info");
    ctx.restoreCanvasState(nextGraph);
  }, [ctx.graph, ctx.history.reset]);

  useEffect(() => {
    const historyGraph = ctx.history.present;
    const historySignature = MCreateRuleFlowGraphSignature(historyGraph);
    const currentSignature = MCreateRuleFlowGraphSignature(ctx.buildGraph(ctx.nodesRef.current, ctx.edgesRef.current, false));
    if (historySignature === currentSignature) {
      return;
    }

    ctx.metadataRef.current = historyGraph.metadata;
    ctx.lastGraphSignatureRef.current = historySignature;
    ctx.restoreCanvasState(historyGraph);
  }, [ctx.history.present]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      // Check composedPath to detect inputs inside shadow DOM (inspector textarea, etc.)
      const isInput = event.composedPath().some((el) => {
        if (!(el instanceof HTMLElement)) return false;
        const tag = el.tagName;
        return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
      });

      if ((event.ctrlKey || event.metaKey) && event.key === "z" && !event.shiftKey) {
        event.preventDefault();
        ctx.flushPendingCommit();
        ctx.history.undo();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && (event.key === "y" || (event.key === "z" && event.shiftKey))) {
        event.preventDefault();
        ctx.flushPendingCommit();
        ctx.history.redo();
        return;
      }
      if (event.key === "Escape") {
        ctx.setSelectedNodeId("");
        ctx.setSelectedEdgeId("");
        ctx.setInspectorTab("basic-info");
        return;
      }

      if (ctx.effectiveReadOnly || isInput) {
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        if (ctx.selectedNodeId) {
          ctx.deleteSelectedNode();
          return;
        }
        if (ctx.selectedEdgeId) {
          ctx.deleteSelectedEdge();
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [ctx.effectiveReadOnly, ctx.selectedNodeId, ctx.selectedEdgeId]);

  useEffect(() => {
    const shellElement = ctx.shellRef.current;
    if (!shellElement) {
      return;
    }

    const syncWidth = () => {
      const availableWidth = shellElement.parentElement?.getBoundingClientRect().width ?? shellElement.getBoundingClientRect().width;
      ctx.setShellWidth(availableWidth);
    };

    syncWidth();
    const observer = new ResizeObserver(() => syncWidth());
    observer.observe(shellElement);
    return () => observer.disconnect();
  }, []);
}

export function useContractEffects(ctx: MEditorContext): void {
  useEffect(() => {
    if (!ctx.contractService) {
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const summaries: MRuleFlowSummary[] = await ctx.contractService!.MListFlows();
        if (!cancelled) {
          ctx.setFlowOptions(summaries.map((item) => ({ code: item.workflowName, label: item.workflowName })));
        }
      } catch {
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ctx.contractService]);

  useEffect(() => {
    if (!ctx.ruleEngineApi) {
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const tables: MDecisionTableModel[] = await ctx.ruleEngineApi!.MListDecisionTables();
        if (!cancelled) {
          for (const table of tables) {
            ctx.decisionTableCacheRef.current.set(table.id, table);
          }
          ctx.setDecisionTableOptions(tables.map((table) => ({ code: table.id, label: table.name })));
        }
      } catch {
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ctx.ruleEngineApi]);

  useEffect(() => {
    const catalogBase = ctx.catalogApiBase ? ctx.catalogApiBase.replace(/\/catalog\/palette\/?$/, "") : ctx.apiBaseUrl;
    if (!catalogBase) {
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const catalog = await MConnectorService.MGetCatalog(catalogBase, MBuildRuleComponentHeaders(undefined, { tenantId: ctx.tenantId }));
        if (!cancelled) {
          ctx.setConnectorCatalog(catalog);
        }
      } catch {
        if (!cancelled) {
          ctx.setConnectorCatalog([]);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ctx.catalogApiBase, ctx.apiBaseUrl]);

  useEffect(() => {
    if (ctx.selectedNode?.data.nodeType !== "decision-table") {
      ctx.setSelectedDecisionTable(null);
      ctx.setDecisionTableLoadState({ status: "idle" });
      return;
    }

    if (!ctx.ruleEngineApi) {
      ctx.setSelectedDecisionTable(null);
      ctx.setDecisionTableLoadState({ status: "error", message: "No decision table API configured for this editor." });
      return;
    }

    const code = ctx.selectedNode.data.contractRef?.sourceCode?.trim() ?? ctx.selectedNode.data.ruleCode?.trim() ?? "";
    if (!code) {
      ctx.setSelectedDecisionTable(null);
      ctx.setDecisionTableLoadState({ status: "idle" });
      return;
    }

    const cached = ctx.decisionTableCacheRef.current.get(code);
    if (cached) {
      ctx.setSelectedDecisionTable(cached);
      ctx.setDecisionTableLoadState({ status: "ready" });
      ctx.applyDecisionTableContracts(ctx.selectedNode!.id, cached);
      return;
    }

    let cancelled = false;
    ctx.setDecisionTableLoadState({ status: "loading" });
    void (async () => {
      try {
        const table = await ctx.ruleEngineApi!.MGetDecisionTable(code);
        if (cancelled) {
          return;
        }
        ctx.decisionTableCacheRef.current.set(code, table);
        ctx.setSelectedDecisionTable(table);
        ctx.setDecisionTableLoadState({ status: "ready" });
        ctx.applyDecisionTableContracts(ctx.selectedNode!.id, table);
      } catch (error) {
        if (!cancelled) {
          ctx.setSelectedDecisionTable(null);
          ctx.setDecisionTableLoadState({
            status: "error",
            message: error instanceof Error ? error.message : "Failed to load decision table metadata."
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ctx.ruleEngineApi, ctx.selectedNode?.id, ctx.selectedNode?.data.nodeType, ctx.selectedNode?.data.contractRef?.sourceCode, ctx.selectedNode?.data.ruleCode]);
}

export function useAuthoringEffects(ctx: MEditorContext): void {
  useEffect(() => {
    if (!ctx.catalogService) {
      ctx.setCatalogGroups([]);
      ctx.setCatalogLoading(false);
      return;
    }

    let cancelled = false;
    void (async () => {
      ctx.setCatalogLoading(true);
      try {
        const groups = await ctx.catalogService!.MListCatalog();
        if (!cancelled) {
          ctx.setCatalogGroups(groups);
          ctx.setCatalogLoading(false);
        }
      } catch {
        if (!cancelled) {
          ctx.setCatalogGroups([]);
          ctx.setCatalogLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ctx.catalogService]);

  useEffect(() => {
    if (!ctx.contractService || !ctx.workflowCode) {
      return;
    }

    let cancelled = false;
    void (async () => {
      await MTryPrimeFlowContract(ctx.contractService!, ctx.flowContractCacheRef.current, ctx.workflowCode!);

      for (const node of ctx.currentGraph.nodes) {
        if (node.type === "trigger" || node.type === "end") {
          continue;
        }
        if (ctx.nodeContractCacheRef.current.has(node.id)) {
          continue;
        }
        const resolved = await MResolveNodeAuthoringContract(ctx.contractService!, ctx.workflowCode!, node);
        if (resolved) {
          ctx.nodeContractCacheRef.current.set(node.id, resolved);
        }
      }

      for (const node of ctx.currentGraph.nodes.filter((candidate) => candidate.type === "sub-flow")) {
        const targetFlowCode = MEnsureSubFlowConfig(node.data.subFlowConfig).targetFlowCode?.trim();
        if (!targetFlowCode) {
          continue;
        }
        const targetFlowContract = await MTryPrimeFlowContract(ctx.contractService!, ctx.flowContractCacheRef.current, targetFlowCode);
        if (cancelled) {
          return;
        }
        const childTrigger = await MTryGetNodeAuthoringContract(ctx.contractService!, targetFlowCode, "trigger");
        const fallbackTriggerSchema = childTrigger?.requestScope ?? targetFlowContract?.requestContract;
        const currentSchema = MEnsureSubFlowConfig(node.data.subFlowConfig).childTriggerSchema?.contractName;
        if (fallbackTriggerSchema?.contractName && currentSchema !== fallbackTriggerSchema.contractName) {
          ctx.updateNodeNow(node.id, (canvasNode) => ({
            ...canvasNode,
            data: {
              ...canvasNode.data,
              subFlowConfig: {
                ...MEnsureSubFlowConfig(canvasNode.data.subFlowConfig),
                childTriggerSchema: fallbackTriggerSchema
              }
            }
          }), false);
        }
      }

      if (!cancelled) {
        ctx.setAuthoringVersion((current) => current + 1);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ctx.contractService, ctx.currentGraph.nodes, ctx.workflowCode]);

  useEffect(() => {
    if (!ctx.selectedNode) {
      ctx.setContractLoadState({ status: "idle" });
      return;
    }
    ctx.setOpenSection("inspector");
    const cachedNode = ctx.selectedNode && ctx.nodeContractCacheRef.current.get(ctx.selectedNode!.id);
    if (cachedNode || ctx.selectedNode.data.contractLayer?.upstreamScope || ctx.selectedNode.type === "trigger" || ctx.selectedNode.type === "end") {
      ctx.setContractLoadState({ status: "ready", title: cachedNode?.ruleCode ?? ctx.selectedNode.data.contractRef?.label ?? ctx.selectedNode.data.label });
      return;
    }
    ctx.setContractLoadState(ctx.contractService ? { status: "loading" } : { status: "error", message: "No contract API configured for this editor." });
  }, [ctx.contractService, ctx.selectedNode, ctx.authoringVersion]);
}
