import type { KikaPromptPlaceholder } from "@/lib/api/kika-schemas";

/**
 * Comprobación de marcadores `{{nombre}}` en el navegador, para avisar antes de
 * publicar. Réplica de `validateKikaPromptContent` del API
 * (`../klarimba-api/src/modules/kika/domain/prompts/kika-prompt-placeholders.ts`),
 * que es la autoridad: si allí cambia una regla, replicarla aquí.
 */
const ANY_BRACES = /\{\{([^{}]*)\}\}/g;

const quote = (names: string[]) => names.map((name) => `{{${name}}}`).join(", ");

export function validatePromptPlaceholders(
  content: string,
  placeholders: KikaPromptPlaceholder[],
  maxLength: number,
): string[] {
  const known = new Set(placeholders.map((placeholder) => placeholder.name));
  const errors: string[] = [];

  if (content.trim().length === 0) errors.push("El texto del prompt está vacío.");
  if (content.length > maxLength) {
    errors.push(`El texto tiene ${content.length} caracteres y el máximo es ${maxLength}.`);
  }

  const used = new Set<string>();
  const unknown = new Set<string>();
  for (const match of content.matchAll(ANY_BRACES)) {
    const name = match[1].trim();
    if (known.has(name)) used.add(name);
    else unknown.add(name === "" ? "(vacío)" : name);
  }
  if (unknown.size > 0) {
    errors.push(
      known.size === 0
        ? `Este prompt no admite marcadores: quita ${quote([...unknown])}. Los datos de la persona le llegan a Kika aparte.`
        : `Marcadores que no existen: ${quote([...unknown])}. Revisa que estén escritos igual que en la lista de marcadores disponibles.`,
    );
  }

  const missing = placeholders
    .filter((placeholder) => placeholder.required && !used.has(placeholder.name))
    .map((placeholder) => placeholder.name);
  if (missing.length > 0) errors.push(`Faltan marcadores obligatorios: ${quote(missing)}.`);

  const rest = content.replace(ANY_BRACES, "");
  if (rest.includes("{{") || rest.includes("}}")) {
    errors.push(
      "Hay llaves dobles sin cerrar o sin abrir («{{» o «}}» sueltas): cada marcador se escribe {{así}}.",
    );
  }

  return errors;
}

/** Marcadores del catálogo que aparecen en el texto. */
export function usedPlaceholders(content: string): Set<string> {
  return new Set([...content.matchAll(ANY_BRACES)].map((match) => match[1].trim()));
}
