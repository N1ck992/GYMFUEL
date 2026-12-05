// Creates demo accounts: super admin, venue staff (FUEL BAR Nizami work phone, scan-only) and a customer.
// Usage: node --env-file=.env.local scripts/create-demo-users.mjs
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}
const sb = createClient(url, key, { auth: { persistSession: false } });
const FUEL_BAR = "11111111-1111-4111-8111-111111111111";
const password = process.env.DEMO_PASSWORD || "GymFuel2026!";

const users = [
  { email: "admin@gymfuel.demo", first_name: "Platform", last_name: "Admin", phone: "+994500000001", role: "super_admin" },
  { email: "bar@gymfuel.demo", first_name: "Bar", last_name: "Manager", phone: "+994500000002", role: "staff", venue: FUEL_BAR },
  { email: "member@gymfuel.demo", first_name: "Demo", last_name: "Member", phone: "+994500000003", role: "customer" },
];

for (const u of users) {
  const { data, error } = await sb.auth.admin.createUser({
    email: u.email, password, email_confirm: true,
    user_metadata: { first_name: u.first_name, last_name: u.last_name, phone: u.phone, terms_accepted: "true" },
  });
  if (error && !/already/i.test(error.message)) { console.error(u.email, error.message); continue; }
  const id = data?.user?.id ?? (await sb.from("profiles").select("id").eq("email", u.email).single()).data?.id;
  if (u.role !== "customer") await sb.from("profiles").update({ role: u.role }).eq("id", id);
  if (u.venue) await sb.from("venue_staff").upsert({ venue_id: u.venue, user_id: id, staff_role: "staff", can_edit_promotions: false }, { onConflict: "venue_id,user_id" });
  console.log(`✓ ${u.role.padEnd(11)} ${u.email}`);
}
console.log(`\nPassword for all demo accounts: ${password}`);
