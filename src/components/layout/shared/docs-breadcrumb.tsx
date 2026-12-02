"use client";

import Link from "fumadocs-core/link";
import {usePathname} from "fumadocs-core/framework";
import {useTreeContext} from "fumadocs-ui/contexts/tree";
import {useBreadcrumb, type BreadcrumbOptions} from "fumadocs-core/breadcrumb";
import {Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator} from "@rixl/ui/breadcrumb";
import {cn} from "cn";
import {m} from "@/paraglide/messages";
import {locales} from "@/paraglide/runtime";
import {getFirstPageUrl, isHomeCategory} from "./sidebar-banner";
import {localizePath, pathLanguage, stripLanguagePrefix} from "@/lib/locale-path";

type Locale = (typeof locales)[number];

export type DocsBreadcrumbProps = BreadcrumbOptions & {
  className?: string;
};

interface CrumbItemProps {
  name: React.ReactNode;
  url?: string;
  isLast: boolean;
  isFirst: boolean;
}

function CrumbItem({name, url, isLast, isFirst}: CrumbItemProps) {
  return (
    <BreadcrumbItem className={isLast ? "min-w-0" : "shrink-0"}>
      {!isFirst && <BreadcrumbSeparator />}
      {url && !isLast ? (
        <BreadcrumbLink render={<Link href={url} />} className="whitespace-nowrap">
          {name}
        </BreadcrumbLink>
      ) : (
        <BreadcrumbPage className={isLast ? "truncate" : "whitespace-nowrap"}>{name}</BreadcrumbPage>
      )}
    </BreadcrumbItem>
  );
}

interface RawCrumb {
  name: React.ReactNode;
  url?: string;
}

interface BuildCrumbsOptions {
  pathname: string;
  lang: string;
  rootName: React.ReactNode;
  categoryUrl?: string;
  items?: RawCrumb[];
}

function getSectionCrumb(section: string | undefined, product: string | undefined, lang: string): RawCrumb | null {
  if (!section || section === "home") return null;
  if (section === "sdk" && product) {
    return {name: "SDK", url: localizePath(lang, "/sdk")};
  }
  return null;
}

export function buildCrumbs({pathname, lang, rootName, categoryUrl, items = []}: BuildCrumbsOptions): RawCrumb[] {
  const [section, product] = stripLanguagePrefix(pathname).split("/").filter(Boolean);

  const sectionCrumb = getSectionCrumb(section, product, lang);
  const isHome = isHomeCategory(rootName, lang);
  const isHomeSection = section === "home";

  const filteredItems = items.filter(
    (item) => item.name !== rootName && item.name !== sectionCrumb?.name && item.url !== categoryUrl && item.url !== sectionCrumb?.url
  );

  return [
    ...(!isHomeSection ? [{name: m.home({}, {locale: lang as Locale}), url: localizePath(lang, "/home")}] : []),
    ...(sectionCrumb ? [sectionCrumb] : []),
    ...(!isHome && rootName && rootName !== sectionCrumb?.name ? [{name: rootName, url: categoryUrl}] : []),
    ...filteredItems.map((item) => ({name: item.name, url: item.url})),
  ];
}

export function DocsBreadcrumb({includeRoot = false, includePage = true, className}: DocsBreadcrumbProps) {
  const pathname = usePathname();
  const {root} = useTreeContext();
  const items = useBreadcrumb(pathname, root, {includeRoot, includePage});
  const lang = pathLanguage(pathname);

  if (!lang || pathname === localizePath(lang, "/home") || pathname === localizePath(lang, "/home/")) return null;

  const isHome = isHomeCategory(root.name, lang);
  const categoryUrl = !isHome ? (root.name === "API" ? localizePath(lang, "/api") : getFirstPageUrl(root)) : undefined;
  const crumbs = buildCrumbs({pathname, lang, rootName: root.name, categoryUrl, items});

  if (crumbs.length <= 1) return null;

  return (
    <Breadcrumb className={cn("min-w-0 pb-2", className)}>
      <BreadcrumbList>
        {crumbs.map((item, i) => (
          <CrumbItem key={i} name={item.name} url={item.url} isLast={i === crumbs.length - 1} isFirst={i === 0} />
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
