import { redirect } from "next/navigation";

// /investors/sample on its own opens the Sample startups tab.
export default function SampleIndex() {
  redirect("/investors?tab=sample");
}
