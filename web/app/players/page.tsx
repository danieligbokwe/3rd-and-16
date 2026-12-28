import { redirect } from "next/navigation";

/** The players section opens on the front page. In a static site this becomes an instant refresh. */
export default function Players() {
  redirect("/");
}
