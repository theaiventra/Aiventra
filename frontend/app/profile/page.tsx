import { redirect } from "next/navigation";

// Replaced by /onboarding. Kept so existing links do not 404.
export default function ProfileRedirect() {
  redirect("/onboarding");
}
