import type {
  ContentMission,
  ContentStep,
  MissionTexts,
  StepContent,
  StepType,
} from "@/lib/api/content-schemas";
import { getIn, type Path } from "./content-state";

/**
 * Textos traducibles de steps y misiones para el editor de idiomas (client-safe).
 * Qué es traducible lo dice el API (`textPaths` de cada step, sus
 * `STEP_TRANSLATABLE_PATHS`); aquí solo se expanden esas rutas sobre el español,
 * se les pone una etiqueta legible y se mide qué falta por traducir.
 */

/** Un texto del español y dónde vive (la misma ruta en cada idioma). */
export interface TranslatableText {
  /** Ruta como texto (`options.0.text`): la clave que espera el API. */
  key: string;
  path: Path;
  /** Texto en español. */
  source: string;
  /** Agrupación en el editor («Turno 2», «Opciones»…), o `null` si va suelto. */
  group: string | null;
  label: string;
  /** Límite de caracteres del panel para ese texto (el mismo que en español). */
  maxLength?: number;
}

/**
 * - `missing`: el idioma no tiene ese texto (o está vacío).
 * - `same`: es idéntico al español (casi siempre, una copia sin traducir).
 * - `ok`: traducido.
 */
export type TextStatus = "missing" | "same" | "ok";

export const pathKey = (path: Path): string => path.join(".");

/** Expande patrones del API (`question`, `options[].text`, `goals[]`) a las rutas con texto. */
export function expandTextPaths(content: unknown, patterns: readonly string[]): Path[] {
  const paths: Path[] = [];
  const walk = (node: unknown, parts: string[], prefix: Path) => {
    if (parts.length === 0) {
      if (typeof node === "string") paths.push(prefix);
      return;
    }
    if (!node || typeof node !== "object" || Array.isArray(node)) return;
    const [head, ...rest] = parts;
    const isArray = head.endsWith("[]");
    const key = isArray ? head.slice(0, -2) : head;
    const value = (node as Record<string, unknown>)[key];
    if (isArray) {
      if (Array.isArray(value)) value.forEach((item, index) => walk(item, rest, [...prefix, key, index]));
      return;
    }
    walk(value, rest, [...prefix, key]);
  };
  for (const pattern of patterns) walk(content, pattern.split("."), []);
  return paths;
}

export function textStatus(source: string, text: unknown): TextStatus {
  if (typeof text !== "string" || !text.trim()) return "missing";
  return text === source ? "same" : "ok";
}

// ---------------------------------------------------------------------------
// Etiquetas (las mismas que usan los formularios del español)
// ---------------------------------------------------------------------------

const LEAF_LABELS: Record<string, string> = {
  question: "Pregunta",
  title: "Título",
  subtitle: "Subtítulo",
  description: "Descripción",
  placeholder: "Placeholder del campo",
  prompt: "Afirmación (lo que el usuario lee en voz alta)",
  textBubble: "Burbuja de texto (por defecto)",
  itemTitlePrefix: "Prefijo de cada ítem",
  message: "Mensaje",
  badge: "Etiqueta",
  headline: "Titular",
  suggestedAction: "Acción sugerida",
  primaryButtonText: "Texto del botón",
  instruction: "Instrucción",
  uploadLabel: "Texto del botón de subida",
  text: "Texto",
};

/** Etiquetas que cambian según el tipo de step (como en su formulario). */
const LEAF_OVERRIDES: Partial<Record<StepType, Record<string, string>>> = {
  slider_choice: { question: "Afirmación" },
  guided_text: { title: "Título (opcional)", description: "Pregunta / consigna" },
  guided_text_edit: { title: "Título (opcional)", description: "Pregunta / consigna" },
  scenario: { title: "Título (opcional)" },
  coaching_chat: { textBubble: "Texto bajo Kika" },
  role_play_dialog: { message: "Mensaje del Pumpy" },
};

/** Arrays de textos sueltos o de elementos con un único texto. */
const ITEM_LISTS: Record<string, { group: string; item: string }> = {
  options: { group: "Opciones", item: "Opción" },
  textBubbles: { group: "Burbujas por repetición", item: "Repetición" },
  segments: { group: "Segmentos", item: "Segmento" },
  goals: { group: "Metas", item: "Meta" },
};

const SCORE_RANGES = new Set(["outcomeRanges", "outcomes"]);

/** Límites del panel (los de `validateStepContent` para el español). */
const MAX_LENGTH: Partial<Record<StepType, Record<string, number>>> = {
  voice_affirmation: { textBubble: 140, prompt: 140, textBubbles: 140 },
};

function leafLabel(stepType: StepType, key: string): string {
  return LEAF_OVERRIDES[stepType]?.[key] ?? LEAF_LABELS[key] ?? key;
}

function rangeGroup(es: StepContent, list: string, index: number): string {
  const range = getIn(es, [list, index]) as { min?: number; max?: number } | undefined;
  const bounds =
    typeof range?.min === "number" && typeof range?.max === "number"
      ? ` · ${range.min} a ${range.max} puntos`
      : "";
  return `Tramo ${index + 1}${bounds}`;
}

/** Grupo y etiqueta legibles de un texto de un step. */
export function describeTextPath(
  stepType: StepType,
  path: Path,
  es: StepContent,
): { group: string | null; label: string } {
  const [head, second, third, fourth, fifth] = path;
  const n = (value: unknown) => Number(value) + 1;

  if (path.length === 1) return { group: null, label: leafLabel(stepType, String(head)) };

  if (typeof second === "number") {
    const list = String(head);
    if (list === "turns") {
      if (third === "options" && typeof fourth === "number" && fifth === "text") {
        return { group: `Turno ${n(second)}`, label: `Respuesta ${n(fourth)}` };
      }
      return { group: `Turno ${n(second)}`, label: leafLabel(stepType, String(third)) };
    }
    if (SCORE_RANGES.has(list)) {
      return { group: rangeGroup(es, list, second), label: leafLabel(stepType, String(third)) };
    }
    const items = ITEM_LISTS[list];
    if (items) return { group: items.group, label: `${items.item} ${n(second)}` };
  }

  if (path.length === 2 && head === "scenario") {
    return { group: "Escenario", label: leafLabel(stepType, String(second)) };
  }
  if (path.length === 2) return { group: null, label: leafLabel(stepType, String(second)) };

  return { group: null, label: path.map(String).join(" › ") };
}

/**
 * Textos del español de un step que se pueden traducir, en orden. Los vacíos
 * en español no se traducen (el API los deja vacíos en todos los idiomas).
 */
export function stepTexts(step: Pick<ContentStep, "stepType" | "translations" | "textPaths">): TranslatableText[] {
  const es = step.translations.es;
  if (!es || !step.textPaths) return [];
  return expandTextPaths(es, step.textPaths).flatMap((path) => {
    const source = getIn(es, path) as string;
    if (!source.trim()) return [];
    const listKey = typeof path[1] === "number" ? String(path[0]) : String(path[path.length - 1]);
    return [
      {
        key: pathKey(path),
        path,
        source,
        ...describeTextPath(step.stepType, path, es),
        maxLength: MAX_LENGTH[step.stepType]?.[listKey],
      },
    ];
  });
}

const BANDS = [
  { key: "low", label: "Resultado bajo" },
  { key: "medium", label: "Resultado medio" },
  { key: "high", label: "Resultado alto" },
] as const;

/** Textos del español de la misión (nombre, mood y celebratorias) que se pueden traducir. */
export function missionTexts(es: MissionTexts | undefined): TranslatableText[] {
  if (!es) return [];
  const items: TranslatableText[] = [
    { key: "name", path: ["name"], source: es.name, group: null, label: "Nombre", maxLength: 100 },
    {
      key: "loadingText",
      path: ["loadingText"],
      source: es.loadingText,
      group: null,
      label: "Mood (pantalla de carga)",
      maxLength: 255,
    },
    ...BANDS.flatMap((band) => [
      {
        key: `${band.key}.mainText`,
        path: [band.key, "mainText"],
        source: es[band.key].mainText,
        group: band.label,
        label: "Título",
      },
      {
        key: `${band.key}.subText`,
        path: [band.key, "subText"],
        source: es[band.key].subText,
        group: band.label,
        label: "Descripción",
      },
    ]),
  ];
  return items.filter((item) => item.source.trim());
}

/** Cuántos textos de `texts` faltan o están igual que el español en `content`. */
export function countGaps(texts: TranslatableText[], content: unknown): number {
  return texts.filter((text) => textStatus(text.source, getIn(content, text.path)) !== "ok").length;
}

/** Textos por traducir de un step en un idioma (`null` si el API no dice qué es traducible). */
export function stepGaps(step: ContentStep, locale: string): number | null {
  if (!step.textPaths) return null;
  return countGaps(stepTexts(step), step.translations[locale]);
}

/** Textos por traducir de una misión en un idioma: los de la misión y los de sus steps. */
export function missionGaps(mission: ContentMission, locale: string): number {
  const own = countGaps(missionTexts(mission.texts.translations.es), mission.texts.translations[locale]);
  return mission.steps.reduce((sum, step) => sum + (stepGaps(step, locale) ?? 0), own);
}

/**
 * Textos del español corregidos respecto a lo guardado: los que el API
 * retraduciría al guardar (o conservaría en modo KEEP). No cuenta los nuevos ni
 * los que solo cambiaron de sitio (el API reconoce su traducción).
 */
export function editedSourceKeys(
  patterns: readonly string[] | undefined,
  saved: unknown,
  next: unknown,
): string[] {
  if (!patterns || !saved) return [];
  const savedSources = new Set(expandTextPaths(saved, patterns).map((path) => getIn(saved, path)));
  return expandTextPaths(next, patterns).flatMap((path) => {
    const before = getIn(saved, path);
    const after = getIn(next, path);
    const edited =
      typeof before === "string" &&
      before.trim() !== "" &&
      before !== after &&
      typeof after === "string" &&
      after.trim() !== "" &&
      !savedSources.has(after);
    return edited ? [pathKey(path)] : [];
  });
}
