const functions = [
  { id: "subtitle", label: "Tạo phụ đề", provider: "gemini" },
  { id: "script", label: "Viết kịch bản", provider: "gemini" },
  { id: "speech", label: "Tạo giọng đọc", provider: "tts" },
  { id: "dubbing", label: "Dịch và lồng tiếng", provider: "dubbing" },
] as const;

type AiFunction = (typeof functions)[number]["id"];
export type ModelSelections = Partial<Record<AiFunction, string>>;
export type ModelCatalogs = Record<(typeof functions)[number]["provider"], {
  models: { id: string; name: string }[];
  defaultModelId?: string;
  error?: string;
}>;

const storageKey = "clipdesk.ai-models";
const deprecatedGeminiModels = new Set(["gemini-2.5-flash", "gemini-2.5-pro"]);

export function loadModelSelections(): ModelSelections {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) || "{}");
    if (!saved || typeof saved !== "object") return {};
    const selections: ModelSelections = {};
    for (const { id, provider } of functions) {
      const value = (saved as Record<string, unknown>)[id];
      if (typeof value === "string" && value && !(provider === "gemini" && deprecatedGeminiModels.has(value))) {
        selections[id] = value;
      }
    }
    return selections;
  } catch {
    return {};
  }
}

export function saveModelSelections(selections: ModelSelections) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(selections));
  } catch {
    // Settings remain available in memory if this browser blocks storage.
  }
}

interface Props {
  catalogs: ModelCatalogs | null;
  selections: ModelSelections;
  checking: boolean;
  onSelect: (feature: AiFunction, model: string) => void;
}

export default function AiModelSettings({ catalogs, selections, checking, onSelect }: Props) {
  return (
    <section className="model-settings" aria-labelledby="model-settings-title">
      <h3 id="model-settings-title">Model AI theo chức năng</h3>
      <p>Chọn model cho từng tác vụ. Quyền tạo nội dung và hạn mức thực tế được xác nhận khi chạy.</p>
      <div className="quota-grid">
        {functions.map(({ id, label, provider }) => {
          const catalog = catalogs?.[provider];
          const models = (catalog?.models ?? []).filter((model) =>
            provider !== "gemini" || !deprecatedGeminiModels.has(model.id));
          const selected = selections[id] ?? "";
          const defaultModel = models.find((model) => model.id === catalog?.defaultModelId);
          const unavailable = selected && !models.some((model) => model.id === selected);
          const message = catalog?.error || (unavailable && catalog
            ? "Model đã lưu không còn trong danh sách. Bạn có thể chọn lại hoặc dùng Tự động."
            : "");
          const fieldId = `model-${id}`;
          return (
            <div className="model-setting" key={id}>
              <label className="stack-label" htmlFor={fieldId}>{label}</label>
              <select id={fieldId} value={selected} onChange={(event) => onSelect(id, event.target.value)}
                disabled={checking || (!selected && !models.length)}
                aria-describedby={message ? `${fieldId}-status` : undefined}>
                <option value="">{defaultModel ? `Tự động · ${defaultModel.name}` : "Tự động"}</option>
                {unavailable && <option value={selected} disabled>{selected} (chưa xác nhận)</option>}
                {models.map((model) => <option value={model.id} key={model.id}>{model.name} · {model.id}</option>)}
              </select>
              {message && <p id={`${fieldId}-status`}>{message}</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
