/**
 * Explicit registration (the package is `sideEffects: false`, so importing
 * it never touches the DOM until you call this). Safe to call repeatedly and
 * in non-DOM environments (it becomes a no-op).
 */
import { MuAppShell } from "./mu-app-shell.js";
import { MuNodePalette } from "./mu-node-palette.js";
import { MuPresence } from "./mu-presence.js";
import { MuPropertiesPanel } from "./mu-properties-panel.js";
import { MuWorkflowCanvas } from "./mu-workflow-canvas.js";

export function defineMuComponents(): void {
  const registry = (globalThis as { customElements?: CustomElementRegistry }).customElements;
  if (!registry) return;
  const defs: Array<[string, CustomElementConstructor]> = [
    ["mu-workflow-canvas", MuWorkflowCanvas],
    ["mu-node-palette", MuNodePalette],
    ["mu-properties-panel", MuPropertiesPanel],
    ["mu-app-shell", MuAppShell],
    ["mu-presence", MuPresence]
  ];
  for (const [name, ctor] of defs) {
    if (!registry.get(name)) registry.define(name, ctor);
  }
}
