# @muonroi/ui-engine-components

OSS Web Components for Muonroi: a contract-driven **workflow canvas**, **node
palette**, **properties panel** and **SaaS app shell**. Zero framework
dependencies — embed them in vanilla HTML, React, Angular, Vue, Blazor or
anything that can render a custom element. Everything visual is generated
from the backend UI contract (`@muonroi/ui-engine-contract`), so a node type
or config field added on the backend appears in the palette and the form
with **no frontend release**.

- ESM + CJS + TypeScript types, `sideEffects: false`
- Shadow DOM with `--mu-*` design tokens (theme from any ancestor)
- Inline SVG icons (no emoji, no icon font), vi/en chrome via `lang`
- Headless graph/form/palette logic exported for hosts that render their own UI
- Typed against `@muonroi/ui-engine-client` (`AuthUser`, `TenantSummary`, …)

## 5-minute embed (no build step)

```html
<!DOCTYPE html>
<html lang="vi">
<body>
  <div style="display:grid;grid-template-columns:260px 1fr 320px;gap:14px;height:600px">
    <mu-node-palette id="palette" lang="vi"
      contract-url="https://demo.muonroi.com/api/ui/contract"></mu-node-palette>
    <mu-workflow-canvas id="canvas" lang="vi"
      contract-url="https://demo.muonroi.com/api/ui/contract"></mu-workflow-canvas>
    <mu-properties-panel id="panel" lang="vi"
      contract-url="https://demo.muonroi.com/api/ui/contract"></mu-properties-panel>
  </div>

  <script type="importmap">
  {"imports": {
    "@muonroi/ui-engine-contract": "https://cdn.jsdelivr.net/npm/@muonroi/ui-engine-contract@0.2.0/dist/index.js",
    "@muonroi/ui-engine-client": "https://cdn.jsdelivr.net/npm/@muonroi/ui-engine-client@0.3.1/dist/index.js",
    "@muonroi/ui-engine-components": "https://cdn.jsdelivr.net/npm/@muonroi/ui-engine-components@0.3.0/dist/index.js"
  }}
  </script>
  <script type="module">
    import { defineMuComponents, updateNodeConfig }
      from "@muonroi/ui-engine-components";
    defineMuComponents();

    const palette = document.querySelector("#palette");
    const canvas = document.querySelector("#canvas");
    const panel = document.querySelector("#panel");

    canvas.graph = { nodes: [], edges: [] };
    palette.addEventListener("add-node", (e) => canvas.addNodeByType(e.detail.type));
    canvas.addEventListener("select", (e) => { panel.node = e.detail.node; });
    panel.addEventListener("change", (e) => {
      canvas.graph = updateNodeConfig(canvas.graph, e.detail.nodeId, e.detail.config);
    });
    canvas.addEventListener("change", (e) => console.log("graph", e.detail.graph));
  </script>
</body>
</html>
```

That is the whole integration: drag steps from the palette (or click to
add), drag from a step's right-hand port to the next step to connect —
condition steps expose **Đúng/Sai** (True/False) branch ports — and edit the
selected step in the schema-generated form. A runnable copy lives in
[`examples/components-demo.html`](../../examples/components-demo.html) and on
the live demo at <https://demo.muonroi.com/components-demo.html>.

With a bundler instead: `npm install @muonroi/ui-engine-components`, then
`import { defineMuComponents } from "@muonroi/ui-engine-components"`.

## Elements

### `<mu-workflow-canvas>`

Attributes: `contract-url`, `lang` (`vi`|`en`).
Properties: `contract` (UiContract object), `graph`
(`{nodes:[{id,type,label,x,y,config}], edges:[{from,to,kind}]}`),
`selectedNodeId`.
Methods: `addNodeByType(type, x?, y?)`, `deleteSelected()`,
`duplicateSelected()`, `fitToView()`.
Events: `change` `{graph}`, `select` `{nodeId, node}`,
`connect-error` `{reason, fromId, toId, kind}` where reason is one of
`self | duplicate | unknown-node | no-input | no-output | invalid-kind`.
Interactions: drag nodes, drag-or-click port-to-node connect (True/False
branches), background pan, toolbar/wheel zoom, palette drop
(`text/node-type`), Delete key, duplicate/delete buttons on the selection.

### `<mu-node-palette>`

Attributes: `contract-url`, `lang`. Property: `contract`.
Grouped, diacritic-insensitive search ("dieu kien" finds "Điều kiện").
Event: `add-node` `{type, def}`. Items are draggable and set
`text/node-type` + `application/x-mu-node-type` on the DataTransfer.

### `<mu-properties-panel>`

Attributes: `contract-url`, `lang`. Properties: `contract`, `node`,
`nodeDef` (optional explicit definition).
Form generated from the node's contract config schema: text / number /
select (string fields with options) / boolean / textarea.
Event: `change` `{nodeId, config, key, value}` with values already coerced
to the backend types.

### `<mu-app-shell>`

SaaS shell: sidebar + topbar + user menu + tenant display/switcher.
Attributes: `app-name`, `app-subtitle`, `tenant-name`, `edition`, `active`,
`lang`. Properties: `navItems` `[{id,label,icon,badge?,hidden?}]`, `user`
(client `AuthUser`), `tenants` (client `TenantSummary[]`; a switcher appears
when there is more than one). Slots: default (page), `title`, `actions`,
`user` (shown when logged out). Events: `navigate` `{id}`, `logout`,
`tenant-change` `{tenantId}`. The host filters `navItems` by permission;
the shell only renders. Sidebar collapses to an overlay under 900px.

```js
shell.navItems = [
  { id: "dashboard", label: "Tổng quan", icon: "home" },
  { id: "workflow", label: "Quy trình", icon: "workflow" },
  { id: "users", label: "Người dùng", icon: "users" }
];
shell.user = session.user;           // from client.auth.login()
shell.tenants = await client.admin.tenants(); // host admin only
```

## Theming (design tokens)

Set `--mu-*` variables on any ancestor; they inherit through shadow DOM:

```css
:root {
  --mu-brand: #6d28d9;
  --mu-brand-dark: #4c1d95;
  --mu-brand-soft: #ede9fe;
  --mu-radius: 8px;
  --mu-sidebar-bg: #2e1065;
  --mu-sidebar-width: 260px;
}
```

Full token list: `--mu-brand`, `--mu-brand-dark`, `--mu-brand-soft`,
`--mu-bg`, `--mu-surface`, `--mu-text`, `--mu-muted`, `--mu-border`,
`--mu-ok`, `--mu-warn`, `--mu-bad`, `--mu-radius`, `--mu-font`,
`--mu-sidebar-width`, `--mu-sidebar-bg`, `--mu-sidebar-text`
(`MU_TOKEN_DEFAULTS` is exported for reference).

## Headless logic (no elements required)

`addNodeToGraph`, `connectNodes`, `duplicateNode`, `removeNode`,
`moveNode`, `updateNodeConfig`, `defaultConfigFor`, `isBranchDef`,
`buildFormFields`, `coerceFieldValue`, `validateFormFields`,
`filterPaletteGroups`, `foldSearchText`, `iconSvg`, `localized`, `t`.
Graph operations are immutable (each returns a new graph), extracted from
the Muonroi Studio frontend so behaviour matches the reference app.

## Notes

- Registration is explicit (`defineMuComponents()`) because the package is
  `sideEffects: false`; importing in Node/SSR is safe (no DOM access).
- `contract-url` loads through `@muonroi/ui-engine-contract`'s ETag-aware
  loader; or pass a contract object you fetched yourself (e.g. via
  `@muonroi/ui-engine-client`).
- Version 0.3.0 aligns with the `@muonroi/ui-engine-client` 0.3.x release
  train (auth + SaaS shell generation); contract stays 0.2.x.

Apache-2.0. Part of the Muonroi UI Engine OSS tier — see `PACKAGE-TIERS.md`.
