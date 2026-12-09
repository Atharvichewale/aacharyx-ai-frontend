// Settings come from /config.js (editable after deployment, no rebuild needed), then from
// VITE_* build-time variables, then from the defaults below.
interface RuntimeConfig {
  API_BASE_URL?: string;
  PLAN_ID?: string;
  SHOW_DEBUG?: boolean | string;
}

const runtime: RuntimeConfig =
  (typeof window !== "undefined" && (window as unknown as { __AACHARYX_CONFIG__?: RuntimeConfig }).__AACHARYX_CONFIG__) ||
  {};

function pick(runtimeValue: string | undefined, buildValue: string | undefined, fallback: string): string {
  const value = runtimeValue?.trim() ? runtimeValue : buildValue?.trim() ? buildValue : fallback;
  return value.trim();
}

export const API_BASE_URL: string = pick(runtime.API_BASE_URL, import.meta.env.VITE_API_BASE_URL, "").replace(/\/+$/, "");
export const PLAN_ID: string = pick(runtime.PLAN_ID, import.meta.env.VITE_PLAN_ID, "5ec94a47ebdd3a04c081a101");
export const SHOW_DEBUG: boolean =
  String(runtime.SHOW_DEBUG ?? import.meta.env.VITE_SHOW_DEBUG ?? "false") === "true";

// Mirrors backend MAX_MESSAGE_CHARS (not a server round-trip; just the input counter/limit).
export const MAX_MESSAGE_CHARS = 1500;
