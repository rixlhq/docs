import {useRouter} from "@tanstack/react-router";
import {defineI18nUI} from "fumadocs-ui/i18n";
import {RootProvider} from "fumadocs-ui/provider/base";
import type {ReactNode} from "react";
import {lazy} from "react";
import {i18n} from "@/lib/i18n.ts";
import {localizePath, stripLanguagePrefix} from "@/lib/locale-path";
import {reloadOnMissingModule} from "@/lib/chunk-recovery";

const SearchDialog = lazy(reloadOnMissingModule(() => import("@/components/search")));

const {provider} = defineI18nUI(i18n, {
  // English is the base locale: fumadocs falls back to the source text,
  // so only the switcher display name is needed here.
  en: {
    displayName: "English",
  },
});

export function Provider({children, lang}: {children: ReactNode; lang?: string}) {
  const router = useRouter();

  return (
    <RootProvider
      theme={{attribute: ["class", "data-theme"]}}
      i18n={{
        ...provider(lang),
        // Move to the same page in the other language via client-side history
        // push so switching languages re-renders without a full page reload.
        onLocaleChange: (locale) => {
          router.history.push(localizePath(locale, stripLanguagePrefix(router.state.location.href)));
        },
      }}
      search={{SearchDialog}}
    >
      {children}
    </RootProvider>
  );
}
