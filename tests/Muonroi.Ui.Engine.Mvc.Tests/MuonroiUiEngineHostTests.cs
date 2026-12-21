using System.Net;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.IdentityModel.Tokens;
using Muonroi.Core.Abstractions.Interfaces;
using Muonroi.Core.Abstractions.Models;
using Muonroi.Governance.License;
using Muonroi.Tenancy.Abstractions;
using Xunit;

namespace Muonroi.Ui.Engine.Mvc.Tests;

public sealed class MuonroiUiEngineHostTests
{
    private const string SigningKey = "test-signing-key-at-least-32-bytes-long!!";

    private sealed class TestApp(WebApplication app, HttpClient client) : IAsyncDisposable
    {
        public HttpClient Client { get; } = client;

        public async ValueTask DisposeAsync()
        {
            Client.Dispose();
            await app.StopAsync();
            await app.DisposeAsync();
        }
    }

    private static async Task<TestApp> StartAsync(
        Action<MuonroiUiEngineOptions>? configure = null,
        Action<IServiceCollection>? registerServices = null)
    {
        WebApplicationBuilder builder = WebApplication.CreateBuilder();
        builder.WebHost.UseTestServer();
        builder.Logging.ClearProviders();
        registerServices?.Invoke(builder.Services);
        builder.Services.AddMuonroiUiEngine(options =>
        {
            options.SigningKey = SigningKey;
            configure?.Invoke(options);
        });
        WebApplication app = builder.Build();
        app.MapMuonroiUiEngine();
        await app.StartAsync();
        return new TestApp(app, app.GetTestClient());
    }

    private static ClaimsPrincipal DemoPrincipal() => new(new ClaimsIdentity(
        [
            new Claim("sub", "user-1"),
            new Claim("tenant_id", "tenant-a"),
            new Claim(ClaimTypes.Role, "Admin"),
            new Claim("permission", "ui.workflow.edit")
        ], "Test"));

    private static JsonElement DecodeJwtPayload(string token)
    {
        string payload = token.Split('.')[1].Replace('-', '+').Replace('_', '/');
        payload = payload.PadRight(payload.Length + (4 - payload.Length % 4) % 4, '=');
        return JsonDocument.Parse(Convert.FromBase64String(payload)).RootElement.Clone();
    }

    [Fact]
    public async Task Contract_Returns200WithETag_And304OnIfNoneMatch()
    {
        await using TestApp test = await StartAsync();

        using HttpResponseMessage response = await test.Client.GetAsync("/api/ui/contract");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        string? etag = response.Headers.ETag?.Tag;
        Assert.False(string.IsNullOrWhiteSpace(etag));

        using JsonDocument body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("1.0", body.RootElement.GetProperty("contractVersion").GetString());
        JsonElement nodes = body.RootElement.GetProperty("nodes");
        Assert.True(nodes.GetArrayLength() >= 5);
        Assert.Contains(nodes.EnumerateArray(),
            node => node.GetProperty("type").GetString() == "condition");

        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/ui/contract");
        request.Headers.TryAddWithoutValidation("If-None-Match", etag);
        using HttpResponseMessage cached = await test.Client.SendAsync(request);
        Assert.Equal(HttpStatusCode.NotModified, cached.StatusCode);
    }

    [Fact]
    public async Task ActivationToken_Returns401WhenUnauthenticated()
    {
        await using TestApp test = await StartAsync();

        using HttpResponseMessage response =
            await test.Client.PostAsync("/api/ui/activation-token", null);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        using JsonDocument body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("unauthorized", body.RootElement.GetProperty("code").GetString());
    }

    [Fact]
    public async Task ActivationToken_Returns200WithTenantRolePermissionAndLicenseClaims()
    {
        await using TestApp test = await StartAsync(options =>
        {
            options.Authenticate = (_, _) => ValueTask.FromResult<ClaimsPrincipal?>(DemoPrincipal());
            options.LicenseProvider = (_, _) => ValueTask.FromResult<MuonroiLicenseInfo?>(
                new MuonroiLicenseInfo { Tier = "Enterprise", Features = ["workflow", "pdf"] });
        });

        using HttpResponseMessage response =
            await test.Client.PostAsync("/api/ui/activation-token", null);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        using JsonDocument body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        string token = body.RootElement.GetProperty("token").GetString()!;
        Assert.Equal("Enterprise", body.RootElement.GetProperty("tier").GetString());
        Assert.Equal("tenant-a", body.RootElement.GetProperty("tenantId").GetString());

        JsonElement claims = DecodeJwtPayload(token);
        Assert.Equal("user-1", claims.GetProperty("sub").GetString());
        Assert.Equal("tenant-a", claims.GetProperty("tenant_id").GetString());
        Assert.Equal("Enterprise", claims.GetProperty("tier").GetString());
        Assert.Contains("Admin",
            claims.GetProperty("role").EnumerateArray().Select(e => e.GetString()));
        Assert.Contains("ui.workflow.edit",
            claims.GetProperty("permission").EnumerateArray().Select(e => e.GetString()));
        Assert.True(claims.GetProperty("exp").GetInt64() > claims.GetProperty("iat").GetInt64());

        // HS256 signature verifies with the configured key.
        string[] parts = token.Split('.');
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(SigningKey));
        string expected = Convert.ToBase64String(
                hmac.ComputeHash(Encoding.ASCII.GetBytes($"{parts[0]}.{parts[1]}")))
            .TrimEnd('=').Replace('+', '-').Replace('/', '_');
        Assert.Equal(expected, parts[2]);
    }

    [Fact]
    public async Task CustomCatalogAndPrefix_AreServed_AndDefaultPrefixIs404()
    {
        await using TestApp test = await StartAsync(options =>
        {
            options.RoutePrefix = "/mu";
            options.CatalogProvider = (_, _) => ValueTask.FromResult(new MuonroiUiContract
            {
                AppId = "custom",
                Nodes =
                [
                    new MuonroiUiNodeDef
                    {
                        Type = "zalo-oa",
                        Label = new MuonroiLocalizedText("Gửi Zalo OA", "Send Zalo OA"),
                        Group = new MuonroiLocalizedText("Tích hợp", "Integrations"),
                        Description = new MuonroiLocalizedText("Gửi tin nhắn", "Send a message")
                    }
                ]
            });
        });

        using HttpResponseMessage response = await test.Client.GetAsync("/mu/contract");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using JsonDocument body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        JsonElement nodes = body.RootElement.GetProperty("nodes");
        Assert.Equal(1, nodes.GetArrayLength());
        Assert.Equal("zalo-oa", nodes[0].GetProperty("type").GetString());

        using HttpResponseMessage missing = await test.Client.GetAsync("/api/ui/contract");
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
    }

    [Fact]
    public async Task OptionsAndEmbed_AreServed()
    {
        await using TestApp test = await StartAsync(options =>
        {
            options.OptionsProvider = (_, _) =>
                ValueTask.FromResult<IDictionary<string, IReadOnlyList<MuonroiUiOption>>>(
                    new Dictionary<string, IReadOnlyList<MuonroiUiOption>>
                    {
                        ["decisionTables"] =
                        [
                            new MuonroiUiOption
                            {
                                Value = "pricing",
                                Label = new MuonroiLocalizedText("Bảng giá", "Pricing")
                            }
                        ]
                    });
        });

        using HttpResponseMessage optionsResponse = await test.Client.GetAsync("/api/ui/options");
        Assert.Equal(HttpStatusCode.OK, optionsResponse.StatusCode);
        using JsonDocument optionsBody =
            JsonDocument.Parse(await optionsResponse.Content.ReadAsStringAsync());
        Assert.Equal("/api/ui/contract",
            optionsBody.RootElement.GetProperty("contractUrl").GetString());
        Assert.Equal("pricing", optionsBody.RootElement.GetProperty("sources")
            .GetProperty("decisionTables")[0].GetProperty("value").GetString());

        using HttpResponseMessage embed = await test.Client.GetAsync("/api/ui/embed");
        Assert.Equal(HttpStatusCode.OK, embed.StatusCode);
        string html = await embed.Content.ReadAsStringAsync();
        Assert.Contains("mu-workflow-canvas", html);
        Assert.Contains("@muonroi/ui-engine-components@", html);
        Assert.Contains("/api/ui/contract", html);
    }

    [Fact]
    public async Task ActivationToken_WithoutSigningKeyOrSigner_Returns500()
    {
        await using TestApp test = await StartAsync(options =>
        {
            options.SigningKey = null;
            options.SigningKeyEnvironmentVariable = "MUONROI_UI_SIGNING_KEY_DEFINITELY_UNSET";
            options.Authenticate = (_, _) => ValueTask.FromResult<ClaimsPrincipal?>(DemoPrincipal());
        });

        using HttpResponseMessage response =
            await test.Client.PostAsync("/api/ui/activation-token", null);

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        using JsonDocument body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("signing_key_not_configured",
            body.RootElement.GetProperty("code").GetString());
    }

    [Fact]
    public async Task RequiredPermission_Returns403WhenMissing()
    {
        await using TestApp test = await StartAsync(options =>
        {
            options.RequiredPermission = "ui.admin";
            options.Authenticate = (_, _) => ValueTask.FromResult<ClaimsPrincipal?>(DemoPrincipal());
        });

        using HttpResponseMessage response =
            await test.Client.PostAsync("/api/ui/activation-token", null);
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    // --- muonroi-building-block compose ---

    private sealed class FakeLicenseGuard(LicenseState state) : ILicenseGuard
    {
        public LicenseState Current { get; } = state;
        public LicenseTier Tier => Current.Tier;
        public bool IsFreeMode => Tier == LicenseTier.Free;
        public void EnsureValid(string actionType, string? actionName = null,
            string? payloadHash = null, string? correlationId = null) { }
        public bool HasFeature(string featureName) => Current.HasFeature(featureName);
        public void EnsureFeature(string featureName) { }
        public void RecordAction(LicenseActionContext context) { }
        public string GetChainToken() => string.Empty;
        public string DecryptSecurely(string purpose, string encryptedData,
            Func<string, string, string> decryptor) => encryptedData;
    }

    private sealed class FakeTenantContext(string tenantId) : ITenantContext
    {
        public string? TenantId { get; set; } = tenantId;
    }

    private sealed class FakeCurrentUserContext : ICurrentUserContext
    {
        public MUserModel? CurrentUser { get; set; } = new()
        {
            UserGuid = "bb-user",
            Name = "Building Block User",
            TenantId = "bb-tenant"
        };
    }

    private sealed class FakeTokenSigner(string key) : ITokenSigner
    {
        public SigningCredentials GetCredentials() => new(
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key)),
            SecurityAlgorithms.HmacSha256);
    }

    [Fact]
    public async Task BuildingBlockCompose_LicenseTenantCurrentUserAndSignerAreReused()
    {
        var licenseState = new LicenseState
        {
            IsValid = true,
            Tier = LicenseTier.Enterprise,
            Features = ["workflow", "pdf"]
        };
        await using TestApp test = await StartAsync(
            configure: options =>
            {
                // No signing key, no auth callback, no license provider:
                // everything must come from building-block services in DI.
                options.SigningKey = null;
                options.SigningKeyEnvironmentVariable = "MUONROI_UI_SIGNING_KEY_DEFINITELY_UNSET";
            },
            registerServices: services =>
            {
                services.AddSingleton<ILicenseGuard>(new FakeLicenseGuard(licenseState));
                services.AddSingleton<ITenantContext>(new FakeTenantContext("bb-tenant"));
                services.AddSingleton<ICurrentUserContext>(new FakeCurrentUserContext());
                services.AddSingleton<ITokenSigner>(new FakeTokenSigner(SigningKey));
            });

        using HttpResponseMessage response =
            await test.Client.PostAsync("/api/ui/activation-token", null);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        using JsonDocument body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("Enterprise", body.RootElement.GetProperty("tier").GetString());
        Assert.Equal("bb-tenant", body.RootElement.GetProperty("tenantId").GetString());
        JsonElement claims = DecodeJwtPayload(body.RootElement.GetProperty("token").GetString()!);
        Assert.Equal("bb-user", claims.GetProperty("sub").GetString());
        Assert.Equal("Enterprise", claims.GetProperty("tier").GetString());
    }

    [Fact]
    public async Task BuildingBlockCompose_ExpiredLicenseIsDowngradedToFree()
    {
        var expired = new LicenseState
        {
            IsValid = false,
            IsExpired = true,
            Tier = LicenseTier.Enterprise,
            Features = ["workflow"]
        };
        await using TestApp test = await StartAsync(
            configure: options =>
                options.Authenticate = (_, _) =>
                    ValueTask.FromResult<ClaimsPrincipal?>(DemoPrincipal()),
            registerServices: services =>
                services.AddSingleton<ILicenseGuard>(new FakeLicenseGuard(expired)));

        using HttpResponseMessage response =
            await test.Client.PostAsync("/api/ui/activation-token", null);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using JsonDocument body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("Free", body.RootElement.GetProperty("tier").GetString());
        Assert.Equal(0, body.RootElement.GetProperty("features").GetArrayLength());
    }
}
