"use client";

import { Eye, Loader2, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  getKikaPromptVersionAction,
  listKikaPromptVersionsAction,
  revertKikaPromptAction,
} from "@/app/(dashboard)/admin/kika/actions";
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { KikaPromptSlug, KikaPromptVersion } from "@/lib/api/kika-schemas";

interface PromptHistoryProps {
  promptKey: KikaPromptSlug;
  initial: KikaPromptVersion[];
  total: number | null;
  restartsOpenConversations: boolean;
  pageSize?: number;
}

const author = (version: KikaPromptVersion) =>
  version.actor?.name ?? version.actor?.email ?? "Usuario eliminado";

/**
 * Historial de versiones de un prompt con «ver texto» y «revertir». El padre lo
 * monta con una `key` ligada a la versión más reciente: al publicar o revertir
 * se reinicia la lista.
 */
export function PromptHistory({
  promptKey,
  initial,
  total,
  restartsOpenConversations,
  pageSize = 20,
}: PromptHistoryProps) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [count, setCount] = useState(total);
  const [loading, startLoad] = useTransition();
  const [reverting, startRevert] = useTransition();
  const [detail, setDetail] = useState<KikaPromptVersion | null>(null);
  const [loadingDetail, setLoadingDetail] = useState<number | null>(null);

  function loadMore() {
    startLoad(async () => {
      const result = await listKikaPromptVersionsAction({
        key: promptKey,
        limit: pageSize,
        offset: items.length,
      });
      if (result.ok && result.data) {
        setItems((current) => [...current, ...result.data!.items]);
        setCount(result.data.total);
      } else if (!result.ok) {
        toast.error("No se pudo cargar el historial", { description: result.error });
      }
    });
  }

  async function openDetail(version: number) {
    setLoadingDetail(version);
    const result = await getKikaPromptVersionAction({ key: promptKey, version });
    setLoadingDetail(null);
    if (result.ok && result.data) setDetail(result.data);
    else if (!result.ok) toast.error("No se pudo cargar la versión", { description: result.error });
  }

  function revert(version: KikaPromptVersion) {
    startRevert(async () => {
      const result = await revertKikaPromptAction({ key: promptKey, version: version.version });
      if (result.ok) {
        toast.success(`Kika vuelve al texto de la versión ${version.version}`, {
          description: result.data ? `Publicado como versión ${result.data.version}.` : undefined,
        });
        router.refresh();
      } else {
        toast.error("No se pudo revertir", { description: result.error, duration: 10_000 });
      }
    });
  }

  if (items.length === 0) {
    return (
      <p className="rounded-xl border border-dashed bg-card p-6 text-center text-[12.5px] text-muted-foreground">
        Todavía no se ha publicado ninguna versión desde aquí.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <ol className="flex flex-col divide-y rounded-xl border bg-card">
        {items.map((version) => (
          <li key={version.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-bold">Versión {version.version}</span>
                {version.isActive && <StatusPill tone="green">En uso</StatusPill>}
                {version.revertedFromVersion !== null && (
                  <StatusPill tone="grey">Vuelta a la versión {version.revertedFromVersion}</StatusPill>
                )}
                {version.note && version.revertedFromVersion === null && (
                  <span className="truncate text-[12.5px]">{version.note}</span>
                )}
              </div>
              <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                <LocalDateTime value={version.createdAt} /> · {author(version)} ·{" "}
                {version.contentLength.toLocaleString("es-CO")} caracteres
              </p>
            </div>
            <div className="flex gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                disabled={loadingDetail === version.version}
                onClick={() => void openDetail(version.version)}
              >
                {loadingDetail === version.version ? <Loader2 className="animate-spin" /> : <Eye />}
                Ver texto
              </Button>
              {!version.isActive && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="outline" size="sm" disabled={reverting}>
                      <Undo2 />
                      Revertir
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>¿Volver a la versión {version.version}?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Kika volverá a usar el texto de la versión {version.version} con todos los
                        usuarios, de inmediato. Se publica como una versión nueva, así que la actual
                        sigue en el historial.{" "}
                        {restartsOpenConversations
                          ? "Las conversaciones abiertas se reiniciarán en su siguiente mensaje."
                          : "Se aplica a las sesiones de coaching que se abran a partir de ahora."}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                      <AlertDialogAction onClick={() => revert(version)}>Revertir</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>
          </li>
        ))}
      </ol>
      {count !== null && items.length < count && (
        <Button variant="outline" size="sm" className="self-center" disabled={loading} onClick={loadMore}>
          {loading && <Loader2 className="animate-spin" />}
          Cargar más ({count - items.length})
        </Button>
      )}

      <Dialog open={Boolean(detail)} onOpenChange={(open) => !open && setDetail(null)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Versión {detail?.version}</DialogTitle>
            <DialogDescription>
              {detail && (
                <>
                  <LocalDateTime value={detail.createdAt} /> · {author(detail)}
                  {detail.note ? ` · ${detail.note}` : ""}
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <pre className="max-h-[65vh] overflow-auto rounded-lg border bg-muted/40 p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap">
            {detail?.content}
          </pre>
        </DialogContent>
      </Dialog>
    </div>
  );
}
