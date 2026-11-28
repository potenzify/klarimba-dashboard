"use client";

import { Loader2, RotateCcw, Send, ShieldAlert, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { publishKikaPromptAction } from "@/app/(dashboard)/admin/kika/actions";
import { LocalDateTime } from "@/components/content/local-date-time";
import { StatusPill } from "@/components/dashboard/status-pill";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  KIKA_PROMPT_VERSION_CONFLICT,
  type KikaPrompt,
  type KikaPromptSlug,
} from "@/lib/api/kika-schemas";
import { usedPlaceholders, validatePromptPlaceholders } from "@/lib/kika/placeholders";

const NOTE_MAX = 255;

interface PromptEditorProps {
  promptKey: KikaPromptSlug;
  prompt: KikaPrompt;
}

/**
 * Editor del texto de un prompt de Kika. Publicar crea una versión nueva (el
 * API numera, valida los marcadores y guarda autor y fecha). El padre lo monta
 * con una `key` ligada a la versión en uso, así que tras publicar se reinicia.
 */
export function PromptEditor({ promptKey, prompt }: PromptEditorProps) {
  const router = useRouter();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const [content, setContent] = useState(prompt.content);
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [publishing, startPublish] = useTransition();

  const dirty = content !== prompt.content;
  const errors = useMemo(
    () => validatePromptPlaceholders(content, prompt.placeholders, prompt.maxLength),
    [content, prompt.placeholders, prompt.maxLength],
  );
  const used = useMemo(() => usedPlaceholders(content), [content]);
  // Aviso, no bloqueo: las reglas de seguridad son texto libre y se pueden reescribir.
  const safetyMissing = !/seguridad/i.test(content);
  const shownErrors = dirty ? [...new Set([...errors, ...serverErrors])] : serverErrors;

  function update(value: string) {
    setContent(value);
    setServerErrors([]);
  }

  function insertPlaceholder(name: string) {
    const marker = `{{${name}}}`;
    const field = textarea.current;
    const start = field?.selectionStart ?? content.length;
    const end = field?.selectionEnd ?? content.length;
    update(content.slice(0, start) + marker + content.slice(end));
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(start + marker.length, start + marker.length);
    });
  }

  function publish() {
    startPublish(async () => {
      const result = await publishKikaPromptAction({
        key: promptKey,
        content,
        note: note.trim() || undefined,
        baseVersion: prompt.version,
      });
      if (result.ok) {
        toast.success(`Versión ${result.data.version} publicada`, {
          description: prompt.restartsOpenConversations
            ? "Kika ya la usa. Las conversaciones abiertas se reinician en su siguiente mensaje."
            : "Kika la usará en las sesiones de coaching que se abran a partir de ahora.",
        });
        router.refresh();
        return;
      }
      setServerErrors(result.details ?? [result.error]);
      toast.error("No se pudo publicar", {
        description:
          result.code === KIKA_PROMPT_VERSION_CONFLICT
            ? `${result.error} Copia tu texto antes de recargar para no perderlo.`
            : result.error,
        duration: 12_000,
      });
    });
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted-foreground">
          {prompt.source === "PUBLISHED" ? (
            <>
              <StatusPill tone="green">En uso: versión {prompt.version}</StatusPill>
              <span>
                publicada el <LocalDateTime value={prompt.publishedAt} /> por{" "}
                {prompt.actor?.name ?? prompt.actor?.email ?? "un usuario eliminado"}
              </span>
            </>
          ) : (
            <>
              <StatusPill tone="grey">En uso: texto original</StatusPill>
              <span>
                Todavía no se ha publicado ninguna versión desde aquí: Kika usa el texto que trae la
                aplicación.
              </span>
            </>
          )}
        </div>

        <div className="flex flex-col gap-2 rounded-xl border border-warning/40 bg-warning-soft p-4 text-[12.5px] leading-relaxed">
          <p className="flex gap-2">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
            <span>
              {prompt.restartsOpenConversations ? (
                <>
                  <strong>Publicar reinicia las conversaciones abiertas.</strong> El cambio llega a
                  todos los usuarios al instante. En su siguiente mensaje, cada conversación ya
                  empezada vuelve a arrancar con el texto nuevo, y Kika solo conserva como contexto
                  los últimos 20 mensajes.
                </>
              ) : (
                <>
                  <strong>El cambio llega a todos los usuarios al instante.</strong> Se aplica a
                  las sesiones de coaching que se abran a partir de ahora; las que ya están abiertas
                  terminan con el texto anterior.
                </>
              )}
            </span>
          </p>
          <p className="flex gap-2">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" />
            <span>
              <strong>Este texto incluye las reglas de seguridad de Kika</strong> (qué hace ante
              riesgo de autolesión, violencia o crisis, y que no diagnostica ni sustituye a un
              profesional). No las quites ni las suavices sin revisarlo antes con el equipo.
            </span>
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-end justify-between gap-3">
            <Label htmlFor="kika-prompt-content">Texto del prompt</Label>
            <span
              className={
                content.length > prompt.maxLength
                  ? "text-[11.5px] font-semibold text-destructive"
                  : "text-[11.5px] text-muted-foreground"
              }
            >
              {content.length.toLocaleString("es-CO")} / {prompt.maxLength.toLocaleString("es-CO")}{" "}
              caracteres
            </span>
          </div>
          <Textarea
            id="kika-prompt-content"
            ref={textarea}
            value={content}
            onChange={(event) => update(event.target.value)}
            spellCheck={false}
            aria-invalid={shownErrors.length > 0}
            aria-describedby={shownErrors.length > 0 ? "kika-prompt-errors" : undefined}
            className="field-sizing-fixed h-[62vh] min-h-80 resize-y font-mono text-[12.5px] leading-relaxed md:text-[12.5px]"
          />
          {shownErrors.length > 0 && (
            <ul
              id="kika-prompt-errors"
              role="alert"
              className="flex flex-col gap-1 rounded-lg border border-destructive/40 bg-destructive-soft px-3 py-2 text-[12.5px] text-destructive"
            >
              {shownErrors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="kika-prompt-note">Qué cambia y por qué (opcional)</Label>
          <Input
            id="kika-prompt-note"
            value={note}
            maxLength={NOTE_MAX}
            placeholder="Ej.: tono más directo al recomendar un mapa"
            onChange={(event) => setNote(event.target.value)}
          />
          <p className="text-[11.5px] text-muted-foreground">
            Queda en el historial junto a tu nombre y la fecha.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            disabled={!dirty || errors.length > 0 || publishing}
            onClick={() => setConfirming(true)}
          >
            {publishing ? <Loader2 className="animate-spin" /> : <Send />}
            Publicar versión nueva
          </Button>
          <Button variant="ghost" disabled={!dirty || publishing} onClick={() => update(prompt.content)}>
            Descartar cambios
          </Button>
          {content !== prompt.defaultContent && (
            <Button
              variant="ghost"
              disabled={publishing}
              onClick={() => update(prompt.defaultContent)}
              title="Carga en el editor el texto que trae la aplicación. No publica nada."
            >
              <RotateCcw />
              Cargar el texto original
            </Button>
          )}
          {!dirty && (
            <span className="text-[12px] text-muted-foreground">
              Sin cambios respecto a lo que Kika usa ahora.
            </span>
          )}
        </div>
      </div>

      <aside className="flex flex-col gap-3 xl:sticky xl:top-6 xl:self-start">
        <h2 className="text-[13px] font-bold tracking-tight">Marcadores disponibles</h2>
        {prompt.placeholders.length === 0 ? (
          <p className="rounded-xl border border-dashed bg-card p-4 text-[12.5px] leading-relaxed text-muted-foreground">
            Este prompt no usa marcadores: es un texto fijo, igual para todas las personas. El
            nombre, la edad, el idioma, el objetivo y el catálogo de mundos y mapas le llegan a
            Kika aparte, en cada conversación.
          </p>
        ) : (
          <>
            <p className="text-[12px] leading-relaxed text-muted-foreground">
              Se escriben entre llaves dobles y Kika recibe en su lugar el dato real. Pulsa uno para
              insertarlo donde está el cursor. Los obligatorios no se pueden quitar.
            </p>
            <ul className="flex max-h-[62vh] flex-col divide-y overflow-auto rounded-xl border bg-card">
              {prompt.placeholders.map((placeholder) => (
                <li key={placeholder.name} className="flex flex-col gap-1 px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => insertPlaceholder(placeholder.name)}
                      className="rounded-md bg-secondary px-1.5 py-0.5 font-mono text-[11.5px] font-semibold text-primary hover:bg-secondary/70"
                      title="Insertar en el texto"
                    >
                      {`{{${placeholder.name}}}`}
                    </button>
                    {placeholder.required && <StatusPill tone="amber">Obligatorio</StatusPill>}
                    {placeholder.composed && <StatusPill tone="grey">Frase fija</StatusPill>}
                    {!used.has(placeholder.name) && (
                      <StatusPill tone={placeholder.required ? "red" : "grey"}>No está en el texto</StatusPill>
                    )}
                  </div>
                  <p className="text-[12px] leading-relaxed text-muted-foreground">
                    {placeholder.description}
                  </p>
                </li>
              ))}
            </ul>
            <p className="text-[11.5px] leading-relaxed text-muted-foreground">
              «Frase fija»: la redacta la aplicación según el caso; aquí solo decides dónde va. Si un
              marcador queda solo en una línea y no tiene valor, esa línea desaparece.
            </p>
          </>
        )}
      </aside>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Publicar esta versión?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="flex flex-col gap-2">
                <p>
                  {prompt.restartsOpenConversations
                    ? "Kika empezará a usar este texto de inmediato con todos los usuarios, y las conversaciones abiertas se reiniciarán en su siguiente mensaje."
                    : "Kika usará este texto en todas las sesiones de coaching que se abran a partir de ahora."}{" "}
                  Podrás volver a una versión anterior desde el historial.
                </p>
                {safetyMissing && (
                  <p className="font-semibold text-destructive">
                    Atención: en el texto ya no aparece la palabra «seguridad». Comprueba que las
                    reglas de seguridad de Kika siguen ahí antes de publicar.
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={publish}>Publicar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
