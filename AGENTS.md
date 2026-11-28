<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# AGENTS.md — Guía para agentes de IA

Última actualización: 2026-11-28

Klarimba Dashboard: backoffice web B2B de Klarimba. Lo usan el **Super Admin** de plataforma (`/admin`: clientes, partners, grants, entitlements) y los **owners / HR admins** de cada organización (`/org/:orgId`: usuarios, invitaciones, empresas hijas, licencias, configuración). Consume el API de `../klarimba-api` (NestJS); repo hermano, las features suelen tocar ambos.

Stack: Next.js 16.2 (App Router, Server Components, Server Actions, `proxy.ts`), React 19, TypeScript estricto, Tailwind v4 + shadcn/ui, iron-session, zod 4, react-hook-form, sonner, Playwright.

Contexto cross-repo (api/app/dashboard: contratos, roles, `hasAppAccess`, entitlement, decisiones vigentes): `../CLAUDE.md` del workspace (se carga solo). Contexto de dominio B2B (fuente de verdad): `../klarimba-api/docs/b2b-feature.md` (modelo) y `../klarimba-api/docs/b2b-guia-operativa.md` (operación). En este repo: `docs/frontend-phase1-map.md` (qué vista tiene backend y qué se oculta) y `docs/pendientes-integracion.md` (backlog cross-repo). `docs/dashboard.html` es el mockup estático de diseño, no documentación.

## Comandos

```bash
pnpm dev         # next dev → http://localhost:3000 (requiere el API en KLARIMBA_API_URL)
pnpm build       # next build
pnpm start       # next start (build de producción)
pnpm lint        # eslint
pnpm typecheck   # tsc --noEmit
pnpm e2e         # playwright test (ver Tests) · pnpm e2e:ui abre el runner
```

Variables de entorno (`.env.example` → `.env.local`, git-ignored): `KLARIMBA_API_URL` (con prefijo `/api/v1`; default `http://localhost:8080/api/v1`), `SESSION_SECRET` (≥32 caracteres, obligatorio), `E2E_EMAIL` / `E2E_PASSWORD` (solo e2e). Las valida zod en `src/lib/env.ts`; `proxy.ts` y `session.ts` leen `process.env` directo porque corren fuera de `server-only`.

## Estructura de `src/`

```
src/
├── proxy.ts                 # Guard de sesión + refresh proactivo del JWT (equivale a middleware en Next 16)
├── app/
│   ├── login/               # page + login-form (RHF) + actions.ts (server action)
│   ├── invite/[code]/       # pública: activar la cuenta de un admin invitado (registro + login) o aceptar con sesión
│   ├── reset-password/      # pública: código por correo → contraseña nueva
│   ├── (dashboard)/         # layout con sidebar; error/loading/not-found propios
│   │   ├── page.tsx         # "/" → redirige al primer contexto
│   │   ├── org/[orgId]/     # overview · users · invitations · settings · enterprise · companies · licenses
│   │   └── admin/           # backoffice SA: overview · clients (+[orgId]) · partners · content (panel de contenido) · kika (prompts de Kika)
│   ├── logout-action.ts, error.tsx, global-error.tsx, not-found.tsx, layout.tsx (Toaster)
├── components/ ui/ (shadcn) · layout/ (sidebar, page-header, error-state, auth-shell) · dashboard/ (table-pagination, status-pill, seat-usage-card) · brand/
├── components/content/     # editor del panel de contenido: formularios por tipo de step (step-forms/), editor por idioma (translation-fields, step-translation-editor, mission-texts-translation-form, locale-switcher), historial, import/export
├── components/kika/        # editor de los prompts de Kika (prompt-editor) e historial con revertir (prompt-history)
└── lib/ api/ (http, schemas, content-schemas, kika-schemas, auth, organizations, backoffice, content, kika) · content/ (step-types, validate, content-state, localized-videos, translations) · kika/ (placeholders) · session(.server).ts · env.ts · dashboard-context.ts · navigation.ts · permissions.ts · action-result.ts · format.ts · clipboard.ts
```

## Next 16: lo que difiere de tu memoria

- `src/proxy.ts` (export default `proxy` + `config.matcher`) reemplaza a `middleware.ts`.
- `params` y `searchParams` de las páginas son **Promise**: siempre `await` (p. ej. `org/[orgId]/users/page.tsx:22-33`).
- Los error boundaries reciben `unstable_retry`, no `reset` (`app/error.tsx`, `app/(dashboard)/error.tsx`, `app/global-error.tsx`).
- Ante cualquier duda de API, leer `node_modules/next/dist/docs/` antes de escribir código.

## Auth y contextos

- Login (`app/login/actions.ts`): `POST /auth/login` → `{accessToken, refreshAccessToken}` sellados en la cookie httpOnly `klarimba_session` (iron-session, TTL 14 días, `session.ts`). Los JWT nunca llegan al navegador. 400 y 401 del API se muestran como "Credenciales incorrectas" (`actions.ts:30`); `?next=` solo se sigue si empieza por `/` y no por `//` (anti open-redirect, `actions.ts:40`). La sesión se abre con `saveSessionTokens` (`session.server.ts`), que comparte con la activación de cuenta. El formulario no limita la contraseña a 20 caracteres (el registro admite 24 y el API no limita el login).
- `proxy.ts`: sin sesión → `/login?next=…`, salvo las páginas públicas `/invite/:code` y `/reset-password` (`isPublicPath`); con sesión en `/login` → `/`; si el access token expira en <60 s, renueva contra `POST /auth/refresh-token` con header `x-refresh-token` (`proxy.ts:31-32`, mismo contrato en `refreshTokenApi` de `lib/api/auth.ts`) y reescribe la cookie; si el refresh falla → `/login?expired=1` y borra la cookie. El logout envía `Authorization: Bearer` + `x-refresh-token` y destruye la sesión aunque el API falle.
- `getDashboardContexts()` (`lib/dashboard-context.ts`, envuelto en `React.cache`): `GET /me/organizations` + `GET /auth/me`. `superAdmin = me.platformRole === "SUPER_ADMIN"` (línea 72). Solo membresías `ACTIVE` con rol ≠ `MEMBER` generan contexto (74-79); por cada una consulta `/organizations/:id/entitlements` para decidir el modo (N+1 conocido).
- Modos (`lib/navigation.ts`): `DashboardMode = "company" | "peoplebasic" | "portfolio"` (PARTNER → portfolio; TENANT con add-on ENTERPRISE activo → company; si no → peoplebasic). El backoffice no es un modo: `ADMIN_NAV` aparte y `admin/layout.tsx:12` hace `notFound()` si no es super admin.
- `/` redirige al primer contexto de org o a `/admin` (`(dashboard)/page.tsx`). `requireOrgContext(orgId, modes?)` → `notFound()` si la org no es tuya o la vista no aplica al modo. Un 401 al resolver el layout → `/login?expired=1` (`(dashboard)/layout.tsx:22-23`).

## Alta de administradores y contraseña olvidada (páginas públicas)

Un administrador nuevo se activa **en el dashboard, sin la app** (contrato en `../klarimba-api/docs/b2b-feature.md` §6.7):

- El correo de invitación con rol administrativo trae el botón «Activar mi cuenta» → `/invite/<código>` (el API arma el enlace con su variable `DASHBOARD_URL`). La página lee `GET /invitations/:code/preview` y, **sin sesión**, muestra `activate-account-form.tsx`: nombre, apellido, contraseña (reglas del API: 8-24, mayúscula, número y símbolo, `newPasswordSchema`) y términos; fecha de nacimiento y género solo si `grantsAppAccess` (el API los exige entonces). `activateAccountAction` vuelve a leer el preview en el servidor (el correo sale de la invitación, no del formulario), llama a `POST /auth/register` con el código y hace login. **Con sesión**, ofrece `POST /invitations/redeem` o cerrar sesión si la invitación es para otro correo. Miembro, usada, inexistente o atada a teléfono → aviso.
- Quien ya tenía cuenta recibe del API un aviso con enlace a `/login`; el backoffice (`BootstrapAdminCard`) muestra el enlace de activación tras invitar, por si el correo no llega.
- `/reset-password`: correo → `POST /auth/forgot-password` (siempre OK, no revela si la cuenta existe) → código de 6 dígitos + contraseña nueva → `POST /auth/reset-password` (403 = código incorrecto o vencido) → `/login?reset=1`.
- Estos endpoints públicos se llaman con `Accept-Language: es` / `x-client-locale: es` (`SPANISH_HEADERS` en `lib/api/auth.ts`) para que correos y preferencias de la cuenta nueva salgan en español.

## Data fetching y server actions

- Solo desde el servidor: `apiFetch` / `apiFetchPage` (`lib/api/http.ts`, `server-only`) añaden `Authorization: Bearer` desde la cookie, envían `cache: "no-store"`, desenvuelven `{ data, pagination, metadata }` y validan `data` con el zod `schema` obligatorio. Fallo de zod → `ApiError(500, …, "SchemaMismatch")` con `console.error` de los issues (145-155); red caída → `ApiError(503)`; `pagination` se parsea tolerante (`null` si no llega). Los wrappers tipados viven en `lib/api/{auth,organizations,backoffice}.ts`; los schemas en `lib/api/schemas.ts`.
- Server actions devuelven `ActionResult<T>` (`{ok:true,data?} | {ok:false,error}`, `lib/action-result.ts`). `toActionError(error)` se llama **solo desde el `catch`**: ante 401 hace `redirect("/login?expired=1")`, y `redirect` lanza `NEXT_REDIRECT`, que un `try` se tragaría (8-16). Otros errores no-`ApiError` se relanzan.
- Cliente: formularios con react-hook-form + `zodResolver` sobre los input schemas de `schemas.ts`; resultado por toast de sonner (`<Toaster>` en `app/layout.tsx`). `form.watch()` en varios formularios genera warnings del React Compiler en `pnpm lint`: aceptados (no migrar de pasada).

## Panel de contenido (`/admin/content`)

Solo Super Admin. Edita en sitio el contenido sembrado del API (`/backoffice/content`, módulo `content-admin`; doc de reglas en `../klarimba-api/docs/content-admin-panel.md`): mundos y mapas (nombre), misiones (nombre, mood, celebratoria) y steps (formulario por tipo en `components/content/step-forms/`, que sigue los tipos de los seeders del API, o JSON avanzado). El español es el original: da la estructura y, al guardarlo, el API retraduce en/it lo que cambió. Si Google falla (`Translation Failed`), `saveWithTranslation` ofrece reintentar en modo `SKIP`. Si se corrigieron textos ya traducidos, el desplegable de «Guardar» (`spanish-save-button.tsx`) ofrece `KEEP` («conservando las traducciones», para erratas sin pisar lo revisado a mano).

**Edición por idioma** (desde 2026-11-25): el selector de idioma del editor de la misión (`?lang=it`, `locale-switcher.tsx`) cambia steps y textos a la corrección a mano de ese idioma. Cada texto aparece al lado de su español (`translation-fields.tsx`), con un estado por texto («Sin traducir», «Igual que el español», «Modificado») y una sugerencia de Google por texto o para todo lo pendiente (`suggestTranslationsAction`, no guarda). Al guardar se manda solo ese idioma: `PATCH .../translations/:locale` con las rutas cambiadas. Qué textos son traducibles lo dice el API (`textPaths` de cada step); `lib/content/translations.ts` expande esas rutas sobre el español y les pone la etiqueta del formulario. La estructura (añadir, borrar o reordenar steps, opciones, puntajes, imágenes) solo se edita en español. Sin `textPaths` (API anterior) el selector no aparece. Los idiomas salen de `mission.locales`; los que no ofrece la app (`APP_LOCALES`, hoy es/it) se marcan «oculto». Los nombres de mundos y mapas se corrigen por idioma en `rename-form.tsx`.

Los steps de video (`mindful_media`) tienen además un video y una duración propios por idioma: la sección «Video en otros idiomas» (`components/content/localized-video-fields.tsx`) los sube desde el español (viajan en `localizedMedia`) y también desde la vista de ese idioma (viajan en `media`). Los idiomas ofrecidos están en `VIDEO_LOCALES` (`lib/content/step-types.ts`), hoy solo italiano, y un idioma sin video propio usa el del español. Toda escritura manda la `version` del GET (409 si otro guardó antes, también en otro idioma). Historial y revertir en la pestaña Historial y en `/admin/content/history`.

Dos excepciones a las convenciones de abajo, a propósito:
- **Subida de archivos** (`uploadContentFile`, en `components/content/file-field.tsx`): es el único `fetch` a otro host desde un componente cliente. El navegador sube el archivo **directamente al bucket público** con un POST firmado; dos server actions piden la autorización al API y confirman al terminar. No puede pasar por el servidor: en Vercel una función no admite cuerpos de más de 4,5 MB (413 `FUNCTION_PAYLOAD_TOO_LARGE`, no se puede ampliar) y el nginx de `api.dev` también los corta. Exige CORS con `POST` en el bucket (terraform `modules/s3`); sin él, el navegador da error de conexión aunque el archivo llegue.
- **Schemas** del panel en `lib/api/content-schemas.ts` (no en `schemas.ts`) porque también los importan componentes cliente para tipar; el contenido de los steps se valida como objeto libre (el contrato por tipo lo valida el API).

Las fechas del panel se pintan con `LocalDateTime` (zona del navegador) para no discrepar con el render del servidor.

## Prompts de Kika (`/admin/kika`)

Solo Super Admin (desde 2026-11-28). Edita las instrucciones que sigue Kika, que antes solo se cambiaban en el código del API (`/backoffice/kika/prompts`, módulo `kika`; contrato y reglas en `../klarimba-api/PLATFORM.md` § Prompts editables desde el dashboard). Dos prompts, uno por pestaña (`?prompt=coaching`): el del chat permanente, que es un texto fijo sin marcadores, y el de la sesión de coaching (misión 15), que es una plantilla con marcadores `{{nombre}}`.

- `components/kika/prompt-editor.tsx`: el texto en uso (el publicado o, si aún no hay ninguno, el del código; «Cargar el texto original» lo trae al editor sin publicar), una nota opcional y «Publicar versión nueva» con confirmación. Avisa en la propia pantalla de que el cambio llega a todos los usuarios al instante, de que **publicar el chat reinicia las conversaciones abiertas** y de que el texto incluye las reglas de seguridad de Kika; si la palabra «seguridad» desaparece del texto, la confirmación lo señala (aviso, no bloqueo).
- Marcadores: la lista de la derecha sale del API (`placeholders` del GET: nombre, significado, obligatorio, «frase fija» si la redacta el API). `lib/kika/placeholders.ts` replica la validación del API para avisar mientras se escribe; **el API es la autoridad** y sus errores (422 `Invalid Kika Prompt`, `metadata.errors`) se muestran junto al editor. Si la regla cambia en el API, replicarla aquí.
- Toda publicación manda `baseVersion` (la versión que se cargó): 409 `Kika Prompt Version Conflict` si otra persona publicó antes. Un texto igual al vigente no se publica (409 `Kika Prompt Unchanged`).
- `components/kika/prompt-history.tsx`: versión, autor, fecha y tamaño, «Ver texto» y «Revertir» con confirmación. Revertir publica el texto antiguo como versión nueva; la que está en uso no ofrece revertir.
- Schemas en `lib/api/kika-schemas.ts` (aparte de `schemas.ts`, como los del panel de contenido, porque los importan componentes cliente). **Depende del API**: sin los endpoints la página da error; desplegar antes el API.

## Tablas y paginación

Paginación de servidor con `PAGE_SIZE = 20` por vista (users, invitations, admin/clients, admin/partners), estado en la URL: `?page=` (1-based) y filtros `?status=` (users, invitations) / `?type=` (clients). Los contadores de chips y KPIs son sondas `limit=1` que leen `pagination.total` (`countOrganizationUsers`, `countInvitations`, `countBackofficeOrganizations`). `TablePagination` (`components/dashboard/table-pagination.tsx`) degrada a un aviso de posible truncamiento si `pagination` es `null`.

## Permisos (gotcha cross-repo)

`src/lib/permissions.ts` es una **réplica manual** de la matriz rol × permiso × scope (`own` / `parent`) de `../klarimba-api/src/modules/organizations/domain/services/organization-permission.service.ts`. Solo decide qué mostrar; el API es la autoridad. Si la matriz cambia en el API, replicarla aquí. Roles de organización: `COMPANY_OWNER`, `HR_ADMIN`, `MEMBER` (sin consola en fase 1); rol de plataforma: `SUPER_ADMIN`.

## Contrato del API que se asume

- Prefijo `/api/v1` en `KLARIMBA_API_URL`; respuestas envueltas en `{ data, pagination?, metadata? }`.
- Errores: 422 con `message[]` de class-validator (`{property, constraints}`) → `http.ts` los aplana en un string; errores de dominio `{ message, error, metadata }`.
- Fechas ISO string **o** unix (segundos/millis): schemas con `z.union([z.string(), z.number()])` y `lib/format.ts` (`parseApiDate`, `formatApiDate` en es-CO).
- `pagination` puede faltar (API sin desplegar): la UI degrada, no rompe.

## shadcn/ui

`components.json`: style `radix-nova`, monopaquete `radix-ui`, iconos lucide, CSS en `src/app/globals.css`, alias `@/components`, `@/lib`, `@/components/ui`. El alias `hooks: "@/hooks"` está declarado pero `src/hooks/` no existe (créalo si un componente lo necesita). Añadir componentes con `pnpm dlx shadcn add <componente>`; los generados van a `src/components/ui/`.

## Tests

- No hay runner de unit tests (pendiente decidir Vitest/Jest, ver `docs/pendientes-integracion.md` §2.2).
- E2E Playwright (`e2e/`, `playwright.config.ts`): 7 tests (5 en `users.spec.ts`, 2 en `invitations.spec.ts`), chromium, `workers: 1`. `webServer` ejecuta `pnpm build && pnpm start` en `:3000`. Corre contra un API **real** (dev) y **escribe** (crea/revoca invitaciones y códigos; correos a `@example.com`): nunca apuntar a producción. Sin `E2E_EMAIL`/`E2E_PASSWORD` la suite se salta con `test.skip`.

## Convenciones

- UI hardcodeada en español (sin i18n); docs en español; commits Conventional Commits en inglés (`feat(scope): …`), como en el historial.
- Nada de `fetch` al API desde componentes cliente: los datos entran por Server Components y las mutaciones por server actions.
- Toda respuesta nueva del API necesita su schema zod en `schemas.ts` (o `content-schemas.ts` para el panel de contenido) y un wrapper en `lib/api/`.

## Gotchas

- Al cambiar el contrato del API (campos, matriz de permisos, envelope) buscar la contraparte en `../klarimba-api` y viceversa; `docs/pendientes-integracion.md` registra lo que sigue abierto entre ambos repos.
- `SESSION_SECRET` <32 chars lanza en `getSessionOptions()` en tiempo de request, no en build. La cookie sellada guarda ambos JWT: si supera ~4 KB el navegador la descarta en silencio; `warnIfSessionCookieTooLarge` avisa por log tras login y refresh.
- `(dashboard)/loading.tsx` abre el stream antes de que un `page.tsx` llame a `notFound()`: `/org/<uuid-inexistente>` responde 200 con `noindex` aunque la UI muestre el not-found.
- El comentario de `admin/layout.tsx:5` ("detectado por sondeo del API") está desactualizado: hoy se lee `platformRole` de `/auth/me`.
- `pnpm e2e` levanta el build de producción (no `next dev`) porque el overlay de errores de Next se interpone con los diálogos (`playwright.config.ts:37-39`).
