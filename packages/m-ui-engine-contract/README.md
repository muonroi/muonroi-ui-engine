# @muonroi/ui-engine-contract

OSS contract package for Muonroi UI Engine: the `UiContract` types a backend
publishes at `GET /api/ui/contract`, dependency-free validation, an ETag-aware
loader, and palette helpers. No runtime dependencies; usable from Studio, a
customer frontend, or an AI agent that needs to know which nodes exist.

## Usage

```ts
import { loadContract, paletteGroups, nodeByType } from "@muonroi/ui-engine-contract";

const { contract, fromCache } = await loadContract("https://demo.example.com/api/ui/contract", {
  headers: { "X-Api-Key": process.env.MUONROI_API_KEY ?? "" }
});
for (const { group, nodes } of paletteGroups(contract)) {
  console.log(group.en, nodes.map((n) => n.type));
}
console.log(nodeByType(contract, "condition")?.config);
console.log(contract.factRules, contract.errorCodes, fromCache);
```

## API

- Types: `LocalizedText`, `UiPort`, `UiConfigField`, `UiNodeDef`, `UiContract`.
- `CONTRACT_VERSION_SUPPORTED` (`"1.0"`) and `uiContractJsonSchema` (JSON Schema object).
- `validateContract(data)` → `{ valid, errors }`; `assertContract(data)` throws with all errors.
- `loadContract(url, opts?)` → `{ contract, etag, fromCache }`. Sends
  `If-None-Match` from an in-memory cache (pass `cache: false` or your own
  Map-like store), returns the cached contract on 304, validates the payload,
  and throws a clear error on an unsupported contract major version
  (`expectedMajor` overrides the supported major).
- Helpers: `nodeByType(contract, type)`, `paletteGroups(contract)` (order-preserving).

## Framework-agnostic core

This package is part of the framework-agnostic TypeScript core: zero framework
dependencies (no React/Angular/Vue), works in vanilla browser and Node
(`fetch` is injectable; no DOM-only APIs in core logic), and ships dual
ESM (`dist/index.js`) + CJS (`dist/index.cjs`) + types with
`sideEffects: false` for tree-shaking. The React/Angular adapter packages are
thin adapter shells over this core — any UI framework (or none) can use it
directly.
