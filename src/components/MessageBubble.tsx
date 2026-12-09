import { useState } from "react";
import clsx from "clsx";
import {
  Bot,
  Check,
  CheckCheck,
  Copy,
  Square,
  ThumbsDown,
  ThumbsUp,
  User,
  Volume2,
} from "lucide-react";
import { parseServerDate } from "../api/client";
import { speakAnswer, stopSpeaking, ttsSupported, useSpeakingId } from "../speech/readAloud";
import { PENDING_USER_ID } from "../state/chatReducer";
import type { ChatMessage } from "../types";
import DebugDrawer from "./DebugDrawer";
import ErrorBanner from "./ErrorBanner";
import InfoCard from "./InfoCard";
import MarkdownAnswer, { stripCitations } from "./MarkdownAnswer";
import StatusLine from "./StatusLine";

interface MessageBubbleProps {
  message: ChatMessage;
  showDebug: boolean;
  /** BCP-47 language for reading the answer aloud, e.g. "en-IN". */
  speechLang: string;
  onRetry?: () => void;
  onFeedback: (rating: 1 | -1) => void;
  onSwitchSubject?: (subjectName: string) => void;
}

const INFO_VERDICTS = new Set(["not_related", "unsafe"]);

// Actions sit inside the purple answer bubble ("dark") or under the light InfoCard ("light").
const ACTION_TONES = {
  dark: {
    pill: "bg-white/10 ring-white/15",
    idle: "text-white/70 hover:bg-white/15 hover:text-white",
    up: "bg-emerald-400/20 text-emerald-300",
    down: "bg-rose-400/20 text-rose-300",
  },
  light: {
    pill: "bg-white shadow-sm ring-slate-200 dark:bg-slate-800 dark:ring-slate-700",
    idle: "text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200",
    up: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
    down: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400",
  },
} as const;

const ACTION_BUTTON = "flex h-7 w-7 items-center justify-center rounded-md transition active:scale-90";

function formatTime(iso?: string): string | null {
  const date = parseServerDate(iso);
  return date ? date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : null;
}

export default function MessageBubble({
  message,
  showDebug,
  speechLang,
  onRetry,
  onFeedback,
  onSwitchSubject,
}: MessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<1 | -1 | null>(null);
  const time = formatTime(message.createdAt);
  const isSpeaking = useSpeakingId() === message.id;

  if (message.role === "user") {
    const delivered = message.id !== PENDING_USER_ID;
    return (
      <div className="flex flex-col items-end gap-2 pl-10 sm:pl-20">
        <div className="bubble-user">{message.content}</div>
        <div className="flex items-center gap-1.5">
          {time && <span className="text-[11px] text-slate-400 dark:text-slate-500">{time}</span>}
          <span role="img" aria-label={delivered ? "Delivered" : "Sending"}>
            {delivered ? (
              <CheckCheck size={15} className="text-blue-500" />
            ) : (
              <Check size={15} className="text-slate-400" />
            )}
          </span>
          <span className="avatar-user" aria-hidden>
            <User size={15} />
          </span>
        </div>
      </div>
    );
  }

  const isInfoCard = !!message.verdict && INFO_VERDICTS.has(message.verdict);
  const isDone = message.status !== "streaming" && message.status !== "error";
  const tone = ACTION_TONES[isInfoCard ? "light" : "dark"];

  function handleCopy() {
    navigator.clipboard?.writeText(stripCitations(message.content)).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  function handleFeedback(rating: 1 | -1) {
    setFeedback(rating);
    onFeedback(rating);
  }

  const actions = isDone && message.content && (
    <div className={clsx("inline-flex items-center gap-0.5 rounded-lg p-0.5 ring-1 ring-inset", tone.pill)}>
      {ttsSupported && (
        <button
          onClick={() => (isSpeaking ? stopSpeaking() : speakAnswer(message.id, message.content, speechLang))}
          className={clsx(ACTION_BUTTON, isSpeaking ? tone.up : tone.idle)}
          aria-label={isSpeaking ? "Stop reading aloud" : "Listen to this answer"}
          aria-pressed={isSpeaking}
          title={isSpeaking ? "Stop" : "Listen"}
        >
          {isSpeaking ? <Square size={11} fill="currentColor" className="animate-pulse" /> : <Volume2 size={15} />}
        </button>
      )}
      <button
        onClick={handleCopy}
        className={clsx(ACTION_BUTTON, copied ? tone.up : tone.idle)}
        aria-label={copied ? "Copied" : "Copy answer"}
        title={copied ? "Copied" : "Copy"}
      >
        {copied ? <Check size={14} /> : <Copy size={14} />}
      </button>
      <button
        onClick={() => handleFeedback(1)}
        className={clsx(ACTION_BUTTON, feedback === 1 ? tone.up : tone.idle)}
        aria-label="Good answer"
        aria-pressed={feedback === 1}
        title="Helpful"
      >
        <ThumbsUp size={14} />
      </button>
      <button
        onClick={() => handleFeedback(-1)}
        className={clsx(ACTION_BUTTON, feedback === -1 ? tone.down : tone.idle)}
        aria-label="Bad answer"
        aria-pressed={feedback === -1}
        title="Not helpful"
      >
        <ThumbsDown size={14} />
      </button>
    </div>
  );

  return (
    <div className="flex flex-col items-start gap-2 sm:pr-10">
      {message.status === "streaming" && message.stage && !message.content && <StatusLine stage={message.stage} />}

      {isInfoCard
        ? message.content && (
            <>
              <InfoCard
                content={message.content}
                suggestedSubject={message.suggestedSubject}
                onSwitchSubject={
                  onSwitchSubject && message.suggestedSubject
                    ? () => onSwitchSubject(message.suggestedSubject as string)
                    : undefined
                }
              />
              {actions}
            </>
          )
        : message.content && (
            <div className="bubble-bot min-w-0 max-w-full">
              <MarkdownAnswer
                content={message.content}
                streaming={message.status === "streaming"}
              />
              {actions && <div className="mt-3 flex justify-end">{actions}</div>}
            </div>
          )}

      {message.status === "interrupted" && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200/70 px-2.5 py-1 text-xs font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          <Square size={9} fill="currentColor" />
          Stopped
        </span>
      )}

      {message.status === "error" && message.error && (
        <div className="w-full">
          <ErrorBanner message={message.error.message} onRetry={onRetry} />
        </div>
      )}

      {showDebug && <DebugDrawer message={message} />}

      <div className="flex items-center gap-2">
        <span className="avatar-bot" aria-hidden>
          <Bot size={16} />
        </span>
        <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
          {time ? `AacharyX AI · ${time}` : "AacharyX AI"}
          {feedback !== null && " · Thanks for the feedback!"}
        </span>
        {isSpeaking && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-600 dark:text-violet-300">
            <Volume2 size={12} className="animate-pulse" />
            Speaking…
          </span>
        )}
      </div>
    </div>
  );
}
