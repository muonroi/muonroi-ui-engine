import { loadContract, type ContractCacheEntry, type UiContract } from "@muonroi/ui-engine-contract";
import { MuonroiApiError, authGuidance, type MuonroiLocale } from "./errors.js";
import { createActivationTokenManager } from "./client-activation.js";
import { createMuonroiTransport, newCorrelationId } from "./client-transport.js";
import type {
  ActivationStatus,
  ActivationTokenResult,
  AgentWorkflowPayload,
  DecisionTablePayload,
  FeelEvaluatePayload,
  FeelEvaluateResult,
  LicenseStatus,
  LogQuery,
  MuonroiClientOptions,
  MuonroiFetchImpl,
  MuonroiFetchResponse,
  MuonroiRequestOptions,
  PdfTemplatePayload,
  RunManualPayload,
  RunSummary,
  SimulatePayload,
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
  let activation: ReturnType<typeof createActivationTokenManager>;
  const transport = createMuonroiTransport({
    options,
    baseUrl,
    locale,
    fetchImpl,
    defaultTimeoutMs,
    getCachedActivationToken: () => activation.cachedToken(),
    fetchActivationToken: () => activation.activationToken()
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
