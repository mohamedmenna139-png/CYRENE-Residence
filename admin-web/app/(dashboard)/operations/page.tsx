import { redirect } from "next/navigation";

/** Kept so old bookmarks still work; this section now lives at /services. */
export default function Page() {
  redirect("/services");
}
