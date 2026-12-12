// One fetch wrapper for the whole app: JSON in/out, errors normalised to
// Error objects with a human message — every screen renders message + next step.
// API base comes from the environment (Vercel sets VITE_API_URL); in dev the
// Vite proxy serves /api so the base is empty.
export const API_BASE = import.meta.env.VITE_API_URL ?? "";

async function handle(res) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = body.error || body.detail || `Request failed (${res.status})`;
    throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
  }
  return body;
}

export const api = {
  get: (path) => fetch(API_BASE + path).then(handle),
  post: (path, data) =>
    fetch(API_BASE + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data ?? {}),
    }).then(handle),
  upload: (path, file) => {
    const fd = new FormData();
    fd.append("file", file);
    return fetch(API_BASE + path, { method: "POST", body: fd }).then(handle);
  },
};

// Indian rupee formatting: ₹1,23,456
export function inr(n) {
  if (n === null || n === undefined) return "—";
  return "₹" + Number(n).toLocaleString("en-IN");
}

export function fmtDT(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

// Shared DI object — set in the lowest module of the import chain so page
// modules can destructure it at module top-level.
window.__claimdesk = { api, inr, fmtDT };
