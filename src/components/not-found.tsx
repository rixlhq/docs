"use client";

import {ChevronLeftIcon, HomeIcon} from "lucide-react";
import {Link, useParams, useRouter} from "@tanstack/react-router";
import {m} from "@/paraglide/messages";
import {buttonVariants, Button} from "@rixl/ui/button";
import {cn} from "cn";
import {isTranslationLanguage} from "@/lib/locale-path";

export function NotFound() {
  const router = useRouter();
  const {lang} = useParams({strict: false});

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-16 min-h-[40rem]">
      <div className="text-center max-w-2xl mx-auto space-y-4">
        <h1 className="text-6xl font-bold">404</h1>
        <h2 className="text-2xl font-semibold">{m.pageNotFound()}</h2>
        <p className="text-lg max-w-lg mx-auto leading-relaxed text-fd-muted-foreground">{m.pageNotFoundDesc()}</p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
          <Link
            to="/{-$lang}"
            params={{lang: isTranslationLanguage(lang) ? lang : undefined}}
            className={cn(buttonVariants({variant: "primary"}))}
          >
            <HomeIcon />
            {m.returnHome()}
          </Link>

          <Button type="button" variant="outline" onClick={() => router.history.back()}>
            <ChevronLeftIcon />
            {m.goBack()}
          </Button>
        </div>
      </div>
    </div>
  );
}
