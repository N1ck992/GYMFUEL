import { LegalPage } from "@/components/legal";

export const metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      sections={[
        { h: "1. The service", p: "GYMFUEL CLUB lets members check in at partner venues, collect points and redeem rewards offered by those venues and brands." },
        { h: "2. Your account", p: "One account per person. You are responsible for keeping your login details secure. Accounts created to abuse promotions may be suspended." },
        { h: "3. Points & rewards", p: "Points have no cash value and cannot be transferred. Rewards are subject to availability, expiry dates and the conditions shown in the app. A reward can be redeemed only once." },
        { h: "4. Fair use", p: "Check-ins must reflect real visits. Automated scanning, sharing QR codes or attempting to bypass limits may lead to loss of points and suspension." },
        { h: "5. Changes", p: "We may update campaigns, point values and these terms. Material changes will be announced in the app." },
      ]}
    />
  );
}
