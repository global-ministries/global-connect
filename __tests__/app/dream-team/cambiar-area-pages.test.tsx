/**
 * "Cambiar de área" (odd/tasks/dream-team-cambiar-area.md, T2, T3): Servidores
 * and Mi equipo mark a servicio `areaCambiable` only where the viewer directs
 * or coordinates its equipo (dream_team_puede_solicitar_cambio_area: a
 * coordinator requests, S7) and the servicio is not retired. Someone with
 * neither, whom the RPC answers false, gets none. Mi equipo also hands the
 * requests (dream_team_solicitudes_cambio_area()) to its island.
 */
import React from "react";

import type {
  DreamTeamEquipo,
  DreamTeamRol,
  DreamTeamServicio,
} from "@/lib/platform/dream-team/types";
import { personaId } from "@/lib/platform/dream-team/types";

jest.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT:${to}`);
  },
}));
jest.mock("@/lib/navegacion/acceso", () => ({ exigirAcceso: async () => ({ roles: [] }) }));
jest.mock("@/lib/platform/dream-team/route-access", () => ({
  isDreamTeamEnabled: () => true,
  requireDreamTeamSession: async () => ({ personaId: "me" }),
  hasDreamTeamReadCapability: () => true,
  hasDreamTeamWriteCapability: () => true,
  hasDreamTeamMiEquipoAccess: () => true,
  // The Pendientes strip gate (odd/tasks/dream-team-pendientes-director.md, T4).
  hasDreamTeamPendientesAccess: () => true,
}));

// The equipos the viewer directs or coordinates; dream_team_puede_solicitar_cambio_area answers from it.
let mockCambiables = new Set<string>();
let mockSolicitudes: unknown = [];
const rpc = jest.fn(async (fn: string, args?: { p_equipo_id?: string }) => {
  if (fn === "dream_team_puede_solicitar_cambio_area")
    return { data: mockCambiables.has(args?.p_equipo_id ?? ""), error: null };
  if (fn === "dream_team_solicitudes_cambio_area")
    return { data: mockSolicitudes, error: null };
  return { data: [], error: null };
});
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ rpc }),
}));
jest.mock("@/lib/platform/dream-team/turnos", () => ({
  ...jest.requireActual("@/lib/platform/dream-team/turnos"),
  fetchTurnos: async () => [],
  fetchTurnosDeServicios: async () => new Map(),
  fetchFrecuenciasDeServicios: async () => new Map(),
}));

const EQUIPOS: DreamTeamEquipo[] = [
  { id: "dir-a", experiencia: "dps", label: "DPS", activo: true },
  {
    id: "eq-cam",
    experiencia: "dps",
    label: "Cámaras",
    parentEquipoId: "dir-a",
    activo: true,
  },
  {
    id: "eq-est",
    experiencia: "dps",
    label: "Estacionamiento",
    parentEquipoId: "dir-a",
    activo: true,
  },
];
const ROLES: DreamTeamRol[] = [
  {
    id: "rol-vol",
    equipoId: "x",
    label: "Voluntario",
    nivel: "voluntario",
    activo: true,
  },
];
const servicio = (
  id: string,
  equipoId: string,
  persona: string,
  estado: DreamTeamServicio["estado"] = "activo",
): DreamTeamServicio => ({
  id,
  personaId: personaId(persona),
  equipoId,
  rolId: "rol-vol",
  estado,
  fechaInicio: "2026-01-01T00:00:00.000Z",
  motivoActual: "admin_asignacion",
  version: 1,
});
const SERVICIOS = [
  servicio("s1", "eq-cam", "p1"),
  servicio("s2", "eq-cam", "p2", "retirado"),
  servicio("s3", "eq-est", "p3"),
];

jest.mock("@/lib/platform/dream-team/repository-supabase", () => ({
  createSupabaseDreamTeamRepository: () => ({
    listEquipos: async () => EQUIPOS,
    listServicios: async () => SERVICIOS,
    listRoles: async () => ROLES,
    listRolesPorEquipo: async () => ROLES,
  }),
}));
jest.mock("@/lib/platform/dream-team/edad", () => ({
  ...jest.requireActual("@/lib/platform/dream-team/edad"),
  fetchRangosEdad: async () => new Map(),
}));
jest.mock("@/lib/platform/dream-team/estructura-gdv", () => ({
  fetchEstructuraGdv: async () => [],
}));
jest.mock("@/lib/platform/dream-team/lideres-gdv", () => ({
  fetchLideresGdv: async () => [],
}));
jest.mock("@/lib/platform/dream-team/personas", () => {
  const NOMBRES = new Map([
    ["p1", "Ana Cámaras"],
    ["p2", "Bea Retirada"],
    ["p3", "Carla Estacionamiento"],
  ]);
  return {
    fetchContactosPersonas: async () => new Map(),
    fetchNombresPersonas: async () => NOMBRES,
    // The page reads nombre and apellido apart (S1 of odd/tasks/dream-team-estructura-correcciones.md).
    fetchPartesNombresPersonas: async () =>
      new Map(
        [...NOMBRES].map(([id, completo]) => {
          const [nombre, ...resto] = completo.split(" ");
          return [id, { nombre, apellido: resto.join(" ") }];
        }),
      ),
    nombresDesdePartes: (
      porId: ReadonlyMap<string, { nombre: string; apellido: string }>,
    ) =>
      new Map([...porId].map(([id, p]) => [id, `${p.nombre} ${p.apellido}`])),
  };
});

import DreamTeamServidoresPage from "@/app/(auth)/admin/dream-team/servidores/page";
import DreamTeamMiEquipoPage from "@/app/(auth)/dream-team/mi-equipo/page";
import type { ServidoresClientProps } from "@/components/dream-team/servidores/servidores-client";
import type { MiEquipoClientProps } from "@/components/dream-team/mi-equipo/mi-equipo-client";

async function filasServidores(): Promise<Record<string, boolean | undefined>> {
  const element = (await DreamTeamServidoresPage({
    searchParams: Promise.resolve({}),
  })) as React.ReactElement<ServidoresClientProps>;
  return Object.fromEntries(
    element.props.filas.map((fila) => [fila.clave, fila.areaCambiable]),
  );
}

async function personasMiEquipo(): Promise<
  Record<string, boolean | undefined>
> {
  const element = (await DreamTeamMiEquipoPage({
    searchParams: Promise.resolve({}),
  })) as React.ReactElement<MiEquipoClientProps>;
  return Object.fromEntries(
    (element.props.vista?.personas ?? []).map((p) => [
      p.clave,
      p.areaCambiable,
    ]),
  );
}

beforeEach(() => {
  rpc.mockClear();
  mockCambiables = new Set();
  mockSolicitudes = [];
});

describe("Servidores — areaCambiable", () => {
  it("marks the non-retired servicios of the equipos the viewer directs or coordinates", async () => {
    mockCambiables = new Set(["eq-cam"]);
    expect(await filasServidores()).toEqual({ s1: true, s2: false, s3: false });
  });

  it("asks dream_team_puede_solicitar_cambio_area once per equipo, never the director-only check", async () => {
    await filasServidores();
    const equipos = rpc.mock.calls
      .filter(([fn]) => fn === "dream_team_puede_solicitar_cambio_area")
      .map(([, args]) => args?.p_equipo_id);
    expect(equipos.sort()).toEqual(["eq-cam", "eq-est"]);
    expect(
      rpc.mock.calls.some(([fn]) => fn === "dream_team_autoridad_director"),
    ).toBe(false);
  });

  it("a coordinator of Cámaras (the RPC answers true there) sees the button on Cámaras only", async () => {
    mockCambiables = new Set(["eq-cam"]);
    expect(await filasServidores()).toEqual({ s1: true, s2: false, s3: false });
  });

  it("without director or coordinator authority gets none", async () => {
    expect(await filasServidores()).toEqual({
      s1: false,
      s2: false,
      s3: false,
    });
  });
});

describe("Mi equipo — areaCambiable", () => {
  it("marks the non-retired servicios of the equipos the viewer directs or coordinates", async () => {
    mockCambiables = new Set(["eq-cam", "eq-est"]);
    expect(await personasMiEquipo()).toEqual({ s1: true, s2: false, s3: true });
  });

  it("a coordinator of Cámaras sees the button on Cámaras only", async () => {
    mockCambiables = new Set(["eq-cam"]);
    expect(await personasMiEquipo()).toEqual({
      s1: true,
      s2: false,
      s3: false,
    });
  });

  it("without director or coordinator authority gets none", async () => {
    expect(await personasMiEquipo()).toEqual({
      s1: false,
      s2: false,
      s3: false,
    });
  });
});

describe("Mi equipo — the cambio-de-área requests", () => {
  it("hands a coordinator their own request (es_mia, not resolvable)", async () => {
    mockSolicitudes = [
      {
        id: "sol-2",
        estado: "pendiente",
        motivo: "correccion",
        puede_resolver: false,
        es_mia: true,
        persona_nombre: "Ana Cámaras",
      },
    ];
    const element = (await DreamTeamMiEquipoPage({
      searchParams: Promise.resolve({}),
    })) as React.ReactElement<MiEquipoClientProps>;
    expect(element.props.solicitudesCambioArea).toEqual([
      expect.objectContaining({
        id: "sol-2",
        estado: "pendiente",
        puedeResolver: false,
        esMia: true,
      }),
    ]);
  });

  it("hands the requests of the read RPC to the island", async () => {
    mockSolicitudes = [
      {
        id: "sol-1",
        estado: "pendiente",
        motivo: "traslado",
        puede_resolver: true,
        es_mia: false,
        persona_nombre: "Ana Cámaras",
      },
    ];
    const element = (await DreamTeamMiEquipoPage({
      searchParams: Promise.resolve({}),
    })) as React.ReactElement<MiEquipoClientProps>;
    expect(element.props.solicitudesCambioArea).toEqual([
      expect.objectContaining({
        id: "sol-1",
        estado: "pendiente",
        puedeResolver: true,
        personaNombre: "Ana Cámaras",
      }),
    ]);
  });
});
