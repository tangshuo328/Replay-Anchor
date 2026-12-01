import { useEffect, useState } from "react";
import { PLATFORMS } from "../../adapters/platforms";
import { db, preferenceLines } from "../../core/db";
import type { Granularity, InteractionMode } from "../../core/model";

export function App() {
  const [settings, setSettings] = useState<Record<string, boolean> | null>(
    null,
  );
  const [mode, setMode] = useState<InteractionMode>("rate");
  const [granularity, setGranularity] = useState<Granularity>("clause");
  const [status, setStatus] = useState("");

  useEffect(() => {
    const keys = [
      ...PLATFORMS.map((p) => "enabled_" + p.name),
      "pref_mode",
      "pref_granularity",
    ];
    chrome.storage.local
      .get(keys)
      .then((res) => {
        const siteFlags: Record<string, boolean> = {};
        for (const p of PLATFORMS) {
          const k = "enabled_" + p.name;
          siteFlags[k] = res[k] !== false;
        }
        setSettings(siteFlags);
        if (res.pref_mode === "pick" || res.pref_mode === "rate") {
          setMode(res.pref_mode);
        }
        if (
          res.pref_granularity === "clause" ||
          res.pref_granularity === "sentence"
        ) {
          setGranularity(res.pref_granularity);
        }
      })
      .catch((e) => setStatus(String(e)));
  }, []);

  async function updateMode(next: InteractionMode) {
    setMode(next);
    await chrome.storage.local.set({ pref_mode: next });
  }

  async function updateGranularity(next: Granularity) {
    setGranularity(next);
    await chrome.storage.local.set({ pref_granularity: next });
  }

  async function pickAnswer() {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (tab?.id === undefined) throw Error("请先打开任意已适配的 AI 对话网页。");
    let response;
    try {
      response = await chrome.tabs.sendMessage(tab.id, { type: "pick-answer" });
    } catch {
      throw Error("尚未连接到当前对话页，请按 F5 刷新网页后再试。");
    }
    if (!response?.ok) throw Error(response?.error ?? "页面尚未就绪，请刷新。");
    window.close();
  }

  async function download() {
    const [annotations, legacy] = await Promise.all([
      db.annotations.toArray(),
      db.feedback_logs.toArray(),
    ]);
    const lines = preferenceLines(annotations, legacy);
    if (!lines.length) {
      setStatus("同一问题下各标一句高分（4–5）与低分（1–2），即可导出偏好对。");
      return;
    }
    const url = URL.createObjectURL(
      new Blob([lines.join("\n") + "\n"], { type: "application/x-ndjson" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "replyanchor-preferences.jsonl";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    setStatus(`已导出 ${lines.length} 组偏好记录（JSONL）。`);
  }

  const enabledCount = settings
    ? PLATFORMS.filter((p) => settings["enabled_" + p.name] !== false).length
    : PLATFORMS.length;

  return (
    <main className="pop-root">
      {/* Luxury Obsidian Brand Header */}
      <header className="pop-header">
        <div className="pop-brand">
          <div className="pop-logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none">
              <circle
                cx="12"
                cy="5.8"
                r="1.9"
                stroke="#F8FAFC"
                strokeWidth="1.6"
              />
              <path
                d="M12 7.8V18.2M8.3 10.6H15.7"
                stroke="#F8FAFC"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <path
                d="M5.6 13.4C5.6 17 8.4 18.8 12 18.8C15.6 18.8 18.4 17 18.4 13.4"
                stroke="url(#ra-grad)"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <defs>
                <linearGradient
                  id="ra-grad"
                  x1="5.6"
                  y1="14"
                  x2="18.4"
                  y2="18.8"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop stopColor="#6366F1" />
                  <stop offset="1" stopColor="#38BDF8" />
                </linearGradient>
              </defs>
            </svg>
          </div>
          <div className="pop-brand-text">
            <div className="pop-title-row">
              <h1>句读Dou</h1>
              <span className="pop-en">ReplyAnchor</span>
              <span className="pop-ver">v2.1</span>
            </div>
            <p className="pop-sub">不必全盘接受，逐句定义你想要的答案</p>
          </div>
        </div>
      </header>

      {/* Primary Action CTA */}
      <button
        type="button"
        className="pop-cta"
        onClick={() => pickAnswer().catch((e) => setStatus(e.message))}
      >
        <span className="pop-cta-icon">✦</span>
        <span>点选回答并全文拆解</span>
      </button>

      {/* Mode & Granularity Card */}
      <section className="pop-card">
        <div className="pop-card-head">
          <span className="pop-section-label">标注模式</span>
          <span className="pop-pill-hint">
            {mode === "rate" ? "1–5分填色 · 偏好引导" : "免评分 · 批量认可带入"}
          </span>
        </div>
        <div className="pop-seg-grid" role="radiogroup" aria-label="标注模式">
          <button
            type="button"
            className={`pop-mode-btn ${mode === "rate" ? "is-active" : ""}`}
            onClick={() => updateMode("rate")}
          >
            <span className="pop-mode-name">评分批注</span>
            <span className="pop-mode-desc">错→对 1–5 分矿石色标</span>
          </button>
          <button
            type="button"
            className={`pop-mode-btn ${mode === "pick" ? "is-active" : ""}`}
            onClick={() => updateMode("pick")}
          >
            <span className="pop-mode-name">直选带入</span>
            <span className="pop-mode-desc">免评分 · 点选即认可</span>
          </button>
        </div>

        <div className="pop-gran-row">
          <span className="pop-gran-label">拆解粒度</span>
          <div className="pop-mini-seg">
            <button
              type="button"
              className={granularity === "clause" ? "is-active" : ""}
              onClick={() => updateGranularity("clause")}
            >
              分句（逗号）
            </button>
            <button
              type="button"
              className={granularity === "sentence" ? "is-active" : ""}
              onClick={() => updateGranularity("sentence")}
            >
              整句（句号）
            </button>
          </div>
        </div>
      </section>

      {/* Scrollable 10-Platform Selector */}
      <section className="pop-card">
        <div className="pop-card-head">
          <span className="pop-section-label">全平台模型适配</span>
          <span className="pop-pill-hint">
            {enabledCount}/{PLATFORMS.length} 已启用 · 滚动选择
          </span>
        </div>
        <div className="pop-platform-scroll" role="list">
          {PLATFORMS.map((p) => {
            const k = "enabled_" + p.name;
            const on = settings?.[k] !== false;
            return (
              <label key={p.id} className="pop-platform-row" role="listitem">
                <div className="pop-platform-info">
                  <span className={`pop-status-dot ${on ? "is-on" : ""}`} />
                  <div>
                    <div className="pop-platform-name">
                      {p.displayName}
                      <span className="pop-platform-tag">{p.provider}</span>
                    </div>
                    <div className="pop-platform-host">{p.primaryHost}</div>
                  </div>
                </div>
                <span className={`pop-switch ${on ? "is-on" : ""}`}>
                  <input
                    type="checkbox"
                    disabled={!settings}
                    checked={on}
                    onChange={async (e) => {
                      const checked = e.target.checked;
                      try {
                        await chrome.storage.local.set({ [k]: checked });
                        setSettings((s) => ({ ...(s ?? {}), [k]: checked }));
                      } catch (err) {
                        setStatus(String(err));
                      }
                    }}
                  />
                  <span className="pop-switch-thumb" />
                </span>
              </label>
            );
          })}
        </div>
      </section>

      {/* Footer Export */}
      <footer className="pop-footer">
        <button
          type="button"
          className="pop-export-btn"
          onClick={() => download().catch((e) => setStatus(e.message))}
        >
          <svg
            viewBox="0 0 20 20"
            width="14"
            height="14"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M10 3.5V12.5M10 12.5L6.5 9M10 12.5L13.5 9M4 15.5H16"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          导出偏好数据集 · JSONL
        </button>
        {status && (
          <p className="pop-status" role="status">
            {status}
          </p>
        )}
      </footer>
    </main>
  );
}
