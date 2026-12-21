/**
 * Generic output-port logic for <mu-workflow-canvas>, driven by the contract
 * definition (`def.ports.outputs`) instead of hard-coded true/false branches.
 *
 * A node may declare any number of output ports: a plain step declares one
 * `dependsOn` port (no visible label), a condition declares `true`/`false`,
 * a loop declares `each`/`done`, and future node types may declare kinds
 * this package has never heard of — they still render, connect and label
 * correctly from the contract alone. Without a contract definition (not
 * loaded yet, or an unknown node type) the ports are inferred from the
 * node's existing outgoing edge kinds, falling back to the legacy
 * true/false pair or a single plain `dependsOn` port.
 */
import type { LocalizedText, UiNodeDef } from "@muonroi/ui-engine-contract";
import { localized, t, type MuLang } from "./i18n.js";

/** One output port: contract `UiPort`, with the label optional for fallbacks. */
export interface MuOutputPort {
  kind: string;
  label?: LocalizedText;
}

function uniqueKinds(kinds: readonly string[] | null | undefined): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const kind of kinds ?? []) {
    if (typeof kind !== "string" || !kind || seen.has(kind)) continue;
    seen.add(kind);
    result.push(kind);
  }
  return result;
}

/**
 * Output ports to render for a node. The contract definition wins whenever
 * it is present (an empty `outputs` list means a terminal node: no ports).
 * Without a definition, `fallbackKinds` (the kinds of the node's existing
 * outgoing edges) are used: any true/false edge implies the legacy pair,
 * other kinds (e.g. a loop's each/done) are taken as-is, and no edges at
 * all means one plain `dependsOn` port.
 */
export function resolveOutputPorts(
  def: UiNodeDef | undefined,
  fallbackKinds: readonly string[] = []
): MuOutputPort[] {
  if (def) {
    const declared = (def.ports?.outputs ?? []).filter(
      (p) => p && typeof p.kind === "string" && p.kind
    );
    return uniqueKinds(declared.map((p) => p.kind)).map(
      (kind) => declared.find((p) => p.kind === kind) as MuOutputPort
    );
  }
  const kinds = uniqueKinds(fallbackKinds).filter((kind) => kind !== "dependsOn");
  if (!kinds.length) return [{ kind: "dependsOn" }];
  if (kinds.every((kind) => kind === "true" || kind === "false")) {
    return [{ kind: "true" }, { kind: "false" }];
  }
  return kinds.map((kind) => ({ kind }));
}

/**
 * Vertical position of port `index` of `count`, as a fraction of the node
 * height: one port centred, two ports at the legacy 32%/68% branch spots,
 * three or more spread evenly (25/50/75%, 20/40/60/80%, …).
 */
export function outputPortFraction(index: number, count: number): number {
  if (count <= 1) return 0.5;
  if (count === 2) return index <= 0 ? 0.32 : 0.68;
  return (index + 1) / (count + 1);
}

/**
 * Anchor fraction for an edge of `kind` leaving a node: the position of the
 * matching declared port, or the legacy true/false/plain spot when the kind
 * is not among the node's ports (stale graph, contract not loaded).
 */
export function outputPortAnchorFraction(
  def: UiNodeDef | undefined,
  kind: string,
  fallbackKinds: readonly string[] = []
): number {
  const ports = resolveOutputPorts(def, fallbackKinds);
  const index = ports.findIndex((p) => p.kind === kind);
  if (index >= 0) return outputPortFraction(index, ports.length);
  return kind === "true" ? 0.32 : kind === "false" ? 0.68 : 0.5;
}

const KIND_COLORS: Record<string, string> = {
  true: "var(--_ok)",
  false: "var(--_bad)",
  each: "var(--_brand)",
  done: "var(--_muted)",
  dependsOn: "var(--_brand)",
  error: "var(--_bad)"
};

/** Palette for port kinds this package does not know yet (hashed by kind). */
const UNKNOWN_KIND_COLORS = [
  "var(--_warn)", "var(--_brand-dark)", "var(--_ok)", "var(--_bad)", "var(--_muted)"
];

/** Colour of an output port (and its label) for `kind`. */
export function outputPortColor(kind: string): string {
  const known = KIND_COLORS[kind];
  if (known) return known;
  let hash = 0;
  for (const ch of kind) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return UNKNOWN_KIND_COLORS[hash % UNKNOWN_KIND_COLORS.length];
}

/**
 * Colour of an edge of `kind`. Same mapping as the port it leaves, except
 * the plain `dependsOn` edge keeps its muted grey-teal stroke.
 */
export function outputEdgeColor(kind: string): string {
  return kind === "dependsOn" ? "#7d9999" : outputPortColor(kind);
}

/**
 * Visible label for a port: the contract label when present, the built-in
 * Đúng/Sai (True/False) strings for legacy branch ports without one, the
 * raw kind for any other unlabelled kind, and "" for the plain `dependsOn`
 * port (never labelled, as before). Never throws on partial labels.
 */
export function portLabelText(port: MuOutputPort | undefined, lang: MuLang): string {
  if (!port || port.kind === "dependsOn") return "";
  const fromContract = localized(port.label, lang);
  if (fromContract) return fromContract;
  if (port.kind === "true") return t(lang, "trueBranch");
  if (port.kind === "false") return t(lang, "falseBranch");
  return port.kind;
}

/** Visible label for an edge of `kind` leaving a node defined by `def`. */
export function outputPortLabel(
  def: UiNodeDef | undefined,
  kind: string,
  lang: MuLang
): string {
  const port = (def?.ports?.outputs ?? []).find((p) => p?.kind === kind);
  return portLabelText(port ?? { kind }, lang);
}
