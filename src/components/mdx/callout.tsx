import type {LucideIcon} from "lucide-react";
import {AlertCircle, AlertTriangle, CheckCircle, Info} from "lucide-react";
import type {ReactNode} from "react";
import {Banner, BannerDescription, BannerTitle} from "@rixl/ui/banner";
import {cn} from "cn";

/**
 * Callout types supported by the component
 */
type CalloutType = "tip" | "info" | "warning" | "warn" | "error";

/**
 * Props for the Callout component
 */
interface CalloutProps {
  type?: CalloutType;
  title?: ReactNode;
  children: ReactNode;
}

const CALLOUT_ICON: Record<CalloutType, LucideIcon> = {
  tip: CheckCircle,
  info: Info,
  warning: AlertTriangle,
  warn: AlertTriangle,
  error: AlertCircle,
};

const CALLOUT_VARIANT = {
  tip: "success",
  info: "default",
  warning: "warning",
  warn: "warning",
  error: "destructive",
} as const;

/**
 * Callout - Theme-aware alert with semantic colors and accessibility.
 * Composes the `@rixl/ui` Alert primitives; MDX-compatible.
 */
export function Callout({type = "info", title, children}: CalloutProps) {
  const IconComponent = CALLOUT_ICON[type] ?? CALLOUT_ICON.info;
  const variant = CALLOUT_VARIANT[type] ?? CALLOUT_VARIANT.info;

  return (
    // @rixl/ui 0.12 mixes the icon toward the light-mode flare colour, which
    // drops the warning icon below the 3:1 non-text contrast floor. Keep the
    // icon on the banner's status text colour, like the title.
    <Banner variant={variant} className={cn("not-prose my-6 [&>svg]:text-current")}>
      <IconComponent aria-hidden="true" />
      {title ? <BannerTitle>{title}</BannerTitle> : null}
      <BannerDescription
        className={cn(
          "[&>p]:mb-2 [&>p:last-child]:mb-0",
          "[&>*:first-child]:mt-0 [&>*:last-child]:mb-0",
          "[&_strong]:font-semibold [&_code]:font-mono [&_code]:text-xs",
          "[&_a]:underline [&_a]:underline-offset-2"
        )}
      >
        {children}
      </BannerDescription>
    </Banner>
  );
}
