/** Props and load-state types for the rule-flow inspector. */
import type { MContractValidationIssue, MDecisionTableModel, MEffectiveInputMapping, MRuleFlowConditionConfig, MRuleFlowConnectorConfig, MRuleFlowContractField, MRuleFlowContractReference, MRuleFlowContractSchema, MRuleFlowExpressionLanguage, MRuleFlowLiquidConfig, MRuleFlowNodeType, MRuleFlowSubFlowConfig } from "../../../models.js";
import type { MConnectorMetadata } from "../../../services/connector-service.js";
import type { MInspectorTab } from "../rule-flow-helpers.js";

export type MContractLoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; title?: string }
  | { status: "error"; message: string };

export interface MRuleFlowInspectorProps {
  selectedNode: {
    id: string;
    data: {
      label: string;
      ruleCode?: string;
      nodeType: MRuleFlowNodeType;
      description?: string;
      contractRef?: MRuleFlowContractReference;
      conditionConfig?: MRuleFlowConditionConfig;
      subFlowConfig?: MRuleFlowSubFlowConfig;
      liquidConfig?: MRuleFlowLiquidConfig;
      connectorConfig?: MRuleFlowConnectorConfig;
      dependsOn?: string[];
      order?: number;
      contractLayer?: {
        upstreamScope?: MRuleFlowContractSchema;
        effectiveInput?: {
          fields: MRuleFlowContractField[];
          mappings: MEffectiveInputMapping[];
        };
        outputContract?: MRuleFlowContractSchema;
        validationIssues?: MContractValidationIssue[];
      };
    };
  } | null;
  selectedExpression: { language: MRuleFlowExpressionLanguage; body: string };
  contractLoadState: MContractLoadState;
  selectedDecisionTable?: MDecisionTableModel | null;
  decisionTableLoadState?: { status: "idle" | "loading" | "ready" | "error"; message?: string };
  readOnly: boolean;
  apiBaseUrl?: string;
  inspectorTab: MInspectorTab;
  flowOptions: Array<{ code: string; label: string }>;
  decisionTableOptions: Array<{ code: string; label: string }>;
  setInspectorTab: (tab: MInspectorTab) => void;
  onSelectNodeByRuleCode: (ruleCode: string) => void;
  onUpdateLabel: (value: string) => void;
  onUpdateRuleCode: (value: string) => void;
  onUpdateDescription: (value: string) => void;
  onUpdateContractRef: (value: MRuleFlowContractReference) => void;
  onUpdateDecisionTableCode: (value: string) => void;
  onUpdateConditionConfig: (value: MRuleFlowConditionConfig) => void;
  onUpdateTargetFlowCode: (value: string) => void;
  onUpdateLiquidOutput: (value: NonNullable<MRuleFlowLiquidConfig["outputFormat"]>) => void;
  onUpdateExpressionLanguage: (value: MRuleFlowExpressionLanguage) => void;
  onUpdateExpressionBody: (value: string) => void;
  onInsertExpressionToken: (value: string) => void;
  onChangeInputContract: (fields: MRuleFlowContractField[]) => void;
  onChangeEffectiveMappings: (rows: MEffectiveInputMapping[]) => void;
  onChangeOutputContract: (fields: MRuleFlowContractField[]) => void;
  onDeleteNode: () => void;
  showSectionHeader?: boolean;
  connectorCatalog?: MConnectorMetadata[];
  onUpdateConnectorConfig?: (config: MRuleFlowConnectorConfig) => void;
  onSetInsertRef?: (ref: { insert: (text: string) => void }) => void;
  shadowRoot?: ShadowRoot;
}

/* ── Contextual help constants ─────────────────────────────────────── */
