using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Muonroi.Ui.Engine.Mvc;

/// <summary>Identity facts copied from the host principal into the activation token.</summary>
internal sealed record MuonroiIdentity(
    string? Subject,
    string? Name,
    string? TenantId,
    IReadOnlyList<string> Roles,
    IReadOnlyList<string> Permissions)
{
    public static MuonroiIdentity FromPrincipal(ClaimsPrincipal? principal)
    {
        if (principal is null)
        {
            return new MuonroiIdentity(null, null, null, [], []);
        }

        string? First(params string[] types) =>
            types.Select(t => principal.FindFirstValue(t)).FirstOrDefault(v => !string.IsNullOrWhiteSpace(v));

        IReadOnlyList<string> All(params string[] types) => types
            .SelectMany(t => principal.FindAll(t).Select(c => c.Value))
            .Where(v => !string.IsNullOrWhiteSpace(v))
            .Distinct(StringComparer.Ordinal)
            .ToList();

        return new MuonroiIdentity(
            Subject: First(ClaimTypes.NameIdentifier, "sub", "user_id", "uid"),
            Name: First(ClaimTypes.Name, "name", ClaimTypes.Email, "email"),
            TenantId: First("tenant_id", "tenantId", "tenant", "tid"),
            Roles: All(ClaimTypes.Role, "role", "roles"),
            Permissions: All("permission", "permissions", "perm"));
    }
}

/// <summary>Signing material: HS256 shared key or RS256 RSA private key.</summary>
internal sealed record SigningMaterial(string Algorithm, byte[]? HmacKey, RSA? Rsa)
{
    public static SigningMaterial Hs256(string key) =>
        new("HS256", Encoding.UTF8.GetBytes(key), null);
}

/// <summary>
/// Minimal JWT issuer (HS256/RS256) built on the BCL. The key comes from
/// options/environment, or from the host's Muonroi.Auth <c>ITokenSigner</c>
/// when one is registered. Tokens are short-lived activation proofs for the
/// frontend components — not a replacement for the host's own auth session.
/// </summary>
internal static class ActivationTokenIssuer
{
    public const int MinimumKeyBytes = 32;

    public static bool IsKeyUsable(string? key) =>
        !string.IsNullOrWhiteSpace(key) && Encoding.UTF8.GetByteCount(key) >= MinimumKeyBytes;

    public static (string Token, DateTimeOffset ExpiresAt) Issue(
        MuonroiUiEngineOptions options,
        MuonroiIdentity identity,
        MuonroiLicenseInfo license,
        SigningMaterial signing,
        DateTimeOffset now)
    {
        DateTimeOffset expiresAt = now + options.TokenLifetime;
        string edition = license.Edition ?? options.Edition ?? license.Tier;

        var claims = new Dictionary<string, object?>
        {
            ["iss"] = options.Issuer,
            ["aud"] = options.Audience,
            ["iat"] = now.ToUnixTimeSeconds(),
            ["nbf"] = now.ToUnixTimeSeconds(),
            ["exp"] = expiresAt.ToUnixTimeSeconds(),
            ["jti"] = Guid.NewGuid().ToString("N"),
            ["tier"] = license.Tier,
            ["edition"] = edition,
            ["feature"] = license.Features,
            ["locale"] = options.DefaultLocale
        };
        if (identity.Subject is not null) claims["sub"] = identity.Subject;
        if (identity.Name is not null) claims["name"] = identity.Name;
        if (identity.TenantId is not null)
        {
            claims["tenant_id"] = identity.TenantId;
            claims["tenantId"] = identity.TenantId;
        }
        if (identity.Roles.Count > 0) claims["role"] = identity.Roles;
        if (identity.Permissions.Count > 0) claims["permission"] = identity.Permissions;
        if (options.AppId is not null) claims["app_id"] = options.AppId;

        string header = Base64Url(JsonSerializer.SerializeToUtf8Bytes(
            new Dictionary<string, object?> { ["alg"] = signing.Algorithm, ["typ"] = "JWT" }));
        string payload = Base64Url(JsonSerializer.SerializeToUtf8Bytes(claims));
        string signingInput = $"{header}.{payload}";
        byte[] inputBytes = Encoding.ASCII.GetBytes(signingInput);
        byte[] signatureBytes;
        if (signing.Rsa is not null)
        {
            signatureBytes = signing.Rsa.SignData(
                inputBytes, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
        }
        else
        {
            using var hmac = new HMACSHA256(signing.HmacKey!);
            signatureBytes = hmac.ComputeHash(inputBytes);
        }

        return ($"{signingInput}.{Base64Url(signatureBytes)}", expiresAt);
    }

    private static string Base64Url(byte[] bytes) =>
        Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
}
