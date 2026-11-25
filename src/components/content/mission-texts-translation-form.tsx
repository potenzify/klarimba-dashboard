"use client";

import { CircleAlert, Info, Loader2, RotateCcw, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useTransition } from "react";
import { toast } from "sonner";
import { updateMissionTranslationAction } from "@/app/(dashboard)/admin/content/actions";
import { Button } from "@/components/ui/button";
import type { ContentMission, MissionTexts } from "@/lib/api/content-schemas";
import { localeName } from "@/lib/content/localized-videos";
import { missionTexts } from "@/lib/content/translations";
import { TranslationList, useTranslationDraft, type TranslationDraft } from "./translation-fields";

/**
 * Lo que se manda al API: los textos del idioma completos. Uno que el idioma no
 * tenía y no se tocó viaja con el español (igual que hace el API con los steps),
 * y lo que en español está vacío va vacío.
 */
function localeTexts(draft: TranslationDraft): MissionTexts {
  const value = (key: string) => {
    const text = draft.texts.find((t) => t.key === key);
    if (!text) return "";
    const current = draft.values[key] ?? "";
    return current.trim() || key in draft.changes ? current : text.source;
  };
  const band = (key: "low" | "medium" | "high") => ({
    mainText: value(`${key}.mainText`),
    subText: value(`${key}.subText`),
  });
  return {
    name: value("name"),
    loadingText: value("loadingText"),
    low: band("low"),
    medium: band("medium"),
    high: band("high"),
  };
}

interface MissionTextsTranslationFormProps {
  mission: ContentMission;
  locale: string;
  onDirtyChange: (dirty: boolean) => void;
  onEditSpanish: () => void;
}

/** Nombre, mood y celebratorias de la misión en un idioma, corregidos a mano (sin Google). */
export function MissionTextsTranslationForm({
  mission,
  locale,
  onDirtyChange,
  onEditSpanish,
}: MissionTextsTranslationFormProps) {
  const router = useRouter();
  const es = mission.texts.translations.es;
  const texts = useMemo(() => missionTexts(es), [es]);
  const draft = useTranslationDraft(locale, texts, mission.texts.translations[locale]);
  const [saving, start] = useTransition();
  const language = localeName(locale);

  useEffect(() => onDirtyChange(draft.dirty), [draft.dirty, onDirtyChange]);

  function save() {
    if (draft.errors.length) {
      toast.error("Revisa los textos", { description: draft.errors.slice(0, 4).join(" · ") });
      return;
    }
    start(async () => {
      const result = await updateMissionTranslationAction({
        missionId: mission.id,
        locale,
        texts: localeTexts(draft),
        version: mission.texts.version,
      });
      if (result.ok) {
        toast.success(`Textos de la misión guardados en ${language}`, {
          description: "Solo cambió este idioma: el español y los demás siguen igual.",
        });
        router.refresh();
      } else {
        toast.error("No se guardó", { description: result.error, duration: 10_000 });
      }
    });
  }

  if (!es) {
    return (
      <p className="rounded-xl border border-dashed bg-card p-6 text-center text-[12.5px] text-muted-foreground">
        La misión no tiene textos en español: escríbelos primero en español.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-secondary bg-secondary/60 px-3 py-2.5 text-[12.5px] text-secondary-foreground">
        <p className="flex items-start gap-2">
          <Info className="mt-0.5 size-4 shrink-0" />
          <span>
            Nombre, mood y pantalla celebratoria en {language}. Se guardan tal cual, sin Google; el
            español no cambia.
          </span>
        </p>
        <Button variant="ghost" size="sm" onClick={onEditSpanish}>
          Editar en español
        </Button>
      </div>

      <TranslationList draft={draft} disabled={saving} />

      {draft.errors.length > 0 && (
        <div className="flex gap-2.5 rounded-xl border border-destructive/20 bg-destructive-soft p-3 text-[12.5px] text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          <ul className="list-disc pl-4">
            {draft.errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 rounded-xl border bg-card p-3">
        <Button variant="outline" size="sm" disabled={!draft.dirty || saving} onClick={draft.reset}>
          <RotateCcw />
          Descartar
        </Button>
        <Button size="sm" disabled={!draft.dirty || saving} onClick={save}>
          {saving ? <Loader2 className="animate-spin" /> : <Save />}
          Guardar textos en {language}
        </Button>
      </div>
    </div>
  );
}
