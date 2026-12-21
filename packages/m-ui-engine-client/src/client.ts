import { loadContract, type ContractCacheEntry, type UiContract } from "@muonroi/ui-engine-contract";
import { MuonroiApiError, authGuidance, type MuonroiLocale } from "./errors.js";
import { createActivationTokenManager } from "./client-activation.js";
import { createMuonroiTransport, newCorrelationId } from "./client-transport.js";
import type {
  ActivationStatus,
  ActivationTokenResult,
  AdminTenant,
  AdminUser,
  AuditEntry,
  AuditQuery,
  AuthSession,
  AuthUser,
  CreateTenantRequest,
  CreateTenantResult,
  CreateUserRequest,
  CreateUserResult,
  DashboardStats,
  AgentWorkflowPayload,
  DecisionTablePayload,
  FeelEvaluatePayload,
  FeelEvaluateResult,
  LicenseStatus,
  LogQuery,
  LoginPayload,
  MuonroiClientOptions,
  MuonroiFetchImpl,
  MuonroiFetchResponse,
  MuonroiRequestOptions,
  PdfTemplatePayload,
  RegisterPayload,
  ResetUserPasswordRequest,
  ResetUserPasswordResult,
  RunManualPayload,
  RunSummary,
  SimulatePayload,
  UiOptions,
  UpdateTenantRequest,
  UpdateUserRequest,
  WorkflowPayload,
  WorkflowSummary
} from "./types.js";

export interface MuonroiClient {
  /** Generic escape hatch; also how future licensed-component calls opt in to Bearer activation. */
  request<T = any>(options: MuonroiRequestOptions): Promise<T>;
  /** GET /api/ui/contract via @muonroi/ui-engine-contract loadContract (ETag cache per client). */
  contract(): Promise<UiContract>;
  licenseStatus(): Promise<LicenseStatus>;
  activationStatus(): Promise<ActivationStatus>;
  /**
   * POST /api/ui/activation-token, cached until 60s before expiry.
   * `force` bypasses the cache. A token passed via options is returned as-is
   * unless `force` is set.
   */
  activationToken(force?: boolean): Promise<ActivationTokenResult>;
  /** Alias of activationToken() returning just the token string. */
  getActivationToken(force?: boolean): Promise<string>;
  /**
   * User account auth. login/register store the session token on this
   * client; it is then attached as Authorization: Bearer to ordinary API
   * calls (including activationToken(), which requires login) until
   * logout(). Persisting the token across page loads is the app's choice
   * (pass it back via the `authToken` option / auth.setToken()).
   */
  auth: {
    register(payload: RegisterPayload): Promise<AuthSession>;
    login(payload: LoginPayload): Promise<AuthSession>;
    logout(): Promise<any>;
    me(): Promise<{ user: AuthUser }>;
    /** Current session token held by this client, if signed in. */
    token(): string | undefined;
    /** Restore/clear a session token without calling the backend. */
    setToken(token: string | undefined): void;
  };
  /**
   * Dynamic options behind contract `optionsSource` fields
   * (decisionTables/pdfTemplates) plus edition/permission catalogs.
   * GET /api/ui/options (host admin may scope with tenantId).
   */
  uiOptions(tenantId?: string): Promise<UiOptions>;
  /** SaaS-shell admin API (login required; 403 without the permission). */
  admin: {
    /** Host admin only: all tenants with edition/subscription. */
    tenants(): Promise<AdminTenant[]>;
    /** Tenant admin: users of own tenant (host may pass tenantId). */
    users(tenantId?: string): Promise<AdminUser[]>;
    /** Tenant-scoped dashboard counts + license tier. */
    dashboard(): Promise<DashboardStats>;
    /** Host admin: create a tenant + its first admin user. */
    createTenant(body: CreateTenantRequest): Promise<CreateTenantResult>;
    updateTenant(tenantId: string, body: UpdateTenantRequest): Promise<AdminTenant>;
    suspendTenant(tenantId: string): Promise<AdminTenant>;
    activateTenant(tenantId: string): Promise<AdminTenant>;
    createUser(body: CreateUserRequest): Promise<CreateUserResult>;
    updateUser(id: string | number, body: UpdateUserRequest): Promise<AdminUser>;
    suspendUser(id: string | number): Promise<AdminUser>;
    activateUser(id: string | number): Promise<AdminUser>;
    /** Reset a user's password; generated one is returned once. */
    resetUserPassword(
      id: string | number,
      body?: ResetUserPasswordRequest
    ): Promise<ResetUserPasswordResult>;
    /** Audit trail (host: all tenants; tenant admin: own tenant). */
    audit(params?: AuditQuery): Promise<AuditEntry[]>;
  };
  workflows: {
    list(): Promise<WorkflowSummary[]>;
    get(id: string | number): Promise<WorkflowPayload>;
    create(payload: WorkflowPayload): Promise<any>;
    /** Upsert via POST /api/studio/workflows (same endpoint as create). */
    save(payload: WorkflowPayload): Promise<any>;
    /** Save with the publish flag set. */
    publish(payload: WorkflowPayload): Promise<any>;
    duplicate(id: string | number): Promise<any>;
    rename(id: string | number, name: string): Promise<any>;
    delete(id: string | number): Promise<any>;
  };
  simulate(payload: SimulatePayload): Promise<any>;
  runManual(payload: RunManualPayload): Promise<any>;
  runs: {
    list(params?: LogQuery): Promise<RunSummary[]>;
    detail(id: string | number): Promise<any>;
  };
  logs(params?: LogQuery): Promise<any>;
  agent: {
    manifest(): Promise<any>;
    validate(payload: AgentWorkflowPayload): Promise<any>;
    create(payload: AgentWorkflowPayload): Promise<any>;
    simulate(id: string | number, facts?: Record<string, unknown>): Promise<any>;
    run(id: string | number, facts?: Record<string, unknown>): Promise<any>;
    runDetail(id: string | number): Promise<any>;
  };
  pdfTemplates: {
    list(): Promise<any[]>;
    get(id: string | number): Promise<any>;
    save(payload: PdfTemplatePayload): Promise<any>;
    preview(payload: PdfTemplatePayload): Promise<Blob>;
  };
  /** Alias of pdfTemplates.preview: POST /api/studio/pdf-templates/preview → Blob. */
  pdfPreview(payload: PdfTemplatePayload): Promise<Blob>;
  decisionTables: {
    list(): Promise<any[]>;
    get(id: string | number): Promise<any>;
    save(payload: DecisionTablePayload): Promise<any>;
    execute(payload: DecisionTablePayload): Promise<any>;
  };
  /** POST /api/v1/feel/evaluate. Some backends do not expose it yet (404 is mapped, not hidden). */
  feelEvaluate(payload: FeelEvaluatePayload): Promise<FeelEvaluateResult>;
}

export function createMuonroiClient(options: MuonroiClientOptions): MuonroiClient {
  const baseUrl = options.baseUrl.replace(/\/+$/, "");
  const locale: MuonroiLocale = options.locale ?? "vi";
  const fetchImpl: MuonroiFetchImpl =
    options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init) as Promise<MuonroiFetchResponse>);
  const defaultTimeoutMs = options.timeoutMs ?? 30_000;
  const contractCache = new Map<string, ContractCacheEntry>();

  // Transport and activation depend on each other (request attaches the
  // activation token; fetching a token goes through request), so activation
  // is late-bound through closures that only run after both are created.
  let authToken: string | undefined = options.authToken;
  let activation: ReturnType<typeof createActivationTokenManager>;
  const transport = createMuonroiTransport({
    options,
    baseUrl,
    locale,
    fetchImpl,
    defaultTimeoutMs,
    getCachedActivationToken: () => activation.cachedToken(),
    fetchActivationToken: () => activation.activationToken(),
    getAuthToken: () => authToken
  });
  activation = createActivationTokenManager({ options, locale, request: transport.request });
  const { request } = transport;
  const { activationToken } = activation;

  const enc = (id: string | number) => encodeURIComponent(String(id));

  const client: MuonroiClient = {
    request,

    async contract(): Promise<UiContract> {
      const correlationId = newCorrelationId();
      const headers: Record<string, string> = { "X-Correlation-Id": correlationId };
      if (options.apiKey) headers["X-Api-Key"] = options.apiKey;
      try {
        const { contract } = await loadContract(`${baseUrl}/api/ui/contract`, {
          headers,
          cache: contractCache,
          fetchImpl: (url, init) =>
            transport.rawFetch({
              method: "GET",
              url,
              headers: { ...(init?.headers ?? {}) },
              signal: init?.signal,
              timeoutMs: defaultTimeoutMs,
              authGroup: "api"
            })
        });
        return contract;
      } catch (error) {
        if (error instanceof MuonroiApiError) throw error;
        const message = error instanceof Error ? error.message : String(error);
        const statusMatch = /HTTP (\d{3})/.exec(message);
        const status = statusMatch ? Number(statusMatch[1]) : 0;
        throw new MuonroiApiError(message, {
          status,
          code: status === 401 || status === 403 ? "unauthorized" : "contract_load_failed",
          guidance: status === 401 || status === 403 ? authGuidance("api", locale) : undefined,
          correlationId
        });
      }
    },

    licenseStatus: () => request({ path: "/api/license/status" }),
    activationStatus: () => request({ path: "/api/ui/activation-status" }),
    activationToken,
    getActivationToken: async (force = false) => (await activationToken(force)).token,

    auth: {
      async register(payload) {
        const session = await request<AuthSession>({
          method: "POST", path: "/api/auth/register", body: payload, auth: "none"
        });
        if (session?.token) authToken = session.token;
        return session;
      },
      async login(payload) {
        const session = await request<AuthSession>({
          method: "POST", path: "/api/auth/login", body: payload, auth: "none"
        });
        if (session?.token) authToken = session.token;
        return session;
      },
      async logout() {
        try {
          return await request({ method: "POST", path: "/api/auth/logout", body: {}, auth: "user" });
        } finally {
          authToken = undefined;
        }
      },
      me: () => request({ path: "/api/auth/me", auth: "user" }),
      token: () => authToken,
      setToken: (token) => { authToken = token; }
    },

    uiOptions: (tenantId) =>
      request({ path: "/api/ui/options", query: { tenantId }, auth: "user" }),

    admin: {
      tenants: () => request({ path: "/api/admin/tenants", auth: "user" }),
      users: (tenantId) =>
        request({ path: "/api/admin/users", query: { tenantId }, auth: "user" }),
      dashboard: () => request({ path: "/api/admin/dashboard", auth: "user" }),
      createTenant: (body) =>
        request({ method: "POST", path: "/api/admin/tenants", body, auth: "user" }),
      updateTenant: (tenantId, body) =>
        request({
          method: "PATCH",
          path: `/api/admin/tenants/${enc(tenantId)}`,
          body,
          auth: "user"
        }),
      suspendTenant: (tenantId) =>
        request({
          method: "POST",
          path: `/api/admin/tenants/${enc(tenantId)}/suspend`,
          body: {},
          auth: "user"
        }),
      activateTenant: (tenantId) =>
        request({
          method: "POST",
          path: `/api/admin/tenants/${enc(tenantId)}/activate`,
          body: {},
          auth: "user"
        }),
      createUser: (body) =>
        request({ method: "POST", path: "/api/admin/users", body, auth: "user" }),
      updateUser: (id, body) =>
        request({ method: "PATCH", path: `/api/admin/users/${enc(id)}`, body, auth: "user" }),
      suspendUser: (id) =>
        request({
          method: "POST",
          path: `/api/admin/users/${enc(id)}/suspend`,
          body: {},
          auth: "user"
        }),
      activateUser: (id) =>
        request({
          method: "POST",
          path: `/api/admin/users/${enc(id)}/activate`,
          body: {},
          auth: "user"
        }),
      resetUserPassword: (id, body = {}) =>
        request({
          method: "POST",
          path: `/api/admin/users/${enc(id)}/reset-password`,
          body,
          auth: "user"
        }),
      audit: (params) =>
        request({ path: "/api/admin/audit", query: params, auth: "user" })
    },

    workflows: {
      list: () => request({ path: "/api/studio/workflows" }),
      get: (id) => request({ path: `/api/studio/workflows/${enc(id)}` }),
      create: (payload) => request({ method: "POST", path: "/api/studio/workflows", body: payload }),
      save: (payload) => request({ method: "POST", path: "/api/studio/workflows", body: payload }),
      publish: (payload) =>
        request({ method: "POST", path: "/api/studio/workflows", body: { ...payload, publish: true } }),
      duplicate: (id) =>
        request({ method: "POST", path: `/api/studio/workflows/${enc(id)}/duplicate`, body: {} }),
      rename: (id, name) =>
        request({ method: "PUT", path: `/api/studio/workflows/${enc(id)}/rename`, body: { name } }),
      delete: (id) => request({ method: "DELETE", path: `/api/studio/workflows/${enc(id)}` })
    },

    simulate: (payload) =>
      request({ method: "POST", path: "/api/studio/workflows/simulate-generic", body: payload }),
    runManual: (payload) => request({ method: "POST", path: "/api/studio/runs/manual", body: payload }),

    runs: {
      list: (params) => request({ path: "/api/studio/runs", query: params }),
      detail: (id) => request({ path: `/api/studio/runs/${enc(id)}` })
    },

    logs: (params) => request({ path: "/api/studio/logs", query: params }),

    agent: {
      manifest: () => request({ path: "/api/agent/manifest", auth: "agent" }),
      validate: (payload) =>
        request({ method: "POST", path: "/api/agent/workflows/validate", body: payload, auth: "agent" }),
      create: (payload) =>
        request({ method: "POST", path: "/api/agent/workflows", body: payload, auth: "agent" }),
      simulate: (id, facts = {}) =>
        request({
          method: "POST",
          path: `/api/agent/workflows/${enc(id)}/simulate`,
          body: { facts },
          auth: "agent"
        }),
      run: (id, facts = {}) =>
        request({
          method: "POST",
          path: `/api/agent/workflows/${enc(id)}/run`,
          body: { facts },
          auth: "agent"
        }),
      runDetail: (id) => request({ path: `/api/agent/runs/${enc(id)}`, auth: "agent" })
    },

    pdfTemplates: {
      list: () => request({ path: "/api/studio/pdf-templates" }),
      get: (id) => request({ path: `/api/studio/pdf-templates/${enc(id)}` }),
      save: (payload) => request({ method: "POST", path: "/api/studio/pdf-templates", body: payload }),
      preview: (payload) =>
        request({
          method: "POST",
          path: "/api/studio/pdf-templates/preview",
          body: payload,
          responseType: "blob"
        })
    },
    pdfPreview: (payload) => client.pdfTemplates.preview(payload),

    decisionTables: {
      list: () => request({ path: "/api/studio/decision-tables" }),
      get: (id) => request({ path: `/api/studio/decision-tables/${enc(id)}` }),
      save: (payload) => request({ method: "POST", path: "/api/studio/decision-tables", body: payload }),
      execute: (payload) =>
        request({ method: "POST", path: "/api/studio/decision-tables/execute", body: payload })
    },

    feelEvaluate: (payload) =>
      request({ method: "POST", path: "/api/v1/feel/evaluate", body: payload })
  };

  return client;
}
