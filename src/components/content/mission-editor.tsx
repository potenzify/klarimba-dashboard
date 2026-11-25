"use client";

import { Languages, TriangleAlert } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { ContentFile, ContentMission, ContentRevision } from "@/lib/api/content-schemas";
import { localeName } from "@/lib/content/localized-videos";
import { sortLocales } from "@/lib/content/step-types";
import { missionGaps } from "@/lib/content/translations";
import { LocaleSwitcher } from "./locale-switcher";
import { MissionTextsForm } from "./mission-texts-form";
import { MissionTextsTranslationForm } from "./mission-texts-translation-form";
import { RevisionHistory } from "./revision-history";
import { StepEditor, type StepDraft } from "./step-editor";
import { StepList } from "./step-list";
import { StepTranslationEditor } from "./step-translation-editor";

type Tab = "steps" | "texts" | "history";
const TABS: Tab[] = ["steps", "texts", "history"];

interface MissionEditorProps {
  mission: ContentMission;
  revisions: { items: ContentRevision[]; total: number | null };
}

/**
 * Editor de una misión: steps (lista + editor), textos e historial. Con `?lang=`
 * distinto del español, steps y textos pasan a la corrección a mano de ese idioma.
 */
export function MissionEditor({ mission, revisions }: MissionEditorProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const tabParam = searchParams.get("tab") as Tab | null;
  const tab: Tab = tabParam && TABS.includes(tabParam) ? tabParam : "steps";
  const stepParam = searchParams.get("step");
  const locales = useMemo(() => sortLocales(mission.locales), [mission.locales]);
  const langParam = searchParams.get("lang");
  const lang = langParam && locales.includes(langParam) ? langParam : "es";
  const translating = lang !== "es";
  // Sin `textPaths` el API conectado es anterior a la edición por idioma.
  const supportsLocales = mission.steps.every((step) => step.textPaths !== undefined);

  const [draft, setDraft] = useState<StepDraft | null>(null);
  const [stepDirty, setStepDirty] = useState(false);
  const [textsDirty, setTextsDirty] = useState(false);
  const [uploaded, setUploaded] = useState<Record<string, ContentFile>>({});
  const dirty = stepDirty || textsDirty;

  const files = useMemo(() => ({ ...mission.files, ...uploaded }), [mission.files, uploaded]);
  const selectedStep =
    mission.steps.find((s) => s.id === stepParam) ?? (draft ? null : mission.steps[0] ?? null);
  const gaps = useMemo(
    () =>
      Object.fromEntries(
        locales.filter((locale) => locale !== "es").map((locale) => [locale, missionGaps(mission, locale)]),
      ),
    [locales, mission],
  );

  const setParams = useCallback(
    (changes: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(changes)) {
        if (value === null) params.delete(key);
        else params.set(key, value);
      }
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const confirmLeave = () =>
    (!dirty && !draft) ||
    window.confirm(
      draft && !dirty
        ? "El step nuevo todavía no se ha creado. ¿Descartarlo?"
        : "Hay cambios sin guardar. ¿Descartarlos?",
    );

  function resetDirty() {
    setStepDirty(false);
    setTextsDirty(false);
  }

  function selectStep(stepId: string) {
    if (stepId === selectedStep?.id && !draft) return;
    if (dirty && !window.confirm("Hay cambios sin guardar en este step. ¿Descartarlos?")) return;
    setDraft(null);
    resetDirty();
    setParams({ step: stepId });
  }

  function selectLang(next: string) {
    if (next === lang || !confirmLeave()) return;
    setDraft(null);
    resetDirty();
    setParams({ lang: next === "es" ? null : next });
  }

  function selectTab(next: string) {
    if (next === tab) return;
    if (dirty && !window.confirm("Hay cambios sin guardar. ¿Descartarlos?")) return;
    resetDirty();
    setParams({ tab: next === "steps" ? null : next });
  }

  // Aviso del navegador al cerrar/recargar con cambios sin guardar.
  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const registerFile = useCallback(
    (file: ContentFile) => setUploaded((current) => ({ ...current, [file.id]: file })),
    [],
  );
  const onStepDirtyChange = useCallback((value: boolean) => setStepDirty(value), []);
  const onTextsDirtyChange = useCallback((value: boolean) => setTextsDirty(value), []);
  const editSpanish = () => selectLang("es");

  return (
    <TooltipProvider>
      <Tabs value={tab} onValueChange={selectTab}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="steps">Steps ({mission.steps.length})</TabsTrigger>
            <TabsTrigger value="texts">Textos y celebración</TabsTrigger>
            <TabsTrigger value="history">Historial</TabsTrigger>
          </TabsList>
          {tab !== "history" && supportsLocales && locales.length > 1 && (
            <LocaleSwitcher locales={locales} value={lang} gaps={gaps} onChange={selectLang} />
          )}
        </div>

        {translating && tab !== "history" && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-primary/20 bg-secondary px-3 py-2 text-[12.5px] text-secondary-foreground">
            <Languages className="size-4 shrink-0" />
            <span>
              Estás corrigiendo la traducción al <strong>{localeName(lang)}</strong>
              {gaps[lang] ? ` · ${gaps[lang]} texto(s) por traducir en esta misión` : " · todo traducido"}.
            </span>
          </div>
        )}

        <TabsContent value="steps" className="flex flex-col gap-4">
          {!translating && mission.scoring && !mission.scoring.ok && (
            <div className="flex gap-2.5 rounded-xl border border-warning/30 bg-warning-soft p-3 text-[12.5px] text-warning">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-semibold">
                  El puntaje de esta misión no cuadra con las bandas de {mission.scoring.formatCode}:
                </p>
                <ul className="mt-1 list-disc pl-4">
                  {mission.scoring.issues.map((issue) => (
                    <li key={issue}>{issue}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          <div className="grid items-start gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
            <div className="lg:sticky lg:top-4">
              <StepList
                missionId={mission.id}
                steps={mission.steps}
                selectedId={draft ? null : (selectedStep?.id ?? null)}
                draft={draft}
                allowedStepTypes={mission.format.allowedStepTypes}
                locale={lang}
                onSelect={selectStep}
                onSelectDraft={() => undefined}
                onAddDraft={(next) => {
                  if (!confirmLeave()) return;
                  resetDirty();
                  setDraft(next);
                }}
              />
            </div>
            <div className="min-w-0">
              {translating && selectedStep ? (
                <StepTranslationEditor
                  key={`${selectedStep.id}-${selectedStep.version}-${lang}`}
                  step={selectedStep}
                  locale={lang}
                  files={files}
                  registerFile={registerFile}
                  onDirtyChange={onStepDirtyChange}
                  onEditSpanish={editSpanish}
                />
              ) : draft ? (
                <StepEditor
                  key={`draft-${draft.stepType}-${draft.position}`}
                  mission={mission}
                  step={null}
                  draft={draft}
                  files={files}
                  registerFile={registerFile}
                  onDirtyChange={onStepDirtyChange}
                  onCreated={(stepId) => {
                    setDraft(null);
                    setParams({ step: stepId });
                  }}
                  onCancelDraft={() => setDraft(null)}
                  onDeleted={() => undefined}
                  onEditLocale={selectLang}
                />
              ) : selectedStep ? (
                <StepEditor
                  key={`${selectedStep.id}-${selectedStep.version}`}
                  mission={mission}
                  step={selectedStep}
                  files={files}
                  registerFile={registerFile}
                  onDirtyChange={onStepDirtyChange}
                  onCreated={() => undefined}
                  onCancelDraft={() => undefined}
                  onDeleted={() => {
                    resetDirty();
                    setParams({ step: null });
                  }}
                  onEditLocale={selectLang}
                />
              ) : (
                <p className="rounded-xl border border-dashed bg-card p-8 text-center text-[12.5px] text-muted-foreground">
                  Esta misión no tiene steps. Añade uno desde la lista.
                </p>
              )}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="texts">
          {translating ? (
            <MissionTextsTranslationForm
              key={`${mission.texts.version}-${lang}`}
              mission={mission}
              locale={lang}
              onDirtyChange={onTextsDirtyChange}
              onEditSpanish={editSpanish}
            />
          ) : (
            <MissionTextsForm
              key={mission.texts.version}
              mission={mission}
              onDirtyChange={onTextsDirtyChange}
              onEditLocale={selectLang}
            />
          )}
        </TabsContent>

        <TabsContent value="history">
          <RevisionHistory
            key={`${revisions.items[0]?.id ?? "empty"}-${revisions.total}`}
            initial={revisions.items}
            total={revisions.total}
            filters={{ missionId: mission.id }}
          />
        </TabsContent>
      </Tabs>
    </TooltipProvider>
  );
}
