// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { defineMuComponents } from "../src/index.js";
import type { MuAppShell } from "../src/mu-app-shell.js";
import type { MuPresence } from "../src/mu-presence.js";

beforeAll(() => defineMuComponents());
afterEach(() => { document.body.innerHTML = ""; });

describe("mu-app-shell focus mode", () => {
  it("toggles the focus attribute and emits focus-change", () => {
    const shell = document.createElement("mu-app-shell") as MuAppShell;
    document.body.appendChild(shell);
    const events: boolean[] = [];
    shell.addEventListener("focus-change", (e) =>
      events.push((e as CustomEvent<{ focus: boolean }>).detail.focus));

    expect(shell.focusMode).toBe(false);
    shell.focusMode = true;
    expect(shell.hasAttribute("focus")).toBe(true);
    shell.focusMode = true; // no-op, no duplicate event
    shell.toggleFocus();
    expect(shell.focusMode).toBe(false);
    expect(events).toEqual([true, false]);
  });

  it("Esc exits focus mode and keeps slotted content untouched", () => {
    const shell = document.createElement("mu-app-shell") as MuAppShell;
    shell.innerHTML = `<div id="editor">canvas state</div>`;
    document.body.appendChild(shell);
    shell.focusMode = true;
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(shell.focusMode).toBe(false);
    expect(shell.querySelector("#editor")?.textContent).toBe("canvas state");
  });

  it("Esc does nothing outside focus mode", () => {
    const shell = document.createElement("mu-app-shell") as MuAppShell;
    document.body.appendChild(shell);
    const events: boolean[] = [];
    shell.addEventListener("focus-change", (e) =>
      events.push((e as CustomEvent<{ focus: boolean }>).detail.focus));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(events).toEqual([]);
  });
});

describe("mu-presence", () => {
  it("renders online users, dedupes connections, highlights co-editors", () => {
    const el = document.createElement("mu-presence") as MuPresence;
    el.setAttribute("lang", "vi");
    el.currentWorkflow = "Quy trình A";
    document.body.appendChild(el);
    el.users = [
      { userId: 1, displayName: "An", email: "an@x.vn", workflowName: "Quy trình A", mode: "editing" },
      { userId: 1, displayName: "An", email: "an@x.vn", workflowName: null, mode: "viewing" },
      { userId: 2, displayName: "Bình", email: "binh@x.vn", workflowName: "Quy trình A", mode: "editing" },
      { userId: 3, displayName: "Chi", email: "chi@x.vn", workflowName: null, mode: "viewing" }
    ];
    const text = el.shadowRoot?.textContent ?? "";
    expect(text).toContain("Đang trực tuyến (3)");
    expect(text).toContain("An — đang sửa “Quy trình A”");
    expect(text).toContain("Có người khác cũng đang sửa quy trình này");
    expect(el.shadowRoot?.querySelectorAll(".avatar.same").length).toBe(2);
  });

  it("shows offline state with no users", () => {
    const el = document.createElement("mu-presence") as MuPresence;
    document.body.appendChild(el);
    el.users = [];
    expect(el.shadowRoot?.textContent).toContain("Chưa kết nối trực tuyến");
  });
});
