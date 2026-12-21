/** Public props and shared constants for MuRuleFlowEditor. */
import type { MContractValidationIssue, MRuleFlowEdgeType, MRuleFlowGraph } from "../../../models.js";

export type MVersionItem = {
  version: number;
  status: string;
  isActive: boolean;
  createdAt: string;
};

export interface MuRuleFlowEditorProps {
  graph: MRuleFlowGraph;
  onGraphChange?: (graph: MRuleFlowGraph) => void;
  readOnly?: boolean;
  theme?: "light" | "dark";
  height?: number | string;
  apiBaseUrl?: string;
  catalogApiBase?: string;
  tenantId?: string;
  workflowCode?: string;
  onPublish?: (graph: MRuleFlowGraph) => Promise<void> | void;
  licenseStatus?: "licensed" | "trial" | "unlicensed";
  showHeader?: boolean;
  version?: number | null;
  onVersionChange?: (version: number | null) => void;
  /** Shadow root reference for CodeMirror style injection inside Lit shadow DOM */
  editorRoot?: Document | ShadowRoot;
}

export type MCommitOptions = {
  pushHistory?: boolean;
  notify?: boolean;
  syncViewport?: boolean;
};

export type MSidebarSection = "palette" | "actions" | "inspector";
export type MPublishConfirmState = {
  graph: MRuleFlowGraph;
  warnings: MContractValidationIssue[];
};
export type MDecisionTableLoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready" }
  | { status: "error"; message: string };
export type MDependencyOverlayItem = {
  nodeId: string;
  label: string;
  ruleCode: string;
  order: number;
  dependsOn: string[];
  dependents: string[];
};

export const M_DRAG_NODE_TYPE_KEY = "application/muonroi-rule-flow-node-type";
export const M_DRAG_RULE_TEMPLATE_KEY = "application/muonroi-rule-flow-rule-template";
export const M_FIT_VIEW_OPTIONS = { duration: 0, padding: 0.22, minZoom: 0.18, maxZoom: 1.1 };
export const M_COMPACT_LAYOUT_BREAKPOINT = 860;
export const M_EDGE_TYPE_LABELS: Record<MRuleFlowEdgeType, string> = {
  always: "\u2192 Always",
  "on-true": "\u2713 On Pass",
  "on-false": "\u2717 On Fail",
  "on-error": "\u26A0 On Error"
};
export const M_EDGE_TYPE_HINTS: Record<MRuleFlowEdgeType, string> = {
  always: "Always continue to the next node when the source node executed.",
  "on-true": "Continue only when the source node passed.",
  "on-false": "Continue only when the source node failed without throwing.",
  "on-error": "Continue only when the source node threw an exception."
};

/* Edge chip tokens — solid filled chips with contrasting text. No border.
   Inline oklch because CSS custom properties don't resolve in Shadow DOM SVG. */
export const M_EDGE_CHIP_LIGHT: Record<MRuleFlowEdgeType, { bg: string; text: string }> = {
  always:    { bg: "oklch(82% 0.01 255)",  text: "oklch(35% 0.02 255)" },
  "on-true": { bg: "oklch(82% 0.08 150)",  text: "oklch(30% 0.10 150)" },
  "on-false":{ bg: "oklch(82% 0.08 25)",   text: "oklch(35% 0.14 25)" },
  "on-error":{ bg: "oklch(85% 0.06 75)",   text: "oklch(38% 0.12 70)" },
};
export const M_EDGE_CHIP_DARK: Record<MRuleFlowEdgeType, { bg: string; text: string }> = {
  always:    { bg: "oklch(38% 0.01 255)",  text: "oklch(82% 0.01 255)" },
  "on-true": { bg: "oklch(35% 0.06 150)",  text: "oklch(80% 0.08 150)" },
  "on-false":{ bg: "oklch(35% 0.06 25)",   text: "oklch(80% 0.08 25)" },
  "on-error":{ bg: "oklch(38% 0.05 75)",   text: "oklch(82% 0.06 70)" },
};
