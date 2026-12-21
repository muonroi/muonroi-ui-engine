import type { MuonroiAuthGroup, MuonroiLocale } from "./errors.js";

/** Minimal structural fetch shape so tests/consumers can stub it easily. */
export interface MuonroiFetchResponse {
  status: number;
  ok: boolean;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
  json(): Promise<unknown>;
  blob(): Promise<Blob>;
}

export interface MuonroiFetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
}

export type MuonroiFetchImpl = (input: string, init?: MuonroiFetchInit) => Promise<MuonroiFetchResponse>;

export interface MuonroiRetryOptions {
  /** Total attempts including the first. Default 3. */
  attempts?: number;
  /** First backoff delay in ms; doubles each retry. Default 200. */
  baseDelayMs?: number;
}

export interface MuonroiClientOptions {
  /** Backend origin, e.g. "https://muonroi-ecommerce-rule-engine.onrender.com". */
  baseUrl: string;
  /** Key for Studio/admin APIs, sent as X-Api-Key. */
  apiKey?: string;
  /** Key for /api/agent/* APIs, sent as X-Api-Key. Distinct from apiKey. */
  agentApiKey?: string;
  /**
   * Pre-obtained frontend activation JWT. When set (or after
   * `activationToken()` caches one), it is attached as Authorization: Bearer
   * only to requests that opt in (`attachActivation: true` on `request()`,
   * or auth group "activation") — e.g. future licensed-component calls.
   * Ordinary Studio/agent calls do not send it.
   */
  activationToken?: string;
  /**
   * User session JWT from auth.login()/auth.register() (or a restored
   * session). When set, it is attached as Authorization: Bearer to
   * ordinary API calls (auth group "api"/"user") — including the
   * activation-token request, which requires login — but never to Agent
   * API calls. auth.login/register/logout/me update it automatically.
   */
  authToken?: string;
  locale?: MuonroiLocale;
  fetchImpl?: MuonroiFetchImpl;
  /** Per-request timeout in ms. Default 30000; 0 disables. */
  timeoutMs?: number;
  /** Retry policy for idempotent methods; `false` disables. */
  retry?: MuonroiRetryOptions | false;
}

export interface MuonroiRequestOptions {
  method?: string;
  /** Path starting with "/", resolved against baseUrl. */
  path: string;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  /** Credential group. Default "api". */
  auth?: MuonroiAuthGroup;
  /**
   * Opt in to attaching the activation token as Authorization: Bearer.
   * If no token is cached/provided yet, one is fetched first via
   * POST /api/ui/activation-token.
   */
  attachActivation?: boolean;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  responseType?: "json" | "blob" | "text";
  /** Override retry for this call (still idempotent-methods only). */
  retry?: MuonroiRetryOptions | false;
  timeoutMs?: number;
}

/* Payload/response shapes. Backends evolve, so these are intentionally
 * permissive: known fields typed, everything else passed through. */

export interface LicenseStatus {
  valid?: boolean;
  isValid?: boolean;
  tier?: string;
  features?: string[];
  expiresAt?: string;
  [key: string]: unknown;
}

export interface ActivationStatus {
  activated?: boolean;
  isActivated?: boolean;
  tier?: string;
  features?: string[];
  expiresAt?: string;
  [key: string]: unknown;
}

export interface ActivationTokenResult {
  token: string;
  /** ISO expiry when the backend reports one. */
  expiresAt?: string;
  /** Raw backend response. */
  raw: Record<string, unknown>;
}

export interface WorkflowPayload {
  id?: string | number;
  name?: string;
  graph?: unknown;
  nodes?: unknown[];
  edges?: unknown[];
  /** Set by publish(): ask the backend to publish on save. */
  publish?: boolean;
  /** Optimistic-concurrency guard: version the editor loaded. The backend
   * returns 409 { code: "version-conflict", currentVersion } on mismatch. */
  expectedVersion?: number;
  [key: string]: unknown;
}

export interface WorkflowSummary {
  id: string | number;
  name?: string;
  status?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface SimulatePayload {
  workflowId?: string | number;
  graph?: unknown;
  facts?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface RunManualPayload {
  workflowId?: string | number;
  facts?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface RunSummary {
  id: string | number;
  workflowId?: string | number;
  status?: string;
  startedAt?: string;
  finishedAt?: string;
  [key: string]: unknown;
}

export interface LogQuery {
  level?: string;
  search?: string;
  from?: string;
  to?: string;
  take?: number;
  skip?: number;
  [key: string]: string | number | boolean | undefined | null;
}

export interface PdfTemplatePayload {
  id?: string | number;
  name?: string;
  template?: unknown;
  [key: string]: unknown;
}

export interface DecisionTablePayload {
  id?: string | number;
  name?: string;
  table?: unknown;
  inputs?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface AgentWorkflowPayload {
  name?: string;
  graph?: unknown;
  nodes?: unknown[];
  edges?: unknown[];
  [key: string]: unknown;
}

export interface FeelEvaluatePayload {
  expression: string;
  context?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface FeelEvaluateResult {
  result?: unknown;
  value?: unknown;
  error?: string;
  [key: string]: unknown;
}

export interface AuthUser {
  id?: string | number;
  email?: string;
  displayName?: string;
  tenantId?: string;
  /** "Admin" | "User" within the tenant. */
  role?: string;
  /** Host-side platform admin (manages tenants). */
  isHostAdmin?: boolean;
  /** Feature permissions, e.g. "workflows.manage", "users.manage". */
  permissions?: string[];
  [key: string]: unknown;
}

export interface TenantSummary {
  tenantId: string;
  shopName?: string;
  edition?: string;
  subscriptionStatus?: string;
  userCount?: number;
  [key: string]: unknown;
}

export interface DashboardStats {
  tenantId?: string;
  edition?: string;
  licenseTier?: string;
  counts?: Record<string, number>;
  recentRuns?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

export interface AuthSession {
  token: string;
  tokenType?: string;
  expiresAt?: string;
  user?: AuthUser;
  [key: string]: unknown;
}

export interface RegisterPayload {
  email: string;
  password: string;
  displayName?: string;
  tenantId?: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

/* Admin write API (0.4.0) + dynamic UI options. Permissive like the rest:
 * known fields typed, everything else passed through. */

export interface AdminTenant extends TenantSummary {
  isActive?: boolean;
}

export interface AdminUser extends AuthUser {
  isActive?: boolean;
  permissions?: string[];
}

export interface CreateTenantRequest {
  tenantId: string;
  shopName: string;
  edition?: string;
  adminEmail: string;
  adminDisplayName?: string;
  /** Omit to have the backend generate one (returned once, see below). */
  adminPassword?: string;
  [key: string]: unknown;
}

export interface CreateTenantResult {
  tenant: AdminTenant;
  adminUser: AdminUser;
  /** Present only when the backend generated the admin password. */
  temporaryPassword?: string;
  [key: string]: unknown;
}

export interface UpdateTenantRequest {
  shopName?: string;
  edition?: string;
  subscriptionStatus?: string;
  [key: string]: unknown;
}

export interface CreateUserRequest {
  email: string;
  displayName?: string;
  role?: string;
  tenantId?: string;
  /** Omit to have the backend generate one (returned once, see below). */
  password?: string;
  [key: string]: unknown;
}

export interface CreateUserResult {
  user: AdminUser;
  /** Present only when the backend generated the password. */
  temporaryPassword?: string;
  [key: string]: unknown;
}

export interface UpdateUserRequest {
  role?: string;
  /** Feature permissions; `null` resets to the role defaults. */
  permissions?: string[] | null;
  [key: string]: unknown;
}

export interface ResetUserPasswordRequest {
  /** Omit to have the backend generate one (returned once). */
  password?: string;
  [key: string]: unknown;
}

export interface ResetUserPasswordResult {
  user?: AdminUser;
  temporaryPassword?: string;
  [key: string]: unknown;
}

export interface AuditEntry {
  id: string | number;
  actorEmail?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  tenantId?: string;
  details?: string | Record<string, unknown> | null;
  createdAt: string;
  [key: string]: unknown;
}

export interface AuditQuery {
  tenantId?: string;
  actorEmail?: string;
  action?: string;
  targetType?: string;
  from?: string;
  to?: string;
  take?: number;
  skip?: number;
  [key: string]: string | number | boolean | undefined | null;
}

/** One dynamic option list entry for a contract `optionsSource` field. */
export interface UiOptionField {
  name: string;
  label: string;
  [key: string]: unknown;
}

export interface UiOptionDecisionTable {
  value: string;
  label: string;
  inputs: UiOptionField[];
  outputs: UiOptionField[];
  [key: string]: unknown;
}

export interface UiOptionPdfTemplate {
  value: string;
  label: string;
  documentType?: string;
  [key: string]: unknown;
}

export interface UiOptionPermission {
  key: string;
  labelVi: string;
  [key: string]: unknown;
}

/**
 * GET /api/ui/options: the current dynamic options behind contract
 * `optionsSource` fields (decision tables, PDF templates) plus edition and
 * permission catalogs for admin screens.
 */
export interface UiOptions {
  decisionTables: UiOptionDecisionTable[];
  pdfTemplates: UiOptionPdfTemplate[];
  editions: string[];
  permissions: UiOptionPermission[];
  [key: string]: unknown;
}

/** Realtime Studio events (SignalR hub /hubs/studio, tenant-scoped). */
export interface PresenceUser {
  connectionId: string;
  userId: number;
  displayName: string;
  email: string;
  workflowName?: string | null;
  mode: "viewing" | "editing" | string;
  connectedAt?: string;
}
export interface PresenceChangedEvent {
  tenantId: string;
  users: PresenceUser[];
}
export interface WorkflowSavedEvent {
  tenantId: string;
  workflowId: number;
  name: string;
  version: number;
  status: string;
  savedBy: string;
  savedByName?: string | null;
  savedAt?: string;
}
export interface RunStartedEvent {
  tenantId: string;
  workflowName: string;
  triggerType: string;
  startedAt?: string;
}
export interface RunProgressEvent {
  tenantId: string;
  workflowName: string;
  nodeId: string;
  label: string;
  type: string;
  status: string;
  durationMs: number;
  effect?: string;
  error?: string | null;
}
export interface RunCompletedEvent {
  tenantId: string;
  runId: string;
  workflowName: string;
  triggerType: string;
  status: string;
  durationMs: number;
  error?: string | null;
  finishedAt?: string;
}
