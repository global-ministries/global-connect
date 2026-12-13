import nextCoreWebVitals from 'eslint-config-next/core-web-vitals'
import nextTypescript from 'eslint-config-next/typescript'
import security from 'eslint-plugin-security'

// Screens already migrated to the design system (docs/design-system/migration.md).
// Add each area here when it migrates: from then on it cannot go back to the
// legacy primitives. Scoped to migrated files so the rule adds no warnings to
// the existing lint budget.
const migratedToDesignSystem = [
  'app/(auth)/dashboard/**',
  'components/inicio/**',
  'app/(auth)/configuracion/recesos/**',
  'components/copiloto/**',
  'app/(auth)/grupos-vida/**',
  'components/grupos/**',
  'components/grupos-vida/**',
  'app/(auth)/admin/dream-team/servidores/**',
  'components/dream-team/servidores/**',
  'app/(auth)/dream-team/mi-equipo/**',
  'components/dream-team/mi-equipo/**',
  'app/(auth)/dream-team/pendientes/**',
  'components/dream-team/pendientes/**',
  'app/(auth)/admin/dream-team/estructura/**',
  'components/dream-team/estructura/**',
  // Dream Team › Asistencia (odd/tasks/dream-team-asistencia.md T4): Pasar asistencia and Configuración.
  'app/(auth)/dream-team/asistencia/**',
  'components/dream-team/asistencia/**',
  // Recién llegados (odd/tasks/recien-llegados.md T3, T4): the Inicio forms and the two inboxes
  // (/grupos-vida/interesados is already under app/(auth)/grupos-vida/**).
  'app/(auth)/dream-team/interesados/**',
  'components/interes/**',
  // DPS planning (odd/tasks/dps-asistencia-pco.md, T9): Asistencia and Configuración.
  'app/(auth)/dps/**',
  'components/dps/**',
  'app/(auth)/estudiantes/**',
  'components/estudiantes/**',
  // Usuarios: list (T8-2), ficha (T8-3) and Editar persona (T10), which also
  // renders Mi perfil "Mis datos".
  'app/(auth)/users/page.tsx',
  'app/(auth)/users/loading.tsx',
  'app/(auth)/users/create/**',
  'components/users/lista/**',
  'components/users/vinculos-pendientes-card.tsx',
  'components/users/familia/**',
  'components/users/familia-pendientes/**',
  'app/(auth)/users/[[]id]/page.tsx',
  'app/(auth)/users/[[]id]/loading.tsx',
  'app/(auth)/users/[[]id]/asistencia/**',
  'components/users/ficha/**',
  'app/(auth)/users/[[]id]/edit/**',
  'components/users/editar/**',
  'app/(auth)/perfil/**',
  'components/ui/filtros-usuarios.tsx',
  // Niños: check-in at the desk (N2a–N2b of odd/tasks/ninos-v2.md) and the one-screen
  // registration, public QR page and desk panel (N4b); the rest of Niños is pending.
  'app/(auth)/ninos/checkin/**',
  'components/ninos/checkin-client.tsx',
  'components/ninos/checkin/**',
  'components/ninos/retiro-panel.tsx',
  'app/ninos/registro/**',
  'components/ninos/registro/**',
  'components/ninos/registro-rapido/**',
  'components/ninos/registrar-familia-form.tsx',
  // Niños › Eventos (T1c of odd/tasks/ninos-checkin-pco.md), planning style from the start.
  'app/(auth)/ninos/eventos/**',
  'components/ninos/eventos/**',
  // Niños › Salones de check-in (T1d), same style.
  'app/(auth)/ninos/salones/**',
  'components/ninos/salones/**',
  // Niños › Etiquetas e impresoras (T3b), same style.
  'app/(auth)/ninos/etiquetas/**',
  'components/ninos/etiquetas/**',
  // Niños › Voluntarios (T5b), same style.
  'app/(auth)/ninos/voluntarios/**',
  'components/ninos/voluntarios-client.tsx',
  'components/ninos/voluntarios-fila.tsx',
  'components/ninos/voluntarios/**',
  // Niños › Salón, the classroom roster (T5a), moved to the same frame.
  'app/(auth)/ninos/salon/**',
  'components/ninos/salon-client.tsx',
  'components/ninos/salon/**',
  // Niños › En vivo (T5c), same style.
  'app/(auth)/ninos/en-vivo/**',
  'components/ninos/en-vivo/**',
  // Talleres: the public reservation (T5b of odd/tasks/talleres-reserva-publica.md) and,
  // since T9, every internal screen and component (Reserva and Compartir were v2 from the start).
  'app/talleres/reservar/**',
  'app/(auth)/talleres/**',
  'components/talleres/**',
  // Mi servicio (/mis-servicios, odd/tasks/mi-servicio-dream-team.md T3): the page and «Tu equipo»;
  // the DPS pieces of components/mis-servicios and its subpages are not migrated yet.
  'app/(auth)/mis-servicios/page.tsx',
  'components/mis-servicios/tu-equipo.tsx',
  'components/mis-servicios/cargar-mi-servicio.ts',
  // Uno a uno › Mis 1 a 1 (T13d-2 of odd/tasks/uno-a-uno.md), Supervisión (T13d-3) and the admin
  // configuration (T13d-4).
  'app/(auth)/mis-uno-a-uno/**',
  'components/uno-a-uno/mis/**',
  'components/uno-a-uno/agendar-uno-a-uno.tsx',
  'components/uno-a-uno/registrar-uno-a-uno.tsx',
  'components/uno-a-uno/reprogramar-uno-a-uno.tsx',
  'components/uno-a-uno/cancelar-uno-a-uno.tsx',
  'components/uno-a-uno/lista-uno-a-uno.tsx',
  'components/uno-a-uno/campos-cita.tsx',
  'components/uno-a-uno/detalles-uno-a-uno.tsx',
  'components/uno-a-uno/pestanas-uno-a-uno.tsx',
  'components/uno-a-uno/supervision-uno-a-uno.tsx',
  'components/uno-a-uno/lideres-supervision.tsx',
  'components/uno-a-uno/tabla-lideres.tsx',
  'components/uno-a-uno/filtros-lideres.tsx',
  'components/uno-a-uno/recientes-supervision.tsx',
  'components/uno-a-uno/supervision/**',
  'app/(auth)/admin/uno-a-uno/**',
  'components/uno-a-uno/configuracion/**',
]

const legacyUiImports = {
  patterns: [
    {
      group: ['**/components/ui/button', '**/components/ui/card', '**/components/ui/boton-gradiente'],
      message:
        'Use BotonSistema / TarjetaSistema from @/components/ui/sistema-diseno (see docs/design-system/components.md).',
    },
  ],
}

const eslintConfig = [
  // Coverage reports and other generated artifacts are not source code.
  {
    ignores: ['coverage/**', '**/coverage/**'],
  },
  ...nextCoreWebVitals,
  ...nextTypescript,
  // Security rules for catching common vulnerabilities
  security.configs.recommended,
  {
    rules: {
      // ─── Existing codebase warnings ────────────────────────────────
      // Keep the current codebase reviewable while replacing the removed `next lint`
      // command. These existing violations are still surfaced by `pnpm lint`, but do
      // not block this focused security/dependency maintenance slice.
      // Underscore-prefixed identifiers are intentionally unused (callback signatures,
      // destructured-but-ignored values). Standard pattern from @typescript-eslint.
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-non-null-asserted-optional-chain': 'warn',
      '@typescript-eslint/no-require-imports': 'warn',
      'prefer-const': 'warn',
      'react/no-unescaped-entities': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/rules-of-hooks': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/static-components': 'warn',

      // ─── Security plugin overrides ──────────────────────────────────
      // Allow process.env access — Next.js patterns rely on it heavily
      'security/detect-object-injection': 'off',
      // Browser code often uses hardcoded URLs; not a real threat
      'security/detect-non-literal-fs-filename': 'off',
    },
  },
  // The Niños print agent is a plain CommonJS Node script with no build step
  // (odd/tasks/ninos-checkin-pco.md S10, T3a).
  {
    files: ['tools/agente-impresion/**/*.js'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
  {
    files: migratedToDesignSystem,
    rules: {
      'no-restricted-imports': ['error', legacyUiImports],
    },
  },
]

export default eslintConfig