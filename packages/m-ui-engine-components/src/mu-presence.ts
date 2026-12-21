/**
 * <mu-presence> — realtime presence bar: who is online in this tenant and
 * which workflow each person is viewing/editing. Framework-free; the host
 * feeds it from its SignalR (or any realtime) connection:
 *
 *   presence.users = [{ displayName, email, workflowName, mode }];
 *   presence.currentWorkflow = "Quy trình tính giá"; // highlight co-editors
 *   presence.lang = "vi";
 *
 * Users on the same workflow as `currentWorkflow` are highlighted; when
 * someone else is editing it, a warning line is shown (overwrite risk).
 */
import { HTMLElementBase, esc } from "./base.js";
import { iconSvg } from "./icons.js";
import { normalizeLang, t, type MuLang } from "./i18n.js";
import { MU_HOST_CSS } from "./tokens.js";

export interface MuPresenceUser {
  connectionId?: string;
  userId?: number;
  displayName?: string;
  email?: string;
  workflowName?: string | null;
  mode?: "viewing" | "editing" | string;
}

const CSS = `${MU_HOST_CSS}
:host { display: block; }
.bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  font-size: 13px; color: var(--_muted); }
.bar .cap { display: inline-flex; align-items: center; gap: 6px; font-weight: 750;
  color: var(--_brand-dark); }
.avatars { display: inline-flex; }
.avatar { width: 28px; height: 28px; border-radius: 50%; background: var(--_brand);
  color: #fff; display: inline-flex; align-items: center; justify-content: center;
  font-weight: 900; font-size: 12px; border: 2px solid var(--_surface);
  margin-left: -7px; position: relative; }
.avatar:first-child { margin-left: 0; }
.avatar.same { background: #b45309; }
.avatar .dot { position: absolute; right: -1px; bottom: -1px; width: 9px; height: 9px;
  border-radius: 50%; background: #16a34a; border: 2px solid var(--_surface); }
.who { line-height: 1.35; }
.warn { color: #92400e; background: #fef3c7; border: 1px solid #f59e0b;
  border-radius: 9px; padding: 6px 10px; font-weight: 700; }
`;

export class MuPresence extends HTMLElementBase {
  static observedAttributes = ["lang", "current-workflow"];

  private userList: MuPresenceUser[] = [];
  private root: ShadowRoot | null = null;

  get users(): MuPresenceUser[] { return this.userList; }
  set users(value: MuPresenceUser[] | null | undefined) {
    this.userList = value ?? [];
    this.render();
  }

  get currentWorkflow(): string { return this.getAttribute("current-workflow") ?? ""; }
  set currentWorkflow(value: string) { this.setAttribute("current-workflow", value); }

  get lang(): MuLang { return normalizeLang(this.getAttribute("lang")); }
  set lang(value: string) { this.setAttribute("lang", value); }

  connectedCallback(): void {
    if (!this.root) {
      this.root = this.attachShadow({ mode: "open" });
      this.root.innerHTML = `<style>${CSS}</style><div class="bar" part="bar"></div>`;
    }
    this.render();
  }

  attributeChangedCallback(): void {
    if (this.root) this.render();
  }

  private render(): void {
    const bar = this.root?.querySelector<HTMLElement>(".bar");
    if (!bar) return;
    const lang = this.lang;
    const current = this.currentWorkflow.trim();
    // One avatar per person, even with several tabs/connections.
    const byUser = new Map<string, MuPresenceUser>();
    for (const u of this.userList) {
      const key = String(u.userId ?? u.email ?? u.connectionId ?? Math.random());
      const prev = byUser.get(key);
      if (!prev || (u.mode === "editing" && prev.mode !== "editing")) byUser.set(key, u);
    }
    const people = [...byUser.values()];
    if (!people.length) {
      bar.innerHTML = `<span class="cap">${iconSvg("users", 15)} ${esc(t(lang, "presenceOffline"))}</span>`;
      return;
    }
    const sameWorkflow = current
      ? people.filter((u) => (u.workflowName ?? "").trim() === current)
      : [];
    const editorsHere = sameWorkflow.filter((u) => u.mode === "editing");
    const describe = (u: MuPresenceUser): string => {
      const name = u.displayName || u.email || "?";
      if (!u.workflowName) return `${name} — ${t(lang, "presenceOnline")}`;
      return `${name} — ${u.mode === "editing" ? t(lang, "presenceEditing") : t(lang, "presenceViewing")} “${u.workflowName}”`;
    };
    bar.innerHTML =
      `<span class="cap">${iconSvg("users", 15)} ${esc(t(lang, "presenceOnline"))} (${people.length})</span>` +
      `<span class="avatars">${people.map((u) => {
        const name = u.displayName || u.email || "?";
        const initial = (name.trim()[0] ?? "?").toUpperCase();
        const same = current && (u.workflowName ?? "").trim() === current;
        return `<span class="avatar${same ? " same" : ""}" title="${esc(describe(u))}">${esc(initial)}<span class="dot"></span></span>`;
      }).join("")}</span>` +
      `<span class="who">${esc(people.map(describe).join(" · "))}</span>` +
      (editorsHere.length > 1
        ? `<span class="warn">${esc(t(lang, "presenceCoEditing"))}</span>`
        : "");
  }
}
