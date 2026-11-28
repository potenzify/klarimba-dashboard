# Frontend Fase 1 — Mapa mockup → API

> Última actualización: 2026-11-28 · Fuente de verdad: este archivo (la copia
> en `klarimba-api/docs/frontend-phase1-map.md` está desactualizada y no se mantiene).
>
> Checklist para el traspaso del mockup [dashboard.html](./dashboard.html) (mockup estático de diseño, no documentación) a frontend real: qué vistas tienen respaldo en el API hoy y qué debe **ocultarse** en la fase 1. Contraparte de [b2b-feature.md](../../klarimba-api/docs/b2b-feature.md) (estado del API) y [b2b-enterprise-plan.md §1.2](../../klarimba-api/docs/b2b-enterprise-plan.md) (qué está diferido y por qué), ambos en `klarimba-api`.

Leyenda: ✅ conectable ya · ⚠️ parcial (recortar) · ❌ ocultar en fase 1.

## Regla del context switcher

El modo del dashboard se resuelve con datos reales, calcando `currentMode()` del mockup:

| Señal | Endpoint |
|---|---|
| Rol del usuario en cada organización | `GET /v1/me/organizations` (`role`: `COMPANY_OWNER` / `HR_ADMIN` / `MEMBER`) |
| ¿SUPER_ADMIN de plataforma? | `platformRole` del perfil (JWT/me) |
| ¿Modo People básico o Enterprise? | `GET /v1/organizations/:orgId/entitlements` (¿add-on `ENTERPRISE` activo?) |
| ¿Contexto portfolio? | La org del usuario tiene `type: PARTNER` (o `TENANT` con hijas) |

**Perfil `Manager`: ocultar el modo completo en fase 1** (rol diferido — sin sedes/equipos no tiene scope).

## Empresa Enterprise (`company`)

| Vista | Estado | Fase 1 |
|---|---|---|
| Overview | ⚠️ | Mostrar solo el bloque de accesos (`GET /organizations/:orgId` → `seatUsage`). Ocultar KPIs de engagement/bienestar y AI card. |
| Usuarios | ✅ | `GET .../users?status=` (INVITED/ACTIVE/SUSPENDED/REVOKED). Invitar por email (`POST .../invitations` PERSONAL+EMAIL, envía correo), reenviar (`POST .../invitations/:id/resend`), revocar (`DELETE .../members/:id`), reactivar (`PATCH .../members/:id`). **Ocultar**: columnas Equipo/Sede, "Último acceso", estado "Inactivo", acción "Cambiar de equipo". |
| Invitaciones | ✅ | Vista nueva (no está en el mockup). `GET .../invitations?status=` con paginación; generar lote de códigos "al portador" (`POST .../invitations/batch`, 1–100, sin destinatario) desde la pestaña "Generar códigos" del diálogo de invitar; copiar/CSV; revocar (`DELETE .../invitations/:id`). Los códigos compartidos (`SHARED_CODE`) se listan si existen pero aún no se crean desde la UI. |
| Equipos y sedes | ❌ | Sin backend. |
| Engagement | ❌ | Métricas diferidas. |
| Bienestar agregado | ❌ | Métricas + fórmula de avance diferidas. |
| Programas | ❌ | Programas/créditos diferidos. |
| Intelligence | ❌ | Diferido. |
| Reportes | ❌ | Depende de métricas/Compliance Evidence. |
| Facturación | ❌ | Sin billing B2B. (Versión mínima opcional: "plan contratado/accesos" desde el summary.) |
| Configuración | ⚠️ | Editar nombre (`PATCH`, permiso `MANAGE_ORGANIZATION`, solo Owner). Ocultar integraciones SSO/HRIS/CSV. |

## Consola People básico (`peoplebasic`)

| Vista | Estado | Fase 1 |
|---|---|---|
| Overview | ✅ | Accesos y activación desde el summary. |
| Usuarios | ✅ | Igual que arriba, mismos recortes. |
| Invitaciones | ✅ | Igual que arriba. |
| Equipos básicos | ❌ | |
| Facturación | ❌ | |
| Añadir Enterprise (upsell) | ⚠️ | El estado sale de `GET .../entitlements`; no hay checkout → CTA "contactar ventas" (la activación es manual vía backoffice). |

## Partner ARL (`portfolio`)

| Vista | Estado | Fase 1 |
|---|---|---|
| Overview portfolio | ⚠️ | Lista de empresas + licencias (`GET .../children` + summary por hija). Ocultar engagement/bienestar del portfolio. |
| Empresas | ✅ | Crear empresa cliente (`POST .../children`), licencias X/Y por hija. **Ocultar/resolver**: columna "Company Admin" (split de privacidad: la ARL no ve miembros de la hija), columna NIT (no existe el campo), estado "Invitación pendiente" (bootstrap de admin es solo backoffice hoy). |
| Licencias y accesos | ✅ | `POST .../seat-grants` sobre la hija (descuenta del padre, permiso `ALLOCATE_SEATS`). |
| Engagement del portfolio | ❌ | |
| Bienestar agregado | ❌ | |
| Intelligence / Reportes | ❌ | |
| Configuración | ⚠️ | Igual que empresa. |

## Empresa del portfolio (`co` — lectura de la ARL)

Solo Overview reducido a cupos/summary (⚠️). Engagement, Bienestar y Reportes ❌. En fase 1 el contexto queda casi vacío — evaluar si mostrarlo.

## Super Admin (`superadmin`)

| Vista | Estado | Fase 1 |
|---|---|---|
| Overview plataforma | ⚠️ | Conteos con `GET /backoffice/organizations`; sin métricas de plataforma. |
| Clientes | ✅ | CRUD de orgs, grants, bootstrap de admin (`role` opcional Owner/HR). Tras invitar muestra el enlace de activación (`/invite/:code`), que el admin abre desde el correo para crear su contraseña en el dashboard. |
| Partners | ✅ | Crear con `type: PARTNER`. |
| Contratos | ❌ | No hay entidad contrato (los grants viven en Clientes). |
| Producto & Entitlements | ✅ | `POST/DELETE /backoffice/organizations/:orgId/entitlements`. |
| Billing | ❌ | |
| Auditoría | ⚠️ | Existe **por organización** (`GET .../audit-log`), no global → mostrarla dentro del detalle de cada cliente. |
| Contenido (no está en el mockup) | ✅ | Panel de contenido (2026-09-23): mundos → mapas → misiones → steps, edición en sitio con retraducción en/it, corrección a mano de cada idioma (selector de idioma, 2026-11-25), historial revertible y export/import JSON. API `/backoffice/content`; doc `../klarimba-api/docs/content-admin-panel.md`. |
| Kika (no está en el mockup) | ✅ | Editor de los prompts de Kika (2026-11-28): chat y coaching, con validación de marcadores, historial (versión, autor, fecha) y revertir. API `/backoffice/kika/prompts`; contrato en `../klarimba-api/PLATFORM.md` § Prompts editables desde el dashboard. |

## Modales y flujos

| Elemento | Estado | Nota |
|---|---|---|
| Invitar empleados — por email | ✅ | Sin selects de equipo/sede. |
| Invitar empleados — pestaña CSV | ❌ | No hay endpoint de importación. En su lugar existe la pestaña "Generar códigos" (batch de códigos "al portador", `POST .../invitations/batch`, 1–100) con copiar todos / descargar CSV. |
| Crear equipo | ❌ | |
| Crear empresa cliente (ARL/SA) | ✅ | |
| Onboarding de primer ingreso | ⚠️ | Adaptar los pasos que tocan equipos/CSV. |

## Decisiones abiertas antes del traspaso

1. **Columna "Company Admin" en el portfolio**: eliminarla, o definir en el API un campo acotado "contacto administrativo" de la hija que no exponga el listado de miembros (hoy el split de privacidad lo bloquea).
2. **Bootstrap del primer admin por la ARL**: hoy `POST .../admins` es solo backoffice. Decidir si el permiso `MANAGE_CHILDREN` del padre debe incluirlo (encaja en la matriz: es estructura, no gestión de personas existentes).
3. **Campo NIT / identificación fiscal** en `Organization`: no existe; añadido menor si se necesita (columna nullable + migración).

## Resumen

- **Conectable ya (~40% de las vistas)**: Usuarios completo, eje ARL de estructura (empresas/licencias), backoffice SA (clientes/partners/entitlements/auditoría por org) y la resolución del modo del switcher.
- **Ocultar en fase 1**: eje de métricas completo (engagement/bienestar/intelligence/reportes), programas, facturación/billing/contratos, equipos/sedes y el perfil Manager.
