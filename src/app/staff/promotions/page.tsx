import { redirect } from "next/navigation";

// Promotions are managed by the club admin only; the venue app no longer has this screen.
export default function StaffPromotions() {
  redirect("/staff");
}
