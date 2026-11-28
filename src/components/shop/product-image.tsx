import { CupSoda } from "lucide-react";
import { clsx } from "clsx";

export function ProductImage({ url, name, className }: { url: string | null; name: string; className?: string }) {
  return (
    <div className={clsx("grid shrink-0 place-items-center overflow-hidden rounded-2xl bg-[#12160d] text-accent", className)}
      style={url ? undefined : { backgroundImage: "radial-gradient(90% 90% at 100% 0%, rgb(198 255 69 / 0.25), transparent 60%)" }}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={name} className="size-full object-cover" />
      ) : (
        <CupSoda className="size-1/2" strokeWidth={1.6} />
      )}
    </div>
  );
}
