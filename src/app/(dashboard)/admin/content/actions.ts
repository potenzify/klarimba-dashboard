"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toActionError, type ActionResult } from "@/lib/action-result";
import {
  completeContentFileUpload,
  createContentFileUpload,
  createStep,
  deleteStep,
  exportMission,
  getContentRevision,
  importMission,
  listContentRevisions,
  reorderSteps,
  revertContentRevision,
  suggestTranslations,
  updateContentName,
  updateContentNameTranslation,
  updateMissionTexts,
  updateMissionTranslation,
  updateStep,
  updateStepTranslation,
} from "@/lib/api/content";
import {
  contentEntityTypeSchema,
  localeMediaInputSchema,
  localizedMediaInputSchema,
  missionTextsSchema,
  stepContentSchema,
  stepTypeSchema,
  translationModeSchema,
  type ContentFile,
  type ContentFileUpload,
  type ContentMutation,
  type ContentRevision,
  type MissionExport,
  type MissionImportPlan,
  type TranslationSuggestion,
} from "@/lib/api/content-schemas";

const id = z.string().uuid();
/** Idioma que se edita a mano (el API comprueba que exista en `langs` y no sea el español). */
const locale = z
  .string()
  .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/, "Idioma inválido")
  .refine((value) => value !== "es", "El español se edita en el contenido");
const writeOptions = {
  version: z.string().optional(),
  translation: translationModeSchema.optional(),
};

function invalid(parsed: { error: z.ZodError }): ActionResult<never> {
  return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
}

function refresh() {
  revalidatePath("/admin/content", "layout");
}

// --- Archivos --------------------------------------------------------------------

const fileDetails = {
  fileName: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(100),
};
const createFileUploadInput = z.object({ ...fileDetails, size: z.number().int().min(1) });
const completeFileUploadInput = z.object({ ...fileDetails, fileId: id });

export async function createContentFileUploadAction(
  input: z.infer<typeof createFileUploadInput>,
): Promise<ActionResult<ContentFileUpload>> {
  const parsed = createFileUploadInput.safeParse(input);
  if (!parsed.success) return invalid(parsed);
  try {
    return { ok: true, data: await createContentFileUpload(parsed.data) };
  } catch (error) {
    return toActionError(error);
  }
}

export async function completeContentFileUploadAction(
  input: z.infer<typeof completeFileUploadInput>,
): Promise<ActionResult<ContentFile>> {
  const parsed = completeFileUploadInput.safeParse(input);
  if (!parsed.success) return invalid(parsed);
  try {
    return { ok: true, data: await completeContentFileUpload(parsed.data) };
  } catch (error) {
    return toActionError(error);
  }
}

// --- Mundos y mapas ------------------------------------------------------------

const renameSchema = z.object({
  owner: z.enum(["worlds", "maps"]),
  id,
  name: z.string().trim().min(1, "El nombre no puede ir vacío").max(100, "Máximo 100 caracteres"),
  ...writeOptions,
});

export async function renameContentAction(
  input: z.infer<typeof renameSchema>,
): Promise<ActionResult<ContentMutation>> {
  const parsed = renameSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed);
  const { owner, id: ownerId, ...body } = parsed.data;
  try {
    const data = await updateContentName(owner, ownerId, body);
    refresh();
    return { ok: true, data };
  } catch (error) {
    return toActionError(error);
  }
}

const renameTranslationSchema = z.object({
  owner: z.enum(["worlds", "maps"]),
  id,
  locale,
  name: z.string().trim().min(1, "El nombre no puede ir vacío").max(100, "Máximo 100 caracteres"),
  version: z.string().optional(),
});

export async function renameContentTranslationAction(
  input: z.infer<typeof renameTranslationSchema>,
): Promise<ActionResult<ContentMutation>> {
  const parsed = renameTranslationSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed);
  const { owner, id: ownerId, locale: target, ...body } = parsed.data;
  try {
    const data = await updateContentNameTranslation(owner, ownerId, target, body);
    refresh();
    return { ok: true, data };
  } catch (error) {
    return toActionError(error);
  }
}

// --- Misiones --------------------------------------------------------------------

const missionTextsInput = z.object({
  missionId: id,
  texts: missionTextsSchema,
  ...writeOptions,
});

export async function updateMissionTextsAction(
  input: z.infer<typeof missionTextsInput>,
): Promise<ActionResult<ContentMutation>> {
  const parsed = missionTextsInput.safeParse(input);
  if (!parsed.success) return invalid(parsed);
  const { missionId, ...body } = parsed.data;
  try {
    const data = await updateMissionTexts(missionId, body);
    refresh();
    return { ok: true, data };
  } catch (error) {
    return toActionError(error);
  }
}

const missionTranslationInput = z.object({
  missionId: id,
  locale,
  texts: missionTextsSchema,
  version: z.string().optional(),
});

export async function updateMissionTranslationAction(
  input: z.infer<typeof missionTranslationInput>,
): Promise<ActionResult<ContentMutation>> {
  const parsed = missionTranslationInput.safeParse(input);
  if (!parsed.success) return invalid(parsed);
  const { missionId, locale: target, ...body } = parsed.data;
  try {
    const data = await updateMissionTranslation(missionId, target, body);
    refresh();
    return { ok: true, data };
  } catch (error) {
    return toActionError(error);
  }
}

// --- Steps -----------------------------------------------------------------------

const updateStepInput = z.object({
  stepId: id,
  content: stepContentSchema,
  imageId: z.string().uuid().nullable().optional(),
  localizedMedia: z.array(localizedMediaInputSchema).optional(),
  ...writeOptions,
});

export async function updateStepAction(
  input: z.infer<typeof updateStepInput>,
): Promise<ActionResult<ContentMutation>> {
  const parsed = updateStepInput.safeParse(input);
  if (!parsed.success) return invalid(parsed);
  const { stepId, ...body } = parsed.data;
  try {
    const data = await updateStep(stepId, body);
    refresh();
    return { ok: true, data };
  } catch (error) {
    return toActionError(error);
  }
}

const stepTranslationInput = z.object({
  stepId: id,
  locale,
  texts: z.record(z.string(), z.string()),
  media: localeMediaInputSchema.optional(),
  version: z.string().optional(),
});

export async function updateStepTranslationAction(
  input: z.infer<typeof stepTranslationInput>,
): Promise<ActionResult<ContentMutation>> {
  const parsed = stepTranslationInput.safeParse(input);
  if (!parsed.success) return invalid(parsed);
  const { stepId, locale: target, ...body } = parsed.data;
  try {
    const data = await updateStepTranslation(stepId, target, body);
    refresh();
    return { ok: true, data };
  } catch (error) {
    return toActionError(error);
  }
}

const suggestInput = z.object({
  locale,
  texts: z.array(z.string().max(5000)).min(1).max(200),
});

/** Traducción de Google como sugerencia: no guarda nada ni refresca la página. */
export async function suggestTranslationsAction(
  input: z.infer<typeof suggestInput>,
): Promise<ActionResult<TranslationSuggestion>> {
  const parsed = suggestInput.safeParse(input);
  if (!parsed.success) return invalid(parsed);
  try {
    return { ok: true, data: await suggestTranslations(parsed.data) };
  } catch (error) {
    return toActionError(error);
  }
}

const createStepInput = z.object({
  missionId: id,
  stepType: stepTypeSchema,
  position: z.number().int().min(1).optional(),
  content: stepContentSchema,
  imageId: z.string().uuid().nullable().optional(),
  localizedMedia: z.array(localizedMediaInputSchema).optional(),
  translation: translationModeSchema.optional(),
});

export async function createStepAction(
  input: z.infer<typeof createStepInput>,
): Promise<ActionResult<ContentMutation>> {
  const parsed = createStepInput.safeParse(input);
  if (!parsed.success) return invalid(parsed);
  const { missionId, ...body } = parsed.data;
  try {
    const data = await createStep(missionId, body);
    refresh();
    return { ok: true, data };
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteStepAction(stepId: string): Promise<ActionResult<ContentMutation>> {
  if (!id.safeParse(stepId).success) return { ok: false, error: "Step inválido" };
  try {
    const data = await deleteStep(stepId);
    refresh();
    return { ok: true, data };
  } catch (error) {
    return toActionError(error);
  }
}

const reorderInput = z.object({ missionId: id, stepIds: z.array(id).min(1) });

export async function reorderStepsAction(
  input: z.infer<typeof reorderInput>,
): Promise<ActionResult<ContentMutation>> {
  const parsed = reorderInput.safeParse(input);
  if (!parsed.success) return invalid(parsed);
  try {
    const data = await reorderSteps(parsed.data.missionId, parsed.data.stepIds);
    refresh();
    return { ok: true, data };
  } catch (error) {
    return toActionError(error);
  }
}

// --- Export / import -------------------------------------------------------------

export async function exportMissionAction(
  missionId: string,
): Promise<ActionResult<MissionExport>> {
  if (!id.safeParse(missionId).success) return { ok: false, error: "Misión inválida" };
  try {
    return { ok: true, data: await exportMission(missionId) };
  } catch (error) {
    return toActionError(error);
  }
}

const importInput = z.object({
  missionId: id,
  payload: z.record(z.string(), z.unknown()),
  dryRun: z.boolean(),
  translation: translationModeSchema.optional(),
});

export async function importMissionAction(
  input: z.infer<typeof importInput>,
): Promise<ActionResult<MissionImportPlan>> {
  const parsed = importInput.safeParse(input);
  if (!parsed.success) return invalid(parsed);
  const { missionId, ...body } = parsed.data;
  try {
    const data = await importMission(missionId, body);
    if (!body.dryRun) refresh();
    return { ok: true, data };
  } catch (error) {
    return toActionError(error);
  }
}

// --- Historial -------------------------------------------------------------------

const revisionsQuery = z.object({
  missionId: id.optional(),
  entityType: contentEntityTypeSchema.optional(),
  entityId: id.optional(),
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).optional(),
});

export async function listRevisionsAction(
  input: z.infer<typeof revisionsQuery>,
): Promise<ActionResult<{ items: ContentRevision[]; total: number | null }>> {
  const parsed = revisionsQuery.safeParse(input);
  if (!parsed.success) return invalid(parsed);
  try {
    const page = await listContentRevisions(parsed.data);
    return { ok: true, data: { items: page.items, total: page.pagination?.total ?? null } };
  } catch (error) {
    return toActionError(error);
  }
}

export async function getRevisionAction(
  revisionId: string,
): Promise<ActionResult<ContentRevision>> {
  if (!id.safeParse(revisionId).success) return { ok: false, error: "Revisión inválida" };
  try {
    return { ok: true, data: await getContentRevision(revisionId) };
  } catch (error) {
    return toActionError(error);
  }
}

export async function revertRevisionAction(
  revisionId: string,
): Promise<ActionResult<ContentMutation>> {
  if (!id.safeParse(revisionId).success) return { ok: false, error: "Revisión inválida" };
  try {
    const data = await revertContentRevision(revisionId);
    refresh();
    return { ok: true, data };
  } catch (error) {
    return toActionError(error);
  }
}
