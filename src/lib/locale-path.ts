import {i18n} from "./i18n.ts";

/** English, the default language, has no prefix; every other language lives under `/<lang>`. */
export function localizePath(lang: string, pagePath: string) {
  if (lang === i18n.defaultLanguage) return pagePath;
  return pagePath === "/" ? `/${lang}` : `/${lang}${pagePath}`;
}

export function docsPagePath(lang: string, slugs: string[]) {
  return localizePath(lang, `/${slugs.join("/")}`);
}

/** A configured language other than the default: the only valid first segment of a prefixed URL. */
export function isTranslationLanguage(lang: string | undefined) {
  return lang !== i18n.defaultLanguage && (i18n.languages as readonly (string | undefined)[]).includes(lang);
}

/** The language of a route whose `{-$lang}` segment is absent for English. */
export function routeLanguage(lang: string | undefined) {
  return lang ?? i18n.defaultLanguage;
}

/** The English path of a page URL: the URL itself, or without its translation prefix. */
export function stripLanguagePrefix(href: string) {
  const match = /^\/([^/?#]+)(.*)$/u.exec(href);
  if (!match || !isTranslationLanguage(match[1])) return href;
  const rest = match[2] ?? "";
  return rest.startsWith("/") ? rest : `/${rest}`;
}

/** The language a page URL is in: its translation prefix, or English. */
export function pathLanguage(pathname: string) {
  const [, first] = pathname.split("/");
  return isTranslationLanguage(first) && first ? first : i18n.defaultLanguage;
}
