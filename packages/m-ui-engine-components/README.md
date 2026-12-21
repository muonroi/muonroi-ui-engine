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
    "@muonroi/ui-engine-contract": "https://cdn.jsdelivr.net/npm/@muonroi/ui-engine-contract@0.3.0/dist/index.js",
    "@muonroi/ui-engine-client": "https://cdn.jsdelivr.net/npm/@muonroi/ui-engine-client@0.4.0/dist/index.js",
    "@muonroi/ui-engine-components": "https://cdn.jsdelivr.net/npm/@muonroi/ui-engine-components@0.6.0/dist/index.js"
  }}
  </script>
  <script type="module">
    import { defineMuComponents }
      from "@muonroi/ui-engine-components";
    defineMuComponents();

    const palette = document.querySelector("#palette");
    const canvas = document.querySelector("#canvas");
    const panel = document.querySelector("#panel");

    canvas.graph = { nodes: [], edges: [] };
    palette.addEventListener("add-node", (e) => canvas.addNodeByType(e.detail.type));
    canvas.addEventListener("select", (e) => { panel.node = e.detail.node; });
    panel.addEventListener("change", (e) => {
      canvas.updateNode(e.detail.nodeId, { config: e.detail.config });
    });
    canvas.addEventListener("change", (e) => console.log(e.detail.reason, e.detail.graph));
    panel.addEventListener("label-change", (e) =>
      canvas.updateNode(e.detail.nodeId, { label: e.detail.label }));
  </script>
</body>
</html>
```

That is the whole integration: drag steps from the palette (or click to
add), drag from a step's right-hand port to the next step to connect —
multi-port steps expose one labelled port per contract output (condition
**Đúng/Sai**, loop **Mỗi mục/Xong vòng lặp**) — and edit the
selected step in the schema-generated form. A runnable copy lives in
[`examples/components-demo.html`](../../examples/components-demo.html) and on
the live demo at <https://demo.muonroi.com/components-demo.html>.

With a bundler instead: `npm install @muonroi/ui-engine-components`, then
`import { defineMuComponents } from "@muonroi/ui-engine-components"`.

## Elements

### `<mu-workflow-canvas>`

Attributes: `contract-url`, `lang` (`vi`|`en`), `readonly`.
Properties: `contract` (UiContract object), `graph`
(`{nodes:[{id,type,label,x,y,config,metadata?}], edges:[{from,to,kind}]}`),
`selectedNodeId`, `selectedEdgeIndex` (setting it does not emit),
`lockedTypes` (system node types: "hệ thống"/"system" badge, no
delete/duplicate, still drag/connect/select), `readonly` (select + pan/zoom
only — no drag/connect/add/delete/duplicate), `nodeStates`
(`{nodeId: {status?: "running"|"ok"|"error"|"skipped", effectText?}}` run
highlight + effect line), `nodeIssues` (`{nodeId: string[]}` error badge +
tooltip), `nodeSummary` (`(node) => string` summary line under the label;
`metadata.ruleCode` is shown too), `fitOnGraphSet` (fit after every `graph`
set, default `false`).
Methods: `addNodeByType(type, x?, y?, {afterId?})` (insert-after rewires the
after node's outgoing edges through the new node), `deleteSelected()`,
`deleteNodeById(id)`, `duplicateSelected()`, `deleteSelectedEdge()`,
`highlightNode(id|null)`, `updateNode(id, {label?, config?})`, `fitToView()`.
Events: `change` `{graph, reason}` where reason is
`add | delete | duplicate | move | connect | delete-edge | graph`,
`select` `{nodeId, node}`, `select-edge` `{index, edge}` (both `null` when
cleared; node/edge selection is exclusive), `connect-error`
`{reason, fromId, toId, kind}` where reason is one of
`self | duplicate | unknown-node | no-input | no-output | invalid-kind |
branch-port-required`, `contract-loaded` `{contract}`,
`contract-error` `{error}`.
Interactions: drag nodes, drag-or-click port-to-node connect (output ports
render generically from the contract definition — any count/kinds, labelled
from the contract), drag backwards from an input port to a previous node
(multi-port steps must be dropped on the intended port, otherwise
`branch-port-required`), click an edge to select it and press Delete (or
call `deleteSelectedEdge()`), background pan, toolbar/wheel zoom, palette
drop (`text/node-type`), Delete key, duplicate/delete buttons on the
selection. An empty-state hint shows for 0 nodes or a single trigger node.

### `<mu-node-palette>`

Attributes: `contract-url`, `lang`. Properties: `contract`, `visibleTypes`
(`string[]|null` — only these types), `hiddenTypes` (`string[]` — hide
these; applied after `visibleTypes`). Use them to filter by context, e.g.
pricing-only vs generic steps.
Grouped, diacritic-insensitive search ("dieu kien" finds "Điều kiện").
Events: `add-node` `{type, def}`, `contract-loaded` `{contract}`,
`contract-error` `{error}`. Items are draggable and set
`text/node-type` + `application/x-mu-node-type` on the DataTransfer.

### `<mu-properties-panel>`

Attributes: `contract-url`, `lang`, `readonly`.
Properties: `contract`, `node`, `nodeDef` (optional explicit definition),
`readonly` (inputs disabled, still shown), `lockedTypes` + `lockedMessage`
(system nodes: explanation text, no delete button, form still editable),
`facts` (`[{name, label?, source?}]` — `source` groups chips under a label
such as "Dữ liệu đầu vào" / "Từ bước trước" / "HTTP"), `factFields` (field
keys that get insert chips; defaults to common expression keys plus every
field with contract expression metadata — setting it, even to `[]`,
overrides that completely, `null` restores the default), `factFormats`
(insert template per key — the standalone word `fact` is the placeholder:
`"{{fact}}"`, `"{fact}"`, `"fact"`; defaults `"{{fact}}"`, bare name for
the `field` key; contract `expression.format` is used when the host does
not override), `extraChips` (`[{label, insert}]`, e.g. `env:API_KEY`),
`fieldOptions` (`{key: [string | {value,label}]}` dynamic options
overriding the contract — resolve a field's contract `optionsSource` such
as `"decisionTables"`/`"pdfTemplates"` here, e.g. from
`client.uiOptions()`; a text field with host options renders as a select),
`fieldVisibility` (`{key: boolean}` show/hide fields — unchanged maps
don't re-render and focus/caret are preserved across re-renders),
`infoText` (multi-line plain-text guidance under the form; line breaks are
preserved and long URLs wrap instead of overflowing), `infoActions`
(`[{id, label, kind?: "primary"|"secondary"}]` host buttons under
`infoText`).
Form generated from the node's contract config schema: text / number /
select (string fields with options or an `optionsSource`) / boolean /
textarea, with a step-name input on top, required markers, validation
errors under fields, and fact chips that insert at the cursor. Enum
selects show the localized option label (`{value: "gte", label: {vi: "Lớn
hơn hoặc bằng", en: "Greater than or equal"}}`); the stored value stays
the raw code, and plain-string options still render. Fields the contract
marks `secret: true` render as a masked password input with an SVG
show/hide toggle (the value still emits as plain text). Fields with
contract `expression: {format, operators}` get the data/expression picker
automatically: grouped fact chips inserting in the contract format, plus
operator chips (`+` inserts `" + "`). Expression validation is precise:
unbalanced `{{ }}`/`( )` report the position, and an unknown fact or
identifier is named in the error under that field (unknown-fact checks run
when the host supplied `facts`). The panel never mutates the host's node
object — it keeps an internal copy and only emits events.
Events: `change` `{nodeId, config, key, value}` (values coerced to backend
types), `label-change` `{nodeId, label}`, `validate` `{nodeId, errors}`
(fires when the error set changes; `validate()` forces it), `delete-node`
`{nodeId}`, `panel-action` `{nodeId, actionId}` (an `infoActions` button
was clicked; the host does the work), `contract-loaded` `{contract}`,
`contract-error` `{error}`.

```js
panel.facts = [
  { name: "total", label: "Tổng tiền", source: "Dữ liệu đầu vào" },
  { name: "httpStatus", label: "Mã HTTP", source: "HTTP" }
];
panel.factFormats = { formula: "{fact}" };        // url/body/… stay "{{fact}}"
panel.extraChips = [{ label: "env:API_KEY", insert: "env:API_KEY" }];
const options = await client.uiOptions();
panel.fieldOptions = {
  tableId: options.decisionTables.map(t => ({ value: t.value, label: t.label }))
};
panel.fieldVisibility = { secret: authType === "hmac" };
panel.infoText = "Webhook URL:\nhttps://demo.muonroi.com/hooks/…\nVí dụ: {\"total\": 250}";
panel.infoActions = [{ id: "test-webhook", label: "Gửi thử", kind: "primary" }];
panel.addEventListener("panel-action", e => sendTestWebhook(e.detail.actionId));
```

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

**Focus mode** (0.7.0): `shell.focusMode = true` (or the `focus` attribute)
hides the sidebar and topbar so an editor (canvas + palette + properties)
fills the viewport without re-rendering or losing state. `Esc` exits focus
mode automatically; both paths emit `focus-change` `{focus}` so the host
can sync its own chrome (e.g. fit-to-view on entry, restore scroll on exit).
`shell.toggleFocus()` flips it.

### `<mu-presence>`

Realtime presence bar (0.7.0): who is online in the tenant and which
workflow each person is viewing/editing. Feed it from your SignalR (or any
realtime) connection; users are deduped by `userId`/`email`, co-editors of
`current-workflow` are highlighted, and a warning shows when more than one
person is editing that workflow.

```js
presence.currentWorkflow = "Quy trình tính giá";
presence.users = [
  { userId: 1, displayName: "An", workflowName: "Quy trình tính giá", mode: "editing" }
];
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

`addNodeToGraph`, `connectNodes`, `resolveReverseConnectKind`,
`duplicateNode`, `removeNode`, `removeEdge`, `moveNode`, `updateNodeConfig`,
`updateNodeLabel`, `defaultConfigFor`, `isBranchDef`, `resolveOutputPorts`,
`outputPortFraction`, `outputPortAnchorFraction`, `outputPortColor`,
`outputEdgeColor`, `portLabelText`, `outputPortLabel`, `isLockedType`,
`isEmptyishGraph`, `nodeSummaryText`, `nodeRuleCode`, `buildFormFields`,
`applyFieldOverrides`, `coerceFieldValue`, `validateFormFields` (pass fact
names as the third argument for unknown-fact expression errors),
`validateExpression(value, meta, factNames, lang)`, `operatorInsert`,
`filterPaletteGroups`, `isTypeVisible`, `foldSearchText`, `factInsertFor`,
`formatFactInsert`, `insertAtCursor`, `DEFAULT_FACT_FIELDS`,
`DEFAULT_FACT_FORMATS`, `iconSvg`, `localized`, `t`.
Graph operations are immutable (each returns a new graph), extracted from
the Muonroi Studio frontend so behaviour matches the reference app.

## Notes

- Registration is explicit (`defineMuComponents()`) because the package is
  `sideEffects: false`; importing in Node/SSR is safe (no DOM access).
- `contract-url` loads through `@muonroi/ui-engine-contract`'s ETag-aware
  loader; or pass a contract object you fetched yourself (e.g. via
  `@muonroi/ui-engine-client`).
- Version 0.6.0 generalises canvas output ports from the contract
  definition (`ports.outputs`): any number of ports, spread on the node's
  right edge with contract labels and per-kind colours (condition
  true/false, loop each/done, future kinds likewise), generic edge
  anchor/colour/label and reverse-connect validation, plus `loop`, `merge`
  and `subWorkflow` icons. Plain `dependsOn` and true/false graphs render
  exactly as before.
- Version 0.5.0 adds the data/expression picker driven by contract
  `expression` metadata (grouped fact chips by `source`, operator chips,
  precise in-place expression errors), localized enum labels, `secret`
  masked fields with a show/hide toggle, `infoActions` host buttons
  (`panel-action` event), measured-height edge anchors (True/False edges
  land exactly on their ports even when summary/effect lines make a node
  taller), and panel overflow guards. Requires contract 0.3.0 metadata;
  older contracts keep working through the host `factFields` defaults.
- Version 0.4.0 adds the host-state API a full Studio needs on top of these
  components alone: locked/readonly canvas, run states/issues/summaries,
  edge selection, reverse connect, palette type filters, panel label edit,
  fact chips, dynamic field options/visibility, validation display and
  contract-loaded/error events. All additions are backward compatible.

Apache-2.0. Part of the Muonroi UI Engine OSS tier — see `PACKAGE-TIERS.md`.
