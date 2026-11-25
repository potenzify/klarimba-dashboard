"use client";

import { toast } from "sonner";
import type { ActionResult } from "@/lib/action-result";
import type {
  ContentMutation,
  LocaleTranslationReport,
  TranslationMode,
} from "@/lib/api/content-schemas";

const LOCALE_SHORT: Record<string, string> = { en: "EN", it: "IT" };

/** Resumen legible de lo que pasó con en/it al guardar. */
export function describeTranslation(report: LocaleTranslationReport[]): string {
  if (report.length === 0) return "";
  return report
    .map((r) => {
      const locale = LOCALE_SHORT[r.locale] ?? r.locale.toUpperCase();
      switch (r.status) {
        case "TRANSLATED":
          return `${locale}: ${r.translated} texto(s) traducido(s)`;
        case "UNCHANGED":
          return r.reused > 0 ? `${locale}: traducciones conservadas` : `${locale}: textos sin cambios`;
        case "COPIED":
          return `${locale}: ${r.copied} texto(s) quedaron en español (corrígelos en la vista de ese idioma)`;
        case "NOT_CREATED":
          return `${locale}: no existe (la app usa el español)`;
      }
    })
    .join(" · ");
}

interface SaveOptions {
  /** Mensaje del toast de éxito. */
  success: string;
  onSaved?: (mutation: ContentMutation) => void;
}

/**
 * Guarda con retraducción automática (o conservando las traducciones, KEEP); si
 * Google falla (502 `Translation Failed`), ofrece guardar sin traducir (modo
 * SKIP): lo cambiado queda en español en los otros idiomas, y su vista lo marca
 * como «Igual que el español» para corregirlo a mano o con Google.
 */
export async function saveWithTranslation(
  run: (translation: TranslationMode) => Promise<ActionResult<ContentMutation>>,
  { success, onSaved }: SaveOptions,
  translation: TranslationMode = "AUTO",
): Promise<boolean> {
  const result = await run(translation);
  if (result.ok && result.data) {
    const detail = describeTranslation(result.data.translation);
    toast.success(success, { description: detail || undefined });
    for (const warning of result.data.warnings) {
      toast.warning("Revisa esto", { description: warning, duration: 10_000 });
    }
    onSaved?.(result.data);
    return true;
  }
  if (!result.ok && result.code === "Translation Failed") {
    toast.error("No se pudo traducir con Google", {
      description: `${result.error} Si guardas sin traducir, lo que cambiaste quedará en español en los otros idiomas hasta que lo corrijas en su vista.`,
      duration: 15_000,
      action: {
        label: "Guardar sin traducir",
        onClick: () => void saveWithTranslation(run, { success, onSaved }, "SKIP"),
      },
    });
    return false;
  }
  if (!result.ok) {
    toast.error("No se guardó", { description: result.error, duration: 10_000 });
  }
  return false;
}
