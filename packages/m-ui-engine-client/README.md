# @muonroi/ui-engine-client

OSS typed client for a Muonroi backend: UI contract, license/activation,
Studio workflows/runs/logs, Agent API, PDF templates, decision tables and
FEEL evaluation. Depends on `@muonroi/ui-engine-contract`; no other runtime
dependencies. Errors are `MuonroiApiError` with localized (vi/en) messages and
guidance naming the credential each API group needs.

## Usage

```ts
import { createMuonroiClient } from "@muonroi/ui-engine-client";

const client = createMuonroiClient({
  baseUrl: "https://muonroi-ecommerce-rule-engine.onrender.com",
  apiKey: process.env.MUONROI_API_KEY,
  agentApiKey: process.env.MUONROI_AGENT_API_KEY,
  locale: "vi"
});
const contract = await client.contract();
const workflows = await client.workflows.list();
const result = await client.simulate({ workflowId: workflows[0]?.id, facts: { total: 250 } });
console.log(contract.nodes.length, result);
```

## Behavior

- **User auth (0.3.0):** `client.auth.register/login/logout/me` for
  email/password accounts. After login (or when `authToken` is passed in
  options / `auth.setToken()`), the session JWT is attached as
  `Authorization: Bearer …` to ordinary API calls — including
  `activationToken()`, which requires login on current backends — but never
  to Agent API calls. Persisting the token across page loads is the app's
  choice.
- **Auth groups:** Studio/admin methods send `apiKey` as `X-Api-Key`;
  `client.agent.*` sends `agentApiKey` as `X-Api-Key`. The activation token
  (`client.activationToken()` / `getActivationToken()`, cached until 60s
  before expiry, or passed via options) is attached as
  `Authorization: Bearer …` **only** to requests that opt in via
  `client.request({ attachActivation: true })` (or `auth: "activation"`) —
  intended for future licensed-component calls; ordinary calls never send it.
- **Requests:** JSON, `X-Correlation-Id` on every call, timeout via
  `AbortController` combined with a caller `signal`, retry **only** for
  idempotent methods (GET/PUT/DELETE) on 502/503/network errors with
  exponential backoff (`retry: { attempts, baseDelayMs } | false`). POST is
  never retried.
- **Errors:** `MuonroiApiError { status, code, guidance, correlationId }`.
  Server `{ error }` / `{ error: { code, message, guidance } }` bodies are
  mapped; 401/403 guidance distinguishes `apiKey` vs `agentApiKey` vs
  activation token.
- **Admin write API (0.4.0):** `admin.createTenant(body)` →
  `{tenant, adminUser, temporaryPassword?}`, `admin.updateTenant(id, body)`
  (PATCH), `admin.suspendTenant(id)` / `admin.activateTenant(id)`,
  `admin.createUser(body)` → `{user, temporaryPassword?}`,
  `admin.updateUser(id, {role?, permissions?})` (PATCH; `permissions: null`
  resets to role defaults), `admin.suspendUser(id)` /
  `admin.activateUser(id)`, `admin.resetUserPassword(id, body?)`, and
  `admin.audit(params?)` → `AuditEntry[]`. `AdminTenant`/`AdminUser` add
  `isActive` (and `permissions` on users). All carry the session Bearer and
  need the matching admin permission (403 otherwise).
- **Dynamic UI options (0.4.0):** `client.uiOptions(tenantId?)` →
  `UiOptions {decisionTables: [{value, label, inputs, outputs}],
  pdfTemplates: [{value, label, documentType}], editions, permissions:
  [{key, labelVi}]}` — resolve contract `optionsSource` fields from this.
- **Methods:** `contract()` (ETag-cached via `loadContract`),
  `licenseStatus()`, `activationStatus()`, `activationToken(force?)`,
  `workflows.{list,get,create,save,publish,duplicate,rename,delete}`,
  `simulate()`, `runManual()`, `runs.{list,detail}`, `logs(params)`,
  `agent.{manifest,validate,create,simulate,run,runDetail}`,
  `pdfTemplates.{list,get,save,preview}` + `pdfPreview()` → `Blob`,
  `decisionTables.{list,get,save,execute}`, `feelEvaluate()`,
  `auth.{register,login,logout,me,token,setToken}`,
  `admin.{tenants,users,dashboard,…}` (above), `uiOptions()`, and the
  generic `request()` escape hatch.

## Framework-agnostic core

This package is part of the framework-agnostic TypeScript core: zero framework
dependencies (no React/Angular/Vue), works in vanilla browser and Node
(`fetch` is injectable; no DOM-only APIs in core logic), and ships dual
ESM (`dist/index.js`) + CJS (`dist/index.cjs`) + types with
`sideEffects: false` for tree-shaking. The React/Angular adapter packages are
thin adapter shells over this core — any UI framework (or none) can use it
directly.
