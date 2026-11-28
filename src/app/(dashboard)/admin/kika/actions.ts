"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toActionError, type ActionResult } from "@/lib/action-result";
import { ApiError } from "@/lib/api/http";
import {
  getKikaPromptVersion,
  listKikaPromptVersions,
  publishKikaPrompt,
  revertKikaPrompt,
} from "@/lib/api/kika";
import {
  INVALID_KIKA_PROMPT,
  KIKA_PROMPT_KEYS,
  type KikaPromptVersion,
} from "@/lib/api/kika-schemas";

const key = z.enum(KIKA_PROMPT_KEYS);
const versionNumber = z.number().int().min(1);

/** Fallo de publicar: `details` trae un error por línea cuando el API rechaza los marcadores. */
export type PublishPromptResult =
  | { ok: true; data: KikaPromptVersion }
  | { ok: false; error: string; code?: string; details?: string[] };

const publishInput = z.object({
  key,
  content: z.string().min(1, "El texto del prompt está vacío"),
  note: z.string().max(255, "La nota admite 255 caracteres como máximo").optional(),
  baseVersion: versionNumber.nullable(),
});

function refresh() {
  revalidatePath("/admin/kika");
}

export async function publishKikaPromptAction(
  input: z.infer<typeof publishInput>,
): Promise<PublishPromptResult> {
  const parsed = publishInput.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }
  const { key: promptKey, content, note, baseVersion } = parsed.data;
  try {
    const data = await publishKikaPrompt(promptKey, {
      content,
      note: note?.trim() || undefined,
      baseVersion,
    });
    refresh();
    return { ok: true, data };
  } catch (error) {
    if (error instanceof ApiError && error.code === INVALID_KIKA_PROMPT) {
      const errors = z.array(z.string()).safeParse(error.metadata?.errors);
      return {
        ok: false,
        error: error.message,
        code: error.code,
        details: errors.success ? errors.data : undefined,
      };
    }
    const failure = toActionError(error);
    return { ok: false, error: failure.ok ? "Error inesperado" : failure.error, code: failure.ok ? undefined : failure.code };
  }
}

export async function revertKikaPromptAction(input: {
  key: string;
  version: number;
}): Promise<ActionResult<KikaPromptVersion>> {
  const parsed = z.object({ key, version: versionNumber }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Versión inválida" };
  try {
    const data = await revertKikaPrompt(parsed.data.key, parsed.data.version);
    refresh();
    return { ok: true, data };
  } catch (error) {
    return toActionError(error);
  }
}

export async function getKikaPromptVersionAction(input: {
  key: string;
  version: number;
}): Promise<ActionResult<KikaPromptVersion>> {
  const parsed = z.object({ key, version: versionNumber }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Versión inválida" };
  try {
    return { ok: true, data: await getKikaPromptVersion(parsed.data.key, parsed.data.version) };
  } catch (error) {
    return toActionError(error);
  }
}

export async function listKikaPromptVersionsAction(input: {
  key: string;
  limit: number;
  offset: number;
}): Promise<ActionResult<{ items: KikaPromptVersion[]; total: number | null }>> {
  const parsed = z
    .object({ key, limit: z.number().int().min(1).max(100), offset: z.number().int().min(0) })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Datos inválidos" };
  try {
    const page = await listKikaPromptVersions(parsed.data.key, {
      limit: parsed.data.limit,
      offset: parsed.data.offset,
    });
    return { ok: true, data: { items: page.items, total: page.pagination?.total ?? null } };
  } catch (error) {
    return toActionError(error);
  }
}
