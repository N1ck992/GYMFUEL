import { CommerceSettingsForm, LevelForm, SettingsForm } from "@/components/admin/settings-forms";
import { AdminHeader } from "@/components/admin/ui";
import { Card, SectionTitle } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import type { MembershipLevel, PlatformSettings } from "@/lib/types";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("staffNav.settings") };
}
export const dynamic = "force-dynamic";

export default async function AdminSettings() {
  const { supabase } = await requireRole(["super_admin"], "/admin/settings");
  const { t } = await getI18n();
  const [{ data: settings }, { data: levels }] = await Promise.all([
    supabase.from("platform_settings").select("*").single(),
    supabase.from("membership_levels").select("*").order("min_points"),
  ]);
  return (
    <>
      <AdminHeader title={t("staffNav.settings")} subtitle={t("admin.settingsSubtitle")} />
      <Card className="mb-6 p-6"><CommerceSettingsForm settings={settings as PlatformSettings} /></Card>
      <Card className="p-6"><SettingsForm settings={settings as PlatformSettings} /></Card>
      <section className="mt-8">
        <SectionTitle>{t("admin.levels")}</SectionTitle>
        <div className="grid gap-4 md:grid-cols-2">
          {((levels ?? []) as MembershipLevel[]).map((l) => <Card key={l.code} className="p-5"><LevelForm level={l} /></Card>)}
        </div>
      </section>
    </>
  );
}
