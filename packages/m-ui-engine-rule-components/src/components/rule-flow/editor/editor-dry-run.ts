/** Dry-run execution and result highlighting handlers. */
import React from "react";
import { MBuildRuleComponentHeaders } from "../../../runtime/request-context.js";
import type { MDryRunResult } from "../dry-run/MDryRunPanel.js";
import type { MCanvasNodeData } from "../rule-flow-runtime.js";
import type { MDryRunActions, MEditorContext } from "./editor-context.js";
import type { Node } from "@xyflow/react";

export function createDryRunActions(ctx: MEditorContext): MDryRunActions {
  function generateDefaultInputJson(): string {
    const triggerNode = ctx.currentGraph.nodes.find((n) => n.type === "trigger");
    const fields = triggerNode?.data.requestContract?.fields ?? triggerNode?.data.contractOverride?.requestFields;
    if (!fields || fields.length === 0) return "{}";
    const obj: Record<string, unknown> = {};
    for (const field of fields) {
      const dt = (field.dataType ?? "").toLowerCase();
      if (dt.includes("int") || dt.includes("number") || dt.includes("decimal") || dt.includes("float") || dt.includes("double")) obj[field.path] = 0;
      else if (dt.includes("bool")) obj[field.path] = false;
      else if (dt.includes("array") || dt.includes("list")) obj[field.path] = [];
      else if (dt.includes("object") || dt.includes("map") || dt.includes("dict")) obj[field.path] = {};
      else obj[field.path] = "";
    }
    return JSON.stringify(obj, null, 2);
  }

  function handleDryRunOpen(): void {
    ctx.setDryRunOpen(true);
    ctx.setDryRunResult(null);
    ctx.setDryRunError(null);
    ctx.setDryRunInput(generateDefaultInputJson());
  }

  async function executeDryRun(): Promise<void> {
    if (!ctx.apiBaseUrl || !ctx.workflowCode) return;
    ctx.setDryRunLoading(true);
    ctx.setDryRunError(null);
    ctx.setDryRunResult(null);
    try {
      const baseUrl = ctx.apiBaseUrl.replace(/\/$/, "");
      const headers = MBuildRuleComponentHeaders(undefined, { tenantId: ctx.tenantId });
      headers.set("Content-Type", "application/json");
      const versionParam = ctx.version != null ? `?version=${ctx.version}` : "";
      const res = await fetch(`${baseUrl}/execute/${encodeURIComponent(ctx.workflowCode)}${versionParam}`, {
        method: "POST",
        headers,
        body: ctx.dryRunInput
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Execution failed (${res.status}): ${text}`);
      }
      const data: MDryRunResult = await res.json();
      ctx.setDryRunResult(data);
      // Apply node + edge highlights based on factBag traversal
      applyDryRunHighlights(data);
    } catch (err: unknown) {
      ctx.setDryRunError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      ctx.setDryRunLoading(false);
    }
  }

  function MExtractTraversedNodeIds(factBag: Record<string, unknown>): Set<string> {
    const ids = new Set<string>();
    for (const key of Object.keys(factBag)) {
      const match = key.match(/^__graph\.node\.(.+?)\.executed$/);
      if (match && factBag[key] === true) ids.add(match[1]);
    }
    return ids;
  }

  function applyDryRunHighlights(result: MDryRunResult): void {
    // Extract traversed node IDs from factBag graph keys
    const traversedIds = MExtractTraversedNodeIds(result.factBag);

    // Backward compat: if no graph keys in factBag, fall back to result.results
    if (traversedIds.size === 0) {
      for (const entry of result.results) {
        traversedIds.add(entry.ruleName);
      }
    }

    // Trigger and End nodes are structural — graph dispatcher doesn't emit
    // __graph.node keys for them. Infer: trigger always starts, end reached if flow succeeded.
    if (traversedIds.size > 0) {
      const nodeTypes = new Map<string, string>();
      for (const n of ctx.nodesRef.current) {
        nodeTypes.set(n.id, n.data.nodeType);
      }
      for (const [id, type] of nodeTypes) {
        if (type === "trigger") traversedIds.add(id);
        if (type === "end" && result.isSuccess) traversedIds.add(id);
      }
    }

    ctx.setDryRunTraversedNodes(traversedIds);

    // Build lookup map for quick access to result entries
    const resultMap = new Map(result.results.map((r) => [r.ruleName, r]));

    // Apply 3-state node styling (instant, no sequential animation)
    ctx.setNodes((prev) =>
      prev.map((node) => {
        const nodeKey = node.data.ruleCode || node.data.label;
        const isTraversed = traversedIds.has(node.id) || traversedIds.has(nodeKey);
        const entry = resultMap.get(nodeKey);

        if (!isTraversed) {
          // Not traversed — dimmed
          return {
            ...node,
            style: { ...node.style, opacity: 0.35, transition: "all 300ms ease", filter: "grayscale(0.5)" },
            className: ""
          };
        }

        // Traversed — left accent bar + subtle background tint (n8n-style)
        // Prefer factBag __graph.node.{id}.passed (real execution data) over results array
        const graphPassed = result.factBag[`__graph.node.${node.id}.passed`];
        const passed = graphPassed !== undefined ? graphPassed === true : (entry?.isSuccess ?? true);
        const accentColor = passed ? "var(--mu-color-success)" : "var(--mu-color-error)";
        const tintBg = passed
          ? "color-mix(in oklch, var(--mu-color-success) 6%, transparent)"
          : "color-mix(in oklch, var(--mu-color-error) 6%, transparent)";
        return {
          ...node,
          style: {
            ...node.style,
            opacity: 1,
            background: tintBg,
            border: "none",
            borderLeft: `4px solid ${accentColor}`,
            borderRadius: 8,
            boxShadow: "none",
            transition: "all 300ms ease",
            filter: "none"
          },
          className: ""
        };
      })
    );

    // Apply edge highlighting — traversed edges thick + full opacity, non-traversed dimmed
    ctx.setEdges((prev) =>
      prev.map((edge) => {
        const sourceNode = ctx.nodesRef.current.find((n) => n.id === edge.source);
        const targetNode = ctx.nodesRef.current.find((n) => n.id === edge.target);
        const srcKey = sourceNode?.data.ruleCode || sourceNode?.data.label || edge.source;
        const tgtKey = targetNode?.data.ruleCode || targetNode?.data.label || edge.target;
        const isTraversed =
          (traversedIds.has(edge.source) || traversedIds.has(srcKey)) &&
          (traversedIds.has(edge.target) || traversedIds.has(tgtKey));

        if (isTraversed) {
          return {
            ...edge,
            style: { ...edge.style, strokeWidth: 3, opacity: 1, transition: "all 300ms ease" }
          };
        }
        return {
          ...edge,
          style: { ...edge.style, strokeWidth: 1, opacity: 0.35, transition: "all 300ms ease" }
        };
      })
    );
  }

  function clearDryRunHighlights(): void {
    ctx.setNodes((prev) =>
      prev.map((node) => ({
        ...node,
        style: undefined,
        className: ""
      }))
    );
    ctx.setEdges((prev) => ctx.MStyleEdges(prev.map((e) => ({ ...e, style: undefined }))));
    ctx.setDryRunTraversedNodes(new Set());
    ctx.setDryRunHoverNode(null);
  }

  function closeDryRun(): void {
    ctx.setDryRunOpen(false);
    ctx.setDryRunResult(null);
    ctx.setDryRunError(null);
    clearDryRunHighlights();
  }

  function handleDryRunNodeHover(event: React.MouseEvent, node: Node<MCanvasNodeData>): void {
    if (!ctx.dryRunResult || ctx.dryRunTraversedNodes.size === 0) return;
    const nodeKey = node.data.ruleCode || node.data.label;
    const isTraversed = ctx.dryRunTraversedNodes.has(node.id) || ctx.dryRunTraversedNodes.has(nodeKey);
    if (!isTraversed) return;
    ctx.setDryRunHoverNode({ nodeId: nodeKey, mousePos: { x: event.clientX, y: event.clientY } });
  }

  function handleDryRunNodeLeave(): void {
    ctx.setDryRunHoverNode(null);
  }

  function startDryRunResize(e: React.PointerEvent): void {
    e.preventDefault();
    ctx.isDraggingDryRunRef.current = true;
    const startY = e.clientY;
    const startHeight = ctx.dryRunPanelHeight;
    const canvasRect = ctx.canvasPanelRef.current?.getBoundingClientRect();
    if (!canvasRect) return;

    const onMove = (ev: PointerEvent) => {
      if (!ctx.isDraggingDryRunRef.current) return;
      const deltaY = startY - ev.clientY;
      const deltaPercent = (deltaY / canvasRect.height) * 100;
      const newHeight = Math.min(70, Math.max(20, startHeight + deltaPercent));
      ctx.setDryRunPanelHeight(newHeight);
    };
    const onUp = () => {
      ctx.isDraggingDryRunRef.current = false;
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
  }
  return { generateDefaultInputJson, handleDryRunOpen, executeDryRun, applyDryRunHighlights, clearDryRunHighlights, closeDryRun, handleDryRunNodeHover, handleDryRunNodeLeave, startDryRunResize };
}
