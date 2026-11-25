"use client";

import { ChevronDown, Languages, Loader2, Save, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { TranslationMode } from "@/lib/api/content-schemas";

interface SpanishSaveButtonProps {
  label: string;
  saving: boolean;
  disabled: boolean;
  /**
   * Textos ya traducidos que se corrigieron en español. Si hay alguno, se ofrece
   * guardar conservando su traducción (modo KEEP) en vez de retraducirlos.
   */
  editedTexts: number;
  onSave: (mode: TranslationMode) => void;
}

/**
 * Guardar del español. Por defecto retraduce con Google lo que cambió (AUTO);
 * si se corrigieron textos ya traducidos, el desplegable permite conservar sus
 * traducciones (KEEP), p. ej. para una errata o tras revisar el italiano a mano.
 */
export function SpanishSaveButton({ label, saving, disabled, editedTexts, onSave }: SpanishSaveButtonProps) {
  const icon = saving ? <Loader2 className="animate-spin" /> : <Save />;
  if (editedTexts === 0) {
    return (
      <Button size="sm" onClick={() => onSave("AUTO")} disabled={disabled || saving}>
        {icon}
        {label}
      </Button>
    );
  }
  return (
    <div className="flex items-center">
      <Button
        size="sm"
        className="rounded-r-none"
        onClick={() => onSave("AUTO")}
        disabled={disabled || saving}
      >
        {icon}
        {label}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="sm"
            className="rounded-l-none border-l border-l-primary-foreground/25 px-1.5"
            disabled={disabled || saving}
            aria-label="Más formas de guardar"
          >
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-80">
          <DropdownMenuLabel className="text-[11.5px] font-normal text-muted-foreground">
            Corregiste {editedTexts} texto(s) que ya estaban traducidos. ¿Qué hacemos con los otros
            idiomas?
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="items-start gap-2.5 py-2" onSelect={() => onSave("AUTO")}>
            <Languages className="mt-0.5" />
            <span className="flex flex-col gap-0.5">
              <span className="text-[12.5px] font-semibold">Guardar y retraducir</span>
              <span className="text-[11.5px] text-muted-foreground">
                Google vuelve a traducir esos textos. Úsalo si cambió el sentido.
              </span>
            </span>
          </DropdownMenuItem>
          <DropdownMenuItem className="items-start gap-2.5 py-2" onSelect={() => onSave("KEEP")}>
            <ShieldCheck className="mt-0.5" />
            <span className="flex flex-col gap-0.5">
              <span className="text-[12.5px] font-semibold">Guardar conservando las traducciones</span>
              <span className="text-[11.5px] text-muted-foreground">
                Para erratas o retoques: el italiano y el inglés de esos textos no cambian (tampoco
                lo corregido a mano). Lo nuevo sí se traduce.
              </span>
            </span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
