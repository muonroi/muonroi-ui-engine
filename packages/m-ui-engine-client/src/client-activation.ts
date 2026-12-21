import { MuonroiApiError, authGuidance, type MuonroiLocale } from "./errors.js";
import type { ActivationTokenResult, MuonroiClientOptions, MuonroiRequestOptions } from "./types.js";

/** Refresh the activation token this long before it expires. */
const ACTIVATION_REFRESH_SKEW_MS = 60_000;

/**
 * Activation-token cache: returns a token passed via options as-is, otherwise
 * POSTs /api/ui/activation-token and caches until 60s before expiry.
 */
export interface ActivationTokenManagerDeps {
  options: MuonroiClientOptions;
  locale: MuonroiLocale;
  request: <T = any>(opts: MuonroiRequestOptions) => Promise<T>;
}

export function createActivationTokenManager(deps: ActivationTokenManagerDeps) {
  const { options, locale, request } = deps;
  let cachedActivation: { token: string; expiresAtMs: number | null; raw: Record<string, unknown> } | null =
    options.activationToken
      ? { token: options.activationToken, expiresAtMs: null, raw: {} }
      : null;

  async function activationToken(force = false): Promise<ActivationTokenResult> {
    const now = Date.now();
    if (!force && cachedActivation) {
      const { token, expiresAtMs, raw } = cachedActivation;
      if (expiresAtMs === null || expiresAtMs - ACTIVATION_REFRESH_SKEW_MS > now) {
        return {
          token,
          expiresAt: expiresAtMs === null ? undefined : new Date(expiresAtMs).toISOString(),
          raw
        };
      }
    }
    const raw = await request<Record<string, unknown>>({
      method: "POST",
      path: "/api/ui/activation-token",
      body: {},
      auth: "api"
    });
    const token =
      (typeof raw?.token === "string" && raw.token) ||
      (typeof raw?.activationToken === "string" && raw.activationToken) ||
      (typeof raw?.accessToken === "string" && raw.accessToken) ||
      "";
    if (!token) {
      throw new MuonroiApiError(
        locale === "vi"
          ? "Backend không trả về activation token."
          : "The backend did not return an activation token.",
        {
          status: 200,
          code: "activation_token_missing",
          guidance: authGuidance("activation", locale),
          body: raw
        }
      );
    }
    let expiresAtMs: number | null = null;
    const expiresAtRaw = raw?.expiresAt ?? raw?.expires_at ?? raw?.exp;
    if (typeof expiresAtRaw === "string") {
      const parsed = Date.parse(expiresAtRaw);
      if (!Number.isNaN(parsed)) expiresAtMs = parsed;
    } else if (typeof expiresAtRaw === "number") {
      // Accept epoch seconds or milliseconds.
      expiresAtMs = expiresAtRaw < 1e12 ? expiresAtRaw * 1000 : expiresAtRaw;
    }
    cachedActivation = { token, expiresAtMs, raw: raw ?? {} };
    return {
      token,
      expiresAt: expiresAtMs === null ? undefined : new Date(expiresAtMs).toISOString(),
      raw: raw ?? {}
    };
  }

  return {
    activationToken,
    cachedToken: () => cachedActivation?.token
  };
}
