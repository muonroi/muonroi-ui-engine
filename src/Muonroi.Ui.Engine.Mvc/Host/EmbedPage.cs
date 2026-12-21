using System.Text.Encodings.Web;

namespace Muonroi.Ui.Engine.Mvc;

/// <summary>
/// Builds the small framework-free embed demo page served at
/// <c>GET {prefix}/embed</c>. It loads the OSS Web Components from CDN
/// (jsDelivr) by default; set the bundle-url options to self-hosted copies
/// for offline hosts, or copy this page into your own frontend and install
/// the packages from npm instead.
/// </summary>
internal static class EmbedPage
{
    public static string Build(MuonroiUiEngineOptions options)
    {
        string prefix = options.NormalizedPrefix;
        string contractUrl = $"{prefix}/contract";
        string componentsUrl = options.ComponentsBundleUrl
            ?? $"https://cdn.jsdelivr.net/npm/@muonroi/ui-engine-components@{options.ComponentsVersion}/dist/index.js";
        string contractBundleUrl = options.ContractBundleUrl
            ?? $"https://cdn.jsdelivr.net/npm/@muonroi/ui-engine-contract@{options.ContractVersion}/dist/index.js";
        string clientBundleUrl = options.ClientBundleUrl
            ?? $"https://cdn.jsdelivr.net/npm/@muonroi/ui-engine-client@{options.ClientVersion}/dist/index.js";
        string lang = HtmlEncoder.Default.Encode(options.DefaultLocale);
        string contract = HtmlEncoder.Default.Encode(contractUrl);

        return $$$"""
        <!DOCTYPE html>
        <html lang="{{{lang}}}">
        <head>
        <meta charset="utf-8"/>
        <meta name="viewport" content="width=device-width, initial-scale=1"/>
        <title>Muonroi UI Engine — embed</title>
        <style>
          body { margin:0; font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; background:#f4f7f7; color:#1d2a2a; }
          .page { padding:18px; }
          .grid { display:grid; grid-template-columns:270px minmax(0,1fr) 330px; gap:14px; align-items:start; }
          .card { background:#fff; border-radius:14px; padding:16px; box-shadow:0 1px 5px rgba(0,0,0,.08); }
          .card h2 { font-size:16px; margin:0 0 10px; }
          mu-workflow-canvas { height:560px; }
          .muted { color:#5b6b6b; font-size:13.5px; line-height:1.55; }
          pre { background:#0b3d3d; color:#d9f2f2; border-radius:12px; padding:14px; overflow:auto; font-size:12.5px; max-height:300px; }
          @media (max-width:1000px) { .grid { grid-template-columns:1fr; } }
        </style>
        <script type="importmap">
        {"imports": {
          "@muonroi/ui-engine-contract": "{{{HtmlEncoder.Default.Encode(contractBundleUrl)}}}",
          "@muonroi/ui-engine-client": "{{{HtmlEncoder.Default.Encode(clientBundleUrl)}}}",
          "@muonroi/ui-engine-components": "{{{HtmlEncoder.Default.Encode(componentsUrl)}}}"
        }}
        </script>
        </head>
        <body>
        <div class="page">
          <p class="muted">Muonroi Web Components embedded without a framework. The palette, canvas ports and
            config forms are driven by this host's contract (<code>{{{contract}}}</code>).
            Activation tokens are issued by <code>POST {{{HtmlEncoder.Default.Encode(prefix)}}}/activation-token</code>
            and require the host's own login.</p>
          <div class="grid">
            <section class="card"><h2>Nodes</h2>
              <mu-node-palette id="palette" lang="{{{lang}}}" contract-url="{{{contract}}}"></mu-node-palette></section>
            <section class="card"><h2>Workflow</h2>
              <mu-workflow-canvas id="canvas" lang="{{{lang}}}" contract-url="{{{contract}}}"></mu-workflow-canvas></section>
            <section class="card"><h2>Properties</h2>
              <mu-properties-panel id="panel" lang="{{{lang}}}" contract-url="{{{contract}}}"></mu-properties-panel>
              <h2 style="margin-top:18px">Graph JSON</h2><pre id="graphOut">{ "nodes": [], "edges": [] }</pre></section>
          </div>
        </div>
        <script type="module">
          import { defineMuComponents, updateNodeConfig } from "@muonroi/ui-engine-components";
          defineMuComponents();
          const palette = document.querySelector("#palette");
          const canvas = document.querySelector("#canvas");
          const panel = document.querySelector("#panel");
          const out = document.querySelector("#graphOut");
          canvas.graph = { nodes: [], edges: [] };
          palette.addEventListener("add-node", (e) => canvas.addNodeByType(e.detail.type));
          canvas.addEventListener("select", (e) => { panel.node = e.detail.node; });
          canvas.addEventListener("change", (e) => { out.textContent = JSON.stringify(e.detail.graph, null, 2); });
          panel.addEventListener("change", (e) => {
            canvas.graph = updateNodeConfig(canvas.graph, e.detail.nodeId, e.detail.config);
            out.textContent = JSON.stringify(canvas.graph, null, 2);
          });
        </script>
        </body>
        </html>
        """;
    }
}
