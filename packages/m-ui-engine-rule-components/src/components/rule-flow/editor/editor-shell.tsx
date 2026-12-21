/** Editor chrome: header, left/right panels, canvas, dialogs, license fallback. */
import React from "react";
import type { MRuleFlowNodeType } from "../../../models.js";
import { MBuildRuleComponentHeaders } from "../../../runtime/request-context.js";
import { MDryRunInputEditor } from "../dry-run/MDryRunInputEditor.js";
import { MDryRunNodeTooltip } from "../dry-run/MDryRunNodeTooltip.js";
import { MDryRunPanel } from "../dry-run/MDryRunPanel.js";
import { MOrderRuleFlowGraph } from "../rule-flow-authoring.js";
import { M_NODE_ACCENTS, M_NODE_TITLES } from "../rule-flow-runtime.js";
import { type MFlowTheme, MGetThemeTokens, M_NODE_ICONS } from "../rule-flow-theme.js";
import { MVersionDiffModal } from "../version-selector/MVersionDiffModal.js";
import { MVersionDropdown } from "../version-selector/MVersionDropdown.js";
import type { MEditorContext } from "./editor-context.js";
import { MPublishConfirmDialog } from "./editor-dialogs.js";
import { MCreateAutoLayoutGraph } from "./editor-graph-utils.js";
import { MEmptyCanvasOverlay, MFlowRuntimeSync, MKeyboardZoomHandler, M_NODE_TYPES } from "./editor-node-card.js";
import { MActionsPanel, MInspectorPanel, MPalettePanel } from "./editor-panels.js";
import { MCanvasPanelLayoutStyle, MCanvasPanelStyle, MDependencyOverlayBodyStyle, MDependencyOverlayHeaderStyle, MDependencyOverlayItemStyle, MDependencyOverlayStyle, MFloatingToolbarStyle, MHeaderBadgeStyle, MHeaderBarStyle, MHeaderPopoverStyle, MLeftPanelStyle, MLicenseFallbackStyle, MRightPanelStyle, MSidebarChevronStyle } from "./editor-styles.js";
import { Background, Controls, type Edge, MiniMap, ReactFlow, addEdge } from "@xyflow/react";

export function MEditorHeader({ ctx }: { ctx: MEditorContext }): React.JSX.Element {
  return (
    <>
      {ctx.showHeader ? (
        <header style={{ ...MHeaderBarStyle, background: ctx.tokens.sidebarBg, borderBottom: ctx.tokens.sidebarBorder, color: ctx.tokens.textPrimary }}>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--mu-space-sm)" }}>
            <strong style={{ fontSize: 14 }}>Rule Studio</strong>
            {ctx.workflowCode ? <span style={{ ...MHeaderBadgeStyle, background: ctx.tokens.actionPrimaryBg, border: ctx.tokens.actionPrimaryBorder, color: ctx.tokens.textPrimary }}>{ctx.workflowCode}</span> : null}
            {ctx.versions.length > 0 ? (
              <MVersionDropdown
                versions={ctx.versions}
                activeVersion={ctx.activeVersion}
                selectedVersion={ctx.version ?? null}
                onSelect={(v) => ctx.onVersionChange?.(v)}
                onLoadMore={ctx.handleLoadMoreVersions}
                hasMore={ctx.hasMoreVersions}
                loadingMore={ctx.loadingMoreVersions}
                tokens={ctx.tokens}
              />
            ) : ctx.version != null ? (
              <span style={{ ...MHeaderBadgeStyle, background: ctx.tokens.actionPrimaryBg, border: ctx.tokens.actionPrimaryBorder, color: ctx.tokens.textPrimary, fontSize: 11 }}>v{ctx.version}</span>
            ) : (
              <span style={{ ...MHeaderBadgeStyle, background: "var(--mu-color-success-bg)", border: "1px solid var(--mu-color-success-border)", color: "var(--mu-color-success-text)", fontSize: 11, fontWeight: 700 }}>Active</span>
            )}
            {ctx.versions.length > 1 ? (
              <span
                role="button"
                tabIndex={0}
                style={{ ...MHeaderBadgeStyle, cursor: "pointer", background: "var(--mu-color-interactive-subtle)", border: "1px solid var(--mu-color-interactive-border)", color: "var(--mu-color-interactive)", fontSize: 11, fontWeight: 600, padding: "3px 10px" }}
                onClick={() => ctx.setDiffModalOpen(true)}
                onKeyDown={(e) => { if (e.key === "Enter") ctx.setDiffModalOpen(true); }}
              >
                Compare
              </span>
            ) : null}
            {ctx.envLabel ? <span style={{ ...MHeaderBadgeStyle, background: ctx.envLabel === "DEV" ? "var(--mu-color-warning-bg)" : "var(--mu-color-success-bg)", border: ctx.envLabel === "DEV" ? "1px solid var(--mu-color-warning-border)" : "1px solid var(--mu-color-success-border)", color: ctx.envLabel === "DEV" ? ctx.tokens.warningText : "var(--mu-color-success-text)", fontSize: 10, fontWeight: 700 }}>{ctx.envLabel}</span> : null}
            {ctx.effectiveReadOnly ? <span style={{ ...MHeaderBadgeStyle, background: ctx.tokens.errorBg, border: ctx.tokens.errorBorder, color: ctx.tokens.errorText, fontSize: 10, fontWeight: 700 }}>READ-ONLY</span> : null}
            {/* Approval status badge — show when viewing a version with pending/rejected/approved status */}
            {(() => {
              const currentVersionItem = ctx.version != null ? ctx.versions.find(v => v.version === ctx.version) : ctx.activeVersion;
              const versionStatus = currentVersionItem?.status?.toLowerCase();
              if (versionStatus === "pendingapproval") {
                return <span style={{ ...MHeaderBadgeStyle, background: "var(--mu-color-warning-bg)", border: "1px solid var(--mu-color-warning-border)", color: ctx.tokens.warningText, fontSize: 10, fontWeight: 700 }}>PENDING APPROVAL</span>;
              }
              if (versionStatus === "rejected") {
                return <span style={{ ...MHeaderBadgeStyle, background: ctx.tokens.errorBg, border: ctx.tokens.errorBorder, color: ctx.tokens.errorText, fontSize: 10, fontWeight: 700 }}>REJECTED</span>;
              }
              if (versionStatus === "approved" && !currentVersionItem?.isActive) {
                return <span style={{ ...MHeaderBadgeStyle, background: "color-mix(in oklch, var(--mu-color-interactive) 12%, transparent)", border: "1px solid color-mix(in oklch, var(--mu-color-interactive) 25%, transparent)", color: "var(--mu-color-interactive)", fontSize: 10, fontWeight: 700 }}>APPROVED</span>;
              }
              return null;
            })()}
          </div>
          <div style={{ position: "relative" }}>
            <button type="button" style={{ background: "transparent", border: "none", cursor: "pointer", padding: 4, color: ctx.tokens.textMuted, fontSize: 16 }} onClick={() => ctx.setHeaderInfoOpen((prev) => !prev)} title="Technical details">
              <svg width={16} height={16} viewBox="0 0 16 16" fill="currentColor"><path d="M7.5 1.5a6 6 0 100 12 6 6 0 000-12zM7 5h1v1H7V5zm0 2h1v4H7V7z" /></svg>
            </button>
            {ctx.headerInfoOpen ? (
              <div style={{ ...MHeaderPopoverStyle, background: ctx.tokens.dialogBg, border: ctx.tokens.dialogBorder, boxShadow: ctx.tokens.dialogShadow, color: ctx.tokens.textSecondary }}>
                {ctx.tenantId ? <span style={{ fontSize: 11 }}>Tenant: {ctx.tenantId}</span> : null}
                {ctx.apiBaseUrl ? <span style={{ fontSize: 11, wordBreak: "break-all" }}>API: {ctx.apiBaseUrl}</span> : null}
                {!ctx.tenantId && !ctx.apiBaseUrl ? <span style={{ fontSize: 11 }}>No API configured</span> : null}
              </div>
            ) : null}
          </div>
        </header>
      ) : null}
      {ctx.isViewingNonActive ? (
        <div style={{ padding: "8px 16px", background: "var(--mu-color-warning-bg)", borderBottom: "1px solid var(--mu-color-warning-border)", color: ctx.tokens.warningText, fontSize: 12, display: "flex", alignItems: "center", gap: 8 }}>
          <svg width={14} height={14} viewBox="0 0 16 16" fill="currentColor"><path d="M8 1l7 14H1L8 1zm-.5 5v4h1V6h-1zm0 5v1h1v-1h-1z" /></svg>
          <span>Viewing version v{ctx.version} (read-only)</span>
          <div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
            <button
              type="button"
              onClick={() => {
                if (!ctx.apiBaseUrl || !ctx.workflowCode || ctx.version == null) return;
                const baseUrl = ctx.apiBaseUrl.replace(/\/$/, "");
                const headers = MBuildRuleComponentHeaders(undefined, { tenantId: ctx.tenantId });
                headers.set("Content-Type", "application/json");
                fetch(`${baseUrl}/rulesets/${encodeURIComponent(ctx.workflowCode)}/versions`, {
                  method: "POST",
                  headers,
                  body: JSON.stringify({ sourceVersion: ctx.version })
                })
                  .then((res) => { if (!res.ok) throw new Error("restore failed"); return res.json(); })
                  .then((data: { version?: number }) => {
                    // Refetch versions and switch to new version
                    ctx.setVersionOffset(0);
                    ctx.fetchVersionsPage(0, false);
                    if (data.version != null) ctx.onVersionChange?.(data.version);
                  })
                  .catch(() => { /* silent fail */ });
              }}
              style={{ fontSize: 11, padding: "4px 12px", borderRadius: 6, fontWeight: 600, cursor: "pointer", background: "var(--mu-color-success-bg)", border: "1px solid var(--mu-color-success-border)", color: "var(--mu-color-success-text)" }}
            >
              Restore as New Version
            </button>
            <button
              type="button"
              onClick={() => ctx.onVersionChange?.(null)}
              style={{ fontSize: 11, padding: "4px 12px", borderRadius: 6, fontWeight: 600, cursor: "pointer", background: ctx.tokens.actionPrimaryBg, border: ctx.tokens.actionPrimaryBorder, color: ctx.tokens.textPrimary }}
            >
              Back to Active
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function MEditorLeftPanel({ ctx }: { ctx: MEditorContext }): React.JSX.Element {
  return (
        <aside data-testid="rule-flow-left-panel" style={{
          ...MLeftPanelStyle,
          background: ctx.tokens.sidebarBg,
          border: ctx.tokens.sidebarBorder,
          width: ctx.sidebarCollapsed ? 48 : ctx.sidebarWidth,
          transition: ctx.isDraggingSidebarRef.current ? "none" : "width 200ms ease",
          overflow: ctx.sidebarCollapsed ? "hidden" : "auto",
          position: "relative"
        }}>
          <div style={{ padding: "var(--mu-space-sm)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            {!ctx.sidebarCollapsed && <strong style={{ fontSize: "var(--mu-text-sm)", fontWeight: "var(--mu-font-semibold)", color: ctx.tokens.textPrimary }}>Node Library</strong>}
            <button
              type="button"
              title={ctx.sidebarCollapsed ? "Expand Node Library" : "Collapse Node Library"}
              onClick={() => ctx.setSidebarCollapsed((prev) => !prev)}
              style={{
                background: "transparent",
                border: "none",
                cursor: "pointer",
                padding: 4,
                borderRadius: 6,
                fontSize: 14,
                color: ctx.tokens.textMuted,
                lineHeight: 1,
                marginLeft: ctx.sidebarCollapsed ? "auto" : undefined,
                marginRight: ctx.sidebarCollapsed ? "auto" : undefined
              }}
            >
              {ctx.sidebarCollapsed ? "\u203A" : "\u00AB"}
            </button>
          </div>
          {ctx.sidebarCollapsed ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "8px 0" }}>
              {(Object.keys(M_NODE_TYPES) as MRuleFlowNodeType[]).map((nodeType) => (
                <div
                  key={nodeType}
                  title={M_NODE_TITLES[nodeType]}
                  style={{ width: 32, height: 32, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", cursor: "default", fontSize: 16 }}
                >
                  <svg width={16} height={16} viewBox="0 0 16 16" fill={M_NODE_ACCENTS[nodeType]} style={{ flexShrink: 0 }}>
                    <path d={M_NODE_ICONS[nodeType]} />
                  </svg>
                </div>
              ))}
            </div>
          ) : <MPalettePanel ctx={ctx} />}
          {/* Drag handle for resizing */}
          {!ctx.sidebarCollapsed && (
            <div
              style={{
                position: "absolute",
                right: -6,
                top: 0,
                bottom: 0,
                width: 12,
                cursor: "col-resize",
                zIndex: 5,
                display: "flex",
                alignItems: "center",
                justifyContent: "center"
              }}
              onPointerDown={ctx.handleSidebarPointerDown}
              onPointerMove={ctx.handleSidebarPointerMove}
              onPointerUp={ctx.handleSidebarPointerUp}
            >
              <div
                data-testid="sidebar-resize-grip"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 3,
                  padding: "4px 2px",
                  borderRadius: 4,
                  background: "transparent",
                  transition: "background 150ms"
                }}
                onPointerEnter={(e) => {
                  (e.currentTarget as HTMLDivElement).style.background = "color-mix(in oklch, var(--mu-color-interactive) 15%, transparent)";
                }}
                onPointerLeave={(e) => {
                  (e.currentTarget as HTMLDivElement).style.background = "transparent";
                }}
              >
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    style={{
                      width: 4,
                      height: 4,
                      borderRadius: "50%",
                      background: "var(--mu-color-border-subtle, var(--mu-text-muted))"
                    }}
                  />
                ))}
              </div>
            </div>
          )}
        </aside>
  );
}

export function MEditorCanvas({ ctx }: { ctx: MEditorContext }): React.JSX.Element {
  return (
        <div
          ref={ctx.canvasPanelRef}
          style={{ ...MCanvasPanelStyle, ...MCanvasPanelLayoutStyle(ctx.isCompactLayout), height: ctx.dryRunOpen ? "auto" : ctx.resolvedCanvasHeight, minHeight: ctx.dryRunOpen ? undefined : MCanvasPanelLayoutStyle(ctx.isCompactLayout).minHeight, background: ctx.tokens.canvasGradient, display: "flex", flexDirection: "column" }}
          data-testid="rule-flow-canvas"
          data-node-count={ctx.nodes.length}
          data-edge-count={ctx.edges.length}
          onDragOver={ctx.handleCanvasDragOver}
          onDrop={ctx.handleCanvasDrop}
        >
          {/* CSS keyframes for dry-run node animation */}
          <style>{`
            .mu-node-running {
              animation: muNodePulse 0.8s ease-in-out infinite;
            }
            @keyframes muNodePulse {
              0%, 100% { box-shadow: 0 0 8px var(--mu-color-interactive-subtle); }
              50% { box-shadow: 0 0 20px var(--mu-color-interactive-border), 0 0 40px var(--mu-color-interactive-subtle); }
            }
          `}</style>
          {/* Top: ReactFlow canvas area */}
          <div style={{ flex: ctx.dryRunOpen ? `0 0 ${100 - ctx.dryRunPanelHeight}%` : "1 1 auto", position: "relative", overflow: "hidden" }}>
          {/* Floating toolbar */}
          <div style={{ ...MFloatingToolbarStyle, background: ctx.tokens.overlayBg, border: ctx.tokens.overlayBorder, boxShadow: ctx.tokens.overlayShadow }}>
            <MActionsPanel ctx={ctx} />
          </div>
          {ctx.nodes.length === 0 && !ctx.effectiveReadOnly ? (
            <MEmptyCanvasOverlay onAddTrigger={ctx.handleAddTriggerNode} />
          ) : null}
          <ReactFlow
            proOptions={{ hideAttribution: true }}
            style={{ width: "100%", height: "100%" }}
            colorMode={ctx.theme === "dark" ? "dark" : "light"}
            nodes={ctx.nodes}
            edges={ctx.edges}
            nodeTypes={M_NODE_TYPES}

            onMoveStart={() => {
              ctx.allowAutoFitRef.current = false;
            }}
            onNodeDragStart={() => {
              ctx.allowAutoFitRef.current = false;
            }}
            onNodesChange={(changes) => ctx.handleNodesChange(changes)}
            onEdgesChange={(changes) => ctx.handleEdgesChange(changes)}
            onConnect={(connection) => {
              if (ctx.readOnly) {
                return;
              }
              const tentativeGraph = MOrderRuleFlowGraph(
                ctx.buildGraph(ctx.nodesRef.current, addEdge({ ...connection, label: "always", data: { edgeType: "always" } }, ctx.edgesRef.current) as Edge[]),
                {
                  flowCode: ctx.workflowCode,
                  currentFlowContract: ctx.workflowCode ? ctx.flowContractCacheRef.current.get(ctx.workflowCode) : undefined,
                  flowContractsByCode: ctx.flowContractCacheRef.current,
                  nodeContractsById: ctx.nodeContractCacheRef.current
                }
              );
              if (!tentativeGraph.isValid) {
                ctx.setContractLoadState({ status: "error", message: tentativeGraph.issues[0]?.message ?? "Cannot connect nodes because the new order violates dependencies." });
                return;
              }
              const nextEdgeId = `${connection.source}-${connection.target}-${ctx.edgesRef.current.length + 1}`;
              ctx.setSelectedEdgeId(nextEdgeId);
              ctx.setSelectedNodeId("");
              ctx.commitGraph(MCreateAutoLayoutGraph(tentativeGraph.graph), { syncViewport: true });
            }}
            onNodeClick={(_event, node) => { ctx.selectNodeById(node.id); }}
            onEdgeClick={(_event, edge) => { ctx.setSelectedEdgeId(edge.id); ctx.setSelectedNodeId(""); ctx.setInspectorTab("basic-info"); }}
            onPaneClick={() => { ctx.setSelectedNodeId(""); ctx.setSelectedEdgeId(""); ctx.setInspectorTab("basic-info"); }}
            onNodeMouseEnter={ctx.handleDryRunNodeHover}
            onNodeMouseLeave={ctx.handleDryRunNodeLeave}
            nodesConnectable={!ctx.effectiveReadOnly}
            nodesDraggable={!ctx.effectiveReadOnly}
            elementsSelectable
          >
            <MFlowRuntimeSync nodeIds={ctx.nodes.map((node) => node.id)} syncToken={ctx.viewportSyncToken} hostElement={ctx.allowAutoFitRef.current ? ctx.canvasPanelRef.current : null} />
            <MKeyboardZoomHandler />
            <MiniMap />
            <Controls />
            <Background />
          </ReactFlow>
          {ctx.dryRunHoverNode && ctx.dryRunResult ? (() => {
            const entry = ctx.dryRunResult.results.find((r) => r.ruleName === ctx.dryRunHoverNode!.nodeId);
            if (!entry) return null;
            return (
              <MDryRunNodeTooltip
                nodeName={entry.ruleName}
                isSuccess={entry.isSuccess}
                evaluationResult={entry.evaluationResult}
                outputs={entry.outputs}
                errors={entry.errors}
                position={ctx.dryRunHoverNode.mousePos}
                tokens={ctx.tokens}
              />
            );
          })() : null}
          {ctx.dependencyOverlay.length > 0 ? (
            <aside data-testid="rule-flow-dependency-overlay" style={{ ...MDependencyOverlayStyle, background: ctx.tokens.overlayBg, border: ctx.tokens.overlayBorder, boxShadow: ctx.tokens.overlayShadow }}>
              <button
                type="button"
                style={{ ...MDependencyOverlayHeaderStyle, cursor: "pointer", background: "transparent", border: "none", width: "100%", textAlign: "left", display: "flex", alignItems: "center", justifyContent: "space-between" }}
                onClick={() => ctx.setDepOverlayOpen((prev) => !prev)}
                aria-expanded={ctx.depOverlayOpen}
              >
                <span style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <strong>Execution Order</strong>
                  <span style={{ fontSize: 12, color: ctx.tokens.textMuted }}>Prerequisites and downstream dependents.</span>
                </span>
                <span style={{ ...MSidebarChevronStyle(ctx.depOverlayOpen), width: 22, height: 22, fontSize: 12 }}>▾</span>
              </button>
              {ctx.depOverlayOpen ? (
                <div style={MDependencyOverlayBodyStyle}>
                  {ctx.dependencyOverlay.map((item) => (
                    <button
                      key={item.nodeId}
                      type="button"
                      data-testid={`dependency-overlay-${item.ruleCode}`}
                      style={MDependencyOverlayItemStyle(item.nodeId === ctx.selectedNodeId, ctx.tokens)}
                      onClick={() => ctx.selectNodeById(item.nodeId)}
                    >
                      <span style={{ fontWeight: 700, color: ctx.tokens.textPrimary }}>#{item.order} {item.label}</span>
                      <span style={{ fontSize: 11, color: ctx.tokens.textSecondary }}>{item.ruleCode}</span>
                      <span style={{ fontSize: 11, color: ctx.tokens.textMuted }}>
                        Depends on: {item.dependsOn.length > 0 ? item.dependsOn.join(", ") : "none"}
                      </span>
                      <span style={{ fontSize: 11, color: ctx.tokens.textMuted }}>
                        Unlocks: {item.dependents.length > 0 ? item.dependents.join(", ") : "none"}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </aside>
          ) : null}
          </div>
          {/* Bottom: Dry Run split panel (only when open) */}
          {ctx.dryRunOpen ? (
            <>
              <div
                onPointerDown={ctx.startDryRunResize}
                style={{
                  height: 4,
                  cursor: "ns-resize",
                  background: ctx.tokens.sidebarBorder.replace("1px solid ", ""),
                  transition: "background 150ms",
                  flexShrink: 0
                }}
                onPointerEnter={(e) => { (e.currentTarget as HTMLDivElement).style.background = "var(--mu-color-interactive)"; }}
                onPointerLeave={(e) => { (e.currentTarget as HTMLDivElement).style.background = ctx.tokens.sidebarBorder.replace("1px solid ", ""); }}
              />
              <div style={{ flex: `0 0 ${ctx.dryRunPanelHeight}%`, overflow: "hidden", display: "flex", flexDirection: "column", background: ctx.tokens.sidebarBg }}>
                {/* Input editor + action buttons — hidden when results are showing */}
                {!(ctx.dryRunResult || ctx.dryRunLoading || ctx.dryRunError) ? (
                  <>
                    <div style={{ flex: "1 1 auto", overflowY: "auto", minHeight: 0 }}>
                      <MDryRunInputEditor
                        value={ctx.dryRunInput}
                        onChange={ctx.setDryRunInput}
                        onReset={() => ctx.setDryRunInput(ctx.generateDefaultInputJson())}
                        tokens={ctx.tokens}
                        editorRoot={ctx.editorRoot}
                      />
                    </div>
                    <div style={{ display: "flex", gap: 8, padding: "8px 12px", background: ctx.tokens.sidebarBg, flexShrink: 0, borderTop: `1px solid ${ctx.tokens.sidebarBorder.replace("1px solid ", "")}` }}>
                      <button
                        type="button"
                        onClick={() => { void ctx.executeDryRun(); }}
                        disabled={ctx.dryRunLoading || !ctx.apiBaseUrl || !ctx.workflowCode}
                        style={{
                          padding: "6px 16px", borderRadius: 6, border: "none", cursor: "pointer",
                          background: "var(--mu-color-success)", color: "var(--mu-text-on-accent)", fontWeight: 600, fontSize: 12,
                          opacity: ctx.dryRunLoading ? 0.6 : 1
                        }}
                      >
                        Execute
                      </button>
                      <button
                        type="button"
                        onClick={ctx.closeDryRun}
                        style={{
                          padding: "6px 16px", borderRadius: 6, cursor: "pointer",
                          background: "transparent", border: ctx.tokens.actionSecondaryBorder,
                          color: ctx.tokens.textSecondary, fontWeight: 500, fontSize: 12
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                ) : null}
                {/* Results panel — takes full space when visible */}
                {(ctx.dryRunResult || ctx.dryRunLoading || ctx.dryRunError) ? (
                  <div style={{ flex: "1 1 auto", minHeight: 0, overflow: "hidden", display: "flex", flexDirection: "column" }}>
                    <MDryRunPanel
                      result={ctx.dryRunResult}
                      loading={ctx.dryRunLoading}
                      error={ctx.dryRunError}
                      onClose={ctx.closeDryRun}
                      onRerun={() => { void ctx.executeDryRun(); }}
                      onEditInput={() => { ctx.setDryRunResult(null); ctx.setDryRunError(null); }}
                      onSelectNode={(ruleName) => {
                        const match = ctx.nodesRef.current.find((n) => n.data.ruleCode === ruleName || n.data.label === ruleName);
                        if (match) ctx.selectNodeById(match.id);
                      }}
                      tokens={ctx.tokens}
                    />
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
  );
}

export function MEditorRightPanel({ ctx }: { ctx: MEditorContext }): React.JSX.Element {
  return (
    <>
        {(ctx.selectedNode || ctx.selectedEdge) ? (
          <aside data-testid="rule-flow-right-panel" style={{ ...MRightPanelStyle, background: ctx.tokens.sidebarBg, border: ctx.tokens.sidebarBorder }}>
            <div style={{ padding: "12px 14px 8px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <strong style={{ fontSize: 13, color: ctx.tokens.textPrimary }}>Inspector</strong>
              <button type="button" style={{ background: "transparent", border: "none", cursor: "pointer", color: ctx.tokens.textMuted, fontSize: 14, padding: 2 }} onClick={() => { ctx.setSelectedNodeId(""); ctx.setSelectedEdgeId(""); }} title="Close inspector">✕</button>
            </div>
            <MInspectorPanel ctx={ctx} />
          </aside>
        ) : null}
    </>
  );
}

export function MEditorDialogs({ ctx }: { ctx: MEditorContext }): React.JSX.Element {
  return (
    <>
      {ctx.publishConfirmState ? (
        <MPublishConfirmDialog
          warnings={ctx.publishConfirmState.warnings}
          onCancel={() => ctx.setPublishConfirmState(null)}
          onConfirm={() => {
            void (async () => {
              try {
                ctx.setContractLoadState({ status: "loading" });
                await ctx.onPublish?.(ctx.publishConfirmState!.graph);
                ctx.setPublishConfirmState(null);
                ctx.setContractLoadState({ status: "ready", title: "Published" });
                // Refresh version list after successful publish so new version appears with correct status
                ctx.setVersionOffset(0);
                ctx.fetchVersionsPage(0, false);
                // Read approval status from host element data attribute (set by Lit wrapper after MPersistRuleSetAsync)
                const publishHost = ctx.editorRoot instanceof ShadowRoot ? ctx.editorRoot.host as HTMLElement : null;
                const lastStatus = publishHost?.getAttribute?.("data-last-publish-status");
                if (lastStatus?.toLowerCase() === "pendingapproval" || lastStatus?.toLowerCase() === "draft") {
                  ctx.setPoliteAnnouncement("Rule saved and submitted for approval.");
                } else {
                  ctx.setPoliteAnnouncement("Rule published and activated successfully.");
                }
              } catch (error) {
                ctx.setPublishConfirmState(null);
                ctx.setContractLoadState({
                  status: "error",
                  message: (error as Error).message || "Rule Studio publish failed."
                });
                ctx.setAssertiveAnnouncement(`Publish failed: ${(error as Error).message || "Unknown error"}`);
              }
            })();
          }}
        />
      ) : null}
      {ctx.diffModalOpen ? (
        <MVersionDiffModal
          open
          onClose={() => ctx.setDiffModalOpen(false)}
          versions={ctx.versions}
          activeVersion={ctx.activeVersion}
          initialLeftVersion={ctx.activeVersion?.version ?? null}
          initialRightVersion={ctx.version ?? null}
          apiBaseUrl={ctx.apiBaseUrl ?? ""}
          workflowCode={ctx.workflowCode ?? ""}
          tenantId={ctx.tenantId}
          tokens={ctx.tokens}
        />
      ) : null}
    </>
  );
}

export function MLicenseFallback({ ctx }: { ctx: MEditorContext }): React.JSX.Element {
  const lt = MGetThemeTokens(ctx.theme as MFlowTheme);
  return (
    <section style={{ ...MLicenseFallbackStyle, background: lt.licenseBg, border: lt.licenseBorder, color: lt.licenseText }}>
      <strong>Rule Flow Designer requires a Muonroi commercial license.</strong>
      <span>Load an activation proof before rendering this editor.</span>
    </section>
  );
}
