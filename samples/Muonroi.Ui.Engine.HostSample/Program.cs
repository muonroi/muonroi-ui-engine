using System.Security.Claims;
using Muonroi.Auth.BearerToken.Signers;
using Muonroi.Core.Abstractions.Interfaces;
using Muonroi.Core.Abstractions.SeedWorks;
using Muonroi.Governance.License;
using Muonroi.Tenancy.Abstractions;
using Muonroi.Tenancy.Core;
using Muonroi.Ui.Engine.Mvc;

var builder = WebApplication.CreateBuilder(args);

// muonroi-building-block compose: license tier/features come from
// Muonroi.Governance (Free until a real license is configured), activation
// tokens are signed by Muonroi.Auth's signer, tenant comes from
// Muonroi.Tenancy. The UI host package discovers all three from DI.
// NOTE: AddLicenseProtection alone crashes at startup (missing
// IMJsonSerializeService) — register it explicitly until Muonroi.Governance
// TryAdds it like the other building-block packages do.
builder.Services.AddSingleton<IMJsonSerializeService, MJsonSerializeService>();
builder.Services.AddLicenseProtection(builder.Configuration);
builder.Services.AddSingleton<ITokenSigner>(_ => new HmacTokenSigner(
    Environment.GetEnvironmentVariable("MUONROI_UI_SIGNING_KEY")
    ?? "dev-only-signing-key-change-me-0123456789")); // dev only: use a secret store
builder.Services.AddScoped<ITenantContext, TenantContext>();

// The two integration lines:
builder.Services.AddMuonroiUiEngine(builder.Configuration, options =>
{
    // DEMO-ONLY auth so the sample runs standalone: header "X-Demo-User: demo".
    // A real host deletes this callback and uses its own auth middleware
    // (cookie/JWT/Muonroi.Auth) — HttpContext.User is picked up automatically.
    options.Authenticate = (context, _) => ValueTask.FromResult<ClaimsPrincipal?>(
        context.Request.Headers["X-Demo-User"] == "demo"
            ? new ClaimsPrincipal(new ClaimsIdentity(
                [new Claim("sub", "demo"), new Claim(ClaimTypes.Role, "Admin"),
                 new Claim("permission", "ui.workflow.edit")], "Demo"))
            : null);
});

var app = builder.Build();
app.Use(async (context, next) => // demo tenant resolution; real hosts use Muonroi.Tenancy middleware
{
    context.RequestServices.GetRequiredService<ITenantContext>().TenantId =
        context.Request.Headers["X-Tenant"].FirstOrDefault() ?? "default";
    await next();
});
app.MapGet("/", () => Results.Redirect("/api/ui/embed"));
app.MapMuonroiUiEngine();
app.Run();
