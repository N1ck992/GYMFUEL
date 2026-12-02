export type FormState = { error?: string; fieldErrors?: Record<string, string>; message?: string } | undefined;

export const normalizePhone = (raw: string) => {
  const digits = raw.replace(/[^\d+]/g, "");
  // Local Azerbaijani format (050 111 22 33) → +994501112233
  if (/^0\d{9}$/.test(digits)) return `+994${digits.slice(1)}`;
  return digits.startsWith("+") ? digits : `+${digits}`;
};
