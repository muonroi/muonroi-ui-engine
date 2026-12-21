import type { LocalizedText, UiContract, UiNodeDef } from "./types.js";

/** Finds a node definition by its stable type id. */
export function nodeByType(contract: UiContract, type: string): UiNodeDef | undefined {
  return contract.nodes.find((node) => node.type === type);
}

export interface PaletteGroup {
  group: LocalizedText;
  nodes: UiNodeDef[];
}

/**
 * Groups nodes into palette sections by their localized group label,
 * preserving first-seen group order and node order within each group.
 */
export function paletteGroups(contract: UiContract): PaletteGroup[] {
  const groups = new Map<string, PaletteGroup>();
  for (const node of contract.nodes) {
    const group = node.group ?? { vi: "Khác", en: "Other" };
    const key = `${group.vi ?? ""}\u0000${group.en ?? ""}`;
    let entry = groups.get(key);
    if (!entry) {
      entry = { group, nodes: [] };
      groups.set(key, entry);
    }
    entry.nodes.push(node);
  }
  return [...groups.values()];
}
