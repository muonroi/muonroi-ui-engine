using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace Muonroi.Ui.Engine.Mvc;

/// <summary>
/// One-line ASP.NET Core host integration for the Muonroi UI contract:
/// <code>
/// builder.Services.AddMuonroiUiEngine(builder.Configuration);
/// app.MapMuonroiUiEngine();
/// </code>
/// Mounts <c>GET {prefix}/contract</c>, <c>POST {prefix}/activation-token</c>,
/// <c>GET {prefix}/activation-status</c>, <c>GET {prefix}/options</c> and
/// <c>GET {prefix}/embed</c> (default prefix <c>/api/ui</c>). Auth, tenancy,
/// licensing and token signing are delegated to the host — and, when present,
/// to muonroi-building-block (Muonroi.Governance / Muonroi.Tenancy /
/// Muonroi.Auth / Muonroi.AuthZ) — never re-implemented here.
/// </summary>
public static class MuonroiUiEngineHostExtensions
{
    internal static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    /// <summary>Registers Muonroi UI Engine host services.</summary>
    public static IServiceCollection AddMuonroiUiEngine(
        this IServiceCollection services,
        Action<MuonroiUiEngineOptions>? configure = null)
    {
        var options = new MuonroiUiEngineOptions();
        configure?.Invoke(options);
        return services.AddMuonroiUiEngine(options);
    }

    /// <summary>
    /// Registers Muonroi UI Engine host services, binding the
    /// <c>MuonroiUiEngine</c> configuration section (RoutePrefix, AppId,
    /// DefaultLocale, SigningKey, LicenseTier, Edition, TokenLifetimeMinutes,
    /// ComponentsVersion, …) before applying <paramref name="configure"/>.
    /// </summary>
    public static IServiceCollection AddMuonroiUiEngine(
        this IServiceCollection services,
        IConfiguration configuration,
        Action<MuonroiUiEngineOptions>? configure = null)
    {
        var options = new MuonroiUiEngineOptions();
        BindConfiguration(options, configuration.GetSection("MuonroiUiEngine"));
        configure?.Invoke(options);
        return services.AddMuonroiUiEngine(options);
    }

    private static IServiceCollection AddMuonroiUiEngine(
        this IServiceCollection services, MuonroiUiEngineOptions options)
    {
        if (options.TokenLifetime <= TimeSpan.Zero)
        {
            throw new ArgumentOutOfRangeException(
                nameof(options.TokenLifetime), "TokenLifetime must be positive.");
        }

        services.AddSingleton(options);
        services.AddSingleton<IOptions<MuonroiUiEngineOptions>>(Options.Create(options));
        return services;
    }

    private static void BindConfiguration(MuonroiUiEngineOptions options, IConfiguration section)
    {
        options.RoutePrefix = section["RoutePrefix"] ?? options.RoutePrefix;
        options.AppId = section["AppId"] ?? options.AppId;
        options.DefaultLocale = section["DefaultLocale"] ?? options.DefaultLocale;
        options.SigningKey = section["SigningKey"] ?? options.SigningKey;
        options.SigningKeyEnvironmentVariable =
            section["SigningKeyEnvironmentVariable"] ?? options.SigningKeyEnvironmentVariable;
        options.LicenseTier = section["LicenseTier"] ?? options.LicenseTier;
        options.Edition = section["Edition"] ?? options.Edition;
        options.Issuer = section["Issuer"] ?? options.Issuer;
        options.Audience = section["Audience"] ?? options.Audience;
        options.ComponentsVersion = section["ComponentsVersion"] ?? options.ComponentsVersion;
        options.ComponentsBundleUrl = section["ComponentsBundleUrl"] ?? options.ComponentsBundleUrl;
        if (double.TryParse(section["TokenLifetimeMinutes"], out double minutes) && minutes > 0)
        {
            options.TokenLifetime = TimeSpan.FromMinutes(minutes);
        }

        if (bool.TryParse(section["RequireAuthenticationForActivation"], out bool requireAuth))
        {
            options.RequireAuthenticationForActivation = requireAuth;
        }

        string[] features = section.GetSection("LicenseFeatures").GetChildren()
            .Select(child => child.Value).OfType<string>().ToArray();
        if (features.Length > 0)
        {
            options.LicenseFeatures = features;
        }
    }

    /// <summary>
    /// Mounts the Muonroi UI Engine endpoints. Requires
    /// <see cref="AddMuonroiUiEngine(IServiceCollection, Action{MuonroiUiEngineOptions}?)"/>
    /// (without it, defaults are used). Place after the host's authentication
    /// middleware so <see cref="HttpContext.User"/> is populated.
    /// </summary>
    /// <param name="app">The endpoint route builder (usually the WebApplication).</param>
    /// <param name="routePrefix">Optional prefix override; defaults to the configured prefix.</param>
    public static IEndpointRouteBuilder MapMuonroiUiEngine(
        this IEndpointRouteBuilder app, string? routePrefix = null)
    {
        MuonroiUiEngineOptions options =
            app.ServiceProvider.GetService<MuonroiUiEngineOptions>() ?? new MuonroiUiEngineOptions();
        if (!string.IsNullOrWhiteSpace(routePrefix))
        {
            options = CloneWithPrefix(options, routePrefix);
        }

        string prefix = options.NormalizedPrefix;
        app.MapGet($"{prefix}/contract", (HttpContext ctx) => ContractAsync(ctx, options))
            .WithName("MuonroiUiContract");
        app.MapPost($"{prefix}/activation-token", (HttpContext ctx) => ActivationTokenAsync(ctx, options))
            .WithName("MuonroiUiActivationToken");
        app.MapGet($"{prefix}/activation-status", (HttpContext ctx) => ActivationStatusAsync(ctx, options))
            .WithName("MuonroiUiActivationStatus");
        app.MapGet($"{prefix}/options", (HttpContext ctx) => OptionsAsync(ctx, options))
            .WithName("MuonroiUiOptions");
        if (options.EnableEmbedPage)
        {
            app.MapGet($"{prefix}/embed", () => Results.Content(
                EmbedPage.Build(options), "text/html; charset=utf-8"))
                .WithName("MuonroiUiEmbed");
        }

        return app;
    }

    private static MuonroiUiEngineOptions CloneWithPrefix(MuonroiUiEngineOptions source, string prefix)
    {
        // Shallow copy via JSON would drop callbacks; copy fields explicitly.
        var clone = new MuonroiUiEngineOptions
        {
            RoutePrefix = prefix,
            AppId = source.AppId,
            DefaultLocale = source.DefaultLocale,
            SigningKey = source.SigningKey,
            SigningKeyEnvironmentVariable = source.SigningKeyEnvironmentVariable,
            TokenLifetime = source.TokenLifetime,
            Issuer = source.Issuer,
            Audience = source.Audience,
            LicenseTier = source.LicenseTier,
            Edition = source.Edition,
            LicenseFeatures = source.LicenseFeatures,
            LicenseProvider = source.LicenseProvider,
            Authenticate = source.Authenticate,
            RequireAuthenticationForActivation = source.RequireAuthenticationForActivation,
            RequiredPermission = source.RequiredPermission,
            AuthorizeActivation = source.AuthorizeActivation,
            CatalogProvider = source.CatalogProvider,
            OptionsProvider = source.OptionsProvider,
            EnableEmbedPage = source.EnableEmbedPage,
            ComponentsBundleUrl = source.ComponentsBundleUrl,
            ComponentsVersion = source.ComponentsVersion,
            ContractVersion = source.ContractVersion,
            ClientVersion = source.ClientVersion,
            ContractBundleUrl = source.ContractBundleUrl,
            ClientBundleUrl = source.ClientBundleUrl
        };
        foreach (MuonroiUiNodeDef node in source.AdditionalNodes)
        {
            clone.AdditionalNodes.Add(node);
        }

        return clone;
    }

    private static async Task ContractAsync(HttpContext context, MuonroiUiEngineOptions options)
    {
        MuonroiUiContract contract;
        if (options.CatalogProvider is not null)
        {
            contract = await options.CatalogProvider(context, context.RequestAborted);
        }
        else
        {
            contract = MuonroiDefaultCatalog.Create(options.AppId);
            foreach (MuonroiUiNodeDef node in options.AdditionalNodes)
            {
                contract.Nodes.Add(node);
            }
        }

        contract.AppId ??= options.AppId;
        byte[] body = JsonSerializer.SerializeToUtf8Bytes(contract, JsonOptions);
        string etag = $"\"{Convert.ToHexString(SHA256.HashData(body)).ToLowerInvariant()}\"";
        context.Response.Headers.ETag = etag;
        context.Response.Headers.CacheControl = "public, max-age=60";

        string? ifNoneMatch = context.Request.Headers.IfNoneMatch;
        if (ifNoneMatch is not null &&
            (ifNoneMatch.Contains(etag, StringComparison.Ordinal) || ifNoneMatch.Trim() == "*"))
        {
            context.Response.StatusCode = StatusCodes.Status304NotModified;
            return;
        }

        context.Response.ContentType = "application/json; charset=utf-8";
        await context.Response.Body.WriteAsync(body, context.RequestAborted);
    }

    private static async Task ActivationTokenAsync(HttpContext context, MuonroiUiEngineOptions options)
    {
        (ClaimsPrincipal? principal, MuonroiIdentity identity) =
            await BuildingBlockCompose.ResolveIdentityAsync(context, options, context.RequestAborted);

        if (options.RequireAuthenticationForActivation && principal is null)
        {
            await WriteErrorAsync(context, StatusCodes.Status401Unauthorized, "unauthorized",
                "You need to sign in to continue.");
            return;
        }

        if (!string.IsNullOrWhiteSpace(options.RequiredPermission) &&
            !identity.Permissions.Contains(options.RequiredPermission, StringComparer.Ordinal))
        {
            await WriteErrorAsync(context, StatusCodes.Status403Forbidden, "forbidden",
                $"Missing required permission '{options.RequiredPermission}'.");
            return;
        }

        if (options.AuthorizeActivation is not null &&
            !await options.AuthorizeActivation(context, principal, context.RequestAborted))
        {
            await WriteErrorAsync(context, StatusCodes.Status403Forbidden, "forbidden",
                "Activation is not allowed for this user.");
            return;
        }

        SigningMaterial? signing = BuildingBlockCompose.ResolveSigning(context, options);
        if (signing is null)
        {
            await WriteErrorAsync(context, StatusCodes.Status500InternalServerError,
                "signing_key_not_configured",
                $"Set MuonroiUiEngine:SigningKey, the {options.SigningKeyEnvironmentVariable} " +
                "environment variable (at least 32 bytes), or register a Muonroi.Auth ITokenSigner.");
            return;
        }

        MuonroiLicenseInfo license =
            await BuildingBlockCompose.ResolveLicenseAsync(context, options, context.RequestAborted);
        (string token, DateTimeOffset expiresAt) = ActivationTokenIssuer.Issue(
            options, identity, license, signing, DateTimeOffset.UtcNow);

        await WriteJsonAsync(context, new
        {
            token,
            activationToken = token,
            tokenType = "Bearer",
            expiresAt = expiresAt.ToString("O"),
            tier = license.Tier,
            edition = license.Edition ?? options.Edition ?? license.Tier,
            features = license.Features,
            tenantId = identity.TenantId,
            roles = identity.Roles,
            permissions = identity.Permissions
        });
    }

    private static async Task ActivationStatusAsync(HttpContext context, MuonroiUiEngineOptions options)
    {
        (ClaimsPrincipal? principal, MuonroiIdentity identity) =
            await BuildingBlockCompose.ResolveIdentityAsync(context, options, context.RequestAborted);
        MuonroiLicenseInfo license;
        try
        {
            license = await BuildingBlockCompose.ResolveLicenseAsync(context, options, context.RequestAborted);
        }
        catch (Exception)
        {
            // Status must stay answerable for anonymous callers even when a
            // host license provider assumes an authenticated tenant.
            license = new MuonroiLicenseInfo { Tier = options.LicenseTier, Features = options.LicenseFeatures };
        }

        await WriteJsonAsync(context, new
        {
            authenticated = principal is not null,
            tier = license.Tier,
            edition = license.Edition ?? options.Edition ?? license.Tier,
            features = license.Features,
            tenantId = identity.TenantId,
            roles = identity.Roles,
            permissions = identity.Permissions,
            defaultLocale = options.DefaultLocale
        });
    }

    private static async Task OptionsAsync(HttpContext context, MuonroiUiEngineOptions options)
    {
        IDictionary<string, IReadOnlyList<MuonroiUiOption>> sources =
            options.OptionsProvider is not null
                ? await options.OptionsProvider(context, context.RequestAborted)
                : new Dictionary<string, IReadOnlyList<MuonroiUiOption>>();
        string prefix = options.NormalizedPrefix;

        await WriteJsonAsync(context, new
        {
            appId = options.AppId,
            defaultLocale = options.DefaultLocale,
            routePrefix = prefix,
            contractUrl = $"{prefix}/contract",
            activationTokenUrl = $"{prefix}/activation-token",
            embedUrl = options.EnableEmbedPage ? $"{prefix}/embed" : null,
            components = new
            {
                package = "@muonroi/ui-engine-components",
                version = options.ComponentsVersion,
                bundleUrl = options.ComponentsBundleUrl
                    ?? $"https://cdn.jsdelivr.net/npm/@muonroi/ui-engine-components@{options.ComponentsVersion}/dist/index.js"
            },
            sources
        });
    }

    private static async Task WriteJsonAsync(HttpContext context, object payload)
    {
        context.Response.ContentType = "application/json; charset=utf-8";
        await context.Response.WriteAsync(
            JsonSerializer.Serialize(payload, JsonOptions), Encoding.UTF8, context.RequestAborted);
    }

    private static async Task WriteErrorAsync(HttpContext context, int status, string code, string message)
    {
        context.Response.StatusCode = status;
        await WriteJsonAsync(context, new { code, message });
    }
}
