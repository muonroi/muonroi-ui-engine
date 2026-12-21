import { describe, expect, it } from "vitest";
import {
  MuonroiApiError,
  createMuonroiClient,
  type MuonroiFetchImpl,
  type MuonroiFetchInit
} from "../src/index.js";

interface RecordedCall {
  url: string;
  init?: MuonroiFetchInit;
}

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (name: string) => lower[name.toLowerCase()] ?? null },
    text: async () => text,
    json: async () => JSON.parse(text),
    blob: async () => new Blob([text], { type: "application/pdf" })
  };
}

/** Stub fetch replaying queued responses (or handler), recording every call. */
function stubFetch(
  handler: (call: RecordedCall, index: number) => ReturnType<typeof jsonResponse> | Promise<never>
) {
  const calls: RecordedCall[] = [];
  const fetchImpl: MuonroiFetchImpl = async (url, init) => {
    const call = { url, init };
    calls.push(call);
    return handler(call, calls.length - 1);
  };
  return { calls, fetchImpl };
}

const base = { baseUrl: "https://demo.test/", apiKey: "api-123", agentApiKey: "agent-456" };

describe("auth headers per group + correlation id", () => {
  it("sends apiKey for studio, agentApiKey for agent, none leaks across", async () => {
    const { calls, fetchImpl } = stubFetch(() => jsonResponse(200, { ok: true }));
    const client = createMuonroiClient({ ...base, fetchImpl });

    await client.workflows.list();
    await client.agent.manifest();
    await client.licenseStatus();

    expect(calls[0]!.url).toBe("https://demo.test/api/studio/workflows");
    expect(calls[0]!.init?.headers?.["X-Api-Key"]).toBe("api-123");
    expect(calls[1]!.url).toBe("https://demo.test/api/agent/manifest");
    expect(calls[1]!.init?.headers?.["X-Api-Key"]).toBe("agent-456");
    expect(calls[2]!.init?.headers?.["X-Api-Key"]).toBe("api-123");
    for (const call of calls) {
      expect(call.init?.headers?.["X-Correlation-Id"]).toBeTruthy();
      expect(call.init?.headers?.["Authorization"]).toBeUndefined();
    }
    // Correlation ids differ per logical request.
    expect(calls[0]!.init?.headers?.["X-Correlation-Id"]).not.toBe(
      calls[1]!.init?.headers?.["X-Correlation-Id"]
    );
  });

  it("attaches Bearer activation only when a request opts in", async () => {
    const { calls, fetchImpl } = stubFetch(() => jsonResponse(200, { ok: true }));
    const client = createMuonroiClient({ ...base, activationToken: "jwt-789", fetchImpl });

    await client.workflows.list();
    await client.request({ path: "/api/ui/components", attachActivation: true });

    expect(calls[0]!.init?.headers?.["Authorization"]).toBeUndefined();
    expect(calls[1]!.init?.headers?.["Authorization"]).toBe("Bearer jwt-789");
  });
});

describe("retry policy", () => {
  it("retries GET on 503 then succeeds", async () => {
    const { calls, fetchImpl } = stubFetch((_call, i) =>
      i === 0 ? jsonResponse(503, { error: "cold start" }) : jsonResponse(200, [{ id: 1 }])
    );
    const client = createMuonroiClient({ ...base, fetchImpl, retry: { attempts: 3, baseDelayMs: 1 } });
    await expect(client.workflows.list()).resolves.toEqual([{ id: 1 }]);
    expect(calls).toHaveLength(2);
  });

  it("retries GET on network error", async () => {
    let attempts = 0;
    const fetchImpl: MuonroiFetchImpl = async () => {
      attempts++;
      if (attempts === 1) throw new Error("socket hang up");
      return jsonResponse(200, { ok: true });
    };
    const client = createMuonroiClient({ ...base, fetchImpl, retry: { baseDelayMs: 1 } });
    await expect(client.licenseStatus()).resolves.toEqual({ ok: true });
    expect(attempts).toBe(2);
  });

  it("never retries POST", async () => {
    const { calls, fetchImpl } = stubFetch(() => jsonResponse(503, { error: "down" }));
    const client = createMuonroiClient({ ...base, fetchImpl, retry: { attempts: 3, baseDelayMs: 1 } });
    await expect(client.workflows.create({ name: "wf" })).rejects.toMatchObject({ status: 503 });
    expect(calls).toHaveLength(1);
  });
});

describe("error mapping", () => {
  it("401 on agent group guidance names agentApiKey; studio names apiKey", async () => {
    const { fetchImpl } = stubFetch(() => jsonResponse(401, { error: "invalid key" }));
    const client = createMuonroiClient({ ...base, fetchImpl, locale: "en" });

    const agentError = await client.agent.manifest().catch((e: unknown) => e);
    expect(agentError).toBeInstanceOf(MuonroiApiError);
    expect((agentError as MuonroiApiError).status).toBe(401);
    expect((agentError as MuonroiApiError).message).toBe("invalid key");
    expect((agentError as MuonroiApiError).guidance).toContain("agentApiKey");

    const studioError = await client.workflows.list().catch((e: unknown) => e);
    expect((studioError as MuonroiApiError).guidance).toContain("apiKey");
    expect((studioError as MuonroiApiError).guidance).not.toContain("agentApiKey");
    expect((studioError as MuonroiApiError).correlationId).toBeTruthy();
  });

  it("maps {error:{code,message,guidance}} and correlation id from body", async () => {
    const { fetchImpl } = stubFetch(() =>
      jsonResponse(422, {
        error: { code: "GRAPH_INVALID", message: "Graph is invalid", guidance: "Fix node 2" },
        correlationId: "corr-1"
      })
    );
    const client = createMuonroiClient({ ...base, fetchImpl });
    const error = await client.simulate({}).catch((e: unknown) => e);
    expect(error).toMatchObject({
      status: 422,
      code: "GRAPH_INVALID",
      message: "Graph is invalid",
      guidance: "Fix node 2",
      correlationId: "corr-1"
    });
  });

  it("localizes fallback messages (vi default)", async () => {
    const { fetchImpl } = stubFetch(() => jsonResponse(404, ""));
    const client = createMuonroiClient({ ...base, fetchImpl });
    const error = await client.feelEvaluate({ expression: "1+1" }).catch((e: unknown) => e);
    expect((error as MuonroiApiError).status).toBe(404);
    expect((error as MuonroiApiError).message).toContain("Không tìm thấy");
  });
});

describe("activation token caching", () => {
  it("two calls cause one fetch until near expiry; force refetches", async () => {
    const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
    const { calls, fetchImpl } = stubFetch(() => jsonResponse(200, { token: "jwt-1", expiresAt }));
    const client = createMuonroiClient({ ...base, fetchImpl });

    const first = await client.activationToken();
    const second = await client.activationToken();
    expect(first.token).toBe("jwt-1");
    expect(second.token).toBe("jwt-1");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("https://demo.test/api/ui/activation-token");
    expect(calls[0]!.init?.method).toBe("POST");

    await client.activationToken(true);
    expect(calls).toHaveLength(2);
    await expect(client.getActivationToken()).resolves.toBe("jwt-1");
    expect(calls).toHaveLength(2);
  });

  it("refetches when cached token is within 60s of expiry", async () => {
    const soon = new Date(Date.now() + 30_000).toISOString();
    const later = new Date(Date.now() + 10 * 60_000).toISOString();
    const { calls, fetchImpl } = stubFetch((_call, i) =>
      jsonResponse(200, { token: `jwt-${i}`, expiresAt: i === 0 ? soon : later })
    );
    const client = createMuonroiClient({ ...base, fetchImpl });
    await client.activationToken();
    const refreshed = await client.activationToken();
    expect(refreshed.token).toBe("jwt-1");
    expect(calls).toHaveLength(2);
  });
});

describe("contract + pdf preview", () => {
  it("contract() loads and validates via loadContract with apiKey header", async () => {
    const contract = {
      contractVersion: "1.0",
      nodes: [],
      graphSchema: { type: "object" },
      factRules: [],
      validationRules: [],
      errorCodes: []
    };
    const { calls, fetchImpl } = stubFetch(() => jsonResponse(200, contract, { ETag: '"e1"' }));
    const client = createMuonroiClient({ ...base, fetchImpl });
    await expect(client.contract()).resolves.toMatchObject({ contractVersion: "1.0" });
    expect(calls[0]!.url).toBe("https://demo.test/api/ui/contract");
    expect(calls[0]!.init?.headers?.["X-Api-Key"]).toBe("api-123");
  });

  it("pdfPreview returns a Blob", async () => {
    const { calls, fetchImpl } = stubFetch(() => jsonResponse(200, "%PDF-fake"));
    const client = createMuonroiClient({ ...base, fetchImpl });
    const blob = await client.pdfPreview({ name: "invoice" });
    expect(blob).toBeInstanceOf(Blob);
    expect(calls[0]!.url).toBe("https://demo.test/api/studio/pdf-templates/preview");
  });
});

describe("user auth (0.3.0)", () => {
  it("login stores session token; activation + workflows carry Bearer; agent does not", async () => {
    const { calls, fetchImpl } = stubFetch((call) => {
      if (call.url.endsWith("/api/auth/login"))
        return jsonResponse(200, { token: "session-1", user: { email: "demo@muonroi.com", tenantId: "default" } });
      if (call.url.endsWith("/api/ui/activation-token"))
        return jsonResponse(200, { token: "act-1", expiresAt: new Date(Date.now() + 1800_000).toISOString() });
      return jsonResponse(200, { ok: true });
    });
    const client = createMuonroiClient({ ...base, fetchImpl });

    const session = await client.auth.login({ email: "demo@muonroi.com", password: "Demo@12345" });
    expect(session.user?.tenantId).toBe("default");
    expect(client.auth.token()).toBe("session-1");
    // Login itself sends no stale credentials.
    expect(calls[0]!.init?.headers?.["Authorization"]).toBeUndefined();
    expect(calls[0]!.init?.headers?.["X-Api-Key"]).toBeUndefined();

    await client.activationToken();
    expect(calls[1]!.init?.headers?.["Authorization"]).toBe("Bearer session-1");

    await client.workflows.list();
    expect(calls[2]!.init?.headers?.["Authorization"]).toBe("Bearer session-1");

    await client.agent.manifest();
    expect(calls[3]!.init?.headers?.["Authorization"]).toBeUndefined();
    expect(calls[3]!.init?.headers?.["X-Api-Key"]).toBe("agent-456");

    await client.auth.logout();
    expect(client.auth.token()).toBeUndefined();
    await client.workflows.list();
    expect(calls.at(-1)!.init?.headers?.["Authorization"]).toBeUndefined();
  });

  it("register + me + restored authToken option", async () => {
    const { calls, fetchImpl } = stubFetch((call) => {
      if (call.url.endsWith("/api/auth/register"))
        return jsonResponse(201, { token: "session-2", user: { email: "a@b.com", tenantId: "fashion-shop" } });
      return jsonResponse(200, { user: { email: "a@b.com", tenantId: "fashion-shop" } });
    });
    const client = createMuonroiClient({ ...base, fetchImpl });
    await client.auth.register({ email: "a@b.com", password: "MatKhau123", tenantId: "fashion-shop" });
    const me = await client.auth.me();
    expect(me.user.tenantId).toBe("fashion-shop");
    expect(calls[1]!.init?.headers?.["Authorization"]).toBe("Bearer session-2");

    const restored = createMuonroiClient({ ...base, authToken: "session-9", fetchImpl });
    await restored.workflows.list();
    expect(calls.at(-1)!.init?.headers?.["Authorization"]).toBe("Bearer session-9");
  });
});

describe("admin API (0.3.1)", () => {
  it("tenants/users/dashboard carry the session Bearer", async () => {
    const { calls, fetchImpl } = stubFetch(() => jsonResponse(200, []));
    const client = createMuonroiClient({ ...base, authToken: "session-1", fetchImpl });
    await client.admin.tenants();
    await client.admin.users("fashion-shop");
    await client.admin.dashboard();
    expect(calls.map((c) => c.url)).toEqual([
      "https://demo.test/api/admin/tenants",
      "https://demo.test/api/admin/users?tenantId=fashion-shop",
      "https://demo.test/api/admin/dashboard"
    ]);
    for (const call of calls)
      expect(call.init?.headers?.["Authorization"]).toBe("Bearer session-1");
  });
});

describe("admin write API + uiOptions (0.4.0)", () => {
  it("tenant/user write methods hit the right endpoints with session Bearer", async () => {
    const { calls, fetchImpl } = stubFetch(() => jsonResponse(200, { ok: true }));
    const client = createMuonroiClient({ ...base, authToken: "session-1", fetchImpl });

    await client.admin.createTenant({
      tenantId: "fashion-shop", shopName: "Fashion Shop",
      edition: "Pro", adminEmail: "admin@fashion.test"
    });
    await client.admin.updateTenant("fashion-shop", { edition: "Enterprise" });
    await client.admin.suspendTenant("fashion-shop");
    await client.admin.activateTenant("fashion-shop");
    await client.admin.createUser({ email: "user@fashion.test", role: "User" });
    await client.admin.updateUser(42, { role: "Admin", permissions: ["users.manage"] });
    await client.admin.suspendUser(42);
    await client.admin.activateUser(42);
    await client.admin.resetUserPassword(42);
    await client.admin.audit({ tenantId: "fashion-shop", take: 20 });
    await client.uiOptions();
    await client.uiOptions("fashion-shop");

    expect(calls.map((c) => `${c.init?.method ?? "GET"} ${c.url}`)).toEqual([
      "POST https://demo.test/api/admin/tenants",
      "PATCH https://demo.test/api/admin/tenants/fashion-shop",
      "POST https://demo.test/api/admin/tenants/fashion-shop/suspend",
      "POST https://demo.test/api/admin/tenants/fashion-shop/activate",
      "POST https://demo.test/api/admin/users",
      "PATCH https://demo.test/api/admin/users/42",
      "POST https://demo.test/api/admin/users/42/suspend",
      "POST https://demo.test/api/admin/users/42/activate",
      "POST https://demo.test/api/admin/users/42/reset-password",
      "GET https://demo.test/api/admin/audit?tenantId=fashion-shop&take=20",
      "GET https://demo.test/api/ui/options",
      "GET https://demo.test/api/ui/options?tenantId=fashion-shop"
    ]);
    expect(JSON.parse(calls[0]!.init!.body as string)).toMatchObject({
      tenantId: "fashion-shop", adminEmail: "admin@fashion.test"
    });
    expect(JSON.parse(calls[5]!.init!.body as string))
      .toEqual({ role: "Admin", permissions: ["users.manage"] });
    expect(JSON.parse(calls[8]!.init!.body as string)).toEqual({});
    for (const call of calls)
      expect(call.init?.headers?.["Authorization"]).toBe("Bearer session-1");
  });

  it("encodes ids in paths", async () => {
    const { calls, fetchImpl } = stubFetch(() => jsonResponse(200, {}));
    const client = createMuonroiClient({ ...base, authToken: "s", fetchImpl });
    await client.admin.suspendTenant("shop/with space");
    expect(calls[0]!.url).toBe("https://demo.test/api/admin/tenants/shop%2Fwith%20space/suspend");
  });
});
