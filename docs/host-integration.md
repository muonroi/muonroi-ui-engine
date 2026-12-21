# .NET host integration — `Muonroi.Ui.Engine.Mvc`

Embed the Muonroi UI contract in an ASP.NET Core host in two lines. The host
keeps owning authentication, tenancy and licensing; when the host already uses
[muonroi-building-block](https://github.com/muonroi/muonroi-building-block),
this package reuses its services from DI instead of re-implementing them.

## Install

```bash
dotnet add package Muonroi.Ui.Engine.Mvc
```

Targets `net8.0` and `net9.0`. The only package dependencies are the
lightweight building-block abstractions (`Muonroi.Core.Abstractions`,
`Muonroi.Governance.Abstractions`, `Muonroi.Tenancy.Abstractions`, 3.0.0) —
the seams described below. No implementation package is forced on you.

## The two lines

```csharp
var builder = WebApplication.CreateBuilder(args);

builder.Services.AddMuonroiUiEngine(builder.Configuration);

var app = builder.Build();
app.UseAuthentication();          // your existing auth, unchanged
app.UseAuthorization();
app.MapMuonroiUiEngine();

app.Run();
```

That mounts, under the default prefix `/api/ui` (the paths
`@muonroi/ui-engine-client` already calls):

| Endpoint | What it does |
|---|---|
| `GET /api/ui/contract` | Node catalog (`UiContract` 1.0 JSON) with `ETag`; `If-None-Match` → `304`. |
| `POST /api/ui/activation-token` | Short-lived HS256/RS256 JWT for the frontend components. **401 when unauthenticated**, 403 when `RequiredPermission`/`AuthorizeActivation` denies. Claims: `sub`, `name`, `tenant_id`, `role[]`, `permission[]`, `tier`, `edition`, `feature[]`, `locale`, `app_id`, `exp`. |
| `GET /api/ui/activation-status` | `{ authenticated, tier, edition, features, tenantId, roles, permissions, defaultLocale }`. |
| `GET /api/ui/options` | Host metadata + dynamic option sources (`decisionTables`, `pdfTemplates`, …) for contract `optionsSource` fields. |
| `GET /api/ui/embed` | Framework-free demo page: `mu-node-palette` + `mu-workflow-canvas` + `mu-properties-panel` loaded from CDN, driven by this host's contract. |

A runnable sample lives in
[`samples/Muonroi.Ui.Engine.HostSample`](../samples/Muonroi.Ui.Engine.HostSample)
and composes with real building-block packages (Governance license, Auth
signer, Tenancy context):

```bash
dotnet run --project samples/Muonroi.Ui.Engine.HostSample
# open http://localhost:5000/  → embed page
curl http://localhost:5000/api/ui/contract
curl -X POST http://localhost:5000/api/ui/activation-token                       # 401
curl -X POST -H "X-Demo-User: demo" http://localhost:5000/api/ui/activation-token # 200 + JWT
```

## Configuration

`appsettings.json` (section `MuonroiUiEngine`) and/or the options callback.
Secrets belong in environment/secret store, never in source.

```jsonc
{
  "MuonroiUiEngine": {
    "RoutePrefix": "/api/ui",
    "AppId": "my-app",
    "DefaultLocale": "vi",
    "LicenseTier": "Free",
    "TokenLifetimeMinutes": 15
    // "SigningKey": "…"  ← prefer the MUONROI_UI_SIGNING_KEY env var
  }
}
```

```bash
export MUONROI_UI_SIGNING_KEY="$(openssl rand -hex 32)"   # ≥ 32 bytes
```

| Option | Default | Notes |
|---|---|---|
| `RoutePrefix` | `/api/ui` | Changing it breaks `@muonroi/ui-engine-client`'s hard-coded paths; keep the default unless you also wrap the client. |
| `SigningKey` / env `MUONROI_UI_SIGNING_KEY` | — | HS256 key, ≥32 bytes. Or register a Muonroi.Auth `ITokenSigner` (below). Missing key → activation returns `500 signing_key_not_configured`; the contract endpoint still works. |
| `TokenLifetime` | 15 min | Activation tokens are short-lived proofs, not sessions. |
| `DefaultLocale` | `vi` | Stamped into tokens and the embed page. |
| `LicenseTier` / `Edition` / `LicenseFeatures` | `Free` | Static fallback when no `ILicenseGuard`/`LicenseProvider` is present. |
| `RequireAuthenticationForActivation` | `true` | Only disable for a fully public demo. |
| `RequiredPermission` | — | Permission claim required for activation (403 otherwise). |
| `EnableEmbedPage`, `ComponentsVersion`, `*BundleUrl` | CDN jsDelivr | Point bundle URLs at self-hosted copies for offline hosts. |

## Composing with muonroi-building-block

This package depends only on building-block **abstractions** and discovers
implementations from DI at request time. Register what you already use;
everything is optional and falls back to options/callbacks.

| Need | Building-block package | How it is used here | Status |
|---|---|---|---|
| License tier / features / expiry | `Muonroi.Governance` (`ILicenseGuard`, `AddLicenseProtection`) | Activation claims `tier`/`feature[]` come from `ILicenseGuard.Current` (`TrustedTier`, `Features`, `ExpiresAt`). Expired/invalid state is downgraded to Free. | **Used** |
| Tenant context | `Muonroi.Tenancy` / `Muonroi.Tenancy.Core` (`ITenantContext`) | `tenant_id` claim falls back to `ITenantContext.TenantId` when the principal has no tenant claim. | **Used** |
| Current user | `Muonroi.Core.Abstractions` (`ICurrentUserContext`, `MUserModel`) | Identity fallback when there is no authenticated principal (sub/name/tenant). | **Used** |
| Token signing | `Muonroi.Auth` (`ITokenSigner`, `HmacTokenSigner`, `RsaTokenSigner`) | If no signing key is configured, the registered signer's credentials sign the activation JWT (HS256 or RS256). | **Used** |
| Authentication | `Muonroi.Auth` (JWT/OIDC/MFA) or any ASP.NET Core auth | Not touched: `HttpContext.User` is read after your auth middleware. `Authenticate` callback exists for non-standard hosts. | **Delegated** |
| Authorization (policy rules) | `Muonroi.AuthZ` (`IAuthorizationPolicyEvaluator`, `AddMAuthorizationRuleEngine`) | `AuthorizeActivation` callback seam (example below) — AuthZ has no abstractions-only package, so it is not a hard dependency. | **Adapter** |
| Node/API catalog scanning | `Muonroi.UiEngine.Catalog` (`AddUiEngineCatalog`, `/api/v1/ui-engine/catalog/*`) | Different shape (APIs/rules/bindings/snapshots) from the `UiContract` node catalog; feed it via `CatalogProvider` if you want one source. | **Plan** |
| Manifest for MVC hosts | `Muonroi.AspNetCore` (`UiEngineManifestController`) + this package's tag helpers | Complementary: manifest = screens/navigation, contract = workflow nodes. | **Coexists** |
| Caching | `Muonroi.Caching.Abstractions` / `.Memory` / `.Redis` (`IMCacheService`) | Not needed yet: contract is ETag/`304`-cached. Use it inside a custom `CatalogProvider` for expensive catalogs. | **Plan** |
| Email / messaging | `Muonroi.Messaging.*`, `Muonroi.Integration.Connectors` (`SmtpConnector`) | Out of scope for the host bridge; workflow nodes call these from the backend. | **N/A here** |
| Background jobs | `Muonroi.BackgroundJobs.*` (Hangfire/Quartz) | Out of scope; schedule workflow runs in the backend. | **N/A here** |
| Feature flags | `Muonroi.RuleEngine.Core` flags, `Muonroi.AspNetCore` `FeatureFlagFilter`, Governance `FeatureTierMap` | License `feature[]` claims already gate UI; richer flags stay host-side. | **Plan** |
| Settings | `Muonroi.EntityFrameworkCore.Configuration`, `ResourceSetting` | Options bind from `IConfiguration`, so any configuration provider works. | **Delegated** |
| Audit | `Muonroi.Data.Abstractions` (`IAuditable`), permission audit log | Activation issuance is not audited yet — log via `AuthorizeActivation` or middleware if required. | **Plan** |
| Secrets | `Muonroi.Secrets` (`ISecretProvider`) | Resolve the signing key through your secret provider into configuration/env. | **Delegated** |
| Storage / PDF / rules / quota / billing | `Muonroi.Pdf*`, `Muonroi.RuleEngine*`, `Muonroi.Quota.Abstractions`, `Muonroi.Billing.Abstractions` | Backend capabilities the contract nodes describe; not part of the host bridge. | **N/A here** |

### AuthZ adapter example

```csharp
builder.Services.AddMAuthorizationRuleEngine(/* … */);   // Muonroi.AuthZ
builder.Services.AddMuonroiUiEngine(builder.Configuration, options =>
{
    options.AuthorizeActivation = async (context, principal, ct) =>
    {
        var evaluator = context.RequestServices
            .GetRequiredService<IAuthorizationPolicyEvaluator>();
        var result = await evaluator.EvaluateAsync(new AuthorizationRuleContext
        {
            UserId = principal?.FindFirstValue("sub") ?? string.Empty,
            TenantId = principal?.FindFirstValue("tenant_id") ?? string.Empty,
            Resource = "ui-engine",
            Action = "activate",
            Roles = principal?.FindAll(ClaimTypes.Role).Select(c => c.Value).ToList() ?? []
        }, ct);
        return result.IsAuthorized;
    };
});
```

### Custom node catalog

Append host nodes to the default catalog, or replace it entirely:

```csharp
builder.Services.AddMuonroiUiEngine(builder.Configuration, options =>
{
    options.AdditionalNodes.Add(new MuonroiUiNodeDef
    {
        Type = "zalo-oa",
        Label = new("Gửi Zalo OA", "Send Zalo OA"),
        Group = new("Tích hợp", "Integrations"),
        Description = new("Gửi tin nhắn Zalo OA cho khách", "Send a Zalo OA message"),
        Ports = new MuonroiUiPorts
        {
            Inputs = [new MuonroiUiPort("input", "Đầu vào", "Input")],
            Outputs = [new MuonroiUiPort("output", "Tiếp theo", "Next")]
        },
        Config =
        [
            new MuonroiUiConfigField
            {
                Key = "templateId", Type = "select", Required = true,
                OptionsSource = "zaloTemplates",
                Label = new("Mẫu tin nhắn", "Message template"),
                Description = new("Mẫu đã duyệt trên Zalo OA", "Approved Zalo OA template")
            }
        ]
    });

    options.OptionsProvider = (_, _) => ValueTask.FromResult(
        (IDictionary<string, IReadOnlyList<MuonroiUiOption>>)new Dictionary<string, IReadOnlyList<MuonroiUiOption>>
        {
            ["zaloTemplates"] = [new() { Value = "ORDER_CONFIRMED", Label = new("Đơn đã xác nhận", "Order confirmed") }]
        });
});
```

The palette, canvas ports and config form pick the new node up with no
frontend change. Labels are localized (`vi`/`en`) and enum options carry
friendly labels so end users never see raw codes.

### Frontend

Either open `/api/ui/embed`, or install the components in your own app:

```bash
npm install @muonroi/ui-engine-components @muonroi/ui-engine-client @muonroi/ui-engine-contract
```

```html
<mu-node-palette contract-url="/api/ui/contract" lang="vi"></mu-node-palette>
<mu-workflow-canvas contract-url="/api/ui/contract" lang="vi"></mu-workflow-canvas>
<mu-properties-panel contract-url="/api/ui/contract" lang="vi"></mu-properties-panel>
<script type="module">
  import { defineMuComponents } from "@muonroi/ui-engine-components";
  defineMuComponents();
</script>
```

For offline/air-gapped hosts, self-host the three `dist/index.js` bundles and
set `ComponentsBundleUrl` / `ContractBundleUrl` / `ClientBundleUrl`.

## Integration notes (building-block ⇄ ui-engine, measured)

Written from actually composing the packages in the sample and tests
(building-block 3.0.0 from nuget.org, ui-engine host 0.2.0).

### What composed smoothly

- **Consistent 3.0.0 versioning on nuget.org** for every building-block
  package tried (`Governance`, `Auth`, `Tenancy.Core`, abstractions) — no
  version hunting.
- **DI discovery works as a seam.** `ILicenseGuard`, `ITenantContext`,
  `ICurrentUserContext` and `ITokenSigner` are all resolvable optionally;
  the host package degrades gracefully when they are absent, so non-building-block
  hosts are not forced into the ecosystem.
- **`LicenseState` maps 1:1** onto activation claims (`TrustedTier`,
  `Features`, `ExpiresAt`, `IsValid`/`IsExpired`), including the
  "expired ⇒ downgrade to Free" rule.
- **`ITokenSigner` is a real signing seam**: `HmacTokenSigner(key)` is a
  one-liner, and returning IdentityModel `SigningCredentials` let the host
  support both HS256 and RS256 without referencing Muonroi.Auth.
- **Claims/tenant flow**: principal claims → token claims, with
  `ITenantContext.TenantId` filling the gap, needed no translation layer.

### Friction found

- **Abstractions are `net8.0`-only** and pull `Microsoft.Extensions.* 10.0.3`
  transitively. A `net9.0` host still works, but a `net8.0;net9.0`
  multi-targeted consumer inherits the newer extensions stack.
- **No abstractions-only AuthZ package.** `IAuthorizationPolicyEvaluator`
  lives in `Muonroi.AuthZ`, which pulls `Muonroi.RuleEngine.Runtime` and the
  SignalR client — too heavy as a hard dependency for a host bridge, hence
  the callback adapter instead of direct composition.
- **`ICurrentUserContext`/`MUserModel` carry no roles or permissions**, so
  identity sourced from building-block alone produces activation tokens
  without `role[]`/`permission[]`. Permissions exist elsewhere
  (`IPermissionProvider` defines them, `Muonroi.AspNetCore` `PermissionService`
  checks them) but nothing exposes "current user's permissions" as one call.
- **Two catalog concepts**: `Muonroi.UiEngine.Catalog`
  (`/api/v1/ui-engine/catalog/apis|rules|bindings|graph|snapshots`) vs the
  `UiContract` node catalog (`/api/ui/contract`). They overlap in intent
  (describe backend capabilities to the UI) but share no types.
- **Namespace/package mismatches**: `ILicenseGuard` is in package
  `Muonroi.Governance.Abstractions` but namespace `Muonroi.Governance.License`;
  `ITenantContext` exists in both `Muonroi.Tenancy.Abstractions` and a
  `Legacy` namespace; tenant registration is split across
  `Muonroi.Tenancy` (middleware), `Muonroi.Tenancy.Core` (`TenantContext`,
  `AddTenantContext` under `Legacy/`) with no single `AddMuonroiTenancy()`.
- **Claim-name conventions are not codified** in the abstractions
  (`tenant_id` vs `tenantId` vs `tid`), so consumers must probe several names.
- **`AddLicenseProtection` alone crashes at startup**:
  `Unable to resolve service for type 'IMJsonSerializeService' while attempting
  to activate 'LicenseStore'`. Other building-block packages
  (`RuleEngine.Runtime`, `UiEngine.Catalog`, …) `TryAddSingleton` that service
  in their registration extensions; `Muonroi.Governance` does not, and the
  failure only surfaces when the hosted validation service resolves the
  license state. Workaround (used in the sample):
  `services.AddSingleton<IMJsonSerializeService, MJsonSerializeService>();`
  before `AddLicenseProtection`. The alternative, `AddCoreServices(...)`,
  also wires Redis/logging/pagination — heavy for a minimal host.
- `AddLicenseProtection` binds section `LicenseConfigs` and registers hosted
  validation/refresh services — correct for production, but heavier than
  expected for a sample/demo host; there is no obvious
  `AddLicenseProtection(o => o.Free())` lightweight path.

### Suggested improvements

For muonroi-building-block:

1. Publish `Muonroi.AuthZ.Abstractions` (evaluator + context + result) so
   bridges can compose authorization without the rule-engine runtime.
2. Add roles/permissions to `ICurrentUserContext` (or an
   `ICurrentUserPermissions` service) so identity is complete in one place.
3. Codify claim names as constants in `Muonroi.Core.Abstractions`
   (e.g. `MuonroiClaimTypes.TenantId = "tenant_id"`).
4. `AddLicenseProtection` should `TryAddSingleton<IMJsonSerializeService, MJsonSerializeService>()`
   like the other registration extensions (startup crash otherwise).
5. One `AddMuonroiTenancy(configuration)` + `UseMuonroiTenancy()` entry point;
   retire the `Legacy` duplicates.
6. Multi-target abstractions (`net8.0;net9.0`) and align
   `Microsoft.Extensions.*` versions with the TFM.
7. Converge `Muonroi.UiEngine.Catalog` and the `UiContract` catalog: either
   emit `UiContract` nodes from the catalog scan, or document the split.

For muonroi-ui-engine:

1. When `Muonroi.AuthZ.Abstractions` exists, compose it directly and keep
   `AuthorizeActivation` as the escape hatch.
2. Add an audit hook for activation issuance (building-block audit log).
3. Generate the C# contract types from the TypeScript contract schema to
   prevent drift.

## Publishing this package (maintainers)

There is currently **no NuGet publish workflow** in this repo (CI builds/tests
`.NET`; `publish-npm.yml` covers npm only). To publish manually:

```bash
dotnet pack src/Muonroi.Ui.Engine.Mvc -c Release -o artifacts
dotnet nuget push artifacts/Muonroi.Ui.Engine.Mvc.<version>.nupkg \
  --api-key "$NUGET_API_KEY" --source https://api.nuget.org/v3/index.json
```

Or add a workflow mirroring `publish-npm.yml`: on tag `v*.*.*`, setup .NET 9,
`dotnet pack`, then `dotnet nuget push` with a `NUGET_API_KEY` repository
secret (skip if the version already exists). Do not publish without the key
owner's go-ahead; bump `<Version>` in the csproj first.
