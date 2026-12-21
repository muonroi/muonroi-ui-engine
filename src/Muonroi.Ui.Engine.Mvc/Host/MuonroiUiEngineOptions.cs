using System.Security.Claims;
using Microsoft.AspNetCore.Http;

namespace Muonroi.Ui.Engine.Mvc;

/// <summary>
/// License/edition information the host reports for the current request.
/// The host owns licensing: return the tier your license server granted,
/// never a value taken from the request.
/// </summary>
public sealed class MuonroiLicenseInfo
{
    /// <summary>License tier, e.g. "Free", "Professional", "Enterprise".</summary>
    public string Tier { get; set; } = "Free";

    /// <summary>Optional SaaS edition name; defaults to <see cref="Tier"/> in tokens.</summary>
    public string? Edition { get; set; }

    /// <summary>Feature keys granted by the license, e.g. "workflow", "pdf".</summary>
    public IReadOnlyList<string> Features { get; set; } = [];

    /// <summary>Optional license expiry; informational, token lifetime is separate.</summary>
    public DateTimeOffset? ExpiresAt { get; set; }
}

/// <summary>One dynamic option (value + localized label) for <c>GET {prefix}/options</c>.</summary>
public sealed class MuonroiUiOption
{
    /// <summary>Stored value.</summary>
    public string Value { get; set; } = string.Empty;

    /// <summary>Display label.</summary>
    public MuonroiLocalizedText Label { get; set; } = new();
}

/// <summary>
/// Options for <see cref="MuonroiUiEngineHostExtensions.AddMuonroiUiEngine(Microsoft.Extensions.DependencyInjection.IServiceCollection, Action{MuonroiUiEngineOptions}?)"/>.
/// Everything has a sensible default; the only value a real host must supply
/// is <see cref="SigningKey"/> (directly, via configuration, or via the
/// environment variable named by <see cref="SigningKeyEnvironmentVariable"/>).
/// </summary>
public sealed class MuonroiUiEngineOptions
{
    /// <summary>
    /// Route prefix the endpoints are mounted under. Default <c>/api/ui</c>,
    /// which matches the paths hard-coded in <c>@muonroi/ui-engine-client</c>.
    /// </summary>
    public string RoutePrefix { get; set; } = "/api/ui";

    /// <summary>Application id stamped into the contract and activation token.</summary>
    public string? AppId { get; set; }

    /// <summary>Default UI locale ("vi" or "en"). Default "vi".</summary>
    public string DefaultLocale { get; set; } = "vi";

    /// <summary>
    /// HS256 signing key for activation tokens (at least 32 UTF-8 bytes).
    /// Keep it in configuration/environment/secret store — never in source.
    /// When null, the environment variable named by
    /// <see cref="SigningKeyEnvironmentVariable"/> is used.
    /// </summary>
    public string? SigningKey { get; set; }

    /// <summary>Environment variable read when <see cref="SigningKey"/> is null.</summary>
    public string SigningKeyEnvironmentVariable { get; set; } = "MUONROI_UI_SIGNING_KEY";

    /// <summary>Activation-token lifetime. Default 15 minutes.</summary>
    public TimeSpan TokenLifetime { get; set; } = TimeSpan.FromMinutes(15);

    /// <summary>JWT issuer (<c>iss</c>) claim. Default "muonroi-ui-engine".</summary>
    public string Issuer { get; set; } = "muonroi-ui-engine";

    /// <summary>JWT audience (<c>aud</c>) claim. Default "muonroi-ui".</summary>
    public string Audience { get; set; } = "muonroi-ui";

    /// <summary>Static license tier used when <see cref="LicenseProvider"/> is not set.</summary>
    public string LicenseTier { get; set; } = "Free";

    /// <summary>Static edition used when <see cref="LicenseProvider"/> is not set.</summary>
    public string? Edition { get; set; }

    /// <summary>Static license features used when <see cref="LicenseProvider"/> is not set.</summary>
    public IReadOnlyList<string> LicenseFeatures { get; set; } = [];

    /// <summary>
    /// Per-request license lookup (tier/features for the caller's tenant).
    /// Return null to fall back to the static <see cref="LicenseTier"/> values.
    /// </summary>
    public Func<HttpContext, CancellationToken, ValueTask<MuonroiLicenseInfo?>>? LicenseProvider { get; set; }

    /// <summary>
    /// Host authentication callback. The host owns auth — this package never
    /// invents credentials. Return the authenticated principal, or null for
    /// anonymous. When not set, <see cref="HttpContext.User"/> is used if it
    /// is authenticated (the normal cookie/JWT middleware case), so most
    /// hosts need no callback at all.
    /// </summary>
    public Func<HttpContext, CancellationToken, ValueTask<ClaimsPrincipal?>>? Authenticate { get; set; }

    /// <summary>
    /// When true (default), <c>POST {prefix}/activation-token</c> returns 401
    /// for anonymous callers. Only disable for a fully public demo.
    /// </summary>
    public bool RequireAuthenticationForActivation { get; set; } = true;

    /// <summary>
    /// Optional permission claim required to obtain an activation token
    /// (403 when missing), e.g. "ui.workflow.edit". Permissions come from the
    /// host principal's <c>permission</c> claims — in a Muonroi host these are
    /// issued by Muonroi.Auth / checked by Muonroi.AuthZ.
    /// </summary>
    public string? RequiredPermission { get; set; }

    /// <summary>
    /// Optional authorization callback evaluated after authentication
    /// (return false for 403). This is the Muonroi.AuthZ seam: resolve
    /// <c>IAuthorizationPolicyEvaluator</c> from
    /// <see cref="HttpContext.RequestServices"/> and evaluate an
    /// <c>AuthorizationRuleContext</c> (resource "ui-engine", action
    /// "activate") so rule-engine policies decide, instead of hand-rolled
    /// checks in this package. See docs/host-integration.md.
    /// </summary>
    public Func<HttpContext, ClaimsPrincipal?, CancellationToken, ValueTask<bool>>? AuthorizeActivation { get; set; }

    /// <summary>
    /// Full node-catalog override for <c>GET {prefix}/contract</c>. When not
    /// set, the built-in default catalog plus <see cref="AdditionalNodes"/>
    /// is served.
    /// </summary>
    public Func<HttpContext, CancellationToken, ValueTask<MuonroiUiContract>>? CatalogProvider { get; set; }

    /// <summary>Extra node definitions appended to the default catalog.</summary>
    public IList<MuonroiUiNodeDef> AdditionalNodes { get; } = [];

    /// <summary>
    /// Dynamic option sources for <c>GET {prefix}/options</c>, keyed by the
    /// <c>optionsSource</c> name used in contract config fields
    /// (e.g. "decisionTables", "pdfTemplates").
    /// </summary>
    public Func<HttpContext, CancellationToken, ValueTask<IDictionary<string, IReadOnlyList<MuonroiUiOption>>>>? OptionsProvider { get; set; }

    /// <summary>Serve the small embed demo page at <c>GET {prefix}/embed</c>. Default true.</summary>
    public bool EnableEmbedPage { get; set; } = true;

    /// <summary>
    /// URL of the <c>@muonroi/ui-engine-components</c> ESM bundle used by the
    /// embed page. Default: jsDelivr CDN for <see cref="ComponentsVersion"/>.
    /// Point it at a self-hosted copy for offline/air-gapped hosts.
    /// </summary>
    public string? ComponentsBundleUrl { get; set; }

    /// <summary>CDN version of <c>@muonroi/ui-engine-components</c> for the embed page.</summary>
    public string ComponentsVersion { get; set; } = "0.5.1";

    /// <summary>CDN version of <c>@muonroi/ui-engine-contract</c> for the embed page import map.</summary>
    public string ContractVersion { get; set; } = "0.3.0";

    /// <summary>CDN version of <c>@muonroi/ui-engine-client</c> for the embed page import map.</summary>
    public string ClientVersion { get; set; } = "0.4.0";

    /// <summary>Self-hosted contract bundle URL override for the embed page import map.</summary>
    public string? ContractBundleUrl { get; set; }

    /// <summary>Self-hosted client bundle URL override for the embed page import map.</summary>
    public string? ClientBundleUrl { get; set; }

    internal string NormalizedPrefix
    {
        get
        {
            string prefix = (RoutePrefix ?? string.Empty).Trim();
            if (prefix.Length == 0 || prefix == "/")
            {
                return string.Empty;
            }

            if (!prefix.StartsWith('/'))
            {
                prefix = "/" + prefix;
            }

            return prefix.TrimEnd('/');
        }
    }

    internal string? ResolveSigningKey() =>
        !string.IsNullOrWhiteSpace(SigningKey)
            ? SigningKey
            : Environment.GetEnvironmentVariable(SigningKeyEnvironmentVariable);
}
