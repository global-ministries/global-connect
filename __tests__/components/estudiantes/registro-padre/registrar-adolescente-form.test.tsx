/**
 * «Registrar un adolescente» (odd/tasks/mis-hijos-unificado.md T2b, S3, L9):
 * the parent picks the school year first (from the campus scale), then the
 * teen's data and whether they are padre or tutor; the campus only when they
 * have several. After sending, the same neutral confirmation always; the
 * errors of the action show in the form.
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const opcionesRegistroAdolescente = jest.fn()
const solicitarRegistroAdolescente = jest.fn()
jest.mock('@/lib/actions/estudiantes-registro-padre.actions', () => ({
  opcionesRegistroAdolescente: (...a: unknown[]) => opcionesRegistroAdolescente(...a),
  solicitarRegistroAdolescente: (...a: unknown[]) => solicitarRegistroAdolescente(...a),
}))

import { RegistrarAdolescenteForm } from '@/components/estudiantes/registro-padre/registrar-adolescente-form'

const CONFIRMACION = 'Tu solicitud quedó pendiente; la dirección de Estudiantes la revisará'
const GRADOS = ['1er año', '2do año', '3er año', '4to año', '5to año', '6to año'].map((etiqueta, i) => ({ numero: i + 1, etiqueta }))
const BQTO = { id: 'c1', nombre: 'Barquisimeto', principal: true, grados: GRADOS }
const CABUDARE = { id: 'c2', nombre: 'Cabudare', principal: false, grados: GRADOS.slice(0, 3) }

beforeEach(() => {
  jest.clearAllMocks()
  opcionesRegistroAdolescente.mockResolvedValue({ ok: true, data: [BQTO] })
  solicitarRegistroAdolescente.mockResolvedValue({ ok: true })
})

async function llenar() {
  await userEvent.selectOptions(await screen.findByLabelText('Año escolar'), '2')
  await userEvent.type(screen.getByLabelText('Nombre'), 'Lucía')
  await userEvent.type(screen.getByLabelText('Apellido'), 'Mora')
  await userEvent.selectOptions(screen.getByLabelText('Género'), 'Femenino')
  await userEvent.type(screen.getByLabelText('Fecha de nacimiento'), '2013-05-04')
}

describe('RegistrarAdolescenteForm', () => {
  it('asks the school year first, from the campus scale, and no campus with only one', async () => {
    render(<RegistrarAdolescenteForm />)

    const anio = await screen.findByLabelText('Año escolar')
    // The school year comes before every other field.
    for (const otro of ['Nombre', 'Apellido', 'Género', 'Fecha de nacimiento', 'Eres su']) {
      expect(anio.compareDocumentPosition(screen.getByLabelText(otro)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
    expect(within(anio).getAllByRole('option').map((o) => o.textContent)).toEqual(['Elige…', ...GRADOS.map((g) => g.etiqueta)])
    expect(screen.queryByLabelText('Campus')).toBeNull()
    expect(screen.getByLabelText('Teléfono (opcional)')).toBeInTheDocument()
    expect(screen.getByLabelText('Cédula (opcional)')).toBeInTheDocument()
    expect(within(screen.getByLabelText('Eres su')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Padre o madre', 'Tutor'])
  })

  it('sends the request and shows the same neutral confirmation', async () => {
    render(<RegistrarAdolescenteForm />)
    await llenar()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }))

    expect(solicitarRegistroAdolescente).toHaveBeenCalledWith({
      campusId: 'c1', anio: 2, nombre: 'Lucía', apellido: 'Mora', genero: 'Femenino', fechaNacimiento: '2013-05-04', telefono: '', cedula: '', tipo: 'padre',
    })
    expect(await screen.findByRole('status')).toHaveTextContent(CONFIRMACION)
    expect(screen.queryByRole('button', { name: 'Enviar solicitud' })).toBeNull()
  })

  it('«Registrar otro adolescente» opens an empty form again; «Listo» calls onCerrar', async () => {
    const onCerrar = jest.fn()
    render(<RegistrarAdolescenteForm onCerrar={onCerrar} />)
    await llenar()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }))

    await userEvent.click(await screen.findByRole('button', { name: 'Listo' }))
    expect(onCerrar).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'Registrar otro adolescente' }))
    expect(screen.getByLabelText('Nombre')).toHaveValue('')
    expect(screen.getByLabelText('Año escolar')).toHaveValue('')
  })

  it('with several campuses asks the campus (principal preselected) and its school years follow it', async () => {
    opcionesRegistroAdolescente.mockResolvedValue({ ok: true, data: [BQTO, CABUDARE] })
    render(<RegistrarAdolescenteForm />)

    const campus = await screen.findByLabelText('Campus')
    expect(campus).toHaveValue('c1')
    await userEvent.selectOptions(campus, 'c2')
    expect(within(screen.getByLabelText('Año escolar')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Elige…', '1er año', '2do año', '3er año'])
    await llenar()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }))
    expect(solicitarRegistroAdolescente).toHaveBeenCalledWith(expect.objectContaining({ campusId: 'c2', anio: 2 }))
  })

  it('shows the error of the action and keeps the data', async () => {
    solicitarRegistroAdolescente.mockResolvedValue({ ok: false, message: 'Estudiantes recibe adolescentes de 11 a 17 años. Revisa la fecha de nacimiento.', codigo: 'edad_fuera_de_rango' })
    render(<RegistrarAdolescenteForm />)
    await llenar()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Estudiantes recibe adolescentes de 11 a 17 años. Revisa la fecha de nacimiento.')
    expect(screen.getByLabelText('Nombre')).toHaveValue('Lucía')
    expect(screen.queryByText(CONFIRMACION)).toBeNull()
  })

  it('explains a campus without Estudiantes and a failed read', async () => {
    opcionesRegistroAdolescente.mockResolvedValueOnce({ ok: true, data: [] })
    const { unmount } = render(<RegistrarAdolescenteForm />)
    expect(await screen.findByText('Por ahora tu campus no recibe registros de Estudiantes desde la app.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enviar solicitud' })).toBeNull()
    unmount()

    opcionesRegistroAdolescente.mockResolvedValueOnce({ ok: false, message: 'No pudimos cargar los años escolares. Cierra y vuelve a intentar.' })
    render(<RegistrarAdolescenteForm />)
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('No pudimos cargar los años escolares. Cierra y vuelve a intentar.'))
  })

  // H5: without a scale or when the read fails, the onboarding card is never stuck.
  it.each([
    ['a campus without Estudiantes', { ok: true, data: [] }, 'Por ahora tu campus no recibe registros de Estudiantes desde la app.'],
    ['a failed read', { ok: false, message: 'No pudimos cargar los años escolares. Cierra y vuelve a intentar.' }, 'No pudimos cargar los años escolares. Cierra y vuelve a intentar.'],
  ])('with %s shows the message and «Listo» leaves (onCerrar, else onCancelar)', async (_caso, respuesta, mensaje) => {
    opcionesRegistroAdolescente.mockResolvedValue(respuesta)
    const onCerrar = jest.fn()
    const { unmount } = render(<RegistrarAdolescenteForm onCerrar={onCerrar} />)
    expect(await screen.findByText(mensaje)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Listo' }))
    expect(onCerrar).toHaveBeenCalledTimes(1)
    unmount()

    const onCancelar = jest.fn()
    const segundo = render(<RegistrarAdolescenteForm onCancelar={onCancelar} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Listo' }))
    expect(onCancelar).toHaveBeenCalledTimes(1)
    segundo.unmount()

    // Without a way out given («Los dos»: «Seguir con Niños» is outside), no button.
    render(<RegistrarAdolescenteForm />)
    expect(await screen.findByText(mensaje)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Listo' })).toBeNull()
  })

  it('«Cancelar» only when onCancelar is given', async () => {
    const onCancelar = jest.fn()
    const { unmount } = render(<RegistrarAdolescenteForm onCancelar={onCancelar} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }))
    expect(onCancelar).toHaveBeenCalledTimes(1)
    unmount()

    render(<RegistrarAdolescenteForm />)
    await screen.findByLabelText('Año escolar')
    expect(screen.queryByRole('button', { name: 'Cancelar' })).toBeNull()
  })
})
