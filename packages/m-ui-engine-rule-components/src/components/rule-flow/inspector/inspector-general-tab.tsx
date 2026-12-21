/** General/basic-info tab: label, contract source, condition/connector/decision-table config. */
import React from "react";
import type { MDecisionTableModel, MRuleFlowConditionConfig, MRuleFlowConnectorConfig, MRuleFlowContractReference, MRuleFlowLiquidConfig } from "../../../models.js";
import type { MConnectorMetadata } from "../../../services/connector-service.js";
import { MDefaultContractSourceType, MEnsureLiquidConfig, MEnsureSubFlowConfig } from "../rule-flow-helpers.js";
import { MInfoCardStyle, MInfoIcon } from "./inspector-shared.js";
import { MContractGridStyle, MDependencyChipButtonStyle, MDependencyChipStyle, MExpressionHintStyle, MInputStyle, MLabelStyle, MMetadataCardStyle, MSectionTitleStyle, MTextareaStyle } from "./inspector-styles.js";
import type { MRuleFlowInspectorProps } from "./inspector-types.js";

const M_CONTRACT_SOURCE_DESCRIPTIONS: Record<string, string> = {
  "rule": "Schema loaded from the registered rule code",
  "flow": "Uses the flow's input schema",
  "decision-table": "Schema from the linked decision table",
  "api": "Schema fetched from external API endpoint",
  "inline": "Schema defined manually in this node"
};

export function MGeneralTab(props: MRuleFlowInspectorProps): React.JSX.Element {
  const { selectedNode, readOnly, flowOptions, decisionTableOptions, selectedDecisionTable, decisionTableLoadState } = props;
  if (!selectedNode) {
    return <></>;
  }

  const dependsOn = selectedNode.data.dependsOn ?? [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--mu-space-sm)" }}>
      <label style={MLabelStyle}>
        Label
        <input style={MInputStyle} value={selectedNode.data.label} disabled={readOnly} onChange={(event) => props.onUpdateLabel(event.target.value)} />
      </label>
      <label style={MLabelStyle}>
        Rule Code
        <input style={MInputStyle} value={selectedNode.data.ruleCode ?? ""} disabled={readOnly} onChange={(event) => props.onUpdateRuleCode(event.target.value)} />
      </label>
      <label style={MLabelStyle}>
        Description
        <textarea style={MTextareaStyle} value={String(selectedNode.data.description ?? "")} disabled={readOnly} placeholder="Describe what this node does for documentation purposes" onChange={(event) => props.onUpdateDescription(event.target.value)} />
      </label>
      <div style={MContractGridStyle}>
        <label style={MLabelStyle}>
          <span>Contract Source<MInfoIcon tooltip="Determines where this node's input/output schema comes from" /></span>
          <select
            style={MInputStyle}
            value={selectedNode.data.contractRef?.sourceType ?? MDefaultContractSourceType(selectedNode.data.nodeType)}
            disabled={readOnly}
            onChange={(event) =>
              props.onUpdateContractRef({
                sourceType: event.target.value as MRuleFlowContractReference["sourceType"],
                sourceCode: selectedNode.data.contractRef?.sourceCode ?? selectedNode.data.ruleCode ?? "",
                label: selectedNode.data.contractRef?.label
              })
            }
          >
            <option value="rule">rule</option>
            <option value="flow">flow</option>
            <option value="decision-table">decision-table</option>
            <option value="api">api</option>
            <option value="inline">inline</option>
          </select>
          <span style={{ fontSize: 11, color: "var(--mu-text-muted)", fontStyle: "italic", marginTop: 2, lineHeight: 1.4 }}>
            {M_CONTRACT_SOURCE_DESCRIPTIONS[selectedNode.data.contractRef?.sourceType ?? MDefaultContractSourceType(selectedNode.data.nodeType)] ?? ""}
          </span>
        </label>
        <label style={MLabelStyle}>
          <span>Contract Code<MInfoIcon tooltip="The unique identifier used to look up the contract" /></span>
          <input
            style={MInputStyle}
            value={selectedNode.data.contractRef?.sourceCode ?? ""}
            disabled={readOnly}
            onChange={(event) =>
              props.onUpdateContractRef({
                sourceType: selectedNode.data.contractRef?.sourceType ?? MDefaultContractSourceType(selectedNode.data.nodeType),
                sourceCode: event.target.value,
                label: selectedNode.data.contractRef?.label
              })
            }
          />
        </label>
      </div>
      <div style={MInfoCardStyle}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <span style={{ marginRight: 4 }}>&#x1F4CB;</span>
          <strong>Order:</strong>&nbsp;{selectedNode.data.order ?? "n/a"}
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ marginRight: 4 }}>&#x1F517;</span>
          <strong>Depends On:</strong>
          {dependsOn.length === 0 ? <span>none</span> : dependsOn.map((item) => (
            <button key={item} type="button" data-testid={`depends-chip-${item}`} style={MDependencyChipButtonStyle} onClick={() => props.onSelectNodeByRuleCode(item)}>
              {item}
            </button>
          ))}
        </div>
      </div>
      {selectedNode.data.nodeType === "condition" ? (
        <MConditionConfigEditor readOnly={readOnly} value={selectedNode.data.conditionConfig} onChange={props.onUpdateConditionConfig} />
      ) : null}
      {selectedNode.data.nodeType === "decision-table" ? (
        <>
          <label style={MLabelStyle}>
            Decision Table
            <select
              style={MInputStyle}
              value={selectedNode.data.contractRef?.sourceCode ?? ""}
              disabled={readOnly}
              onChange={(event) => props.onUpdateDecisionTableCode(event.target.value)}
            >
              <option value="">Select decision table</option>
              {decisionTableOptions.map((table) => (
                <option key={table.code} value={table.code}>{table.label}</option>
              ))}
            </select>
          </label>
          <MDecisionTableOverviewCard table={selectedDecisionTable} loadState={decisionTableLoadState} />
        </>
      ) : null}
      {selectedNode.data.nodeType === "sub-flow" ? (
        <label style={MLabelStyle}>
          Target Flow Code
          <select style={MInputStyle} value={MEnsureSubFlowConfig(selectedNode.data.subFlowConfig).targetFlowCode ?? ""} disabled={readOnly} onChange={(event) => props.onUpdateTargetFlowCode(event.target.value)}>
            <option value="">Select target flow</option>
            {flowOptions.map((flow) => (
              <option key={flow.code} value={flow.code}>{flow.label}</option>
            ))}
          </select>
        </label>
      ) : null}
      {selectedNode.data.nodeType === "liquid" ? (
        <label style={MLabelStyle}>
          Liquid Output
          <select style={MInputStyle} value={MEnsureLiquidConfig(selectedNode.data.liquidConfig).outputFormat ?? "json"} disabled={readOnly} onChange={(event) => props.onUpdateLiquidOutput(event.target.value as NonNullable<MRuleFlowLiquidConfig["outputFormat"]>)}>
            <option value="json">json</option>
            <option value="object">object</option>
            <option value="text">text</option>
          </select>
        </label>
      ) : null}
      {selectedNode.data.nodeType === "connector" ? (
        <MConnectorConfigEditor
          config={{
            connectorType: selectedNode.data.connectorConfig?.connectorType ?? "",
            connectorConfig: selectedNode.data.connectorConfig?.connectorConfig ?? (
              // If connectorConfig is a flat object with url/method/body (runtime format),
              // use it directly as the nested config
              selectedNode.data.connectorConfig && ("url" in selectedNode.data.connectorConfig || "method" in selectedNode.data.connectorConfig)
                ? selectedNode.data.connectorConfig as Record<string, unknown>
                : {}
            ),
            credentialId: selectedNode.data.connectorConfig?.credentialId
          }}
          catalog={props.connectorCatalog ?? []}
          readOnly={readOnly}
          onChange={props.onUpdateConnectorConfig}
        />
      ) : null}
    </div>
  );
}

function MConditionConfigEditor({
  readOnly,
  value,
  onChange
}: {
  readOnly: boolean;
  value?: MRuleFlowConditionConfig;
  onChange: (value: MRuleFlowConditionConfig) => void;
}): React.JSX.Element {
  const normalized = {
    successLabel: value?.successLabel ?? "Valid",
    failureLabel: value?.failureLabel ?? "Rejected",
    failureMessage: value?.failureMessage ?? ""
  };

  return (
    <div style={{ display: "grid", gap: "var(--mu-space-sm)" }}>
      <label style={MLabelStyle}>
        <span>Success Label<MInfoIcon tooltip="Shown on output edges when this condition evaluates to true" /></span>
        <input style={MInputStyle} value={normalized.successLabel} disabled={readOnly} onChange={(event) => onChange({ ...normalized, successLabel: event.target.value })} />
      </label>
      <label style={MLabelStyle}>
        <span>Failure Label<MInfoIcon tooltip="Shown on output edges when this condition evaluates to false" /></span>
        <input style={MInputStyle} value={normalized.failureLabel} disabled={readOnly} onChange={(event) => onChange({ ...normalized, failureLabel: event.target.value })} />
      </label>
      <label style={MLabelStyle}>
        Failure Message
        <textarea style={MTextareaStyle} value={normalized.failureMessage} disabled={readOnly} onChange={(event) => onChange({ ...normalized, failureMessage: event.target.value })} />
      </label>
    </div>
  );
}

function MConnectorConfigEditor({
  config,
  catalog,
  readOnly,
  onChange
}: {
  config: MRuleFlowConnectorConfig;
  catalog: MConnectorMetadata[];
  readOnly: boolean;
  onChange?: (config: MRuleFlowConnectorConfig) => void;
}): React.JSX.Element {
  const selectedMeta = catalog.find((item) => item.connectorType === config.connectorType);
  const requiresCredentials = selectedMeta?.requiresCredentials || (selectedMeta?.credentialFields && selectedMeta.credentialFields.length > 0);

  function update(partial: Partial<MRuleFlowConnectorConfig>): void {
    onChange?.({ ...config, ...partial });
  }

  return (
    <div style={{ display: "grid", gap: "var(--mu-space-sm)" }}>
      <label style={MLabelStyle}>
        Connector Type
        <select
          style={MInputStyle}
          value={config.connectorType ?? ""}
          disabled={readOnly}
          onChange={(event) => update({ connectorType: event.target.value, connectorConfig: {}, credentialId: undefined })}
        >
          <option value="">Select connector type</option>
          {catalog.map((item) => (
            <option key={item.connectorType} value={item.connectorType}>
              {item.displayName} {item.category ? `(${item.category})` : ""}
            </option>
          ))}
        </select>
      </label>
      {config.connectorType ? (
        <>
          {selectedMeta?.description ? (
            <div style={MExpressionHintStyle}>
              <span>{selectedMeta.description}</span>
            </div>
          ) : null}
          <label style={MLabelStyle}>
            Config JSON
            <textarea
              style={{ ...MTextareaStyle, fontFamily: "var(--mu-font-mono)", fontSize: 13 }}
              value={JSON.stringify(config.connectorConfig ?? {}, null, 2)}
              disabled={readOnly}
              onChange={(event) => {
                try {
                  const parsed = JSON.parse(event.target.value) as Record<string, unknown>;
                  update({ connectorConfig: parsed });
                } catch {
                  // Allow intermediate invalid JSON while typing
                }
              }}
            />
          </label>
          {selectedMeta?.configSchema ? (
            <div style={MExpressionHintStyle}>
              <strong>Config Schema</strong>
              <pre style={{ margin: 0, whiteSpace: "pre-wrap", wordBreak: "break-word", fontFamily: "var(--mu-font-mono)", fontSize: 11 }}>
                {JSON.stringify(selectedMeta.configSchema, null, 2)}
              </pre>
            </div>
          ) : null}
        </>
      ) : null}
      {requiresCredentials ? (
        <label style={MLabelStyle}>
          Credential ID
          <input
            style={MInputStyle}
            value={config.credentialId ?? ""}
            disabled={readOnly}
            placeholder="Enter credential identifier"
            onChange={(event) => update({ credentialId: event.target.value })}
          />
        </label>
      ) : null}
    </div>
  );
}

function MDecisionTableOverviewCard({
  table,
  loadState
}: {
  table?: MDecisionTableModel | null;
  loadState?: { status: "idle" | "loading" | "ready" | "error"; message?: string };
}): React.JSX.Element {
  return (
    <div style={MMetadataCardStyle} data-testid="decision-table-overview">
      <div style={MSectionTitleStyle}>
        <strong>Decision Table Schema</strong>
        <span>
          {loadState?.status === "loading"
            ? "Loading decision table columns..."
            : loadState?.status === "error"
              ? loadState.message
              : "Input and output columns drive node contracts and FEEL cell authoring."}
        </span>
      </div>
      {table ? (
        <>
          <div><strong>{table.name}</strong> · v{table.version} · hit policy {table.hitPolicy}</div>
          {table.description ? <div>{table.description}</div> : null}
          <div style={{ display: "grid", gap: 8 }}>
            <div>
              <strong>Input Columns</strong>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                {table.inputColumns.map((column) => (
                  <span key={column.id} style={MDependencyChipStyle}>
                    {column.label} ({column.dataType})
                  </span>
                ))}
              </div>
            </div>
            <div>
              <strong>Output Columns</strong>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                {table.outputColumns.map((column) => (
                  <span key={column.id} style={MDependencyChipStyle}>
                    {column.label} ({column.dataType})
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div style={MExpressionHintStyle}>
            <strong>FEEL cell hints</strong>
            <span>Input columns become the effective input contract for this node. Output columns are emitted downstream after the table evaluates.</span>
            <span>Use FEEL row expressions against the input column names exactly as defined here.</span>
          </div>
        </>
      ) : loadState?.status === "idle" ? (
        <span>Select a decision table to preview its column schema.</span>
      ) : null}
    </div>
  );
}
