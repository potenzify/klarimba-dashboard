"use client";

import { Languages, PencilLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ContentStep } from "@/lib/api/content-schemas";
import { getIn, textLeaves } from "@/lib/content/content-state";
import { LOCALE_LABELS, sortLocales } from "@/lib/content/step-types";
import { stepGaps, stepTexts, textStatus } from "@/lib/content/translations";
import { cn } from "@/lib/utils";

/**
 * Vista de los otros idiomas de un step desde el editor del español, con lo
 * que falta por traducir y un acceso a su editor (corrección a mano).
 */
export function TranslationsPreview({
  step,
  locales,
  onEdit,
}: {
  step: ContentStep;
  locales: string[];
  onEdit: (locale: string) => void;
}) {
  const others = sortLocales(locales).filter((locale) => locale !== "es");
  const editable = step.textPaths !== undefined;
  // Con un API anterior (sin `textPaths`) se listan todas las hojas de texto, como antes.
  const texts = editable
    ? stepTexts(step)
    : textLeaves(step.translations.es).map((leaf) => ({
        key: leaf.path,
        path: leaf.path.split(/[.[\]]+/).filter(Boolean).map((part) => (/^\d+$/.test(part) ? Number(part) - 1 : part)),
        source: leaf.text,
        group: null,
        label: leaf.path,
      }));
  const totalGaps = others.reduce((sum, locale) => sum + (stepGaps(step, locale) ?? 0), 0);

  return (
    <details className="group rounded-xl border bg-card">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 px-4 py-3 text-[12.5px] font-semibold select-none">
        <Languages className="size-4 text-muted-foreground" />
        Ver los otros idiomas
        <span className="font-normal text-muted-foreground">
          · {editable ? "se corrigen a mano con el selector de idioma de arriba" : "se retraducen desde el español al guardar"}
        </span>
        {totalGaps > 0 && (
          <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[11px] text-warning">
            {totalGaps} por traducir
          </span>
        )}
      </summary>
      <div className="grid gap-4 border-t px-4 py-3 md:grid-cols-2">
        {others.map((locale) => {
          const content = step.translations[locale];
          return (
            <div key={locale} className="min-w-0">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h4 className="text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
                  {LOCALE_LABELS[locale] ?? locale}
                </h4>
                {editable && texts.length > 0 && (
                  <Button variant="ghost" size="xs" onClick={() => onEdit(locale)}>
                    <PencilLine />
                    Corregir {(LOCALE_LABELS[locale] ?? locale).toLowerCase()}
                  </Button>
                )}
              </div>
              {content === undefined ? (
                <p className="text-[12px] text-muted-foreground italic">
                  Aún no existe: la app muestra el español. Se generará al guardar o al corregirlo.
                </p>
              ) : texts.length === 0 ? (
                <p className="text-[12px] text-muted-foreground italic">Sin textos.</p>
              ) : (
                <dl className="flex flex-col gap-1.5">
                  {texts.map((text) => {
                    const value = getIn(content, text.path);
                    const status = textStatus(text.source, value);
                    return (
                      <div key={text.key} className="min-w-0">
                        <dt className="text-[10.5px] text-muted-foreground">
                          {text.group ? `${text.group} · ${text.label}` : text.label}
                        </dt>
                        <dd
                          className={cn(
                            "text-[12.5px] leading-snug break-words",
                            status === "missing" && "text-destructive italic",
                            status === "same" && "text-warning",
                          )}
                        >
                          {status === "missing" ? "Sin traducir" : String(value)}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              )}
            </div>
          );
        })}
      </div>
    </details>
  );
}
