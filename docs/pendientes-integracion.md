# Pendientes de integración — Backend y Frontend

> Última actualización: 2026-11-28 · Fuente de verdad (la copia de klarimba-api
> fue eliminada; este archivo es el único que se mantiene).
>
> Backlog para que el dashboard quede plenamente integrado y funcionando.
> Complementa [frontend-phase1-map.md](./frontend-phase1-map.md) (qué se conecta en fase 1)
> y el README (arquitectura). Los hallazgos de backend están **verificados
> leyendo el código de `../klarimba-api`**, no solo su documentación.

Prioridades: 🔴 bloqueante o degrada la experiencia hoy · 🟡 importante, hay
workaround · 🟢 mejora / fase 2.

---

## 1. Cambios necesarios en el backend (`klarimba-api`)

### 1.1 ✅ RESUELTO — `platformRole` expuesto en `/auth/me`

- **Estado**: implementado en el API (`AuthMeSerializer` expone `platformRole`,
  `src/modules/auth/presentation/serializers/auth-me.serializer.ts:101`; el
  guard lo lee fresco de DB vía `JwtStrategy` en cada request).
- **Frontend**: ya migrado — [dashboard-context.ts](../src/lib/dashboard-context.ts)
  lee `platformRole` de `/auth/me`; el sondeo `isSuperAdmin()` fue eliminado de
  [backoffice.ts](../src/lib/api/backoffice.ts).

### 1.2 ✅ RESUELTO — `PATCH /organizations/:orgId` para el Company Owner

- **Estado**: implementado en el API (`organization-admin.controller.ts:89`,
  `@OrganizationProtected(MANAGE_ORGANIZATION)`, DTO restringido a `{ name }`).
  El frontend ya llama a esa ruta; el rename funciona.
- **Frontend**: fallback del 404 eliminado de `renameOrganizationAction`;
  `updateOrganization` org-scoped ahora tipa solo `{ name }`. Nota: `status` NO
  se acepta en la ruta org-scoped (la whitelist del ValidationPipe lo descarta
  en silencio); cambiar el estado sigue siendo solo backoffice.

### 1.2b ✅ RESUELTO (2026-07-21) — contrato de `GET /organizations/:orgId/users`

- **Era el bloqueante real de fase 1**: la vista consolidada omitía `id` (todas
  las filas), `identifier` (filas de membresía) y `membershipId` (filas de
  invitación) — `JSON.stringify` elimina claves `undefined` y
  `organizationUserSchema` del dashboard las exige presentes → toda la página
  de Usuarios moría con SchemaMismatch en el primer render.
- **Fix aplicado en el API**: `OrganizationUserView` ahora declara todas las
  claves como requeridas-nullable (el compilador fuerza el contrato) y los
  mappers de `list-organization-users.useCase.ts` emiten `null` explícito;
  `id` = id de la membresía o de la invitación según la fuente.

### 1.2c ✅ RESUELTO (2026-07-29) — `invitationCode` en `GET /organizations/:orgId/users`

- **Necesidad**: el correo de invitación que envía el API **no lleva link, lleva
  el código** (`mail/organizations/invitation.hbs` lo imprime en grande). Para
  que el equipo pueda repartirlo a mano cuando el correo no llega, la consola
  necesita mostrarlo y copiarlo desde la tabla de Usuarios.
- **Cambio aplicado en el API**: `OrganizationUserView` declara
  `invitationCode: string | null`, el mapper de invitaciones emite
  `invitation.code` y el de membresías `null` (ya canjeada), y
  `OrganizationUserSerializer` lo expone. Evita que el frontend tenga que
  cruzar `/users` con `/invitations` (dos listados con paginación
  independiente).
- **Frontend**: columna "Código" con copia al portapapeles en
  [users-table.tsx](../src/app/(dashboard)/org/%5BorgId%5D/users/users-table.tsx).
  El campo se valida como `nullish` en `organizationUserSchema` —a diferencia
  del resto del contrato, que es requerido-nullable— para que un API sin
  desplegar degrade la columna en vez de tumbar la página.

### 1.3 🟡 Bootstrap del primer admin de una hija por el partner

- **Hoy**: `POST .../admins` es solo backoffice. La ARL crea la empresa hija y
  le asigna licencias, pero el primer administrador lo debe activar Klarimba.
- **Impacto**: el flujo "Crear empresa cliente" del mockup incluía "Invitar al
  Company Admin"; en fase 1 ese campo se omitió y la vista lo comunica con una
  nota ([companies/page.tsx](../src/app/(dashboard)/org/%5BorgId%5D/companies/page.tsx)).
- **Cambio propuesto** (decisión abierta №2 del mapa): permitir
  `POST /organizations/:childId/admins` con scope `parent` y permiso
  `MANAGE_CHILDREN` (encaja en la matriz: es estructura, no gestión de
  personas existentes).
- **Al implementarse**: añadir el campo "Invitar al Company Admin" al diálogo
  [create-company-dialog.tsx](../src/app/(dashboard)/org/%5BorgId%5D/companies/create-company-dialog.tsx)
  y una acción en `actions.ts`.

### 1.4 ✅ RESUELTO (2026-07-29) — Paginación real en los listados

- **Cambio aplicado en el API**: los siete GET de listado B2B (`.../users`,
  `.../invitations`, `.../members`, `.../audit-log` en ambos scopes,
  `GET /backoffice/organizations`, `.../seat-grants`) pueblan
  `pagination: { total, limit, offset }` en el envelope. Mecánica: los
  repositorios pasan a `findAndCount`, los use cases dejan la paginación en el
  store CLS (`setResponsePagination`, `src/shared/app/pagination/`) y el
  `ResponseInterceptor` — que siempre la leyó de ahí — por fin la encuentra.
  En `/users` (vista consolidada) el total suma membresías filtradas +
  invitaciones pendientes. Swagger la documenta vía `PagePaginationSerializer`
  (el decorador `@Serializer` ahora acepta una clase en `withPagination`).
- **Cambio de orden**: `GET /backoffice/organizations` pasa de `createdAt ASC`
  a `DESC` — era el único listado ASC del módulo y con paginación real las
  altas recientes deben vivir en la página 1 (el overview depende de esto).
- **Frontend**: `apiFetchPage` expone `{ items, pagination }`
  ([http.ts](../src/lib/api/http.ts)); Usuarios, Clientes y Partners paginan
  en servidor con `?page=` ([TablePagination](../src/components/dashboard/table-pagination.tsx));
  los contadores de chips y los KPIs del overview usan sondas `limit=1` que
  leen `pagination.total` en vez de contar 100 filas en memoria. Si el API no
  envía `pagination` (sin desplegar), la vista degrada: chips sin número,
  KPIs en "—" y un aviso de posible truncamiento en lugar del navegador de
  páginas — verificado contra el API dev sin el cambio.
- **Despliegue**: API primero. Con el API viejo el dashboard funciona en modo
  degradado; al desplegar el API la paginación aparece sola.

### 1.5 ✅ RESUELTO — Contrato del refresh token y logout (header `x-refresh-token`)

- **Estado**: `RefreshTokenGuard` del API lee el refresh token de
  `headers['x-refresh-token']` (`src/modules/auth/presentation/guards/refresh-token.guard.ts:24-28`)
  y lo usan `POST /auth/refresh-token` y `POST /auth/logout`.
- **Frontend**: alineado — envía solo ese header en el refresh proactivo
  ([src/proxy.ts](../src/proxy.ts) `refreshTokens`) y en `refreshTokenApi`
  ([src/lib/api/auth.ts](../src/lib/api/auth.ts)); el logout añade además
  `Authorization: Bearer` porque el API exige ambos tokens. Las cookies
  `refreshAccessToken`/`refreshToken` que se enviaban "por si acaso" ya no
  existen.
- **Pendiente: prueba e2e del refresh** — el flujo completo (token a <60 s de
  expirar → `proxy.ts` renueva y reescribe la cookie) no se ha ejercitado
  end-to-end; requiere el API corriendo y un token cerca de expirar.

### 1.6 🟡 Evitar el N+1 al resolver el modo del switcher

- **Hoy**: para decidir `company` vs `peoplebasic` el frontend llama a
  `GET /organizations/:orgId/entitlements` **por cada organización** del
  usuario ([dashboard-context.ts](../src/lib/dashboard-context.ts)), en cada
  render del layout.
- **Cambio propuesto** (una de dos):
  - incluir los entitlements activos (o un flag `hasEnterprise`) en la
    `organization` embebida de `GET /me/organizations`, o
  - un endpoint agregado `GET /me/consoles` que devuelva membresía + tipo +
    entitlements de una vez.
- **Al implementarse**: eliminar `resolveOrgContext()` del frontend.

### 1.7 🟢 Campo NIT / identificación fiscal en `Organization`

Decisión abierta №3 del mapa: columna nullable + migración + exponer en
serializer/DTOs. El mockup lo dibuja en el alta de empresas (ARL y SA); hoy el
frontend lo omite. Al añadirse: campo opcional en
`create-company-dialog.tsx` y `create-client-dialog.tsx`.

### 1.8 🟢 Contacto administrativo de la empresa hija

Decisión abierta №1 del mapa: la columna "Company Admin" del portfolio se
eliminó porque el split de privacidad impide que la ARL liste miembros de la
hija. Si producto la quiere, definir en el API un campo acotado (p. ej.
`adminContact` en el summary de la hija) que no exponga el listado de
miembros.

### 1.9 🟢 Normalizar fechas del API

Las fechas llegan a veces como ISO string y a veces como unix timestamp. El
frontend lo tolera (`z.union([z.string(), z.number()])` +
[format.ts](../src/lib/format.ts)), pero unificar a ISO 8601 simplificaría
todos los clientes.

### 1.10 🟢 Auditoría global de plataforma

Hoy el audit-log existe **por organización**. El mockup de Super Admin dibuja
una vista de auditoría global; en fase 1 se muestra dentro del detalle de cada
cliente. Si se quiere la vista global: endpoint
`GET /backoffice/audit-log` con filtros (actor, tipo de evento, rango).

### 1.11 🟢 Backend diferido que desbloquea el resto del mockup (fase 2+)

Sin esto, las vistas seguirán ocultas (ver [frontend-phase1-map.md](./frontend-phase1-map.md)):

| Bloque | Vistas del mockup que desbloquea |
|---|---|
| Equipos y sedes (entidades + membresías por equipo) | Equipos y sedes, columnas Equipo/Sede en Usuarios, "Cambiar de equipo", selects del modal de invitación, perfil Manager |
| Métricas de engagement (WAU/MAU, retención, "último acceso") | Engagement, KPIs del Overview, estado "Inactivo" |
| Bienestar agregado (avance por macrohabilidad + umbral de privacidad) | Bienestar, heatmaps, comparativas |
| Programas y créditos | Programas, modal "Crear programa", onboarding paso 3 |
| Intelligence (copiloto con scope) | Intelligence, AI cards, chat |
| Reportes / Compliance Evidence | Reportes, "Generar reporte", exportaciones |
| Billing B2B (planes, precios, renovaciones) | Facturación, Contratos (SA), Billing (SA), checkout del upsell Enterprise |
| Importación CSV de empleados | Pestaña CSV del modal de invitación, paso 1 del onboarding |

---

## 2. Pendientes del frontend (`klarimba-dashboard`)

### 2.1 🔴 Para cerrar fase 1

| # | Pendiente | Detalle |
|---|---|---|
| 1 | 🟡 **Probar el flujo completo contra el API real** | Mayormente verificado (2026-07-29, `api.dev.klarimba.app`, build de producción, usuario COMPANY_OWNER de Giunti Psychometrics). **Verificado**: login real (201), sesión sellada y aceptada por el middleware, `/auth/me` con `platformRole`, `/me/organizations`, las 7 vistas de organización renderizando con datos reales sin caer en el boundary de error, el filtro `?status=INVITED`, `not-found` para una org inexistente, y el 401 del layout → `/login?expired=1`. La tabla de Usuarios muestra el `invitationCode` real (`XDU3D2XU`) en la fila INVITED y `null` en la ACTIVE. **Verificado además por el E2E (6/6 verdes: 5 en `users.spec.ts` + 1 en `invitations.spec.ts`)**: invitar → copiar código → revocar invitación y logout (correos a `@example.com`, sin buzón real). **Falta**: reactivar/renombrar/revocar membresía, el refresh del token cerca de expirar, los errores de dominio ("Insufficient Seats") y las vistas de backoffice (el usuario de prueba no es SUPER_ADMIN). |
| 2 | ✅ ~~Commit inicial~~ | Hecho. El repo tiene historia desde `862cf21`. |
| 3 | ✅ ~~`error.tsx` y `not-found.tsx` personalizados~~ | Hecho: [error.tsx](../src/app/error.tsx) raíz, [(dashboard)/error.tsx](../src/app/(dashboard)/error.tsx), [global-error.tsx](../src/app/global-error.tsx), [not-found.tsx](../src/app/not-found.tsx) raíz y [(dashboard)/not-found.tsx](../src/app/(dashboard)/not-found.tsx), sobre un [ErrorState](../src/components/layout/error-state.tsx) común. Usan el prop `unstable_retry` (Next ≥16.2), no el `reset` de versiones anteriores. **Nota**: ante un fallo de SSR, Next devuelve su documento `__next_error__` y el boundary monta en cliente al hidratar; por eso `curl` no ve el mensaje aunque el usuario sí. |
| 4 | ✅ ~~`loading.tsx` / Suspense por ruta~~ | Hecho: [(dashboard)/loading.tsx](../src/app/(dashboard)/loading.tsx) cubre todas las vistas del segmento. Skeleton neutro (cabecera + tarjetas + bloque) porque el mismo fallback sirve a vistas de tarjetas y de tabla. No aplica a la primera carga: el `layout.tsx` del propio segmento resuelve sesión y contextos antes, y Next no muestra fallback para el layout de su segmento. **Efecto secundario medido**: al abrir el stream de inmediato, un `notFound()` dentro de un `page.tsx` ya no puede fijar el status HTTP — `/org/<uuid-inexistente>` responde **200 con `<meta name="robots" content="noindex">`** en vez de 404. La UI que ve el usuario es la correcta; solo cambia el código de respuesta. Irrelevante aquí (consola autenticada, sin superficie SEO); si alguna vez hiciera falta el 404 real, la comprobación tendría que subir al `proxy.ts`. |
| 5 | ✅ ~~Manejo de 401 en server actions~~ | Hecho: `toActionError` en [action-result.ts](../src/lib/action-result.ts) redirige a `/login?expired=1` ante un `ApiError` 401; lo usan las actions de org y de backoffice. `inviteByEmailAction` lo comprueba tras el `Promise.all` (si la sesión murió fallan los 50 correos por lo mismo). El login mantiene su propio manejo: ahí un 401 es "credenciales incorrectas", no sesión expirada. |
| 6 | ✅ ~~Tamaño de la cookie de sesión~~ | Medido con JWT reales del API dev: **1161 B de 4096 (28%)**, con los dos tokens de 327 caracteres cada uno. Hay holgura de sobra. Queda de guardia `warnIfSessionCookieTooLarge` ([session.ts](../src/lib/session.ts)), que avisa en logs al superar el 80% del límite tras el login y tras cada refresh del middleware: al pasarse, el navegador descarta la cookie **en silencio** y la sesión se pierde sin error visible. Si el API añade claims al JWT, el aviso lo delata antes de que sea un misterio. |

### 2.2 🟡 Robustez y calidad

| # | Pendiente | Detalle |
|---|---|---|
| 7 | 🟡 **Tests** | **E2E hecho y ejecutado (6 tests: 5 en `users.spec.ts` + 1 en `invitations.spec.ts`)** ([e2e/](../e2e/), `pnpm e2e`): Playwright recorre login → tabla → invitar → copiar el código → revocar, filtro de invitados, not-found y logout, y generar códigos al portador → verlos en Invitaciones → revocar uno, contra el API dev real. Escribe datos, así que solo apunta a dev; se salta si faltan `E2E_EMAIL`/`E2E_PASSWORD`. **Falta la parte unit**: `permissions.ts`, `dashboard-context` (resolución de modos), `http.ts` (envelope + errores 422/dominio) y `format.ts`. No hay runner de unit todavía — decidir entre Vitest y Jest (el API usa Jest). |
| 8 | ✅ ~~Paginación de tablas~~ | Hecho con el 1.4: Usuarios, Clientes y Partners paginan en servidor (`?page=`, 20 por página) y el overview del backoffice calcula sus KPIs con totales del API. `TruncationNotice` desapareció: su aviso vive ahora como modo degradado de [TablePagination](../src/components/dashboard/table-pagination.tsx) para cuando el API no envía `pagination`. Los paneles del detalle de cliente (grants `limit=50`, auditoría `limit=30`) siguen sin paginar — el API ya envía su total, es solo UI pendiente. |
| 9 | **Búsqueda en Usuarios y Clientes** | El mockup no la dibuja pero con >20 filas es necesaria. Client-side sobre lo cargado como primer paso; server-side cuando el API lo soporte. |
| 10 | **Estados optimistas** | Las acciones (revocar, reactivar, asignar) esperan el roundtrip completo. Valorar `useOptimistic` en la tabla de usuarios. |
| 11 | **Toggle de dark mode** | El tema oscuro está definido en `globals.css` y `next-themes` instalado (dependencia de shadcn), pero no hay `ThemeProvider` ni toggle. Decidir si se expone o se elimina la variante `.dark`. |
| 12 | **i18n** | Todos los textos están hardcodeados en español. Si Klarimba opera en Italia (el mockup mezcla it/es), introducir `next-intl` antes de que crezca el copy. |
| 13 | **Accesibilidad** | Revisión de foco en diálogos/dropdowns (Radix cubre lo básico), `aria-live` para toasts de resultado, contraste de los pills en dark mode. |
| 14 | **CI** | Pipeline mínimo: `pnpm lint && pnpm exec tsc --noEmit && pnpm build` (+ tests cuando existan). |
| 23 | **Throttling de los endpoints públicos** | Login (10/min), registro (5/min), preview (10/min), `forgot-password` (3/min) y `reset-password` (5/min) limitan **por IP**, y el dashboard los llama desde su servidor: todos los usuarios del dashboard comparten ese cupo. Con pocos admins no se nota; si crece, el API tendría que limitar por otra clave (p. ej. el correo) o confiar en un header del dashboard (`trust proxy` hoy es 1). |
| 24 | **Sesiones tras restablecer la contraseña** | `POST /auth/reset-password` (como `change-password`) no invalida los tokens ya emitidos: una sesión abierta en otro navegador sigue viva hasta que caduque su refresh. Requiere en el API marcar `passwordChangedAt` y rechazar tokens anteriores. |
| 15 | **Warnings de lint** | 4 warnings del React Compiler por `form.watch()` de react-hook-form (esperados; el Compiler omite memoizar esos componentes). Si molestan, migrar esos casos a `useWatch`/`Controller`. |

### 2.3 🟢 Funcionalidad existente en el API aún sin UI

| # | Pendiente | Endpoint disponible |
|---|---|---|
| ~~16~~ | ~~**Códigos de invitación batch**~~ ✅ (2026-08-15) | Pestaña "Generar códigos" en el diálogo de invitar (`POST .../invitations/batch`, 1–100 códigos "al portador") con copiar todos / descargar CSV. |
| ~~17~~ | ~~**Invitaciones SHARED_CODE**~~ ✅ (2026-10-08) | Pestaña "Compartido" en el diálogo de invitar (`users/shared-code-form.tsx`, acción `createSharedCodeAction`): código opcional con nombre (si va vacío lo genera el API), número de canjes y caducidad. Siempre da rol MEMBER, a propósito: un código que circula entre varias personas no debe repartir permisos de administración. Traduce `Invitation Code Taken` y `No Active Seat Grant`. Muestra el código para copiarlo; en la tabla aparece como "Compartida, `x / y`". |
| ~~18~~ | ~~**Listado/gestión de invitaciones**~~ ✅ (2026-08-15) | Vista `/org/:id/invitations` sobre `GET .../invitations?status=` (filtro añadido en el API; `EXPIRED` incluye las ACTIVE vencidas por fecha, que la UI también pinta como expiradas porque no hay job que las marque): tipo, canjes, caducidad, copiar, reenviar (solo con email), revocar. |
| 19 | **Grants del lado backoffice: editar** | `PATCH /backoffice/.../seat-grants/:grantId` (ampliar accesos, suspender, cambiar vigencia). Hoy la UI solo crea y revoca. |
| ~~20~~ | ~~**Preview pública de invitación**~~ ✅ (2026-10-19) | Página pública [`/invite/[code]`](../src/app/invite/%5Bcode%5D/page.tsx), destino del botón «Activar mi cuenta» del correo de invitación a administradores (el API lo arma con `DASHBOARD_URL`). Sin sesión, el invitado pone nombre, apellido y contraseña y la acción hace `POST /auth/register` con el código + login: **un admin ya no necesita la app**. Fecha de nacimiento y género solo se piden si la invitación también da acceso a la app (`grantsAppAccess`, nuevo en el preview). Con sesión abierta ofrece aceptar la invitación (`POST /invitations/redeem`) o cerrar sesión si es para otro correo. Invitaciones de miembro, usadas, inexistentes o atadas a teléfono muestran un aviso. El backoffice muestra el enlace de activación tras invitar, por si el correo no llega. Junto con esto: [`/reset-password`](../src/app/reset-password/page.tsx) (código por correo → contraseña nueva, `POST /auth/forgot-password` + `/auth/reset-password`) y el enlace «¿Olvidaste tu contraseña?» del login. |
| 21 | **Filtros de estado en Clientes (SA)** | El API acepta `?status=`; la UI solo filtra por tipo. |
| 22 | **Motivo en el audit log** | Desde el 2026-10-03 la app permite borrar la cuenta (`DELETE /auth/me`). En el audit log llega como `MEMBERSHIP_REVOKED` con `metadata.reason = "ACCOUNT_DELETED"` y `actorUserId`/`subjectUserId` en `null` (el usuario ya no existe); la UI lo pinta como "Membresía revocada", igual que una revocación hecha por un admin. Sin cambio de contrato: `metadata` ya pasa por zod como `record`. Falta solo distinguirlo en la etiqueta ("Cuenta eliminada por el usuario"). El miembro desaparece de los listados y su cupo queda libre sin intervención. |

### 2.4 🟢 Diferido de producto (requiere backend de §1.11)

- Onboarding de primer ingreso (modal de 3 pasos del mockup) — adaptable
  cuando existan equipos y programas; el paso "invitar" ya sería posible hoy.
- Contexto "empresa del portfolio" (`co`) como contexto navegable del switcher
  — en fase 1 quedó casi vacío y se decidió no mostrarlo; las hijas se ven
  inline en las vistas del partner.
- Todo el eje de métricas, programas, Intelligence, reportes y facturación.

### 2.5 🟢 Panel de contenido (`/admin/content`, 2026-09-23)

Implementado de punta a punta (API `content-admin` + esta sección). Queda:

- **E2E**: no hay spec de Playwright del panel. Verificado a mano contra el API
  local (navegación, edición con retraducción, añadir/borrar step, historial y
  revertir, todos los tipos de step). Si se añade, ojo: editar una misión en dev
  la marca como «editada en el panel» y `content:sync` dejará de pisarla.
- ✅ ~~**Videos grandes**~~ (2026-11-05): la subida pasaba por un route handler
  y fallaba con 413 en Vercel a partir de 4,5 MB. Ahora el navegador sube
  directamente al bucket con un POST firmado por el API.
- **Sin toggle de `enabled`** de misiones (no se pidió en la primera versión).
- ✅ **Edición por idioma** (2026-11-25): corrección a mano de cada idioma (steps,
  textos de la misión, nombres de mundos y mapas) con sugerencias de Google y modo
  `KEEP` al guardar el español. Contrato en
  `../klarimba-api/docs/content-admin-panel.md`. Verificado a mano contra el API
  local. **Desplegar antes el API**: sin `textPaths` el selector de idioma no
  aparece, y los endpoints `.../translations/:locale` no existen.

### 2.6 🟢 Prompts de Kika (`/admin/kika`, 2026-11-28)

Implementado de punta a punta (API `kika` + esta sección): editar y publicar el
prompt del chat y la plantilla del coaching, validación de marcadores, historial
y revertir. Verificado a mano contra el API local con un doble de OpenAI.
**Desplegar antes el API** (tabla `kika_prompt_versions` y endpoints
`/backoffice/kika/prompts`). Queda, como propuesta sin construir:

- **Chat de prueba con el borrador** antes de publicar. Hoy se publica a ciegas
  y, si no convence, se revierte; mientras tanto el texto ya está en uso con
  todos los usuarios y las conversaciones abiertas se reiniciaron. Pide un
  endpoint de backoffice que haga un turno contra OpenAI con un texto sin
  publicar (y, para el coaching, datos de ejemplo para los marcadores).
- **Selector de modelo y de esfuerzo de razonamiento**: siguen en las variables
  `OPENAI_MODEL` / `OPENAI_REASONING_EFFORT` del API.
- **Evaluar el texto publicado**: `pnpm kika:eval` del API corre los casos de
  aceptación contra el prompt del código, no contra el que está en uso.
- **Comparar versiones** (diff entre dos textos): hoy solo «Ver texto».
- **E2E**: no hay spec de Playwright; ojo si se añade, publicar en dev reinicia
  las conversaciones abiertas del equipo.

---

## 3. Orden sugerido de ataque

1. ~~**Backend 1.1 + 1.2 + 1.2b + 1.2c + 1.5**~~ ✅ hechos en el API y frontend ya
   limpio (sin sondeo de `isSuperAdmin()`, sin fallback 404 del rename, sin
   cruce de `/users` con `/invitations`, refresh solo por `x-refresh-token`).
2. ~~**Frontend 2.1 #2–#6**~~ ✅ error/loading boundaries, 401 en actions,
   cookie medida con tokens reales y commits. Del **#1** quedan el refresh del
   token, los errores de dominio y las vistas de backoffice (hace falta un
   usuario SUPER_ADMIN); el camino de escritura ya lo cubre el E2E.
3. ~~**Backend 1.4 + frontend 8**~~ ✅ paginación real en API y tablas
   (2026-07-29; falta desplegar el API). Queda el **9** (búsqueda) — ahora que
   las tablas paginan, buscar del lado del servidor es el siguiente paso
   natural (el API aún no tiene `?search=`).
4. **Backend 1.3 + frontend 17** (bootstrap por partner y códigos compartidos) —
   completa los flujos operativos de ARL y de invitación masiva. ~~16 y 18~~
   (códigos batch y vista de Invitaciones) ya están hechos.
5. Resto de 🟢 según prioridad de producto.
