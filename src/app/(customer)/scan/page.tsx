import { redirect } from "next/navigation";

// Poster check-ins are switched off: visits are recorded when staff scan the member's QR.
export default function ScanPage() {
  redirect("/wallet");
}
