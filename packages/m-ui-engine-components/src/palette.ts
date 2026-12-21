/**
 * Headless palette logic for <mu-node-palette>: contract nodes grouped by
 * their localized group label (via @muonroi/ui-engine-contract), with
 * diacritic-insensitive search across both languages.
 */
import type { UiContract } from "@muonroi/ui-engine-contract";
import { paletteGroups, type PaletteGroup } from "@muonroi/ui-engine-contract";
import { localized, type MuLang } from "./i18n.js";

export type { PaletteGroup };

/** Lowercases and strips Vietnamese diacritics so "dieu kien" finds "Điều kiện". */
export function foldSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d");
}

/** Host context filter for the palette (e.g. pricing vs generic workflows). */
export interface MuPaletteTypeFilter {
  /** When set, only these node types are shown. */
  visibleTypes?: string[] | null;
  /** Node types to hide (applied after visibleTypes). */
  hiddenTypes?: string[] | null;
}

export function isTypeVisible(type: string, filter?: MuPaletteTypeFilter | null): boolean {
  if (!filter) return true;
  if (filter.visibleTypes && !filter.visibleTypes.includes(type)) return false;
  if (filter.hiddenTypes && filter.hiddenTypes.includes(type)) return false;
  return true;
}

export function filterPaletteGroups(
  contract: UiContract | null | undefined,
  query: string,
  lang: MuLang = "vi",
  filter?: MuPaletteTypeFilter | null
): PaletteGroup[] {
  if (!contract) return [];
  const groups = paletteGroups(contract)
    .map((group) => ({
      group: group.group,
      nodes: group.nodes.filter((node) => isTypeVisible(node.type, filter))
    }))
    .filter((group) => group.nodes.length > 0);
  const q = foldSearchText(query.trim());
  if (!q) return groups;
  return groups
    .map((group) => ({
      group: group.group,
      nodes: group.nodes.filter((node) =>
        foldSearchText(
          [
            node.type,
            localized(node.label, lang),
            node.label?.vi,
            node.label?.en,
            node.description?.vi,
            node.description?.en,
            localized(group.group, lang)
          ].join(" ")
        ).includes(q)
      )
    }))
    .filter((group) => group.nodes.length > 0);
}
