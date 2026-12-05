"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizePhone, type FormState } from "@/lib/forms";
import { getI18n } from "@/i18n/server";
import type { I18n, MessageKey } from "@/i18n/translate";

async function admin() {
  const session = await requireRole(["super_admin"], "/admin");
  return { ...session, t: (await getI18n()).t };
}

/** Custom messages are written as "k:<message key>" and translated here. */
function issues(error: z.ZodError, t: I18n["t"]) {
  const fe: Record<string, string> = {};
  error.issues.forEach((i) => {
    const msg = i.message.startsWith("k:") ? t(i.message.slice(2) as MessageKey) : i.message;
    fe[String(i.path[0])] ??= msg;
  });
  return { fieldErrors: fe, error: t("admin.v.fix") };
}

const optUrl = z.string().trim().max(1024).transform((v) => v || null)
  .pipe(z.union([z.string().url(), z.string().regex(/^\/[A-Za-z0-9/_.-]+$/)]).nullable());
const optNum = (schema: z.ZodNumber) =>
  z.string().trim().transform((v) => (v === "" ? null : Number(v))).pipe(schema.nullable());
// <input type="datetime-local"> values are entered in the platform timezone (Asia/Baku, UTC+4, no DST).
const optDate = z.string().trim().transform((v) => {
  if (!v) return null;
  const d = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(v) ? v : `${v.length === 16 ? `${v}:00` : v}+04:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
});
const bool = z.preprocess((v) => v === "on" || v === "true", z.boolean());

// ---------------------------------------------------------------- Venues
const venueSchema = z.object({
  name: z.string().trim().min(2).max(80),
  category: z.enum(["fitness_club", "gym", "fitness_bar", "supplement_store", "sports_recovery", "wellness", "other"]),
  description: z.string().trim().max(2000).default(""),
  address: z.string().trim().max(200).default(""),
  city: z.string().trim().max(80).default("Baku"),
  phone: z.string().trim().max(30).transform((v) => v || null),
  opening_hours: z.string().trim().max(200).default(""),
  logo_url: optUrl,
  cover_url: optUrl,
  latitude: optNum(z.number().min(-90).max(90)),
  longitude: optNum(z.number().min(-180).max(180)),
  status: z.enum(["active", "disabled"]),
});

export async function saveVenueAction(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, profile, t } = await admin();
  const parsed = venueSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return issues(parsed.error, t);
  const id = String(formData.get("id") ?? "");
  if (id) {
    const { error } = await supabase.from("venues").update(parsed.data).eq("id", id);
    if (error) return { error: error.message };
    revalidatePath(`/admin/venues/${id}`);
    revalidatePath("/admin/venues");
    return { message: t("admin.venueSaved") };
  }
  // Optional bartender: validated before the venue is created so a typo doesn't leave half a setup.
  const wantsBartender = String(formData.get("bartender_phone") ?? "").trim() !== "";
  const bartender = wantsBartender ? bartenderSchema.safeParse(Object.fromEntries(formData)) : null;
  if (bartender && !bartender.success) return issues(bartender.error, t);
  const { data, error } = await supabase.from("venues").insert({ ...parsed.data, created_by: profile.id }).select("id").single();
  if (error) return { error: error.message };
  revalidatePath("/admin/venues");
  if (bartender?.success) {
    const res = await createBartender(supabase, data.id, bartender.data, t);
    if (res?.error || res?.fieldErrors) redirect(`/admin/venues/${data.id}?bartender=failed`);
  }
  redirect(`/admin/venues/${data.id}`);
}


// ---------------------------------------------------------------- Bartenders
/** Work phone becomes the login. A placeholder email on the reserved ".invalid" domain is never mailed. */
const bartenderEmail = (phone: string) => `staff.${phone.replace(/\D/g, "")}@staff.invalid`;

const bartenderSchema = z.object({
  bartender_phone: z.string().trim().transform(normalizePhone).pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, "k:v.phone")),
  bartender_password: z.string().min(10, "k:admin.v.password10").max(72),
});

async function createBartender(supabase: Awaited<ReturnType<typeof admin>>["supabase"], venueId: string, d: z.infer<typeof bartenderSchema>, t: I18n["t"]): Promise<FormState> {
  const service = createAdminClient();
  if (!service) return { error: t("admin.noServiceKeyShort") };
  const { count } = await service.from("profiles").select("id", { count: "exact", head: true }).eq("phone", d.bartender_phone);
  if (count) return { fieldErrors: { bartender_phone: t("v.phoneTaken") } };
  const email = bartenderEmail(d.bartender_phone);
  // The work phone is shared by every shift, so the account is named after the venue ("Bar <venue>").
  const { data: venue } = await service.from("venues").select("name").eq("id", venueId).maybeSingle();
  const { error } = await service.auth.admin.createUser({
    email,
    password: d.bartender_password,
    email_confirm: true,
    user_metadata: { first_name: t("admin.barAccount"), last_name: venue?.name ?? "", phone: d.bartender_phone, terms_accepted: "true" },
  });
  if (error) return { error: /already/i.test(error.message) ? t("v.phoneTaken") : error.message };
  const { data } = await supabase.rpc("admin_assign_staff", {
    // Shared work phone: scan and hand out portions only, never manage the venue.
    p_email: email, p_venue_id: venueId, p_staff_role: "staff", p_can_edit_promotions: false,
  });
  if (!data?.ok) return { error: t("admin.createdNotAssigned") };
  return { message: t("admin.bartenderCreated", { phone: d.bartender_phone }) };
}

export async function addBartenderAction(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, t } = await admin();
  const venueId = String(formData.get("venue_id") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(venueId)) return { error: t("admin.v.chooseVenue") };
  const parsed = bartenderSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return issues(parsed.error, t);
  const res = await createBartender(supabase, venueId, parsed.data, t);
  revalidatePath(`/admin/venues/${venueId}`);
  revalidatePath("/admin/staff");
  return res;
}

// ---------------------------------------------------------------- Rewards
const rewardSchema = z.object({
  title: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).default(""),
  image_url: optUrl,
  reward_type: z.enum(["free_product", "discount", "bonus_points", "special_offer", "sample"]),
  unlock_method: z.enum(["checkin", "points", "manual"]),
  points_cost: z.coerce.number().int().min(0).max(1_000_000),
  bonus_points: z.coerce.number().int().min(0).max(1_000_000),
  campaign_id: z.string().trim().transform((v) => v || null),
  venue_id: z.string().trim().transform((v) => v || null),
  min_level: z.string().trim().transform((v) => v || null),
  eligibility_note: z.string().trim().max(300).default(""),
  valid_days: z.coerce.number().int().min(1).max(365),
  starts_at: optDate,
  ends_at: optDate,
  total_quantity: optNum(z.number().int().min(0)),
  per_user_limit: z.coerce.number().int().min(1).max(1000),
  is_active: bool,
}).superRefine((d, ctx) => {
  if (d.unlock_method === "points" && d.points_cost <= 0) ctx.addIssue({ code: "custom", path: ["points_cost"], message: "k:admin.v.pointsCost" });
  if (d.reward_type === "bonus_points" && d.bonus_points <= 0) ctx.addIssue({ code: "custom", path: ["bonus_points"], message: "k:admin.v.bonus" });
  if (d.unlock_method === "checkin" && !d.campaign_id && !d.venue_id) ctx.addIssue({ code: "custom", path: ["venue_id"], message: "k:admin.v.checkinTarget" });
  if (d.starts_at && d.ends_at && d.ends_at <= d.starts_at) ctx.addIssue({ code: "custom", path: ["ends_at"], message: "k:admin.v.afterStart" });
});

export async function saveRewardAction(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, t } = await admin();
  const parsed = rewardSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return issues(parsed.error, t);
  const { starts_at, ...rest } = parsed.data;
  const row = { ...rest, ...(starts_at ? { starts_at } : {}) };
  const id = String(formData.get("id") ?? "");
  const { error } = id ? await supabase.from("rewards").update(row).eq("id", id) : await supabase.from("rewards").insert(row);
  if (error) return { error: error.message };
  revalidatePath("/admin/rewards");
  redirect("/admin/rewards");
}

// ---------------------------------------------------------------- Campaigns
const campaignSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(2000).default(""),
  cover_url: optUrl,
  starts_at: optDate,
  ends_at: optDate,
  max_participants: optNum(z.number().int().min(1)),
  per_user_limit: z.coerce.number().int().min(1).max(100),
  first_platform_checkin_only: bool,
  first_venue_visit_only: bool,
  is_active: bool,
});

export async function saveCampaignAction(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, profile, t } = await admin();
  const parsed = campaignSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return issues(parsed.error, t);
  const venueIds = formData.getAll("venue_ids").map(String).filter(Boolean);
  const { starts_at, ...rest } = parsed.data;
  const row = { ...rest, ...(starts_at ? { starts_at } : {}) };
  let id = String(formData.get("id") ?? "");
  if (id) {
    const { error } = await supabase.from("campaigns").update(row).eq("id", id);
    if (error) return { error: error.message };
  } else {
    const { data, error } = await supabase.from("campaigns").insert({ ...row, created_by: profile.id }).select("id").single();
    if (error) return { error: error.message };
    id = data.id;
  }
  // Sync participating venues.
  const { data: existing } = await supabase.from("campaign_venues").select("venue_id").eq("campaign_id", id);
  const have = new Set((existing ?? []).map((e) => e.venue_id as string));
  const toAdd = venueIds.filter((v) => !have.has(v));
  const toRemove = [...have].filter((v) => !venueIds.includes(v));
  if (toAdd.length) await supabase.from("campaign_venues").insert(toAdd.map((venue_id) => ({ campaign_id: id, venue_id })));
  if (toRemove.length) await supabase.from("campaign_venues").delete().eq("campaign_id", id).in("venue_id", toRemove);
  revalidatePath("/admin/campaigns");
  redirect("/admin/campaigns");
}

// ---------------------------------------------------------------- Users
export async function userAdminAction(formData: FormData) {
  const { supabase } = await admin();
  const id = String(formData.get("user_id"));
  const op = String(formData.get("op"));
  if (op === "suspend" || op === "activate") {
    await supabase.rpc("admin_set_user_status", { p_user: id, p_status: op === "suspend" ? "suspended" : "active" });
  } else if (op === "role") {
    await supabase.rpc("admin_set_user_role", { p_user: id, p_role: String(formData.get("role")) });
  } else if (op === "points") {
    const amount = Number(formData.get("amount"));
    if (Number.isInteger(amount) && amount !== 0) {
      await supabase.rpc("admin_adjust_points", { p_user: id, p_amount: amount, p_reason: String(formData.get("reason") ?? "") });
    }
  }
  revalidatePath(`/admin/users/${id}`);
  revalidatePath("/admin/users");
}

// ---------------------------------------------------------------- Staff
export async function assignStaffAction(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, t } = await admin();
  const { data } = await supabase.rpc("admin_assign_staff", {
    p_email: String(formData.get("email") ?? ""),
    p_venue_id: String(formData.get("venue_id") ?? ""),
    p_staff_role: String(formData.get("staff_role") ?? "staff"),
    p_can_edit_promotions: formData.get("can_edit_promotions") === "on",
  });
  if (!data?.ok) return { error: data?.code === "USER_NOT_FOUND" ? t("admin.userNotFound") : t("admin.assignFailed") };
  revalidatePath("/admin/staff");
  return { message: t("admin.staffAssigned") };
}

const createStaffSchema = z.object({
  first_name: z.string().trim().min(1).max(60),
  last_name: z.string().trim().max(60).default(""),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(10, "k:admin.v.password10").max(72),
  venue_id: z.string().uuid("k:admin.v.chooseVenue"),
  staff_role: z.enum(["manager", "staff"]),
});

export async function createStaffAccountAction(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, t } = await admin();
  const parsed = createStaffSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return issues(parsed.error, t);
  const service = createAdminClient();
  if (!service) return { error: t("admin.noServiceKeyShort") };
  const d = parsed.data;
  const { error } = await service.auth.admin.createUser({
    email: d.email,
    password: d.password,
    email_confirm: true,
    user_metadata: { first_name: d.first_name, last_name: d.last_name, terms_accepted: "true" },
  });
  if (error) return { error: error.message };
  const { data } = await supabase.rpc("admin_assign_staff", {
    p_email: d.email, p_venue_id: d.venue_id, p_staff_role: d.staff_role, p_can_edit_promotions: d.staff_role === "manager",
  });
  if (!data?.ok) return { error: t("admin.createdNotAssigned") };
  revalidatePath("/admin/staff");
  return { message: t("admin.staffCreated", { email: d.email }) };
}

export async function removeStaffAction(formData: FormData) {
  const { supabase } = await admin();
  await supabase.rpc("admin_remove_staff", { p_staff_id: String(formData.get("id")) });
  revalidatePath("/admin/staff");
}

// ---------------------------------------------------------------- Settings
const settingsSchema = z.object({
  checkin_rule: z.enum(["rolling_window", "calendar_day"]),
  checkin_cooldown_hours: z.coerce.number().int().min(0).max(720),
  referral_inviter_points: z.coerce.number().int().min(0).max(10000),
  referral_invitee_points: z.coerce.number().int().min(0).max(10000),
  reward_qr_ttl_minutes: z.coerce.number().int().min(1).max(1440),
  points_per_portion: z.coerce.number().int().min(10).max(100000),
  portion_limit_count: z.coerce.number().int().min(0).max(50),
  portion_limit_hours: z.coerce.number().int().min(1).max(168),
});

export async function saveSettingsAction(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, profile, t } = await admin();
  const parsed = settingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return issues(parsed.error, t);
  const { error } = await supabase.from("platform_settings").update({ ...parsed.data, updated_by: profile.id }).eq("id", true);
  if (error) return { error: error.message };
  revalidatePath("/admin/settings");
  return { message: t("set.saved") };
}

const lines = z.string().max(1000).default("").transform((v) => v.split("\n").map((s) => s.trim()).filter(Boolean));
const levelSchema = z.object({
  code: z.string().regex(/^[a-z_]{2,24}$/),
  name: z.string().trim().min(1).max(30),
  min_points: z.coerce.number().int().min(0),
  points_per_scan: z.coerce.number().int().min(0).max(100),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  perks: lines,
  perks_az: lines,
  perks_en: lines,
});

export async function saveLevelAction(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, t } = await admin();
  const parsed = levelSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return issues(parsed.error, t);
  const { error } = await supabase.from("membership_levels").upsert(parsed.data, { onConflict: "code" });
  if (error) return { error: error.code === "23505" ? t("set.thresholdTaken") : error.message };
  await supabase.rpc("recalculate_levels");
  revalidatePath("/admin/settings");
  return { message: t("set.levelSaved", { level: parsed.data.name }) };
}
