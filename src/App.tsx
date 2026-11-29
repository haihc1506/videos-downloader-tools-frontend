import React, { useState, useEffect, useRef } from "react";
import {
  Activity, AlertCircle, ArrowRight, ArrowUp, Captions, Check, Clapperboard,
  ClipboardPaste, Copy, Download, Film, FolderOpen, Image as ImageIcon,
  Languages, Link as LinkIcon, List, Loader2, Mic, Music, Music2, Play, RefreshCw,
  Scissors, SlidersHorizontal, Upload, Video, Wand2,
} from "lucide-react";
import Markdown from "react-markdown";
import AiModelSettings, { loadModelSelections, saveModelSelections, type ModelCatalogs } from "./AiModelSettings";
import DubbingControls from "./DubbingControls";

const API_URL = process.env.API_URL || "http://localhost:3000";

interface MediaResult {
  type: "video" | "image";
  title: string;
  desc: string;
  author: string;
  videoUrl?: string;
  watermarkWarning?: string;
  coverUrl?: string;
  images?: string[];
}

interface Voice {
  voiceId: string;
  name: string;
  labels: {
    gender: "male" | "female";
    use_case: string;
  };
  category: string;
}

export default function App() {
  const [url, setUrl] = useState("");
  const [bulkUrls, setBulkUrls] = useState("");
  const [isBulkMode, setIsBulkMode] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [result, setResult] = useState<MediaResult | null>(null);
  const [bulkResults, setBulkResults] = useState<Array<
    | { url: string; success: true; data: MediaResult }
    | { url: string; success: false; error: string; data?: never }
  >>([]);
  const [noWatermark, setNoWatermark] = useState(true);

  // Custom Watermark states
  const [customWatermarkType, setCustomWatermarkType] = useState<
    "none" | "text" | "image"
  >("none");
  const [watermarkText, setWatermarkText] = useState("");
  const [watermarkImage, setWatermarkImage] = useState<string | null>(null);

  // Edit states
  const [showEditor, setShowEditor] = useState(false);
  const [startTime, setStartTime] = useState<number>(0);
  const [endTime, setEndTime] = useState<number>(10);
  const [isEditing, setIsEditing] = useState(false);
  const [voiceoverScript, setVoiceoverScript] = useState("");
  const [isCopied, setIsCopied] = useState(false);

  // TTS states
  const [isTTSLoading, setIsTTSLoading] = useState(false);
  const [voiceoverAudio, setVoiceoverAudio] = useState<string | null>(null);
  const [selectedVoiceId, setSelectedVoiceId] = useState(
    "pNInz6obpgDQGcFmaJgB",
  ); // Adam - Default voice
  const [availableVoices, setAvailableVoices] = useState<Voice[]>([]);

  // Token/Quota states
  const [geminiQuota, setGeminiQuota] = useState<{
    available: boolean;
    error?: string;
  } | null>(null);
  const [elevenLabsQuota, setElevenLabsQuota] = useState<{
    characterLimit?: number;
    characterCount?: number;
    percentageUsed?: number;
    error?: string;
  } | null>(null);
  const [isCheckingQuota, setIsCheckingQuota] = useState(false);
  const [modelCatalogs, setModelCatalogs] = useState<ModelCatalogs | null>(null);
  const [modelSelections, setModelSelections] = useState(loadModelSelections);
  const resultHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    saveModelSelections(modelSelections);
  }, [modelSelections]);

  useEffect(() => {
    if (result || bulkResults.length) resultHeading.current?.focus();
  }, [result, bulkResults]);

  // get elevenlabs voice list from server
  useEffect(() => {
    const fetchVoices = async () => {
      try {
        const response = await fetch(`${API_URL}/api/tts/voices`);
        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(
            `Lỗi HTTP ${response.status}: ${errorText || "Không thể kết nối"}`,
          );
        }
        const data = await response.json();
        const filteredVoices = data.voices.voices.filter(
          (voice: Voice) => voice.category === "premade",
        );
        setAvailableVoices(filteredVoices || []);
      } catch (error) {
        console.error("Error fetching available voices:", error);
      }
    };

    fetchVoices();
  }, []);

  const handleFetch = async (e: React.FormEvent) => {
    e.preventDefault();
    const currentUrl = isBulkMode ? bulkUrls : url;
    if (!currentUrl.trim()) {
      setFormError(
        isBulkMode
          ? "Vui lòng nhập danh sách link"
          : "Vui lòng nhập link video hoặc bài đăng.",
      );
      return;
    }

    setIsLoading(true);
    setFormError("");
    setError("");
    setVoiceoverScript("");
    setVoiceoverAudio(null);
    setResult(null);
    setBulkResults([]);
    setShowEditor(false);

    try {
      if (isBulkMode) {
        const urls = bulkUrls
          .split(/[\n,]+/)
          .map((u) => u.trim())
          .filter((u) => u.length > 0);
        if (urls.length === 0) {
          setFormError("Vui lòng nhập ít nhất một link");
          setIsLoading(false);
          return;
        }

        const response = await fetch(`${API_URL}/api/download/bulk-download`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ urls, noWatermark }),
        });

        const data = await response.json();
        if (!response.ok)
          throw new Error(data.error || "Đã xảy ra lỗi khi tải hàng loạt");
        setBulkResults(data.results);
      } else {
        const response = await fetch(`${API_URL}/api/download`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            url: url.trim(),
            noWatermark: noWatermark,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Đã xảy ra lỗi khi lấy dữ liệu");
        }

        setResult(data);
      }
    } catch (err: any) {
      setFormError(err.message || "Không thể kết nối đến server");
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      setFormError("");
      setBulkUrls(content);
      setIsBulkMode(true);
    };
    reader.readAsText(file);
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      setFormError("");
      if (isBulkMode) {
        setBulkUrls(text);
      } else {
        setUrl(text);
      }
    } catch (err) {
      console.error("Failed to read clipboard:", err);
      setFormError("Không thể truy cập clipboard. Vui lòng dán thủ công.");
    }
  };

  const handleWatermarkImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      setWatermarkImage(event.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleDownload = async (downloadUrl: string, filename: string, applyWatermark = true) => {
    setError("");
    if (!applyWatermark || customWatermarkType === "none") {
      const proxyUrl = `${API_URL}/api/download/proxy-download?url=${encodeURIComponent(downloadUrl)}&filename=${encodeURIComponent(filename)}`;
      window.location.href = proxyUrl;
      return;
    }

    if (customWatermarkType === "image" && !watermarkImage) {
      setError("Vui lòng tải lên ảnh watermark");
      return;
    }
    if (customWatermarkType === "text" && !watermarkText.trim()) {
      setError("Vui lòng nhập chữ watermark");
      return;
    }

    setIsEditing(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/edit/custom-watermark`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: downloadUrl,
          type: customWatermarkType,
          text: watermarkText,
          image: watermarkImage,
          filename,
        }),
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || "Lỗi khi chèn watermark");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `watermarked_${filename}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err.message || "Không thể tải video với watermark");
    } finally {
      setIsEditing(false);
    }
  };

  const handleAutoCut = async () => {
    if (!result?.videoUrl) return;
    setIsEditing(true);
    try {
      const editUrl = `${API_URL}/api/edit/auto-cut?url=${encodeURIComponent(result.videoUrl)}`;
      const response = await fetch(editUrl);
      if (!response.ok) {
        const errText = await response.text();
        throw new Error(errText || "Có lỗi xảy ra khi cắt video");
      }
      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const disposition = response.headers.get('Content-Disposition');
      let filename = 'auto_cut_video.zip';

      if (disposition && disposition.includes('filename=')) {
        filename = disposition.split('filename=')[1].replace(/"/g, '');
      }
      
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(downloadUrl);
      document.body.removeChild(a);
    } catch (err: any) {
      setError(err.message || "Có lỗi xảy ra khi cắt video");
    } finally {
      setIsEditing(false);
    }
  };

  const handleTrim = async () => {
    // Thêm async
    if (!result?.videoUrl) return;
    setIsEditing(true);
    setError(""); // Reset lỗi

    try {
      const editUrl = `${API_URL}/api/edit/trim?url=${encodeURIComponent(result.videoUrl)}&start=${startTime}&end=${endTime}`;

      // Dùng fetch thay vì window.location.href
      const response = await fetch(editUrl);

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(errText || "Có lỗi xảy ra khi cắt video");
      }

      // Nếu thành công, lấy dữ liệu dạng Blob và tải xuống ẩn
      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = `trimmed_video.mp4`; // Hoặc lấy tên từ header Content-Disposition
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(downloadUrl);
      document.body.removeChild(a);
    } catch (err: any) {
      // Lỗi sẽ hiện đẹp mắt màu đỏ trên giao diện React thay vì sang trang trắng!
      setError(err.message);
    } finally {
      setIsEditing(false); // Tắt hiệu ứng loading
    }
  };

  const handleExtractAudio = async () => {
    if (!result?.videoUrl) return;
    setIsEditing(true);
    setError("");
    try {
      const audioUrl = `${API_URL}/api/edit/extract-audio?url=${encodeURIComponent(result.videoUrl)}`;
      const response = await fetch(audioUrl);
      if (!response.ok) {
        const errText = await response.text();
        throw new Error(errText || "Có lỗi xảy ra khi trích xuất âm thanh");
      }
      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = `extracted_audio.mp3`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(downloadUrl);
      document.body.removeChild(a);
    } catch (err: any) {
      setError(err.message || "Có lỗi xảy ra khi trích xuất âm thanh");
    } finally {
      setIsEditing(false);
    }
  };

  // Trong App.tsx

  const handleAutoSubtitle = async () => {
    if (!result?.videoUrl) return;
    setIsEditing(true);
    setError("");

    try {
      // BƯỚC 1: Gọi Backend để AI xử lý (Chỉ gửi URL, không gửi Base64 nữa)
      const aiResponse = await fetch(`${API_URL}/api/ai/generate-subtitle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoUrl: result.videoUrl, modelId: modelSelections.subtitle || undefined }),
      });

      if (!aiResponse.ok) {
        const errorData = await aiResponse.json();
        throw new Error(errorData.error || "Lỗi khi AI tạo phụ đề");
      }

      const { srt: ass } = await aiResponse.json();

      // BƯỚC 2: Gọi Backend để thực hiện gắn phụ đề (Burn subtitles)
      const burnUrl = `${API_URL}/api/edit/burn-subtitles?url=${encodeURIComponent(result.videoUrl)}&ass=${encodeURIComponent(ass)}`;

      // Sử dụng cơ chế Fetch Blob để tải file (Giống handleTrim của bạn)
      const videoResponse = await fetch(burnUrl);
      if (!videoResponse.ok) {
        const errText = await videoResponse.text();
        throw new Error(errText || "Không thể gắn phụ đề vào video");
      }

      const blob = await videoResponse.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = `subtitled_${result.title || "video"}.mp4`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(downloadUrl);
      document.body.removeChild(a);
    } catch (err: any) {
      console.error("Auto subtitle error:", err);
      setError(err.message || "Đã xảy ra lỗi khi tạo phụ đề");
    } finally {
      setIsEditing(false);
    }
  };

  const handleVoiceoverRewrite = async () => {
    if (!result?.videoUrl) return;

    setIsEditing(true);
    setVoiceoverScript("");
    setError("");

    try {
      // Chỉ gửi URL lên server, không tải file ở frontend nữa!
      const aiResponse = await fetch(`${API_URL}/api/ai/rewrite-voiceover`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoUrl: result.videoUrl, modelId: modelSelections.script || undefined }),
      });

      if (!aiResponse.ok) {
        const errData = await aiResponse.json();
        throw new Error(errData.error || "Lỗi kết nối đến Backend AI");
      }

      const data = await aiResponse.json();
      setVoiceoverScript(data.script || "");
    } catch (err: any) {
      console.error("Voiceover rewrite error:", err);
      setError(err.message || "Lỗi không xác định");
    } finally {
      setIsEditing(false);
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      setError("Không thể sao chép kịch bản. Bạn có thể chọn và sao chép văn bản thủ công.");
    }
  };

  const handleConvertToVoice = async () => {
    if (!voiceoverScript.trim()) {
      setError("Vui lòng tạo kịch bản voiceover trước");
      return;
    }

    setIsTTSLoading(true);
    setError("");

    try {
      const response = await fetch(`${API_URL}/api/tts/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: voiceoverScript,
          voiceId: selectedVoiceId,
          modelId: modelSelections.speech || undefined,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));

        if (response.status === 401) {
          if (errorData.detail?.status === "missing_permissions") {
            throw new Error(
              "API Key thiếu quyền. Tạo API Key mới tại https://elevenlabs.io/app/settings/api-keys với đầy đủ permissions",
            );
          }
          throw new Error(
            "Eleven Labs API Key không hợp lệ. Kiểm tra lại tại https://elevenlabs.io/app/settings/api-keys",
          );
        }

        if (response.status === 403) {
          throw new Error(
            "Không có quyền sử dụng TTS. Kiểm tra gói đăng ký của bạn trên Eleven Labs",
          );
        }

        throw new Error(
          errorData.error ||
            errorData.detail?.[0]?.msg ||
            errorData.message ||
            `Lỗi từ Eleven Labs: ${response.status} ${response.statusText}`,
        );
      }

      // Lúc này response.blob() sẽ nhận được đúng dữ liệu nhị phân MP3
      const audioBlob = await response.blob();

      const audioUrl = window.URL.createObjectURL(audioBlob);
      setVoiceoverAudio(audioUrl);
      console.log("TTS conversion successful, audio URL:", audioUrl);
    } catch (err: any) {
      console.error("TTS conversion error:", err);
      setError(err.message || "Không thể chuyển đổi voiceover thành âm thanh");
    } finally {
      setIsTTSLoading(false);
    }
  };

  useEffect(() => {
    return () => {
      if (voiceoverAudio) URL.revokeObjectURL(voiceoverAudio);
    };
  }, [voiceoverAudio]);

  const downloadVoiceoverAudio = () => {
    if (!voiceoverAudio) return;
    const a = document.createElement("a");
    a.href = voiceoverAudio;
    a.download = "voiceover.mp3";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const refreshAllQuotas = async (refresh = false) => {
    setIsCheckingQuota(true);
    try {
      const response = await fetch(`${API_URL}/api/quota${refresh ? "?refresh=1" : ""}`);
      if (!response.ok) throw new Error("Không thể kiểm tra hạn mức và model AI.");
      const data = await response.json();

      setModelCatalogs(data.models ?? null);
      setGeminiQuota(data.gemini);
      if (data.elevenlabs.available) {
        setElevenLabsQuota(data.elevenlabs);
      } else {
        setElevenLabsQuota({ error: data.elevenlabs.error });
      }
    } catch (error) {
      console.error("Lỗi lấy quota:", error);
      setModelCatalogs(null);
      setGeminiQuota({ available: false, error: "Không thể kiểm tra kết nối." });
      setElevenLabsQuota({ error: "Không thể kiểm tra kết nối." });
    } finally {
      setIsCheckingQuota(false);
    }
  };
  useEffect(() => {
    // Check quotas on mount
    refreshAllQuotas();
  }, []);

  const linkValue = isBulkMode ? bulkUrls : url;
  const linkCount = bulkUrls.split(/[\n,]+/).filter((link) => link.trim()).length;
  const hasResults = Boolean(result || bulkResults.length);
  const busy = isLoading || isEditing || isTTSLoading;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#download">Đến công cụ tải</a>
      <header className="site-header">
        <div className="page-width header-inner">
          <a className="wordmark" href="#" aria-label="Clipdesk, về đầu trang">
            <span className="brand-icon"><Clapperboard size={20} aria-hidden="true" /></span>
            <span>Clipdesk<span className="brand-dot">.</span></span>
          </a>
          <nav className="header-nav" aria-label="Điều hướng chính">
            <a className="nav-current" href="#download">Công cụ tải</a>
            <a className="nav-quota" href="#quota"><Activity size={16} aria-hidden="true" /> Hạn mức API</a>
          </nav>
        </div>
      </header>

      <main className="page-width main-content">
        <section className="hero" aria-labelledby="page-title">
          <div className="hero-copy">
            <h1 id="page-title">Tải video.<br /><span>Chỉnh sửa ngay.</span></h1>
            <p>Dán link TikTok, Douyin hoặc Xiaohongshu để tải video, lưu ảnh và chỉnh sửa nội dung.</p>
            <ul className="platforms" aria-label="Nền tảng được hỗ trợ">
              <li><Music2 size={15} aria-hidden="true" /> TikTok</li>
              <li><Video size={15} aria-hidden="true" /> Douyin</li>
              <li><ImageIcon size={15} aria-hidden="true" /> Xiaohongshu</li>
            </ul>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="art-orbit art-orbit-outer" />
            <div className="art-orbit art-orbit-inner" />
            <div className="art-frame">
              <span className="art-corner top-left" /><span className="art-corner top-right" />
              <span className="art-corner bottom-left" /><span className="art-corner bottom-right" />
              <div className="art-film"><div className="art-landscape" /></div>
              <div className="art-play"><Play size={28} fill="currentColor" /></div>
              <div className="art-timeline"><span /><span /><span /><span /><span /><span /></div>
            </div>
            <div className="art-float art-link"><LinkIcon size={22} /></div>
            <div className="art-float art-download"><Download size={28} /></div>
          </div>
        </section>

        <div className="work-grid">
          <section id="download" className="panel download-panel" aria-labelledby="download-title">
            <div className="section-heading">
              <span className="section-icon"><LinkIcon size={21} aria-hidden="true" /></span>
              <div><h2 id="download-title">Tải nội dung</h2><p>Bắt đầu bằng một link hoặc một danh sách.</p></div>
            </div>
            <div className="segmented" role="group" aria-label="Chế độ tải">
              <button type="button" aria-pressed={!isBulkMode} disabled={isLoading} onClick={() => { setIsBulkMode(false); setFormError(""); }}>
                <LinkIcon size={16} aria-hidden="true" /> Một link
              </button>
              <button type="button" aria-pressed={isBulkMode} disabled={isLoading} onClick={() => { setIsBulkMode(true); setFormError(""); }}>
                <List size={17} aria-hidden="true" /> Hàng loạt
              </button>
            </div>

            <form onSubmit={handleFetch} aria-busy={isLoading}>
              <label className="field-label" htmlFor="media-link">{isBulkMode ? "Danh sách link" : "Link video hoặc bài đăng"}</label>
              <div className={`link-field ${isBulkMode ? "link-field-bulk" : ""} ${formError ? "is-invalid" : ""}`}>
                {!isBulkMode && <LinkIcon size={19} className="field-icon" aria-hidden="true" />}
                {isBulkMode ? (
                  <textarea id="media-link" value={bulkUrls} rows={4} placeholder={"https://www.tiktok.com/…\nhttps://www.xiaohongshu.com/…"}
                    onChange={(event) => { setBulkUrls(event.target.value); setFormError(""); }}
                    aria-invalid={Boolean(formError)} aria-describedby={formError ? "link-hint link-error" : "link-hint"} />
                ) : (
                  <input id="media-link" value={url} type="text" inputMode="url" autoComplete="off" spellCheck={false}
                    placeholder="https://www.tiktok.com/…"
                    onChange={(event) => { setUrl(event.target.value); setFormError(""); }}
                    aria-invalid={Boolean(formError)} aria-describedby={formError ? "link-hint link-error" : "link-hint"} />
                )}
                <button className="button button-quiet paste-button" type="button" onClick={handlePaste}>
                  <ClipboardPaste size={17} aria-hidden="true" /> Dán link
                </button>
              </div>
              <div className="form-meta">
                <p id="link-hint">{isBulkMode ? "Mỗi link một dòng hoặc cách nhau bằng dấu phẩy." : "Hỗ trợ cả link chia sẻ rút gọn."}</p>
                {isBulkMode && <span className="link-count">{linkCount} link</span>}
              </div>
              {isBulkMode && (
                <label className="button button-secondary upload-button">
                  <Upload size={16} aria-hidden="true" /> Nhập tệp .txt hoặc .csv
                  <input type="file" accept=".txt,.csv" onChange={handleFileUpload} />
                </label>
              )}
              {formError && <p id="link-error" className="inline-error" role="alert"><AlertCircle size={17} aria-hidden="true" />{formError}</p>}
              <button className="button button-primary submit-button" disabled={busy} type="submit">
                {isLoading ? <Loader2 className="spin" size={19} aria-hidden="true" /> : <ArrowRight size={20} aria-hidden="true" />}
                {isLoading ? "Đang tìm nội dung…" : "Lấy nội dung"}
              </button>
            </form>
          </section>

          <aside className="panel options-panel" aria-labelledby="options-title">
            <div className="section-heading">
              <span className="section-icon section-icon-soft"><SlidersHorizontal size={21} aria-hidden="true" /></span>
              <div><h2 id="options-title">Tùy chọn tải</h2><p>Áp dụng cho yêu cầu tiếp theo.</p></div>
            </div>
            <label className="option-row switch-label">
              <span><strong>Ưu tiên bản không logo</strong><small>Khi nền tảng có hỗ trợ.</small></span>
              <input className="switch" type="checkbox" checked={noWatermark} onChange={(event) => setNoWatermark(event.target.checked)} />
            </label>
            <div className="option-row watermark-row">
              <label className="field-label" htmlFor="watermark-mode">Watermark tùy chỉnh</label>
              <select id="watermark-mode" value={customWatermarkType}
                onChange={(event) => setCustomWatermarkType(event.target.value as typeof customWatermarkType)}>
                <option value="none">Không thêm watermark</option>
                <option value="text">Thêm chữ</option>
                <option value="image">Thêm hình ảnh</option>
              </select>
              {customWatermarkType === "text" && (
                <label className="stack-label">Nội dung watermark
                  <input value={watermarkText} onChange={(event) => setWatermarkText(event.target.value)} placeholder="Nhập chữ hiển thị" />
                </label>
              )}
              {customWatermarkType === "image" && (
                <label className="stack-label">Ảnh watermark
                  <input type="file" accept="image/*" onChange={handleWatermarkImageUpload} />
                  {watermarkImage && <img className="watermark-preview" alt="Xem trước ảnh watermark" src={watermarkImage} />}
                </label>
              )}
            </div>
          </aside>
        </div>

        <section id="results" className="results-section" aria-labelledby="result-title" aria-busy={isLoading}>
          <div className="section-heading results-heading">
            <span className="section-icon section-icon-soft"><FolderOpen size={21} aria-hidden="true" /></span>
            <div><h2 id="result-title" ref={resultHeading} tabIndex={-1}>Kết quả</h2>
              {Boolean(bulkResults.length) && <p>{bulkResults.filter((item) => item.success).length} / {bulkResults.length} link thành công</p>}
            </div>
          </div>
          {error && <p className="inline-error result-alert" role="alert"><AlertCircle size={18} aria-hidden="true" />{error}</p>}
          {isEditing && <p className="operation-status" role="status"><Loader2 className="spin" size={18} aria-hidden="true" />Đang xử lý video…</p>}
          {!hasResults && (
            <div className="empty-state" role="status">
              <span className="empty-icon">{isLoading ? <Loader2 className="spin" size={23} aria-hidden="true" /> : <Film size={23} aria-hidden="true" />}</span>
              <div><strong>{isLoading ? "Đang lấy nội dung" : "Chưa có nội dung"}</strong>
                <p>{isLoading ? "Kết quả sẽ hiện tại đây khi xử lý xong." : "Dán link và chọn Lấy nội dung để xem trước hoặc tải xuống."}</p></div>
            </div>
          )}

          {Boolean(bulkResults.length) && (
            <ul className="bulk-list">
              {bulkResults.map((item, index) => (
                <li className="panel bulk-item" key={`${item.url}-${index}`}>
                  <div className="bulk-thumbnail">
                    {item.data?.coverUrl ? <img src={item.data.coverUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
                      : item.success ? <Video size={21} aria-hidden="true" /> : <AlertCircle size={21} aria-hidden="true" />}
                  </div>
                  <div className="bulk-copy">
                    <h3>{item.success ? item.data.title || "Nội dung tải về" : "Không lấy được nội dung"}</h3>
                    <p>{item.url}</p>
                    {!item.success && <p className="error-text">{item.error}</p>}
                    {item.data?.watermarkWarning && <p role="status">{item.data.watermarkWarning}</p>}
                  </div>
                  {item.success && (
                    <div className="bulk-actions">
                      {item.data.videoUrl && (
                        <button className="button button-primary" disabled={busy} onClick={() => handleDownload(item.data.videoUrl!, `${item.data.title || "video"}.mp4`)}>
                          <Download size={17} aria-hidden="true" /> Tải video
                        </button>
                      )}
                      {item.data.images?.map((image: string, imageIndex: number) => (
                        <button className="button button-secondary" key={imageIndex} disabled={busy} onClick={() => handleDownload(image, `image_${imageIndex + 1}.jpg`, false)}>
                          <ImageIcon size={16} aria-hidden="true" /> Ảnh {imageIndex + 1}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {result && (
            <article className="panel media-result">
              <div className="media-heading">
                <div>
                  <h3>{result.title || "Nội dung tải về"}</h3>
                  {result.author && <p>{result.author}</p>}
                </div>
                <span className="media-type">{result.type === "video" ? <Video size={16} aria-hidden="true" /> : <ImageIcon size={16} aria-hidden="true" />}{result.type === "video" ? "Video" : "Hình ảnh"}</span>
              </div>
              {result.desc && <p className="media-description">{result.desc}</p>}
              {result.watermarkWarning && <p className="media-description" role="status">{result.watermarkWarning}</p>}
              {result.type === "video" && result.videoUrl && (
                <div className="preview-layout">
                  <video src={result.videoUrl} poster={result.coverUrl} controls preload="metadata" aria-label="Xem trước video" />
                  <div className="preview-actions">
                    <button className="button button-primary" disabled={busy} onClick={() => handleDownload(result.videoUrl!, `${result.title || "video"}.mp4`)}>
                      <Download size={19} aria-hidden="true" /> Tải video
                    </button>
                    {result.coverUrl && <button className="button button-secondary" disabled={busy} onClick={() => handleDownload(result.coverUrl!, `${result.title || "cover"}.jpg`, false)}>
                      <ImageIcon size={18} aria-hidden="true" /> Tải ảnh bìa
                    </button>}
                    <button className="button button-secondary" aria-expanded={showEditor} aria-controls={showEditor ? "editor" : undefined} onClick={() => setShowEditor(!showEditor)}>
                      <Scissors size={18} aria-hidden="true" /> {showEditor ? "Đóng công cụ chỉnh sửa" : "Chỉnh sửa video"}
                    </button>
                  </div>
                </div>
              )}
              {result.type === "image" && Boolean(result.images?.length) && (
                <div className="gallery">
                  {result.images?.map((image, index) => (
                    <figure key={index}>
                      <img src={image} alt={`Ảnh ${index + 1} từ bài đăng`} loading="lazy" referrerPolicy="no-referrer" />
                      <button className="button button-secondary" disabled={busy} onClick={() => handleDownload(image, `${result.title || "image"}_${index + 1}.jpg`, false)}>
                        <Download size={17} aria-hidden="true" /> Tải ảnh {index + 1}
                      </button>
                    </figure>
                  ))}
                </div>
              )}
              {result.videoUrl && (
                <section id="editor" className="editor" aria-labelledby="editor-title" aria-busy={isEditing} hidden={!showEditor}>
                  <h4 id="editor-title">Công cụ chỉnh sửa</h4>
                  <div className="editor-grid">
                    <EditorTool icon={Wand2} title="Chia cảnh tự động" description="Chia video theo cảnh và tải các đoạn dưới dạng ZIP.">
                      <button className="button button-secondary" disabled={busy} onClick={handleAutoCut}>Chia cảnh</button>
                    </EditorTool>
                    <EditorTool icon={Scissors} title="Cắt theo thời gian" description="Chọn điểm bắt đầu và kết thúc theo giây.">
                      <div className="time-inputs">
                        <label className="stack-label">Từ (giây)<input type="number" min="0" step="any" value={startTime} onChange={(event) => setStartTime(Number(event.target.value))} /></label>
                        <label className="stack-label">Đến (giây)<input type="number" min="0" step="any" value={endTime} onChange={(event) => setEndTime(Number(event.target.value))} /></label>
                      </div>
                      <button className="button button-secondary" disabled={busy || startTime < 0 || startTime >= endTime} onClick={handleTrim}>Cắt video</button>
                    </EditorTool>
                    <EditorTool icon={Music} title="Tách âm thanh" description="Tải phần âm thanh từ video dưới định dạng MP3.">
                      <button className="button button-secondary" disabled={busy} onClick={handleExtractAudio}>Tải MP3</button>
                    </EditorTool>
                    <EditorTool icon={Captions} title="Phụ đề tự động" description="Tạo phụ đề bằng Gemini và ghép vào video.">
                      <button className="button button-secondary" disabled={busy} onClick={handleAutoSubtitle}>Tạo và tải video</button>
                    </EditorTool>
                    <EditorTool icon={Languages} title="Dịch và lồng tiếng tự động" description="Tự nhận diện ngôn ngữ gốc, dịch lời thoại và ghép tiếng mới vào video." wide>
                      <DubbingControls key={result.videoUrl} apiUrl={API_URL} videoUrl={result.videoUrl}
                        modelId={modelSelections.dubbing || undefined} disabled={busy} />
                    </EditorTool>
                    <EditorTool icon={Mic} title="Kịch bản và giọng đọc" description="Phân tích video để viết lời thoại tiếng Việt, sau đó tạo giọng đọc với ElevenLabs." wide>
                      <button className="button button-secondary" disabled={busy} onClick={handleVoiceoverRewrite}>Tạo kịch bản</button>
                      {voiceoverScript && (
                        <div className="script-panel">
                          <div className="script-heading">
                            <h5>Kịch bản</h5>
                            <button className="button button-quiet" onClick={() => copyToClipboard(voiceoverScript)}>
                              {isCopied ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}{isCopied ? "Đã sao chép" : "Sao chép"}
                            </button>
                          </div>
                          <div className="markdown"><Markdown>{voiceoverScript}</Markdown></div>
                          <div className="voice-controls">
                            <label className="stack-label" htmlFor="voice-select">Giọng đọc
                              <select id="voice-select" value={selectedVoiceId} onChange={(event) => setSelectedVoiceId(event.target.value)}>
                                {!availableVoices.some((voice) => voice.voiceId === selectedVoiceId) && <option value={selectedVoiceId}>Adam (mặc định)</option>}
                                {availableVoices.map((voice) => <option key={voice.voiceId} value={voice.voiceId}>{voice.name}</option>)}
                              </select>
                            </label>
                            <button className="button button-primary" disabled={busy || !selectedVoiceId} onClick={handleConvertToVoice}>
                              {isTTSLoading && <Loader2 className="spin" size={17} aria-hidden="true" />}{isTTSLoading ? "Đang tạo âm thanh…" : "Tạo âm thanh"}
                            </button>
                          </div>
                          {voiceoverAudio && <div className="voice-player">
                            <audio key={voiceoverAudio} src={voiceoverAudio} controls aria-label="Nghe trước giọng đọc" />
                            <button className="button button-secondary" onClick={downloadVoiceoverAudio}><Download size={17} aria-hidden="true" />Tải giọng đọc MP3</button>
                          </div>}
                        </div>
                      )}
                    </EditorTool>
                  </div>
                </section>
              )}
            </article>
          )}
        </section>

        <section id="quota" className="panel quota-panel" aria-labelledby="quota-title" aria-busy={isCheckingQuota}>
          <div className="quota-header">
            <div className="section-heading">
              <span className="section-icon section-icon-soft"><Activity size={21} aria-hidden="true" /></span>
              <div><h2 id="quota-title">Hạn mức API</h2><p>Kết nối nhà cung cấp và kiểm tra model khả dụng.</p></div>
            </div>
            <button className="button button-secondary" type="button" onClick={() => refreshAllQuotas(true)} disabled={isCheckingQuota}>
              <RefreshCw className={isCheckingQuota ? "spin" : ""} size={17} aria-hidden="true" />{isCheckingQuota ? "Đang kiểm tra" : "Kiểm tra lại"}
            </button>
          </div>
          <div className="quota-grid" aria-live="polite">
            <div className="quota-item"><span className={`status-dot ${geminiQuota?.available ? "status-online" : ""}`} aria-hidden="true" />
              <div><strong>Google Gemini</strong><p>{geminiQuota?.available ? "Đã kết nối" : geminiQuota?.error || (isCheckingQuota ? "Đang kiểm tra…" : "Chưa kiểm tra")}</p></div>
            </div>
            <div className="quota-item"><span className={`status-dot ${elevenLabsQuota && !elevenLabsQuota.error ? "status-online" : ""}`} aria-hidden="true" />
              <div><strong>ElevenLabs</strong><p>{elevenLabsQuota?.error || (elevenLabsQuota?.characterLimit
                ? `${(elevenLabsQuota.characterCount ?? 0).toLocaleString("vi-VN")} / ${elevenLabsQuota.characterLimit.toLocaleString("vi-VN")} ký tự`
                : elevenLabsQuota ? "Đã kết nối" : isCheckingQuota ? "Đang kiểm tra…" : "Chưa kiểm tra")}</p>
                {Boolean(elevenLabsQuota?.characterLimit) && (
                  <progress aria-label="Mức sử dụng ElevenLabs" max={elevenLabsQuota?.characterLimit} value={elevenLabsQuota?.characterCount ?? 0} />
                )}
              </div>
            </div>
          </div>
          <AiModelSettings catalogs={modelCatalogs} selections={modelSelections} checking={isCheckingQuota}
            onSelect={(feature, model) => setModelSelections((current) => ({ ...current, [feature]: model }))} />
        </section>
      </main>
      <footer className="site-footer"><div className="page-width"><span>Clipdesk</span><a href="#page-title">Về đầu trang <ArrowUp size={15} aria-hidden="true" /></a></div></footer>
    </div>
  );
}

function EditorTool({ icon: Icon, title, description, children, wide }: {
  icon: typeof Wand2;
  title: string;
  description: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <section className={`editor-tool ${wide ? "editor-tool-wide" : ""}`}>
      <Icon size={20} aria-hidden="true" />
      <h5>{title}</h5>
      <p>{description}</p>
      {children}
    </section>
  );
}
