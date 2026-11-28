import { CustomerScanner } from "@/components/customer/customer-scanner";
import { PageTitle } from "@/components/ui";

export const metadata = { title: "Scan" };

export default function ScanPage() {
  return (
    <>
      <PageTitle eyebrow="Check in" title="Scan venue QR" subtitle="Find the GYMFUEL CLUB code at the entrance or the counter." />
      <CustomerScanner />
    </>
  );
}
