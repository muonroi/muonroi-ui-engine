/**
 * @muonroi/ui-engine-components — OSS Web Components for Muonroi.
 *
 * Framework-free custom elements driven by the backend UI contract
 * (@muonroi/ui-engine-contract) and typed against the client SDK
 * (@muonroi/ui-engine-client): workflow canvas, node palette, properties
 * panel and the SaaS app shell. Headless graph/form/palette logic is
 * exported too, so any framework can reuse it without the elements.
 *
 *   import { defineMuComponents } from "@muonroi/ui-engine-components";
 *   defineMuComponents();
 */
export * from "./i18n.js";
export * from "./icons.js";
export * from "./tokens.js";
export * from "./graph.js";
export * from "./ports.js";
export * from "./form-schema.js";
export * from "./facts.js";
export * from "./expression.js";
export type { MuContractErrorDetail, MuContractLoadedDetail } from "./base.js";
export * from "./palette.js";
export * from "./mu-workflow-canvas.js";
export * from "./mu-node-palette.js";
export * from "./mu-properties-panel.js";
export * from "./mu-app-shell.js";
export * from "./mu-presence.js";
export * from "./register.js";

declare global {
  interface HTMLElementTagNameMap {
    "mu-workflow-canvas": import("./mu-workflow-canvas.js").MuWorkflowCanvas;
    "mu-node-palette": import("./mu-node-palette.js").MuNodePalette;
    "mu-properties-panel": import("./mu-properties-panel.js").MuPropertiesPanel;
    "mu-app-shell": import("./mu-app-shell.js").MuAppShell;
    "mu-presence": import("./mu-presence.js").MuPresence;
  }
}
