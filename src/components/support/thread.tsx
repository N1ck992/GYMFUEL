import { clsx } from "clsx";

export type SupportMessage = { id: string; from_admin: boolean; body: string; created_at: string };

/** Chat bubbles. `mine` decides which side is the viewer's. */
export function SupportThread({ messages, mine, labels, dateTime }: {
  messages: SupportMessage[]; mine: "member" | "admin";
  labels: { member: string; admin: string }; dateTime: (d: string) => string;
}) {
  return (
    <ol className="space-y-3">
      {messages.map((m) => {
        const own = (m.from_admin ? "admin" : "member") === mine;
        return (
          <li key={m.id} className={clsx("flex", own ? "justify-end" : "justify-start")}>
            <div className={clsx("max-w-[85%] rounded-2xl px-4 py-3 text-sm", own ? "rounded-br-md bg-accent text-accent-ink" : "rounded-bl-md border border-line bg-card")}>
              <p className={clsx("mb-1 text-[10px] font-bold uppercase tracking-wider", own ? "opacity-70" : "text-muted")}>
                {m.from_admin ? labels.admin : labels.member} · {dateTime(m.created_at)}
              </p>
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
