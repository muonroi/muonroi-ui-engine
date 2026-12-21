using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
using Muonroi.Core.Abstractions.Interfaces;
using Muonroi.Governance.License;
using Muonroi.Tenancy.Abstractions;

namespace Muonroi.Ui.Engine.Mvc;

/// <summary>
/// Thin adapters over muonroi-building-block abstractions. When the host has
/// registered the building-block packages (Muonroi.Governance,
/// Muonroi.Tenancy, Muonroi.Auth, …), this package reuses them instead of
/// re-implementing license/tenant/identity/signing. Every lookup is optional:
/// a host without building-block falls back to options/callbacks.
/// </summary>
internal static class BuildingBlockCompose
{
    /// <summary>
    /// Identity resolution order: host <see cref="MuonroiUiEngineOptions.Authenticate"/>
    /// callback → authenticated <see cref="HttpContext.User"/> (host auth
    /// middleware) → building-block <see cref="ICurrentUserContext"/>.
    /// Tenant falls back to building-block <see cref="ITenantContext"/>.
    /// </summary>
    public static async ValueTask<(ClaimsPrincipal? Principal, MuonroiIdentity Identity)> ResolveIdentityAsync(
        HttpContext context, MuonroiUiEngineOptions options, CancellationToken cancellationToken)
    {
        ClaimsPrincipal? principal = options.Authenticate is not null
            ? await options.Authenticate(context, cancellationToken)
            : context.User.Identity?.IsAuthenticated == true ? context.User : null;

        MuonroiIdentity identity = MuonroiIdentity.FromPrincipal(principal);

        if (principal is null)
        {
            var currentUser = context.RequestServices.GetService<ICurrentUserContext>()?.CurrentUser;
            if (currentUser is not null && !string.IsNullOrWhiteSpace(currentUser.UserGuid))
            {
                identity = identity with
                {
                    Subject = currentUser.UserGuid,
                    Name = FirstNonEmpty(currentUser.Name, currentUser.Username, currentUser.Email),
                    TenantId = currentUser.TenantId
                };
                principal = new ClaimsPrincipal(new ClaimsIdentity(
                    [new Claim("sub", currentUser.UserGuid)], "MuonroiCurrentUser"));
            }
        }

        if (string.IsNullOrWhiteSpace(identity.TenantId))
        {
            string? tenantId = context.RequestServices.GetService<ITenantContext>()?.TenantId;
            if (!string.IsNullOrWhiteSpace(tenantId))
            {
                identity = identity with { TenantId = tenantId };
            }
        }

        return (principal, identity);
    }

    /// <summary>
    /// License resolution order: host callback → building-block
    /// <see cref="ILicenseGuard"/> (Muonroi.Governance) → static options.
    /// An expired/invalid guard state is downgraded to Free so a lapsed
    /// license never mints an elevated activation token.
    /// </summary>
    public static async ValueTask<MuonroiLicenseInfo> ResolveLicenseAsync(
        HttpContext context, MuonroiUiEngineOptions options, CancellationToken cancellationToken)
    {
        if (options.LicenseProvider is not null)
        {
            MuonroiLicenseInfo? provided = await options.LicenseProvider(context, cancellationToken);
            if (provided is not null)
            {
                return provided;
            }
        }

        ILicenseGuard? guard = context.RequestServices.GetService<ILicenseGuard>();
        if (guard is not null)
        {
            LicenseState state = guard.Current;
            bool usable = state.IsValid && !state.IsExpired;
            return new MuonroiLicenseInfo
            {
                Tier = usable ? state.TrustedTier.ToString() : nameof(LicenseTier.Free),
                Edition = options.Edition,
                Features = usable ? state.Features ?? [] : [],
                ExpiresAt = state.ExpiresAt
            };
        }

        return new MuonroiLicenseInfo
        {
            Tier = options.LicenseTier,
            Edition = options.Edition,
            Features = options.LicenseFeatures
        };
    }

    /// <summary>
    /// Signing resolution order: explicit options/environment key (HS256) →
    /// building-block <see cref="ITokenSigner"/> (Muonroi.Auth
    /// HmacTokenSigner/RsaTokenSigner). Returns null when neither is usable.
    /// </summary>
    public static SigningMaterial? ResolveSigning(HttpContext context, MuonroiUiEngineOptions options)
    {
        string? key = options.ResolveSigningKey();
        if (ActivationTokenIssuer.IsKeyUsable(key))
        {
            return SigningMaterial.Hs256(key!);
        }

        ITokenSigner? signer = context.RequestServices.GetService<ITokenSigner>();
        if (signer is null)
        {
            return null;
        }

        SigningCredentials credentials = signer.GetCredentials();
        return credentials.Key switch
        {
            SymmetricSecurityKey symmetric when symmetric.Key.Length >= ActivationTokenIssuer.MinimumKeyBytes
                => new SigningMaterial("HS256", symmetric.Key, null),
            RsaSecurityKey rsa when rsa.PrivateKeyStatus == PrivateKeyStatus.Exists && rsa.Rsa is not null
                => new SigningMaterial("RS256", null, rsa.Rsa),
            _ => null
        };
    }

    private static string? FirstNonEmpty(params string?[] values) =>
        values.FirstOrDefault(v => !string.IsNullOrWhiteSpace(v));
}
