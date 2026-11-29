# [Mimo](https://mimo-two-self.vercel.app/login)

Aplicación web moderna, orgánica y *mobile-first* para el seguimiento, cuidado diario, diseño de sustratos y planificación de plantas de interior en el hogar. 

---

## a. Descripción general del proyecto

**Mimo** nace como un cuaderno botánico digital pensado para gestionar de forma visual y sencilla todas las plantas de tu casa. Permite llevar el control de la ubicación, condiciones ambientales (luz y humedad), composición exacta de sustratos por porcentajes, bitácora clínica de riegos, fertilizaciones y tratamientos, así como un calendario mensual con previsión automática de tareas.

Cuenta con soporte completo para **modo claro y modo oscuro profundo**, diseño adaptable (*bottom navigation* en móvil y barra superior en escritorio) y persistencia dual: almacenamiento local en JSON por defecto o conexión directa a **Supabase (PostgreSQL)** mediante variables de entorno, listo para ejecutarse en local o desplegarse en **Vercel** con Server-Side Rendering (SSR).

---

## b. Stack tecnológico utilizado

### Frontend
- **Angular 21** (Standalone Components, Signals, aplicación *zoneless* y SSR con `@angular/ssr`)
- **TypeScript 5.9** (modo estricto)
- **Tailwind CSS 4** (`@tailwindcss/postcss`, tema dual claro/oscuro mediante `@custom-variant dark`)
- **Angular Material Icons** (`@angular/material/icon`) y tipografías **Fraunces**, **Plus Jakarta Sans** y **JetBrains Mono**

### Backend y Persistencia
- **Express 5** integrado con `AngularNodeAppEngine` para servir la API REST (`/api/*`) y renderizado SSR
- **Persistencia local (`LocalJsonPlantStore`)**: almacén JSON con datos iniciales precargados (`data/plants-db.json` en local o archivo temporal en entornos *serverless*)
- **Supabase / PostgreSQL (opcional)**: adaptador REST (`SupabaseRestPlantStore`) y esquema SQL completo en `supabase/001_initial_schema.sql`

### Herramientas de calidad y despliegue
- **ESLint 9** + **angular-eslint** y **typescript-eslint**
- **Vitest 4** + **jsdom** para pruebas unitarias
- **Vercel** (`vercel.json` + función *serverless* en `api/index.mjs`)

---

## c. Información sobre su instalación y ejecución

### Requisitos previos
- **Node.js** 20 o superior
- **npm** (incluido con Node.js)

### 1. Clonar e instalar dependencias

```bash
git clone <url-del-repositorio>
cd <carpeta-del-proyecto>
npm install
```

### 2. Configuración de Supabase y Autenticación (Obligatoria para cuentas)

Cada usuario tiene su propio jardín privado mediante **Supabase Auth** (correo/contraseña y Google OAuth) y políticas **Row Level Security (RLS)**.

1. Crea un archivo `.env` a partir de `.env.example` (o configura las variables en Secrets / Vercel):
   ```bash
   cp .env.example .env
   ```
2. Añade tus credenciales de Supabase:
   ```env
   SUPABASE_URL="https://tu-proyecto.supabase.co"
   SUPABASE_ANON_KEY="tu-clave-anon"
   ```
3. En el **SQL Editor** de tu proyecto Supabase ejecuta:
   - `supabase/001_initial_schema.sql` (para instalaciones nuevas), o
   - `supabase/002_auth_rls.sql` (si ya habías ejecutado la versión inicial).
4. En **Authentication → Providers** de Supabase habilita **Email** y **Google**, y añade `<TU_URL>/auth/callback` en **Authentication → URL Configuration → Redirect URLs**.

### 3. Comandos disponibles

| Comando | Descripción |
| :--- | :--- |
| `npm run dev` | Inicia el servidor de desarrollo Angular + Express SSR en `http://localhost:3000`. |
| `npm start` | Ejecuta `ng serve` con la configuración estándar. |
| `npm run build` | Compila la aplicación (cliente + servidor SSR) en `dist/app/`. |
| `npm run serve:ssr:app` | Ejecuta el servidor Node SSR compilado (`node dist/app/server/server.mjs`). |
| `npm run lint` | Valida el código fuente y las plantillas HTML con ESLint. |
| `npm test` | Ejecuta la suite de pruebas unitarias con Vitest. |

### 4. Despliegue en Vercel

El proyecto incluye `vercel.json` y `api/index.mjs` preconfigurados para ejecutar `npm run build` y servir la aplicación SSR junto con las rutas `/api/*`. Solo es necesario importar el repositorio en Vercel y añadir `SUPABASE_URL` y `SUPABASE_ANON_KEY` en las variables de entorno del proyecto.

---

## d. Estructura del proyecto

```text
├── api/
│   └── index.mjs                          # Punto de entrada serverless para Vercel (SSR + API)
├── public/
│   ├── favicon.ico
│   └── mimo-256.ico                       # Icono y favicon oficial de Mimo
├── supabase/
│   ├── 001_initial_schema.sql             # Esquema PostgreSQL, enums, triggers y RLS por usuario
│   └── 002_auth_rls.sql                   # Migración para añadir user_id y RLS en BD existentes
├── src/
│   ├── index.html                         # Shell HTML principal, fuentes y metadatos
│   ├── styles.css                         # Estilos globales, Tailwind CSS v4 y variantes de tema
│   ├── main.ts                            # Arranque de Angular en navegador
│   ├── main.server.ts                     # Arranque de Angular en servidor SSR
│   ├── server.ts                          # Servidor Express: Auth, API protegida /api/* y SSR
│   ├── server/
│   │   ├── plant-persistence.ts           # Adaptador Supabase REST aislado por user_id + JWT
│   │   └── supabase-auth.ts               # Cliente GoTrue (login, registro, refresh, Google PKCE)
│   ├── assets/images/                     # Fotografías botánicas incluidas por defecto
│   └── app/
│       ├── app.ts / app.html              # Componente raíz, cabecera, usuario y navegación móvil
│       ├── app.routes.ts                  # Rutas protegidas (authGuard) y acceso (/login)
│       ├── app.config.ts                  # Configuración del cliente (Router, HttpClient + Interceptor)
│       ├── app.config.server.ts           # Configuración específica de SSR
│       ├── core/
│       │   ├── guards/auth.guard.ts       # Protección de rutas privadas y de invitados
│       │   ├── interceptors/auth.interceptor.ts # Inyección de Bearer JWT y renovación automática
│       │   └── services/
│       │       ├── auth.service.ts        # Estado de sesión en memoria y popup OAuth Google
│       │       ├── plant-store.service.ts # Estado global con Signals y CRUD por usuario
│       │       └── theme.service.ts       # Gestión del modo claro/oscuro persistente
│       ├── domain/models/
│       │   ├── auth.model.ts              # Modelos de usuario y sesión
│       │   └── plant.model.ts             # Modelos, cálculo de urgencias, sustratos y calendario
│       ├── features/
│       │   ├── login/                     # Acceso y registro con Google o correo/contraseña
│       │   ├── plants-list/               # Panel "Mis Plantas" con cuadrícula, buscador y filtros
│       │   ├── plant-detail/              # Ficha detallada: parámetros, sustrato y bitácora
│       │   ├── care-calendar/             # Calendario mensual y lista semanal accionable
│       │   └── add-plant/                 # Formulario de alta de nuevas plantas
│       └── shared/components/
│           ├── botanical-avatar/          # Avatares botánicos SVG para plantas sin fotografía
│           └── substrate-builder/         # Editor visual de sustrato con validación estricta al 100%
├── angular.json                           # Configuración de compilación, assets y SSR
├── package.json                           # Dependencias y scripts del proyecto
└── vercel.json                            # Configuración de build y rewrites para Vercel
```

---

## e. Funcionalidades principales

- **Panel principal ("Mis Plantas")**:
  - Vista en cuadrícula con tarjeta por planta mostrando fotografía propia o avatar botánico SVG, nombre común y botánico, ubicación en casa, nivel de luz, porcentaje de humedad e insignia de próximo cuidado (*Regar hoy*, *Regar en X días*, *Atrasado*, etc.).
  - Buscador en tiempo real por nombre/especie/ubicación y filtro por habitación.
- **Ficha detallada de la planta**:
  - **Parámetros ambientales y frecuencias**: edición de ubicación exacta, habitación, nivel de luz (*Luz directa*, *Indirecta brillante*, *Indirecta media*, *Sombra parcial*), humedad media (%) y frecuencias de riego y fertilización en días, además de carga/cambio de fotografía comprimida automáticamente.
  - **Composición del sustrato**: gráfico de barra apilada multicolor por ingrediente y editor interactivo que valida que la mezcla sume exactamente el **100%** (con botón de autoajuste rápido y presets habituales).
  - **Bitácora e historial de cuidados**: registro cronológico filtrable por *Todos*, *Riegos*, *Fertilizaciones* y *Medicaciones*, con botones de acción rápida para anotar un riego al instante, registrar fertilizantes con notas o documentar tratamientos/plagas con producto y dosis.
- **Calendario de cuidados**:
  - Vista mensual interactiva que calcula y proyecta automáticamente las fechas previstas de riego y fertilización según el último registro y la frecuencia configurada de cada planta.
  - Panel lateral **"Esta semana"** con tareas vencidas y de los próximos 7 días, permitiendo marcar cualquier evento como **Completado** en un clic para registrar la acción en la bitácora y recalcular la siguiente fecha.
- **Alta de nuevas plantas ("Añadir Planta")**:
  - Flujo completo para registrar una planta desde cero eligiendo foto o avatar botánico, ubicación, condiciones de luz/humedad, últimas fechas de cuidado y su mezcla inicial de sustrato al 100%.
- **Modo claro y modo oscuro profundo**:
  - Selector accesible desde la cabecera con persistencia en `localStorage`, alternando entre una paleta botánica cálida en claro y un fondo profundo de alto contraste en oscuro.
 
## Usuario de prueba

- Correo: `estelaml02@gmail.com`
- Contraseña: `cHFbstf8GGcbyCe`

## Explicación del proyecto

[Power Point](https://docs.google.com/presentation/d/10p4PaLCLa5qwHrXqVFjsmgYBNCnBgnDL/edit?usp=sharing&ouid=103420275777979662686&rtpof=true&sd=true)

## Vídeo explicativo

[Vídeo](https://drive.google.com/drive/folders/1qdrRIa3lcySCRG72rjRkwsjvM44sQFoC?usp=sharing)
