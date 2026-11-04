"use client";

import type { ContentFile } from "@/lib/api/content-schemas";
import { localeName, type LocalizedVideo, type LocalizedVideos } from "@/lib/content/localized-videos";
import { FormSection, NumberField } from "./fields";
import { FileField } from "./file-field";

interface LocalizedVideoFieldsProps {
  locales: readonly string[];
  videos: LocalizedVideos;
  files: Record<string, ContentFile>;
  registerFile: (file: ContentFile) => void;
  onChange: (locale: string, video: LocalizedVideo | null) => void;
}

/** Video propio de cada idioma en un step de video (el del español está en el formulario). */
export function LocalizedVideoFields({
  locales,
  videos,
  files,
  registerFile,
  onChange,
}: LocalizedVideoFieldsProps) {
  if (locales.length === 0) return null;
  return (
    <FormSection
      title="Video en otros idiomas"
      description="Opcional. Un idioma sin video propio usa el video en español."
    >
      {locales.map((locale) => {
        const video = videos[locale];
        const name = localeName(locale);
        return (
          <div key={locale} className="flex flex-col gap-3">
            <FileField
              label={`Video en ${name}`}
              kind="video"
              file={video ? files[video.mediaId] : null}
              emptyLabel="Sin video propio: usa el video en español"
              clearLabel="Usar el video en español"
              hint="MP4, MOV o WEBM (máx. 600 MB). Al subirlo se rellena la duración."
              onUploaded={(file, { durationSec }) => {
                registerFile(file);
                onChange(locale, { mediaId: file.id, ...(durationSec ? { durationSec } : {}) });
              }}
              onClear={() => onChange(locale, null)}
            />
            {video && (
              <NumberField
                label={`Duración en ${name} (segundos)`}
                value={video.durationSec}
                min={0}
                onChange={(durationSec) => onChange(locale, { mediaId: video.mediaId, durationSec })}
                className="max-w-48"
              />
            )}
          </div>
        );
      })}
    </FormSection>
  );
}
