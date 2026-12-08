import { Link } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import type { ComponentType } from "react";
import { useTranslation } from "react-i18next";
import type { ServiceStatus } from "@/api/types";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip } from "@/components/ui/tooltip";
import { type Language, setLanguage } from "@/i18n";
import { cn, serviceColor } from "@/lib/utils";
import { type Density, useDensity } from "@/theme/density";
import { useTheme } from "@/theme/ThemeProvider";
import type { ThemeChoice } from "@/theme/theme";

export type RailItem = {
  id: string;
  label: string;
  href: string;
  color?: string;
  status?: ServiceStatus;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
};

const DOT: Record<ServiceStatus, string> = {
  starting: "bg-text-muted",
  ready: "bg-success",
  degraded: "bg-warning",
  failed: "bg-danger",
  stopped: "bg-border-strong",
};

/** The left rail: Overview first, then one icon per service, and the display settings at the bottom. */
export function ServiceRail({ items, current }: { items: RailItem[]; current: string }) {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t("nav.services")}
      className="flex h-full w-14 flex-col items-center gap-1 border-r bg-surface py-3"
    >
      {items.map((item) => {
        const active = item.id === current;
        const name = item.status ? `${item.label}, ${t(`status.${item.status}`)}` : item.label;
        return (
          <Tooltip key={item.id} label={name}>
            <Link
              to={item.href}
              aria-label={name}
              aria-current={active ? "page" : undefined}
              style={serviceColor(item.color)}
              activeOptions={{ exact: true }}
              className={cn(
                "relative flex size-10 items-center justify-center rounded-md text-text-muted hover:bg-surface-muted hover:text-text",
                active &&
                  "bg-surface-muted text-text before:absolute before:top-2 before:bottom-2 before:-left-2 before:w-0.75 before:rounded-full before:bg-service",
              )}
            >
              <item.icon aria-hidden className="size-5" />
              {item.status && (
                <span
                  className={cn(
                    "absolute right-1.5 bottom-1.5 size-2 rounded-full ring-2 ring-surface",
                    DOT[item.status],
                  )}
                />
              )}
            </Link>
          </Tooltip>
        );
      })}
      <div className="mt-auto">
        <SettingsMenu />
      </div>
    </nav>
  );
}

function SettingsMenu() {
  const { t, i18n } = useTranslation();
  const { choice, setChoice } = useTheme();
  const [density, setDensity] = useDensity();
  return (
    <DropdownMenu>
      <Tooltip label={t("nav.settings")}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={t("nav.settings")}>
            <Settings aria-hidden />
          </Button>
        </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent side="right" align="end">
        <DropdownMenuLabel>{t("settings.theme")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={choice} onValueChange={(value) => setChoice(value as ThemeChoice)}>
          <DropdownMenuRadioItem value="system">{t("settings.themeSystem")}</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="light">{t("settings.themeLight")}</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">{t("settings.themeDark")}</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{t("settings.language")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={i18n.language}
          onValueChange={(value) => setLanguage(value as Language)}
        >
          <DropdownMenuRadioItem value="en">English</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="pt-BR">Português (Brasil)</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{t("settings.density")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={density} onValueChange={(value) => setDensity(value as Density)}>
          <DropdownMenuRadioItem value="comfortable">
            {t("settings.densityComfortable")}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="compact">{t("settings.densityCompact")}</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
