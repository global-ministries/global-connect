"use client"
import { useState } from "react"

import { PaginaSistema, PieAccionesSistema, SeccionesSistema, TarjetaSistema, TituloSistema, BotonSistema, TextoSistema } from "@/components/ui/sistema-diseno"
import Link from "next/link"
import { Upload, Download } from "lucide-react"

/** The CSV upload form of /grupos-vida/importar; the page (./page.tsx) checks access first. */
export function ImportarGruposClient() {
  const [file, setFile] = useState<File | null>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [resultado, setResultado] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) return
    try {
      setSubiendo(true)
      setError(null)
      setResultado(null)
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/import/grupos', { method: 'POST', body: fd })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'Error al importar')
      setResultado(json)
    } catch (e: any) {
      setError(e?.message || 'Error inesperado')
    } finally {
      setSubiendo(false)
    }
  }

  return (
<PaginaSistema
        titulo="Importar Grupos por CSV"
        descripcion="Sube un archivo .csv para crear grupos y miembros automáticamente"
        regreso={{ href: '/grupos-vida', texto: 'Volver a Grupos' }}
      >
        {/* The upload form, an error and the result sit side by side on wide screens. */}
        <SeccionesSistema>
          <TarjetaSistema>
            <form onSubmit={onSubmit} className="space-y-6">
              <div className="space-y-2">
                <label htmlFor="archivo-csv" className="block text-sm font-medium text-foreground">Archivo CSV</label>
                <input id="archivo-csv" type="file" accept=".csv" className="max-w-full" onChange={e => setFile(e.target.files?.[0] || null)} />
                <div className="flex flex-wrap items-center gap-3">
                  <Link href="/plantillas/import-grupos.csv" target="_blank" download>
                    <BotonSistema variante="ghost" tamaño="sm" icono={Download}>
                      Descargar plantilla CSV
                    </BotonSistema>
                  </Link>
                  <TextoSistema variante="sutil" tamaño="sm">Encabezados requeridos: nombre_grupo, segmento, temporada, miembros</TextoSistema>
                </div>
                <TextoSistema variante="muted" tamaño="sm">Formato miembros: &quot;Nombre Apellido|Líder|12345678; Otra Persona|Miembro|87654321&quot; (separa miembros con ;, cédula opcional en la 3ra posición)</TextoSistema>
              </div>

              <PieAccionesSistema fijo={false} className="bg-transparent">
                <BotonSistema type="submit" variante="primario" tamaño="md" disabled={!file || subiendo} cargando={subiendo} icono={Upload}>
                  Subir CSV
                </BotonSistema>
              </PieAccionesSistema>
            </form>
          </TarjetaSistema>

          {error && (
            <TarjetaSistema>
              <p className="text-danger-text text-sm">{error}</p>
            </TarjetaSistema>
          )}

          {resultado && (
            <TarjetaSistema>
              <TituloSistema nivel={3}>Resultado</TituloSistema>
              <div className="mt-3 space-y-2 text-sm">
                {resultado.resultados?.map((r: any, idx: number) => (
                  <div key={idx} className={r.ok ? 'text-success-text' : 'text-danger-text'}>
                    Fila {r.fila}: {r.detalle}
                    {r.grupoId && <span className="text-muted-foreground"> (ID: {r.grupoId})</span>}
                  </div>
                ))}
              </div>
            </TarjetaSistema>
          )}
        </SeccionesSistema>
      </PaginaSistema>
)
}
