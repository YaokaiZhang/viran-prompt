import { redirect } from "next/navigation";

/** The old /cliff page now lives at /grants (the EU money cliff was removed); keep old links working. */
export default function Page() {
  redirect("/grants");
}
