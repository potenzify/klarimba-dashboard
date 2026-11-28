import { z } from "zod";

/**
 * Schemas del editor de prompts de Kika (`/admin/kika`, API
 * `/backoffice/kika/prompts`). Aparte de `schemas.ts` porque también los
 * importan componentes cliente para tipar, igual que `content-schemas.ts`.
 */

export const KIKA_PROMPT_KEYS = ["chat", "coaching"] as const;
export type KikaPromptSlug = (typeof KIKA_PROMPT_KEYS)[number];

export const kikaPromptKeySchema = z.enum(["CHAT", "COACHING"]);

const actorSchema = z
  .object({ id: z.string(), email: z.string().nullable(), name: z.string().nullable() })
  .nullable();

export const kikaPromptPlaceholderSchema = z.object({
  name: z.string(),
  description: z.string(),
  required: z.boolean(),
  /** Frase que arma el API según el caso: su redacción no se edita aquí. */
  composed: z.boolean(),
});
export type KikaPromptPlaceholder = z.infer<typeof kikaPromptPlaceholderSchema>;

export const kikaPromptSchema = z.object({
  key: kikaPromptKeySchema,
  /** CODE = todavía no se publicó ninguna versión: Kika usa el texto del código. */
  source: z.enum(["PUBLISHED", "CODE"]),
  version: z.number().int().nullable(),
  versionLabel: z.string(),
  content: z.string(),
  defaultContent: z.string(),
  publishedAt: z.string().nullable(),
  actor: actorSchema,
  restartsOpenConversations: z.boolean(),
  placeholders: z.array(kikaPromptPlaceholderSchema),
  maxLength: z.number().int(),
});
export type KikaPrompt = z.infer<typeof kikaPromptSchema>;

export const kikaPromptVersionSchema = z.object({
  id: z.string(),
  key: kikaPromptKeySchema,
  version: z.number().int(),
  isActive: z.boolean(),
  createdAt: z.string(),
  note: z.string().nullable(),
  revertedFromVersion: z.number().int().nullable(),
  actor: actorSchema,
  contentLength: z.number().int(),
  /** Solo en el detalle de una versión y en la respuesta de publicar. */
  content: z.string().optional(),
});
export type KikaPromptVersion = z.infer<typeof kikaPromptVersionSchema>;

/** `error` del API cuando el texto no pasa la validación de marcadores (422). */
export const INVALID_KIKA_PROMPT = "Invalid Kika Prompt";
/** Otra persona publicó desde que se cargó el editor (409). */
export const KIKA_PROMPT_VERSION_CONFLICT = "Kika Prompt Version Conflict";
