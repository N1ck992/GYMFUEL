import { LegalPage } from "@/components/legal";

export const metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      sections={[
        { h: "What we collect", p: "Name, email, phone number, profile photo, check-in history (venue, time and — only if GPS validation is enabled — approximate location at check-in), points and reward history." },
        { h: "Why", p: "To run your account, prevent fraud, award points and rewards, and show partner venues aggregated statistics." },
        { h: "Who sees it", p: "Venue staff see only your first name and the reward you are redeeming. Partner venues receive aggregated statistics, never your contact details." },
        { h: "Security", p: "Data is stored in an access-controlled database with row-level security. Reward QR codes contain only a random, short-lived token." },
        { h: "Your rights", p: "You can edit your profile at any time and request deletion of your account by contacting support." },
      ]}
    />
  );
}
