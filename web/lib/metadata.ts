import type { Metadata } from "next";
import { site } from "./site";

/** A page's title and description, for search results and for links shared in a chat. */
export function pageMetadata(title: string, description: string): Metadata {
  return {
    title,
    description,
    openGraph: { title, description, siteName: site.name, type: "website", locale: "en_US" },
  };
}

/** The same for the front page, the one page whose title the layout does not add our name to. */
export function homeMetadata(title: string, description: string): Metadata {
  return { ...pageMetadata(title, description), title: { absolute: `${title} | ${site.name}` } };
}
