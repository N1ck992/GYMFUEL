import { StaffScanner } from "@/components/staff/staff-scanner";
import { PageTitle } from "@/components/ui";

export const metadata = { title: "Scan reward" };

export default function StaffScanPage() {
  return (
    <>
      <PageTitle eyebrow="Redeem" title="Scan reward" subtitle="Scan the QR code on the customer's phone." />
      <StaffScanner />
    </>
  );
}
