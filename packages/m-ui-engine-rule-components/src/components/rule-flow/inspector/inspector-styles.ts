/** Inline style tokens shared by the inspector shell and its tabs. */
import React from "react";

export const MSectionTitleStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--mu-space-xs)",
  fontSize: "var(--mu-text-sm)",
  color: "var(--mu-text-muted)"
};

export const MInspectorShellStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--mu-space-sm)",
  padding: "var(--mu-space-md)",
  width: "100%",
  minWidth: 0,
  borderRadius: 18,
  background: "var(--mu-surface-sidebar)",
  border: "1px solid var(--mu-border-subtle)"
};

export const MInspectorTabsStyle: React.CSSProperties = {
  display: "flex",
  flexWrap: "nowrap",
  overflowX: "auto",
  gap: 0,
  paddingBottom: 0,
  borderBottom: "1px solid var(--mu-border-subtle)",
  marginBottom: "var(--mu-space-xs)",
};

export const MLabelStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--mu-space-xs)",
  fontSize: "var(--mu-text-sm)",
  fontWeight: "var(--mu-font-medium)",
  color: "var(--mu-text-label)"
};

export const MInputStyle: React.CSSProperties = {
  borderRadius: 8,
  border: "1px solid var(--mu-border-input)",
  padding: "var(--mu-space-xs) var(--mu-space-sm)",
  fontSize: "var(--mu-text-xs)",
  width: "100%"
};

export const MTextareaStyle: React.CSSProperties = {
  ...MInputStyle,
  minHeight: 116,
  resize: "vertical"
};

export const MTableShellStyle: React.CSSProperties = {
  borderRadius: 12,
  border: "1px solid var(--mu-border-subtle)",
  overflow: "hidden",
  overflowY: "auto",
  flex: "1 1 auto",
  minHeight: 120,
  maxHeight: "50vh",
  minWidth: 0,
  background: "var(--mu-surface-base)"
};

export const MTableStyle: React.CSSProperties = {
  width: "100%",
  tableLayout: "fixed",
  borderCollapse: "collapse",
  fontSize: 12
};

export const MTableHeaderStyle: React.CSSProperties = {
  position: "sticky",
  top: 0,
  background: "var(--mu-surface-raised)",
  textAlign: "left",
  padding: "var(--mu-space-xs) var(--mu-space-xs)",
  fontSize: "var(--mu-text-xs)",
  color: "var(--mu-text-secondary)",
  borderBottom: "1px solid var(--mu-border-subtle)",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap"
};

export const MTableCellStyle: React.CSSProperties = {
  padding: "8px 6px",
  fontSize: 12,
  color: "var(--mu-text-primary)",
  borderBottom: "1px solid var(--mu-border-subtle)",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  verticalAlign: "middle"
};

export const MInlinePathButtonStyle: React.CSSProperties = {
  border: "none",
  background: "transparent",
  color: "var(--mu-color-interactive)",
  padding: 0,
  cursor: "pointer",
  fontFamily: "inherit",
  fontSize: 12,
  textAlign: "left"
};

export const MContractGridStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  gap: "var(--mu-space-sm)"
};

/* ── Output card layout: stacked form pattern for narrow inspector ── */

export const MOutputCardListStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--mu-space-xs)",
  overflowY: "auto",
  maxHeight: "50vh",
  minHeight: 80
};

export const MOutputCardStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--mu-space-xs)",
  padding: "var(--mu-space-sm)",
  borderRadius: 10,
  border: "1px solid var(--mu-border-subtle)",
  background: "var(--mu-surface-base)"
};

export const MOutputCardRowStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "var(--mu-space-xs)",
  minWidth: 0
};

export const MOutputTypeSelectStyle: React.CSSProperties = {
  fontSize: "var(--mu-text-xs)",
  padding: "2px 4px",
  borderRadius: 6,
  border: "1px solid var(--mu-border-input)",
  background: "var(--mu-surface-raised)",
  cursor: "pointer",
  flexShrink: 0
};

export const MDeleteButtonStyle: React.CSSProperties = {
  borderRadius: 12,
  border: "1px solid var(--mu-color-error-border)",
  background: "var(--mu-color-error-bg)",
  color: "var(--mu-color-error-text)",
  padding: "12px 14px",
  fontWeight: 600
};

export const MExpressionHintStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
  padding: 12,
  borderRadius: 14,
  background: "var(--mu-surface-raised)",
  color: "var(--mu-text-secondary)",
  fontSize: 12,
  lineHeight: 1.5
};

export const MErrorBannerStyle: React.CSSProperties = {
  borderRadius: 12,
  border: "1px solid var(--mu-color-error-border)",
  background: "var(--mu-color-error-bg)",
  color: "var(--mu-color-error-text)",
  padding: "10px 12px",
  fontSize: 12
};

export const MWarningBannerStyle: React.CSSProperties = {
  borderRadius: 12,
  border: "1px solid var(--mu-color-warning-border)",
  background: "var(--mu-color-warning-bg)",
  color: "var(--mu-color-warning-text)",
  padding: "10px 12px",
  fontSize: 12
};

export const MMetadataCardStyle: React.CSSProperties = {
  borderRadius: 14,
  border: "1px solid var(--mu-border-subtle)",
  background: "var(--mu-surface-base)",
  padding: 12,
  display: "flex",
  flexDirection: "column",
  gap: 8,
  fontSize: 12,
  color: "var(--mu-text-label)"
};

export const MDependencyChipStyle: React.CSSProperties = {
  borderRadius: 999,
  padding: "4px 8px",
  background: "var(--mu-color-interactive-subtle)",
  color: "var(--mu-text-primary)",
  fontSize: 11,
  fontWeight: 600
};

export const MDependencyChipButtonStyle: React.CSSProperties = {
  ...MDependencyChipStyle,
  border: "none",
  cursor: "pointer"
};

export function MActionButtonStyle(primary: boolean): React.CSSProperties {
  return {
    borderRadius: 12,
    border: primary ? "1px solid var(--mu-color-interactive-border)" : "1px solid var(--mu-border-input)",
    background: primary ? "var(--mu-color-interactive-subtle)" : "var(--mu-surface-raised)",
    color: "var(--mu-text-primary)",
    padding: "10px 12px",
    fontWeight: 600,
    minHeight: 44  // RESP-04: minimum 44px touch target (WCAG 2.5.5)
  };
}

export function MInspectorTabButtonStyle(active: boolean): React.CSSProperties {
  return {
    borderRadius: 0,
    border: "none",
    borderBottom: active ? "2px solid var(--mu-color-interactive)" : "2px solid transparent",
    background: "transparent",
    color: active ? "var(--mu-color-interactive)" : "var(--mu-text-muted)",
    fontWeight: active ? 600 : 400,
    fontSize: "var(--mu-text-sm)",
    padding: "var(--mu-space-xs) var(--mu-space-sm)",
    cursor: "pointer",
    whiteSpace: "nowrap",
    transition: "border-color 0.15s, color 0.15s",
    outline: "none",
    minHeight: 44  // RESP-04: minimum 44px touch target (WCAG 2.5.5)
  };
}
