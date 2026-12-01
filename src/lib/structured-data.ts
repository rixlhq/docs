import {docsPagePath} from "@/lib/locale-path";
import {SITE_NAME} from "@/lib/page-meta";

const MAIN_SITE_URL = "https://rixl.com";
// The same @id rixl.com gives its Organization node, so search engines read
// both sites as one publisher.
const ORGANIZATION_ID = `${MAIN_SITE_URL}/#organization`;

export interface DocCrumb {
  name: string;
  url: string;
}

interface DocPageInput {
  url: string;
  title: string;
  description?: string;
  imageUrl: string;
  lang: string;
  isApiReference: boolean;
  breadcrumbs: DocCrumb[];
}

function websiteId(baseUrl: URL) {
  return new URL("/#website", baseUrl).toString();
}

export function buildSiteStructuredData(baseUrl: URL) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": websiteId(baseUrl),
        name: SITE_NAME,
        url: baseUrl.toString(),
        publisher: {"@id": ORGANIZATION_ID},
      },
      {
        "@type": "Organization",
        "@id": ORGANIZATION_ID,
        name: "Rixl",
        url: MAIN_SITE_URL,
        logo: {"@type": "ImageObject", url: `${MAIN_SITE_URL}/icon.png`},
      },
    ],
  };
}

/**
 * Each ancestor that is a page of its own, then the page. Ancestors without a
 * page (a folder with no index) are left out rather than given a made-up name.
 */
export function buildDocBreadcrumbs({
  slugs,
  lang,
  baseUrl,
  pageTitle,
  getTitle,
}: {
  slugs: string[];
  lang: string;
  baseUrl: URL;
  pageTitle: string;
  getTitle: (slugs: string[]) => string | undefined;
}): DocCrumb[] {
  const crumbUrl = (prefix: string[]) => new URL(docsPagePath(lang, prefix), baseUrl).toString();
  const ancestors = slugs.slice(0, -1).flatMap((_, index) => {
    const prefix = slugs.slice(0, index + 1);
    const title = getTitle(prefix);
    return title ? [{name: title, url: crumbUrl(prefix)}] : [];
  });
  return [...ancestors, {name: pageTitle, url: crumbUrl(slugs)}];
}

export function buildDocPageStructuredData(input: DocPageInput, baseUrl: URL) {
  const {url, title, description, imageUrl, lang, isApiReference, breadcrumbs} = input;
  const hasTrail = breadcrumbs.length > 1;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": isApiReference ? "APIReference" : "TechArticle",
        "@id": `${url}#article`,
        headline: title,
        ...(description ? {description} : {}),
        url,
        image: imageUrl,
        inLanguage: lang,
        mainEntityOfPage: url,
        isPartOf: {"@id": websiteId(baseUrl)},
        publisher: {"@id": ORGANIZATION_ID},
        author: {"@id": ORGANIZATION_ID},
      },
      ...(hasTrail
        ? [
            {
              "@type": "BreadcrumbList",
              "@id": `${url}#breadcrumb`,
              itemListElement: breadcrumbs.map((crumb, index) => ({
                "@type": "ListItem",
                position: index + 1,
                name: crumb.name,
                item: crumb.url,
              })),
            },
          ]
        : []),
    ],
  };
}
