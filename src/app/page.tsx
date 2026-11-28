import { redirect } from "next/navigation";
import { QrCode, Gift, MapPin } from "lucide-react";
import { Logo } from "@/components/brand";
import { ButtonLink } from "@/components/ui";
import { getSession, homeForRole } from "@/lib/auth";

export default async function WelcomePage() {
  const { profile } = await getSession();
  if (profile) redirect(homeForRole(profile.role));

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col overflow-hidden px-5 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-[max(env(safe-area-inset-top),1.25rem)]">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-40 -top-24 size-[30rem] rounded-full opacity-60 blur-3xl"
        style={{ background: "radial-gradient(circle, rgb(198 255 69 / 0.22), transparent 65%)" }}
      />
      <Logo size="sm" className="relative mt-2" />

      <section className="relative mt-auto animate-rise">
        <p className="mb-4 text-xs font-bold uppercase tracking-[0.3em] text-accent">Fitness rewards club</p>
        <h1 className="font-display text-[3.6rem] font-black uppercase leading-[0.88]">
          Train.<br />Scan.<br /><span className="text-accent">Reward.</span>
        </h1>
        <p className="mt-5 max-w-xs text-base text-muted">
          Discover fitness locations, check in and unlock exclusive rewards.
        </p>

        <ul className="mt-8 grid grid-cols-3 gap-2 text-[11px] font-bold uppercase tracking-wider text-muted">
          {[
            { icon: QrCode, label: "Scan at the door" },
            { icon: MapPin, label: "Earn points" },
            { icon: Gift, label: "Get free fuel" },
          ].map(({ icon: Icon, label }) => (
            <li key={label} className="rounded-2xl border border-line bg-card/70 p-3">
              <Icon className="mb-2 size-5 text-accent" />
              {label}
            </li>
          ))}
        </ul>

        <div className="mt-8 space-y-3">
          <ButtonLink href="/register" size="lg" className="w-full">Create account</ButtonLink>
          <ButtonLink href="/login" size="lg" variant="secondary" className="w-full">Log in</ButtonLink>
        </div>
      </section>
    </main>
  );
}
