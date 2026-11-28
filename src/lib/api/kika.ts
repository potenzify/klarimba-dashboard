import "server-only";
import { z } from "zod";
import { apiFetch, apiFetchPage, type Page } from "@/lib/api/http";
import {
  kikaPromptSchema,
  kikaPromptVersionSchema,
  type KikaPrompt,
  type KikaPromptSlug,
  type KikaPromptVersion,
} from "@/lib/api/kika-schemas";

const base = (key: KikaPromptSlug) => `/backoffice/kika/prompts/${key}`;

/** Prompt que Kika usa ahora, el texto del código y los marcadores que admite. */
export async function getKikaPrompt(key: KikaPromptSlug): Promise<KikaPrompt> {
  return apiFetch(base(key), { schema: kikaPromptSchema });
}

/** Historial de versiones publicadas (sin el texto), la más reciente primero. */
export async function listKikaPromptVersions(
  key: KikaPromptSlug,
  params: { limit?: number; offset?: number } = {},
): Promise<Page<KikaPromptVersion>> {
  return apiFetchPage(`${base(key)}/versions`, {
    query: params,
    schema: z.array(kikaPromptVersionSchema),
  });
}

export async function getKikaPromptVersion(
  key: KikaPromptSlug,
  version: number,
): Promise<KikaPromptVersion> {
  return apiFetch(`${base(key)}/versions/${version}`, { schema: kikaPromptVersionSchema });
}

export async function publishKikaPrompt(
  key: KikaPromptSlug,
  body: { content: string; note?: string; baseVersion: number | null },
): Promise<KikaPromptVersion> {
  return apiFetch(`${base(key)}/versions`, {
    method: "POST",
    body,
    schema: kikaPromptVersionSchema,
  });
}

/** Publica el texto de una versión anterior como versión nueva. */
export async function revertKikaPrompt(
  key: KikaPromptSlug,
  version: number,
): Promise<KikaPromptVersion> {
  return apiFetch(`${base(key)}/versions/${version}/revert`, {
    method: "POST",
    schema: kikaPromptVersionSchema,
  });
}
