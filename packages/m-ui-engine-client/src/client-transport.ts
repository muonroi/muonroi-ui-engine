import {
  MuonroiApiError,
  authGuidance,
  fallbackMessageForStatus,
  localizedMessage,
  type MuonroiAuthGroup,
  type MuonroiLocale
} from "./errors.js";
import type {
  MuonroiClientOptions,
  MuonroiFetchImpl,
  MuonroiFetchResponse,
  MuonroiRequestOptions,
  MuonroiRetryOptions
} from "./types.js";

/**
 * HTTP transport for the Muonroi client: retry policy, timeout/abort-aware
 * fetch, error mapping, and the generic `request` escape hatch. Activation
 * token access is injected so this module stays independent of token caching
 * (see client-activation.ts).
 */
export interface MuonroiTransportDeps {
  options: MuonroiClientOptions;
  baseUrl: string;
  locale: MuonroiLocale;
  fetchImpl: MuonroiFetchImpl;
  defaultTimeoutMs: number;
  getCachedActivationToken: () => string | undefined;
  fetchActivationToken: () => Promise<{ token: string }>;
  /** Current user session token, if signed in. */
  getAuthToken?: () => string | undefined;
}

const IDEMPOTENT_METHODS = new Set(["GET", "PUT", "DELETE", "HEAD"]);
const RETRYABLE_STATUSES = new Set([502, 503]);

export function newCorrelationId(): string {
  const cryptoObj = globalThis.crypto as Crypto | undefined;
  if (cryptoObj && typeof cryptoObj.randomUUID === "function") return cryptoObj.randomUUID();
  return `corr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

interface ParsedErrorBody {
  code?: string;
  message?: string;
  guidance?: string;
  correlationId?: string;
}

/** Understands {error}, {error:{code,message,guidance}}, {code,message,...}. */
function parseErrorBody(body: unknown): ParsedErrorBody {
  if (!isRecord(body)) return {};
  const out: ParsedErrorBody = {};
  const errorField = body.error;
  if (typeof errorField === "string") out.message = errorField;
  if (isRecord(errorField)) {
    if (typeof errorField.code === "string") out.code = errorField.code;
    if (typeof errorField.message === "string") out.message = errorField.message;
    if (typeof errorField.guidance === "string") out.guidance = errorField.guidance;
  }
  if (typeof body.code === "string") out.code ??= body.code;
  if (typeof body.message === "string") out.message ??= body.message;
  if (typeof body.guidance === "string") out.guidance ??= body.guidance;
  const corr = body.correlationId ?? body.correlation_id ?? body.traceId;
  if (typeof corr === "string") out.correlationId = corr;
  return out;
}

export interface RawCall {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
  timeoutMs: number;
  retry?: MuonroiRetryOptions | false;
  authGroup: MuonroiAuthGroup;
}

export function createMuonroiTransport(deps: MuonroiTransportDeps) {
  const { options, baseUrl, locale, fetchImpl, defaultTimeoutMs, getCachedActivationToken, fetchActivationToken, getAuthToken } = deps;

  function retryPolicy(override?: MuonroiRetryOptions | false): { attempts: number; baseDelayMs: number } {
    const cfg = override ?? options.retry;
    if (cfg === false) return { attempts: 1, baseDelayMs: 0 };
    return {
      attempts: Math.max(1, cfg?.attempts ?? 3),
      baseDelayMs: cfg?.baseDelayMs ?? 200
    };
  }

  /** Fetch with timeout + caller-signal combining + idempotent-only retry. */
  async function rawFetch(call: RawCall): Promise<MuonroiFetchResponse> {
    const { attempts, baseDelayMs } = retryPolicy(call.retry);
    const mayRetry = IDEMPOTENT_METHODS.has(call.method);
    let lastError: unknown;

    for (let attempt = 1; attempt <= attempts; attempt++) {
      const controller = new AbortController();
      let timedOut = false;
      const timer =
        call.timeoutMs > 0
          ? setTimeout(() => {
              timedOut = true;
              controller.abort();
            }, call.timeoutMs)
          : null;
      const onCallerAbort = () => controller.abort();
      if (call.signal) {
        if (call.signal.aborted) controller.abort();
        else call.signal.addEventListener("abort", onCallerAbort, { once: true });
      }

      try {
        const response = await fetchImpl(call.url, {
          method: call.method,
          headers: call.headers,
          body: call.body,
          signal: controller.signal
        });
        if (mayRetry && RETRYABLE_STATUSES.has(response.status) && attempt < attempts) {
          // Drain best-effort so connections can be reused; ignore failures.
          try {
            await response.text();
          } catch {
            /* ignore */
          }
          await sleep(baseDelayMs * 2 ** (attempt - 1));
          continue;
        }
        return response;
      } catch (error) {
        lastError = error;
        const callerAborted = call.signal?.aborted === true;
        if (callerAborted) {
          throw new MuonroiApiError(localizedMessage("aborted", locale), {
            status: 0,
            code: "aborted",
            correlationId: call.headers["X-Correlation-Id"]
          });
        }
        if (timedOut) {
          // Timeouts are not retried: retrying would multiply the wait.
          throw new MuonroiApiError(localizedMessage("timeout", locale), {
            status: 0,
            code: "timeout",
            guidance:
              locale === "vi"
                ? `Tăng timeoutMs (hiện ${call.timeoutMs}ms) hoặc kiểm tra backend có đang khởi động nguội (cold start) không.`
                : `Increase timeoutMs (currently ${call.timeoutMs}ms) or check whether the backend is cold-starting.`,
            correlationId: call.headers["X-Correlation-Id"]
          });
        }
        if (mayRetry && attempt < attempts) {
          await sleep(baseDelayMs * 2 ** (attempt - 1));
          continue;
        }
        throw new MuonroiApiError(localizedMessage("network", locale), {
          status: 0,
          code: "network_error",
          guidance:
            locale === "vi"
              ? `Kiểm tra baseUrl (${baseUrl}) và kết nối mạng. Chi tiết: ${error instanceof Error ? error.message : String(error)}`
              : `Check baseUrl (${baseUrl}) and network connectivity. Detail: ${error instanceof Error ? error.message : String(error)}`,
          correlationId: call.headers["X-Correlation-Id"]
        });
      } finally {
        if (timer) clearTimeout(timer);
        call.signal?.removeEventListener("abort", onCallerAbort);
      }
    }
    // Unreachable: the loop either returns or throws.
    throw lastError instanceof Error ? lastError : new Error("request failed");
  }

  async function toApiError(
    response: MuonroiFetchResponse,
    authGroup: MuonroiAuthGroup,
    correlationId: string
  ): Promise<MuonroiApiError> {
    let body: unknown;
    let message: string | undefined;
    let parsed: ParsedErrorBody = {};
    try {
      const text = await response.text();
      if (text) {
        try {
          body = JSON.parse(text);
          parsed = parseErrorBody(body);
          message = parsed.message;
        } catch {
          body = text;
          message = text.length <= 300 ? text : undefined;
        }
      }
    } catch {
      /* body unreadable; fall back to status message */
    }
    const guidance =
      parsed.guidance ??
      (response.status === 401 || response.status === 403 ? authGuidance(authGroup, locale) : undefined);
    return new MuonroiApiError(message ?? fallbackMessageForStatus(response.status, locale), {
      status: response.status,
      code: parsed.code,
      guidance,
      correlationId:
        parsed.correlationId ?? response.headers.get("x-correlation-id") ?? correlationId,
      body
    });
  }

  async function request<T = any>(opts: MuonroiRequestOptions): Promise<T> {
    const method = (opts.method ?? "GET").toUpperCase();
    const authGroup: MuonroiAuthGroup = opts.auth ?? "api";
    const correlationId = newCorrelationId();

    const headers: Record<string, string> = {
      Accept: opts.responseType === "blob" ? "application/pdf, application/json" : "application/json",
      "X-Correlation-Id": correlationId,
      ...opts.headers
    };
    if (authGroup === "api" && options.apiKey) headers["X-Api-Key"] = options.apiKey;
    if (authGroup === "agent" && options.agentApiKey) headers["X-Api-Key"] = options.agentApiKey;
    if (authGroup === "activation" || opts.attachActivation) {
      const token = getCachedActivationToken() ?? (await fetchActivationToken()).token;
      headers["Authorization"] = `Bearer ${token}`;
    } else if (authGroup === "api" || authGroup === "user") {
      // Signed-in user session rides along on ordinary API calls (this is
      // what authorizes POST /api/ui/activation-token and Studio saves).
      const session = getAuthToken?.();
      if (session && !headers["Authorization"]) headers["Authorization"] = `Bearer ${session}`;
    }

    let url = `${baseUrl}${opts.path.startsWith("/") ? opts.path : `/${opts.path}`}`;
    if (opts.query) {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(opts.query)) {
        if (value !== undefined && value !== null) params.set(key, String(value));
      }
      const qs = params.toString();
      if (qs) url += `?${qs}`;
    }

    const hasBody = opts.body !== undefined;
    if (hasBody) headers["Content-Type"] = "application/json";

    const response = await rawFetch({
      method,
      url,
      headers,
      body: hasBody ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
      timeoutMs: opts.timeoutMs ?? defaultTimeoutMs,
      retry: opts.retry,
      authGroup
    });

    if (!response.ok) throw await toApiError(response, authGroup, correlationId);
    if (response.status === 204) return null as T;
    if (opts.responseType === "blob") return (await response.blob()) as T;
    const text = await response.text();
    if (!text) return null as T;
    if (opts.responseType === "text") return text as T;
    try {
      return JSON.parse(text) as T;
    } catch {
      return text as T;
    }
  }

  return { rawFetch, request };
}
