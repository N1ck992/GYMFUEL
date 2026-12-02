export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  // Netlify's own primary site URL wins, so links follow the real site address
  // even if NEXT_PUBLIC_APP_URL is stale (e.g. after renaming the Netlify site).
  appUrl: (process.env.NETLIFY_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, ""),
  googleAuth: process.env.NEXT_PUBLIC_ENABLE_GOOGLE_AUTH === "true",
  phoneOtp: process.env.NEXT_PUBLIC_ENABLE_PHONE_OTP === "true",
};
