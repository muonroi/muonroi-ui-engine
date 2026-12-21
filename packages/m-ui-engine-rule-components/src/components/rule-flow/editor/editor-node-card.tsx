/** Canvas node rendering and React Flow runtime helpers (sync, keyboard zoom). */
import React, { useEffect, useRef } from "react";
import { type MCanvasNodeData, MEnsureExpression, M_BASE_NODE_STYLE, M_NODE_ACCENTS, M_NODE_TITLES } from "../rule-flow-runtime.js";
import { MGetThemeTokens, M_NODE_ICONS } from "../rule-flow-theme.js";
import { M_FIT_VIEW_OPTIONS } from "./editor-types.js";
import { Handle, Position, useNodesInitialized, useReactFlow, useUpdateNodeInternals } from "@xyflow/react";

function MNodeContextSubtitle(data: MCanvasNodeData): string | null {
  if (data.nodeType === "condition" && data.conditionConfig?.successLabel) {
    return `Pass: ${data.conditionConfig.successLabel} / Fail: ${data.conditionConfig.failureLabel ?? "—"}`;
  }
  if (data.nodeType === "action") {
    return "Execute side-effect";
  }
  if (data.nodeType === "decision-table") {
    return data.contractRef?.sourceCode ? `Table: ${data.contractRef.sourceCode}` : "Decision table lookup";
  }
  if (data.nodeType === "connector") {
    const connType = data.connectorConfig?.connectorType;
    return connType ? `Connector: ${connType}` : "External service call";
  }
  if (data.nodeType === "sub-flow") {
    return data.subFlowConfig?.targetFlowCode ? `Flow: ${data.subFlowConfig.targetFlowCode}` : "Delegate to sub-flow";
  }
  if (data.nodeType === "liquid") {
    const fmt = data.liquidConfig?.outputFormat ?? "json";
    return `Liquid → ${fmt}`;
  }
  return null;
}

interface MStatusAnnouncerProps {
  politeMessage: string;
  assertiveMessage: string;
}

/** Renders two visually-hidden aria-live regions for screen reader announcements. */
export function MStatusAnnouncer({ politeMessage, assertiveMessage }: MStatusAnnouncerProps): React.JSX.Element {
  const MHiddenStyle: React.CSSProperties = {
    position: "absolute",
    width: 1,
    height: 1,
    padding: 0,
    margin: -1,
    overflow: "hidden",
    clip: "rect(0,0,0,0)",
    whiteSpace: "nowrap",
    border: 0
  };
  return (
    <>
      <div role="status" aria-live="polite" aria-atomic="true" style={MHiddenStyle}>
        {politeMessage}
      </div>
      <div role="alert" aria-live="assertive" aria-atomic="true" style={MHiddenStyle}>
        {assertiveMessage}
      </div>
    </>
  );
}

export function MRuleFlowNodeCard({ data, selected }: { data: MCanvasNodeData; selected?: boolean }): React.JSX.Element {
  const accent = M_NODE_ACCENTS[data.nodeType];
  const tokens = MGetThemeTokens(data._theme ?? "light");
  const expression = MEnsureExpression(data);
  const requestCount = data.requestContract?.fields.length ?? 0;
  const responseCount = data.responseContract?.fields.length ?? 0;
  const iconPath = M_NODE_ICONS[data.nodeType];
  const contextSubtitle = MNodeContextSubtitle(data);

  return (
    <div
      style={{
        ...M_BASE_NODE_STYLE,
        background: tokens.nodeBg,
        boxShadow: tokens.nodeShadow,
        borderTop: selected ? `2px solid ${accent}` : tokens.nodeBorder,
        borderRight: selected ? `2px solid ${accent}` : tokens.nodeBorder,
        borderBottom: selected ? `2px solid ${accent}` : tokens.nodeBorder,
        borderLeft: `8px solid ${accent}`,
        borderRadius: data.nodeType === "end" ? 999 : data.nodeType === "condition" ? 24 : 18
      }}
      aria-label={`${M_NODE_TITLES[data.nodeType]} node: ${data.label}`}
    >
      <Handle type="target" position={Position.Left} />
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <svg width={14} height={14} viewBox="0 0 16 16" fill={accent} style={{ flexShrink: 0 }}>
            <path d={iconPath} />
          </svg>
          <span style={{ color: accent, fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" }}>{M_NODE_TITLES[data.nodeType]}</span>
        </div>
        <strong style={{ fontSize: 14, color: tokens.nodeText }}>{data.label}</strong>
        {contextSubtitle ? <span style={{ fontSize: 11, color: tokens.nodeMutedText, maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{contextSubtitle}</span> : null}
        {data.ruleCode ? <span style={{ fontSize: 12, color: tokens.nodeSubtext }}>Rule: {data.ruleCode}</span> : null}
        {data.contractRef?.sourceCode ? <span style={{ fontSize: 11, color: tokens.nodeMutedText }}>Contract: {data.contractRef.sourceType}/{data.contractRef.sourceCode}</span> : null}
        {expression.body ? (
          <span style={{ display: "inline-block", maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12, color: tokens.nodeSubtext }}>
            {expression.language.toUpperCase()}: {expression.body}
          </span>
        ) : null}
        {(requestCount > 0 || responseCount > 0) ? <span style={{ fontSize: 11, color: tokens.nodeMutedText }}>Inline contracts {requestCount}/{responseCount}</span> : null}
      </div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

export const M_NODE_TYPES = {
  trigger: MRuleFlowNodeCard,
  condition: MRuleFlowNodeCard,
  action: MRuleFlowNodeCard,
  "decision-table": MRuleFlowNodeCard,
  "sub-flow": MRuleFlowNodeCard,
  liquid: MRuleFlowNodeCard,
  connector: MRuleFlowNodeCard,
  end: MRuleFlowNodeCard
};

/** Renders a small SVG icon for toolbar buttons. Inherits color via fill="currentColor". */
export function MToolbarIcon({ path }: { path: string | string[] }): React.JSX.Element {
  const paths = Array.isArray(path) ? path : [path];
  return (
    <svg width={12} height={12} viewBox="0 0 16 16" fill="currentColor" style={{ flexShrink: 0 }}>
      {paths.map((d, i) => <path key={i} d={d} />)}
    </svg>
  );
}

/** Shown when the canvas has no nodes and editor is not in read-only mode. */
export function MEmptyCanvasOverlay({ onAddTrigger }: { onAddTrigger: () => void }): React.JSX.Element {
  return (
    <div style={{
      position: "absolute",
      inset: 0,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: "var(--mu-space-md)",
      pointerEvents: "none",
      zIndex: 5,
    }}>
      <div style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "var(--mu-space-sm)",
        padding: "var(--mu-space-lg) var(--mu-space-xl)",
        background: "var(--mu-surface-overlay)",
        border: "1px solid var(--mu-border-subtle)",
        borderRadius: 18,
        boxShadow: "var(--mu-shadow-node)",
        pointerEvents: "auto",
        maxWidth: 320,
        textAlign: "center",
      }}>
        <svg width={32} height={32} viewBox="0 0 16 16" fill="var(--mu-color-interactive)" opacity={0.7}>
          <path d="M14 1a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1h12zM2 0a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V2a2 2 0 0 0-2-2H2z" />
          <path d="M8 4a.5.5 0 0 1 .5.5v3h3a.5.5 0 0 1 0 1h-3v3a.5.5 0 0 1-1 0v-3h-3a.5.5 0 0 1 0-1h3v-3A.5.5 0 0 1 8 4z" />
        </svg>
        <strong style={{ fontSize: "var(--mu-text-md)", color: "var(--mu-text-primary)" }}>
          Start your workflow
        </strong>
        <span style={{ fontSize: "var(--mu-text-sm)", color: "var(--mu-text-muted)", lineHeight: "20px" }}>
          Drop a trigger node to begin, or click the button below to add one automatically.
        </span>
        <button
          type="button"
          onClick={onAddTrigger}
          style={{
            padding: "var(--mu-space-xs) var(--mu-space-md)",
            borderRadius: 8,
            border: "1px solid var(--mu-color-interactive-border)",
            background: "var(--mu-color-interactive)",
            color: "var(--mu-text-on-accent)",
            fontSize: "var(--mu-text-sm)",
            fontWeight: 600,
            cursor: "pointer",
            marginTop: "var(--mu-space-xs)",
          }}
        >
          Add Trigger Node
        </button>
      </div>
    </div>
  );
}

export function MFlowRuntimeSync({
  nodeIds,
  syncToken,
  hostElement
}: {
  nodeIds: string[];
  syncToken: number;
  hostElement: HTMLElement | null;
}): null {
  const updateNodeInternals = useUpdateNodeInternals();
  const reactFlow = useReactFlow();
  const nodesInitialized = useNodesInitialized({ includeHiddenNodes: true });
  const syncedSignatureRef = useRef("");
  const resizeFrameRef = useRef<number | null>(null);

  function syncViewport(): void {
    if (!nodesInitialized || nodeIds.length === 0) {
      return;
    }

    nodeIds.forEach((nodeId) => updateNodeInternals(nodeId));
    void reactFlow.fitView(M_FIT_VIEW_OPTIONS);
  }

  function scheduleSync(delay = 0): number {
    return window.setTimeout(() => {
      if (resizeFrameRef.current !== null) {
        cancelAnimationFrame(resizeFrameRef.current);
      }
      resizeFrameRef.current = requestAnimationFrame(() => {
        resizeFrameRef.current = null;
        syncViewport();
      });
    }, delay);
  }

  useEffect(() => {
    const nextSignature = String(syncToken);
    if (!nodesInitialized || nodeIds.length === 0 || syncedSignatureRef.current === nextSignature) {
      return;
    }

    syncedSignatureRef.current = nextSignature;
    const immediate = scheduleSync();
    const delayed = scheduleSync(150);
    const settled = scheduleSync(350);
    return () => {
      window.clearTimeout(immediate);
      window.clearTimeout(delayed);
      window.clearTimeout(settled);
      if (resizeFrameRef.current !== null) {
        cancelAnimationFrame(resizeFrameRef.current);
        resizeFrameRef.current = null;
      }
    };
  }, [nodeIds, nodesInitialized, reactFlow, syncToken, updateNodeInternals]);

  useEffect(() => {
    if (!hostElement) {
      return;
    }

    const observer = new ResizeObserver(() => {
      syncViewport();
    });
    observer.observe(hostElement);
    const onWindowResize = () => syncViewport();
    window.addEventListener("resize", onWindowResize);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", onWindowResize);
    };
  }, [hostElement, nodesInitialized, reactFlow, updateNodeInternals, nodeIds]);

  return null;
}

// Keyboard shortcuts: zoom in (+/Ctrl+=), zoom out (-/Ctrl+-), fit view (F/Ctrl+0)
// Must be rendered inside <ReactFlow> so useReactFlow() resolves correctly
export function MKeyboardZoomHandler(): null {
  const reactFlow = useReactFlow();

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent): void {
      // Skip when focus is on an input, textarea, select, or contenteditable
      const target = e.target as HTMLElement;
      const tag = target.tagName.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target.isContentEditable) {
        return;
      }

      const isCtrl = e.ctrlKey || e.metaKey;

      if (e.key === "+" || (isCtrl && e.key === "=")) {
        e.preventDefault();
        void reactFlow.zoomIn({ duration: 150 });
        return;
      }
      if (e.key === "-" || (isCtrl && e.key === "-")) {
        e.preventDefault();
        void reactFlow.zoomOut({ duration: 150 });
        return;
      }
      if (e.key === "f" || e.key === "F" || (isCtrl && e.key === "0")) {
        e.preventDefault();
        void reactFlow.fitView(M_FIT_VIEW_OPTIONS);
        return;
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [reactFlow]);

  return null;
}
