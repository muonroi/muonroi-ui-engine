/** Expression tab: FEEL/Liquid editor with live preview. */
import React, { useRef } from "react";
import type { MRuleFlowContractField, MRuleFlowContractSchema, MRuleFlowExpressionLanguage, MRuleFlowLiquidConfig, MRuleFlowNodeType } from "../../../models.js";
import { MExpressionEditor, MFeelFunctionBrowser, mCreateFeelAutocomplete, mCreateFeelLinter } from "../expression-editor/index.js";
import { MFlattenContractFields } from "../rule-flow-helpers.js";
import { MExpressionHintStyle, MInputStyle, MLabelStyle, MSectionTitleStyle, MTableCellStyle, MTableHeaderStyle, MTableShellStyle, MTableStyle } from "./inspector-styles.js";
import type { Extension } from "@codemirror/state";

export function MExpressionTab({
  nodeType,
  expression,
  upstreamScope,
  outputContract,
  liquidOutput,
  readOnly,
  apiBaseUrl,
  onChangeLanguage,
  onChangeBody,
  onInsertRef,
  shadowRoot
}: {
  nodeType: MRuleFlowNodeType;
  expression: { language: MRuleFlowExpressionLanguage; body: string };
  upstreamScope?: MRuleFlowContractSchema;
  outputContract?: MRuleFlowContractSchema;
  liquidOutput?: NonNullable<MRuleFlowLiquidConfig["outputFormat"]>;
  readOnly: boolean;
  apiBaseUrl?: string;
  onChangeLanguage: (value: MRuleFlowExpressionLanguage) => void;
  onChangeBody: (value: string) => void;
  onInsertRef?: (ref: { insert: (text: string) => void }) => void;
  shadowRoot?: ShadowRoot;
}): React.JSX.Element {
  const insertRef = useRef<{ insert: (text: string) => void } | null>(null);
  const preview = (nodeType === "liquid" || expression.language === "liquid")
    ? MRenderLiquidPreview(expression.body, upstreamScope?.fields ?? [], liquidOutput ?? "json")
    : "";

  // Action and connector nodes use per-field value expressions (outputFields[].valueExpression)
  // instead of a single expression body. Show a read-only summary and direct users to Output Data tab.
  const outputFields = MFlattenContractFields(outputContract?.fields ?? []);
  const fieldsWithExpressions = outputFields.filter((field) => field.valueExpression?.trim());
  const hasPerFieldExpressions = fieldsWithExpressions.length > 0;
  const isPerFieldLogicNode = nodeType === "action" || nodeType === "connector";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--mu-space-sm)" }}>
      {isPerFieldLogicNode && (hasPerFieldExpressions || !expression.body.trim()) ? (
        <>
          <div style={MSectionTitleStyle}>
            <strong>Per-Field Value Expressions</strong>
            <span>
              {hasPerFieldExpressions
                ? "This node computes output fields using individual FEEL expressions. Edit them in the Output Data tab."
                : "No value expressions configured yet. Add output fields with expressions in the Output Data tab."}
            </span>
          </div>
          {hasPerFieldExpressions ? (
            <div style={MTableShellStyle}>
              <table style={MTableStyle}>
                <thead>
                  <tr>
                    <th style={MTableHeaderStyle}>Output Field</th>
                    <th style={MTableHeaderStyle}>Type</th>
                    <th style={MTableHeaderStyle}>Expression</th>
                  </tr>
                </thead>
                <tbody>
                  {fieldsWithExpressions.map((field) => (
                    <tr key={field.path}>
                      <td style={MTableCellStyle}>{field.path}</td>
                      <td style={MTableCellStyle}>{field.dataType}</td>
                      <td style={{ ...MTableCellStyle, fontFamily: "var(--mu-font-mono)", fontSize: 12 }}>{field.valueExpression}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <div style={MExpressionHintStyle}>
            <strong>Tip</strong>
            <span>Switch to the <strong>Output Data</strong> tab to add or edit value expressions for each output field.</span>
          </div>
        </>
      ) : (
        <>
          <label style={MLabelStyle}>
            Expression Language
            <select style={MInputStyle} value={expression.language} disabled={readOnly} onChange={(event) => onChangeLanguage(event.target.value as MRuleFlowExpressionLanguage)}>
              <option value="feel">FEEL</option>
              <option value="javascript">JavaScript</option>
              <option value="scriban">Scriban</option>
              <option value="liquid">Liquid</option>
              <option value="plain-text">Plain Text</option>
            </select>
          </label>
          {(() => {
            const flatFields = MFlattenContractFields(upstreamScope?.fields ?? []);
            const extraExtensions: Extension[] = [];
            if (expression.language === "feel") {
              extraExtensions.push(mCreateFeelAutocomplete(flatFields));
              extraExtensions.push(mCreateFeelLinter(flatFields));
            }
            return (
              <>
                <div style={MLabelStyle}>
                  {expression.language === "liquid" ? "Liquid Template" : "Expression"}
                  <MExpressionEditor
                    value={expression.body}
                    language={expression.language}
                    readOnly={readOnly}
                    onChange={onChangeBody}
                    onInsertToken={(ref) => { insertRef.current = ref; onInsertRef?.(ref); }}
                    extensions={extraExtensions}
                    minHeight={180}
                    root={shadowRoot}
                  />
                </div>
                <MFeelFunctionBrowser
                  visible={expression.language === "feel"}
                  onInsert={(template) => insertRef.current?.insert(template)}
                />
              </>
            );
          })()}
          <div style={MExpressionHintStyle}>
            <strong>Authoring hints</strong>
            <span>Type '.' after a field name or press Ctrl+Space for autocomplete. Click any field in Input Scope to insert at cursor.</span>
            {apiBaseUrl ? <span>Contract API: {apiBaseUrl}</span> : null}
          </div>
          {(nodeType === "liquid" || expression.language === "liquid") ? (
            <div style={MExpressionHintStyle}>
              <strong>Liquid Preview</strong>
              <pre style={MPreviewStyle}>{preview || "Preview is empty."}</pre>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

const MPreviewStyle: React.CSSProperties = {
  margin: 0,
  whiteSpace: "pre-wrap",
  wordBreak: "break-word",
  fontFamily: "var(--mu-font-mono)",
  fontSize: 12
};

function MRenderLiquidPreview(template: string, fields: MRuleFlowContractField[], outputFormat: NonNullable<MRuleFlowLiquidConfig["outputFormat"]>): string {
  const flattened = MFlattenContractFields(fields);
  const sampleMap = new Map(flattened.map((field) => [field.path, field.example ?? `<${field.path}>`]));
  const rendered = template.replace(/\{\{\s*([a-zA-Z_][a-zA-Z0-9_.]*)\s*\}\}/g, (_match, path: string) => String(sampleMap.get(path) ?? `<${path}>`));
  if (outputFormat === "object" || outputFormat === "json") {
    return rendered;
  }

  return rendered;
}
