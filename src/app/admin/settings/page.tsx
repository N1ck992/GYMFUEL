import { LevelForm, SettingsForm } from "@/components/admin/settings-forms";
import { AdminHeader } from "@/components/admin/ui";
import { Card, SectionTitle } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import type { MembershipLevel, PlatformSettings } from "@/lib/types";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function AdminSettings() {
  const { supabase } = await requireRole(["super_admin"], "/admin/settings");
  const [{ data: settings }, { data: levels }] = await Promise.all([
    supabase.from("platform_settings").select("*").single(),
    supabase.from("membership_levels").select("*").order("min_points"),
  ]);
  return (
    <>
      <AdminHeader title="Settings" subtitle="Points, check-in rules, anti-fraud, referrals and membership levels." />
      <Card className="p-6"><SettingsForm settings={settings as PlatformSettings} /></Card>
      <section className="mt-8">
        <SectionTitle>Membership levels</SectionTitle>
        <div className="grid gap-4 md:grid-cols-2">
          {((levels ?? []) as MembershipLevel[]).map((l) => <Card key={l.code} className="p-5"><LevelForm level={l} /></Card>)}
        </div>
      </section>
    </>
  );
}
