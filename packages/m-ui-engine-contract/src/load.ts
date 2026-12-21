import { CONTRACT_VERSION_SUPPORTED, type UiContract } from "./types.js";
import { assertContract } from "./validate.js";

/** Minimal structural fetch shape so tests/consumers can stub it easily. */
export interface ContractFetchResponse {
  status: number;
  ok: boolean;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
}

export type ContractFetchImpl = (
  input: string,
  init?: { method?: string; headers?: Record<string, string>; signal?: AbortSignal }
) => Promise<ContractFetchResponse>;

export interface ContractCacheEntry {
  contract: UiContract;
  etag: string | null;
}

/** Map-like cache; a plain `new Map()` satisfies this. */
export interface ContractCache {
  get(key: string): ContractCacheEntry | undefined;
  set(key: string, value: ContractCacheEntry): unknown;
}

export interface LoadContractOptions {
  fetchImpl?: ContractFetchImpl;
  headers?: Record<string, string>;
  /**
   * Cache to use, keyed by URL. `true`/omitted uses a shared in-memory cache,
   * `false` disables caching, or pass your own Map-like store.
   */
  cache?: ContractCache | boolean;
  /** Expected contract major version. Defaults to the supported major (1). */
  expectedMajor?: number;
  signal?: AbortSignal;
}

export interface LoadContractResult {
  contract: UiContract;
  etag: string | null;
  fromCache: boolean;
}

const sharedCache = new Map<string, ContractCacheEntry>();

/** Clears the shared in-memory contract cache (mainly for tests). */
export function clearContractCache(): void {
  sharedCache.clear();
}

function majorOf(version: string): number {
  return Number.parseInt(version.split(".")[0] ?? "", 10);
}

/**
 * Loads and validates a UiContract from `url` (typically
 * `${baseUrl}/api/ui/contract`).
 *
 * Sends `If-None-Match` when a cached ETag exists and returns the cached
 * contract on 304. Throws a clear error when the contract major version is
 * not the expected/supported one, when the payload fails validation, or on
 * a non-2xx response.
 */
export async function loadContract(
  url: string,
  opts: LoadContractOptions = {}
): Promise<LoadContractResult> {
  const fetchImpl: ContractFetchImpl =
    opts.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  const cache: ContractCache | null =
    opts.cache === false ? null : opts.cache === true || opts.cache === undefined ? sharedCache : opts.cache;
  const cached = cache?.get(url);

  const headers: Record<string, string> = { Accept: "application/json", ...opts.headers };
  if (cached?.etag) headers["If-None-Match"] = cached.etag;

  const response = await fetchImpl(url, { method: "GET", headers, signal: opts.signal });

  if (response.status === 304) {
    if (cached) return { contract: cached.contract, etag: cached.etag, fromCache: true };
    throw new Error(`loadContract: server returned 304 for ${url} but no cached contract exists`);
  }
  if (!response.ok) {
    throw new Error(`loadContract: GET ${url} failed with HTTP ${response.status}`);
  }

  const contract = assertContract(await response.json());

  const expectedMajor = opts.expectedMajor ?? majorOf(CONTRACT_VERSION_SUPPORTED);
  const actualMajor = majorOf(contract.contractVersion);
  if (actualMajor !== expectedMajor) {
    throw new Error(
      `Unsupported UiContract major version: server sent contractVersion "${contract.contractVersion}" ` +
        `(major ${actualMajor}) but this client supports major ${expectedMajor} ` +
        `(CONTRACT_VERSION_SUPPORTED=${CONTRACT_VERSION_SUPPORTED}). ` +
        `Upgrade @muonroi/ui-engine-contract or pin a compatible backend.`
    );
  }

  const etag = response.headers.get("etag") ?? response.headers.get("ETag");
  cache?.set(url, { contract, etag });
  return { contract, etag, fromCache: false };
}
