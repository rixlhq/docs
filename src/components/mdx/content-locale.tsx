"use client";

import {createContext, use, type ReactNode} from "react";

/**
 * The language of the page's content, which differs from the URL language
 * when a translated route falls back to the default language. Page slots
 * render inside `<DocsPage>` without receiving their own props, so they read
 * it from here.
 */
const ContentLocaleContext = createContext<string | undefined>(undefined);

export function ContentLocaleProvider({locale, children}: {locale: string; children: ReactNode}) {
  return <ContentLocaleContext value={locale}>{children}</ContentLocaleContext>;
}

export function useContentLocale(): string | undefined {
  return use(ContentLocaleContext);
}
