import { redirect } from "next/navigation";

/** Kept so old bookmarks still work; this section now lives at /owners. */
export default function Page() {
  redirect("/owners");
}
