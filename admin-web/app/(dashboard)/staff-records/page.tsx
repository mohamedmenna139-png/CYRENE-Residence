import { redirect } from "next/navigation";

/** Kept so old bookmarks still work; this section now lives at /workers. */
export default function Page() {
  redirect("/workers");
}
