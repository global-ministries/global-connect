'use client'

/**
 * The «Grupo de Vida» and «Quiero servir» tiles of «Explorar»
 * (odd/tasks/recien-llegados.md T3; S1, S5): a tile button that opens one
 * panel (DetalleResponsivo: side panel from md, bottom sheet on phones) with
 * the form. The detail line follows the person's open interest («Ya
 * registraste tu interés») or request (its state).
 */
import { useState, type ReactElement } from 'react'

import { FormularioGrupoVida } from '@/components/interes/formulario-grupo-vida'
import { estadoSolicitudMia, FormularioServir } from '@/components/interes/formulario-servir'
import { DetalleResponsivo } from '@/components/ui/detalle-responsivo'
import type { DatosGrupoVidaInicio, DatosServirInicio } from '@/lib/inicio/cargar-explorar'

import { CLASE_TILE, IconoTile } from './partes-inicio'
import { TILES } from './textos-inicio'

type Props =
  | { readonly tile: 'grupo-vida'; readonly datos: DatosGrupoVidaInicio }
  | { readonly tile: 'servir'; readonly datos: DatosServirInicio }

function detalle(props: Props): string {
  if (props.tile === 'grupo-vida') return props.datos.mio ? 'Ya registraste tu interés' : TILES['grupo-vida'].detalle
  return props.datos.mia ? estadoSolicitudMia(props.datos.mia.estado) : TILES.servir.detalle
}

export function TileInteres(props: Props): ReactElement {
  const [abierto, setAbierto] = useState(false)
  const t = TILES[props.tile]

  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} aria-haspopup="dialog" className={CLASE_TILE}>
        <IconoTile icono={t.icono} />
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold leading-tight text-foreground">{t.titulo}</span>
          <span className="mt-0.5 block text-[13px] text-muted-foreground">{detalle(props)}</span>
        </span>
      </button>
      {abierto && (
        <DetalleResponsivo
          abierto
          onCambioAbierto={setAbierto}
          titulo={t.titulo}
          descripcion={props.tile === 'grupo-vida' ? 'Te ayudamos a encontrar tu grupo.' : 'Elige las áreas donde te gustaría servir.'}
        >
          {props.tile === 'grupo-vida' ? (
            <FormularioGrupoVida mio={props.datos.mio} cortoPlazo={props.datos.cortoPlazo} />
          ) : (
            <FormularioServir mia={props.datos.mia} areas={props.datos.areas} />
          )}
        </DetalleResponsivo>
      )}
    </>
  )
}
