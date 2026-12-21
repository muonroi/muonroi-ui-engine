# Muonroi.Ui.Engine Package Tiers

## OSS packages

- `@muonroi/ui-engine-core`
- `@muonroi/ui-engine-contract`
- `@muonroi/ui-engine-client`
- `@muonroi/ui-engine-components`
- `@muonroi/ui-engine-react`
- `@muonroi/ui-engine-angular`
- `Muonroi.Ui.Engine.Mvc`

## Commercial packages

- `@muonroi/ui-engine-rule-components`
- `@muonroi/ui-engine-signalr`
- `@muonroi/ui-engine-sync`

## Notes

- Dashboard applications are not part of this repo after the repo split.
- Commercial package source remains source-visible under the open-core model, but deployed services move to private repos.

## Development policy: single TypeScript core (2026-12-21)

Muonroi UI Engine is developed as **one framework-agnostic TypeScript core** that adapts
to the Muonroi BE; any UI, in any framework (or none), consumes the core directly.
Framework adapters are thin shells and receive **maintenance only** (bug fixes, security,
compatibility) — no new features. New capability lands in core/contract/client first,
as headless logic and, where a visual surface is needed, Web Components any framework can embed.

| Package | Status |
|---|---|
| `@muonroi/ui-engine-core` | **Active** — runtime/state/logic core |
| `@muonroi/ui-engine-contract` | **Active** — BE↔FE contract schema/types/loader |
| `@muonroi/ui-engine-client` | **Active** — typed BE client SDK |
| `@muonroi/ui-engine-components` | **Active** — OSS Web Components (workflow canvas, node palette, properties panel, SaaS app shell) over contract+client; framework-free, headless logic exported |
| `@muonroi/ui-engine-rule-components` | Active (commercial) — visual surfaces over core |
| `@muonroi/ui-engine-react` | Maintenance-only thin adapter |
| `@muonroi/ui-engine-angular` | Maintenance-only thin adapter |
| ~~`@muonroi/ui-engine-primeng`~~ | **Removed 2026-12-21** — use core/Web Components directly |
| ~~`@muonroi/ui-engine-rule-components-primeng`~~ | **Removed 2026-12-21** |
| `@muonroi/ui-engine-signalr`, `@muonroi/ui-engine-sync` | Logic folds into core client; packages maintenance-only |
| `Muonroi.Ui.Engine.Mvc` | BE host bridge; slimming in Phase 4 (`AddMuonroiUiEngine()`) |
