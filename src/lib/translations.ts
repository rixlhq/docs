interface LocalizedPage {
  path: string;
  slugs: string[];
  locale?: string;
}

interface LocalizedSource<Page extends LocalizedPage> {
  getPage(slugs: string[], language?: string): Page | undefined;
  getPages(language?: string): Page[];
}

/**
 * Fumadocs fills a language's missing pages with the fallback language's file,
 * under the language's URL and `locale`; only the file path gives them away.
 */
export function getContentLanguage<Page extends LocalizedPage>(source: LocalizedSource<Page>, page: Page, fallbackLanguage: string) {
  const locale = page.locale ?? fallbackLanguage;
  if (locale === fallbackLanguage) return locale;
  return source.getPage(page.slugs, fallbackLanguage)?.path === page.path ? fallbackLanguage : locale;
}

/** The pages `lang` has its own content for, leaving out those the fallback language fills in. */
export function listTranslatedPages<Page extends LocalizedPage>(
  source: LocalizedSource<Page>,
  {lang, fallbackLanguage}: {lang: string; fallbackLanguage: string}
): Page[] {
  return source.getPages(lang).filter((page) => getContentLanguage(source, page, fallbackLanguage) === lang);
}
