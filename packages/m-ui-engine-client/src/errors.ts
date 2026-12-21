export type MuonroiLocale = "vi" | "en";

/** Which credential a method group needs; drives 401/403 guidance. */
export type MuonroiAuthGroup = "api" | "agent" | "activation" | "user" | "none";

export interface MuonroiApiErrorInit {
  status: number;
  code?: string;
  guidance?: string;
  correlationId?: string;
  /** Raw parsed error body from the server, when available. */
  body?: unknown;
}

/**
 * Error thrown for every failed Muonroi API call. `message` is localized
 * (server message when provided, otherwise a localized fallback), `guidance`
 * tells the caller what to fix — for 401/403 it names the exact credential
 * the method group needs (`apiKey`, `agentApiKey`, or activation token).
 */
export class MuonroiApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly guidance?: string;
  readonly correlationId?: string;
  readonly body?: unknown;

  constructor(message: string, init: MuonroiApiErrorInit) {
    super(message);
    this.name = "MuonroiApiError";
    this.status = init.status;
    this.code = init.code ?? `http_${init.status}`;
    this.guidance = init.guidance;
    this.correlationId = init.correlationId;
    this.body = init.body;
  }
}

const MESSAGES: Record<string, Record<MuonroiLocale, string>> = {
  unauthorized: {
    vi: "Chưa được xác thực (401).",
    en: "Unauthorized (401)."
  },
  forbidden: {
    vi: "Không có quyền truy cập (403).",
    en: "Forbidden (403)."
  },
  notFound: {
    vi: "Không tìm thấy tài nguyên (404). Endpoint có thể không tồn tại trên backend này.",
    en: "Not found (404). The endpoint may not exist on this backend."
  },
  rateLimited: {
    vi: "Quá nhiều yêu cầu (429), hãy thử lại sau.",
    en: "Too many requests (429), please retry later."
  },
  serverError: {
    vi: "Máy chủ gặp lỗi, hãy thử lại sau.",
    en: "The server returned an error, please retry later."
  },
  network: {
    vi: "Không kết nối được tới máy chủ (lỗi mạng).",
    en: "Could not reach the server (network error)."
  },
  timeout: {
    vi: "Yêu cầu quá thời gian chờ (timeout).",
    en: "The request timed out."
  },
  aborted: {
    vi: "Yêu cầu đã bị hủy.",
    en: "The request was aborted."
  },
  generic: {
    vi: "Yêu cầu thất bại.",
    en: "The request failed."
  }
};

export function localizedMessage(key: keyof typeof MESSAGES, locale: MuonroiLocale): string {
  return MESSAGES[key]?.[locale] ?? MESSAGES.generic[locale];
}

export function fallbackMessageForStatus(status: number, locale: MuonroiLocale): string {
  if (status === 401) return localizedMessage("unauthorized", locale);
  if (status === 403) return localizedMessage("forbidden", locale);
  if (status === 404) return localizedMessage("notFound", locale);
  if (status === 429) return localizedMessage("rateLimited", locale);
  if (status >= 500) return localizedMessage("serverError", locale);
  if (status === 0) return localizedMessage("network", locale);
  return `${localizedMessage("generic", locale)} (HTTP ${status})`;
}

/** Guidance naming the credential a method group needs, for 401/403. */
export function authGuidance(group: MuonroiAuthGroup, locale: MuonroiLocale): string {
  switch (group) {
    case "api":
      return locale === "vi"
        ? "Nhóm API này cần apiKey: truyền `apiKey` khi tạo client (gửi qua header X-Api-Key) và kiểm tra key còn hiệu lực trên backend."
        : "This API group needs an apiKey: pass `apiKey` to createMuonroiClient (sent as the X-Api-Key header) and check the key is valid on the backend.";
    case "agent":
      return locale === "vi"
        ? "Nhóm Agent API này cần agentApiKey (khác apiKey thường): truyền `agentApiKey` khi tạo client (gửi qua header X-Api-Key) và kiểm tra biến môi trường AgentApiKey trên backend."
        : "This Agent API group needs an agentApiKey (not the regular apiKey): pass `agentApiKey` to createMuonroiClient (sent as the X-Api-Key header) and check the AgentApiKey setting on the backend.";
    case "activation":
      return locale === "vi"
        ? "Nhóm API này cần activation token: gọi client.activationToken() để lấy token (hoặc truyền `activationToken` khi tạo client); token được gửi qua header Authorization: Bearer và cần license hợp lệ trên backend."
        : "This API group needs an activation token: call client.activationToken() to obtain one (or pass `activationToken` to createMuonroiClient); it is sent as Authorization: Bearer and requires a valid license on the backend.";
    case "user":
      return locale === "vi"
        ? "Endpoint này cần đăng nhập: gọi client.auth.login({email, password}) trước (token phiên được gắn tự động), hoặc truyền `authToken` khi tạo client."
        : "This endpoint requires login: call client.auth.login({email, password}) first (the session token is attached automatically), or pass `authToken` to createMuonroiClient.";
    default:
      return locale === "vi"
        ? "Kiểm tra lại thông tin xác thực (apiKey / agentApiKey / activation token / đăng nhập) cho endpoint này."
        : "Check the credentials (apiKey / agentApiKey / activation token / user login) for this endpoint.";
  }
}
