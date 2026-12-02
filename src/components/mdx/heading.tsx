"use client";

import {CopyCheckIcon, LinkIcon} from "lucide-react";
import type {ComponentPropsWithoutRef} from "react";
import {useCopyButton} from "fumadocs-ui/utils/use-copy-button";
import {m} from "@/paraglide/messages";
import {getLocale} from "@/paraglide/runtime";
import {cn} from "cn";
import {Button} from "@rixl/ui/button";

type HeadingTag = "h1" | "h2" | "h3" | "h4" | "h5" | "h6";

type HeadingProps = ComponentPropsWithoutRef<HeadingTag> & {
  as?: HeadingTag;
};

/**
 * Local copy of `fumadocs-ui/components/heading` so the anchor-copy button's
 * `aria-label` can be sourced from paraglide (`m.copyAnchorLink`).
 */
export function Heading({as, ...props}: HeadingProps) {
  const As = as ?? "h1";
  const [isChecked, onCopy] = useCopyButton(() => {
    if (!props.id) return;
    const url = new URL(window.location.href);
    url.hash = props.id;
    return navigator.clipboard.writeText(url.href).catch(() => {});
  });

  if (!props.id) return <As {...props} />;

  return (
    <As {...props} className={cn("group/heading flex scroll-m-28 flex-row items-center gap-1", props.className)}>
      <a data-card="" href={`#${props.id}`}>
        {props.children}
      </a>
      <Button
        type="button"
        variant="ghost"
        size="xs"
        shape="square"
        lang={getLocale()}
        aria-label={m.copyAnchorLink()}
        title={isChecked ? m.copiedText() : m.copyText()}
        className="not-prose shrink-0 opacity-0 transition-opacity group-hover/heading:opacity-100 group-focus-within/heading:opacity-100"
        onClick={onCopy}
      >
        {isChecked ? <CopyCheckIcon /> : <LinkIcon />}
      </Button>
    </As>
  );
}
