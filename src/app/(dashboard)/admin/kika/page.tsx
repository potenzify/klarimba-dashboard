import Link from "next/link";
import { PromptEditor } from "@/components/kika/prompt-editor";
import { PromptHistory } from "@/components/kika/prompt-history";
import { PageHeader } from "@/components/layout/page-header";
import { getKikaPrompt, listKikaPromptVersions } from "@/lib/api/kika";
import { KIKA_PROMPT_KEYS, type KikaPromptSlug } from "@/lib/api/kika-schemas";
import { cn } from "@/lib/utils";

const HISTORY_PAGE_SIZE = 20;

const PROMPTS: Record<KikaPromptSlug, { tab: string; summary: string }> = {
  chat: {
    tab: "Chat de Kika",
    summary:
      "Las instrucciones del chat permanente (la pestaña de Kika en la app): quién es Kika, cómo habla, qué recomienda y sus reglas de seguridad. Los datos de cada persona le llegan aparte, no van en este texto.",
  },
  coaching: {
    tab: "Coaching (misión 15)",
    summary:
      "Las instrucciones de la sesión de coaching que cierra cada mapa. Es una plantilla: los marcadores entre llaves dobles se sustituyen por los datos de la persona y de su recorrido al abrir la sesión.",
  },
};

function resolveKey(value: string | string[] | undefined): KikaPromptSlug {
  const candidate = Array.isArray(value) ? value[0] : value;
  return KIKA_PROMPT_KEYS.find((key) => key === candidate) ?? "chat";
}

export default async function KikaPromptsPage({
  searchParams,
}: {
  searchParams: Promise<{ prompt?: string | string[] }>;
}) {
  const key = resolveKey((await searchParams).prompt);
  const [prompt, versions] = await Promise.all([
    getKikaPrompt(key),
    listKikaPromptVersions(key, { limit: HISTORY_PAGE_SIZE }),
  ]);

  return (
    <>
      <PageHeader
        title="Kika"
        description="Edita las instrucciones que sigue Kika. Cada publicación queda en el historial con su autor y se puede revertir."
      />

      <nav className="mb-5 inline-flex rounded-lg border bg-card p-1" aria-label="Prompt de Kika">
        {KIKA_PROMPT_KEYS.map((item) => (
          <Link
            key={item}
            href={item === "chat" ? "/admin/kika" : `/admin/kika?prompt=${item}`}
            aria-current={item === key ? "page" : undefined}
            className={cn(
              "rounded-md px-3.5 py-1.5 text-[13px] font-semibold transition-colors",
              item === key
                ? "bg-secondary text-primary"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {PROMPTS[item].tab}
          </Link>
        ))}
      </nav>

      <p className="mb-5 max-w-3xl text-[13px] text-muted-foreground">{PROMPTS[key].summary}</p>

      {/* La `key` reinicia el editor y el historial cuando cambia el prompt o se publica una versión. */}
      <PromptEditor key={`editor-${key}-${prompt.versionLabel}`} promptKey={key} prompt={prompt} />

      <section className="mt-10">
        <h2 className="mb-1 text-[16px] font-bold tracking-tight">Historial</h2>
        <p className="mb-3 text-[12.5px] text-muted-foreground">
          Versiones publicadas de este prompt. Revertir publica el texto antiguo como una versión
          nueva: el historial nunca se reescribe.
        </p>
        <PromptHistory
          key={`history-${key}-${versions.items[0]?.id ?? "empty"}`}
          promptKey={key}
          initial={versions.items}
          total={versions.pagination?.total ?? null}
          restartsOpenConversations={prompt.restartsOpenConversations}
          pageSize={HISTORY_PAGE_SIZE}
        />
      </section>
    </>
  );
}
