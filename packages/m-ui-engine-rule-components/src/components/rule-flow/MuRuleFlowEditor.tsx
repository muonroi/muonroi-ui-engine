import "../../styles/xyflow.css";
import React from "react";
import { ReactFlowProvider } from "@xyflow/react";
import { createCanvasActions, createGraphActions, useToolbarActions } from "./editor/editor-actions.js";
import type { MEditorContext } from "./editor/editor-context.js";
import { createDryRunActions } from "./editor/editor-dry-run.js";
import {
  useAuthoringEffects,
  useContractEffects,
  useEditorSyncEffects,
  useVersionEffects
} from "./editor/editor-effects.js";
import { MStatusAnnouncer } from "./editor/editor-node-card.js";
import {
  MEditorCanvas,
  MEditorDialogs,
  MEditorHeader,
  MEditorLeftPanel,
  MEditorRightPanel,
  MLicenseFallback
} from "./editor/editor-shell.js";
import { useEditorState } from "./editor/editor-state.js";
import { MEditorShellLayoutStyle3, MEditorShellStyle } from "./editor/editor-styles.js";
import type { MuRuleFlowEditorProps } from "./editor/editor-types.js";

export type { MVersionItem, MuRuleFlowEditorProps } from "./editor/editor-types.js";
export { MCreateRuleFlowGraphSignature, MEnsureRuleFlowGraph, MImportRuleFlowGraph, MSerializeRuleFlowGraph } from "./rule-flow-runtime.js";

/**
 * Rule-flow editor shell. State, effects, actions, panels, and chrome live in
 * single-responsibility modules under ./editor/; this component only wires
 * them together over a shared MEditorContext (see editor/editor-context.ts).
 */
export function MuRuleFlowEditor(props: MuRuleFlowEditorProps): React.JSX.Element {
  const ctx = useEditorState(props) as MEditorContext;
  Object.assign(ctx, createGraphActions(ctx), createDryRunActions(ctx), createCanvasActions(ctx));
  Object.assign(ctx, useToolbarActions(ctx), useVersionEffects(ctx));
  useEditorSyncEffects(ctx);
  useContractEffects(ctx);
  useAuthoringEffects(ctx);

  if (ctx.licenseStatus === "unlicensed") {
    return <MLicenseFallback ctx={ctx} />;
  }

  return (
    <ReactFlowProvider>
      <MStatusAnnouncer politeMessage={ctx.mPoliteAnnouncement} assertiveMessage={ctx.mAssertiveAnnouncement} />
      <MEditorHeader ctx={ctx} />
      <section
        ref={ctx.shellRef}
        style={{
          ...MEditorShellStyle,
          ...MEditorShellLayoutStyle3(
            ctx.isCompactLayout,
            !!(ctx.selectedNode || ctx.selectedEdge),
            ctx.sidebarWidth,
            ctx.sidebarCollapsed
          ),
          ...ctx.themeStyles
        }}
      >
        <MEditorLeftPanel ctx={ctx} />
        <MEditorCanvas ctx={ctx} />
        <MEditorRightPanel ctx={ctx} />
      </section>
      <MEditorDialogs ctx={ctx} />
    </ReactFlowProvider>
  );
}
