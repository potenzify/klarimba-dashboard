"use client";

import { Film, ImageIcon, Loader2, Upload, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import {
  completeContentFileUploadAction,
  createContentFileUploadAction,
} from "@/app/(dashboard)/admin/content/actions";
import { Button } from "@/components/ui/button";
import type { ContentFile } from "@/lib/api/content-schemas";
import type { ActionResult } from "@/lib/action-result";
import { FieldShell } from "./fields";

type Kind = "image" | "video";

const ACCEPT: Record<Kind, string> = {
  image: "image/png,image/jpeg,image/webp,image/gif",
  video: "video/mp4,video/quicktime,video/webm",
};

function unwrap<T>(result: ActionResult<T>): T {
  if (!result.ok) throw new Error(result.error);
  if (result.data === undefined) throw new Error("El API no devolvió datos");
  return result.data;
}

/**
 * Sube un archivo directamente al bucket público: el API autoriza exactamente ese
 * tipo y tamaño, el navegador lo sube y el API lo registra al ver el objeto. No
 * puede pasar por el servidor del dashboard ni por el API: Vercel y el nginx de
 * dev rechazan con 413 los cuerpos grandes, y los videos pesan cientos de MB.
 */
export async function uploadContentFile(file: File): Promise<ContentFile> {
  const details = { fileName: file.name, mimeType: file.type || "application/octet-stream" };
  const { fileId, url, fields } = unwrap(
    await createContentFileUploadAction({ ...details, size: file.size }),
  );

  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.append(name, value);
  // S3 ignora lo que venga después del archivo: tiene que ser el último campo.
  body.append("file", file);

  let response: Response;
  try {
    response = await fetch(url, { method: "POST", body });
  } catch {
    throw new Error("No se pudo conectar con el almacenamiento. Revisa tu conexión e inténtalo de nuevo.");
  }
  if (!response.ok) {
    const code = /<Code>(.+?)<\/Code>/.exec(await response.text().catch(() => ""))?.[1];
    throw new Error(`El almacenamiento rechazó el archivo (${code ?? `error ${response.status}`})`);
  }

  return unwrap(await completeContentFileUploadAction({ ...details, fileId }));
}

/** Duración (segundos, redondeada) de un video local, leída en el navegador. */
function readVideoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(video.duration) ? Math.round(video.duration) : null);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    video.src = url;
  });
}

interface FileFieldProps {
  label: ReactNode;
  kind: Kind;
  file: ContentFile | null | undefined;
  onUploaded: (file: ContentFile, meta: { durationSec: number | null }) => void;
  /** Si existe, muestra "Quitar" (vuelve al placeholder / quita el campo). */
  onClear?: () => void;
  hint?: ReactNode;
  /** Texto cuando no hay archivo (por defecto, «Sin archivo»). */
  emptyLabel?: string;
  /** Texto del botón que quita el archivo (por defecto, «Quitar»). */
  clearLabel?: string;
}

export function FileField({
  label,
  kind,
  file,
  onUploaded,
  onClear,
  hint,
  emptyLabel = "Sin archivo",
  clearLabel = "Quitar",
}: FileFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const showPreview = file?.url && !file.isPlaceholder;

  async function handle(selected: File | undefined) {
    if (!selected) return;
    setUploading(true);
    try {
      const durationSec = kind === "video" ? await readVideoDuration(selected) : null;
      const uploaded = await uploadContentFile(selected);
      onUploaded(uploaded, { durationSec });
      toast.success(`${kind === "video" ? "Video" : "Imagen"} subido`, {
        description: "Se aplicará al guardar el step.",
      });
    } catch (error) {
      toast.error("No se pudo subir el archivo", { description: (error as Error).message });
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <FieldShell label={label} hint={hint}>
      <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-2.5">
        <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
          {showPreview && kind === "image" && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={file.url!} alt={file.originalName} className="size-full object-cover" />
          )}
          {showPreview && kind === "video" && (
            <video src={file.url!} className="size-full object-cover" muted preload="metadata" />
          )}
          {!showPreview &&
            (kind === "video" ? (
              <Film className="size-6 text-muted-foreground" />
            ) : (
              <ImageIcon className="size-6 text-muted-foreground" />
            ))}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12.5px] font-semibold">
            {file ? (file.isPlaceholder ? "Placeholder genérico (sin imagen propia)" : file.originalName) : emptyLabel}
          </p>
          {file && !file.isPlaceholder && (
            <p className="text-[11px] text-muted-foreground">
              {file.mimeType} · {(file.size / 1024 / 1024).toFixed(2)} MB
              {file.url && (
                <>
                  {" · "}
                  <a href={file.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                    abrir
                  </a>
                </>
              )}
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" disabled={uploading} onClick={() => input.current?.click()}>
              {uploading ? <Loader2 className="animate-spin" /> : <Upload />}
              {uploading ? "Subiendo…" : file && !file.isPlaceholder ? "Reemplazar" : "Subir"}
            </Button>
            {onClear && file && !file.isPlaceholder && (
              <Button type="button" size="sm" variant="ghost" disabled={uploading} onClick={onClear}>
                <X />
                {clearLabel}
              </Button>
            )}
          </div>
        </div>
        <input
          ref={input}
          type="file"
          accept={ACCEPT[kind]}
          className="hidden"
          onChange={(event) => void handle(event.target.files?.[0])}
        />
      </div>
    </FieldShell>
  );
}
