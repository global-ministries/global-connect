import Link from 'next/link'
import { Eye, Plus, TicketIcon } from 'lucide-react'

import { listSupportTickets } from '@/lib/actions/support.actions'
import { exigirAcceso } from '@/lib/navegacion/acceso'
import { formatSupportCategory, formatSupportSeverity, formatSupportStatus } from '@/lib/support/support-labels'

import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { BadgeSistema, BotonSistema, PaginaSistema, TarjetaSistema, TextoSistema } from '@/components/ui/sistema-diseno'

import { CLASE_ENLACE_DETALLE, CLASE_ICONO_TICKET, claseFiltro } from '../estilos'

const TICKET_FILTERS = [
  { value: 'todos', label: 'Todos' },
  { value: 'abiertos', label: 'Abiertos' },
  { value: 'resueltos', label: 'Resueltos' },
  { value: 'cerrados', label: 'Cerrados' },
] as const

type TicketFilter = (typeof TICKET_FILTERS)[number]['value']

export default async function TicketsPage({ searchParams }: { searchParams?: Promise<{ estado?: string }> } = {}) {
  // Open to any session: the person's own tickets (the registry's RUTAS_ABIERTAS).
  await exigirAcceso('/ayuda/tickets')
  const params = await searchParams
  const activeFilter = normalizeTicketFilter(params?.estado)
  const result = await listSupportTickets()
  const tickets = result.success ? result.tickets : []
  const filteredTickets = tickets.filter((ticket) => matchesTicketFilter(ticket.status, activeFilter))
  type TicketSummary = (typeof tickets)[number]

  const columns: DataTableColumn<TicketSummary>[] = [
    {
      key: 'ticket',
      header: 'Ticket',
      cell: (ticket) => <TicketIdentity ticket={ticket} />,
      className: 'min-w-[300px] whitespace-nowrap',
    },
    {
      key: 'category',
      header: 'Categoria',
      cell: (ticket) => formatSupportCategory(ticket.category),
      className: 'text-sm text-muted-foreground',
    },
    {
      key: 'severity',
      header: 'Severidad',
      cell: (ticket) => formatSupportSeverity(ticket.severity),
      className: 'text-sm text-muted-foreground',
    },
    {
      key: 'status',
      header: 'Estado',
      cell: (ticket) => <BadgeSistema variante="info">{formatSupportStatus(ticket.status)}</BadgeSistema>,
    },
    {
      key: 'createdAt',
      header: 'Fecha',
      cell: (ticket) => formatTicketDate(ticket.createdAt),
      className: 'hidden text-sm text-muted-foreground lg:table-cell',
      headerClassName: 'hidden lg:table-cell',
    },
    {
      key: 'actions',
      header: 'Acciones',
      cell: (ticket) => (
        <Link href={`/ayuda/tickets/${ticket.id}`} className={CLASE_ENLACE_DETALLE}>
          <Eye className="h-4 w-4" aria-hidden="true" />
          Ver detalle
        </Link>
      ),
      className: 'whitespace-nowrap text-sm',
    },
  ]

  return (
    <PaginaSistema
      titulo="Mis tickets de soporte"
      acciones={
        <BotonSistema asChild tamaño="sm" icono={Plus}>
          <Link href="/ayuda/reportar">Nuevo ticket</Link>
        </BotonSistema>
      }
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <TicketFilterPills activeFilter={activeFilter} />
        {/* The desktop header holds this action; mobile keeps it in the page. */}
        <BotonSistema asChild icono={Plus} className="w-full md:hidden">
          <Link href="/ayuda/reportar">Nuevo ticket</Link>
        </BotonSistema>
      </div>
      <DataTable
        rows={filteredTickets}
        columns={columns}
        getRowKey={(ticket) => ticket.id}
        caption="Historial de tickets de soporte enviados por ti."
        getRowHref={(ticket) => `/ayuda/tickets/${ticket.id}`}
        getRowLabel={(ticket) => `#${ticket.ticketNumber} ${ticket.title}`}
        emptyState={<TextoSistema variante="sutil">{getEmptyStateMessage(activeFilter)}</TextoSistema>}
        className="hidden md:block"
      />
      <TicketsMobileList tickets={filteredTickets} emptyMessage={getEmptyStateMessage(activeFilter)} />
    </PaginaSistema>
  )
}

function TicketFilterPills({ activeFilter }: { activeFilter: TicketFilter }) {
  return (
    <nav aria-label="Filtrar tickets por estado" className="min-w-0 overflow-x-auto">
      <div className="inline-flex items-center gap-1 rounded-2xl border border-border/30 bg-card/60 p-1 shadow-sm backdrop-blur">
        {TICKET_FILTERS.map((filter) => {
          const isActive = filter.value === activeFilter
          const href = filter.value === 'todos' ? '/ayuda/tickets' : `/ayuda/tickets?estado=${filter.value}`

          return (
            <Link
              key={filter.value}
              href={href}
              aria-current={isActive ? 'page' : undefined}
              className={claseFiltro(isActive)}
            >
              {filter.label}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

function TicketIdentity({ ticket }: { ticket: TicketRow }) {
  return (
    <div className="flex items-center gap-3">
      <div className={`h-10 w-16 ${CLASE_ICONO_TICKET}`}>
        <TicketIcon className="h-4 w-4 text-white" aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-2 font-medium text-foreground">
          <span>#{ticket.ticketNumber}</span>
          <span className="truncate">{ticket.title}</span>
        </div>
        <div className="mt-0.5 text-xs text-muted-foreground">Creado {formatTicketDate(ticket.createdAt)}</div>
      </div>
    </div>
  )
}

function TicketsMobileList({ tickets, emptyMessage }: { tickets: TicketRow[]; emptyMessage: string }) {
  if (tickets.length === 0) {
    return (
      <TarjetaSistema className="p-8 text-center md:hidden">
        <TicketIcon className="mx-auto mb-3 h-12 w-12 text-muted-foreground/40" aria-hidden="true" />
        <TextoSistema variante="sutil">{emptyMessage}</TextoSistema>
      </TarjetaSistema>
    )
  }

  return (
    <div className="space-y-4 md:hidden">
      {tickets.map((ticket) => (
        <TarjetaSistema key={ticket.id} className="p-4">
          <div className="flex items-start gap-3">
            <div className={`mt-0.5 h-8 w-12 ${CLASE_ICONO_TICKET}`}>
              <TicketIcon className="h-4 w-4 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="mb-2 flex items-start justify-between gap-2">
                <Link href={`/ayuda/tickets/${ticket.id}`} className="min-w-0 flex-1 truncate rounded-md font-semibold text-foreground hover:text-brand-text focus-ring" aria-label={`#${ticket.ticketNumber} ${ticket.title}`}>
                  #{ticket.ticketNumber} {ticket.title}
                </Link>
                <BadgeSistema variante="info" tamaño="sm" className="shrink-0">
                  {formatSupportStatus(ticket.status)}
                </BadgeSistema>
              </div>
              <div className="space-y-1 text-sm text-muted-foreground">
                <div>
                  <span className="font-medium">Categoria:</span> {formatSupportCategory(ticket.category)}
                </div>
                <div>
                  <span className="font-medium">Severidad:</span> {formatSupportSeverity(ticket.severity)}
                </div>
                <div className="text-xs text-muted-foreground/70">{formatTicketDate(ticket.createdAt)}</div>
              </div>
              <Link href={`/ayuda/tickets/${ticket.id}`} className={`mt-2 ${CLASE_ENLACE_DETALLE}`}>
                <Eye className="h-4 w-4" aria-hidden="true" />
                Ver detalle
              </Link>
            </div>
          </div>
        </TarjetaSistema>
      ))}
    </div>
  )
}

function formatTicketDate(value: string) {
  return new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(new Date(value))
}

function normalizeTicketFilter(value: string | undefined): TicketFilter {
  return TICKET_FILTERS.some((filter) => filter.value === value) ? (value as TicketFilter) : 'todos'
}

function matchesTicketFilter(status: string, filter: TicketFilter) {
  if (filter === 'todos') return true
  if (filter === 'abiertos') return ['received', 'in_review', 'in_progress'].includes(status)
  if (filter === 'resueltos') return status === 'resolved'
  return status === 'closed'
}

function getEmptyStateMessage(filter: TicketFilter) {
  if (filter === 'todos') return 'Todavia no has enviado tickets de soporte.'
  return 'No hay tickets para este filtro.'
}

type TicketRow = Awaited<ReturnType<typeof listSupportTickets>> extends { tickets: infer Tickets }
  ? Tickets extends Array<infer Ticket>
    ? Ticket
    : never
  : never
