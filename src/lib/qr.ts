/** Figures out what a scanned/typed code is. Never trusts it — the server validates. */
export type ParsedCode =
  | { kind: "venue"; code: string }
  | { kind: "reward"; code: string }
  | { kind: "customer"; code: string }
  | { kind: "unknown" };

const SHORT = /^[A-HJ-NP-Z2-9]{8}$/;
const TOKEN = /^[A-Za-z0-9_-]{24,64}$/;

export function parseScannedCode(raw: string, expect: "venue" | "reward" | "customer"): ParsedCode {
  const text = raw.trim();
  try {
    const url = new URL(text);
    const venue = url.pathname.match(/^\/v\/([A-Za-z0-9_-]{6,64})\/?$/);
    if (venue) return { kind: "venue", code: venue[1] };
    const reward = url.pathname.match(/^\/staff\/redeem\/([A-Za-z0-9_-]{6,64})\/?$/);
    if (reward) return { kind: "reward", code: reward[1] };
    const customer = url.pathname.match(/^\/staff\/c\/([A-Za-z0-9_-]{6,64})\/?$/);
    if (customer) return { kind: "customer", code: customer[1] };
    return { kind: "unknown" };
  } catch {
    /* not a URL */
  }
  const upper = text.toUpperCase().replace(/[\s-]/g, "");
  if (SHORT.test(upper)) return { kind: expect, code: upper };
  if (TOKEN.test(text)) return { kind: expect, code: text };
  return { kind: "unknown" };
}
