/** Small shared building blocks used by multiple inspector tabs. */
import React, { useState } from "react";
import type { MContractValidationIssue, MRuleFlowContractField } from "../../../models.js";
import { MTypeBadge } from "../inspector-ui-utils.js";
import { MInlinePathButtonStyle, MTableCellStyle, MTableHeaderStyle, MTableShellStyle, MTableStyle } from "./inspector-styles.js";

export function MInfoIcon({ tooltip }: { tooltip: string }): React.JSX.Element {
  return (
    <span title={tooltip} style={{ display: "inline-flex", alignItems: "center", marginLeft: 4, cursor: "help", color: "var(--mu-text-secondary)" }}>
      <svg width={14} height={14} viewBox="0 0 16 16" fill="currentColor">
        <path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zm0 2.5a1 1 0 1 1 0 2 1 1 0 0 1 0-2zM6.5 7h2v5h-2V7h1z" />
      </svg>
    </span>
  );
}

export const MInfoCardStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 8,
  padding: "10px 14px",
  background: "var(--mu-surface-raised)",
  border: "1px solid var(--mu-border-subtle)",
  borderRadius: 12
};

export function MStatusBadge({ status }: { status?: string }): React.JSX.Element {
  const config: Record<string, { icon: string; label: string; bg: string; text: string }> = {
    "mapped":        { icon: "\u2705", label: "Mapped",        bg: "var(--mu-color-success-bg)", text: "var(--mu-color-success-text)" },
    "suggested":     { icon: "\u26a0\ufe0f", label: "Suggested",    bg: "var(--mu-color-warning-bg)", text: "var(--mu-color-warning-text)" },
    "missing":       { icon: "\u274c", label: "Missing",       bg: "var(--mu-color-error-bg)", text: "var(--mu-color-error-text)" },
    "type-mismatch": { icon: "\ud83d\udd04", label: "Type Mismatch", bg: "var(--mu-color-warning-bg)", text: "var(--mu-color-warning-text)" },
  };
  const c = config[status ?? "mapped"] ?? config["mapped"];
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, padding: "2px 8px", borderRadius: 10, background: c.bg, color: c.text, fontWeight: 500 }}>
      {c.icon} {c.label}
    </span>
  );
}

export function MCollapsibleSection({
  title,
  count,
  defaultExpanded,
  headerRight,
  children
}: {
  title: string;
  count?: number;
  defaultExpanded: boolean;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}): React.JSX.Element {
  const [expanded, setExpanded] = useState(defaultExpanded);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--mu-space-xs)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div
          role="button"
          tabIndex={0}
          onClick={() => setExpanded(!expanded)}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setExpanded(!expanded); } }}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            cursor: "pointer",
            padding: "6px 8px",
            borderRadius: 6,
            userSelect: "none",
            transition: "background-color 0.1s",
            flex: 1,
          }}
        >
          <span style={{ fontSize: 10, color: "var(--mu-text-muted)", width: 16, textAlign: "center" }}>
            {expanded ? "\u25BC" : "\u25B6"}
          </span>
          <strong style={{ fontSize: 13, color: "var(--mu-text-label)" }}>{title}</strong>
          {count !== undefined ? (
            <span style={{
              background: "var(--mu-border-subtle)",
              padding: "2px 8px",
              borderRadius: 10,
              fontSize: 11,
              color: "var(--mu-text-secondary)",
              fontWeight: 600,
            }}>
              {count} field{count !== 1 ? "s" : ""}
            </span>
          ) : null}
        </div>
        {headerRight}
      </div>
      {expanded ? children : null}
    </div>
  );
}

export function MFieldTable({
  fields,
  readOnly,
  onInsert
}: {
  fields: MRuleFlowContractField[];
  readOnly: boolean;
  onInsert: (path: string) => void;
}): React.JSX.Element {
  return (
    <div style={MTableShellStyle}>
      <table style={MTableStyle}>
        <thead>
          <tr>
            <th style={MTableHeaderStyle}>Path</th>
            <th style={{ ...MTableHeaderStyle, width: "15%" }}>Type</th>
            <th style={MTableHeaderStyle}>Description</th>
          </tr>
        </thead>
        <tbody>
          {fields.map((field) => (
            <tr key={`${field.sourceNodeId ?? "scope"}:${field.path}`}>
              <td style={MTableCellStyle}>
                <button type="button" style={MInlinePathButtonStyle} onClick={() => onInsert(field.path)} disabled={readOnly}>{field.path}</button>
              </td>
              <td style={MTableCellStyle}><MTypeBadge dataType={field.dataType} /></td>
              <td style={MTableCellStyle} title={field.description ?? field.label}>{field.description ?? field.label}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const M_ISSUE_ICON_ERROR = (
  <svg width={14} height={14} viewBox="0 0 16 16" fill="var(--mu-color-error)" style={{ flexShrink: 0, marginTop: 1 }}>
    <path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zm2.97 4.03a.75.75 0 0 1 0 1.06L9.06 8l1.91 1.91a.75.75 0 1 1-1.06 1.06L8 9.06l-1.91 1.91a.75.75 0 1 1-1.06-1.06L6.94 8 5.03 6.09a.75.75 0 0 1 1.06-1.06L8 6.94l1.91-1.91a.75.75 0 0 1 1.06 0z"/>
  </svg>
);

const M_ISSUE_ICON_WARNING = (
  <svg width={14} height={14} viewBox="0 0 16 16" fill="var(--mu-color-warning)" style={{ flexShrink: 0, marginTop: 1 }}>
    <path d="M8.982 1.566a1.13 1.13 0 0 0-1.96 0L.165 13.233c-.457.778.091 1.767.98 1.767h13.713c.889 0 1.438-.99.98-1.767L8.982 1.566zM8 5c.535 0 .954.462.9.995l-.35 3.507a.552.552 0 0 1-1.1 0L7.1 5.995A.905.905 0 0 1 8 5zm.002 6a1 1 0 1 1 0 2 1 1 0 0 1 0-2z"/>
  </svg>
);

export function MIssueList({ issues }: { issues: MContractValidationIssue[] }): React.JSX.Element {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {issues.map((issue) => {
        const isError = issue.severity === "error";
        return (
          <div
            key={`${issue.code}:${issue.message}:${issue.fieldPath ?? ""}`}
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 8,
              padding: "8px 10px",
              borderRadius: 8,
              borderLeft: isError
                ? "3px solid var(--mu-color-error)"
                : "3px solid var(--mu-color-warning)",
              background: isError
                ? "var(--mu-color-error-bg)"
                : "var(--mu-color-warning-bg)",
              fontSize: "var(--mu-text-sm)",
            }}
          >
            {isError ? M_ISSUE_ICON_ERROR : M_ISSUE_ICON_WARNING}
            <span style={{ color: isError ? "var(--mu-color-error-text)" : "var(--mu-color-warning-text)", lineHeight: "20px" }}>
              <strong>{issue.code}</strong>{" "}{issue.message}
              {issue.fieldPath ? <span style={{ opacity: 0.7, marginLeft: 4 }}>({issue.fieldPath})</span> : null}
            </span>
          </div>
        );
      })}
    </div>
  );
}
