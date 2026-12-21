/**
 * Shared element plumbing. The HTMLElement base is resolved defensively so
 * importing this package in Node (SSR, tests, tooling) never throws — the
 * elements simply cannot be defined until a DOM exists.
 */
import type { UiContract } from "@muonroi/ui-engine-contract";
import { loadContract } from "@muonroi/ui-engine-contract";

export const HTMLElementBase: typeof HTMLElement =
  (globalThis as { HTMLElement?: typeof HTMLElement }).HTMLElement ??
  (class {} as unknown as typeof HTMLElement);

export function esc(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string
  );
}

/** Dispatches a bubbling, shadow-crossing CustomEvent from a component. */
export function emit<T>(host: HTMLElement, name: string, detail: T): void {
  host.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
}

/**
 * Contract source shared by palette/canvas/properties: accepts either a
 * contract object (property) or a URL (attribute/property, loaded with the
 * contract package's ETag-aware loader). `onChange` fires after either path
 * resolves; load failures land in `error` instead of throwing.
 */
export interface MuContractLoadedDetail { contract: UiContract }
export interface MuContractErrorDetail { error: string }

export interface ContractSourceHooks {
  onLoaded?: (contract: UiContract) => void;
  onError?: (error: string) => void;
}

export class ContractSource {
  contract: UiContract | null = null;
  error: string | null = null;
  loading = false;
  private url: string | null = null;
  private requestSeq = 0;

  constructor(
    private readonly onChange: () => void,
    private readonly hooks: ContractSourceHooks = {}
  ) {}

  setContract(contract: UiContract | null | undefined): void {
    this.contract = contract ?? null;
    this.error = null;
    this.loading = false;
    this.requestSeq += 1; // invalidate any in-flight URL load
    this.onChange();
    if (this.contract) this.hooks.onLoaded?.(this.contract);
  }

  setUrl(url: string | null | undefined): void {
    const next = url?.trim() ? url.trim() : null;
    if (next === this.url) return;
    this.url = next;
    if (!next) return;
    const seq = ++this.requestSeq;
    this.loading = true;
    this.error = null;
    this.onChange();
    loadContract(next)
      .then((result) => {
        if (seq !== this.requestSeq) return;
        this.contract = result.contract;
        this.loading = false;
        this.onChange();
        this.hooks.onLoaded?.(this.contract);
      })
      .catch((err: unknown) => {
        if (seq !== this.requestSeq) return;
        this.loading = false;
        this.error = err instanceof Error ? err.message : String(err);
        this.onChange();
        this.hooks.onError?.(this.error);
      });
  }
}
