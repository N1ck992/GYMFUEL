import { notFound } from "next/navigation";
import { LogoMark } from "@/components/brand";
import { PrintButton } from "@/components/admin/print-button";
import { QrImage } from "@/components/qr-image";
import { requireRole } from "@/lib/auth";
import { env } from "@/lib/env";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("admin.poster") };
}

export default async function QrPosterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireRole(["super_admin"], `/admin/venues/${id}/qr`);
  const { t } = await getI18n();
  const [{ data: venue }, { data: qr }] = await Promise.all([
    supabase.from("venues").select("name, logo_url").eq("id", id).maybeSingle(),
    supabase.from("venue_qr_codes").select("token, short_code").eq("venue_id", id).eq("is_active", true).maybeSingle(),
  ]);
  if (!venue || !qr) notFound();
  return (
    <div>
      <div className="mb-6 flex justify-end print:hidden"><PrintButton /></div>
      <div className="mx-auto flex aspect-[1/1.414] w-full max-w-[640px] flex-col items-center justify-between rounded-[2rem] bg-[#0B0D0F] p-10 text-center text-[#F5F7F5] ring-1 ring-line print:max-w-none print:rounded-none print:ring-0 [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
        <div className="flex flex-col items-center gap-3">
          <div className="flex items-center gap-3">
            <LogoMark className="size-12" />
            <span className="font-display text-3xl font-black uppercase">GYMFUEL <span className="text-[#C6FF45]">CLUB</span></span>
          </div>
          {venue.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={venue.logo_url} alt="" className="mt-2 h-14 w-auto object-contain" />
          )}
          <p className="text-sm font-bold uppercase tracking-[0.3em] text-[#90989F]">{venue.name}</p>
        </div>
        <div>
          <p className="font-display text-5xl font-black uppercase leading-none text-[#C6FF45]">{t("poster.scan1")}<br />{t("poster.scan2")}</p>
        </div>
        <div className="w-[62%] rounded-3xl bg-white p-4"><QrImage value={`${env.appUrl}/v/${qr.token}`} className="p-0" /></div>
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-[#90989F]">{t("poster.orCode")}</p>
          <p className="font-mono text-3xl font-bold tracking-[0.35em]">{qr.short_code}</p>
          <p className="mt-6 font-display text-xl font-black uppercase tracking-[0.2em]">{t("welcome.train")} {t("welcome.scan")} {t("welcome.reward")}</p>
        </div>
      </div>
    </div>
  );
}
