"use client";

import { Check, Filter, Languages, Loader2, Undo2 } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { suggestTranslationsAction } from "@/app/(dashboard)/admin/content/actions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getIn } from "@/lib/content/content-state";
import { localeName } from "@/lib/content/localized-videos";
import { LOCALE_LABELS } from "@/lib/content/step-types";
import { textStatus, type TextStatus, type TranslatableText } from "@/lib/content/translations";
import { cn } from "@/lib/utils";

/** Máximo de textos por petición de sugerencias (el API admite 200). */
const SUGGEST_CHUNK = 200;

export interface TranslationDraft {
  locale: string;
  texts: TranslatableText[];
  /** Valor actual de cada texto en el idioma (vacío si no tiene). */
  values: Record<string, string>;
  /** Lo guardado, para saber qué cambió y poder deshacerlo. */
  saved: Record<string, string>;
  set: (key: string, value: string) => void;
  restore: (key: string) => void;
  reset: () => void;
  /** Solo los textos que cambiaron respecto a lo guardado. */
  changes: Record<string, string>;
  dirty: boolean;
  /** Errores que impiden guardar (vacíos, demasiado largos). */
  errors: string[];
  /** Textos que se están traduciendo con Google ahora mismo. */
  translating: ReadonlySet<string>;
  suggest: (keys: string[]) => Promise<void>;
}

const fullLabel = (text: TranslatableText) => (text.group ? `${text.group} · ${text.label}` : text.label);

/** Estado del editor de un idioma: valores, cambios, validación y sugerencias de Google. */
export function useTranslationDraft(
  locale: string,
  texts: TranslatableText[],
  content: unknown,
): TranslationDraft {
  const saved = useMemo(() => {
    const values: Record<string, string> = {};
    for (const text of texts) {
      const value = getIn(content, text.path);
      values[text.key] = typeof value === "string" ? value : "";
    }
    return values;
  }, [texts, content]);
  const [values, setValues] = useState<Record<string, string>>(saved);
  const [translating, setTranslating] = useState<ReadonlySet<string>>(new Set());

  const set = useCallback((key: string, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
  }, []);

  const changes = useMemo(() => {
    const result: Record<string, string> = {};
    for (const text of texts) {
      if (values[text.key] !== saved[text.key]) result[text.key] = values[text.key] ?? "";
    }
    return result;
  }, [texts, values, saved]);

  const errors = useMemo(
    () =>
      texts.flatMap((text) => {
        const value = values[text.key] ?? "";
        if (text.key in changes && !value.trim()) return [`${fullLabel(text)}: no puede quedar vacío`];
        if (text.maxLength && value.length > text.maxLength) {
          return [`${fullLabel(text)}: máximo ${text.maxLength} caracteres`];
        }
        return [];
      }),
    [texts, values, changes],
  );

  const suggest = useCallback(
    async (keys: string[]) => {
      const targets = texts.filter((text) => keys.includes(text.key));
      if (targets.length === 0) return;
      setTranslating((current) => new Set([...current, ...targets.map((t) => t.key)]));
      try {
        for (let start = 0; start < targets.length; start += SUGGEST_CHUNK) {
          const chunk = targets.slice(start, start + SUGGEST_CHUNK);
          const result = await suggestTranslationsAction({ locale, texts: chunk.map((t) => t.source) });
          if (!result.ok || !result.data) {
            toast.error("Google no pudo traducir", {
              description: result.ok ? undefined : result.error,
              duration: 10_000,
            });
            return;
          }
          const translated = result.data.texts;
          setValues((current) => {
            const next = { ...current };
            chunk.forEach((text, index) => {
              if (translated[index]?.trim()) next[text.key] = translated[index];
            });
            return next;
          });
        }
      } finally {
        setTranslating((current) => {
          const next = new Set(current);
          for (const text of targets) next.delete(text.key);
          return next;
        });
      }
    },
    [locale, texts],
  );

  return {
    locale,
    texts,
    values,
    saved,
    set,
    restore: (key) => set(key, saved[key] ?? ""),
    reset: () => setValues(saved),
    changes,
    dirty: Object.keys(changes).length > 0,
    errors,
    translating,
    suggest,
  };
}

const STATUS_BADGE: Record<Exclude<TextStatus, "ok">, { label: string; className: string }> = {
  missing: { label: "Sin traducir", className: "bg-destructive-soft text-destructive" },
  same: { label: "Igual que el español", className: "bg-warning-soft text-warning" },
};

/** Textos pendientes con los valores actuales del borrador. */
export function pendingKeys(draft: TranslationDraft): string[] {
  return draft.texts
    .filter((text) => textStatus(text.source, draft.values[text.key]) !== "ok")
    .map((text) => text.key);
}

/**
 * Lista lado a lado (español → idioma) de los textos de un step o de la misión,
 * agrupados como en el formulario del español, con sugerencias de Google por
 * texto o para todo lo que falta.
 */
export function TranslationList({ draft, disabled }: { draft: TranslationDraft; disabled?: boolean }) {
  const [onlyPending, setOnlyPending] = useState(false);
  const pending = pendingKeys(draft);
  // El filtro mira lo guardado: así un texto no desaparece mientras se escribe.
  const savedPending = new Set(
    draft.texts
      .filter((text) => textStatus(text.source, draft.saved[text.key]) !== "ok")
      .map((text) => text.key),
  );
  const visible = onlyPending ? draft.texts.filter((text) => savedPending.has(text.key)) : draft.texts;
  const busy = draft.translating.size > 0;
  const language = localeName(draft.locale);

  const groups: Array<{ group: string | null; items: TranslatableText[] }> = [];
  for (const text of visible) {
    const last = groups[groups.length - 1];
    if (last && last.group === text.group) last.items.push(text);
    else groups.push({ group: text.group, items: [text] });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-3 py-2.5">
        <p className="text-[12.5px]">
          {pending.length > 0 ? (
            <>
              <span className="font-semibold text-warning">{pending.length} por traducir</span>
              <span className="text-muted-foreground"> de {draft.texts.length} textos</span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-semibold text-success">
              <Check className="size-3.5" />
              Los {draft.texts.length} textos están traducidos
            </span>
          )}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {savedPending.size > 0 && (
            <Button
              type="button"
              variant={onlyPending ? "secondary" : "ghost"}
              size="sm"
              aria-pressed={onlyPending}
              onClick={() => setOnlyPending((value) => !value)}
            >
              <Filter />
              Solo lo pendiente
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || busy || pending.length === 0}
            onClick={() => void draft.suggest(pending)}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Languages />}
            Traducir con Google lo pendiente{pending.length > 0 ? ` (${pending.length})` : ""}
          </Button>
        </div>
      </div>

      {visible.length === 0 && (
        <p className="rounded-xl border border-dashed bg-card p-6 text-center text-[12.5px] text-muted-foreground">
          No queda nada pendiente en lo guardado.
        </p>
      )}

      {groups.map(({ group, items }, index) => (
        <section
          key={`${group ?? "root"}-${index}`}
          className={cn("flex flex-col gap-2", group && "rounded-xl border bg-muted/40 p-3")}
        >
          {group && <h4 className="text-[11px] font-bold tracking-wider text-muted-foreground uppercase">{group}</h4>}
          {items.map((text) => (
            <TranslationRow
              key={text.key}
              text={text}
              language={language}
              locale={draft.locale}
              value={draft.values[text.key] ?? ""}
              saved={draft.saved[text.key] ?? ""}
              translating={draft.translating.has(text.key)}
              disabled={disabled}
              onChange={(value) => draft.set(text.key, value)}
              onRestore={() => draft.restore(text.key)}
              onSuggest={() => void draft.suggest([text.key])}
            />
          ))}
        </section>
      ))}
    </div>
  );
}

interface TranslationRowProps {
  text: TranslatableText;
  language: string;
  locale: string;
  value: string;
  saved: string;
  translating: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
  onRestore: () => void;
  onSuggest: () => void;
}

function TranslationRow({
  text,
  language,
  locale,
  value,
  saved,
  translating,
  disabled,
  onChange,
  onRestore,
  onSuggest,
}: TranslationRowProps) {
  const status = textStatus(text.source, value);
  const changed = value !== saved;
  const tooLong = Boolean(text.maxLength && value.length > text.maxLength);
  const rows = Math.min(8, Math.max(1, Math.ceil(Math.max(text.source.length, value.length) / 70)));

  return (
    <div
      className={cn(
        "rounded-lg border bg-card p-3",
        status === "missing" && !changed && "border-destructive/25",
        status === "same" && !changed && "border-warning/30",
      )}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12.5px] font-semibold">{text.label}</span>
        <div className="flex items-center gap-1">
          {changed ? (
            <span className="rounded-full bg-secondary px-2 py-0.5 text-[10.5px] font-semibold text-primary">
              Modificado
            </span>
          ) : (
            status !== "ok" && (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
                  STATUS_BADGE[status].className,
                )}
              >
                {STATUS_BADGE[status].label}
              </span>
            )
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={`Traducir con Google: ${fullLabel(text)}`}
                disabled={disabled || translating}
                onClick={onSuggest}
              >
                {translating ? <Loader2 className="animate-spin" /> : <Languages />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>Traducir con Google (puedes retocarlo antes de guardar)</TooltipContent>
          </Tooltip>
          {changed && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Deshacer: ${fullLabel(text)}`}
                  disabled={disabled}
                  onClick={onRestore}
                >
                  <Undo2 />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Volver a lo guardado</TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>
      <div className="grid gap-2 md:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
            Español · original
          </span>
          <p className="rounded-md bg-muted/60 px-2.5 py-1.5 text-[12.5px] leading-snug break-words whitespace-pre-wrap">
            {text.source}
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex justify-between gap-2 text-[10px] text-muted-foreground">
            <span className="font-bold tracking-wider uppercase">{LOCALE_LABELS[locale] ?? locale}</span>
            {text.maxLength && (
              <span className={cn("tabular-nums", tooLong && "font-semibold text-destructive")}>
                {value.length}/{text.maxLength}
              </span>
            )}
          </div>
          <Textarea
            value={value}
            rows={rows}
            disabled={disabled}
            aria-label={`${fullLabel(text)} en ${language}`}
            aria-invalid={tooLong || (changed && !value.trim()) || undefined}
            placeholder={`Sin traducir: escribe el texto en ${language} o tradúcelo con Google`}
            onChange={(event) => onChange(event.target.value)}
            className="min-h-0 bg-card text-[12.5px]"
            lang={locale}
          />
        </div>
      </div>
    </div>
  );
}
