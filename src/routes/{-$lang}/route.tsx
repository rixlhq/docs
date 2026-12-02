import {createFileRoute} from "@tanstack/react-router";
import {isTranslationLanguage} from "@/lib/locale-path";

// English pages have no language segment; a first segment that is not a
// translation language belongs to the English page path instead.
export const Route = createFileRoute("/{-$lang}")({
  params: {
    parse: ({lang}) => (lang === undefined || isTranslationLanguage(lang) ? {lang} : false),
  },
});
