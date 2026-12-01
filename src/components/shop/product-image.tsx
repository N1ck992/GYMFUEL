import { CupSoda } from "lucide-react";
import { clsx } from "clsx";

/** Product packshot (jar). Images are contained so the whole jar is always visible. */
export function ProductImage({ url, name, className, padded = true }: { url: string | null; name: string; className?: string; padded?: boolean }) {
  return (
    <div
      className={clsx("grid shrink-0 place-items-center overflow-hidden rounded-2xl bg-[#12160d] text-accent", className)}
      style={{ backgroundImage: "radial-gradient(90% 90% at 50% 20%, rgb(198 255 69 / 0.16), transparent 65%)" }}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={name} className={clsx("size-full object-contain drop-shadow-[0_10px_18px_rgb(0_0_0/0.45)]", padded && "p-[8%]")} />
      ) : (
        <CupSoda className="size-1/2" strokeWidth={1.6} />
      )}
    </div>
  );
}
