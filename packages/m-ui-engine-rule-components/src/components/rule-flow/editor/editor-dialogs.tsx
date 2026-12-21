/** Publish confirmation dialog and edge inspector panel. */
import React from "react";
import type { MContractValidationIssue, MRuleFlowEdgeType } from "../../../models.js";
import { MActionButtonStyle, MWarningBannerStyle } from "../rule-flow-inspector.js";
import { MNormalizeEdgeType } from "../rule-flow-runtime.js";
import { MDeleteButtonStyle, MEdgeHintCardStyle, MInspectorInputStyle, MInspectorLabelStyle, MPublishDialogBackdropStyle, MPublishDialogStyle, MSectionTitleStyle } from "./editor-styles.js";
import { M_EDGE_TYPE_HINTS, M_EDGE_TYPE_LABELS } from "./editor-types.js";
import type { Edge } from "@xyflow/react";

export function MPublishConfirmDialog({
  warnings,
  onCancel,
  onConfirm
}: {
  warnings: MContractValidationIssue[];
  onCancel: () => void;
  onConfirm: () => void;
}): React.JSX.Element {
  return (
    <div style={MPublishDialogBackdropStyle}>
      <div role="dialog" aria-modal="true" aria-labelledby="rule-flow-publish-confirm-title" style={MPublishDialogStyle}>
        <div style={MSectionTitleStyle}>
          <strong id="rule-flow-publish-confirm-title">Confirm Publish</strong>
          <span>
            {warnings.length > 0
              ? "This flow can publish, but warnings still exist. Review them before continuing."
              : "This will hand the current validated graph to the host publish handler."}
          </span>
        </div>
        {warnings.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {warnings.map((warning, index) => (
              <div key={`${warning.code}-${warning.message}-${index}`} style={MWarningBannerStyle}>
                <strong>{warning.code}</strong> {warning.message}
              </div>
            ))}
          </div>
        ) : null}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--mu-space-sm)" }}>
          <button type="button" style={MActionButtonStyle(false)} onClick={onCancel}>
            Cancel
          </button>
          <button type="button" style={MActionButtonStyle(true)} onClick={onConfirm}>
            {warnings.length > 0 ? "Publish With Warnings" : "Confirm Publish"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function MRuleFlowEdgeInspector({
  selectedEdge,
  readOnly,
  onUpdateEdgeType,
  onDeleteEdge
}: {
  selectedEdge: Edge | null;
  readOnly: boolean;
  onUpdateEdgeType: (edgeType: MRuleFlowEdgeType) => void;
  onDeleteEdge: () => void;
}): React.JSX.Element {
  if (!selectedEdge) {
    return (
      <div style={{ color: "var(--mu-text-muted)", fontSize: 13, lineHeight: 1.5 }}>
        Select a node or edge to edit it. Use edge routing to decide whether downstream nodes run `always`, `on pass`, `on fail`, or `on error`.
      </div>
    );
  }

  const edgeType = MNormalizeEdgeType(selectedEdge.data?.edgeType);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, minHeight: 0 }}>
      <div style={MSectionTitleStyle}>
        <strong>Edge Routing</strong>
        <span>{selectedEdge.source} → {selectedEdge.target}</span>
      </div>
      <label style={MInspectorLabelStyle}>
        Edge Type
        <select
          style={MInspectorInputStyle}
          value={edgeType}
          disabled={readOnly}
          onChange={(event) => onUpdateEdgeType(MNormalizeEdgeType(event.target.value))}
        >
          {(["always", "on-true", "on-false", "on-error"] as MRuleFlowEdgeType[]).map((item) => (
            <option key={item} value={item}>{M_EDGE_TYPE_LABELS[item]}</option>
          ))}
        </select>
      </label>
      <div style={MEdgeHintCardStyle}>
        <strong>{M_EDGE_TYPE_LABELS[edgeType]}</strong>
        <span>{M_EDGE_TYPE_HINTS[edgeType]}</span>
      </div>
      {!readOnly ? (
        <button type="button" style={MDeleteButtonStyle} onClick={onDeleteEdge}>
          Delete Edge
        </button>
      ) : null}
    </div>
  );
}
