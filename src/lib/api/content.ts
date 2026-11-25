import "server-only";
import { z } from "zod";
import { apiFetch, apiFetchPage, type Page } from "@/lib/api/http";
import {
  contentFileSchema,
  contentFileUploadSchema,
  contentMapSchema,
  contentMissionSchema,
  contentMissionSummarySchema,
  contentMutationSchema,
  contentRevisionSchema,
  contentWorldSchema,
  missionExportSchema,
  missionImportPlanSchema,
  translationSuggestionSchema,
  type ContentEntityType,
  type ContentFile,
  type ContentFileUpload,
  type ContentMap,
  type ContentMission,
  type ContentMissionSummary,
  type ContentMutation,
  type ContentRevision,
  type ContentWorld,
  type LocaleMediaInput,
  type LocalizedMediaInput,
  type MissionExport,
  type MissionImportPlan,
  type MissionTexts,
  type StepContent,
  type StepType,
  type TranslationMode,
  type TranslationSuggestion,
} from "@/lib/api/content-schemas";

// Panel de contenido: `/backoffice/content` (`@PlatformRoleProtected(SUPER_ADMIN)`).

interface WriteOptions {
  version?: string;
  translation?: TranslationMode;
}

export async function listContentWorlds(): Promise<ContentWorld[]> {
  return apiFetch("/backoffice/content/worlds", { schema: z.array(contentWorldSchema) });
}

export async function getContentWorld(worldId: string): Promise<ContentWorld> {
  return apiFetch(`/backoffice/content/worlds/${worldId}`, { schema: contentWorldSchema });
}

export async function getContentMap(mapId: string): Promise<ContentMap> {
  return apiFetch(`/backoffice/content/maps/${mapId}`, { schema: contentMapSchema });
}

export async function listUnmappedMissions(): Promise<ContentMissionSummary[]> {
  return apiFetch("/backoffice/content/missions/unmapped", {
    schema: z.array(contentMissionSummarySchema),
  });
}

export async function getContentMission(missionId: string): Promise<ContentMission> {
  return apiFetch(`/backoffice/content/missions/${missionId}`, {
    schema: contentMissionSchema,
  });
}

export async function updateContentName(
  owner: "worlds" | "maps",
  id: string,
  body: { name: string } & WriteOptions,
): Promise<ContentMutation> {
  return apiFetch(`/backoffice/content/${owner}/${id}`, {
    method: "PATCH",
    body,
    schema: contentMutationSchema,
  });
}

/** Nombre de un mundo o mapa en un idioma, corregido a mano (sin Google). */
export async function updateContentNameTranslation(
  owner: "worlds" | "maps",
  id: string,
  locale: string,
  body: { name: string; version?: string },
): Promise<ContentMutation> {
  return apiFetch(`/backoffice/content/${owner}/${id}/translations/${encodeURIComponent(locale)}`, {
    method: "PATCH",
    body,
    schema: contentMutationSchema,
  });
}

/** Textos de la misión en un idioma, corregidos a mano (sin Google). */
export async function updateMissionTranslation(
  missionId: string,
  locale: string,
  body: { texts: MissionTexts; version?: string },
): Promise<ContentMutation> {
  return apiFetch(
    `/backoffice/content/missions/${missionId}/translations/${encodeURIComponent(locale)}`,
    { method: "PATCH", body, schema: contentMutationSchema },
  );
}

/** Textos de un step en un idioma (por ruta: `options.0.text`), corregidos a mano (sin Google). */
export async function updateStepTranslation(
  stepId: string,
  locale: string,
  body: { texts: Record<string, string>; media?: LocaleMediaInput; version?: string },
): Promise<ContentMutation> {
  return apiFetch(`/backoffice/content/steps/${stepId}/translations/${encodeURIComponent(locale)}`, {
    method: "PATCH",
    body,
    schema: contentMutationSchema,
  });
}

/** Traducción de Google de unos textos en español, sin guardar nada. */
export async function suggestTranslations(body: {
  locale: string;
  texts: string[];
}): Promise<TranslationSuggestion> {
  return apiFetch("/backoffice/content/translations/suggest", {
    method: "POST",
    body,
    schema: translationSuggestionSchema,
  });
}

export async function updateMissionTexts(
  missionId: string,
  body: { texts: MissionTexts } & WriteOptions,
): Promise<ContentMutation> {
  return apiFetch(`/backoffice/content/missions/${missionId}`, {
    method: "PATCH",
    body,
    schema: contentMutationSchema,
  });
}

export async function updateStep(
  stepId: string,
  body: {
    content: StepContent;
    imageId?: string | null;
    localizedMedia?: LocalizedMediaInput[];
  } & WriteOptions,
): Promise<ContentMutation> {
  return apiFetch(`/backoffice/content/steps/${stepId}`, {
    method: "PATCH",
    body,
    schema: contentMutationSchema,
  });
}

export async function createContentFileUpload(body: {
  fileName: string;
  mimeType: string;
  size: number;
}): Promise<ContentFileUpload> {
  return apiFetch("/backoffice/content/files/uploads", {
    method: "POST",
    body,
    schema: contentFileUploadSchema,
  });
}

export async function completeContentFileUpload(body: {
  fileId: string;
  fileName: string;
  mimeType: string;
}): Promise<ContentFile> {
  return apiFetch("/backoffice/content/files/uploads/complete", {
    method: "POST",
    body,
    schema: contentFileSchema,
  });
}

export async function createStep(
  missionId: string,
  body: {
    stepType: StepType;
    position?: number;
    content: StepContent;
    imageId?: string | null;
    localizedMedia?: LocalizedMediaInput[];
    translation?: TranslationMode;
  },
): Promise<ContentMutation> {
  return apiFetch(`/backoffice/content/missions/${missionId}/steps`, {
    method: "POST",
    body,
    schema: contentMutationSchema,
  });
}

export async function deleteStep(stepId: string): Promise<ContentMutation> {
  return apiFetch(`/backoffice/content/steps/${stepId}`, {
    method: "DELETE",
    schema: contentMutationSchema,
  });
}

export async function reorderSteps(
  missionId: string,
  stepIds: string[],
): Promise<ContentMutation> {
  return apiFetch(`/backoffice/content/missions/${missionId}/steps/order`, {
    method: "PUT",
    body: { stepIds },
    schema: contentMutationSchema,
  });
}

export async function exportMission(missionId: string): Promise<MissionExport> {
  return apiFetch(`/backoffice/content/missions/${missionId}/export`, {
    schema: missionExportSchema,
  });
}

export async function importMission(
  missionId: string,
  body: { payload: Record<string, unknown>; dryRun: boolean; translation?: TranslationMode },
): Promise<MissionImportPlan> {
  return apiFetch(`/backoffice/content/missions/${missionId}/import`, {
    method: "POST",
    body,
    schema: missionImportPlanSchema,
  });
}

export async function listContentRevisions(params: {
  missionId?: string;
  entityType?: ContentEntityType;
  entityId?: string;
  limit?: number;
  offset?: number;
}): Promise<Page<ContentRevision>> {
  return apiFetchPage("/backoffice/content/revisions", {
    query: params,
    schema: z.array(contentRevisionSchema),
  });
}

export async function getContentRevision(revisionId: string): Promise<ContentRevision> {
  return apiFetch(`/backoffice/content/revisions/${revisionId}`, {
    schema: contentRevisionSchema,
  });
}

export async function revertContentRevision(revisionId: string): Promise<ContentMutation> {
  return apiFetch(`/backoffice/content/revisions/${revisionId}/revert`, {
    method: "POST",
    schema: contentMutationSchema,
  });
}
