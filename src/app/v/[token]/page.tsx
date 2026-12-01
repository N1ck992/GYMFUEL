import { redirect } from "next/navigation";

// Old printed venue posters point here. Poster check-ins are switched off,
// so send people to the list of partner venues instead.
export default function VenuePosterPage() {
  redirect("/discover");
}
