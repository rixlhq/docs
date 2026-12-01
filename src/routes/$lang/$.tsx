import {createFileRoute, notFound} from "@tanstack/react-router";
import type {TOCItemType} from "fumadocs-core/toc";
import {getPageImage} from "@/lib/images";
import {getBaseUrl} from "@/lib/base-url";
import {buildDocBreadcrumbs, buildDocPageStructuredData} from "@/lib/structured-data";
import {getPageMeta, SITE_NAME} from "@/lib/page-meta";
import {DocsBody, DocsDescription, DocsPage, DocsTitle} from "fumadocs-ui/page";
import SharedLayout from "@/components/layout/shared/shared-layout";
import {getMDXComponents} from "@/components/mdx-components";
import {Footer} from "@/components/layout/footer/footer";
import {LLMCopyButton} from "@/components/page-actions/llm-copy-button";
import {DocsBreadcrumb} from "@/components/layout/shared/docs-breadcrumb";
import {loader, treeLoader} from "@/lib/server/docs-loader";
import {docs} from "@/lib/docs";
import {Suspense, use} from "react";
import {useFumadocsLoader} from "fumadocs-core/source/client";
import {StaticApiHtml} from "@/components/mdx/static-api-html";
import {TableOfContents, TableOfContentsPopover} from "@/components/mdx/toc";
import {Pagination} from "@/components/mdx/pagination";
import {ContentSkeleton} from "@/components/mdx/content-skeleton";

export const Route = createFileRoute("/$lang/$")({
  component: Page,
  loader: async ({params}) => {
    const splat = params._splat ?? "";
    const slugs = splat ? splat.split("/") : [];
    const data = await loader({data: {slugs, lang: params.lang}}).catch(notFoundIfNotPrerendered);
    // The tree only depends on lang/section/product: trim page slugs so the
    // static server-function cache stores it once per distinct tree.
    const treeSlugs = slugs.slice(0, slugs[0] === "api" ? 1 : 2);
    const treeData = await treeLoader({data: {slugs: treeSlugs, lang: params.lang, locale: data.page.locale}}).catch(
      notFoundIfNotPrerendered
    );
    const combined = {...treeData, ...data};
    if (slugs[0] !== "api") {
      void docs.getPage(combined.path)?.preload();
    }
    return combined;
  },
  head: ({loaderData: _loaderData, params}) => {
    if (!_loaderData) return {};
    const {page} = _loaderData;
    const imageUrl = new URL(getPageImage(page.slugs, page.locale).url, getBaseUrl()).toString();
    const {title, socialTitle, description} = getPageMeta({...page.data, slugs: page.slugs, operation: page.operation});
    const baseUrl = getBaseUrl();
    const pageUrl = new URL(`/${page.locale}/${page.slugs.join("/")}`, baseUrl).toString();
    const structuredData = buildDocPageStructuredData(
      {
        url: pageUrl,
        title: socialTitle,
        description,
        imageUrl,
        lang: page.locale ?? params.lang,
        isApiReference: page.operation !== undefined,
        breadcrumbs: buildDocBreadcrumbs({
          slugs: page.slugs,
          lang: page.locale ?? params.lang,
          baseUrl,
          pageTitle: socialTitle,
          getTitle: (prefix) => page.ancestorTitles[prefix.join("/")],
        }),
      },
      baseUrl
    );

    return {
      meta: [
        {title},
        {name: "description", content: description},
        {name: "application-name", content: SITE_NAME},
        {property: "og:title", content: socialTitle},
        {property: "og:description", content: description},
        {property: "og:image", content: imageUrl},
        {property: "og:site_name", content: SITE_NAME},
        {name: "twitter:card", content: "summary_large_image"},
        {name: "twitter:title", content: socialTitle},
        {name: "twitter:description", content: description},
        {name: "twitter:image", content: imageUrl},
      ],
      // Also read at build time to turn prerendered redirect routes into real
      // HTTP redirects (see createRedirectPrerenderPages).
      links: [{rel: "canonical", href: pageUrl}],
      scripts: [{type: "application/ld+json", children: JSON.stringify(structuredData)}],
    };
  },
});

/**
 * In the browser these loaders read JSON prerendered for each real page. For a
 * URL that was never prerendered the host answers with 404.html instead, so
 * parsing fails with a SyntaxError: that is a missing page, not a crash.
 * Anything else (offline, a server-side error) still surfaces as an error.
 */
function notFoundIfNotPrerendered(error: unknown): never {
  if (error instanceof SyntaxError) throw notFound();
  throw error;
}

interface LoadedDoc {
  toc: TOCItemType[];
  frontmatter: {
    title?: string;
    description?: string;
  };
  default: React.ComponentType<{
    components?: ReturnType<typeof getMDXComponents>;
  }>;
}

interface StaticOpenApiPage {
  html: string;
}

function MdxContent({path}: {path: string}) {
  const entry = docs.getPage(path);
  if (!entry) throw notFound();
  const compiled = use(entry.load());
  return <DocsContent toc={compiled.toc} frontmatter={{title: entry.title, description: entry.description}} default={compiled.body} />;
}

function Page() {
  const {lang} = Route.useParams();
  const loaderData = Route.useLoaderData() as {
    tree: unknown;
    sectionLinks: {
      home: string;
      sdk: string;
      api: string;
    };
    backUrl?: string;
    treeKey: string;
    path: string;
    page: {
      slugs: string[];
      locale: string;
      data: {
        title: string;
        description: string;
      };
    };
    apiPage?: StaticOpenApiPage;
  };
  const data = useFumadocsLoader(loaderData) as {tree: object};
  const isApiPage = !!loaderData.apiPage;

  return (
    <SharedLayout
      lang={lang}
      dataTree={data.tree}
      sectionLinks={loaderData.sectionLinks}
      backUrl={loaderData.backUrl}
      treeKey={loaderData.treeKey}
      isApiPage={isApiPage}
    >
      {isApiPage ? (
        <ApiContent apiPage={loaderData.apiPage} page={loaderData.page} />
      ) : (
        // The MDX chunk may still be downloading on a quick click: suspend the
        // content area only, so the layout stays and the page never goes blank.
        <Suspense fallback={<ContentSkeleton title={loaderData.page.data.title} description={loaderData.page.data.description} />}>
          <MdxContent path={loaderData.path} />
        </Suspense>
      )}
    </SharedLayout>
  );
}

function ApiContent({
  apiPage,
  page,
}: {
  apiPage?: StaticOpenApiPage;
  page: {
    slugs: string[];
    locale: string;
    data: {
      title: string;
      description: string;
    };
  };
}) {
  const {lang, _splat} = Route.useParams();
  if (!apiPage) return null;
  const pageSlug = _splat ?? "";
  const markdownPath = pageSlug ? `/${lang}/${pageSlug}.md` : `/${lang}.md`;
  const githubPath = pageSlug ? `content/${lang}/${pageSlug}` : `content/${lang}`;

  return (
    <DocsPage
      className="api-docs-page max-w-[1880px] pt-3 md:pt-4 xl:pt-5 md:px-6 xl:px-8"
      full={false}
      toc={[]}
      tableOfContent={{
        enabled: false,
      }}
      breadcrumb={{enabled: false}}
      footer={{
        children: <Footer lang={lang} />,
      }}
    >
      <header className="relative">
        <div className="flex items-center justify-between gap-2">
          <DocsTitle>{page.data.title}</DocsTitle>
          <LLMCopyButton markdownUrl={markdownPath} githubUrl={`https://github.com/rixlhq/docs/tree/main/${githubPath}`} />
        </div>
      </header>
      <DocsBody className="max-w-none">
        <StaticApiHtml html={apiPage.html} />
      </DocsBody>
    </DocsPage>
  );
}

function DocsContent({toc, frontmatter, default: MDX}: LoadedDoc) {
  const {lang, _splat} = Route.useParams();
  const pageSlug = _splat ?? "";
  const markdownPath = pageSlug ? `/${lang}/${pageSlug}.md` : `/${lang}.md`;
  const githubPath = pageSlug ? `content/${lang}/${pageSlug}` : `content/${lang}`;

  return (
    <>
      <DocsPage
        className="pt-6 md:pt-6 xl:pt-6 md:px-7 xl:px-10"
        full={false}
        toc={toc}
        tableOfContent={{component: <TableOfContents />}}
        tableOfContentPopover={{component: <TableOfContentsPopover />}}
        breadcrumb={{includeRoot: false, includePage: true}}
        slots={{breadcrumb: DocsBreadcrumb}}
        footer={{
          component: (
            <>
              <Pagination />
              <Footer lang={lang} />
            </>
          ),
        }}
      >
        <header className="relative space-y-2">
          <div className="flex items-center justify-between gap-2">
            <DocsTitle>{frontmatter.title}</DocsTitle>
            <LLMCopyButton markdownUrl={markdownPath} githubUrl={`https://github.com/rixlhq/docs/tree/main/${githubPath}`} />
          </div>
          <DocsDescription>{frontmatter.description}</DocsDescription>
        </header>
        <DocsBody>
          <Suspense fallback={null}>
            <MDX components={getMDXComponents({})} />
          </Suspense>
        </DocsBody>
      </DocsPage>
    </>
  );
}
