"use client";

/**
 * The docs page footer slot: pagination with paraglide-driven labels followed
 * by the site footer. Rendered in place of the fumadocs default footer.
 */
import {usePathname} from "fumadocs-core/framework";
import {Footer} from "@/components/layout/footer/footer";
import {pathLanguage} from "@/lib/locale-path";
import {Pagination} from "./pagination";

export function DocsFooter() {
  const pathname = usePathname();
  const lang = pathLanguage(pathname) ?? "en";
  return (
    <>
      <Pagination />
      <Footer lang={lang} />
    </>
  );
}
