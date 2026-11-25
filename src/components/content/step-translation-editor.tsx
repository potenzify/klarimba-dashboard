"use client";

import { CircleAlert, Info, Loader2, RotateCcw, Save, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { updateStepTranslationAction } from "@/app/(dashboard)/admin/content/actions";
import { Button } from "@/components/ui/button";
import type { ContentFile, ContentStep, LocaleMediaInput } from "@/lib/api/content-schemas";
import { sameContent } from "@/lib/content/content-state";
import {
  localeName,
  savedLocalizedVideos,
  validateLocalizedVideos,
  type LocalizedVideo,
} from "@/lib/content/localized-videos";
import { STEP_TYPE_META, VIDEO_LOCALES } from "@/lib/content/step-types";
import { stepTexts } from "@/lib/content/translations";
import { cn } from "@/lib/utils";
import { LocalizedVideoFields } from "./localized-video-fields";
import { pendingKeys, TranslationList, useTranslationDraft } from "./translation-fields";

interface StepTranslationEditorProps {
  step: ContentStep;
  locale: string;
  files: Record<string, ContentFile>;
  registerFile: (file: ContentFile) => void;
  onDirtyChange: (dirty: boolean) => void;
  onEditSpanish: () => void;
}

/**
 * Corrección a mano de los textos de un step en un idioma: el español a la
 * izquierda y el texto del idioma a la derecha. La estructura (opciones,
 * puntajes, imágenes, orden) solo se edita en español; aquí se guardan los
 * textos de ese idioma, sin Google y sin tocar los demás.
 */
export function StepTranslationEditor({
  step,
  locale,
  files,
  registerFile,
  onDirtyChange,
  onEditSpanish,
}: StepTranslationEditorProps) {
  const router = useRouter();
  const texts = useMemo(() => stepTexts(step), [step]);
  const draft = useTranslationDraft(locale, texts, step.translations[locale]);
  const language = localeName(locale);

  const videoLocales = useMemo(
    () => (step.stepType === "mindful_media" && VIDEO_LOCALES.includes(locale) ? [locale] : []),
    [step.stepType, locale],
  );
  const savedVideo = useMemo(
    () => savedLocalizedVideos(step.translations, videoLocales)[locale],
    [step.translations, videoLocales, locale],
  );
  const [video, setVideo] = useState<LocalizedVideo | undefined>(savedVideo);
  const videoChanged = !sameContent(savedVideo, video);
  const [saving, startSave] = useTransition();

  const dirty = draft.dirty || videoChanged;
  const errors = [...draft.errors, ...validateLocalizedVideos(video ? { [locale]: video } : {})];
  const pending = pendingKeys(draft).length;
  const meta = STEP_TYPE_META[step.stepType];

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  function save() {
    if (errors.length) {
      toast.error("Revisa los textos", { description: errors.slice(0, 4).join(" · ") });
      return;
    }
    const media: LocaleMediaInput | undefined = videoChanged
      ? video
        ? { mediaId: video.mediaId, ...(video.durationSec !== undefined ? { durationSec: video.durationSec } : {}) }
        : { mediaId: null }
      : undefined;
    startSave(async () => {
      const result = await updateStepTranslationAction({
        stepId: step.id,
        locale,
        texts: draft.changes,
        ...(media ? { media } : {}),
        version: step.version,
      });
      if (result.ok) {
        toast.success(`Step ${step.order} guardado en ${language}`, {
          description: "Solo cambió este idioma: el español y los demás siguen igual.",
        });
        router.refresh();
      } else {
        toast.error("No se guardó", { description: result.error, duration: 10_000 });
      }
    });
  }

  function discard() {
    draft.reset();
    setVideo(savedVideo);
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border bg-card p-4">
        <div className="min-w-0">
          <p className="text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
            Step {step.order} · {language}
          </p>
          <h2 className="text-[17px] font-bold tracking-tight">{meta?.label ?? step.stepType}</h2>
          <p className="text-[12.5px] text-muted-foreground">{meta?.description}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11.5px]">
            <code className="rounded bg-muted px-1.5 py-0.5 text-[11px]">{step.stepType}</code>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold",
                step.responsesCount > 0 ? "bg-warning-soft text-warning" : "bg-muted text-muted-foreground",
              )}
            >
              <Users className="size-3" />
              {step.responsesCount} respuesta(s)
            </span>
            {pending > 0 && (
              <span className="rounded-full bg-warning-soft px-2 py-0.5 font-semibold text-warning">
                {pending} por traducir
              </span>
            )}
            {dirty && (
              <span className="rounded-full bg-secondary px-2 py-0.5 font-semibold text-primary">
                Cambios sin guardar
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={discard} disabled={!dirty || saving}>
            <RotateCcw />
            Descartar
          </Button>
          <Button size="sm" onClick={save} disabled={!dirty || saving || !step.textPaths}>
            {saving ? <Loader2 className="animate-spin" /> : <Save />}
            Guardar {language}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-secondary bg-secondary/60 px-3 py-2.5 text-[12.5px] text-secondary-foreground">
        <p className="flex items-start gap-2">
          <Info className="mt-0.5 size-4 shrink-0" />
          <span>
            Aquí solo cambian los textos en {language}, sin Google. Opciones, puntajes, imágenes y orden
            se editan en español. Si luego corriges un texto en español, se vuelve a traducir salvo que
            guardes «conservando las traducciones».
          </span>
        </p>
        <Button variant="ghost" size="sm" onClick={onEditSpanish}>
          Editar en español
        </Button>
      </div>

      {!step.textPaths ? (
        <p className="rounded-xl border border-dashed bg-card p-6 text-center text-[12.5px] text-muted-foreground">
          El API conectado todavía no permite editar idiomas. Despliega la versión nueva del API.
        </p>
      ) : texts.length === 0 ? (
        <p className="rounded-xl border border-dashed bg-card p-6 text-center text-[12.5px] text-muted-foreground">
          Este step no tiene textos que traducir{step.translations.es ? "" : " (falta el español)"}.
        </p>
      ) : (
        <TranslationList draft={draft} disabled={saving} />
      )}

      <LocalizedVideoFields
        locales={videoLocales}
        videos={video ? { [locale]: video } : {}}
        files={files}
        registerFile={registerFile}
        onChange={(_, next) => setVideo(next ?? undefined)}
      />

      {errors.length > 0 && (
        <div className="flex gap-2.5 rounded-xl border border-destructive/20 bg-destructive-soft p-3 text-[12.5px] text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-semibold">Falta completar antes de guardar:</p>
            <ul className="mt-1 list-disc pl-4">
              {errors.slice(0, 8).map((error) => (
                <li key={error}>{error}</li>
              ))}
              {errors.length > 8 && <li>…y {errors.length - 8} más</li>}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
