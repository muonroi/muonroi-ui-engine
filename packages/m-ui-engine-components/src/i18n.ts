/**
 * Minimal vi/en i18n for the OSS components. Node labels/descriptions come
 * from the backend contract (LocalizedText); only component chrome (search
 * box, buttons, empty states) is translated here.
 */
import type { LocalizedText } from "@muonroi/ui-engine-contract";

export type MuLang = "vi" | "en";

export function normalizeLang(value: string | null | undefined): MuLang {
  return value === "en" ? "en" : "vi";
}

/** Picks the localized string for `lang`, falling back to the other language. */
export function localized(
  text: LocalizedText | string | undefined | null,
  lang: MuLang
): string {
  if (!text) return "";
  if (typeof text === "string") return text;
  return text[lang] || text.vi || text.en || "";
}

const STRINGS = {
  searchSteps: { vi: "Tìm bước…", en: "Search steps…" },
  noStepsFound: {
    vi: "Không tìm thấy bước nào khớp. Thử từ khác.",
    en: "No steps match. Try another keyword."
  },
  loadingContract: { vi: "Đang tải danh sách bước…", en: "Loading steps…" },
  contractError: {
    vi: "Chưa tải được danh sách bước từ máy chủ.",
    en: "Could not load the step list from the server."
  },
  dragOrClick: { vi: "Kéo vào canvas hoặc bấm để thêm", en: "Drag onto the canvas or click to add" },
  trueBranch: { vi: "Đúng", en: "True" },
  falseBranch: { vi: "Sai", en: "False" },
  nextStep: { vi: "Tiếp theo", en: "Next" },
  inputPort: { vi: "Đầu vào", en: "Input" },
  zoomIn: { vi: "Phóng to", en: "Zoom in" },
  zoomOut: { vi: "Thu nhỏ", en: "Zoom out" },
  fitView: { vi: "Vừa khung", en: "Fit to view" },
  deleteStep: { vi: "Xoá bước", en: "Delete step" },
  duplicateStep: { vi: "Nhân bản bước", en: "Duplicate step" },
  emptyCanvas: {
    vi: "Kéo bước đầu tiên từ danh sách bên trái vào đây, hoặc bấm vào một bước để thêm.",
    en: "Drag the first step from the list on the left, or click a step to add it."
  },
  selectStepToEdit: {
    vi: "Bấm vào một bước trên canvas để sửa tại đây.",
    en: "Select a step on the canvas to edit it here."
  },
  required: { vi: "bắt buộc", en: "required" },
  on: { vi: "Bật", en: "On" },
  off: { vi: "Tắt", en: "Off" },
  logout: { vi: "Đăng xuất", en: "Log out" },
  tenant: { vi: "Shop / Tenant", en: "Shop / Tenant" },
  edition: { vi: "Gói", en: "Edition" },
  menu: { vi: "Mở menu", en: "Open menu" },
  systemBadge: { vi: "hệ thống", en: "system" },
  lockedNode: {
    vi: "Bước hệ thống: có thể di chuyển và nối, nhưng không thể xoá hoặc nhân bản.",
    en: "System step: it can be moved and connected, but not deleted or duplicated."
  },
  stepName: { vi: "Tên bước", en: "Step name" },
  noFields: {
    vi: "Bước này không cần cấu hình thêm.",
    en: "This step needs no further configuration."
  },
  insertFact: { vi: "Chèn dữ liệu:", en: "Insert data:" },
  showSecret: { vi: "Hiện giá trị", en: "Show value" },
  hideSecret: { vi: "Ẩn giá trị", en: "Hide value" },
  show: { vi: "Hiện", en: "Show" },
  hide: { vi: "Ẩn", en: "Hide" },
  deleteEdge: { vi: "Xoá đường nối", en: "Delete connection" },
  emptySingleTrigger: {
    vi: "Kéo bước tiếp theo từ danh sách bên trái vào đây, hoặc bấm vào một bước để thêm.",
    en: "Drag the next step from the list on the left, or click a step to add it."
  },
  focusMode: { vi: "Toàn màn hình / Tập trung", en: "Fullscreen / Focus" },
  exitFocus: { vi: "Thoát tập trung (Esc)", en: "Exit focus (Esc)" },
  presenceOnline: { vi: "Đang trực tuyến", en: "Online now" },
  presenceOffline: { vi: "Chưa kết nối trực tuyến", en: "Realtime not connected" },
  presenceViewing: { vi: "đang xem", en: "viewing" },
  presenceEditing: { vi: "đang sửa", en: "editing" },
  presenceCoEditing: {
    vi: "Có người khác cũng đang sửa quy trình này — lưu ý tránh ghi đè nhau.",
    en: "Someone else is also editing this workflow — take care not to overwrite each other."
  },
  connectHint: {
    vi: "Kéo từ cổng tròn cạnh phải của một bước tới bước tiếp theo để nối (bước có nhiều cổng ra như điều kiện Đúng/Sai hay vòng lặp Mỗi mục/Xong thì kéo từ đúng cổng cần nối), hoặc kéo ngược từ cổng trái. Bấm vào đường nối rồi nhấn Delete để xoá.",
    en: "Drag from a step's right-hand port to the next step to connect (steps with several output ports, e.g. a condition's True/False or a loop's Each item/After loop, connect from the specific port), or drag backwards from the left port. Click a connection and press Delete to remove it."
  }
} as const;

export type MuStringKey = keyof typeof STRINGS;

export function t(lang: MuLang, key: MuStringKey): string {
  // Never throw on a missing key (e.g. a stale cached i18n module mixed
  // with newer components): fall back to the other language, then the key.
  const entry = (STRINGS as Record<string, { vi: string; en: string } | undefined>)[key];
  return entry?.[lang] || entry?.vi || entry?.en || key;
}
