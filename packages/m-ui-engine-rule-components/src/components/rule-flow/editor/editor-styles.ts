/** Inline style factories for the editor shell, sidebar, canvas, and dialogs. */
import React from "react";
import type { MRuleFlowNodeType } from "../../../models.js";
import { M_NODE_ACCENTS } from "../rule-flow-runtime.js";
import { type MFlowThemeTokens } from "../rule-flow-theme.js";

export const MEditorShellStyle: React.CSSProperties = {
  display: "grid",
  gap: "var(--mu-space-sm)",
  minHeight: 0,
  height: "100%",
  width: "100%",
  minWidth: 0,
  overflow: "auto"
};
export const MSidebarStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--mu-space-sm)",
  padding: "var(--mu-space-md)",
  borderRadius: 22,
  border: "1px solid var(--mu-border-subtle)",
  minHeight: 0,
  overflow: "hidden"
};
export const MSidebarTopStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--mu-space-sm)"
};
export const MSidebarActionsPanelStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--mu-space-sm)",
  minHeight: 0
};
export const MSidebarInspectorPanelStyle: React.CSSProperties = {
  display: "flex",
  flex: "1 1 auto",
  minHeight: 0
};
export const MCanvasPanelStyle: React.CSSProperties = {
  position: "relative",
  minWidth: 0,
  borderRadius: 24,
  overflow: "hidden",
  border: "1px solid var(--mu-border-subtle)"
};
export const MSectionTitleStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
  fontSize: 13,
  color: "var(--mu-text-muted)"
};
/* Theme styles are now computed via MGetThemeTokens — see tokens variable. */
export const MLicenseFallbackStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 6,
  padding: 20,
  borderRadius: 18,
  border: "1px solid var(--mu-color-warning-border)",
  background: "var(--mu-color-warning-bg)",
  color: "var(--mu-color-warning-text)"
};
export const MValidationSummaryStyle = (hasErrors: boolean): React.CSSProperties => ({
  display: "flex",
  flexDirection: "column",
  gap: 4,
  padding: "10px 12px",
  borderRadius: 14,
  border: hasErrors ? "1px solid var(--mu-color-error-border)" : "1px solid var(--mu-color-warning-border)",
  background: hasErrors ? "var(--mu-color-error-bg)" : "var(--mu-color-warning-bg)",
  color: hasErrors ? "var(--mu-color-error-text)" : "var(--mu-color-warning-text)",
  fontSize: 12
});

export const MSidebarSectionBodyStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--mu-space-sm)",
  minHeight: 0,
  height: "100%",
  overflow: "auto",
  paddingRight: 4
};

export function MSidebarSectionStyle(isOpen: boolean): React.CSSProperties {
  return {
    display: "flex",
    flexDirection: "column",
    gap: "var(--mu-space-sm)",
    minHeight: 0,
    flex: isOpen ? "1 1 auto" : "0 0 auto",
    borderRadius: 20,
    border: isOpen ? "1px solid var(--mu-border-default)" : "1px solid var(--mu-border-subtle)",
    background: isOpen ? "var(--mu-surface-raised)" : "var(--mu-surface-sidebar)",
    boxShadow: isOpen ? "var(--mu-shadow-sidebar)" : "none",
    overflow: "hidden"
  };
}

export function MSidebarSectionHeaderStyle(isOpen: boolean): React.CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "var(--mu-space-sm)",
    width: "100%",
    border: "none",
    background: "transparent",
    padding: isOpen ? "14px 16px 0" : "14px 16px",
    color: "var(--mu-text-primary)",
    cursor: "pointer"
  };
}

export const MSidebarSectionContentStyle: React.CSSProperties = {
  display: "flex",
  flex: "1 1 auto",
  minHeight: 0,
  padding: "0 16px 16px"
};

export function MSidebarChevronStyle(isOpen: boolean): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 28,
    height: 28,
    borderRadius: 999,
    background: "var(--mu-border-subtle)",
    color: "var(--mu-text-secondary)",
    fontSize: 14,
    transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
    transition: "transform 160ms ease"
  };
}

export function MPaletteButtonStyle(nodeType: MRuleFlowNodeType, t?: MFlowThemeTokens): React.CSSProperties {
  const alphaB = t?.paletteBtnBorderAlpha ?? "22";
  const alphaG = t?.paletteBtnBgAlpha ?? "10";
  return {
    display: "flex",
    flexDirection: "column",
    gap: 4,
    borderRadius: 14,
    border: `1px solid ${M_NODE_ACCENTS[nodeType]}${alphaB}`,
    background: `${M_NODE_ACCENTS[nodeType]}${alphaG}`,
    color: t?.textPrimary ?? "var(--mu-text-primary)",
    padding: "11px 12px",
    textAlign: "left",
    fontWeight: 600,
    cursor: "grab"
  };
}

export function MEditorShellLayoutStyle(isCompactLayout: boolean): React.CSSProperties {
  return {
    gridTemplateColumns: isCompactLayout ? "minmax(0, 1fr)" : "minmax(420px, 540px) minmax(0, 1fr)",
    alignContent: isCompactLayout ? "start" : "stretch"
  };
}

export function MEditorShellLayoutStyle3(isCompactLayout: boolean, hasRightPanel: boolean, sidebarWidth = 280, sidebarCollapsed = false): React.CSSProperties {
  if (isCompactLayout) {
    return { gridTemplateColumns: "minmax(0, 1fr)", alignContent: "start" };
  }
  const leftCol = sidebarCollapsed ? "48px" : `${sidebarWidth}px`;
  return {
    gridTemplateColumns: hasRightPanel
      ? `${leftCol} minmax(0, 1fr) minmax(320px, 420px)`
      : `${leftCol} minmax(0, 1fr)`,
    alignContent: "stretch"
  };
}

export const MLeftPanelStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 0,
  borderRadius: 18,
  minHeight: 0,
  overflow: "auto"
};

export const MRightPanelStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 0,
  borderRadius: 18,
  minHeight: 0,
  overflow: "auto"
};

export function MToolbarGroupToggleStyle(tokens: MFlowThemeTokens): React.CSSProperties {
  return {
    background: "transparent",
    border: "none",
    cursor: "pointer",
    fontSize: 11,
    color: tokens.textMuted,
    padding: "2px 4px",
    borderRadius: 4,
    whiteSpace: "nowrap"
  };
}

export const MKebabDropdownItemStyle: React.CSSProperties = {
  display: "block",
  width: "100%",
  textAlign: "left",
  padding: "8px 14px",
  background: "transparent",
  border: "none",
  cursor: "pointer",
  fontSize: 13,
  borderRadius: 0
};

export const MFloatingToolbarStyle: React.CSSProperties = {
  position: "absolute",
  top: 12,
  left: 12,
  zIndex: 3,
  borderRadius: 14,
  padding: "8px 12px",
  maxWidth: "calc(100% - 24px)"
};

export function MCanvasPanelLayoutStyle(isCompactLayout: boolean): React.CSSProperties {
  return {
    minHeight: isCompactLayout ? 420 : 640,
    order: isCompactLayout ? -1 : 0
  };
}

export function MSidebarLayoutStyle(_isCompactLayout: boolean): React.CSSProperties {
  return {
    overflow: "auto"
  };
}

export function MSidebarTopLayoutStyle(_isCompactLayout: boolean): React.CSSProperties {
  return {};
}

export function MSidebarInspectorPanelLayoutStyle(_isCompactLayout: boolean): React.CSSProperties {
  return {};
}

export function MSidebarActionsPanelLayoutStyle(_isCompactLayout: boolean): React.CSSProperties {
  return {};
}

export const MInspectorLabelStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 6,
  fontSize: 12,
  color: "var(--mu-text-secondary)",
  fontWeight: 600
};

export const MInspectorInputStyle: React.CSSProperties = {
  width: "100%",
  borderRadius: 12,
  border: "1px solid var(--mu-border-input)",
  background: "var(--mu-surface-input)",
  color: "var(--mu-text-primary)",
  minHeight: 42,
  padding: "10px 12px",
  fontSize: 14
};

export const MEdgeHintCardStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 6,
  padding: "12px 14px",
  borderRadius: 14,
  border: "1px solid var(--mu-border-subtle)",
  background: "var(--mu-surface-raised)",
  color: "var(--mu-text-label)",
  fontSize: 12,
  lineHeight: 1.5
};

export const MDeleteButtonStyle: React.CSSProperties = {
  borderRadius: 14,
  border: "1px solid var(--mu-color-error-border)",
  background: "var(--mu-color-error-bg)",
  color: "var(--mu-color-error-text)",
  padding: "11px 14px",
  fontWeight: 700
};

export const MDependencyOverlayStyle: React.CSSProperties = {
  position: "absolute",
  top: 16,
  right: 16,
  zIndex: 2,
  display: "flex",
  flexDirection: "column",
  gap: "var(--mu-space-sm)",
  width: "min(320px, calc(100% - 32px))",
  maxHeight: "calc(100% - 32px)",
  padding: 14,
  borderRadius: 18,
  overflow: "auto"
};

export const MDependencyOverlayHeaderStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
  fontSize: 12,
  color: "var(--mu-text-muted)"
};

export const MDependencyOverlayBodyStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 8
};

export function MDependencyOverlayItemStyle(selected: boolean, t?: MFlowThemeTokens): React.CSSProperties {
  return {
    display: "flex",
    flexDirection: "column",
    gap: 4,
    width: "100%",
    textAlign: "left",
    padding: "10px 12px",
    borderRadius: 14,
    border: selected ? (t?.overlayItemSelectedBorder ?? "1px solid var(--mu-color-interactive-border)") : (t?.overlayItemBorder ?? "1px solid var(--mu-border-subtle)"),
    background: selected ? (t?.overlayItemSelectedBg ?? "var(--mu-color-selected-bg)") : (t?.overlayItemBg ?? "var(--mu-surface-raised)"),
    color: t?.textPrimary ?? "var(--mu-text-primary)",
    cursor: "pointer"
  };
}

export const MPublishDialogBackdropStyle: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  zIndex: 20,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 24,
  background: "var(--mu-surface-backdrop)"
};

export const MPublishDialogStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 16,
  width: "min(560px, 100%)",
  padding: 20,
  borderRadius: 22,
  border: "1px solid var(--mu-border-default)",
  background: "var(--mu-surface-dialog)",
  boxShadow: "var(--mu-shadow-dialog)"
};

export const MHeaderBarStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  padding: "8px 16px",
  borderRadius: "18px 18px 0 0",
  minHeight: 42
};

export const MHeaderBadgeStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  padding: "2px 10px",
  borderRadius: 8,
  fontSize: 12,
  fontWeight: 600,
  letterSpacing: "0.02em"
};

export const MHeaderPopoverStyle: React.CSSProperties = {
  position: "absolute",
  top: "calc(100% + 4px)",
  right: 0,
  zIndex: 10,
  display: "flex",
  flexDirection: "column",
  gap: 6,
  padding: "10px 14px",
  borderRadius: 12,
  minWidth: 200,
  maxWidth: 360
};
