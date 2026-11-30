export const SITE_NAME = "Rixl Docs";
const API_NAME = "Rixl API";
const HOME_TITLE = "Rixl Developer Documentation";

export interface ApiOperation {
  method: string;
  path: string;
}

interface PageMetaInput {
  slugs: string[];
  title?: string;
  description?: string;
  operation?: ApiOperation;
}

interface PageMeta {
  /** The document `<title>`, with the site name. */
  title: string;
  /** og:title and twitter:title, without the site name (og:site_name carries it). */
  socialTitle: string;
  description?: string;
}

/**
 * API summaries are RPC names ("GetDashboardStats"), and several routes share
 * one ("ListPosts" has four), so an API page is titled by its readable name and
 * its route. The home page is named for the docs site so search engines don't
 * take it for the Rixl homepage.
 */
export function getPageMeta({slugs, title = "", description, operation}: PageMetaInput): PageMeta {
  if (slugs.join("/") === "home") return {title: HOME_TITLE, socialTitle: HOME_TITLE, description};

  if (operation) {
    const name = humanizeOperationName(title);
    const route = `${operation.method.toUpperCase()} ${operation.path}`;
    const socialTitle = `${name} (${route})`;
    return {
      title: `${socialTitle} - ${API_NAME}`,
      socialTitle,
      description: description || `${name}: ${route} in the Rixl API reference.`,
    };
  }

  return {title: `${title} - ${SITE_NAME}`, socialTitle: title, description};
}

/** "GetDashboardStats" → "Get dashboard stats"; initialisms stay ("GetTOTPStatus" → "Get TOTP status"). */
export function humanizeOperationName(name: string): string {
  const words = name.match(/[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+/g);
  if (!words || words.join("") !== name.replace(/[^A-Za-z0-9]/g, "")) return name;

  return words
    .map((word, index) => {
      if (word.length > 1 && word === word.toUpperCase()) return word;
      return index === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word.toLowerCase();
    })
    .join(" ");
}
