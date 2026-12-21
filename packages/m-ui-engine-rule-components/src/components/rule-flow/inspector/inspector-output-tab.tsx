/** Output-contract tab. */
import React from "react";
import type { MContractValidationIssue, MRuleFlowContractField, MRuleFlowContractSchema, MRuleFlowNodeType } from "../../../models.js";
import { MExpressionEditor, mCreateFeelAutocomplete } from "../expression-editor/index.js";
import { MEmptyStateBox, MTypeBadge } from "../inspector-ui-utils.js";
import { MFlattenContractFields } from "../rule-flow-helpers.js";
import { MCollapsibleSection, MFieldTable, MIssueList } from "./inspector-shared.js";
import { MActionButtonStyle, MInlinePathButtonStyle, MInputStyle, MOutputCardListStyle, MOutputCardRowStyle, MOutputCardStyle, MOutputTypeSelectStyle, MSectionTitleStyle } from "./inspector-styles.js";
import type { Extension } from "@codemirror/state";

export function MOutputContractTab({
  nodeType,
  contract,
  upstreamScope,
  issues,
  readOnly,
  onInsert,
  onChange
}: {
  nodeType: MRuleFlowNodeType;
  contract?: MRuleFlowContractSchema;
  upstreamScope?: MRuleFlowContractSchema;
  issues: MContractValidationIssue[];
  readOnly: boolean;
  onInsert: (path: string) => void;
  onChange: (fields: MRuleFlowContractField[]) => void;
}): React.JSX.Element {
  // End node special case — Final Scope (unchanged)
  if (nodeType === "end") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--mu-space-sm)" }}>
        <div style={MSectionTitleStyle}>
          <strong>Final Scope</strong>
          <span>Everything guaranteed to be available when the flow reaches this end node.</span>
        </div>
        <MFieldTable fields={MFlattenContractFields(upstreamScope?.fields ?? [])} readOnly={readOnly} onInsert={onInsert} />
      </div>
    );
  }

  const editable = nodeType === "condition" || nodeType === "action";
  const allFields = MFlattenContractFields(contract?.fields ?? []);
  const customFields = allFields.filter(f => !f.isResultPayload);
  const autoFields = allFields.filter(f => f.isResultPayload);
  const isCondition = nodeType === "condition";
  const isAction = nodeType === "action";
  const showValueExpression = isCondition || isAction;

  function updateFieldAt(index: number, updater: (field: MRuleFlowContractField) => MRuleFlowContractField): void {
    // Map index back to allFields: custom fields come first in the onChange array
    const updatedAll = allFields.map((field) => {
      if (!field.isResultPayload) {
        const customIdx = customFields.indexOf(field);
        if (customIdx === index) return updater(field);
      }
      return field;
    });
    onChange(updatedAll);
  }

  function removeFieldAt(index: number): void {
    const fieldToRemove = customFields[index];
    onChange(allFields.filter((f) => f !== fieldToRemove));
  }

  function addField(): void {
    const nextPath = `custom.${customFields.length + 1}`;
    onChange([
      ...allFields,
      {
        path: nextPath,
        label: nextPath,
        dataType: "string",
        required: false
      }
    ]);
  }

  // Build upstream autocomplete extensions for inline FEEL editors
  const upstreamAutocompleteExts: Extension[] = (() => {
    const exts: Extension[] = [];
    if (upstreamScope) exts.push(mCreateFeelAutocomplete(MFlattenContractFields(upstreamScope.fields)));
    return exts;
  })();

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* ── Section 1: Custom Output Fields ── */}
      <MCollapsibleSection
        title="Custom Output Fields"
        count={customFields.length}
        defaultExpanded={true}
        headerRight={!readOnly && editable ? (
          <button type="button" style={MActionButtonStyle(false)} onClick={addField}>Add Field</button>
        ) : undefined}
      >
        {customFields.length === 0 ? (
          <MEmptyStateBox
            message="No custom output fields defined."
            actionHint={editable && !readOnly ? "Add a field to compute values for downstream nodes." : undefined}
            onAction={editable && !readOnly ? addField : undefined}
          />
        ) : (
          <div style={MOutputCardListStyle}>
                {customFields.map((field, index) => (
                  <div key={`output-custom-${index}`} style={MOutputCardStyle}>
                    {/* Row 1: Path + delete */}
                    <div style={MOutputCardRowStyle}>
                      {editable ? (
                        <input
                          style={{ ...MInputStyle, flex: "1 1 0%", minWidth: 0 }}
                          value={field.path}
                          disabled={readOnly}
                          placeholder="field.path"
                          title="Dotted path where this value is stored in the FactBag"
                          onChange={(event) => updateFieldAt(index, (current) => ({ ...current, path: event.target.value, label: event.target.value }))}
                        />
                      ) : (
                        <button type="button" style={{ ...MInlinePathButtonStyle, flex: "1 1 0%", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }} onClick={() => onInsert(field.path)} disabled={readOnly}>{field.path}</button>
                      )}
                      {editable && !readOnly ? (
                        <button
                          type="button"
                          style={{ ...MInlinePathButtonStyle, color: "var(--mu-color-error-text)", flexShrink: 0, fontSize: "var(--mu-text-xs)" }}
                          onClick={() => removeFieldAt(index)}
                          title="Remove this field"
                        >
                          delete
                        </button>
                      ) : null}
                    </div>
                    {/* Row 2: Type + Expression */}
                    <div style={MOutputCardRowStyle}>
                      {editable && !readOnly ? (
                        <select
                          style={MOutputTypeSelectStyle}
                          value={field.dataType}
                          title="Data type of the output value"
                          onChange={(event) => updateFieldAt(index, (current) => ({ ...current, dataType: event.target.value }))}
                        >
                          {["string", "number", "boolean", "object", "array"].map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                      ) : <MTypeBadge dataType={field.dataType} />}
                      {showValueExpression ? (
                        <div style={{ flex: "1 1 0%", minWidth: 0 }}>
                          {editable ? (
                            <MExpressionEditor
                              value={field.valueExpression ?? ""}
                              language="feel"
                              readOnly={readOnly}
                              singleLine={true}
                              placeholderText="e.g. command.details.length"
                              onChange={(val) => updateFieldAt(index, (current) => ({
                                ...current,
                                valueExpression: val,
                                runtimeWritten: val.trim().length > 0
                              }))}
                              extensions={upstreamAutocompleteExts}
                              root={undefined}
                            />
                          ) : (
                            <span style={{ fontFamily: "var(--mu-font-mono)", fontSize: "var(--mu-text-xs)" }}>{field.valueExpression ?? "\u2014"}</span>
                          )}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))}
          </div>
        )}
      </MCollapsibleSection>

      {/* ── Section 2: Auto-Generated Results (collapsed by default) ── */}
      {autoFields.length > 0 ? (
        <MCollapsibleSection title="Auto-Generated Results" count={autoFields.length} defaultExpanded={false}>
          <div style={{ display: "flex", flexDirection: "column", gap: 2, padding: "4px 0" }}>
            {autoFields.map((field, index) => (
              <div key={`output-auto-${index}`} style={{ display: "flex", alignItems: "center", gap: 6, padding: "3px 8px", fontSize: 12 }}>
                <button type="button" style={{ ...MInlinePathButtonStyle, flex: 1, textAlign: "left" }} onClick={() => onInsert(field.path)} disabled={readOnly}>{field.path}</button>
                <MTypeBadge dataType={field.dataType} />
              </div>
            ))}
          </div>
        </MCollapsibleSection>
      ) : null}

      {issues.length ? <MIssueList issues={issues.filter((issue) => issue.severity !== "info")} /> : null}
    </div>
  );
}
