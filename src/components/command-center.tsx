"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Send, Sparkles, TrendingUp, Lightbulb, Video, Trash2, AlertTriangle, CheckCircle, ImageIcon } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { PageId } from "@/components/sidebar";

type ChatMessage = {
  id: string;
  role: "user" | "agent";
  content: string;
  agentType?: string;
  timestamp: number;
};

type LiveAlert = {
  id: string;
  icon: "trend" | "warning" | "idea" | "success" | "video";
  title: string;
  description: string;
  action: string;
  actionTarget: string;
  type: "info" | "warning" | "success";
};

const ALERT_ICONS: Record<string, React.ReactNode> = {
  trend: <TrendingUp size={16} />,
  warning: <AlertTriangle size={16} />,
  idea: <Lightbulb size={16} />,
  success: <CheckCircle size={16} />,
  video: <Video size={16} />,
};

function makeWelcomeMessage(hasKey: boolean): ChatMessage {
  const suffix = hasKey
    ? "*Claude API подключён — работаю в полном режиме.*"
    : "*Сейчас работаю в демо-режиме. Добавь `CLAUDE_API_KEY` в `.env.local` для полного функционала.*";
  return {
    id: "welcome",
    role: "agent",
    content: `Привет! Я твой AI-продюсер для контент-бизнеса.

Я веду тебя по всему циклу: идея → генерация → публикация → метрики → анализ → следующая идея. Один агент, который умеет всё: стратегия, промпты, аналитика.

Начни с того, что расскажи о своих моделях, или просто напиши что нужно.

${suffix}`,
    agentType: "producer",
    timestamp: Date.now(),
  };
}

type SystemStatus = {
  kling: string;
  sora: string;
  seedance: string;
  claude: string;
};

function AgentPhoto({ src, alt, onNavigate }: { src?: string; alt?: string; onNavigate?: (page: PageId) => void }) {
  return (
    <span className="my-2 inline-block">
      <img
        src={src}
        alt={alt || "model photo"}
        className="rounded-lg max-w-48 shadow-lg border border-[var(--border)]"
      />
      <br />
      <button
        className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-[var(--accent-hover)] hover:text-[var(--accent)] transition-colors"
        onClick={() => {
          if (src && onNavigate) {
            sessionStorage.setItem("startFrameUrl", src);
            onNavigate("studio");
          }
        }}
      >
        <ImageIcon size={12} />
        Использовать как start frame
      </button>
    </span>
  );
}

export function CommandCenter({ onNavigate }: { onNavigate?: (page: PageId) => void }) {
  const [messages, setMessages] = useState<ChatMessage[]>([makeWelcomeMessage(false)]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [systemStatus, setSystemStatus] = useState<SystemStatus>({ kling: "no_key", sora: "no_key", seedance: "no_key", claude: "no_key" });
  const [alerts, setAlerts] = useState<LiveAlert[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const loadedRef = useRef(false);

  const loadHistory = useCallback(async () => {
    try {
      const res = await fetch("/api/chat");
      const rows = (await res.json()) as Array<{ id: string; role: string; content: string; agent_type: string; created_at: number }>;
      if (rows.length > 0) {
        setMessages([
          makeWelcomeMessage(false),
          ...rows.map((r) => ({
            id: r.id,
            role: (r.role === "user" ? "user" : "agent") as "user" | "agent",
            content: r.content,
            agentType: r.agent_type,
            timestamp: r.created_at * 1000,
          })),
        ]);
      }
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    if (!loadedRef.current) {
      loadedRef.current = true;
      loadHistory();
      // Load system status & update welcome message
      fetch("/api/agent/status")
        .then((r) => r.json())
        .then((s: SystemStatus) => {
          setSystemStatus(s);
          setMessages((prev) => {
            const rest = prev.filter((m) => m.id !== "welcome");
            return [makeWelcomeMessage(s.claude === "active"), ...rest];
          });
        })
        .catch(() => {});
      // Load real alerts
      fetch("/api/alerts")
        .then((r) => r.json())
        .then((data: { alerts: LiveAlert[] }) => setAlerts(data.alerts))
        .catch(() => {});
    }
  }, [loadHistory]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || isLoading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: text,
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    // Save user message to DB
    fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "user", content: text }),
    }).catch(() => {});

    try {
      const response = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: messages.slice(-10).map((m) => ({
            role: m.role === "user" ? "user" : "assistant",
            content: m.content,
          })),
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error("Stream failed");
      }

      const agentId = `agent-${Date.now()}`;
      setMessages((prev) => [...prev, {
        id: agentId,
        role: "agent" as const,
        content: "",
        agentType: "producer",
        timestamp: Date.now(),
      }]);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let fullText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";

        for (const part of parts) {
          if (!part.startsWith("data: ")) continue;
          try {
            const event = JSON.parse(part.slice(6)) as { type: string; text?: string };
            if (event.type === "text" && event.text) {
              fullText += event.text;
              setMessages((prev) => {
                const updated = [...prev];
                const last = updated[updated.length - 1];
                if (last && last.id === agentId) {
                  updated[updated.length - 1] = { ...last, content: fullText };
                }
                return updated;
              });
            } else if (event.type === "error" && event.text) {
              fullText += "\n\nОшибка: " + event.text;
              setMessages((prev) => {
                const updated = [...prev];
                const last = updated[updated.length - 1];
                if (last && last.id === agentId) {
                  updated[updated.length - 1] = { ...last, content: fullText };
                }
                return updated;
              });
            }
          } catch { /* ignore parse errors */ }
        }
      }

      // Save final agent message to DB
      if (fullText) {
        fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: "agent", content: fullText, agent_type: "producer" }),
        }).catch(() => {});
      }
    } catch {
      const errorMsg: ChatMessage = {
        id: `error-${Date.now()}`,
        role: "agent",
        content: "Не удалось связаться с агентом. Проверьте подключение.",
        agentType: "system",
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const clearHistory = async () => {
    await fetch("/api/chat", { method: "DELETE" }).catch(() => {});
    setMessages([makeWelcomeMessage(false)]);
  };

  return (
    <div className="grid h-[calc(100vh-4rem)] gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      {/* Chat area */}
      <div className="chat-container min-w-0">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-[var(--text)]">Command Center</h1>
            <p className="text-xs text-[var(--text-muted)]">🎬 AI-Продюсер</p>
          </div>
          <button onClick={clearHistory} className="btn btn-sm btn-ghost text-[var(--danger)]" title="Очистить историю">
            <Trash2 size={14} />
          </button>
        </div>

        <div className="chat-messages">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`chat-bubble ${msg.role === "user" ? "chat-bubble-user" : "chat-bubble-agent"}`}
            >
              {msg.role === "agent" && (
                <div className="mb-1.5 text-xs text-[var(--accent-hover)]">
                  🎬 Продюсер
                </div>
              )}
              {msg.role === "agent" ? (
                <div className="agent-markdown">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      img: ({ src, alt }) => (
                        <AgentPhoto src={typeof src === 'string' ? src : undefined} alt={typeof alt === 'string' ? alt : undefined} onNavigate={onNavigate} />
                      ),
                    }}
                  >
                    {msg.content}
                  </ReactMarkdown>
                </div>
              ) : (
                <div className="whitespace-pre-wrap">{msg.content}</div>
              )}
              <div className="mt-2 text-[10px] opacity-50" suppressHydrationWarning>
                {new Date(msg.timestamp).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}
              </div>
            </div>
          ))}
          {isLoading && (
            <div className="chat-bubble chat-bubble-agent">
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 animate-pulse rounded-full bg-[var(--accent)]" />
                <span className="text-sm text-[var(--text-muted)]">Агент думает...</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="chat-input-area">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Напиши сообщение агенту..."
            className="chat-input"
            rows={1}
          />
          <button
            onClick={sendMessage}
            disabled={isLoading || !input.trim()}
            className="btn btn-primary"
          >
            <Send size={18} />
          </button>
        </div>
      </div>

      {/* Right panel — Alerts & Quick Actions */}
      <div className="hidden space-y-4 overflow-y-auto xl:block">
        <div>
          <h3 className="mb-3 text-sm font-medium uppercase tracking-[0.1em] text-[var(--text-muted)]">
            Проактивные алерты
          </h3>
          <div className="space-y-3">
            {alerts.map((alert) => (
              <div key={alert.id} className="card card-hover">
                <div className="flex items-start gap-3">
                  <div className={`mt-0.5 ${
                    alert.type === "info" ? "text-[var(--accent)]" :
                    alert.type === "warning" ? "text-[var(--warning)]" :
                    "text-[var(--success)]"
                  }`}>
                    {ALERT_ICONS[alert.icon] || <Sparkles size={16} />}
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-[var(--text)]">{alert.title}</p>
                    <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                      {alert.description}
                    </p>
                    <button
                      className="mt-2 text-xs text-[var(--accent-hover)] hover:underline"
                      onClick={() => {
                        if (alert.actionTarget.startsWith("chat:")) {
                          setInput(alert.actionTarget.slice(5));
                        } else {
                          onNavigate?.(alert.actionTarget as PageId);
                        }
                      }}
                    >
                      {alert.action} →
                    </button>
                  </div>
                </div>
              </div>
            ))}
            {alerts.length === 0 && (
              <p className="text-xs text-[var(--text-muted)]">Загрузка...</p>
            )}
          </div>
        </div>

        <div>
          <h3 className="mb-3 text-sm font-medium uppercase tracking-[0.1em] text-[var(--text-muted)]">
            Быстрые действия
          </h3>
          <div className="grid gap-2">
            <button className="btn btn-ghost w-full justify-start text-left" onClick={() => onNavigate?.("studio")}>
              <Video size={16} /> Сгенерировать видео
            </button>
            <button className="btn btn-ghost w-full justify-start text-left" onClick={() => onNavigate?.("trends")}>
              <TrendingUp size={16} /> Посмотреть тренды
            </button>
            <button className="btn btn-ghost w-full justify-start text-left" onClick={() => {
              setInput("Предложи идею для вирусного видео на основе текущих трендов");
            }}>
              <Sparkles size={16} /> Запросить идею
            </button>
          </div>
        </div>

        {/* Status */}
        <div className="card">
          <p className="text-xs font-medium uppercase tracking-[0.1em] text-[var(--text-muted)]">Статус системы</p>
          <div className="mt-3 space-y-2">
            <StatusRow label="Kling API" status={systemStatus.kling} />
            <StatusRow label="Sora 2 API" status={systemStatus.sora} />
            <StatusRow label="Seedance API" status={systemStatus.seedance} />
            <StatusRow label="Claude Agent" status={systemStatus.claude} />
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusRow({ label, status }: { label: string; status: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs text-[var(--text-secondary)]">{label}</span>
      <span className={`badge ${status === "active" ? "badge-success" : "badge-warning"}`}>
        {status === "active" ? "OK" : "Нет ключа"}
      </span>
    </div>
  );
}


