export type FormState = { error?: string; fieldErrors?: Record<string, string>; message?: string } | undefined;

export const normalizePhone = (raw: string) => {
  const digits = raw.replace(/[^\d+]/g, "");
  return digits.startsWith("+") ? digits : `+${digits}`;
};
