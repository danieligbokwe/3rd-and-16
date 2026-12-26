import { redirect } from "next/navigation";
import { UNITS, unitPath } from "@/lib/units";

/** The section opens on the offensive line. In a static site this becomes an instant refresh. */
export default function Rankings() {
  redirect(unitPath(UNITS[0].slug));
}
