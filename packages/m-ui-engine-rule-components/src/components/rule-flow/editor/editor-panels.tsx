/** Sidebar panels (palette, actions, inspector) and toolbar buttons. */
import React from "react";
import type { MRuleFlowNodeType } from "../../../models.js";
import { CatalogPaletteSection } from "../CatalogPaletteSection.js";
import { MActionButtonStyle, MRuleFlowInspector } from "../rule-flow-inspector.js";
import { MEnsureExpression, MEnsureLiquidConfig, MEnsureSubFlowConfig, MInferContractReference, M_NODE_ACCENTS, M_NODE_TITLES } from "../rule-flow-runtime.js";
import { M_NODE_DESCRIPTIONS, M_NODE_ICONS } from "../rule-flow-theme.js";
import type { MEditorContext } from "./editor-context.js";
import { MRuleFlowEdgeInspector } from "./editor-dialogs.js";
import { MToolbarIcon, M_NODE_TYPES } from "./editor-node-card.js";
import { MKebabDropdownItemStyle, MPaletteButtonStyle, MSidebarChevronStyle, MSidebarInspectorPanelLayoutStyle, MSidebarInspectorPanelStyle, MSidebarSectionBodyStyle, MSidebarSectionContentStyle, MSidebarSectionHeaderStyle, MSidebarSectionStyle, MSidebarTopLayoutStyle, MSidebarTopStyle, MToolbarGroupToggleStyle, MValidationSummaryStyle } from "./editor-styles.js";
import type { MSidebarSection } from "./editor-types.js";

export function MPalettePanel({ ctx }: { ctx: MEditorContext }): React.JSX.Element {
  return (
    <div data-testid="rule-flow-sidebar-palette" style={{ ...MSidebarSectionBodyStyle, ...MSidebarTopStyle, ...MSidebarTopLayoutStyle(ctx.isCompactLayout), gap: 8, padding: 12 }}>
      {(Object.keys(M_NODE_TYPES) as MRuleFlowNodeType[]).map((nodeType) => (
        <button key={nodeType} type="button" style={MPaletteButtonStyle(nodeType, ctx.tokens)} data-testid={`palette-${nodeType}`} draggable={!ctx.readOnly} onClick={() => ctx.addNode(nodeType)} onDragStart={(event) => ctx.handlePaletteDragStart(event, nodeType)} disabled={ctx.readOnly}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <svg width={16} height={16} viewBox="0 0 16 16" fill={M_NODE_ACCENTS[nodeType]} style={{ flexShrink: 0 }}>
              <path d={M_NODE_ICONS[nodeType]} />
            </svg>
            <span style={{ fontWeight: 600 }}>{M_NODE_TITLES[nodeType]}</span>
          </div>
          <span style={{ fontSize: 11, color: ctx.tokens.textMuted, fontWeight: 400 }}>{M_NODE_DESCRIPTIONS[nodeType]}</span>
        </button>
      ))}
      {ctx.catalogApiBase ? (
        <CatalogPaletteSection
          groups={ctx.catalogGroups}
          loading={ctx.catalogLoading}
          readOnly={ctx.readOnly}
          onAddRule={ctx.addCatalogRule}
          onDragStart={(event, item) => ctx.handlePaletteDragStart(event, "condition", item)}
        />
      ) : null}
    </div>
  );
}

export function MPublishButton({ ctx, asDropdown }: { ctx: MEditorContext; asDropdown?: boolean }): React.JSX.Element {
  return (
    <button
      type="button"
      style={asDropdown ? { ...MKebabDropdownItemStyle, display: "flex", alignItems: "center", gap: 5, visibility: ctx.isViewingNonActive ? "hidden" : undefined } : { ...MActionButtonStyle(true), display: ctx.isViewingNonActive ? "none" : "inline-flex", alignItems: "center", gap: 5, flex: "1 1 auto", minWidth: 80 }}
      onClick={() => { ctx.handlePublishClick(); if (asDropdown) setTimeout(() => ctx.setKebabOpen(false), 0); }}
      disabled={!ctx.canPublish}
      title={!ctx.onPublish ? "No publish handler configured." : ctx.validationErrors.length > 0 ? "Fix validation errors before publishing." : "Publish"}
      aria-disabled={!ctx.canPublish}
    >
      <MToolbarIcon path="M7.646 1.146a.5.5 0 0 1 .708 0l3 3a.5.5 0 0 1-.708.708L8.5 2.707V11.5a.5.5 0 0 1-1 0V2.707L5.354 4.854a.5.5 0 1 1-.708-.708l3-3zM1 13.5a.5.5 0 0 1 .5-.5h13a.5.5 0 0 1 0 1h-13a.5.5 0 0 1-.5-.5z" />
      Publish
    </button>
  );
}

export function MImportButton({ ctx, asDropdown }: { ctx: MEditorContext; asDropdown?: boolean }): React.JSX.Element {
  return (
    <button
      type="button"
      style={asDropdown ? { ...MKebabDropdownItemStyle, display: "flex", alignItems: "center", gap: 5, visibility: ctx.isViewingNonActive ? "hidden" : undefined } : { ...MActionButtonStyle(false), display: ctx.isViewingNonActive ? "none" : "inline-flex", alignItems: "center", gap: 5, flex: "1 1 auto", minWidth: 64 }}
      disabled={ctx.effectiveReadOnly}
      onClick={() => { ctx.handleImportClick(); if (asDropdown) setTimeout(() => ctx.setKebabOpen(false), 0); }}
      title="Import"
    >
      <MToolbarIcon path={["M.5 9.9a.5.5 0 0 1 .5.5v2.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2.5a.5.5 0 0 1 1 0v2.5a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2v-2.5a.5.5 0 0 1 .5-.5z", "M7.646 11.854a.5.5 0 0 0 .708 0l3-3a.5.5 0 0 0-.708-.708L8.5 10.293V1.5a.5.5 0 0 0-1 0v8.793L5.354 8.146a.5.5 0 1 0-.708.708l3 3z"]} />
      Import
    </button>
  );
}

export function MExportButton({ ctx, asDropdown }: { ctx: MEditorContext; asDropdown?: boolean }): React.JSX.Element {
  return (
    <button
      type="button"
      style={asDropdown ? { ...MKebabDropdownItemStyle, display: "flex", alignItems: "center", gap: 5 } : { ...MActionButtonStyle(false), display: "inline-flex", alignItems: "center", gap: 5, flex: "1 1 auto", minWidth: 64 }}
      onClick={() => { ctx.handleExportClick(); if (asDropdown) setTimeout(() => ctx.setKebabOpen(false), 0); }}
      title="Export"
    >
      <MToolbarIcon path={["M.5 9.9a.5.5 0 0 1 .5.5v2.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2.5a.5.5 0 0 1 1 0v2.5a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2v-2.5a.5.5 0 0 1 .5-.5z", "M7.646 1.146a.5.5 0 0 1 .708 0l3 3a.5.5 0 0 1-.708.708L8.5 2.707V11.5a.5.5 0 0 1-1 0V2.707L5.354 4.854a.5.5 0 1 1-.708-.708l3-3z"]} />
      Export
    </button>
  );
}

export function MActionsPanel({ ctx }: { ctx: MEditorContext }): React.JSX.Element {
  return (
    <div data-testid="rule-flow-sidebar-actions" style={{ display: "flex", flexDirection: "column", gap: 8 }} ref={ctx.toolbarRef}>
      {ctx.currentValidation.issues.length > 0 ? (
        <div style={MValidationSummaryStyle(ctx.validationErrors.length > 0)}>
          <strong>{ctx.validationErrors.length > 0 ? "Publish blocked" : "Publish warnings"}</strong>
          <span>{ctx.validationErrors.length} error(s) / {ctx.validationWarnings.length} warning(s)</span>
          {ctx.validationErrors.length > 0 ? (
            <ul style={{ margin: "6px 0 0", padding: "0 0 0 16px", fontSize: 12, lineHeight: 1.5 }}>
              {ctx.validationErrors.slice(0, 20).map((issue, idx) => (
                <li key={idx} style={{ marginBottom: 2 }}>
                  <code style={{ fontSize: 11, fontWeight: 600 }}>{issue.code}</code>
                  {issue.nodeId ? <span style={{ color: "var(--mu-text-muted)" }}> [{issue.nodeId}]</span> : null}
                  {" "}{issue.message}
                </li>
              ))}
              {ctx.validationErrors.length > 20 ? <li>...and {ctx.validationErrors.length - 20} more</li> : null}
            </ul>
          ) : null}
        </div>
      ) : null}
      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "var(--mu-space-xs)" }}>
        {/* History group */}
        <div data-testid="toolbar-group-history" style={{ display: "flex", alignItems: "center", gap: "var(--mu-space-xs)" }}>
          <button type="button" onClick={() => ctx.toggleGroup("history")}
            style={MToolbarGroupToggleStyle(ctx.tokens)}
            title={ctx.isGroupCollapsed("history") ? "Expand History" : "Collapse History"}>
            {ctx.isGroupCollapsed("history") ? "History \u25B8" : "History \u25BE"}
          </button>
          {!ctx.isGroupCollapsed("history") ? (
            <>
              <button type="button" style={{ ...MActionButtonStyle(false), display: "inline-flex", alignItems: "center", gap: 5, flex: "1 1 auto", minWidth: 64 }} onClick={() => { ctx.flushPendingCommit(); ctx.history.undo(); }} disabled={ctx.effectiveReadOnly || !ctx.history.canUndo} title="Undo (Ctrl+Z)">
                <MToolbarIcon path="M7.5 4H3V0L0 3l3 3V3h4.5A3.5 3.5 0 0 1 11 6.5 3.5 3.5 0 0 1 7.5 10H4v1.5h3.5A5 5 0 0 0 12.5 6.5 5 5 0 0 0 7.5 2V4z" />
                Undo
              </button>
              <button type="button" style={{ ...MActionButtonStyle(false), display: "inline-flex", alignItems: "center", gap: 5, flex: "1 1 auto", minWidth: 64 }} onClick={() => { ctx.flushPendingCommit(); ctx.history.redo(); }} disabled={ctx.effectiveReadOnly || !ctx.history.canRedo} title="Redo (Ctrl+Shift+Z)">
                <MToolbarIcon path="M8.5 4h4.5v3l3-3-3-3v3H8.5A5 5 0 0 0 3.5 6.5 5 5 0 0 0 8.5 11H12V9.5H8.5A3.5 3.5 0 0 1 5 6.5 3.5 3.5 0 0 1 8.5 3V4z" />
                Redo
              </button>
            </>
          ) : null}
        </div>

        {/* Divider */}
        <div style={{ width: 1, height: 24, background: ctx.tokens.sidebarBorder, margin: "0 var(--mu-space-sm)", flexShrink: 0 }} />

        {/* Canvas group */}
        <div data-testid="toolbar-group-canvas" style={{ display: "flex", alignItems: "center", gap: "var(--mu-space-xs)" }}>
          <button type="button" onClick={() => ctx.toggleGroup("canvas")}
            style={MToolbarGroupToggleStyle(ctx.tokens)}
            title={ctx.isGroupCollapsed("canvas") ? "Expand Canvas" : "Collapse Canvas"}>
            {ctx.isGroupCollapsed("canvas") ? "Canvas \u25B8" : "Canvas \u25BE"}
          </button>
          {!ctx.isGroupCollapsed("canvas") ? (
            <>
              <button type="button" style={{ ...MActionButtonStyle(false), display: "inline-flex", alignItems: "center", gap: 5, flex: "1 1 auto", minWidth: 96 }} onClick={ctx.applyAutoLayout} disabled={ctx.effectiveReadOnly} title="Auto Layout">
                <MToolbarIcon path="M1 2.5A1.5 1.5 0 0 1 2.5 1h3A1.5 1.5 0 0 1 7 2.5v3A1.5 1.5 0 0 1 5.5 7h-3A1.5 1.5 0 0 1 1 5.5v-3zm8 0A1.5 1.5 0 0 1 10.5 1h3A1.5 1.5 0 0 1 15 2.5v3A1.5 1.5 0 0 1 13.5 7h-3A1.5 1.5 0 0 1 9 5.5v-3zm-8 8A1.5 1.5 0 0 1 2.5 9h3A1.5 1.5 0 0 1 7 10.5v3A1.5 1.5 0 0 1 5.5 15h-3A1.5 1.5 0 0 1 1 13.5v-3zm8 0A1.5 1.5 0 0 1 10.5 9h3A1.5 1.5 0 0 1 15 10.5v3A1.5 1.5 0 0 1 13.5 15h-3A1.5 1.5 0 0 1 9 13.5v-3z" />
                Auto Layout
              </button>
              <button type="button" style={{ ...MActionButtonStyle(false), display: ctx.isViewingNonActive ? "none" : "inline-flex", alignItems: "center", gap: 5, flex: "1 1 auto", minWidth: 80 }} onClick={ctx.handleValidateClick} disabled={ctx.effectiveReadOnly} title="Validate">
                <MToolbarIcon path="M13.854 3.646a.5.5 0 0 1 0 .708l-7 7a.5.5 0 0 1-.708 0l-3.5-3.5a.5.5 0 1 1 .708-.708L6.5 10.293l6.646-6.647a.5.5 0 0 1 .708 0z" />
                Validate
              </button>
              <button type="button" style={{ ...MActionButtonStyle(false), display: "inline-flex", alignItems: "center", gap: 5, flex: "1 1 auto", minWidth: 72 }} onClick={ctx.handleDryRunOpen} disabled={!ctx.apiBaseUrl || !ctx.workflowCode} title="Dry Run">
                <MToolbarIcon path="M11.5 2H9V.5a.5.5 0 0 0-1 0V2H5.5A2.5 2.5 0 0 0 3 4.5v7A2.5 2.5 0 0 0 5.5 14h5A2.5 2.5 0 0 0 13 11.5v-7A2.5 2.5 0 0 0 11.5 2zM8 11a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm0-1a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />
                Dry Run
              </button>
            </>
          ) : null}
        </div>

        {/* Divider */}
        <div style={{ width: 1, height: 24, background: ctx.tokens.sidebarBorder, margin: "0 var(--mu-space-sm)", flexShrink: 0 }} />

        {/* Workflow group — kebab overflow when narrow */}
        {ctx.toolbarOverflow ? (
          <div style={{ position: "relative" }} ref={ctx.kebabContainerRef}>
            <button type="button" onClick={() => ctx.setKebabOpen(prev => !prev)}
              style={{ ...MActionButtonStyle(false), minWidth: 32, padding: "6px 8px", fontSize: 16 }}
              title="More actions" aria-label="More actions">
              &#x22EE;
            </button>
            {ctx.kebabOpen ? (
              <div style={{ position: "absolute", top: "100%", right: 0, marginTop: 4, background: ctx.tokens.overlayBg, border: ctx.tokens.overlayBorder, borderRadius: 10, boxShadow: ctx.tokens.overlayShadow, padding: "4px 0", minWidth: 140, zIndex: 10 }}>
                <MPublishButton ctx={ctx} asDropdown />
                <MImportButton ctx={ctx} asDropdown />
                <MExportButton ctx={ctx} asDropdown />
              </div>
            ) : null}
          </div>
        ) : (
          <div data-testid="toolbar-group-workflow" style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <button type="button" onClick={() => ctx.toggleGroup("workflow")}
              style={MToolbarGroupToggleStyle(ctx.tokens)}
              title={ctx.isGroupCollapsed("workflow") ? "Expand Workflow" : "Collapse Workflow"}>
              {ctx.isGroupCollapsed("workflow") ? "Workflow \u25B8" : "Workflow \u25BE"}
            </button>
            {!ctx.isGroupCollapsed("workflow") ? (
              <>
                <MPublishButton ctx={ctx} />
                <MImportButton ctx={ctx} />
                <MExportButton ctx={ctx} />
              </>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

export function MInspectorPanel({ ctx }: { ctx: MEditorContext }): React.JSX.Element {
  return (
    <div data-testid="rule-flow-sidebar-inspector" style={{ ...MSidebarSectionBodyStyle, ...MSidebarInspectorPanelStyle, ...MSidebarInspectorPanelLayoutStyle(ctx.isCompactLayout) }}>
      {ctx.selectedNode ? (
        <MRuleFlowInspector
          selectedNode={{ id: ctx.selectedNode.id, data: ctx.selectedNode.data }}
          selectedExpression={ctx.selectedExpression}
          contractLoadState={ctx.contractLoadState}
          selectedDecisionTable={ctx.selectedDecisionTable}
          decisionTableLoadState={ctx.decisionTableLoadState}
          readOnly={ctx.effectiveReadOnly}
          apiBaseUrl={ctx.apiBaseUrl}
          inspectorTab={ctx.inspectorTab}
          flowOptions={ctx.flowOptions}
          decisionTableOptions={ctx.decisionTableOptions}
          setInspectorTab={ctx.setInspectorTab}
          onSelectNodeByRuleCode={(ruleCode) => {
            const match = ctx.nodesRef.current.find((node) => node.data.ruleCode === ruleCode);
            if (match) {
              ctx.selectNodeById(match.id);
            }
          }}
          onUpdateLabel={(value) => ctx.updateSelectedNode((node) => ({ ...node, data: { ...node.data, label: value } }))}
          onUpdateRuleCode={(value) =>
            ctx.updateSelectedNode((node) => ({ ...node, data: { ...node.data, ruleCode: value, contractRef: MInferContractReference(node.data.nodeType, value, node.data.contractRef) } }))
          }
          onUpdateDescription={(value) => ctx.updateSelectedNode((node) => ({ ...node, data: { ...node.data, description: value } }))}
          onUpdateContractRef={(value) => ctx.updateSelectedNode((node) => ({ ...node, data: { ...node.data, contractRef: value, requestContract: undefined, responseContract: undefined } }))}
          onUpdateDecisionTableCode={(value) =>
            ctx.updateSelectedNode((node) => ({
              ...node,
              data: {
                ...node.data,
                ruleCode: value,
                requestContract: undefined,
                responseContract: undefined,
                contractRef: value.trim()
                  ? {
                      sourceType: "decision-table",
                      sourceCode: value.trim(),
                      label: ctx.decisionTableOptions.find((item) => item.code === value.trim())?.label ?? value.trim()
                    }
                  : node.data.contractRef
              }
            }))
          }
          onUpdateConditionConfig={(value) => ctx.updateSelectedNode((node) => ({ ...node, data: { ...node.data, conditionConfig: value } }))}
          onUpdateTargetFlowCode={(value) =>
            ctx.updateSelectedNode((node) => ({
              ...node,
              data: {
                ...node.data,
                contractRef: value.trim()
                  ? {
                      sourceType: "flow",
                      sourceCode: value.trim(),
                      label: value.trim()
                    }
                  : node.data.contractRef,
                subFlowConfig: { ...MEnsureSubFlowConfig(node.data.subFlowConfig), targetFlowCode: value }
              }
            }))
          }
          onUpdateLiquidOutput={(value) => ctx.updateSelectedNode((node) => ({ ...node, data: { ...node.data, liquidConfig: { ...MEnsureLiquidConfig(node.data.liquidConfig), outputFormat: value } } }))}
          onUpdateExpressionLanguage={(value) => ctx.updateSelectedNode((node) => ({ ...node, data: { ...node.data, expression: { ...MEnsureExpression(node.data), language: value } } }))}
          onUpdateExpressionBody={(value) => ctx.updateSelectedNode((node) => ({ ...node, data: { ...node.data, expression: { ...MEnsureExpression(node.data), body: value } } }))}
          onInsertExpressionToken={(value) => {
            if (ctx.expressionInsertRef.current) {
              ctx.expressionInsertRef.current.insert(value);
            } else {
              ctx.updateSelectedNode((node) => ({ ...node, data: { ...node.data, expression: { ...MEnsureExpression(node.data), body: `${MEnsureExpression(node.data).body}${MEnsureExpression(node.data).body.trim() ? " " : ""}${value}` } } }));
            }
          }}
          onChangeInputContract={(fields) =>
            ctx.updateSelectedNode((node) => ({
              ...node,
              data: {
                ...node.data,
                contractOverride: {
                  ...node.data.contractOverride,
                  requestFields: fields
                }
              }
            }))
          }
          onChangeEffectiveMappings={(rows) =>
            ctx.updateSelectedNode((node) => ({
              ...node,
              data: {
                ...node.data,
                inputMappings: node.data.nodeType === "action"
                  ? rows.map((row) => ({
                      id: row.id,
                      sourcePath: row.sourcePath,
                      targetPath: row.targetField ?? row.targetPath,
                      transform: row.transform,
                      language: row.language
                    }))
                  : node.data.inputMappings,
                subFlowConfig: node.data.nodeType === "sub-flow"
                  ? {
                      ...MEnsureSubFlowConfig(node.data.subFlowConfig),
                      inputMappings: rows.map((row) => ({
                        id: row.id,
                        sourcePath: row.sourcePath,
                        targetPath: row.targetField ?? row.targetPath,
                        transform: row.transform,
                        language: row.language
                      }))
                    }
                  : node.data.subFlowConfig,
                contractLayer: node.data.contractLayer
              }
            }))
          }
          onChangeOutputContract={(fields) =>
            ctx.updateSelectedNode((node) => ({
              ...node,
              data: {
                ...node.data,
                contractOverride: {
                  ...node.data.contractOverride,
                  responseFields: fields.filter((field) => !field.isResultPayload)
                }
              }
            }), "immediate")
          }
          onDeleteNode={ctx.deleteSelectedNode}
          connectorCatalog={ctx.connectorCatalog}
          onUpdateConnectorConfig={(config) =>
            ctx.updateSelectedNode((node) => ({
              ...node,
              data: { ...node.data, connectorConfig: config }
            }))
          }
          onSetInsertRef={(ref) => { ctx.expressionInsertRef.current = ref; }}
          shadowRoot={ctx.editorRoot instanceof ShadowRoot ? ctx.editorRoot : undefined}
          showSectionHeader={false}
        />
      ) : (
        <MRuleFlowEdgeInspector
          selectedEdge={ctx.selectedEdge}
          readOnly={ctx.readOnly}
          onUpdateEdgeType={(edgeType) =>
            ctx.updateSelectedEdge((edge) => ({
              ...edge,
              label: edgeType,
              data: {
                ...(edge.data ?? {}),
                edgeType
              }
            }))
          }
          onDeleteEdge={ctx.deleteSelectedEdge}
        />
      )}
    </div>
  );
}

export function MEditorSidebarSection({ ctx, section, title, description, content }: { ctx: MEditorContext; section: MSidebarSection; title: string; description: string; content: React.JSX.Element }): React.JSX.Element {
    const isOpen = ctx.openSection === section;
    return (
      <section
        key={section}
        data-sidebar-section={section}
        data-sidebar-open={isOpen ? "true" : "false"}
        style={{
          ...MSidebarSectionStyle(isOpen),
          border: isOpen ? ctx.tokens.sidebarOpenBorder : ctx.tokens.sidebarBorder,
          background: isOpen ? ctx.tokens.sidebarOpenBg : ctx.tokens.sidebarBg,
          boxShadow: isOpen ? ctx.tokens.sidebarOpenShadow : "none"
        }}
      >
        <button
          type="button"
          style={{ ...MSidebarSectionHeaderStyle(isOpen), color: ctx.tokens.sidebarHeaderColor }}
          onClick={() => ctx.setOpenSection((current) => current === section ? null : section)}
          aria-expanded={isOpen}
        >
          <span style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0, textAlign: "left" }}>
            <strong>{title}</strong>
            <span style={{ fontSize: 12, color: ctx.tokens.textMuted, fontWeight: 500 }}>{description}</span>
          </span>
          <span style={{ ...MSidebarChevronStyle(isOpen), background: ctx.tokens.chevronBg, color: ctx.tokens.chevronColor }}>▾</span>
        </button>
        {isOpen ? (
          <div style={MSidebarSectionContentStyle}>
            {content}
          </div>
        ) : null}
      </section>
    );
  }
