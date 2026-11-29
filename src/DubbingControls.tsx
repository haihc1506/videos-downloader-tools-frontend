import { useEffect, useRef, useState } from "react";
import { AlertCircle, Download, Loader2 } from "lucide-react";

const languages = {
  vi: "Tiếng Việt",
  en: "Tiếng Anh",
  zh: "Tiếng Trung",
  ja: "Tiếng Nhật",
  ko: "Tiếng Hàn",
  th: "Tiếng Thái",
  id: "Tiếng Indonesia",
  es: "Tiếng Tây Ban Nha",
  fr: "Tiếng Pháp",
};

const progressLabels = {
  submitting: "Đang gửi yêu cầu…",
  preparing: "Đang chuẩn bị âm thanh gốc…",
  translating: "Đang nhận diện, dịch và lồng tiếng. Bước này có thể mất vài phút.",
  rendering: "Đang ghép tiếng và xuất video…",
  completed: "Video lồng tiếng đã sẵn sàng. Có thể tải trong vòng 1 giờ.",
};

type Status = keyof typeof progressLabels | "idle" | "paused" | "failed";

interface Props {
  apiUrl: string;
  videoUrl: string;
  modelId?: string;
  disabled: boolean;
}

export default function DubbingControls({ apiUrl, videoUrl, modelId, disabled }: Props) {
  const [language, setLanguage] = useState("vi");
  const [jobId, setJobId] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const submission = useRef<AbortController | null>(null);
  const polling = Boolean(jobId) && ["preparing", "translating", "rendering"].includes(status);
  const working = status === "submitting" || polling;

  useEffect(() => () => submission.current?.abort(), []);

  useEffect(() => {
    if (!polling) return;

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    const poll = async () => {
      try {
        const response = await fetch(`${apiUrl}/api/dubbing/${jobId}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (response.status === 404) {
          setStatus("failed");
          setError("Phiên lồng tiếng đã hết hạn hoặc không tồn tại.");
          return;
        }
        if (!response.ok) throw new Error("Dubbing status unavailable");

        const data: { status: Status; error?: string } = await response.json();
        if (controller.signal.aborted) return;
        setStatus(data.status);
        if (data.status === "failed") setError(data.error || "Không thể lồng tiếng cho video này.");
        if (data.status === "completed" || data.status === "failed") return;
        failures = 0;
      } catch {
        if (controller.signal.aborted) return;
        failures++;
        if (failures >= 3) {
          setStatus("paused");
          setError("Mất kết nối khi kiểm tra tiến độ. Bạn có thể kiểm tra lại yêu cầu hiện tại.");
          return;
        }
      }
      timer = setTimeout(poll, 4_000);
    };
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [apiUrl, jobId, polling]);

  async function startDubbing() {
    if (submission.current) return;
    const controller = new AbortController();
    submission.current = controller;
    setJobId("");
    setError("");
    setStatus("submitting");
    try {
      const response = await fetch(`${apiUrl}/api/dubbing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoUrl, targetLanguage: language, modelId }),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      if (controller.signal.aborted) return;
      if (!response.ok || typeof data.id !== "string") {
        throw new Error(data.error || "Không thể gửi yêu cầu lồng tiếng.");
      }
      setJobId(data.id);
      setStatus("preparing");
    } catch (cause) {
      if (controller.signal.aborted) return;
      setStatus("failed");
      setError(cause instanceof Error ? cause.message : "Không thể kết nối đến máy chủ.");
    } finally {
      submission.current = null;
    }
  }

  const progress = status in progressLabels ? progressLabels[status as keyof typeof progressLabels] : "";

  return (
    <>
      <div className="voice-controls">
        <label className="stack-label" htmlFor="dubbing-language">Ngôn ngữ đích
          <select id="dubbing-language" value={language} disabled={disabled || working || status === "paused"} onChange={(event) => setLanguage(event.target.value)}>
            {Object.entries(languages).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </select>
        </label>
        {status === "paused" ? (
          <button type="button" className="button button-secondary" onClick={() => { setError(""); setStatus("preparing"); }}>Kiểm tra tiến độ</button>
        ) : (
          <button type="button" className="button button-primary" disabled={disabled || working} onClick={startDubbing}>
            {working && <Loader2 className="spin" size={17} aria-hidden="true" />}
            {working ? "Đang xử lý…" : "Bắt đầu lồng tiếng"}
          </button>
        )}
      </div>
      {progress && <p className="operation-status dubbing-feedback" role="status">{progress}</p>}
      {error && <p className="inline-error dubbing-feedback" role="alert"><AlertCircle size={18} aria-hidden="true" />{error}</p>}
      {status === "completed" && (
        <a className="button button-secondary" href={`${apiUrl}/api/dubbing/${jobId}/video`}>
          <Download size={17} aria-hidden="true" /> Tải video lồng tiếng MP4
        </a>
      )}
    </>
  );
}
