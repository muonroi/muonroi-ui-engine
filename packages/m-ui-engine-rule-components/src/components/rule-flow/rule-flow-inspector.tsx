/**
 * Rule-flow inspector shell: tab chrome + dispatch to per-tab modules under
 * ./inspector/ (general, expression, scope/effective-input, output), with
 * shared styles/types re-exported for existing importers.
 */
import React from "react";
import { MAvailableInspectorTabs, MFlattenContractFields, MInspectorTabTitle, M_NODE_TITLES } from "./rule-flow-helpers.js";
import { MGeneralTab } from "./inspector/inspector-general-tab.js";
import { MExpressionTab } from "./inspector/inspector-expression-tab.js";
import { MEffectiveInputTab, MScopeTable } from "./inspector/inspector-scope-tab.js";
import { MOutputContractTab } from "./inspector/inspector-output-tab.js";
import { MIssueList } from "./inspector/inspector-shared.js";
import {
  MDeleteButtonStyle,
  MErrorBannerStyle,
  MInspectorShellStyle,
  MInspectorTabButtonStyle,
  MInspectorTabsStyle,
  MSectionTitleStyle
} from "./inspector/inspector-styles.js";
import type { MRuleFlowInspectorProps } from "./inspector/inspector-types.js";

export type { MContractLoadState, MRuleFlowInspectorProps } from "./inspector/inspector-types.js";
export * from "./inspector/inspector-styles.js";

export function MRuleFlowInspector(props: MRuleFlowInspectorProps): React.JSX.Element {
  const { selectedNode, contractLoadState, readOnly, inspectorTab, setInspectorTab, showSectionHeader = true } = props;
  const layer = selectedNode?.data.contractLayer;

  return (
    <div style={MInspectorShellStyle}>
      {showSectionHeader ? (
        <div style={MSectionTitleStyle}>
          <strong>Inspector</strong>
          <span>{selectedNode ? `Editing ${M_NODE_TITLES[selectedNode.data.nodeType]}` : "Select a node to edit it."}</span>
        </div>
      ) : null}

      {selectedNode ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--mu-space-sm)", minHeight: 0 }}>
          <div role="tablist" aria-label="Node inspector sections" style={MInspectorTabsStyle}>
            {MAvailableInspectorTabs(selectedNode.data.nodeType).map((tab) => (
              <button
                key={tab}
                role="tab"
                aria-selected={tab === inspectorTab}
                type="button"
                style={MInspectorTabButtonStyle(tab === inspectorTab)}
                onClick={() => setInspectorTab(tab)}
              >
                {MInspectorTabTitle(tab)}
              </button>
            ))}
          </div>

          {inspectorTab === "basic-info" ? <MGeneralTab {...props} /> : null}
          {inspectorTab === "input-data" ? (
            <MScopeTable
              title="Input Scope"
              subtitle={layer?.upstreamScope?.title ?? "Everything available before this node executes."}
              contract={layer?.upstreamScope}
              loadState={contractLoadState}
              readOnly={readOnly}
              onInsert={props.onInsertExpressionToken}
              groupBySource
            />
          ) : null}
          {inspectorTab === "data-mapping" ? (
            <MEffectiveInputTab
              nodeType={selectedNode.data.nodeType}
              readOnly={readOnly}
              upstreamFields={MFlattenContractFields(layer?.upstreamScope?.fields ?? [])}
              targetFields={layer?.effectiveInput?.fields ?? []}
              rows={layer?.effectiveInput?.mappings ?? []}
              onInsert={props.onInsertExpressionToken}
              onChangeTargetFields={props.onChangeInputContract}
              onChange={props.onChangeEffectiveMappings}
              setInspectorTab={setInspectorTab}
              hasExpression={!!props.selectedExpression?.body?.trim()}
            />
          ) : null}
          {inspectorTab === "output-data" ? (
            <MOutputContractTab
              nodeType={selectedNode.data.nodeType}
              contract={layer?.outputContract}
              upstreamScope={layer?.upstreamScope}
              issues={layer?.validationIssues ?? []}
              readOnly={readOnly}
              onInsert={props.onInsertExpressionToken}
              onChange={props.onChangeOutputContract}
            />
          ) : null}
          {inspectorTab === "logic" ? (
            <MExpressionTab
              nodeType={selectedNode.data.nodeType}
              expression={props.selectedExpression}
              upstreamScope={layer?.upstreamScope}
              outputContract={layer?.outputContract}
              liquidOutput={selectedNode.data.liquidConfig?.outputFormat}
              readOnly={readOnly}
              apiBaseUrl={props.apiBaseUrl}
              onChangeLanguage={props.onUpdateExpressionLanguage}
              onChangeBody={props.onUpdateExpressionBody}
              onInsertRef={props.onSetInsertRef}
              shadowRoot={props.shadowRoot}
            />
          ) : null}

          {layer?.validationIssues?.length ? <MIssueList issues={layer.validationIssues} /> : null}
          {contractLoadState.status === "error" ? <div style={MErrorBannerStyle}>{contractLoadState.message}</div> : null}

          {!readOnly ? (
            <button type="button" style={MDeleteButtonStyle} onClick={props.onDeleteNode}>
              Delete Node
            </button>
          ) : null}
        </div>
      ) : (
        <div style={{ color: "var(--mu-text-muted)", fontSize: 13, lineHeight: 1.5 }}>
          Use the palette to add a node, then inspect available input scope, effective mappings, and output contract before publishing.
        </div>
      )}
    </div>
  );
}
