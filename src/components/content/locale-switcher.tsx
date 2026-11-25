"use client";

import { Check, Languages } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { APP_LOCALES, LOCALE_LABELS } from "@/lib/content/step-types";
import { cn } from "@/lib/utils";

interface LocaleSwitcherProps {
  locales: string[];
  value: string;
  /** Textos por traducir de cada idioma (sin el español). */
  gaps: Record<string, number>;
  onChange: (locale: string) => void;
}

/** Idioma que se edita en la misión: el español (original) o la traducción a otro idioma. */
export function LocaleSwitcher({ locales, value, gaps, onChange }: LocaleSwitcherProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="flex items-center gap-1.5 text-[12px] font-semibold text-muted-foreground">
        <Languages className="size-3.5" />
        Idioma
      </span>
      <div role="radiogroup" aria-label="Idioma que se edita" className="flex gap-1 rounded-lg bg-secondary p-1">
        {locales.map((locale) => {
          const active = locale === value;
          const gap = gaps[locale] ?? 0;
          const hidden = !APP_LOCALES.includes(locale);
          const button = (
            <button
              key={locale}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(locale)}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors",
                active ? "bg-card text-brand-dark shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {LOCALE_LABELS[locale] ?? locale}
              {locale === "es" ? (
                <span className="font-normal text-muted-foreground">· original</span>
              ) : gap > 0 ? (
                <span className="rounded-full bg-warning-soft px-1.5 text-[10.5px] text-warning tabular-nums">
                  {gap}
                </span>
              ) : (
                <Check className="size-3 text-success" />
              )}
              {hidden && <span className="font-normal text-muted-foreground">· oculto</span>}
            </button>
          );
          if (locale === "es" || (!hidden && gap === 0)) return button;
          return (
            <Tooltip key={locale}>
              <TooltipTrigger asChild>{button}</TooltipTrigger>
              <TooltipContent>
                {gap > 0 ? `${gap} texto(s) sin traducir o iguales al español. ` : ""}
                {hidden ? "La app no ofrece este idioma por ahora." : ""}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>
    </div>
  );
}
