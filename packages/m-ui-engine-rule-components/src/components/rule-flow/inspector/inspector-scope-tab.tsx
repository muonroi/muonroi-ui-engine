/** Input-scope and effective-input tabs. */
import React, { useState } from "react";
import type { MEffectiveInputMapping, MRuleFlowContractField, MRuleFlowContractSchema, MRuleFlowNodeType } from "../../../models.js";
import { MEmptyStateBox, MTreeNode, MTypeBadge } from "../inspector-ui-utils.js";
import { MFlattenContractFields, type MInspectorTab } from "../rule-flow-helpers.js";
import { MFieldTable, MStatusBadge } from "./inspector-shared.js";
import { MActionButtonStyle, MExpressionHintStyle, MInlinePathButtonStyle, MInputStyle, MSectionTitleStyle, MTableCellStyle, MTableHeaderStyle, MTableShellStyle, MTableStyle } from "./inspector-styles.js";
import type { MContractLoadState } from "./inspector-types.js";

export function MScopeTable({
  title,
  subtitle,
  contract,
  loadState,
  readOnly,
  onInsert,
  groupBySource
}: {
  title: string;
  subtitle: string;
  contract?: MRuleFlowContractSchema;
  loadState: MContractLoadState;
  readOnly: boolean;
  onInsert: (path: string) => void;
  groupBySource?: boolean;
}): React.JSX.Element {
  const [viewMode, setViewMode] = useState<"tree" | "table">("tree");
  const [allExpanded, setAllExpanded] = useState(true);

  const rootFields = contract?.fields ?? [];
  const flatFields = MFlattenContractFields(rootFields);
  const hasFields = rootFields.length > 0;

  // Group root-level fields by source (for tree mode)
  const treeGroups = new Map<string, MRuleFlowContractField[]>();
  for (const field of rootFields) {
    const key = groupBySource
      ? field.sourceNodeLabel ?? (field.sourceKind === "flow-input" ? "Flow Input" : "Current Scope")
      : "All Fields";
    const bucket = treeGroups.get(key) ?? [];
    bucket.push(field);
    treeGroups.set(key, bucket);
  }

  // Group flat fields by source (for table mode)
  const flatGroups = new Map<string, MRuleFlowContractField[]>();
  for (const field of flatFields) {
    const key = groupBySource
      ? field.sourceNodeLabel ?? (field.sourceKind === "flow-input" ? "Flow Input" : "Current Scope")
      : "All Fields";
    const bucket = flatGroups.get(key) ?? [];
    bucket.push(field);
    flatGroups.set(key, bucket);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--mu-space-sm)" }}>
      {/* Header row with title + view toggle */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={MSectionTitleStyle}>
          <strong>{title}</strong>
          <span>{loadState.status === "loading" ? "Loading contract..." : subtitle}</span>
        </div>
        {hasFields ? (
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
            {/* Expand/Collapse All — only in tree mode */}
            {viewMode === "tree" ? (
              <button
                type="button"
                onClick={() => setAllExpanded(!allExpanded)}
                style={{
                  border: "1px solid var(--mu-border-subtle)",
                  background: "transparent",
                  borderRadius: 6,
                  padding: "3px 8px",
                  fontSize: 11,
                  color: "var(--mu-text-muted)",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {allExpanded ? "Collapse All" : "Expand All"}
              </button>
            ) : null}
            {/* View mode pill tabs */}
            <div style={{ display: "flex", borderRadius: 6, overflow: "hidden", border: "1px solid var(--mu-border-subtle)" }}>
              <button
                type="button"
                onClick={() => setViewMode("tree")}
                style={{
                  border: "none",
                  padding: "3px 10px",
                  fontSize: 11,
                  cursor: "pointer",
                  fontWeight: 600,
                  backgroundColor: viewMode === "tree" ? "var(--mu-color-interactive)" : "transparent",
                  color: viewMode === "tree" ? "var(--mu-text-on-accent)" : "var(--mu-text-muted)",
                }}
              >
                Schema Tree
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                style={{
                  border: "none",
                  borderLeft: "1px solid var(--mu-border-subtle)",
                  padding: "3px 10px",
                  fontSize: 11,
                  cursor: "pointer",
                  fontWeight: 600,
                  backgroundColor: viewMode === "table" ? "var(--mu-color-interactive)" : "transparent",
                  color: viewMode === "table" ? "var(--mu-text-on-accent)" : "var(--mu-text-muted)",
                }}
              >
                Flat Table
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Content */}
      {!hasFields ? (
        loadState.status === "loading"
          ? <MEmptyStateBox icon="\u231B" message="Fetching contract metadata..." />
          : <MEmptyStateBox message="No scope metadata available for this node." />
      ) : viewMode === "tree" ? (
        /* Tree view */
        <div
          key={allExpanded ? "expanded" : "collapsed"}
          style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 420, overflow: "auto" }}
        >
          {[...treeGroups.entries()].map(([groupName, groupFields]) => (
            <div key={groupName} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              {groupBySource ? <div style={{ fontSize: 12, fontWeight: 700, color: "var(--mu-text-secondary)", padding: "4px 8px" }}>{groupName}</div> : null}
              {groupFields.map((field) => (
                <MTreeNode
                  key={field.path}
                  field={field}
                  depth={0}
                  readOnly={readOnly}
                  onInsert={onInsert}
                  defaultExpanded={allExpanded}
                />
              ))}
            </div>
          ))}
        </div>
      ) : (
        /* Flat table view */
        [...flatGroups.entries()].map(([groupName, groupFields]) => (
          <div key={groupName} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {groupBySource ? <div style={{ fontSize: 12, fontWeight: 700, color: "var(--mu-text-secondary)" }}>{groupName}</div> : null}
            <MFieldTable fields={groupFields} readOnly={readOnly} onInsert={onInsert} />
          </div>
        ))
      )}
    </div>
  );
}

export function MEffectiveInputTab({
  nodeType,
  readOnly,
  upstreamFields,
  targetFields,
  rows,
  onInsert,
  onChangeTargetFields,
  onChange,
  setInspectorTab,
  hasExpression
}: {
  nodeType: MRuleFlowNodeType;
  readOnly: boolean;
  upstreamFields: MRuleFlowContractField[];
  targetFields: MRuleFlowContractField[];
  rows: MEffectiveInputMapping[];
  onInsert: (path: string) => void;
  onChangeTargetFields: (fields: MRuleFlowContractField[]) => void;
  onChange: (rows: MEffectiveInputMapping[]) => void;
  setInspectorTab: (tab: MInspectorTab) => void;
  hasExpression?: boolean;
}): React.JSX.Element {
  const manualEdit = nodeType === "action" || nodeType === "sub-flow";
  const contractEditable = nodeType === "action";

  function updateRow(id: string, updater: (row: MEffectiveInputMapping) => MEffectiveInputMapping): void {
    onChange(rows.map((row) => (row.id === id ? updater(row) : row)));
  }

  function addTargetField(): void {
    const nextPath = `input.${targetFields.length + 1}`;
    onChangeTargetFields([
      ...targetFields,
      {
        path: nextPath,
        label: nextPath,
        dataType: "string",
        required: false
      }
    ]);
  }

  function updateTargetField(path: string, updater: (field: MRuleFlowContractField) => MRuleFlowContractField): void {
    const currentField = targetFields.find((field) => field.path === path);
    if (!currentField) {
      return;
    }
    const nextField = updater(currentField);
    onChangeTargetFields(targetFields.map((field) => (field.path === path ? nextField : field)));
    onChange(rows.map((row) => (
      (row.targetField ?? row.targetPath) === path
        ? {
            ...row,
            targetField: nextField.path,
            targetPath: nextField.path,
            targetDataType: nextField.dataType,
            required: nextField.required
          }
        : row
    )));
  }

  function removeTargetField(path: string): void {
    onChangeTargetFields(targetFields.filter((field) => field.path !== path));
    onChange(rows.filter((row) => (row.targetField ?? row.targetPath) !== path));
  }

  // Context-aware empty states
  if (rows.length === 0) {
    // Code-first nodes (action with no expression)
    if (nodeType === "action" && !hasExpression) {
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--mu-space-sm)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--mu-space-sm)", alignItems: "center" }}>
            <div style={MSectionTitleStyle}>
              <strong>Data Flow</strong>
              <span>Where this node gets its data from upstream nodes</span>
            </div>
            {!readOnly && contractEditable ? (
              <button type="button" style={MActionButtonStyle(false)} onClick={addTargetField}>Add Input Slot</button>
            ) : null}
          </div>
          <MEmptyStateBox
            icon="info"
            message="This node uses code-first logic — no expression-based mapping needed. Input/output contracts come from the registered rule code."
          />
        </div>
      );
    }
    // FEEL/expression nodes with no expression body
    if ((nodeType === "condition" || nodeType === "liquid") && !hasExpression) {
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--mu-space-sm)" }}>
          <div style={MSectionTitleStyle}>
            <strong>Data Flow</strong>
            <span>Where this node gets its data from upstream nodes</span>
          </div>
          <MEmptyStateBox
            icon="edit"
            message="Write a FEEL expression in the Logic tab to see data flow here."
            actionHint="Go to Logic tab"
            onAction={() => setInspectorTab("logic")}
          />
        </div>
      );
    }
    // Has expression but no mappings resolved
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--mu-space-sm)" }}>
        <div style={MSectionTitleStyle}>
          <strong>Data Flow</strong>
          <span>Where this node gets its data from upstream nodes</span>
        </div>
        <MEmptyStateBox
          icon="warning"
          message="Expression references fields not found in upstream scope. Check field names in the Logic tab."
          actionHint="Go to Logic tab"
          onAction={() => setInspectorTab("logic")}
        />
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--mu-space-sm)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--mu-space-sm)", alignItems: "center" }}>
        <div style={MSectionTitleStyle}>
          <strong>Data Flow</strong>
          <span>Where this node gets its data from upstream nodes</span>
        </div>
        {!readOnly && contractEditable ? (
          <button type="button" style={MActionButtonStyle(false)} onClick={addTargetField}>Add Input Slot</button>
        ) : null}
      </div>
      <div style={MTableShellStyle}>
        <table style={MTableStyle}>
          <thead>
            <tr>
              <th style={MTableHeaderStyle}>Source</th>
              <th style={MTableHeaderStyle}>Target</th>
              <th style={MTableHeaderStyle}>Type</th>
              <th style={MTableHeaderStyle}>Status</th>
              <th style={MTableHeaderStyle}>Transform</th>
              {contractEditable ? <th style={MTableHeaderStyle}>Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td style={MTableCellStyle}>
                  {manualEdit ? (
                    <input list="upstream-scope-fields" style={MInputStyle} value={row.sourcePath} disabled={readOnly} onChange={(event) => updateRow(row.id, (current) => ({ ...current, sourcePath: event.target.value }))} />
                  ) : (
                    <button type="button" style={MInlinePathButtonStyle} onClick={() => onInsert(row.sourcePath)} disabled={readOnly || !row.sourcePath}>{row.sourcePath || "unmapped"}</button>
                  )}
                </td>
                <td style={MTableCellStyle}>
                  {contractEditable ? (
                    <input
                      style={MInputStyle}
                      value={row.targetField ?? row.targetPath}
                      disabled={readOnly}
                      onChange={(event) =>
                        updateTargetField(row.targetField ?? row.targetPath, (current) => ({
                          ...current,
                          path: event.target.value,
                          label: event.target.value
                        }))
                      }
                    />
                  ) : row.targetField ?? row.targetPath}
                </td>
                <td style={MTableCellStyle}>
                  {contractEditable ? (
                    <input
                      style={MInputStyle}
                      value={row.targetDataType ?? "string"}
                      disabled={readOnly}
                      onChange={(event) =>
                        updateTargetField(row.targetField ?? row.targetPath, (current) => ({
                          ...current,
                          dataType: event.target.value
                        }))
                      }
                    />
                  ) : <MTypeBadge dataType={`${row.sourceDataType ?? "unknown"} \u2192 ${row.targetDataType ?? "unknown"}`} />}
                </td>
                <td style={MTableCellStyle}>
                  <MStatusBadge status={row.status} />
                  {row.required ? <span style={{ fontSize: 10, color: "var(--mu-color-error)", marginLeft: 4, fontWeight: 600 }}>required</span> : null}
                </td>
                <td style={MTableCellStyle}>
                  {manualEdit ? (
                    <input style={MInputStyle} value={row.transform ?? row.transformSuggestion ?? ""} disabled={readOnly} onChange={(event) => updateRow(row.id, (current) => ({ ...current, transform: event.target.value }))} />
                  ) : (
                    row.transformSuggestion ?? row.transform ?? "\u2014"
                  )}
                </td>
                {contractEditable ? (
                  <td style={MTableCellStyle}>
                    <button type="button" style={MInlinePathButtonStyle} disabled={readOnly} onClick={() => removeTargetField(row.targetField ?? row.targetPath)}>
                      Remove
                    </button>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <datalist id="upstream-scope-fields">
        {upstreamFields.map((field) => <option key={field.path} value={field.path} />)}
      </datalist>
      {targetFields.length ? (
        <div style={MExpressionHintStyle}>
          <strong title="Fields this node declares it needs — must be provided by upstream nodes or flow input">Required input slots</strong>
          <span>{targetFields.filter((field) => field.required).map((field) => field.path).join(", ") || "No required fields declared."}</span>
        </div>
      ) : null}
    </div>
  );
}
