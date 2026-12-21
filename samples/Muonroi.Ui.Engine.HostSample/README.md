# Muonroi UI Engine — .NET host sample

Proves the two-line integration and composition with muonroi-building-block
(`Muonroi.Governance` license, `Muonroi.Auth` token signer, `Muonroi.Tenancy.Core`
tenant context). The only demo-only code is the `X-Demo-User` auth callback —
a real host deletes it and uses its own auth middleware.

```bash
dotnet run --project samples/Muonroi.Ui.Engine.HostSample
```

Then:

```bash
curl http://localhost:5000/api/ui/contract
curl -X POST http://localhost:5000/api/ui/activation-token                        # 401
curl -X POST -H "X-Demo-User: demo" http://localhost:5000/api/ui/activation-token  # 200 + JWT
open http://localhost:5000/   # embed page (palette + canvas + properties)
```

See [docs/host-integration.md](../../docs/host-integration.md).
