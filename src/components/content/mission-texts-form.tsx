"use client";

import { Languages, PencilLine, RotateCcw, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { updateMissionTextsAction } from "@/app/(dashboard)/admin/content/actions";
import { Button } from "@/components/ui/button";
import type { ContentMission, MissionTexts, TranslationMode } from "@/lib/api/content-schemas";
import { sameContent } from "@/lib/content/content-state";
import { LOCALE_LABELS, sortLocales } from "@/lib/content/step-types";
import { countGaps, editedSourceKeys, missionTexts } from "@/lib/content/translations";
import { FormSection, TextField } from "./fields";
import { SpanishSaveButton } from "./spanish-save-button";
import { saveWithTranslation } from "./translation-feedback";

/** Rutas de los textos de la misión (las de `MISSION_TRANSLATABLE_PATHS` del API). */
const MISSION_TEXT_PATHS = [
  "name",
  "loadingText",
  "low.mainText",
  "low.subText",
  "medium.mainText",
  "medium.subText",
  "high.mainText",
  "high.subText",
];

const BANDS = [
  { key: "low", label: "Resultado bajo" },
  { key: "medium", label: "Resultado medio" },
  { key: "high", label: "Resultado alto" },
] as const;

const EMPTY: MissionTexts = {
  name: "",
  loadingText: "",
  low: { mainText: "", subText: "" },
  medium: { mainText: "", subText: "" },
  high: { mainText: "", subText: "" },
};

interface MissionTextsFormProps {
  mission: ContentMission;
  onDirtyChange: (dirty: boolean) => void;
  /** Cambia a la corrección a mano de otro idioma. */
  onEditLocale: (locale: string) => void;
}

/** Nombre, mood y pantallas celebratorias de la misión en español (`MissionTranslationData`). */
export function MissionTextsForm({ mission, onDirtyChange, onEditLocale }: MissionTextsFormProps) {
  const router = useRouter();
  const initial = mission.texts.translations.es ?? EMPTY;
  const [texts, setTexts] = useState<MissionTexts>(initial);
  const [saving, start] = useTransition();
  const dirty = !sameContent(texts, initial);
  const catalog = mission.format.catalogCelebration;
  const edited = useMemo(
    () => (mission.texts.translations.es ? editedSourceKeys(MISSION_TEXT_PATHS, initial, texts) : []),
    [mission.texts.translations.es, initial, texts],
  );
  const others = sortLocales(mission.locales).filter((locale) => locale !== "es");
  const sources = missionTexts(mission.texts.translations.es);

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const setBand = (band: (typeof BANDS)[number]["key"], field: "mainText" | "subText", value: string) =>
    setTexts((current) => ({ ...current, [band]: { ...current[band], [field]: value } }));

  function save(mode: TranslationMode) {
    start(async () => {
      await saveWithTranslation(
        (translation) =>
          updateMissionTextsAction({
            missionId: mission.id,
            texts,
            version: mission.texts.version,
            translation,
          }),
        { success: "Textos de la misión guardados", onSaved: () => router.refresh() },
        mode,
      );
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <FormSection title="Misión" description="Nombre (máx. 100 caracteres) y mood de la pantalla de carga.">
        <TextField
          label="Nombre"
          maxLength={100}
          value={texts.name}
          onChange={(name) => setTexts((t) => ({ ...t, name }))}
        />
        <TextField
          label="Mood (pantalla de carga)"
          value={texts.loadingText}
          onChange={(loadingText) => setTexts((t) => ({ ...t, loadingText }))}
          hint="F1 y F3 no tienen pantalla de carga (puede ir vacío). Los moods del catálogo se traducen con su versión cuidada."
        />
      </FormSection>

      <FormSection
        title="Pantalla celebratoria"
        description={
          mission.format.fixedCelebration
            ? `En ${mission.format.code} es fija por formato (catálogo CE_${mission.format.code}): los tres niveles llevan el mismo texto.`
            : "Varía según el resultado (bajo / medio / alto) de la misión."
        }
        actions={
          catalog && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setTexts((t) => ({
                  ...t,
                  low: { mainText: catalog.title, subText: catalog.description },
                  medium: { mainText: catalog.title, subText: catalog.description },
                  high: { mainText: catalog.title, subText: catalog.description },
                }))
              }
            >
              <Sparkles />
              Usar la del catálogo
            </Button>
          )
        }
      >
        <div className="grid gap-3 lg:grid-cols-3">
          {BANDS.map((band) => (
            <div key={band.key} className="flex flex-col gap-3 rounded-lg border bg-card p-3">
              <span className="text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
                {band.label}
              </span>
              <TextField
                label="Título"
                value={texts[band.key].mainText}
                onChange={(v) => setBand(band.key, "mainText", v)}
              />
              <TextField
                label="Descripción"
                multiline
                rows={3}
                value={texts[band.key].subText}
                onChange={(v) => setBand(band.key, "subText", v)}
              />
            </div>
          ))}
        </div>
      </FormSection>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-muted-foreground">
          <Languages className="size-3.5" />
          {others.map((locale) => {
            const value = mission.texts.translations[locale];
            const gaps = countGaps(sources, value);
            return (
              <span key={locale} className="inline-flex flex-wrap items-center gap-1.5">
                <span className="font-semibold">{LOCALE_LABELS[locale] ?? locale}:</span>
                {value ? value.name : <span className="italic">sin traducir</span>}
                {gaps > 0 && (
                  <span className="rounded-full bg-warning-soft px-1.5 text-[10.5px] font-semibold text-warning">
                    {gaps} por traducir
                  </span>
                )}
                <Button variant="ghost" size="xs" onClick={() => onEditLocale(locale)}>
                  <PencilLine />
                  Corregir
                </Button>
              </span>
            );
          })}
          {edited.length > 0 && (
            <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-semibold text-warning">
              {edited.length} texto(s) se retraducirán al guardar
            </span>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={!dirty || saving} onClick={() => setTexts(initial)}>
            <RotateCcw />
            Descartar
          </Button>
          <SpanishSaveButton
            label="Guardar textos"
            saving={saving}
            disabled={!dirty || !texts.name.trim()}
            editedTexts={edited.length}
            onSave={save}
          />
        </div>
      </div>
    </div>
  );
}
