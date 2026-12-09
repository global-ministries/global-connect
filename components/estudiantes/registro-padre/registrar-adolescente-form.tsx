'use client'

/**
 * «Registrar un adolescente» (odd/tasks/mis-hijos-unificado.md T2b, S3, L5,
 * L9): a parent asks to register their teen in Estudiantes. Estudiantes is
 * managed by school year, so the year (the campus scale,
 * estudiantes_escala_campus) is the first field; then the teen's data and
 * whether the parent is padre / madre or tutor. The campus shows only when
 * the parent has several with Estudiantes (principal preselected).
 *
 * The request stays pending for the dirección de Estudiantes; after sending,
 * the same confirmation always, so a parent never learns whether the teen was
 * already registered (L5). Every rule and message lives in
 * lib/actions/estudiantes-registro-padre.actions.ts and the RPC.
 *
 * Used by the home onboarding (components/inicio/pregunta-hijos.tsx) and the
 * Mis hijos tab (components/perfil/mis-hijos.tsx). Without a campus with
 * Estudiantes or when the read fails, the message comes with «Listo» (onCerrar,
 * else onCancelar) so the onboarding card is never stuck (H5).
 */
import { useEffect, useState, type FormEvent, type ReactElement } from 'react'

import { BotonSistema, CamposSistema, InputSistema, SelectSistema, SkeletonSistema, TextoSistema } from '@/components/ui/sistema-diseno'
import {
  opcionesRegistroAdolescente,
  solicitarRegistroAdolescente,
  type CampusRegistroAdolescente,
} from '@/lib/actions/estudiantes-registro-padre.actions'

const CONFIRMACION = 'Tu solicitud quedó pendiente; la dirección de Estudiantes la revisará'
const SIN_ESTUDIANTES = 'Por ahora tu campus no recibe registros de Estudiantes desde la app.'

const GENEROS = [
  { valor: '', etiqueta: 'Elige…' },
  { valor: 'Masculino', etiqueta: 'Masculino' },
  { valor: 'Femenino', etiqueta: 'Femenino' },
]
const PARENTESCOS = [
  { valor: 'padre', etiqueta: 'Padre o madre' },
  { valor: 'tutor', etiqueta: 'Tutor' },
]

interface Datos {
  anio: string
  nombre: string
  apellido: string
  genero: string
  fechaNacimiento: string
  telefono: string
  cedula: string
  tipo: string
}

const VACIO: Datos = { anio: '', nombre: '', apellido: '', genero: '', fechaNacimiento: '', telefono: '', cedula: '', tipo: 'padre' }

interface Props {
  /** Shows «Cancelar» (the profile panel). */
  readonly onCancelar?: () => void
  /** Shows «Listo» after sending. */
  readonly onCerrar?: () => void
}

export function RegistrarAdolescenteForm({ onCancelar, onCerrar }: Props): ReactElement {
  const [campus, setCampus] = useState<CampusRegistroAdolescente[] | null>(null)
  const [errorCarga, setErrorCarga] = useState<string | null>(null)
  const [campusId, setCampusId] = useState('')
  const [datos, setDatos] = useState<Datos>(VACIO)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [enviada, setEnviada] = useState(false)

  useEffect(() => {
    let vigente = true
    void opcionesRegistroAdolescente().then((r) => {
      if (!vigente) return
      if (!r.ok) {
        setErrorCarga(r.message)
        return
      }
      setCampus(r.data)
      setCampusId(r.data[0]?.id ?? '')
    })
    return () => {
      vigente = false
    }
  }, [])

  const cambiar = (campo: keyof Datos) => (valor: string) => setDatos((d) => ({ ...d, [campo]: valor }))
  const salir = onCerrar ?? onCancelar
  const listo = salir && (
    <BotonSistema type="button" className="w-full sm:w-auto sm:justify-self-end" onClick={salir}>
      Listo
    </BotonSistema>
  )

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setEnviando(true)
    const r = await solicitarRegistroAdolescente({ ...datos, campusId, anio: Number(datos.anio) })
    setEnviando(false)
    if (!r.ok) {
      setError(r.message)
      return
    }
    setEnviada(true)
  }

  if (errorCarga) {
    return (
      <div className="grid gap-3">
        <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger-text">
          {errorCarga}
        </p>
        {listo}
      </div>
    )
  }
  if (!campus) {
    return (
      <div aria-busy="true" aria-label="Cargando los años escolares" className="grid gap-3">
        <SkeletonSistema alto="2.75rem" />
        <SkeletonSistema alto="2.75rem" />
        <SkeletonSistema alto="2.75rem" />
      </div>
    )
  }
  if (campus.length === 0) {
    return (
      <div className="grid gap-3">
        <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">{SIN_ESTUDIANTES}</p>
        {listo}
      </div>
    )
  }

  if (enviada) {
    return (
      <div className="grid gap-3">
        <p role="status" className="rounded-xl bg-success/10 p-3 text-sm text-success-text">
          {CONFIRMACION}
        </p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <BotonSistema
            type="button"
            variante="outline"
            onClick={() => {
              setDatos(VACIO)
              setEnviada(false)
            }}
          >
            Registrar otro adolescente
          </BotonSistema>
          {onCerrar && (
            <BotonSistema type="button" onClick={onCerrar}>
              Listo
            </BotonSistema>
          )}
        </div>
      </div>
    )
  }

  const grados = campus.find((c) => c.id === campusId)?.grados ?? []

  return (
    <form onSubmit={enviar} noValidate aria-label="Registrar un adolescente" className="grid gap-4">
      <CamposSistema>
        {campus.length > 1 && (
          <SelectSistema
            id="adolescente-campus"
            label="Campus"
            opciones={campus.map((c) => ({ valor: c.id, etiqueta: c.nombre }))}
            value={campusId}
            onValueChange={(valor) => {
              setCampusId(valor)
              setDatos((d) => ({ ...d, anio: '' }))
            }}
          />
        )}
        <SelectSistema
          id="adolescente-anio"
          label="Año escolar"
          opciones={[{ valor: '', etiqueta: 'Elige…' }, ...grados.map((g) => ({ valor: String(g.numero), etiqueta: g.etiqueta }))]}
          value={datos.anio}
          onValueChange={cambiar('anio')}
        />
        <InputSistema id="adolescente-nombre" label="Nombre" autoComplete="off" value={datos.nombre} onChange={(e) => cambiar('nombre')(e.target.value)} />
        <InputSistema id="adolescente-apellido" label="Apellido" autoComplete="off" value={datos.apellido} onChange={(e) => cambiar('apellido')(e.target.value)} />
        <SelectSistema id="adolescente-genero" label="Género" opciones={GENEROS} value={datos.genero} onValueChange={cambiar('genero')} />
        <InputSistema
          id="adolescente-nacimiento"
          label="Fecha de nacimiento"
          type="date"
          value={datos.fechaNacimiento}
          onChange={(e) => cambiar('fechaNacimiento')(e.target.value)}
        />
        <InputSistema id="adolescente-telefono" label="Teléfono (opcional)" type="tel" inputMode="tel" value={datos.telefono} onChange={(e) => cambiar('telefono')(e.target.value)} />
        <InputSistema id="adolescente-cedula" label="Cédula (opcional)" autoComplete="off" value={datos.cedula} onChange={(e) => cambiar('cedula')(e.target.value)} />
        <SelectSistema id="adolescente-tipo" label="Eres su" opciones={PARENTESCOS} value={datos.tipo} onValueChange={cambiar('tipo')} />
      </CamposSistema>

      <TextoSistema variante="sutil" tamaño="sm">
        La dirección de Estudiantes revisa cada solicitud antes de registrarlo.
      </TextoSistema>

      {error && (
        <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger-text">
          {error}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onCancelar && (
          <BotonSistema type="button" variante="ghost" onClick={onCancelar}>
            Cancelar
          </BotonSistema>
        )}
        <BotonSistema type="submit" cargando={enviando}>
          Enviar solicitud
        </BotonSistema>
      </div>
    </form>
  )
}
