import type { LocalizedMediaInput, StepContent } from "@/lib/api/content-schemas";
import { sameContent } from "./content-state";
import { LOCALE_LABELS } from "./step-types";

/** Video propio de un idioma en un step de video. */
export interface LocalizedVideo {
  mediaId: string;
  durationSec?: number;
}

/** Videos propios por idioma. Un idioma sin entrada usa el del español. */
export type LocalizedVideos = Record<string, LocalizedVideo>;

/** Nombre del idioma para usarlo dentro de una frase («italiano»). */
export function localeName(locale: string): string {
  return (LOCALE_LABELS[locale] ?? locale).toLowerCase();
}

/** Videos propios de un step guardado: los de los idiomas cuyo archivo no es el del español. */
export function savedLocalizedVideos(
  translations: Record<string, StepContent | undefined> | undefined,
  locales: readonly string[],
): LocalizedVideos {
  const videos: LocalizedVideos = {};
  for (const locale of locales) {
    const content = translations?.[locale];
    if (typeof content?.mediaId !== "string" || content.mediaId === translations?.es?.mediaId) continue;
    videos[locale] = {
      mediaId: content.mediaId,
      ...(typeof content.durationSec === "number" ? { durationSec: content.durationSec } : {}),
    };
  }
  return videos;
}

/** Lo que hay que mandar al API: solo los idiomas que cambiaron respecto a lo guardado. */
export function localizedMediaChanges(
  saved: LocalizedVideos,
  current: LocalizedVideos,
  locales: readonly string[],
): LocalizedMediaInput[] {
  return locales.flatMap((locale) => {
    if (sameContent(saved[locale], current[locale])) return [];
    const video = current[locale];
    return [video ? { locale, ...video } : { locale, mediaId: null }];
  });
}

/** Misma validación previa que la duración del español (`validateStepContent`). */
export function validateLocalizedVideos(videos: LocalizedVideos): string[] {
  return Object.entries(videos).flatMap(([locale, { durationSec }]) =>
    durationSec !== undefined && (Number.isNaN(durationSec) || durationSec < 0)
      ? [`Duración en ${localeName(locale)} (s): mínimo 0`]
      : [],
  );
}
