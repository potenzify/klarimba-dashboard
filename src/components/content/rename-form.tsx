"use client";

import { Languages, Loader2, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  renameContentAction,
  renameContentTranslationAction,
  suggestTranslationsAction,
} from "@/app/(dashboard)/admin/content/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { TranslationMode } from "@/lib/api/content-schemas";
import { localeName } from "@/lib/content/localized-videos";
import { APP_LOCALES, LOCALE_LABELS, sortLocales } from "@/lib/content/step-types";
import { textStatus } from "@/lib/content/translations";
import { cn } from "@/lib/utils";
import { SpanishSaveButton } from "./spanish-save-button";
import { saveWithTranslation } from "./translation-feedback";

interface RenameFormProps {
  owner: "worlds" | "maps";
  id: string;
  version: string;
  /** Idiomas que se ofrecen aunque aún no tengan nombre (por defecto, los de la app). */
  locales?: readonly string[];
  translations: Record<string, { name: string }>;
}

/**
 * Nombre de un mundo o mapa: en español (en/it se retraducen al guardar, o se
 * conservan) y, debajo, el de cada idioma, que se corrige a mano sin Google.
 */
export function RenameForm({ owner, id, version, locales, translations }: RenameFormProps) {
  const router = useRouter();
  const initial = translations.es?.name ?? "";
  const [name, setName] = useState(initial);
  const [pending, start] = useTransition();
  const dirty = name.trim() !== initial;
  const others = sortLocales(
    [...new Set([...(locales ?? APP_LOCALES), ...Object.keys(translations)])].filter(
      (locale) => locale !== "es",
    ),
  );

  function save(mode: TranslationMode) {
    start(async () => {
      await saveWithTranslation(
        (translation) => renameContentAction({ owner, id, name, version, translation }),
        { success: "Nombre guardado", onSaved: () => router.refresh() },
        mode,
      );
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-64 flex-1 flex-col gap-1.5">
          <Label htmlFor={`${id}-name`} className="text-[12.5px] font-semibold">
            Nombre (español)
          </Label>
          <Input
            id={`${id}-name`}
            value={name}
            maxLength={100}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <SpanishSaveButton
          label="Guardar"
          saving={pending}
          disabled={!dirty || !name.trim()}
          editedTexts={dirty && initial && others.some((l) => translations[l]) ? 1 : 0}
          onSave={save}
        />
      </div>
      {others.length > 0 && (
        <div className="flex flex-col gap-2 border-t pt-3">
          <p className="flex items-center gap-1.5 text-[12px] font-semibold text-muted-foreground">
            <Languages className="size-3.5" />
            En otros idiomas
            <span className="font-normal">· se corrigen a mano, sin Google</span>
          </p>
          {others.map((locale) => (
            <LocaleNameField
              key={locale}
              owner={owner}
              id={id}
              version={version}
              locale={locale}
              source={initial}
              saved={translations[locale]?.name ?? ""}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function LocaleNameField({
  owner,
  id,
  version,
  locale,
  source,
  saved,
}: {
  owner: "worlds" | "maps";
  id: string;
  version: string;
  locale: string;
  source: string;
  saved: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(saved);
  const [saving, startSave] = useTransition();
  const [suggesting, startSuggest] = useTransition();
  const status = textStatus(source, saved);
  const dirty = value.trim() !== saved;
  const language = localeName(locale);

  function save() {
    startSave(async () => {
      const result = await renameContentTranslationAction({ owner, id, locale, name: value, version });
      if (result.ok) {
        toast.success(`Nombre guardado en ${language}`);
        router.refresh();
      } else {
        toast.error("No se guardó", { description: result.error, duration: 10_000 });
      }
    });
  }

  function suggest() {
    startSuggest(async () => {
      const result = await suggestTranslationsAction({ locale, texts: [source] });
      if (result.ok && result.data?.texts[0]) setValue(result.data.texts[0]);
      else toast.error("Google no pudo traducir", { description: result.ok ? undefined : result.error });
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Label
        htmlFor={`${id}-${locale}`}
        className="flex w-24 flex-col items-start gap-0 text-[12.5px] font-semibold"
      >
        {LOCALE_LABELS[locale] ?? locale}
        {!APP_LOCALES.includes(locale) && (
          <span className="text-[10.5px] font-normal text-muted-foreground">oculto en la app</span>
        )}
      </Label>
      <Input
        id={`${id}-${locale}`}
        value={value}
        maxLength={100}
        lang={locale}
        placeholder={`Sin traducir: nombre en ${language}`}
        onChange={(event) => setValue(event.target.value)}
        className={cn(
          "min-w-52 flex-1",
          !dirty && status === "missing" && "border-destructive/40",
          !dirty && status === "same" && "border-warning/50",
        )}
      />
      {!dirty && status !== "ok" && (
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
            status === "missing" ? "bg-destructive-soft text-destructive" : "bg-warning-soft text-warning",
          )}
        >
          {status === "missing" ? "Sin traducir" : "Igual que el español"}
        </span>
      )}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={suggesting || saving || !source.trim()}
        onClick={suggest}
      >
        {suggesting ? <Loader2 className="animate-spin" /> : <Languages />}
        Google
      </Button>
      <Button type="button" size="sm" variant="outline" disabled={!dirty || !value.trim() || saving} onClick={save}>
        {saving ? <Loader2 className="animate-spin" /> : <Save />}
        Guardar
      </Button>
    </div>
  );
}
