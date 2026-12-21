/**
 * <mu-app-shell> — SaaS shell: left sidebar + topbar + user menu + tenant
 * display/switcher, themed by the same --mu-* design tokens.
 *
 *   <mu-app-shell app-name="Muonroi Studio" lang="vi">
 *     <span slot="title">Tổng quan</span>
 *     <div slot="actions">…</div>
 *     …page content (default slot)…
 *   </mu-app-shell>
 *   shell.navItems = [{id:"dashboard",label:"Tổng quan",icon:"home"}, …];
 *   shell.user = { displayName, email, role, tenantId };   // AuthUser shape
 *   shell.tenants = [{ tenantId:"default", shopName:"Muonroi Store" }];
 *   shell.active = "dashboard";
 *   shell.addEventListener("navigate", e => show(e.detail.id));
 *   shell.addEventListener("logout", () => …);
 *   shell.addEventListener("tenant-change", e => …e.detail.tenantId);
 *   shell.focusMode = true;  // hide sidebar + topbar (editor focus mode)
 *   shell.addEventListener("focus-change", e => …e.detail.focus);
 *   // Esc exits focus mode automatically and emits focus-change.
 *
 * The host app decides which nav items exist (permission filtering); the
 * shell only renders. On narrow screens the sidebar becomes an overlay
 * toggled from the topbar.
 */
import type { AuthUser, TenantSummary } from "@muonroi/ui-engine-client";
import { HTMLElementBase, emit, esc } from "./base.js";
import { iconSvg } from "./icons.js";
import { normalizeLang, t, type MuLang } from "./i18n.js";
import { MU_HOST_CSS } from "./tokens.js";

export interface MuNavItem {
  id: string;
  label: string;
  icon?: string;
  badge?: string;
  hidden?: boolean;
}

export interface MuNavigateDetail { id: string }
export interface MuTenantChangeDetail { tenantId: string }
export interface MuFocusChangeDetail { focus: boolean }

const CSS = `${MU_HOST_CSS}
:host { height: 100%; }
.shell { display: grid; grid-template-columns: var(--mu-sidebar-width, 244px) minmax(0, 1fr);
  min-height: 100%; }
.sidebar { background: var(--mu-sidebar-bg, #0b3d3d); color: var(--mu-sidebar-text, #e6f2f2);
  display: flex; flex-direction: column; gap: 6px; padding: 18px 14px;
  position: sticky; top: 0; height: 100vh; height: 100dvh; overflow-y: auto; z-index: 30; }
.brand { font-size: 19px; font-weight: 900; letter-spacing: .01em; padding: 2px 8px 4px; }
.brand-sub { font-size: 12.5px; opacity: .8; padding: 0 8px 12px; line-height: 1.45; }
.tenant { background: rgba(255,255,255,.10); border: 1px solid rgba(255,255,255,.22);
  border-radius: 11px; padding: 10px 12px; margin-bottom: 12px; }
.tenant .cap { font-size: 11px; font-weight: 800; text-transform: uppercase;
  letter-spacing: .06em; opacity: .75; }
.tenant .name { font-weight: 800; margin-top: 2px; word-break: break-word; }
.tenant select { width: 100%; margin-top: 7px; background: rgba(255,255,255,.14);
  color: inherit; border-color: rgba(255,255,255,.3); }
.tenant select option { color: #1d2a2a; }
nav { display: flex; flex-direction: column; gap: 3px; }
nav button { display: flex; align-items: center; gap: 10px; text-align: left;
  background: transparent; border: 0; color: inherit; border-radius: 10px;
  padding: 11px 12px; font-weight: 700; min-height: 44px; }
nav button:hover { background: rgba(255,255,255,.12); }
nav button.active { background: rgba(255,255,255,.20); box-shadow: inset 3px 0 0 #fff; }
nav .badge { margin-left: auto; background: rgba(255,255,255,.22); border-radius: 999px;
  font-size: 11.5px; font-weight: 800; padding: 2px 8px; }
.side-foot { margin-top: auto; font-size: 12.5px; opacity: .85; padding: 12px 8px 0;
  border-top: 1px solid rgba(255,255,255,.18); line-height: 1.5; }
.main { min-width: 0; display: flex; flex-direction: column; }
.topbar { display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
  padding: 13px 20px; background: var(--_surface); border-bottom: 1px solid var(--_border);
  position: sticky; top: 0; z-index: 20; }
.topbar .title { font-size: 18px; font-weight: 900; color: var(--_brand-dark); }
.menu-btn { display: none; background: var(--_brand-soft); border: 1px solid var(--_border);
  border-radius: 9px; padding: 8px 10px; line-height: 0; color: var(--_brand-dark); }
.spacer { flex: 1; }
.user-menu { position: relative; }
.user-menu summary { list-style: none; cursor: pointer; display: flex; align-items: center;
  gap: 9px; font-weight: 750; padding: 6px 8px; border-radius: 10px; }
.user-menu summary::-webkit-details-marker { display: none; }
.user-menu summary:hover { background: var(--_brand-soft); }
.avatar { width: 34px; height: 34px; border-radius: 50%; background: var(--_brand);
  color: #fff; display: inline-flex; align-items: center; justify-content: center;
  font-weight: 900; font-size: 14px; flex: 0 0 auto; }
.user-meta { line-height: 1.25; }
.user-meta .role { display: block; font-size: 12px; color: var(--_muted); font-weight: 650; }
.menu-pop { position: absolute; right: 0; top: calc(100% + 6px); min-width: 230px;
  background: var(--_surface); border: 1px solid var(--_border); border-radius: 12px;
  box-shadow: 0 14px 34px rgba(0,0,0,.16); padding: 12px; z-index: 40; }
.menu-pop .email { font-size: 13px; color: var(--_muted); word-break: break-all; margin-bottom: 10px; }
.menu-pop button { width: 100%; display: flex; align-items: center; gap: 8px;
  background: var(--_brand-soft); border: 1px solid var(--_border); border-radius: 9px;
  padding: 10px 12px; font-weight: 750; color: var(--_brand-dark); }
.content { min-width: 0; }
/* Focus mode: editor takes the whole viewport; sidebar/topbar hidden.
   Content (canvas/palette/properties) keeps its state — nothing re-renders. */
:host([focus]) .shell { grid-template-columns: minmax(0, 1fr); }
:host([focus]) .sidebar, :host([focus]) .topbar, :host([focus]) .scrim { display: none; }
:host([focus]) .main { height: 100vh; height: 100dvh; }
:host([focus]) .content { flex: 1; min-height: 0; overflow: auto; }
.scrim { display: none; }
@media (max-width: 900px) {
  .shell { grid-template-columns: minmax(0, 1fr); }
  .sidebar { position: fixed; left: 0; top: 0; width: var(--mu-sidebar-width, 244px);
    transform: translateX(-105%); transition: transform .2s ease; }
  .sidebar.open { transform: none; box-shadow: 0 0 40px rgba(0,0,0,.35); }
  .menu-btn { display: inline-flex; }
  .scrim { display: block; position: fixed; inset: 0; background: rgba(10,30,30,.45); z-index: 25; }
  .scrim[hidden] { display: none; }
}
`;

export class MuAppShell extends HTMLElementBase {
  static observedAttributes = ["app-name", "app-subtitle", "tenant-name", "edition", "active", "lang", "focus"];

  private items: MuNavItem[] = [];
  private currentUser: AuthUser | null = null;
  private tenantList: TenantSummary[] = [];
  private root: ShadowRoot | null = null;

  get navItems(): MuNavItem[] { return this.items; }
  set navItems(value: MuNavItem[] | null | undefined) {
    this.items = value ?? [];
    this.render();
  }

  get user(): AuthUser | null { return this.currentUser; }
  set user(value: AuthUser | null | undefined) {
    this.currentUser = value ?? null;
    this.render();
  }

  get tenants(): TenantSummary[] { return this.tenantList; }
  set tenants(value: TenantSummary[] | null | undefined) {
    this.tenantList = value ?? [];
    this.render();
  }

  get active(): string { return this.getAttribute("active") ?? ""; }
  set active(value: string) { this.setAttribute("active", value); }

  get lang(): MuLang { return normalizeLang(this.getAttribute("lang")); }
  set lang(value: string) { this.setAttribute("lang", value); }

  /** Focus mode: sidebar + topbar hidden, content fills the viewport. */
  get focusMode(): boolean { return this.hasAttribute("focus"); }
  set focusMode(value: boolean) {
    const next = !!value;
    if (next === this.focusMode) return;
    this.toggleAttribute("focus", next);
    emit<MuFocusChangeDetail>(this, "focus-change", { focus: next });
  }

  toggleFocus(): void { this.focusMode = !this.focusMode; }

  private onKeydown = (e: KeyboardEvent): void => {
    if (e.key === "Escape" && this.focusMode && !e.defaultPrevented)
      this.focusMode = false;
  };

  connectedCallback(): void {
    if (!this.root) {
      this.root = this.attachShadow({ mode: "open" });
      this.root.innerHTML = `<style>${CSS}</style>
        <div class="shell">
          <aside class="sidebar" part="sidebar"></aside>
          <div class="scrim" hidden></div>
          <div class="main">
            <header class="topbar" part="topbar"></header>
            <div class="content"><slot></slot></div>
          </div>
        </div>`;
    }
    document.addEventListener("keydown", this.onKeydown);
    this.render();
  }

  disconnectedCallback(): void {
    document.removeEventListener("keydown", this.onKeydown);
  }

  attributeChangedCallback(): void {
    if (this.root) this.render();
  }

  private tenantName(): string {
    const fromAttr = this.getAttribute("tenant-name");
    if (fromAttr) return fromAttr;
    const current = this.tenantList.find((x) => x.tenantId === this.currentUser?.tenantId);
    return current?.shopName ?? current?.tenantId ?? this.currentUser?.tenantId ?? "";
  }

  private render(): void {
    if (!this.root) return;
    const lang = this.lang;
    const sidebar = this.root.querySelector<HTMLElement>(".sidebar");
    const topbar = this.root.querySelector<HTMLElement>(".topbar");
    if (!sidebar || !topbar) return;
    const appName = this.getAttribute("app-name") ?? "Muonroi";
    const subtitle = this.getAttribute("app-subtitle") ?? "";
    const edition = this.getAttribute("edition") ?? "";
    const tenantName = this.tenantName();
    const switcher = this.tenantList.length > 1
      ? `<select class="tenant-select" aria-label="${esc(t(lang, "tenant"))}">${
          this.tenantList.map((x) =>
            `<option value="${esc(x.tenantId)}" ${x.tenantId === this.currentUser?.tenantId ? "selected" : ""}>${
              esc(x.shopName ?? x.tenantId)}</option>`).join("")
        }</select>`
      : "";
    sidebar.innerHTML =
      `<div class="brand">${esc(appName)}</div>` +
      (subtitle ? `<div class="brand-sub">${esc(subtitle)}</div>` : "") +
      (tenantName || switcher
        ? `<div class="tenant"><div class="cap">${esc(t(lang, "tenant"))}</div>
             <div class="name">${esc(tenantName)}</div>${switcher}</div>`
        : "") +
      `<nav>${this.items.filter((i) => !i.hidden).map((item) =>
        `<button data-nav="${esc(item.id)}" class="${item.id === this.active ? "active" : ""}"
           aria-current="${item.id === this.active ? "page" : "false"}">
           ${iconSvg(item.icon, 18)}<span>${esc(item.label)}</span>
           ${item.badge ? `<span class="badge">${esc(item.badge)}</span>` : ""}
         </button>`).join("")}</nav>` +
      (edition ? `<div class="side-foot">${esc(t(lang, "edition"))}: <strong>${esc(edition)}</strong></div>` : "");
    sidebar.querySelectorAll<HTMLElement>("[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.closeSidebar();
        emit<MuNavigateDetail>(this, "navigate", { id: btn.dataset.nav as string });
      });
    });
    sidebar.querySelector<HTMLSelectElement>(".tenant-select")?.addEventListener("change", (e) => {
      emit<MuTenantChangeDetail>(this, "tenant-change", {
        tenantId: (e.target as HTMLSelectElement).value
      });
    });

    const user = this.currentUser;
    const display = user?.displayName || user?.email || "";
    const initial = (display.trim()[0] ?? "?").toUpperCase();
    const role = user?.isHostAdmin ? "Host admin" : (user?.role ?? "");
    topbar.innerHTML =
      `<button class="menu-btn" aria-label="${esc(t(lang, "menu"))}">${iconSvg("menu", 19)}</button>
       <span class="title"><slot name="title"></slot></span>
       <span class="spacer"></span>
       <slot name="actions"></slot>` +
      (user
        ? `<details class="user-menu">
             <summary><span class="avatar" aria-hidden="true">${esc(initial)}</span>
               <span class="user-meta">${esc(display)}<span class="role">${esc(role)}</span></span>
             </summary>
             <div class="menu-pop">
               <div class="email">${esc(user.email ?? "")}${tenantName ? ` · ${esc(tenantName)}` : ""}</div>
               <button data-act="logout">${iconSvg("logout", 16)} ${esc(t(lang, "logout"))}</button>
             </div>
           </details>`
        : `<slot name="user"></slot>`);
    topbar.querySelector(".menu-btn")?.addEventListener("click", () => this.openSidebar());
    topbar.querySelector('[data-act="logout"]')?.addEventListener("click", () => {
      emit<Record<string, never>>(this, "logout", {});
    });
    const scrim = this.root.querySelector<HTMLElement>(".scrim");
    if (scrim) scrim.onclick = () => this.closeSidebar();
  }

  private openSidebar(): void {
    this.root?.querySelector(".sidebar")?.classList.add("open");
    const scrim = this.root?.querySelector<HTMLElement>(".scrim");
    if (scrim) scrim.hidden = false;
  }

  private closeSidebar(): void {
    this.root?.querySelector(".sidebar")?.classList.remove("open");
    const scrim = this.root?.querySelector<HTMLElement>(".scrim");
    if (scrim) scrim.hidden = true;
  }
}
