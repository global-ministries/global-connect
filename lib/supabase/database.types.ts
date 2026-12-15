export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      acciones_limitadas: {
        Row: {
          accion: string
          actor_id: string
          created_at: string
          id: number
        }
        ComputedFields: never
        Insert: {
          accion: string
          actor_id: string
          created_at?: string
          id?: never
        }
        Update: {
          accion?: string
          actor_id?: string
          created_at?: string
          id?: never
        }
        Relationships: [
          {
            foreignKeyName: "acciones_limitadas_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acciones_limitadas_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "acciones_limitadas_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "acciones_limitadas_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "acciones_limitadas_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      asistencia: {
        Row: {
          es_visitante: boolean | null
          evento_grupo_id: string
          fecha_registro: string
          id: string
          motivo_inasistencia: string | null
          motivo_tardanza: string | null
          motivo_tardanza_otro: string | null
          nota: string | null
          presente: boolean
          registrado_por_usuario_id: string | null
          tiempo_tardanza: number | null
          tipo_presencia: string | null
          usuario_id: string
          visitante_nombre: string | null
        }
        ComputedFields: never
        Insert: {
          es_visitante?: boolean | null
          evento_grupo_id: string
          fecha_registro?: string
          id?: string
          motivo_inasistencia?: string | null
          motivo_tardanza?: string | null
          motivo_tardanza_otro?: string | null
          nota?: string | null
          presente: boolean
          registrado_por_usuario_id?: string | null
          tiempo_tardanza?: number | null
          tipo_presencia?: string | null
          usuario_id: string
          visitante_nombre?: string | null
        }
        Update: {
          es_visitante?: boolean | null
          evento_grupo_id?: string
          fecha_registro?: string
          id?: string
          motivo_inasistencia?: string | null
          motivo_tardanza?: string | null
          motivo_tardanza_otro?: string | null
          nota?: string | null
          presente?: boolean
          registrado_por_usuario_id?: string | null
          tiempo_tardanza?: number | null
          tipo_presencia?: string | null
          usuario_id?: string
          visitante_nombre?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asistencia_evento_grupo_id_fkey"
            columns: ["evento_grupo_id"]
            isOneToOne: false
            referencedRelation: "eventos_grupo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asistencia_registrado_por_usuario_id_fkey"
            columns: ["registrado_por_usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asistencia_registrado_por_usuario_id_fkey"
            columns: ["registrado_por_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "asistencia_registrado_por_usuario_id_fkey"
            columns: ["registrado_por_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "asistencia_registrado_por_usuario_id_fkey"
            columns: ["registrado_por_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "asistencia_registrado_por_usuario_id_fkey"
            columns: ["registrado_por_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "asistencia_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asistencia_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "asistencia_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "asistencia_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "asistencia_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      audit_grupo_miembros: {
        Row: {
          action: string
          actor_auth_id: string | null
          actor_usuario_id: string | null
          grupo_id: string
          happened_at: string
          id: string
          new_data: Json | null
          old_data: Json | null
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_auth_id?: string | null
          actor_usuario_id?: string | null
          grupo_id: string
          happened_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          usuario_id: string
        }
        Update: {
          action?: string
          actor_auth_id?: string | null
          actor_usuario_id?: string | null
          grupo_id?: string
          happened_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          usuario_id?: string
        }
        Relationships: []
      }
      avisos_persona: {
        Row: {
          clave: string | null
          created_at: string
          cuerpo: string | null
          datos: NonNullable<Json>
          expira_at: string | null
          id: string
          leido_at: string | null
          persona_id: string
          tipo: string
          titulo: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          clave?: string | null
          created_at?: string
          cuerpo?: string | null
          datos?: NonNullable<Json>
          expira_at?: string | null
          id?: string
          leido_at?: string | null
          persona_id: string
          tipo: string
          titulo: string
          url?: string | null
        }
        Update: {
          clave?: string | null
          created_at?: string
          cuerpo?: string | null
          datos?: NonNullable<Json>
          expira_at?: string | null
          id?: string
          leido_at?: string | null
          persona_id?: string
          tipo?: string
          titulo?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "avisos_persona_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avisos_persona_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "avisos_persona_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "avisos_persona_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "avisos_persona_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      campus: {
        Row: {
          activo: boolean
          codigo: string
          created_at: string
          estado_id: string | null
          id: string
          nombre: string
          pais_id: string | null
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          codigo: string
          created_at?: string
          estado_id?: string | null
          id?: string
          nombre: string
          pais_id?: string | null
          tipo?: string
          updated_at?: string
        }
        Update: {
          activo?: boolean
          codigo?: string
          created_at?: string
          estado_id?: string | null
          id?: string
          nombre?: string
          pais_id?: string | null
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campus_estado_id_fkey"
            columns: ["estado_id"]
            isOneToOne: false
            referencedRelation: "estados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_pais_id_fkey"
            columns: ["pais_id"]
            isOneToOne: false
            referencedRelation: "paises"
            referencedColumns: ["id"]
          },
        ]
      }
      campus_localidades: {
        Row: {
          activo: boolean
          campus_id: string
          created_at: string
          id: string
          municipio_id: string | null
          nombre: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          campus_id: string
          created_at?: string
          id?: string
          municipio_id?: string | null
          nombre: string
        }
        Update: {
          activo?: boolean
          campus_id?: string
          created_at?: string
          id?: string
          municipio_id?: string | null
          nombre?: string
        }
        Relationships: [
          {
            foreignKeyName: "campus_localidades_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_localidades_municipio_id_fkey"
            columns: ["municipio_id"]
            isOneToOne: false
            referencedRelation: "municipios"
            referencedColumns: ["id"]
          },
        ]
      }
      casa_anfitriona_audit_events: {
        Row: {
          actor_user_id: string | null
          casa_anfitriona_id: string | null
          created_at: string
          event_data: NonNullable<Json>
          event_type: string
          grupo_id: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          casa_anfitriona_id?: string | null
          created_at?: string
          event_data?: NonNullable<Json>
          event_type: string
          grupo_id?: string | null
          id?: string
        }
        Update: {
          actor_user_id?: string | null
          casa_anfitriona_id?: string | null
          created_at?: string
          event_data?: NonNullable<Json>
          event_type?: string
          grupo_id?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "casa_anfitriona_audit_events_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "casa_anfitriona_audit_events_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "casa_anfitriona_audit_events_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "casa_anfitriona_audit_events_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "casa_anfitriona_audit_events_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "casa_anfitriona_audit_events_casa_anfitriona_id_fkey"
            columns: ["casa_anfitriona_id"]
            isOneToOne: false
            referencedRelation: "casas_anfitrionas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "casa_anfitriona_audit_events_casa_anfitriona_id_fkey"
            columns: ["casa_anfitriona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "casa_anfitriona_audit_events_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "casa_anfitriona_audit_events_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "v_grupos_supervisiones"
            referencedColumns: ["grupo_id"]
          },
          {
            foreignKeyName: "casa_anfitriona_audit_events_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "v_mapa_grupos_vida"
            referencedColumns: ["id"]
          },
        ]
      }
      casa_anfitriona_location_reviews: {
        Row: {
          casa_anfitriona_id: string
          created_at: string
          decided_at: string | null
          decision_by_user_id: string | null
          decision_notes: string | null
          id: string
          proposed_direccion_id: string
          requested_by_user_id: string | null
          review_type: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          casa_anfitriona_id: string
          created_at?: string
          decided_at?: string | null
          decision_by_user_id?: string | null
          decision_notes?: string | null
          id?: string
          proposed_direccion_id: string
          requested_by_user_id?: string | null
          review_type: string
          status?: string
          updated_at?: string
        }
        Update: {
          casa_anfitriona_id?: string
          created_at?: string
          decided_at?: string | null
          decision_by_user_id?: string | null
          decision_notes?: string | null
          id?: string
          proposed_direccion_id?: string
          requested_by_user_id?: string | null
          review_type?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "casa_anfitriona_location_reviews_casa_anfitriona_id_fkey"
            columns: ["casa_anfitriona_id"]
            isOneToOne: false
            referencedRelation: "casas_anfitrionas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "casa_anfitriona_location_reviews_casa_anfitriona_id_fkey"
            columns: ["casa_anfitriona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "casa_anfitriona_location_reviews_decision_by_user_id_fkey"
            columns: ["decision_by_user_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "casa_anfitriona_location_reviews_decision_by_user_id_fkey"
            columns: ["decision_by_user_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "casa_anfitriona_location_reviews_decision_by_user_id_fkey"
            columns: ["decision_by_user_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "casa_anfitriona_location_reviews_decision_by_user_id_fkey"
            columns: ["decision_by_user_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "casa_anfitriona_location_reviews_decision_by_user_id_fkey"
            columns: ["decision_by_user_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "casa_anfitriona_location_reviews_proposed_direccion_id_fkey"
            columns: ["proposed_direccion_id"]
            isOneToOne: false
            referencedRelation: "direcciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "casa_anfitriona_location_reviews_requested_by_user_id_fkey"
            columns: ["requested_by_user_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "casa_anfitriona_location_reviews_requested_by_user_id_fkey"
            columns: ["requested_by_user_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "casa_anfitriona_location_reviews_requested_by_user_id_fkey"
            columns: ["requested_by_user_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "casa_anfitriona_location_reviews_requested_by_user_id_fkey"
            columns: ["requested_by_user_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "casa_anfitriona_location_reviews_requested_by_user_id_fkey"
            columns: ["requested_by_user_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      casas_anfitrionas: {
        Row: {
          activa: boolean
          actualizado_en: string
          aprobada: boolean
          aprobada_en: string | null
          aprobada_por: string | null
          capacidad_maxima: number | null
          co_anfitrion_id: string | null
          creado_en: string
          descripcion: string | null
          direccion_id: string | null
          disponibilidad: NonNullable<Json>
          fotos_urls: string[]
          id: string
          nombre_lugar: string
          notas_privadas: string | null
          notas_publicas: string | null
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          actualizado_en?: string
          aprobada?: boolean
          aprobada_en?: string | null
          aprobada_por?: string | null
          capacidad_maxima?: number | null
          co_anfitrion_id?: string | null
          creado_en?: string
          descripcion?: string | null
          direccion_id?: string | null
          disponibilidad?: NonNullable<Json>
          fotos_urls?: string[]
          id?: string
          nombre_lugar: string
          notas_privadas?: string | null
          notas_publicas?: string | null
          usuario_id: string
        }
        Update: {
          activa?: boolean
          actualizado_en?: string
          aprobada?: boolean
          aprobada_en?: string | null
          aprobada_por?: string | null
          capacidad_maxima?: number | null
          co_anfitrion_id?: string | null
          creado_en?: string
          descripcion?: string | null
          direccion_id?: string | null
          disponibilidad?: NonNullable<Json>
          fotos_urls?: string[]
          id?: string
          nombre_lugar?: string
          notas_privadas?: string | null
          notas_publicas?: string | null
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "casas_anfitrionas_aprobada_por_fkey"
            columns: ["aprobada_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "casas_anfitrionas_aprobada_por_fkey"
            columns: ["aprobada_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "casas_anfitrionas_aprobada_por_fkey"
            columns: ["aprobada_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "casas_anfitrionas_aprobada_por_fkey"
            columns: ["aprobada_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "casas_anfitrionas_aprobada_por_fkey"
            columns: ["aprobada_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "casas_anfitrionas_co_anfitrion_id_fkey"
            columns: ["co_anfitrion_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "casas_anfitrionas_co_anfitrion_id_fkey"
            columns: ["co_anfitrion_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "casas_anfitrionas_co_anfitrion_id_fkey"
            columns: ["co_anfitrion_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "casas_anfitrionas_co_anfitrion_id_fkey"
            columns: ["co_anfitrion_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "casas_anfitrionas_co_anfitrion_id_fkey"
            columns: ["co_anfitrion_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "casas_anfitrionas_direccion_id_fkey"
            columns: ["direccion_id"]
            isOneToOne: false
            referencedRelation: "direcciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "casas_anfitrionas_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "casas_anfitrionas_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "casas_anfitrionas_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "casas_anfitrionas_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "casas_anfitrionas_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      configuracion_grupos_vida: {
        Row: {
          actualizado_en: string
          campus_id: string | null
          correo_semanal_habilitado: boolean | null
          creacion_grupos_habilitada: boolean
          creado_en: string
          dia_cierre_semanal: number | null
          dia_envio_correo: number | null
          dias_expiracion_solicitud: number
          hora_cierre: string | null
          hora_envio_correo: string | null
          id: string
          max_miembros_por_grupo: number | null
          modo_cierre_asistencia: string | null
          notificar_lider_ingreso: boolean
          permitir_lider_en_otro_grupo: boolean
          puntos_oracion_compartidos: boolean | null
          requiere_aprobacion_grupo_planificacion: boolean
          rol_minimo_eliminar_miembro: string
          umbral_atencion: number | null
          umbral_critico: number | null
          umbral_riesgo: number | null
          visitantes_habilitados: boolean | null
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          campus_id?: string | null
          correo_semanal_habilitado?: boolean | null
          creacion_grupos_habilitada?: boolean
          creado_en?: string
          dia_cierre_semanal?: number | null
          dia_envio_correo?: number | null
          dias_expiracion_solicitud?: number
          hora_cierre?: string | null
          hora_envio_correo?: string | null
          id?: string
          max_miembros_por_grupo?: number | null
          modo_cierre_asistencia?: string | null
          notificar_lider_ingreso?: boolean
          permitir_lider_en_otro_grupo?: boolean
          puntos_oracion_compartidos?: boolean | null
          requiere_aprobacion_grupo_planificacion?: boolean
          rol_minimo_eliminar_miembro?: string
          umbral_atencion?: number | null
          umbral_critico?: number | null
          umbral_riesgo?: number | null
          visitantes_habilitados?: boolean | null
        }
        Update: {
          actualizado_en?: string
          campus_id?: string | null
          correo_semanal_habilitado?: boolean | null
          creacion_grupos_habilitada?: boolean
          creado_en?: string
          dia_cierre_semanal?: number | null
          dia_envio_correo?: number | null
          dias_expiracion_solicitud?: number
          hora_cierre?: string | null
          hora_envio_correo?: string | null
          id?: string
          max_miembros_por_grupo?: number | null
          modo_cierre_asistencia?: string | null
          notificar_lider_ingreso?: boolean
          permitir_lider_en_otro_grupo?: boolean
          puntos_oracion_compartidos?: boolean | null
          requiere_aprobacion_grupo_planificacion?: boolean
          rol_minimo_eliminar_miembro?: string
          umbral_atencion?: number | null
          umbral_critico?: number | null
          umbral_riesgo?: number | null
          visitantes_habilitados?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "configuracion_grupos_vida_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: true
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
        ]
      }
      configuracion_plataforma: {
        Row: {
          actualizado_en: string | null
          color_primario: string | null
          color_secundario: string | null
          creado_en: string | null
          direccion: string | null
          email_contacto: string | null
          favicon_url: string | null
          id: string
          logo_dark_url: string | null
          logo_light_url: string | null
          nombre_organizacion: string | null
          telefono: string | null
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string | null
          color_primario?: string | null
          color_secundario?: string | null
          creado_en?: string | null
          direccion?: string | null
          email_contacto?: string | null
          favicon_url?: string | null
          id?: string
          logo_dark_url?: string | null
          logo_light_url?: string | null
          nombre_organizacion?: string | null
          telefono?: string | null
        }
        Update: {
          actualizado_en?: string | null
          color_primario?: string | null
          color_secundario?: string | null
          creado_en?: string | null
          direccion?: string | null
          email_contacto?: string | null
          favicon_url?: string | null
          id?: string
          logo_dark_url?: string | null
          logo_light_url?: string | null
          nombre_organizacion?: string | null
          telefono?: string | null
        }
        Relationships: []
      }
      debug_toolbar_whitelist: {
        Row: {
          created_at: string
          id: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          usuario_id: string
        }
        Update: {
          created_at?: string
          id?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "debug_toolbar_whitelist_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "debug_toolbar_whitelist_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "debug_toolbar_whitelist_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "debug_toolbar_whitelist_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "debug_toolbar_whitelist_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      dg_directores_etapa: {
        Row: {
          creado_en: string
          dg_usuario_id: string
          id: string
          segmento_lider_id: string
        }
        ComputedFields: never
        Insert: {
          creado_en?: string
          dg_usuario_id: string
          id?: string
          segmento_lider_id: string
        }
        Update: {
          creado_en?: string
          dg_usuario_id?: string
          id?: string
          segmento_lider_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dg_directores_etapa_dg_usuario_id_fkey"
            columns: ["dg_usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dg_directores_etapa_dg_usuario_id_fkey"
            columns: ["dg_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dg_directores_etapa_dg_usuario_id_fkey"
            columns: ["dg_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dg_directores_etapa_dg_usuario_id_fkey"
            columns: ["dg_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dg_directores_etapa_dg_usuario_id_fkey"
            columns: ["dg_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "dg_directores_etapa_segmento_lider_id_fkey"
            columns: ["segmento_lider_id"]
            isOneToOne: false
            referencedRelation: "segmento_lideres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dg_directores_etapa_segmento_lider_id_fkey"
            columns: ["segmento_lider_id"]
            isOneToOne: false
            referencedRelation: "v_directores_etapa_segmento"
            referencedColumns: ["director_etapa_segmento_lider_id"]
          },
        ]
      }
      dias_excepcion: {
        Row: {
          creado_por_usuario_id: string | null
          fecha_creacion: string
          fecha_fin: string | null
          fecha_inicio: string
          global: boolean
          grupo_id: string | null
          id: string
          nombre: string
        }
        ComputedFields: never
        Insert: {
          creado_por_usuario_id?: string | null
          fecha_creacion?: string
          fecha_fin?: string | null
          fecha_inicio: string
          global?: boolean
          grupo_id?: string | null
          id?: string
          nombre: string
        }
        Update: {
          creado_por_usuario_id?: string | null
          fecha_creacion?: string
          fecha_fin?: string | null
          fecha_inicio?: string
          global?: boolean
          grupo_id?: string | null
          id?: string
          nombre?: string
        }
        Relationships: [
          {
            foreignKeyName: "dias_excepcion_creado_por_usuario_id_fkey"
            columns: ["creado_por_usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dias_excepcion_creado_por_usuario_id_fkey"
            columns: ["creado_por_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dias_excepcion_creado_por_usuario_id_fkey"
            columns: ["creado_por_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dias_excepcion_creado_por_usuario_id_fkey"
            columns: ["creado_por_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dias_excepcion_creado_por_usuario_id_fkey"
            columns: ["creado_por_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "dias_excepcion_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dias_excepcion_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "v_grupos_supervisiones"
            referencedColumns: ["grupo_id"]
          },
          {
            foreignKeyName: "dias_excepcion_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "v_mapa_grupos_vida"
            referencedColumns: ["id"]
          },
        ]
      }
      direcciones: {
        Row: {
          barrio: string | null
          calle: string
          codigo_postal: string | null
          id: string
          latitud: number | null
          longitud: number | null
          parroquia_id: string | null
          referencia: string | null
        }
        ComputedFields: never
        Insert: {
          barrio?: string | null
          calle: string
          codigo_postal?: string | null
          id?: string
          latitud?: number | null
          longitud?: number | null
          parroquia_id?: string | null
          referencia?: string | null
        }
        Update: {
          barrio?: string | null
          calle?: string
          codigo_postal?: string | null
          id?: string
          latitud?: number | null
          longitud?: number | null
          parroquia_id?: string | null
          referencia?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "direcciones_parroquia_id_fkey"
            columns: ["parroquia_id"]
            isOneToOne: false
            referencedRelation: "parroquias"
            referencedColumns: ["id"]
          },
        ]
      }
      director_etapa_grupos: {
        Row: {
          director_etapa_id: string
          grupo_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          director_etapa_id: string
          grupo_id: string
          id?: string
        }
        Update: {
          director_etapa_id?: string
          grupo_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "director_etapa_grupos_director_etapa_id_fkey"
            columns: ["director_etapa_id"]
            isOneToOne: false
            referencedRelation: "segmento_lideres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "director_etapa_grupos_director_etapa_id_fkey"
            columns: ["director_etapa_id"]
            isOneToOne: false
            referencedRelation: "v_directores_etapa_segmento"
            referencedColumns: ["director_etapa_segmento_lider_id"]
          },
          {
            foreignKeyName: "director_etapa_grupos_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "director_etapa_grupos_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "v_grupos_supervisiones"
            referencedColumns: ["grupo_id"]
          },
          {
            foreignKeyName: "director_etapa_grupos_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "v_mapa_grupos_vida"
            referencedColumns: ["id"]
          },
        ]
      }
      director_etapa_ubicaciones: {
        Row: {
          director_etapa_id: string
          id: string
          segmento_ubicacion_id: string
        }
        ComputedFields: never
        Insert: {
          director_etapa_id: string
          id?: string
          segmento_ubicacion_id: string
        }
        Update: {
          director_etapa_id?: string
          id?: string
          segmento_ubicacion_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "director_etapa_ubicaciones_director_etapa_id_fkey"
            columns: ["director_etapa_id"]
            isOneToOne: true
            referencedRelation: "segmento_lideres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "director_etapa_ubicaciones_director_etapa_id_fkey"
            columns: ["director_etapa_id"]
            isOneToOne: true
            referencedRelation: "v_directores_etapa_segmento"
            referencedColumns: ["director_etapa_segmento_lider_id"]
          },
          {
            foreignKeyName: "director_etapa_ubicaciones_segmento_ubicacion_id_fkey"
            columns: ["segmento_ubicacion_id"]
            isOneToOne: false
            referencedRelation: "segmento_ubicaciones"
            referencedColumns: ["id"]
          },
        ]
      }
      director_general_directores: {
        Row: {
          created_at: string
          director_etapa_id: string
          director_general_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          director_etapa_id: string
          director_general_id: string
          id?: string
        }
        Update: {
          created_at?: string
          director_etapa_id?: string
          director_general_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "director_general_directores_director_etapa_id_fkey"
            columns: ["director_etapa_id"]
            isOneToOne: false
            referencedRelation: "segmento_lideres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "director_general_directores_director_etapa_id_fkey"
            columns: ["director_etapa_id"]
            isOneToOne: false
            referencedRelation: "v_directores_etapa_segmento"
            referencedColumns: ["director_etapa_segmento_lider_id"]
          },
          {
            foreignKeyName: "director_general_directores_director_general_id_fkey"
            columns: ["director_general_id"]
            isOneToOne: false
            referencedRelation: "segmento_lideres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "director_general_directores_director_general_id_fkey"
            columns: ["director_general_id"]
            isOneToOne: false
            referencedRelation: "v_directores_etapa_segmento"
            referencedColumns: ["director_etapa_segmento_lider_id"]
          },
        ]
      }
      director_general_segmentos: {
        Row: {
          alcance: string
          campus_id: string | null
          creado_en: string
          id: string
          segmento_id: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          alcance?: string
          campus_id?: string | null
          creado_en?: string
          id?: string
          segmento_id: string
          usuario_id: string
        }
        Update: {
          alcance?: string
          campus_id?: string | null
          creado_en?: string
          id?: string
          segmento_id?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "director_general_segmentos_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "director_general_segmentos_segmento_id_fkey"
            columns: ["segmento_id"]
            isOneToOne: false
            referencedRelation: "segmentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "director_general_segmentos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "director_general_segmentos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "director_general_segmentos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "director_general_segmentos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "director_general_segmentos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      disponibilidad_liderazgo: {
        Row: {
          actualizado_en: string
          dias_disponibles: string[]
          disponible_como_anfitrion: boolean
          disponible_como_lider: boolean
          disponible_como_voluntario: boolean
          horario_preferido: string | null
          id: string
          notas: string | null
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          dias_disponibles?: string[]
          disponible_como_anfitrion?: boolean
          disponible_como_lider?: boolean
          disponible_como_voluntario?: boolean
          horario_preferido?: string | null
          id?: string
          notas?: string | null
          usuario_id: string
        }
        Update: {
          actualizado_en?: string
          dias_disponibles?: string[]
          disponible_como_anfitrion?: boolean
          disponible_como_lider?: boolean
          disponible_como_voluntario?: boolean
          horario_preferido?: string | null
          id?: string
          notas?: string | null
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "disponibilidad_liderazgo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disponibilidad_liderazgo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "disponibilidad_liderazgo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "disponibilidad_liderazgo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "disponibilidad_liderazgo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      dps_asistencias: {
        Row: {
          convocado: boolean
          estado: string
          marcado_at: string
          marcado_por: string | null
          persona_id: string
          plan_id: string
        }
        ComputedFields: never
        Insert: {
          convocado: boolean
          estado: string
          marcado_at?: string
          marcado_por?: string | null
          persona_id: string
          plan_id: string
        }
        Update: {
          convocado?: boolean
          estado?: string
          marcado_at?: string
          marcado_por?: string | null
          persona_id?: string
          plan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dps_asistencias_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_asistencias_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_asistencias_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_asistencias_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_asistencias_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "dps_asistencias_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_asistencias_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_asistencias_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_asistencias_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_asistencias_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "dps_asistencias_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "dps_planes"
            referencedColumns: ["id"]
          },
        ]
      }
      dps_avisos: {
        Row: {
          cambio: boolean
          claves: string[]
          enviado_at: string
          enviado_por: string | null
          estado: string
          fecha: string
          fecha_antes: string | null
          horarios: NonNullable<Json>
          horarios_antes: Json | null
          id: string
          llegada: string
          llegada_antes: string | null
          motivo: string | null
          persona_id: string
          plan_id: string
          quitado: boolean
          respondido_at: string | null
          roles: NonNullable<Json>
          roles_antes: Json | null
          version: number
          visto_at: string | null
        }
        ComputedFields: never
        Insert: {
          cambio?: boolean
          claves: string[]
          enviado_at?: string
          enviado_por?: string | null
          estado?: string
          fecha: string
          fecha_antes?: string | null
          horarios: NonNullable<Json>
          horarios_antes?: Json | null
          id?: string
          llegada: string
          llegada_antes?: string | null
          motivo?: string | null
          persona_id: string
          plan_id: string
          quitado?: boolean
          respondido_at?: string | null
          roles: NonNullable<Json>
          roles_antes?: Json | null
          version?: number
          visto_at?: string | null
        }
        Update: {
          cambio?: boolean
          claves?: string[]
          enviado_at?: string
          enviado_por?: string | null
          estado?: string
          fecha?: string
          fecha_antes?: string | null
          horarios?: NonNullable<Json>
          horarios_antes?: Json | null
          id?: string
          llegada?: string
          llegada_antes?: string | null
          motivo?: string | null
          persona_id?: string
          plan_id?: string
          quitado?: boolean
          respondido_at?: string | null
          roles?: NonNullable<Json>
          roles_antes?: Json | null
          version?: number
          visto_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dps_avisos_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_avisos_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_avisos_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_avisos_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_avisos_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "dps_avisos_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_avisos_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_avisos_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_avisos_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_avisos_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "dps_avisos_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "dps_planes"
            referencedColumns: ["id"]
          },
        ]
      }
      dps_avisos_correos: {
        Row: {
          clave: string
          created_at: string
          datos: NonNullable<Json>
          disponible_en: string
          email: string | null
          enviado_en: string | null
          error: string | null
          estado: string
          id: string
          intentos: number
          nombre: string | null
          persona_id: string | null
          responder_email: string | null
          responder_nombre: string | null
          tipo: string
          vence: string | null
        }
        ComputedFields: never
        Insert: {
          clave: string
          created_at?: string
          datos?: NonNullable<Json>
          disponible_en?: string
          email?: string | null
          enviado_en?: string | null
          error?: string | null
          estado?: string
          id?: string
          intentos?: number
          nombre?: string | null
          persona_id?: string | null
          responder_email?: string | null
          responder_nombre?: string | null
          tipo: string
          vence?: string | null
        }
        Update: {
          clave?: string
          created_at?: string
          datos?: NonNullable<Json>
          disponible_en?: string
          email?: string | null
          enviado_en?: string | null
          error?: string | null
          estado?: string
          id?: string
          intentos?: number
          nombre?: string | null
          persona_id?: string | null
          responder_email?: string | null
          responder_nombre?: string | null
          tipo?: string
          vence?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dps_avisos_correos_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_avisos_correos_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_avisos_correos_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_avisos_correos_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_avisos_correos_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      dps_avisos_tokens: {
        Row: {
          aviso_id: string
          created_at: string
          hash: string
          version: number
        }
        ComputedFields: never
        Insert: {
          aviso_id: string
          created_at?: string
          hash: string
          version: number
        }
        Update: {
          aviso_id?: string
          created_at?: string
          hash?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "dps_avisos_tokens_aviso_id_fkey"
            columns: ["aviso_id"]
            isOneToOne: false
            referencedRelation: "dps_avisos"
            referencedColumns: ["id"]
          },
        ]
      }
      dps_config: {
        Row: {
          horarios: NonNullable<Json>
          id: boolean
          llegada: string
          recordatorio_activo: boolean
          recordatorio_dias: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          horarios?: NonNullable<Json>
          id?: boolean
          llegada?: string
          recordatorio_activo?: boolean
          recordatorio_dias?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          horarios?: NonNullable<Json>
          id?: boolean
          llegada?: string
          recordatorio_activo?: boolean
          recordatorio_dias?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dps_config_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_config_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_config_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_config_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_config_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      dps_convocados: {
        Row: {
          automatico: boolean
          created_at: string
          created_by: string | null
          id: string
          persona_id: string
          plan_id: string
          puesto_id: string
          servicio_id: string
        }
        ComputedFields: never
        Insert: {
          automatico?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          persona_id: string
          plan_id: string
          puesto_id: string
          servicio_id: string
        }
        Update: {
          automatico?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          persona_id?: string
          plan_id?: string
          puesto_id?: string
          servicio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dps_convocados_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_convocados_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_convocados_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_convocados_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_convocados_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "dps_convocados_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_convocados_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_convocados_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_convocados_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_convocados_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "dps_convocados_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "dps_planes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_convocados_puesto_id_fkey"
            columns: ["puesto_id"]
            isOneToOne: false
            referencedRelation: "dps_puestos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_convocados_servicio_id_fkey"
            columns: ["servicio_id"]
            isOneToOne: false
            referencedRelation: "dream_team_servicios"
            referencedColumns: ["id"]
          },
        ]
      }
      dps_listas_personas: {
        Row: {
          agregado_por: string | null
          created_at: string
          lista: string
          persona_id: string
        }
        ComputedFields: never
        Insert: {
          agregado_por?: string | null
          created_at?: string
          lista: string
          persona_id: string
        }
        Update: {
          agregado_por?: string | null
          created_at?: string
          lista?: string
          persona_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dps_listas_personas_agregado_por_fkey"
            columns: ["agregado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_listas_personas_agregado_por_fkey"
            columns: ["agregado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_listas_personas_agregado_por_fkey"
            columns: ["agregado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_listas_personas_agregado_por_fkey"
            columns: ["agregado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_listas_personas_agregado_por_fkey"
            columns: ["agregado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "dps_listas_personas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_listas_personas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_listas_personas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_listas_personas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_listas_personas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      dps_orden_items: {
        Row: {
          created_at: string
          duracion_seg: number
          fase: string | null
          id: string
          notas: string | null
          plan_id: string
          posicion: number
          responsable: string | null
          tipo: string
          titulo: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duracion_seg?: number
          fase?: string | null
          id?: string
          notas?: string | null
          plan_id: string
          posicion: number
          responsable?: string | null
          tipo: string
          titulo: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          duracion_seg?: number
          fase?: string | null
          id?: string
          notas?: string | null
          plan_id?: string
          posicion?: number
          responsable?: string | null
          tipo?: string
          titulo?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dps_orden_items_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "dps_planes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_orden_items_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_orden_items_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_orden_items_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_orden_items_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_orden_items_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      dps_pasan_asistencia: {
        Row: {
          equipo_id: string
          habilitado: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          equipo_id: string
          habilitado: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          equipo_id?: string
          habilitado?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dps_pasan_asistencia_equipo_id_fkey"
            columns: ["equipo_id"]
            isOneToOne: true
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_pasan_asistencia_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_pasan_asistencia_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_pasan_asistencia_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_pasan_asistencia_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_pasan_asistencia_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      dps_plan_personas: {
        Row: {
          columna: string
          id: string
          persona_id: string | null
          plan_id: string
          posicion: number
          texto: string | null
        }
        ComputedFields: never
        Insert: {
          columna: string
          id?: string
          persona_id?: string | null
          plan_id: string
          posicion: number
          texto?: string | null
        }
        Update: {
          columna?: string
          id?: string
          persona_id?: string | null
          plan_id?: string
          posicion?: number
          texto?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dps_plan_personas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_plan_personas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_plan_personas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_plan_personas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_plan_personas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "dps_plan_personas_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "dps_planes"
            referencedColumns: ["id"]
          },
        ]
      }
      dps_planes: {
        Row: {
          campos: NonNullable<Json>
          comunicador_persona_id: string | null
          comunicador_texto: string | null
          created_at: string
          evento_id: string | null
          fecha: string
          horarios: NonNullable<Json>
          host_persona_id: string | null
          host_texto: string | null
          id: string
          llegada: string
          productor_persona_id: string | null
          productor_texto: string | null
          semana: number | null
          serie_id: string | null
          tipo: string
          titulo: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          campos?: NonNullable<Json>
          comunicador_persona_id?: string | null
          comunicador_texto?: string | null
          created_at?: string
          evento_id?: string | null
          fecha: string
          horarios: NonNullable<Json>
          host_persona_id?: string | null
          host_texto?: string | null
          id?: string
          llegada: string
          productor_persona_id?: string | null
          productor_texto?: string | null
          semana?: number | null
          serie_id?: string | null
          tipo: string
          titulo?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          campos?: NonNullable<Json>
          comunicador_persona_id?: string | null
          comunicador_texto?: string | null
          created_at?: string
          evento_id?: string | null
          fecha?: string
          horarios?: NonNullable<Json>
          host_persona_id?: string | null
          host_texto?: string | null
          id?: string
          llegada?: string
          productor_persona_id?: string | null
          productor_texto?: string | null
          semana?: number | null
          serie_id?: string | null
          tipo?: string
          titulo?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dps_planes_comunicador_persona_id_fkey"
            columns: ["comunicador_persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_planes_comunicador_persona_id_fkey"
            columns: ["comunicador_persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_planes_comunicador_persona_id_fkey"
            columns: ["comunicador_persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_planes_comunicador_persona_id_fkey"
            columns: ["comunicador_persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_planes_comunicador_persona_id_fkey"
            columns: ["comunicador_persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "dps_planes_host_persona_id_fkey"
            columns: ["host_persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_planes_host_persona_id_fkey"
            columns: ["host_persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_planes_host_persona_id_fkey"
            columns: ["host_persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_planes_host_persona_id_fkey"
            columns: ["host_persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_planes_host_persona_id_fkey"
            columns: ["host_persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "dps_planes_productor_persona_id_fkey"
            columns: ["productor_persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_planes_productor_persona_id_fkey"
            columns: ["productor_persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_planes_productor_persona_id_fkey"
            columns: ["productor_persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_planes_productor_persona_id_fkey"
            columns: ["productor_persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_planes_productor_persona_id_fkey"
            columns: ["productor_persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "dps_planes_serie_id_fkey"
            columns: ["serie_id"]
            isOneToOne: false
            referencedRelation: "dps_series"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_planes_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_planes_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_planes_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_planes_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_planes_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      dps_planificadores: {
        Row: {
          agregado_por: string | null
          created_at: string
          persona_id: string
        }
        ComputedFields: never
        Insert: {
          agregado_por?: string | null
          created_at?: string
          persona_id: string
        }
        Update: {
          agregado_por?: string | null
          created_at?: string
          persona_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dps_planificadores_agregado_por_fkey"
            columns: ["agregado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_planificadores_agregado_por_fkey"
            columns: ["agregado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_planificadores_agregado_por_fkey"
            columns: ["agregado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_planificadores_agregado_por_fkey"
            columns: ["agregado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_planificadores_agregado_por_fkey"
            columns: ["agregado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "dps_planificadores_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: true
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_planificadores_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: true
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_planificadores_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: true
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_planificadores_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: true
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_planificadores_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: true
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      dps_puestos: {
        Row: {
          activo: boolean
          cantidad: number
          created_at: string
          direccion_equipo_id: string | null
          equipo_id: string
          id: string
          nombre: string
          orden: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          cantidad?: number
          created_at?: string
          direccion_equipo_id?: string | null
          equipo_id: string
          id?: string
          nombre: string
          orden?: number
          updated_at?: string
        }
        Update: {
          activo?: boolean
          cantidad?: number
          created_at?: string
          direccion_equipo_id?: string | null
          equipo_id?: string
          id?: string
          nombre?: string
          orden?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dps_puestos_direccion_equipo_id_fkey"
            columns: ["direccion_equipo_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_puestos_equipo_id_fkey"
            columns: ["equipo_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
        ]
      }
      dps_series: {
        Row: {
          color: string
          created_at: string
          created_by: string | null
          enlace_recurso: string | null
          id: string
          imagen_path: string | null
          nombre: string
          primer_domingo: string
          semanas: number
          sinopsis: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          created_by?: string | null
          enlace_recurso?: string | null
          id?: string
          imagen_path?: string | null
          nombre: string
          primer_domingo: string
          semanas: number
          sinopsis?: string | null
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          created_by?: string | null
          enlace_recurso?: string | null
          id?: string
          imagen_path?: string | null
          nombre?: string
          primer_domingo?: string
          semanas?: number
          sinopsis?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dps_series_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dps_series_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dps_series_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dps_series_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dps_series_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      dream_team_asistencia_designados: {
        Row: {
          created_at: string
          designado_por: string | null
          equipo_id: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          designado_por?: string | null
          equipo_id: string
          usuario_id: string
        }
        Update: {
          created_at?: string
          designado_por?: string | null
          equipo_id?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dream_team_asistencia_designados_designado_por_fkey"
            columns: ["designado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_asistencia_designados_designado_por_fkey"
            columns: ["designado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dream_team_asistencia_designados_designado_por_fkey"
            columns: ["designado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dream_team_asistencia_designados_designado_por_fkey"
            columns: ["designado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dream_team_asistencia_designados_designado_por_fkey"
            columns: ["designado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "dream_team_asistencia_designados_equipo_id_fkey"
            columns: ["equipo_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_asistencia_designados_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_asistencia_designados_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dream_team_asistencia_designados_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dream_team_asistencia_designados_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dream_team_asistencia_designados_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      dream_team_asistencias: {
        Row: {
          esperado: boolean
          estado: string
          fecha: string
          id: string
          marcado_at: string
          marcado_por: string | null
          servicio_id: string
          turno_id: string
        }
        ComputedFields: never
        Insert: {
          esperado: boolean
          estado: string
          fecha: string
          id?: string
          marcado_at?: string
          marcado_por?: string | null
          servicio_id: string
          turno_id: string
        }
        Update: {
          esperado?: boolean
          estado?: string
          fecha?: string
          id?: string
          marcado_at?: string
          marcado_por?: string | null
          servicio_id?: string
          turno_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dream_team_asistencias_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_asistencias_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dream_team_asistencias_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dream_team_asistencias_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dream_team_asistencias_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "dream_team_asistencias_servicio_id_fkey"
            columns: ["servicio_id"]
            isOneToOne: false
            referencedRelation: "dream_team_servicios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_asistencias_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "dream_team_turnos"
            referencedColumns: ["id"]
          },
        ]
      }
      dream_team_capability_grants: {
        Row: {
          capability_key: string
          experience: string
          granted_at: string
          id: string
          persona_id: string
          revoked_at: string | null
          scope_id: string | null
          scope_type: string
          source: string
        }
        ComputedFields: never
        Insert: {
          capability_key: string
          experience: string
          granted_at?: string
          id?: string
          persona_id: string
          revoked_at?: string | null
          scope_id?: string | null
          scope_type: string
          source?: string
        }
        Update: {
          capability_key?: string
          experience?: string
          granted_at?: string
          id?: string
          persona_id?: string
          revoked_at?: string | null
          scope_id?: string | null
          scope_type?: string
          source?: string
        }
        Relationships: []
      }
      dream_team_equipo_turnos: {
        Row: {
          created_at: string
          equipo_id: string
          min_servidores: number
          turno_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          equipo_id: string
          min_servidores?: number
          turno_id: string
        }
        Update: {
          created_at?: string
          equipo_id?: string
          min_servidores?: number
          turno_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dream_team_equipo_turnos_equipo_id_fkey"
            columns: ["equipo_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_equipo_turnos_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "dream_team_turnos"
            referencedColumns: ["id"]
          },
        ]
      }
      dream_team_equipos: {
        Row: {
          activo: boolean
          created_at: string
          experiencia: string
          id: string
          label: string
          parent_equipo_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          created_at?: string
          experiencia: string
          id?: string
          label: string
          parent_equipo_id?: string | null
          updated_at?: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          experiencia?: string
          id?: string
          label?: string
          parent_equipo_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dream_team_equipos_parent_equipo_id_fkey"
            columns: ["parent_equipo_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
        ]
      }
      dream_team_estados_historial: {
        Row: {
          actor_persona_id: string
          detalle_motivo: string | null
          estado_anterior: Database["public"]["Enums"]["dream_team_estado"]
          estado_nuevo: Database["public"]["Enums"]["dream_team_estado"]
          fecha: string
          id: string
          motivo: Database["public"]["Enums"]["dream_team_transicion_motivo"]
          paused_grants_snapshot: Json | null
          servicio_id: string
        }
        ComputedFields: never
        Insert: {
          actor_persona_id: string
          detalle_motivo?: string | null
          estado_anterior: Database["public"]["Enums"]["dream_team_estado"]
          estado_nuevo: Database["public"]["Enums"]["dream_team_estado"]
          fecha?: string
          id?: string
          motivo: Database["public"]["Enums"]["dream_team_transicion_motivo"]
          paused_grants_snapshot?: Json | null
          servicio_id: string
        }
        Update: {
          actor_persona_id?: string
          detalle_motivo?: string | null
          estado_anterior?: Database["public"]["Enums"]["dream_team_estado"]
          estado_nuevo?: Database["public"]["Enums"]["dream_team_estado"]
          fecha?: string
          id?: string
          motivo?: Database["public"]["Enums"]["dream_team_transicion_motivo"]
          paused_grants_snapshot?: Json | null
          servicio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dream_team_estados_historial_servicio_id_fkey"
            columns: ["servicio_id"]
            isOneToOne: false
            referencedRelation: "dream_team_servicios"
            referencedColumns: ["id"]
          },
        ]
      }
      dream_team_fechas_bloqueadas: {
        Row: {
          created_at: string
          desde: string
          hasta: string
          id: string
          nota: string | null
          persona_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          desde: string
          hasta: string
          id?: string
          nota?: string | null
          persona_id: string
        }
        Update: {
          created_at?: string
          desde?: string
          hasta?: string
          id?: string
          nota?: string | null
          persona_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dream_team_fechas_bloqueadas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_fechas_bloqueadas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dream_team_fechas_bloqueadas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dream_team_fechas_bloqueadas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dream_team_fechas_bloqueadas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      dream_team_participation_eventos: {
        Row: {
          fecha: string
          id: string
          payload: NonNullable<Json>
          persona_id: string
          servicio_id: string
          tipo_evento: string
        }
        ComputedFields: never
        Insert: {
          fecha?: string
          id?: string
          payload?: NonNullable<Json>
          persona_id: string
          servicio_id: string
          tipo_evento: string
        }
        Update: {
          fecha?: string
          id?: string
          payload?: NonNullable<Json>
          persona_id?: string
          servicio_id?: string
          tipo_evento?: string
        }
        Relationships: [
          {
            foreignKeyName: "dream_team_participation_eventos_servicio_id_fkey"
            columns: ["servicio_id"]
            isOneToOne: false
            referencedRelation: "dream_team_servicios"
            referencedColumns: ["id"]
          },
        ]
      }
      dream_team_requisitos: {
        Row: {
          codigo: string
          created_at: string
          equipo_id: string
          id: string
          label: string
          obligatoriedad: Database["public"]["Enums"]["dream_team_obligatoriedad"]
          rol_id: string
          tipo: Database["public"]["Enums"]["dream_team_requisito_tipo"]
        }
        ComputedFields: never
        Insert: {
          codigo: string
          created_at?: string
          equipo_id: string
          id?: string
          label: string
          obligatoriedad: Database["public"]["Enums"]["dream_team_obligatoriedad"]
          rol_id: string
          tipo: Database["public"]["Enums"]["dream_team_requisito_tipo"]
        }
        Update: {
          codigo?: string
          created_at?: string
          equipo_id?: string
          id?: string
          label?: string
          obligatoriedad?: Database["public"]["Enums"]["dream_team_obligatoriedad"]
          rol_id?: string
          tipo?: Database["public"]["Enums"]["dream_team_requisito_tipo"]
        }
        Relationships: [
          {
            foreignKeyName: "dream_team_requisitos_equipo_id_fkey"
            columns: ["equipo_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_requisitos_rol_id_fkey"
            columns: ["rol_id"]
            isOneToOne: false
            referencedRelation: "dream_team_roles"
            referencedColumns: ["id"]
          },
        ]
      }
      dream_team_requisitos_verificacion: {
        Row: {
          created_at: string
          estado: Database["public"]["Enums"]["dream_team_requisito_estado"]
          fecha_vencimiento: string | null
          fecha_verificacion: string | null
          id: string
          requisito_id: string
          servicio_id: string
          updated_at: string
          verificado_por: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          estado?: Database["public"]["Enums"]["dream_team_requisito_estado"]
          fecha_vencimiento?: string | null
          fecha_verificacion?: string | null
          id?: string
          requisito_id: string
          servicio_id: string
          updated_at?: string
          verificado_por?: string | null
        }
        Update: {
          created_at?: string
          estado?: Database["public"]["Enums"]["dream_team_requisito_estado"]
          fecha_vencimiento?: string | null
          fecha_verificacion?: string | null
          id?: string
          requisito_id?: string
          servicio_id?: string
          updated_at?: string
          verificado_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dream_team_requisitos_verificacion_requisito_id_fkey"
            columns: ["requisito_id"]
            isOneToOne: false
            referencedRelation: "dream_team_requisitos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_requisitos_verificacion_servicio_id_fkey"
            columns: ["servicio_id"]
            isOneToOne: false
            referencedRelation: "dream_team_servicios"
            referencedColumns: ["id"]
          },
        ]
      }
      dream_team_roles: {
        Row: {
          activo: boolean
          created_at: string
          equipo_id: string
          id: string
          label: string
          nivel: string
          parent_rol_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          created_at?: string
          equipo_id: string
          id?: string
          label: string
          nivel: string
          parent_rol_id?: string | null
          updated_at?: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          equipo_id?: string
          id?: string
          label?: string
          nivel?: string
          parent_rol_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dream_team_roles_equipo_id_fkey"
            columns: ["equipo_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_roles_parent_rol_id_fkey"
            columns: ["parent_rol_id"]
            isOneToOne: false
            referencedRelation: "dream_team_roles"
            referencedColumns: ["id"]
          },
        ]
      }
      dream_team_servicio_turnos: {
        Row: {
          created_at: string
          fecha_ancla: string | null
          frecuencia: string
          servicio_id: string
          turno_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fecha_ancla?: string | null
          frecuencia?: string
          servicio_id: string
          turno_id: string
        }
        Update: {
          created_at?: string
          fecha_ancla?: string | null
          frecuencia?: string
          servicio_id?: string
          turno_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dream_team_servicio_turnos_servicio_id_fkey"
            columns: ["servicio_id"]
            isOneToOne: false
            referencedRelation: "dream_team_servicios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_servicio_turnos_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "dream_team_turnos"
            referencedColumns: ["id"]
          },
        ]
      }
      dream_team_servicios: {
        Row: {
          created_at: string
          equipo_id: string
          estado: Database["public"]["Enums"]["dream_team_estado"]
          fecha_fin: string | null
          fecha_inicio: string
          id: string
          motivo_actual: Database["public"]["Enums"]["dream_team_transicion_motivo"]
          persona_id: string
          rol_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          equipo_id: string
          estado?: Database["public"]["Enums"]["dream_team_estado"]
          fecha_fin?: string | null
          fecha_inicio?: string
          id?: string
          motivo_actual?: Database["public"]["Enums"]["dream_team_transicion_motivo"]
          persona_id: string
          rol_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          created_at?: string
          equipo_id?: string
          estado?: Database["public"]["Enums"]["dream_team_estado"]
          fecha_fin?: string | null
          fecha_inicio?: string
          id?: string
          motivo_actual?: Database["public"]["Enums"]["dream_team_transicion_motivo"]
          persona_id?: string
          rol_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "dream_team_servicios_equipo_id_fkey"
            columns: ["equipo_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_servicios_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_servicios_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dream_team_servicios_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dream_team_servicios_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dream_team_servicios_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "dream_team_servicios_rol_id_fkey"
            columns: ["rol_id"]
            isOneToOne: false
            referencedRelation: "dream_team_roles"
            referencedColumns: ["id"]
          },
        ]
      }
      dream_team_solicitudes_cambio_area: {
        Row: {
          created_at: string
          equipo_destino_id: string
          equipo_origen_id: string
          estado: string
          id: string
          motivo: string
          nota: string | null
          respuesta: string | null
          resuelto_at: string | null
          resuelto_por: string | null
          rol_destino_id: string
          rol_origen_id: string
          servicio_destino_id: string | null
          servicio_id: string
          solicitante_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          equipo_destino_id: string
          equipo_origen_id: string
          estado?: string
          id?: string
          motivo: string
          nota?: string | null
          respuesta?: string | null
          resuelto_at?: string | null
          resuelto_por?: string | null
          rol_destino_id: string
          rol_origen_id: string
          servicio_destino_id?: string | null
          servicio_id: string
          solicitante_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          equipo_destino_id?: string
          equipo_origen_id?: string
          estado?: string
          id?: string
          motivo?: string
          nota?: string | null
          respuesta?: string | null
          resuelto_at?: string | null
          resuelto_por?: string | null
          rol_destino_id?: string
          rol_origen_id?: string
          servicio_destino_id?: string | null
          servicio_id?: string
          solicitante_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dream_team_solicitudes_cambio_area_equipo_destino_id_fkey"
            columns: ["equipo_destino_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_solicitudes_cambio_area_equipo_origen_id_fkey"
            columns: ["equipo_origen_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_solicitudes_cambio_area_resuelto_por_fkey"
            columns: ["resuelto_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_solicitudes_cambio_area_resuelto_por_fkey"
            columns: ["resuelto_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dream_team_solicitudes_cambio_area_resuelto_por_fkey"
            columns: ["resuelto_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dream_team_solicitudes_cambio_area_resuelto_por_fkey"
            columns: ["resuelto_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dream_team_solicitudes_cambio_area_resuelto_por_fkey"
            columns: ["resuelto_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "dream_team_solicitudes_cambio_area_rol_destino_id_fkey"
            columns: ["rol_destino_id"]
            isOneToOne: false
            referencedRelation: "dream_team_roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_solicitudes_cambio_area_rol_origen_id_fkey"
            columns: ["rol_origen_id"]
            isOneToOne: false
            referencedRelation: "dream_team_roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_solicitudes_cambio_area_servicio_destino_id_fkey"
            columns: ["servicio_destino_id"]
            isOneToOne: false
            referencedRelation: "dream_team_servicios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_solicitudes_cambio_area_servicio_id_fkey"
            columns: ["servicio_id"]
            isOneToOne: false
            referencedRelation: "dream_team_servicios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_solicitudes_cambio_area_solicitante_id_fkey"
            columns: ["solicitante_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dream_team_solicitudes_cambio_area_solicitante_id_fkey"
            columns: ["solicitante_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "dream_team_solicitudes_cambio_area_solicitante_id_fkey"
            columns: ["solicitante_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "dream_team_solicitudes_cambio_area_solicitante_id_fkey"
            columns: ["solicitante_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "dream_team_solicitudes_cambio_area_solicitante_id_fkey"
            columns: ["solicitante_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      dream_team_turno_fecha_servidores: {
        Row: {
          created_at: string
          servicio_id: string
          turno_fecha_id: string
          turno_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          servicio_id: string
          turno_fecha_id: string
          turno_id: string
        }
        Update: {
          created_at?: string
          servicio_id?: string
          turno_fecha_id?: string
          turno_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dream_team_turno_fecha_servidores_servicio_id_turno_id_fkey"
            columns: ["servicio_id", "turno_id"]
            isOneToOne: false
            referencedRelation: "dream_team_servicio_turnos"
            referencedColumns: ["servicio_id", "turno_id"]
          },
          {
            foreignKeyName: "dream_team_turno_fecha_servidores_turno_fecha_id_turno_id_fkey"
            columns: ["turno_fecha_id", "turno_id"]
            isOneToOne: false
            referencedRelation: "dream_team_turno_fechas"
            referencedColumns: ["id", "turno_id"]
          },
        ]
      }
      dream_team_turno_fechas: {
        Row: {
          created_at: string
          fecha: string
          hora: string | null
          id: string
          nota: string | null
          turno_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fecha: string
          hora?: string | null
          id?: string
          nota?: string | null
          turno_id: string
        }
        Update: {
          created_at?: string
          fecha?: string
          hora?: string | null
          id?: string
          nota?: string | null
          turno_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dream_team_turno_fechas_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "dream_team_turnos"
            referencedColumns: ["id"]
          },
        ]
      }
      dream_team_turnos: {
        Row: {
          activo: boolean
          campus_id: string
          created_at: string
          dia_semana: number
          hora: string
          id: string
          nombre: string
          orden: number
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          campus_id: string
          created_at?: string
          dia_semana: number
          hora: string
          id?: string
          nombre: string
          orden?: number
          tipo?: string
          updated_at?: string
        }
        Update: {
          activo?: boolean
          campus_id?: string
          created_at?: string
          dia_semana?: number
          hora?: string
          id?: string
          nombre?: string
          orden?: number
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dream_team_turnos_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
        ]
      }
      embudo_direcciones_corto_plazo: {
        Row: {
          created_at: string
          equipo_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          equipo_id: string
        }
        Update: {
          created_at?: string
          equipo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "embudo_direcciones_corto_plazo_equipo_id_fkey"
            columns: ["equipo_id"]
            isOneToOne: true
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
        ]
      }
      estados: {
        Row: {
          id: string
          nombre: string
          pais_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          nombre: string
          pais_id: string
        }
        Update: {
          id?: string
          nombre?: string
          pais_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "estados_pais_id_fkey"
            columns: ["pais_id"]
            isOneToOne: false
            referencedRelation: "paises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_pais_id"
            columns: ["pais_id"]
            isOneToOne: false
            referencedRelation: "paises"
            referencedColumns: ["id"]
          },
        ]
      }
      estudiantes_asistencias: {
        Row: {
          era_visitante: boolean
          estado: string
          marcado_at: string
          marcado_por: string | null
          persona_id: string
          reunion_id: string
        }
        ComputedFields: never
        Insert: {
          era_visitante?: boolean
          estado: string
          marcado_at?: string
          marcado_por?: string | null
          persona_id: string
          reunion_id: string
        }
        Update: {
          era_visitante?: boolean
          estado?: string
          marcado_at?: string
          marcado_por?: string | null
          persona_id?: string
          reunion_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "estudiantes_asistencias_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_asistencias_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_asistencias_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_asistencias_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "estudiantes_asistencias_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "estudiantes_asistencias_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_asistencias_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_asistencias_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_asistencias_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "estudiantes_asistencias_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "estudiantes_asistencias_reunion_id_fkey"
            columns: ["reunion_id"]
            isOneToOne: false
            referencedRelation: "estudiantes_reuniones"
            referencedColumns: ["id"]
          },
        ]
      }
      estudiantes_escala: {
        Row: {
          ambito_id: string
          campus_id: string
          created_at: string
          etiqueta: string
          numero: number
        }
        ComputedFields: never
        Insert: {
          ambito_id: string
          campus_id: string
          created_at?: string
          etiqueta: string
          numero: number
        }
        Update: {
          ambito_id?: string
          campus_id?: string
          created_at?: string
          etiqueta?: string
          numero?: number
        }
        Relationships: [
          {
            foreignKeyName: "estudiantes_escala_ambito_id_fkey"
            columns: ["ambito_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_escala_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
        ]
      }
      estudiantes_fichas: {
        Row: {
          anio_actual: number | null
          anio_final: number | null
          campus_id: string
          created_at: string
          egresado_at: string | null
          persona_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          anio_actual?: number | null
          anio_final?: number | null
          campus_id: string
          created_at?: string
          egresado_at?: string | null
          persona_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          anio_actual?: number | null
          anio_final?: number | null
          campus_id?: string
          created_at?: string
          egresado_at?: string | null
          persona_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "estudiantes_fichas_campus_id_anio_actual_fkey"
            columns: ["campus_id", "anio_actual"]
            isOneToOne: false
            referencedRelation: "estudiantes_escala"
            referencedColumns: ["campus_id", "numero"]
          },
          {
            foreignKeyName: "estudiantes_fichas_campus_id_anio_final_fkey"
            columns: ["campus_id", "anio_final"]
            isOneToOne: false
            referencedRelation: "estudiantes_escala"
            referencedColumns: ["campus_id", "numero"]
          },
          {
            foreignKeyName: "estudiantes_fichas_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_fichas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: true
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_fichas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: true
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_fichas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: true
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_fichas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: true
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "estudiantes_fichas_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: true
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "estudiantes_fichas_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_fichas_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_fichas_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_fichas_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "estudiantes_fichas_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      estudiantes_grupo_lideres: {
        Row: {
          cerrado_por: string | null
          created_at: string
          created_by: string | null
          desde: string
          grupo_id: string
          hasta: string | null
          id: string
          servicio_id: string
        }
        ComputedFields: never
        Insert: {
          cerrado_por?: string | null
          created_at?: string
          created_by?: string | null
          desde?: string
          grupo_id: string
          hasta?: string | null
          id?: string
          servicio_id: string
        }
        Update: {
          cerrado_por?: string | null
          created_at?: string
          created_by?: string | null
          desde?: string
          grupo_id?: string
          hasta?: string | null
          id?: string
          servicio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "estudiantes_grupo_lideres_cerrado_por_fkey"
            columns: ["cerrado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_lideres_cerrado_por_fkey"
            columns: ["cerrado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_lideres_cerrado_por_fkey"
            columns: ["cerrado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_lideres_cerrado_por_fkey"
            columns: ["cerrado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_lideres_cerrado_por_fkey"
            columns: ["cerrado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_lideres_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_lideres_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_lideres_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_lideres_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_lideres_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_lideres_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "estudiantes_grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_lideres_servicio_id_fkey"
            columns: ["servicio_id"]
            isOneToOne: false
            referencedRelation: "dream_team_servicios"
            referencedColumns: ["id"]
          },
        ]
      }
      estudiantes_grupo_miembros: {
        Row: {
          activo: boolean
          ambito_id: string
          confirmado_at: string | null
          confirmado_por: string | null
          created_at: string
          created_by: string | null
          desde: string
          estado: string
          grupo_id: string
          id: string
          persona_id: string
          retirado_at: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          ambito_id: string
          confirmado_at?: string | null
          confirmado_por?: string | null
          created_at?: string
          created_by?: string | null
          desde?: string
          estado?: string
          grupo_id: string
          id?: string
          persona_id: string
          retirado_at?: string | null
        }
        Update: {
          activo?: boolean
          ambito_id?: string
          confirmado_at?: string | null
          confirmado_por?: string | null
          created_at?: string
          created_by?: string | null
          desde?: string
          estado?: string
          grupo_id?: string
          id?: string
          persona_id?: string
          retirado_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "estudiantes_grupo_miembros_confirmado_por_fkey"
            columns: ["confirmado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_miembros_confirmado_por_fkey"
            columns: ["confirmado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_miembros_confirmado_por_fkey"
            columns: ["confirmado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_miembros_confirmado_por_fkey"
            columns: ["confirmado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_miembros_confirmado_por_fkey"
            columns: ["confirmado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_miembros_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_miembros_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_miembros_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_miembros_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_miembros_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_miembros_grupo_ambito_fkey"
            columns: ["grupo_id", "ambito_id"]
            isOneToOne: false
            referencedRelation: "estudiantes_grupos"
            referencedColumns: ["id", "ambito_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_miembros_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_miembros_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_miembros_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_miembros_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "estudiantes_grupo_miembros_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      estudiantes_grupos: {
        Row: {
          activo: boolean
          ambito_id: string
          anio: number | null
          campus_id: string
          created_at: string
          created_by: string | null
          dia_semana: number | null
          hora: string | null
          id: string
          nombre: string
          subarea_id: string
          updated_at: string
          zona: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          ambito_id: string
          anio?: number | null
          campus_id: string
          created_at?: string
          created_by?: string | null
          dia_semana?: number | null
          hora?: string | null
          id?: string
          nombre: string
          subarea_id: string
          updated_at?: string
          zona?: string | null
        }
        Update: {
          activo?: boolean
          ambito_id?: string
          anio?: number | null
          campus_id?: string
          created_at?: string
          created_by?: string | null
          dia_semana?: number | null
          hora?: string | null
          id?: string
          nombre?: string
          subarea_id?: string
          updated_at?: string
          zona?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "estudiantes_grupos_ambito_id_fkey"
            columns: ["ambito_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_grupos_campus_id_anio_ambito_id_fkey"
            columns: ["campus_id", "anio", "ambito_id"]
            isOneToOne: false
            referencedRelation: "estudiantes_escala"
            referencedColumns: ["campus_id", "numero", "ambito_id"]
          },
          {
            foreignKeyName: "estudiantes_grupos_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_grupos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_grupos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_grupos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_grupos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "estudiantes_grupos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "estudiantes_grupos_subarea_id_fkey"
            columns: ["subarea_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
        ]
      }
      estudiantes_promociones: {
        Row: {
          aplicada_at: string
          aplicada_por: string | null
          campus_id: string
          decisiones: NonNullable<Json>
          foto: NonNullable<Json>
          id: string
          resumen: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          aplicada_at?: string
          aplicada_por?: string | null
          campus_id: string
          decisiones?: NonNullable<Json>
          foto?: NonNullable<Json>
          id?: string
          resumen?: NonNullable<Json>
        }
        Update: {
          aplicada_at?: string
          aplicada_por?: string | null
          campus_id?: string
          decisiones?: NonNullable<Json>
          foto?: NonNullable<Json>
          id?: string
          resumen?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "estudiantes_promociones_aplicada_por_fkey"
            columns: ["aplicada_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_promociones_aplicada_por_fkey"
            columns: ["aplicada_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_promociones_aplicada_por_fkey"
            columns: ["aplicada_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_promociones_aplicada_por_fkey"
            columns: ["aplicada_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "estudiantes_promociones_aplicada_por_fkey"
            columns: ["aplicada_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "estudiantes_promociones_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
        ]
      }
      estudiantes_reuniones: {
        Row: {
          created_at: string
          created_by: string | null
          fecha: string
          grupo_id: string
          id: string
          lugar: string | null
          turno_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          fecha: string
          grupo_id: string
          id?: string
          lugar?: string | null
          turno_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          fecha?: string
          grupo_id?: string
          id?: string
          lugar?: string | null
          turno_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "estudiantes_reuniones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_reuniones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_reuniones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_reuniones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "estudiantes_reuniones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "estudiantes_reuniones_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "estudiantes_grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_reuniones_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "dream_team_turnos"
            referencedColumns: ["id"]
          },
        ]
      }
      estudiantes_solicitudes_registro: {
        Row: {
          ambito_id: string
          anio: number
          apellido: string
          campus_id: string
          cedula: string | null
          created_at: string
          decidido_at: string | null
          decidido_por: string | null
          estado: string
          fecha_nacimiento: string
          genero: string
          id: string
          motivo: string | null
          nombre: string
          persona_id: string | null
          solicitante_id: string
          telefono: string | null
          tipo_relacion: string
        }
        ComputedFields: never
        Insert: {
          ambito_id: string
          anio: number
          apellido: string
          campus_id: string
          cedula?: string | null
          created_at?: string
          decidido_at?: string | null
          decidido_por?: string | null
          estado?: string
          fecha_nacimiento: string
          genero: string
          id?: string
          motivo?: string | null
          nombre: string
          persona_id?: string | null
          solicitante_id: string
          telefono?: string | null
          tipo_relacion: string
        }
        Update: {
          ambito_id?: string
          anio?: number
          apellido?: string
          campus_id?: string
          cedula?: string | null
          created_at?: string
          decidido_at?: string | null
          decidido_por?: string | null
          estado?: string
          fecha_nacimiento?: string
          genero?: string
          id?: string
          motivo?: string | null
          nombre?: string
          persona_id?: string | null
          solicitante_id?: string
          telefono?: string | null
          tipo_relacion?: string
        }
        Relationships: [
          {
            foreignKeyName: "estudiantes_solicitudes_registro_ambito_id_fkey"
            columns: ["ambito_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_solicitudes_registro_campus_id_anio_ambito_id_fkey"
            columns: ["campus_id", "anio", "ambito_id"]
            isOneToOne: false
            referencedRelation: "estudiantes_escala"
            referencedColumns: ["campus_id", "numero", "ambito_id"]
          },
          {
            foreignKeyName: "estudiantes_solicitudes_registro_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_solicitudes_registro_decidido_por_fkey"
            columns: ["decidido_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_solicitudes_registro_decidido_por_fkey"
            columns: ["decidido_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_solicitudes_registro_decidido_por_fkey"
            columns: ["decidido_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_solicitudes_registro_decidido_por_fkey"
            columns: ["decidido_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "estudiantes_solicitudes_registro_decidido_por_fkey"
            columns: ["decidido_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "estudiantes_solicitudes_registro_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_solicitudes_registro_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_solicitudes_registro_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_solicitudes_registro_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "estudiantes_solicitudes_registro_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "estudiantes_solicitudes_registro_solicitante_id_fkey"
            columns: ["solicitante_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_solicitudes_registro_solicitante_id_fkey"
            columns: ["solicitante_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_solicitudes_registro_solicitante_id_fkey"
            columns: ["solicitante_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "estudiantes_solicitudes_registro_solicitante_id_fkey"
            columns: ["solicitante_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "estudiantes_solicitudes_registro_solicitante_id_fkey"
            columns: ["solicitante_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      estudiantes_voluntarios_roster_servicios: {
        Row: {
          ambito_id: string
          equipo_id: string
          fecha: string
          servicio_id: string
          turno_id: string
        }
        ComputedFields: never
        Insert: {
          ambito_id: string
          equipo_id: string
          fecha: string
          servicio_id: string
          turno_id: string
        }
        Update: {
          ambito_id?: string
          equipo_id?: string
          fecha?: string
          servicio_id?: string
          turno_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "estudiantes_voluntarios_roster_servicios_servicio_id_fkey"
            columns: ["servicio_id"]
            isOneToOne: false
            referencedRelation: "dream_team_servicios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estudiantes_voluntarios_roster_servicios_turno_id_fecha_fkey"
            columns: ["turno_id", "fecha"]
            isOneToOne: false
            referencedRelation: "estudiantes_voluntarios_rosters"
            referencedColumns: ["turno_id", "fecha"]
          },
        ]
      }
      estudiantes_voluntarios_rosters: {
        Row: {
          congelado_at: string
          fecha: string
          turno_id: string
        }
        ComputedFields: never
        Insert: {
          congelado_at?: string
          fecha: string
          turno_id: string
        }
        Update: {
          congelado_at?: string
          fecha?: string
          turno_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "estudiantes_voluntarios_rosters_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "dream_team_turnos"
            referencedColumns: ["id"]
          },
        ]
      }
      eventos_grupo: {
        Row: {
          conteo_visitantes: number | null
          descripcion: string | null
          fecha: string
          grupo_id: string
          hora: string | null
          id: string
          motivo_no_reunion: string | null
          no_hubo_reunion: boolean | null
          notas: string | null
          notas_privadas_lider: string | null
          puntos_oracion: string | null
          registrado_en: string | null
          tema: string | null
          tipo: string | null
        }
        ComputedFields: never
        Insert: {
          conteo_visitantes?: number | null
          descripcion?: string | null
          fecha: string
          grupo_id: string
          hora?: string | null
          id?: string
          motivo_no_reunion?: string | null
          no_hubo_reunion?: boolean | null
          notas?: string | null
          notas_privadas_lider?: string | null
          puntos_oracion?: string | null
          registrado_en?: string | null
          tema?: string | null
          tipo?: string | null
        }
        Update: {
          conteo_visitantes?: number | null
          descripcion?: string | null
          fecha?: string
          grupo_id?: string
          hora?: string | null
          id?: string
          motivo_no_reunion?: string | null
          no_hubo_reunion?: boolean | null
          notas?: string | null
          notas_privadas_lider?: string | null
          puntos_oracion?: string | null
          registrado_en?: string | null
          tema?: string | null
          tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "eventos_grupo_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "eventos_grupo_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "v_grupos_supervisiones"
            referencedColumns: ["grupo_id"]
          },
          {
            foreignKeyName: "eventos_grupo_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "v_mapa_grupos_vida"
            referencedColumns: ["id"]
          },
        ]
      }
      familia_candidatos: {
        Row: {
          candidato_id: string
          creado_en: string
          homonimo: boolean
          token: string
          usuario_id: string
          verificado_en: string | null
        }
        ComputedFields: never
        Insert: {
          candidato_id: string
          creado_en?: string
          homonimo: boolean
          token?: string
          usuario_id: string
          verificado_en?: string | null
        }
        Update: {
          candidato_id?: string
          creado_en?: string
          homonimo?: boolean
          token?: string
          usuario_id?: string
          verificado_en?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "familia_candidatos_candidato_id_fkey"
            columns: ["candidato_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "familia_candidatos_candidato_id_fkey"
            columns: ["candidato_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "familia_candidatos_candidato_id_fkey"
            columns: ["candidato_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "familia_candidatos_candidato_id_fkey"
            columns: ["candidato_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "familia_candidatos_candidato_id_fkey"
            columns: ["candidato_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "familia_candidatos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "familia_candidatos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "familia_candidatos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "familia_candidatos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "familia_candidatos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      familia_intentos: {
        Row: {
          creado_en: string
          exito: boolean | null
          id: number
          tipo: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          creado_en?: string
          exito?: boolean | null
          id?: never
          tipo: string
          usuario_id: string
        }
        Update: {
          creado_en?: string
          exito?: boolean | null
          id?: never
          tipo?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "familia_intentos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "familia_intentos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "familia_intentos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "familia_intentos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "familia_intentos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      familias: {
        Row: {
          direccion_id: string | null
          id: string
          nombre: string | null
        }
        ComputedFields: never
        Insert: {
          direccion_id?: string | null
          id?: string
          nombre?: string | null
        }
        Update: {
          direccion_id?: string | null
          id?: string
          nombre?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "familias_direccion_id_fkey"
            columns: ["direccion_id"]
            isOneToOne: false
            referencedRelation: "direcciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_direccion_familia_id"
            columns: ["direccion_id"]
            isOneToOne: false
            referencedRelation: "direcciones"
            referencedColumns: ["id"]
          },
        ]
      }
      grupo_miembros: {
        Row: {
          actualizado_en: string | null
          creado_en: string | null
          estado: string | null
          fecha_asignacion: string
          fecha_salida: string | null
          grupo_id: string
          id: string
          rol: Database["public"]["Enums"]["enum_rol_grupo"]
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string | null
          creado_en?: string | null
          estado?: string | null
          fecha_asignacion?: string
          fecha_salida?: string | null
          grupo_id: string
          id?: string
          rol: Database["public"]["Enums"]["enum_rol_grupo"]
          usuario_id: string
        }
        Update: {
          actualizado_en?: string | null
          creado_en?: string | null
          estado?: string | null
          fecha_asignacion?: string
          fecha_salida?: string | null
          grupo_id?: string
          id?: string
          rol?: Database["public"]["Enums"]["enum_rol_grupo"]
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "grupo_miembros_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupo_miembros_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "v_grupos_supervisiones"
            referencedColumns: ["grupo_id"]
          },
          {
            foreignKeyName: "grupo_miembros_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "v_mapa_grupos_vida"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupo_miembros_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupo_miembros_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "grupo_miembros_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "grupo_miembros_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "grupo_miembros_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      grupos: {
        Row: {
          activo: boolean
          aprobado_en: string | null
          aprobado_por: string | null
          campus_id: string | null
          capacidad_maxima: number | null
          casa_anfitriona_id: string | null
          creado_por_usuario_id: string | null
          created_at: string | null
          dia_reunion: Database["public"]["Enums"]["enum_dia_semana"] | null
          direccion_anfitrion_id: string | null
          eliminado: boolean
          es_publico: boolean
          estado_aprobacion: string
          estado_ciclo: string
          fecha_creacion: string
          hora_reunion: string | null
          id: string
          localidad_id: string | null
          nombre: string
          notas_privadas: string | null
          segmento_id: string
          segmento_ubicacion_id: string | null
          temporada_id: string
          tipo_grupo_id: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          aprobado_en?: string | null
          aprobado_por?: string | null
          campus_id?: string | null
          capacidad_maxima?: number | null
          casa_anfitriona_id?: string | null
          creado_por_usuario_id?: string | null
          created_at?: string | null
          dia_reunion?: Database["public"]["Enums"]["enum_dia_semana"] | null
          direccion_anfitrion_id?: string | null
          eliminado?: boolean
          es_publico?: boolean
          estado_aprobacion?: string
          estado_ciclo?: string
          fecha_creacion?: string
          hora_reunion?: string | null
          id?: string
          localidad_id?: string | null
          nombre: string
          notas_privadas?: string | null
          segmento_id: string
          segmento_ubicacion_id?: string | null
          temporada_id: string
          tipo_grupo_id?: string | null
          updated_at?: string | null
        }
        Update: {
          activo?: boolean
          aprobado_en?: string | null
          aprobado_por?: string | null
          campus_id?: string | null
          capacidad_maxima?: number | null
          casa_anfitriona_id?: string | null
          creado_por_usuario_id?: string | null
          created_at?: string | null
          dia_reunion?: Database["public"]["Enums"]["enum_dia_semana"] | null
          direccion_anfitrion_id?: string | null
          eliminado?: boolean
          es_publico?: boolean
          estado_aprobacion?: string
          estado_ciclo?: string
          fecha_creacion?: string
          hora_reunion?: string | null
          id?: string
          localidad_id?: string | null
          nombre?: string
          notas_privadas?: string | null
          segmento_id?: string
          segmento_ubicacion_id?: string | null
          temporada_id?: string
          tipo_grupo_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "grupos_aprobado_por_fkey"
            columns: ["aprobado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupos_aprobado_por_fkey"
            columns: ["aprobado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "grupos_aprobado_por_fkey"
            columns: ["aprobado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "grupos_aprobado_por_fkey"
            columns: ["aprobado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "grupos_aprobado_por_fkey"
            columns: ["aprobado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "grupos_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupos_casa_anfitriona_id_fkey"
            columns: ["casa_anfitriona_id"]
            isOneToOne: false
            referencedRelation: "casas_anfitrionas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupos_casa_anfitriona_id_fkey"
            columns: ["casa_anfitriona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupos_creado_por_usuario_id_fkey"
            columns: ["creado_por_usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupos_creado_por_usuario_id_fkey"
            columns: ["creado_por_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "grupos_creado_por_usuario_id_fkey"
            columns: ["creado_por_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "grupos_creado_por_usuario_id_fkey"
            columns: ["creado_por_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "grupos_creado_por_usuario_id_fkey"
            columns: ["creado_por_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "grupos_direccion_anfitrion_id_fkey"
            columns: ["direccion_anfitrion_id"]
            isOneToOne: false
            referencedRelation: "direcciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupos_localidad_id_fkey"
            columns: ["localidad_id"]
            isOneToOne: false
            referencedRelation: "campus_localidades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupos_segmento_id_fkey"
            columns: ["segmento_id"]
            isOneToOne: false
            referencedRelation: "segmentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupos_segmento_ubicacion_id_fkey"
            columns: ["segmento_ubicacion_id"]
            isOneToOne: false
            referencedRelation: "segmento_ubicaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupos_temporada_id_fkey"
            columns: ["temporada_id"]
            isOneToOne: false
            referencedRelation: "temporadas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupos_tipo_grupo_id_fkey"
            columns: ["tipo_grupo_id"]
            isOneToOne: false
            referencedRelation: "tipos_grupo"
            referencedColumns: ["id"]
          },
        ]
      }
      historial_movimientos_grupo: {
        Row: {
          creado_en: string
          grupo_destino_id: string | null
          grupo_origen_id: string | null
          id: string
          motivo: string | null
          realizado_por: string | null
          rol_anterior: string | null
          rol_nuevo: string | null
          solicitud_id: string | null
          temporada_id: string | null
          tipo_movimiento: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          creado_en?: string
          grupo_destino_id?: string | null
          grupo_origen_id?: string | null
          id?: string
          motivo?: string | null
          realizado_por?: string | null
          rol_anterior?: string | null
          rol_nuevo?: string | null
          solicitud_id?: string | null
          temporada_id?: string | null
          tipo_movimiento: string
          usuario_id: string
        }
        Update: {
          creado_en?: string
          grupo_destino_id?: string | null
          grupo_origen_id?: string | null
          id?: string
          motivo?: string | null
          realizado_por?: string | null
          rol_anterior?: string | null
          rol_nuevo?: string | null
          solicitud_id?: string | null
          temporada_id?: string | null
          tipo_movimiento?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "historial_movimientos_grupo_grupo_destino_id_fkey"
            columns: ["grupo_destino_id"]
            isOneToOne: false
            referencedRelation: "grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_grupo_destino_id_fkey"
            columns: ["grupo_destino_id"]
            isOneToOne: false
            referencedRelation: "v_grupos_supervisiones"
            referencedColumns: ["grupo_id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_grupo_destino_id_fkey"
            columns: ["grupo_destino_id"]
            isOneToOne: false
            referencedRelation: "v_mapa_grupos_vida"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_grupo_origen_id_fkey"
            columns: ["grupo_origen_id"]
            isOneToOne: false
            referencedRelation: "grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_grupo_origen_id_fkey"
            columns: ["grupo_origen_id"]
            isOneToOne: false
            referencedRelation: "v_grupos_supervisiones"
            referencedColumns: ["grupo_id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_grupo_origen_id_fkey"
            columns: ["grupo_origen_id"]
            isOneToOne: false
            referencedRelation: "v_mapa_grupos_vida"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_realizado_por_fkey"
            columns: ["realizado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_realizado_por_fkey"
            columns: ["realizado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_realizado_por_fkey"
            columns: ["realizado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_realizado_por_fkey"
            columns: ["realizado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_realizado_por_fkey"
            columns: ["realizado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_solicitud_id_fkey"
            columns: ["solicitud_id"]
            isOneToOne: false
            referencedRelation: "solicitudes_grupo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_solicitud_id_fkey"
            columns: ["solicitud_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_temporada_id_fkey"
            columns: ["temporada_id"]
            isOneToOne: false
            referencedRelation: "temporadas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      interes_grupo_vida: {
        Row: {
          campus_id: string | null
          created_at: string
          dia_preferido: string | null
          estado: string
          id: string
          usuario_id: string
          zona: string | null
        }
        ComputedFields: never
        Insert: {
          campus_id?: string | null
          created_at?: string
          dia_preferido?: string | null
          estado?: string
          id?: string
          usuario_id: string
          zona?: string | null
        }
        Update: {
          campus_id?: string | null
          created_at?: string
          dia_preferido?: string | null
          estado?: string
          id?: string
          usuario_id?: string
          zona?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "interes_grupo_vida_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interes_grupo_vida_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interes_grupo_vida_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "interes_grupo_vida_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "interes_grupo_vida_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "interes_grupo_vida_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      interes_servir: {
        Row: {
          areas: string[]
          cerrado_at: string | null
          cerrado_por: string | null
          comentario: string | null
          contactado_at: string | null
          contactado_por: string | null
          created_at: string
          destino: string | null
          enviado_at: string | null
          enviado_por: string | null
          estado: string
          id: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          areas: string[]
          cerrado_at?: string | null
          cerrado_por?: string | null
          comentario?: string | null
          contactado_at?: string | null
          contactado_por?: string | null
          created_at?: string
          destino?: string | null
          enviado_at?: string | null
          enviado_por?: string | null
          estado?: string
          id?: string
          usuario_id: string
        }
        Update: {
          areas?: string[]
          cerrado_at?: string | null
          cerrado_por?: string | null
          comentario?: string | null
          contactado_at?: string | null
          contactado_por?: string | null
          created_at?: string
          destino?: string | null
          enviado_at?: string | null
          enviado_por?: string | null
          estado?: string
          id?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "interes_servir_cerrado_por_fkey"
            columns: ["cerrado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interes_servir_cerrado_por_fkey"
            columns: ["cerrado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "interes_servir_cerrado_por_fkey"
            columns: ["cerrado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "interes_servir_cerrado_por_fkey"
            columns: ["cerrado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "interes_servir_cerrado_por_fkey"
            columns: ["cerrado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "interes_servir_contactado_por_fkey"
            columns: ["contactado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interes_servir_contactado_por_fkey"
            columns: ["contactado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "interes_servir_contactado_por_fkey"
            columns: ["contactado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "interes_servir_contactado_por_fkey"
            columns: ["contactado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "interes_servir_contactado_por_fkey"
            columns: ["contactado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "interes_servir_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interes_servir_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "interes_servir_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "interes_servir_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "interes_servir_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "interes_servir_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interes_servir_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "interes_servir_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "interes_servir_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "interes_servir_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      invitaciones_acceso: {
        Row: {
          aceptada_en: string | null
          activando_en: string | null
          auth_user_id: string | null
          creado_por: string | null
          created_at: string
          edicion_id: string | null
          envios: number
          estado: string
          id: string
          inscripcion_id: string | null
          intentos_activacion: number
          origen: string
          token_expira_en: string | null
          token_hash: string | null
          ultimo_envio_en: string | null
          ultimo_error: string | null
          updated_at: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          aceptada_en?: string | null
          activando_en?: string | null
          auth_user_id?: string | null
          creado_por?: string | null
          created_at?: string
          edicion_id?: string | null
          envios?: number
          estado?: string
          id?: string
          inscripcion_id?: string | null
          intentos_activacion?: number
          origen: string
          token_expira_en?: string | null
          token_hash?: string | null
          ultimo_envio_en?: string | null
          ultimo_error?: string | null
          updated_at?: string
          usuario_id: string
        }
        Update: {
          aceptada_en?: string | null
          activando_en?: string | null
          auth_user_id?: string | null
          creado_por?: string | null
          created_at?: string
          edicion_id?: string | null
          envios?: number
          estado?: string
          id?: string
          inscripcion_id?: string | null
          intentos_activacion?: number
          origen?: string
          token_expira_en?: string | null
          token_hash?: string | null
          ultimo_envio_en?: string | null
          ultimo_error?: string | null
          updated_at?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitaciones_acceso_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitaciones_acceso_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "invitaciones_acceso_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "invitaciones_acceso_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "invitaciones_acceso_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "invitaciones_acceso_edicion_id_fkey"
            columns: ["edicion_id"]
            isOneToOne: false
            referencedRelation: "taller_ediciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitaciones_acceso_inscripcion_id_fkey"
            columns: ["inscripcion_id"]
            isOneToOne: false
            referencedRelation: "taller_inscripciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitaciones_acceso_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitaciones_acceso_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "invitaciones_acceso_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "invitaciones_acceso_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "invitaciones_acceso_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      invitaciones_cuenta: {
        Row: {
          aceptada_at: string | null
          auth_user_id: string | null
          created_at: string
          email: string
          estado: string
          id: string
          invitado_por: string | null
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          aceptada_at?: string | null
          auth_user_id?: string | null
          created_at?: string
          email: string
          estado?: string
          id?: string
          invitado_por?: string | null
          usuario_id: string
        }
        Update: {
          aceptada_at?: string | null
          auth_user_id?: string | null
          created_at?: string
          email?: string
          estado?: string
          id?: string
          invitado_por?: string | null
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitaciones_cuenta_invitado_por_fkey"
            columns: ["invitado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitaciones_cuenta_invitado_por_fkey"
            columns: ["invitado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "invitaciones_cuenta_invitado_por_fkey"
            columns: ["invitado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "invitaciones_cuenta_invitado_por_fkey"
            columns: ["invitado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "invitaciones_cuenta_invitado_por_fkey"
            columns: ["invitado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "invitaciones_cuenta_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitaciones_cuenta_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "invitaciones_cuenta_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "invitaciones_cuenta_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "invitaciones_cuenta_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      municipios: {
        Row: {
          estado_id: string
          id: string
          nombre: string
        }
        ComputedFields: never
        Insert: {
          estado_id: string
          id?: string
          nombre: string
        }
        Update: {
          estado_id?: string
          id?: string
          nombre?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_estado_id"
            columns: ["estado_id"]
            isOneToOne: false
            referencedRelation: "estados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "municipios_estado_id_fkey"
            columns: ["estado_id"]
            isOneToOne: false
            referencedRelation: "estados"
            referencedColumns: ["id"]
          },
        ]
      }
      ninos_altas_mesa: {
        Row: {
          padre_id: string
          registrado_at: string
          registrado_por: string
        }
        ComputedFields: never
        Insert: {
          padre_id: string
          registrado_at?: string
          registrado_por: string
        }
        Update: {
          padre_id?: string
          registrado_at?: string
          registrado_por?: string
        }
        Relationships: [
          {
            foreignKeyName: "ninos_altas_mesa_padre_id_fkey"
            columns: ["padre_id"]
            isOneToOne: true
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_altas_mesa_padre_id_fkey"
            columns: ["padre_id"]
            isOneToOne: true
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_altas_mesa_padre_id_fkey"
            columns: ["padre_id"]
            isOneToOne: true
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_altas_mesa_padre_id_fkey"
            columns: ["padre_id"]
            isOneToOne: true
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_altas_mesa_padre_id_fkey"
            columns: ["padre_id"]
            isOneToOne: true
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "ninos_altas_mesa_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_altas_mesa_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_altas_mesa_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_altas_mesa_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_altas_mesa_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      ninos_autorizados_retiro: {
        Row: {
          activo: boolean
          created_at: string
          id: string
          nino_id: string
          nombre: string
          relacion: string | null
          telefono: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          created_at?: string
          id?: string
          nino_id: string
          nombre: string
          relacion?: string | null
          telefono?: string | null
        }
        Update: {
          activo?: boolean
          created_at?: string
          id?: string
          nino_id?: string
          nombre?: string
          relacion?: string | null
          telefono?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ninos_autorizados_retiro_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_autorizados_retiro_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_autorizados_retiro_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_autorizados_retiro_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_autorizados_retiro_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      ninos_carpetas: {
        Row: {
          area: string
          campus_id: string
          created_at: string
          distribucion: string
          id: string
          mantener_regulares: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area: string
          campus_id: string
          created_at?: string
          distribucion?: string
          id?: string
          mantener_regulares?: boolean
          updated_at?: string
        }
        Update: {
          area?: string
          campus_id?: string
          created_at?: string
          distribucion?: string
          id?: string
          mantener_regulares?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ninos_carpetas_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
        ]
      }
      ninos_checkin_movimientos: {
        Row: {
          checkin_id: string
          id: string
          motivo: string | null
          movido_at: string
          movido_por: string | null
          salon_destino_id: string
          salon_origen_id: string
        }
        ComputedFields: never
        Insert: {
          checkin_id: string
          id?: string
          motivo?: string | null
          movido_at?: string
          movido_por?: string | null
          salon_destino_id: string
          salon_origen_id: string
        }
        Update: {
          checkin_id?: string
          id?: string
          motivo?: string | null
          movido_at?: string
          movido_por?: string | null
          salon_destino_id?: string
          salon_origen_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ninos_checkin_movimientos_checkin_id_fkey"
            columns: ["checkin_id"]
            isOneToOne: false
            referencedRelation: "ninos_checkins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_checkin_movimientos_movido_por_fkey"
            columns: ["movido_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_checkin_movimientos_movido_por_fkey"
            columns: ["movido_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_checkin_movimientos_movido_por_fkey"
            columns: ["movido_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_checkin_movimientos_movido_por_fkey"
            columns: ["movido_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_checkin_movimientos_movido_por_fkey"
            columns: ["movido_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "ninos_checkin_movimientos_salon_destino_id_fkey"
            columns: ["salon_destino_id"]
            isOneToOne: false
            referencedRelation: "ninos_salones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_checkin_movimientos_salon_origen_id_fkey"
            columns: ["salon_origen_id"]
            isOneToOne: false
            referencedRelation: "ninos_salones"
            referencedColumns: ["id"]
          },
        ]
      }
      ninos_checkins: {
        Row: {
          campus_id: string
          codigo: string
          entrada_at: string
          entrada_desde_salon: boolean
          entrada_por: string | null
          fecha: string
          forzado_por: string | null
          id: string
          nino_id: string
          retirado_por_nombre: string | null
          retiro_motivo: string | null
          retiro_otra_persona: boolean
          salida_at: string | null
          salida_por: string | null
          salon_id: string
          turno_id: string
          visita_id: string
        }
        ComputedFields: never
        Insert: {
          campus_id: string
          codigo: string
          entrada_at?: string
          entrada_desde_salon?: boolean
          entrada_por?: string | null
          fecha: string
          forzado_por?: string | null
          id?: string
          nino_id: string
          retirado_por_nombre?: string | null
          retiro_motivo?: string | null
          retiro_otra_persona?: boolean
          salida_at?: string | null
          salida_por?: string | null
          salon_id: string
          turno_id: string
          visita_id: string
        }
        Update: {
          campus_id?: string
          codigo?: string
          entrada_at?: string
          entrada_desde_salon?: boolean
          entrada_por?: string | null
          fecha?: string
          forzado_por?: string | null
          id?: string
          nino_id?: string
          retirado_por_nombre?: string | null
          retiro_motivo?: string | null
          retiro_otra_persona?: boolean
          salida_at?: string | null
          salida_por?: string | null
          salon_id?: string
          turno_id?: string
          visita_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ninos_checkins_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_checkins_entrada_por_fkey"
            columns: ["entrada_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_checkins_entrada_por_fkey"
            columns: ["entrada_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_checkins_entrada_por_fkey"
            columns: ["entrada_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_checkins_entrada_por_fkey"
            columns: ["entrada_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_checkins_entrada_por_fkey"
            columns: ["entrada_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "ninos_checkins_forzado_por_fkey"
            columns: ["forzado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_checkins_forzado_por_fkey"
            columns: ["forzado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_checkins_forzado_por_fkey"
            columns: ["forzado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_checkins_forzado_por_fkey"
            columns: ["forzado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_checkins_forzado_por_fkey"
            columns: ["forzado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "ninos_checkins_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_checkins_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_checkins_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_checkins_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_checkins_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "ninos_checkins_salida_por_fkey"
            columns: ["salida_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_checkins_salida_por_fkey"
            columns: ["salida_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_checkins_salida_por_fkey"
            columns: ["salida_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_checkins_salida_por_fkey"
            columns: ["salida_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_checkins_salida_por_fkey"
            columns: ["salida_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "ninos_checkins_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: false
            referencedRelation: "ninos_salones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_checkins_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "dream_team_turnos"
            referencedColumns: ["id"]
          },
        ]
      }
      ninos_cobertura_minimos: {
        Row: {
          equipo_id: string
          minimo: number
          turno_id: string
        }
        ComputedFields: never
        Insert: {
          equipo_id: string
          minimo: number
          turno_id: string
        }
        Update: {
          equipo_id?: string
          minimo?: number
          turno_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ninos_cobertura_minimos_equipo_id_fkey"
            columns: ["equipo_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_cobertura_minimos_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "dream_team_turnos"
            referencedColumns: ["id"]
          },
        ]
      }
      ninos_custodia_restricciones: {
        Row: {
          activa: boolean
          created_at: string
          created_by: string | null
          id: string
          nino_id: string
          notas: string | null
          persona_nombre: string
          relacion: string | null
          respaldo: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          nino_id: string
          notas?: string | null
          persona_nombre: string
          relacion?: string | null
          respaldo: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          activa?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          nino_id?: string
          notas?: string | null
          persona_nombre?: string
          relacion?: string | null
          respaldo?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ninos_custodia_restricciones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_custodia_restricciones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_custodia_restricciones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_custodia_restricciones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_custodia_restricciones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "ninos_custodia_restricciones_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_custodia_restricciones_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_custodia_restricciones_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_custodia_restricciones_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_custodia_restricciones_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "ninos_custodia_restricciones_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_custodia_restricciones_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_custodia_restricciones_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_custodia_restricciones_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_custodia_restricciones_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      ninos_estaciones_impresion: {
        Row: {
          activa: boolean
          alto_mm: number | null
          ancho_mm: number | null
          campus_id: string
          created_at: string
          created_by: string | null
          dpi: number
          id: string
          nombre: string
          token_hash: string
          ultima_conexion: string | null
          ninos_impresion_estacion_fila: Json | null
        }
        ComputedFields: "ninos_impresion_estacion_fila"
        Insert: {
          activa?: boolean
          alto_mm?: number | null
          ancho_mm?: number | null
          campus_id: string
          created_at?: string
          created_by?: string | null
          dpi?: number
          id?: string
          nombre: string
          token_hash: string
          ultima_conexion?: string | null
        }
        Update: {
          activa?: boolean
          alto_mm?: number | null
          ancho_mm?: number | null
          campus_id?: string
          created_at?: string
          created_by?: string | null
          dpi?: number
          id?: string
          nombre?: string
          token_hash?: string
          ultima_conexion?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ninos_estaciones_impresion_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_estaciones_impresion_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_estaciones_impresion_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_estaciones_impresion_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_estaciones_impresion_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_estaciones_impresion_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      ninos_evento_horarios: {
        Row: {
          abre_min_antes: number
          activo: boolean
          cierra_min_despues: number
          created_at: string
          evento_id: string
          id: string
          orden: number
          turno_creado: boolean
          turno_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          abre_min_antes?: number
          activo?: boolean
          cierra_min_despues?: number
          created_at?: string
          evento_id: string
          id?: string
          orden?: number
          turno_creado?: boolean
          turno_id: string
          updated_at?: string
        }
        Update: {
          abre_min_antes?: number
          activo?: boolean
          cierra_min_despues?: number
          created_at?: string
          evento_id?: string
          id?: string
          orden?: number
          turno_creado?: boolean
          turno_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ninos_evento_horarios_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "ninos_eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_evento_horarios_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: true
            referencedRelation: "dream_team_turnos"
            referencedColumns: ["id"]
          },
        ]
      }
      ninos_eventos: {
        Row: {
          activo: boolean
          anuncio_mesa: string | null
          avisos_push: boolean
          campus_id: string
          created_at: string
          dia_semana: number | null
          fecha_fin: string | null
          fecha_inicio: string | null
          id: string
          integracion_dream_team: boolean
          nombre: string
          orden: number
          precheck_app: boolean
          tipo: string
          updated_at: string
          visitante_una_vez: boolean
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          anuncio_mesa?: string | null
          avisos_push?: boolean
          campus_id: string
          created_at?: string
          dia_semana?: number | null
          fecha_fin?: string | null
          fecha_inicio?: string | null
          id?: string
          integracion_dream_team?: boolean
          nombre: string
          orden?: number
          precheck_app?: boolean
          tipo: string
          updated_at?: string
          visitante_una_vez?: boolean
        }
        Update: {
          activo?: boolean
          anuncio_mesa?: string | null
          avisos_push?: boolean
          campus_id?: string
          created_at?: string
          dia_semana?: number | null
          fecha_fin?: string | null
          fecha_inicio?: string | null
          id?: string
          integracion_dream_team?: boolean
          nombre?: string
          orden?: number
          precheck_app?: boolean
          tipo?: string
          updated_at?: string
          visitante_una_vez?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "ninos_eventos_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
        ]
      }
      ninos_fichas: {
        Row: {
          alergias: string | null
          autoriza_imagen: boolean | null
          cambio_panal: boolean | null
          created_at: string
          desde_casa_at: string | null
          desde_casa_confirmado_at: string | null
          desde_casa_por: string | null
          es_vip_desde: string | null
          escolarizado: boolean | null
          grado: number | null
          habitos: string | null
          necesidades_especiales: string | null
          notas: string | null
          puede_comer: boolean | null
          salon_preferido_id: string | null
          updated_at: string
          updated_by: string | null
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          alergias?: string | null
          autoriza_imagen?: boolean | null
          cambio_panal?: boolean | null
          created_at?: string
          desde_casa_at?: string | null
          desde_casa_confirmado_at?: string | null
          desde_casa_por?: string | null
          es_vip_desde?: string | null
          escolarizado?: boolean | null
          grado?: number | null
          habitos?: string | null
          necesidades_especiales?: string | null
          notas?: string | null
          puede_comer?: boolean | null
          salon_preferido_id?: string | null
          updated_at?: string
          updated_by?: string | null
          usuario_id: string
        }
        Update: {
          alergias?: string | null
          autoriza_imagen?: boolean | null
          cambio_panal?: boolean | null
          created_at?: string
          desde_casa_at?: string | null
          desde_casa_confirmado_at?: string | null
          desde_casa_por?: string | null
          es_vip_desde?: string | null
          escolarizado?: boolean | null
          grado?: number | null
          habitos?: string | null
          necesidades_especiales?: string | null
          notas?: string | null
          puede_comer?: boolean | null
          salon_preferido_id?: string | null
          updated_at?: string
          updated_by?: string | null
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ninos_fichas_desde_casa_por_fkey"
            columns: ["desde_casa_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_fichas_desde_casa_por_fkey"
            columns: ["desde_casa_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_fichas_desde_casa_por_fkey"
            columns: ["desde_casa_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_fichas_desde_casa_por_fkey"
            columns: ["desde_casa_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_fichas_desde_casa_por_fkey"
            columns: ["desde_casa_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "ninos_fichas_salon_preferido_id_fkey"
            columns: ["salon_preferido_id"]
            isOneToOne: false
            referencedRelation: "ninos_salones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_fichas_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_fichas_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_fichas_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_fichas_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_fichas_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "ninos_fichas_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_fichas_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_fichas_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_fichas_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_fichas_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      ninos_fichas_cambios: {
        Row: {
          actor_id: string | null
          autorizados_antes: Json | null
          autorizados_despues: Json | null
          campos: string[]
          created_at: string
          id: string
          nino_id: string
          origen: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          autorizados_antes?: Json | null
          autorizados_despues?: Json | null
          campos: string[]
          created_at?: string
          id?: string
          nino_id: string
          origen: string
        }
        Update: {
          actor_id?: string | null
          autorizados_antes?: Json | null
          autorizados_despues?: Json | null
          campos?: string[]
          created_at?: string
          id?: string
          nino_id?: string
          origen?: string
        }
        Relationships: [
          {
            foreignKeyName: "ninos_fichas_cambios_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_fichas_cambios_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_fichas_cambios_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_fichas_cambios_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_fichas_cambios_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "ninos_fichas_cambios_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_fichas_cambios_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_fichas_cambios_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_fichas_cambios_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_fichas_cambios_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      ninos_impresiones: {
        Row: {
          checkin_id: string
          created_at: string
          created_by: string | null
          error: string | null
          estacion_id: string
          estado: string
          id: string
          impresa_at: string | null
          intentos: number
          motivo: string | null
          nota: string | null
          payload: NonNullable<Json>
          reclamada_at: string | null
          tipo: string
        }
        ComputedFields: never
        Insert: {
          checkin_id: string
          created_at?: string
          created_by?: string | null
          error?: string | null
          estacion_id: string
          estado?: string
          id?: string
          impresa_at?: string | null
          intentos?: number
          motivo?: string | null
          nota?: string | null
          payload: NonNullable<Json>
          reclamada_at?: string | null
          tipo: string
        }
        Update: {
          checkin_id?: string
          created_at?: string
          created_by?: string | null
          error?: string | null
          estacion_id?: string
          estado?: string
          id?: string
          impresa_at?: string | null
          intentos?: number
          motivo?: string | null
          nota?: string | null
          payload?: NonNullable<Json>
          reclamada_at?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "ninos_impresiones_checkin_id_fkey"
            columns: ["checkin_id"]
            isOneToOne: false
            referencedRelation: "ninos_checkins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_impresiones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_impresiones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_impresiones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_impresiones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_impresiones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "ninos_impresiones_estacion_id_fkey"
            columns: ["estacion_id"]
            isOneToOne: false
            referencedRelation: "ninos_estaciones_impresion"
            referencedColumns: ["id"]
          },
        ]
      }
      ninos_llamados: {
        Row: {
          atendido_at: string | null
          atendido_por: string | null
          cancelado_at: string | null
          checkin_id: string
          created_at: string
          created_by: string | null
          id: string
          motivo: string
          nino_id: string
          nota: string | null
          salon_id: string
        }
        ComputedFields: never
        Insert: {
          atendido_at?: string | null
          atendido_por?: string | null
          cancelado_at?: string | null
          checkin_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          motivo: string
          nino_id: string
          nota?: string | null
          salon_id: string
        }
        Update: {
          atendido_at?: string | null
          atendido_por?: string | null
          cancelado_at?: string | null
          checkin_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          motivo?: string
          nino_id?: string
          nota?: string | null
          salon_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ninos_llamados_atendido_por_fkey"
            columns: ["atendido_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_llamados_atendido_por_fkey"
            columns: ["atendido_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_llamados_atendido_por_fkey"
            columns: ["atendido_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_llamados_atendido_por_fkey"
            columns: ["atendido_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_llamados_atendido_por_fkey"
            columns: ["atendido_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "ninos_llamados_checkin_id_fkey"
            columns: ["checkin_id"]
            isOneToOne: false
            referencedRelation: "ninos_checkins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_llamados_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_llamados_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_llamados_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_llamados_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_llamados_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "ninos_llamados_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_llamados_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_llamados_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_llamados_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_llamados_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "ninos_llamados_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: false
            referencedRelation: "ninos_salones"
            referencedColumns: ["id"]
          },
        ]
      }
      ninos_prechecks: {
        Row: {
          avisos: number
          created_at: string
          estado: string
          fecha: string
          id: string
          nino_id: string
          solicitado_por: string
          turno_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avisos?: number
          created_at?: string
          estado?: string
          fecha: string
          id?: string
          nino_id: string
          solicitado_por: string
          turno_id: string
          updated_at?: string
        }
        Update: {
          avisos?: number
          created_at?: string
          estado?: string
          fecha?: string
          id?: string
          nino_id?: string
          solicitado_por?: string
          turno_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ninos_prechecks_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_prechecks_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_prechecks_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_prechecks_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_prechecks_nino_id_fkey"
            columns: ["nino_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "ninos_prechecks_solicitado_por_fkey"
            columns: ["solicitado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_prechecks_solicitado_por_fkey"
            columns: ["solicitado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_prechecks_solicitado_por_fkey"
            columns: ["solicitado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_prechecks_solicitado_por_fkey"
            columns: ["solicitado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_prechecks_solicitado_por_fkey"
            columns: ["solicitado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "ninos_prechecks_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "dream_team_turnos"
            referencedColumns: ["id"]
          },
        ]
      }
      ninos_preregistro_avisos: {
        Row: {
          created_at: string
          fecha: string
          id: string
          ip_hash: string | null
          preregistro_id: string
          turno_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fecha: string
          id?: string
          ip_hash?: string | null
          preregistro_id: string
          turno_id: string
        }
        Update: {
          created_at?: string
          fecha?: string
          id?: string
          ip_hash?: string | null
          preregistro_id?: string
          turno_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ninos_preregistro_avisos_preregistro_id_fkey"
            columns: ["preregistro_id"]
            isOneToOne: false
            referencedRelation: "ninos_preregistros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_preregistro_avisos_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "dream_team_turnos"
            referencedColumns: ["id"]
          },
        ]
      }
      ninos_preregistros: {
        Row: {
          aviso_token_hash: string | null
          campus_id: string
          confirmado_at: string | null
          confirmado_por: string | null
          created_at: string
          estado: string
          familia_padre_id: string | null
          id: string
          ip_hash: string | null
          payload: NonNullable<Json>
          solicitado_por: string | null
        }
        ComputedFields: never
        Insert: {
          aviso_token_hash?: string | null
          campus_id: string
          confirmado_at?: string | null
          confirmado_por?: string | null
          created_at?: string
          estado?: string
          familia_padre_id?: string | null
          id?: string
          ip_hash?: string | null
          payload: NonNullable<Json>
          solicitado_por?: string | null
        }
        Update: {
          aviso_token_hash?: string | null
          campus_id?: string
          confirmado_at?: string | null
          confirmado_por?: string | null
          created_at?: string
          estado?: string
          familia_padre_id?: string | null
          id?: string
          ip_hash?: string | null
          payload?: NonNullable<Json>
          solicitado_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ninos_preregistros_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_preregistros_confirmado_por_fkey"
            columns: ["confirmado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_preregistros_confirmado_por_fkey"
            columns: ["confirmado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_preregistros_confirmado_por_fkey"
            columns: ["confirmado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_preregistros_confirmado_por_fkey"
            columns: ["confirmado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_preregistros_confirmado_por_fkey"
            columns: ["confirmado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "ninos_preregistros_familia_padre_id_fkey"
            columns: ["familia_padre_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_preregistros_familia_padre_id_fkey"
            columns: ["familia_padre_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_preregistros_familia_padre_id_fkey"
            columns: ["familia_padre_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_preregistros_familia_padre_id_fkey"
            columns: ["familia_padre_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_preregistros_familia_padre_id_fkey"
            columns: ["familia_padre_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "ninos_preregistros_solicitado_por_fkey"
            columns: ["solicitado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_preregistros_solicitado_por_fkey"
            columns: ["solicitado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_preregistros_solicitado_por_fkey"
            columns: ["solicitado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_preregistros_solicitado_por_fkey"
            columns: ["solicitado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_preregistros_solicitado_por_fkey"
            columns: ["solicitado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      ninos_salones: {
        Row: {
          abierto: boolean
          activo: boolean
          area: string
          campus_id: string
          capacidad: number
          corte_dia: number | null
          corte_mes: number | null
          created_at: string
          cupo_visitantes: number
          edad_max_meses: number | null
          edad_min_meses: number | null
          equipo_id: string
          es_necesidades_especiales: boolean
          grado_max: number | null
          grado_min: number | null
          id: string
          min_voluntarios: number
          ninos_por_voluntario: number | null
          nombre: string
          opcion_merienda: boolean
          opcion_panal: boolean
          orden: number
          promocion_dia: number | null
          promocion_mes: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          abierto?: boolean
          activo?: boolean
          area: string
          campus_id: string
          capacidad?: number
          corte_dia?: number | null
          corte_mes?: number | null
          created_at?: string
          cupo_visitantes?: number
          edad_max_meses?: number | null
          edad_min_meses?: number | null
          equipo_id: string
          es_necesidades_especiales?: boolean
          grado_max?: number | null
          grado_min?: number | null
          id?: string
          min_voluntarios?: number
          ninos_por_voluntario?: number | null
          nombre: string
          opcion_merienda?: boolean
          opcion_panal?: boolean
          orden?: number
          promocion_dia?: number | null
          promocion_mes?: number | null
          updated_at?: string
        }
        Update: {
          abierto?: boolean
          activo?: boolean
          area?: string
          campus_id?: string
          capacidad?: number
          corte_dia?: number | null
          corte_mes?: number | null
          created_at?: string
          cupo_visitantes?: number
          edad_max_meses?: number | null
          edad_min_meses?: number | null
          equipo_id?: string
          es_necesidades_especiales?: boolean
          grado_max?: number | null
          grado_min?: number | null
          id?: string
          min_voluntarios?: number
          ninos_por_voluntario?: number | null
          nombre?: string
          opcion_merienda?: boolean
          opcion_panal?: boolean
          orden?: number
          promocion_dia?: number | null
          promocion_mes?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ninos_salones_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_salones_equipo_id_fkey"
            columns: ["equipo_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
        ]
      }
      ninos_voluntario_salon: {
        Row: {
          salon_id: string
          servicio_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          salon_id: string
          servicio_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          salon_id?: string
          servicio_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ninos_voluntario_salon_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: false
            referencedRelation: "ninos_salones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_voluntario_salon_servicio_id_fkey"
            columns: ["servicio_id"]
            isOneToOne: true
            referencedRelation: "dream_team_servicios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_voluntario_salon_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_voluntario_salon_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_voluntario_salon_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_voluntario_salon_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_voluntario_salon_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      ninos_voluntario_salon_dia: {
        Row: {
          fecha: string
          salon_id: string | null
          servicio_id: string
          turno_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          fecha: string
          salon_id?: string | null
          servicio_id: string
          turno_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          fecha?: string
          salon_id?: string | null
          servicio_id?: string
          turno_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ninos_voluntario_salon_dia_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: false
            referencedRelation: "ninos_salones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_voluntario_salon_dia_servicio_id_fkey"
            columns: ["servicio_id"]
            isOneToOne: false
            referencedRelation: "dream_team_servicios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_voluntario_salon_dia_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "dream_team_turnos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_voluntario_salon_dia_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_voluntario_salon_dia_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_voluntario_salon_dia_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "ninos_voluntario_salon_dia_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "ninos_voluntario_salon_dia_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      ninos_voluntarios_roster_servicios: {
        Row: {
          area_id: string
          equipo_id: string
          fecha: string
          servicio_id: string
          turno_id: string
        }
        ComputedFields: never
        Insert: {
          area_id: string
          equipo_id: string
          fecha: string
          servicio_id: string
          turno_id: string
        }
        Update: {
          area_id?: string
          equipo_id?: string
          fecha?: string
          servicio_id?: string
          turno_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ninos_voluntarios_roster_servicios_servicio_id_fkey"
            columns: ["servicio_id"]
            isOneToOne: false
            referencedRelation: "dream_team_servicios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ninos_voluntarios_roster_servicios_turno_id_fecha_fkey"
            columns: ["turno_id", "fecha"]
            isOneToOne: false
            referencedRelation: "ninos_voluntarios_rosters"
            referencedColumns: ["turno_id", "fecha"]
          },
        ]
      }
      ninos_voluntarios_rosters: {
        Row: {
          congelado_at: string
          fecha: string
          turno_id: string
        }
        ComputedFields: never
        Insert: {
          congelado_at?: string
          fecha: string
          turno_id: string
        }
        Update: {
          congelado_at?: string
          fecha?: string
          turno_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ninos_voluntarios_rosters_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "dream_team_turnos"
            referencedColumns: ["id"]
          },
        ]
      }
      ocupaciones: {
        Row: {
          id: string
          nombre: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          nombre: string
        }
        Update: {
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      operating_core_capacity_overrides: {
        Row: {
          capacity_base_snapshot: number
          capacity_operativa: number
          event_id: string
          reason: string
          set_at: string
          set_by_persona_id: string
        }
        ComputedFields: never
        Insert: {
          capacity_base_snapshot: number
          capacity_operativa: number
          event_id: string
          reason: string
          set_at?: string
          set_by_persona_id: string
        }
        Update: {
          capacity_base_snapshot?: number
          capacity_operativa?: number
          event_id?: string
          reason?: string
          set_at?: string
          set_by_persona_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "operating_core_capacity_overrides_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "operating_core_events"
            referencedColumns: ["id"]
          },
        ]
      }
      operating_core_event_instances: {
        Row: {
          capacity_operativa: number
          created_at: string
          end_time: string
          estado: Database["public"]["Enums"]["operating_core_event_estado"]
          event_id: string
          horizon_days: number
          id: string
          instance_date: string
          lifecycle: Database["public"]["Enums"]["operating_core_instance_lifecycle"]
          metadata: NonNullable<Json>
          recurrence_rule: Json | null
          start_time: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capacity_operativa?: number
          created_at?: string
          end_time: string
          estado?: Database["public"]["Enums"]["operating_core_event_estado"]
          event_id: string
          horizon_days?: number
          id?: string
          instance_date: string
          lifecycle?: Database["public"]["Enums"]["operating_core_instance_lifecycle"]
          metadata?: NonNullable<Json>
          recurrence_rule?: Json | null
          start_time: string
          updated_at?: string
        }
        Update: {
          capacity_operativa?: number
          created_at?: string
          end_time?: string
          estado?: Database["public"]["Enums"]["operating_core_event_estado"]
          event_id?: string
          horizon_days?: number
          id?: string
          instance_date?: string
          lifecycle?: Database["public"]["Enums"]["operating_core_instance_lifecycle"]
          metadata?: NonNullable<Json>
          recurrence_rule?: Json | null
          start_time?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "operating_core_event_instances_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "operating_core_events"
            referencedColumns: ["id"]
          },
        ]
      }
      operating_core_events: {
        Row: {
          created_at: string
          estado: Database["public"]["Enums"]["operating_core_event_estado"]
          id: string
          kind: Database["public"]["Enums"]["operating_core_event_kind"]
          metadata: NonNullable<Json>
          parent_event_id: string | null
          recurrence_rule: Json | null
          responsible_dream_team_servicio_id: string | null
          service_id: string | null
          start_date: string
          title: string
          updated_at: string
          visibility_scope: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          estado?: Database["public"]["Enums"]["operating_core_event_estado"]
          id?: string
          kind: Database["public"]["Enums"]["operating_core_event_kind"]
          metadata?: NonNullable<Json>
          parent_event_id?: string | null
          recurrence_rule?: Json | null
          responsible_dream_team_servicio_id?: string | null
          service_id?: string | null
          start_date: string
          title: string
          updated_at?: string
          visibility_scope?: string
        }
        Update: {
          created_at?: string
          estado?: Database["public"]["Enums"]["operating_core_event_estado"]
          id?: string
          kind?: Database["public"]["Enums"]["operating_core_event_kind"]
          metadata?: NonNullable<Json>
          parent_event_id?: string | null
          recurrence_rule?: Json | null
          responsible_dream_team_servicio_id?: string | null
          service_id?: string | null
          start_date?: string
          title?: string
          updated_at?: string
          visibility_scope?: string
        }
        Relationships: [
          {
            foreignKeyName: "operating_core_events_parent_event_id_fkey"
            columns: ["parent_event_id"]
            isOneToOne: false
            referencedRelation: "operating_core_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operating_core_events_responsible_dream_team_servicio_id_fkey"
            columns: ["responsible_dream_team_servicio_id"]
            isOneToOne: false
            referencedRelation: "dream_team_servicios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operating_core_events_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "operating_core_services"
            referencedColumns: ["id"]
          },
        ]
      }
      operating_core_form_submissions: {
        Row: {
          answers: NonNullable<Json>
          form_id: string
          form_version_at_submission: number
          id: string
          submitted_at: string
          submitted_by_persona_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          form_id: string
          form_version_at_submission: number
          id?: string
          submitted_at?: string
          submitted_by_persona_id: string
        }
        Update: {
          answers?: NonNullable<Json>
          form_id?: string
          form_version_at_submission?: number
          id?: string
          submitted_at?: string
          submitted_by_persona_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "operating_core_form_submissions_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "operating_core_forms"
            referencedColumns: ["id"]
          },
        ]
      }
      operating_core_forms: {
        Row: {
          created_at: string
          created_by_persona_id: string
          description: string | null
          fields: NonNullable<Json>
          id: string
          lifecycle: Database["public"]["Enums"]["operating_core_form_lifecycle"]
          owner_experience_id: string
          title: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by_persona_id: string
          description?: string | null
          fields?: NonNullable<Json>
          id?: string
          lifecycle?: Database["public"]["Enums"]["operating_core_form_lifecycle"]
          owner_experience_id: string
          title: string
          updated_at?: string
          version?: number
        }
        Update: {
          created_at?: string
          created_by_persona_id?: string
          description?: string | null
          fields?: NonNullable<Json>
          id?: string
          lifecycle?: Database["public"]["Enums"]["operating_core_form_lifecycle"]
          owner_experience_id?: string
          title?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      operating_core_notification_outbox: {
        Row: {
          attempt_count: number
          available_at: string
          created_at: string
          dispatched_at: string | null
          id: string
          kind: string
          last_error: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          next_retry_at: string | null
          payload: NonNullable<Json>
          sent_at: string | null
          status: Database["public"]["Enums"]["operating_core_notification_outbox_status"]
          subject_id: string | null
          target_address: string
          target_kind: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          available_at?: string
          created_at?: string
          dispatched_at?: string | null
          id?: string
          kind: string
          last_error?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          next_retry_at?: string | null
          payload: NonNullable<Json>
          sent_at?: string | null
          status?: Database["public"]["Enums"]["operating_core_notification_outbox_status"]
          subject_id?: string | null
          target_address: string
          target_kind: string
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          available_at?: string
          created_at?: string
          dispatched_at?: string | null
          id?: string
          kind?: string
          last_error?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          next_retry_at?: string | null
          payload?: NonNullable<Json>
          sent_at?: string | null
          status?: Database["public"]["Enums"]["operating_core_notification_outbox_status"]
          subject_id?: string | null
          target_address?: string
          target_kind?: string
          updated_at?: string
        }
        Relationships: []
      }
      operating_core_participation_eventos: {
        Row: {
          actor_persona_id: string
          capture_source: string
          corrects_event_id: string | null
          created_at: string
          event_id: string | null
          event_instance_id: string | null
          experience: string
          id: string
          kind: Database["public"]["Enums"]["operating_core_participation_kind"]
          metadata: NonNullable<Json>
          occurred_at: string
          sensitivity: string
          service_id: string | null
          status: Database["public"]["Enums"]["operating_core_participation_status"]
          subject_id: string
        }
        ComputedFields: never
        Insert: {
          actor_persona_id: string
          capture_source: string
          corrects_event_id?: string | null
          created_at?: string
          event_id?: string | null
          event_instance_id?: string | null
          experience: string
          id?: string
          kind: Database["public"]["Enums"]["operating_core_participation_kind"]
          metadata?: NonNullable<Json>
          occurred_at?: string
          sensitivity?: string
          service_id?: string | null
          status?: Database["public"]["Enums"]["operating_core_participation_status"]
          subject_id: string
        }
        Update: {
          actor_persona_id?: string
          capture_source?: string
          corrects_event_id?: string | null
          created_at?: string
          event_id?: string | null
          event_instance_id?: string | null
          experience?: string
          id?: string
          kind?: Database["public"]["Enums"]["operating_core_participation_kind"]
          metadata?: NonNullable<Json>
          occurred_at?: string
          sensitivity?: string
          service_id?: string | null
          status?: Database["public"]["Enums"]["operating_core_participation_status"]
          subject_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "operating_core_participation_eventos_corrects_event_id_fkey"
            columns: ["corrects_event_id"]
            isOneToOne: false
            referencedRelation: "operating_core_participation_eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operating_core_participation_eventos_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "operating_core_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operating_core_participation_eventos_event_instance_id_fkey"
            columns: ["event_instance_id"]
            isOneToOne: false
            referencedRelation: "operating_core_event_instances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operating_core_participation_eventos_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "operating_core_services"
            referencedColumns: ["id"]
          },
        ]
      }
      operating_core_public_tokens: {
        Row: {
          captured_by_persona_id: string | null
          consumed_at: string | null
          consumed_by_persona_id: string | null
          created_at: string
          expires_at: string
          metadata: NonNullable<Json>
          persona_id: string | null
          resource_id: string
          resource_type: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          captured_by_persona_id?: string | null
          consumed_at?: string | null
          consumed_by_persona_id?: string | null
          created_at?: string
          expires_at: string
          metadata?: NonNullable<Json>
          persona_id?: string | null
          resource_id: string
          resource_type: string
          token_hash: string
        }
        Update: {
          captured_by_persona_id?: string | null
          consumed_at?: string | null
          consumed_by_persona_id?: string | null
          created_at?: string
          expires_at?: string
          metadata?: NonNullable<Json>
          persona_id?: string | null
          resource_id?: string
          resource_type?: string
          token_hash?: string
        }
        Relationships: []
      }
      operating_core_registrations: {
        Row: {
          captured_by_persona_id: string | null
          confirmation_mode: Database["public"]["Enums"]["operating_core_registration_confirmation_mode"]
          created_at: string
          estado: Database["public"]["Enums"]["operating_core_registration_estado"]
          event_id: string
          id: string
          persona_id: string
          reason: string | null
          updated_at: string
          version: number
          waitlist_position: number | null
        }
        ComputedFields: never
        Insert: {
          captured_by_persona_id?: string | null
          confirmation_mode?: Database["public"]["Enums"]["operating_core_registration_confirmation_mode"]
          created_at?: string
          estado?: Database["public"]["Enums"]["operating_core_registration_estado"]
          event_id: string
          id?: string
          persona_id: string
          reason?: string | null
          updated_at?: string
          version?: number
          waitlist_position?: number | null
        }
        Update: {
          captured_by_persona_id?: string | null
          confirmation_mode?: Database["public"]["Enums"]["operating_core_registration_confirmation_mode"]
          created_at?: string
          estado?: Database["public"]["Enums"]["operating_core_registration_estado"]
          event_id?: string
          id?: string
          persona_id?: string
          reason?: string | null
          updated_at?: string
          version?: number
          waitlist_position?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "operating_core_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "operating_core_events"
            referencedColumns: ["id"]
          },
        ]
      }
      operating_core_services: {
        Row: {
          capacity_base: number
          created_at: string
          estado: Database["public"]["Enums"]["operating_core_service_estado"]
          experiencia: string
          id: string
          kind: Database["public"]["Enums"]["operating_core_event_kind"]
          label: string
          metadata: NonNullable<Json>
          start_time: string
          updated_at: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          capacity_base?: number
          created_at?: string
          estado?: Database["public"]["Enums"]["operating_core_service_estado"]
          experiencia: string
          id?: string
          kind?: Database["public"]["Enums"]["operating_core_event_kind"]
          label: string
          metadata?: NonNullable<Json>
          start_time: string
          updated_at?: string
          weekday: number
        }
        Update: {
          capacity_base?: number
          created_at?: string
          estado?: Database["public"]["Enums"]["operating_core_service_estado"]
          experiencia?: string
          id?: string
          kind?: Database["public"]["Enums"]["operating_core_event_kind"]
          label?: string
          metadata?: NonNullable<Json>
          start_time?: string
          updated_at?: string
          weekday?: number
        }
        Relationships: []
      }
      operating_core_system_notifications: {
        Row: {
          body: string
          created_at: string
          expires_at: string
          id: string
          kind: string
          outbox_id: string | null
          persona_id: string
          read_at: string | null
          target_url: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          expires_at?: string
          id?: string
          kind: string
          outbox_id?: string | null
          persona_id: string
          read_at?: string | null
          target_url?: string | null
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          expires_at?: string
          id?: string
          kind?: string
          outbox_id?: string | null
          persona_id?: string
          read_at?: string | null
          target_url?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "operating_core_system_notifications_outbox_id_fkey"
            columns: ["outbox_id"]
            isOneToOne: false
            referencedRelation: "operating_core_notification_outbox"
            referencedColumns: ["id"]
          },
        ]
      }
      paises: {
        Row: {
          id: string
          nombre: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          nombre: string
        }
        Update: {
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      parroquias: {
        Row: {
          id: string
          municipio_id: string
          nombre: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          municipio_id: string
          nombre: string
        }
        Update: {
          id?: string
          municipio_id?: string
          nombre?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_municipio_id"
            columns: ["municipio_id"]
            isOneToOne: false
            referencedRelation: "municipios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parroquias_municipio_id_fkey"
            columns: ["municipio_id"]
            isOneToOne: false
            referencedRelation: "municipios"
            referencedColumns: ["id"]
          },
        ]
      }
      persona_datos_importados: {
        Row: {
          datos: NonNullable<Json>
          fuente: string
          id: string
          importado_at: string
          persona_id: string
        }
        ComputedFields: never
        Insert: {
          datos: NonNullable<Json>
          fuente: string
          id?: string
          importado_at?: string
          persona_id: string
        }
        Update: {
          datos?: NonNullable<Json>
          fuente?: string
          id?: string
          importado_at?: string
          persona_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "persona_datos_importados_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "persona_datos_importados_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "persona_datos_importados_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "persona_datos_importados_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "persona_datos_importados_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      personas_fusiones: {
        Row: {
          actor_id: string | null
          campos_completados: string[]
          conteos: NonNullable<Json>
          fusionado_en: string
          id: string
          queda_id: string
          referencias_conservadas: NonNullable<Json>
          se_va_datos: NonNullable<Json>
          se_va_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          campos_completados?: string[]
          conteos?: NonNullable<Json>
          fusionado_en?: string
          id?: string
          queda_id: string
          referencias_conservadas?: NonNullable<Json>
          se_va_datos: NonNullable<Json>
          se_va_id: string
        }
        Update: {
          actor_id?: string | null
          campos_completados?: string[]
          conteos?: NonNullable<Json>
          fusionado_en?: string
          id?: string
          queda_id?: string
          referencias_conservadas?: NonNullable<Json>
          se_va_datos?: NonNullable<Json>
          se_va_id?: string
        }
        Relationships: []
      }
      personas_proximo_paso: {
        Row: {
          fuente: string
          marcado_en: string
          marcado_por: string | null
          nota: string | null
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          fuente?: string
          marcado_en?: string
          marcado_por?: string | null
          nota?: string | null
          usuario_id: string
        }
        Update: {
          fuente?: string
          marcado_en?: string
          marcado_por?: string | null
          nota?: string | null
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "personas_proximo_paso_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personas_proximo_paso_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "personas_proximo_paso_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "personas_proximo_paso_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "personas_proximo_paso_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "personas_proximo_paso_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personas_proximo_paso_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "personas_proximo_paso_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "personas_proximo_paso_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "personas_proximo_paso_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      planner_pasos: {
        Row: {
          accion: string
          actor: string | null
          antes: NonNullable<Json>
          creado_en: string
          descripcion: string
          deshace_paso_id: string | null
          deshecho_por: string | null
          despues: NonNullable<Json>
          grupo_ids: string[]
          id: string
          numero: number
          segmento_ids: string[]
          temporada_id: string
          usuario_ids: string[]
        }
        ComputedFields: never
        Insert: {
          accion: string
          actor?: string | null
          antes?: NonNullable<Json>
          creado_en?: string
          descripcion: string
          deshace_paso_id?: string | null
          deshecho_por?: string | null
          despues?: NonNullable<Json>
          grupo_ids?: string[]
          id?: string
          numero?: never
          segmento_ids?: string[]
          temporada_id: string
          usuario_ids?: string[]
        }
        Update: {
          accion?: string
          actor?: string | null
          antes?: NonNullable<Json>
          creado_en?: string
          descripcion?: string
          deshace_paso_id?: string | null
          deshecho_por?: string | null
          despues?: NonNullable<Json>
          grupo_ids?: string[]
          id?: string
          numero?: never
          segmento_ids?: string[]
          temporada_id?: string
          usuario_ids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "planner_pasos_actor_fkey"
            columns: ["actor"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planner_pasos_actor_fkey"
            columns: ["actor"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "planner_pasos_actor_fkey"
            columns: ["actor"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "planner_pasos_actor_fkey"
            columns: ["actor"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "planner_pasos_actor_fkey"
            columns: ["actor"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "planner_pasos_deshace_paso_id_fkey"
            columns: ["deshace_paso_id"]
            isOneToOne: false
            referencedRelation: "planner_pasos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planner_pasos_deshecho_por_fkey"
            columns: ["deshecho_por"]
            isOneToOne: false
            referencedRelation: "planner_pasos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planner_pasos_temporada_id_fkey"
            columns: ["temporada_id"]
            isOneToOne: false
            referencedRelation: "temporadas"
            referencedColumns: ["id"]
          },
        ]
      }
      planner_segmentos_terminados: {
        Row: {
          marcado_en: string
          marcado_por: string | null
          segmento_id: string
          temporada_id: string
        }
        ComputedFields: never
        Insert: {
          marcado_en?: string
          marcado_por?: string | null
          segmento_id: string
          temporada_id: string
        }
        Update: {
          marcado_en?: string
          marcado_por?: string | null
          segmento_id?: string
          temporada_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "planner_segmentos_terminados_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planner_segmentos_terminados_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "planner_segmentos_terminados_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "planner_segmentos_terminados_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "planner_segmentos_terminados_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "planner_segmentos_terminados_segmento_id_fkey"
            columns: ["segmento_id"]
            isOneToOne: false
            referencedRelation: "segmentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planner_segmentos_terminados_temporada_id_fkey"
            columns: ["temporada_id"]
            isOneToOne: false
            referencedRelation: "temporadas"
            referencedColumns: ["id"]
          },
        ]
      }
      profesiones: {
        Row: {
          id: string
          nombre: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          nombre: string
        }
        Update: {
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      recesos: {
        Row: {
          ambito: string
          campus_id: string | null
          created_at: string
          created_by: string | null
          equipo_id: string | null
          fecha_fin: string
          fecha_inicio: string
          id: string
          motivo: string
          segmento_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ambito: string
          campus_id?: string | null
          created_at?: string
          created_by?: string | null
          equipo_id?: string | null
          fecha_fin: string
          fecha_inicio: string
          id?: string
          motivo: string
          segmento_id?: string | null
          updated_at?: string
        }
        Update: {
          ambito?: string
          campus_id?: string | null
          created_at?: string
          created_by?: string | null
          equipo_id?: string | null
          fecha_fin?: string
          fecha_inicio?: string
          id?: string
          motivo?: string
          segmento_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recesos_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recesos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recesos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "recesos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "recesos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "recesos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "recesos_equipo_id_fkey"
            columns: ["equipo_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recesos_segmento_id_fkey"
            columns: ["segmento_id"]
            isOneToOne: false
            referencedRelation: "segmentos"
            referencedColumns: ["id"]
          },
        ]
      }
      relaciones_usuarios: {
        Row: {
          es_principal: boolean | null
          id: string
          tipo_relacion: Database["public"]["Enums"]["enum_tipo_relacion"]
          usuario1_id: string
          usuario2_id: string
        }
        ComputedFields: never
        Insert: {
          es_principal?: boolean | null
          id?: string
          tipo_relacion: Database["public"]["Enums"]["enum_tipo_relacion"]
          usuario1_id: string
          usuario2_id: string
        }
        Update: {
          es_principal?: boolean | null
          id?: string
          tipo_relacion?: Database["public"]["Enums"]["enum_tipo_relacion"]
          usuario1_id?: string
          usuario2_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_usuario1_id"
            columns: ["usuario1_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_usuario1_id"
            columns: ["usuario1_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "fk_usuario1_id"
            columns: ["usuario1_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "fk_usuario1_id"
            columns: ["usuario1_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "fk_usuario1_id"
            columns: ["usuario1_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "fk_usuario2_id"
            columns: ["usuario2_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_usuario2_id"
            columns: ["usuario2_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "fk_usuario2_id"
            columns: ["usuario2_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "fk_usuario2_id"
            columns: ["usuario2_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "fk_usuario2_id"
            columns: ["usuario2_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "relaciones_usuarios_usuario1_id_fkey"
            columns: ["usuario1_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relaciones_usuarios_usuario1_id_fkey"
            columns: ["usuario1_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "relaciones_usuarios_usuario1_id_fkey"
            columns: ["usuario1_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "relaciones_usuarios_usuario1_id_fkey"
            columns: ["usuario1_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "relaciones_usuarios_usuario1_id_fkey"
            columns: ["usuario1_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "relaciones_usuarios_usuario2_id_fkey"
            columns: ["usuario2_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relaciones_usuarios_usuario2_id_fkey"
            columns: ["usuario2_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "relaciones_usuarios_usuario2_id_fkey"
            columns: ["usuario2_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "relaciones_usuarios_usuario2_id_fkey"
            columns: ["usuario2_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "relaciones_usuarios_usuario2_id_fkey"
            columns: ["usuario2_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      reserva_publica_limites: {
        Row: {
          accion: string
          clave: string | null
          created_at: string
          id: string
          ip_hash: string
        }
        ComputedFields: never
        Insert: {
          accion: string
          clave?: string | null
          created_at?: string
          id?: string
          ip_hash: string
        }
        Update: {
          accion?: string
          clave?: string | null
          created_at?: string
          id?: string
          ip_hash?: string
        }
        Relationships: []
      }
      roles_sistema: {
        Row: {
          id: string
          nombre_interno: string
          nombre_visible: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          nombre_interno: string
          nombre_visible: string
        }
        Update: {
          id?: string
          nombre_interno?: string
          nombre_visible?: string
        }
        Relationships: []
      }
      segmento_lideres: {
        Row: {
          campus_id: string | null
          id: string
          segmento_id: string
          tipo_lider: Database["public"]["Enums"]["enum_tipo_lider"]
          usuario_id: string
          _puede_ver_segmento_lider: boolean | null
        }
        ComputedFields: "_puede_ver_segmento_lider"
        Insert: {
          campus_id?: string | null
          id?: string
          segmento_id: string
          tipo_lider: Database["public"]["Enums"]["enum_tipo_lider"]
          usuario_id: string
        }
        Update: {
          campus_id?: string | null
          id?: string
          segmento_id?: string
          tipo_lider?: Database["public"]["Enums"]["enum_tipo_lider"]
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "segmento_lideres_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "segmento_lideres_segmento_id_fkey"
            columns: ["segmento_id"]
            isOneToOne: false
            referencedRelation: "segmentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "segmento_lideres_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "segmento_lideres_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "segmento_lideres_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "segmento_lideres_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "segmento_lideres_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      segmento_ubicaciones: {
        Row: {
          id: string
          nombre: string
          segmento_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          nombre: string
          segmento_id: string
        }
        Update: {
          id?: string
          nombre?: string
          segmento_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "segmento_ubicaciones_segmento_id_fkey"
            columns: ["segmento_id"]
            isOneToOne: false
            referencedRelation: "segmentos"
            referencedColumns: ["id"]
          },
        ]
      }
      segmentos: {
        Row: {
          campus_id: string | null
          genero: string
          id: string
          nombre: string
        }
        ComputedFields: never
        Insert: {
          campus_id?: string | null
          genero?: string
          id?: string
          nombre: string
        }
        Update: {
          campus_id?: string | null
          genero?: string
          id?: string
          nombre?: string
        }
        Relationships: [
          {
            foreignKeyName: "segmentos_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
        ]
      }
      solicitudes_grupo: {
        Row: {
          actualizado_en: string
          aprobado_por: string | null
          creado_en: string
          estado: string
          expira_en: string | null
          grupo_id: string
          grupo_origen_id: string | null
          id: string
          metadata_edicion: Json | null
          motivo: string | null
          notas_director: string | null
          rol_actual: string | null
          rol_solicitado: string | null
          solicitado_por: string
          temporada_id: string | null
          tipo: string
          usuario_id: string | null
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          aprobado_por?: string | null
          creado_en?: string
          estado?: string
          expira_en?: string | null
          grupo_id: string
          grupo_origen_id?: string | null
          id?: string
          metadata_edicion?: Json | null
          motivo?: string | null
          notas_director?: string | null
          rol_actual?: string | null
          rol_solicitado?: string | null
          solicitado_por: string
          temporada_id?: string | null
          tipo: string
          usuario_id?: string | null
        }
        Update: {
          actualizado_en?: string
          aprobado_por?: string | null
          creado_en?: string
          estado?: string
          expira_en?: string | null
          grupo_id?: string
          grupo_origen_id?: string | null
          id?: string
          metadata_edicion?: Json | null
          motivo?: string | null
          notas_director?: string | null
          rol_actual?: string | null
          rol_solicitado?: string | null
          solicitado_por?: string
          temporada_id?: string | null
          tipo?: string
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "solicitudes_grupo_aprobado_por_fkey"
            columns: ["aprobado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_aprobado_por_fkey"
            columns: ["aprobado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_aprobado_por_fkey"
            columns: ["aprobado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_aprobado_por_fkey"
            columns: ["aprobado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_aprobado_por_fkey"
            columns: ["aprobado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "v_grupos_supervisiones"
            referencedColumns: ["grupo_id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "v_mapa_grupos_vida"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_grupo_origen_id_fkey"
            columns: ["grupo_origen_id"]
            isOneToOne: false
            referencedRelation: "grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_grupo_origen_id_fkey"
            columns: ["grupo_origen_id"]
            isOneToOne: false
            referencedRelation: "v_grupos_supervisiones"
            referencedColumns: ["grupo_id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_grupo_origen_id_fkey"
            columns: ["grupo_origen_id"]
            isOneToOne: false
            referencedRelation: "v_mapa_grupos_vida"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_solicitado_por_fkey"
            columns: ["solicitado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_solicitado_por_fkey"
            columns: ["solicitado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_solicitado_por_fkey"
            columns: ["solicitado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_solicitado_por_fkey"
            columns: ["solicitado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_solicitado_por_fkey"
            columns: ["solicitado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_temporada_id_fkey"
            columns: ["temporada_id"]
            isOneToOne: false
            referencedRelation: "temporadas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      solicitudes_relacion_familiar: {
        Row: {
          creado_en: string
          datos_sin_cuenta: Json | null
          destino_id: string | null
          estado: string
          id: string
          resuelto_en: string | null
          resuelto_por: string | null
          solicitante_id: string
          tipo_relacion: Database["public"]["Enums"]["enum_tipo_relacion"]
        }
        ComputedFields: never
        Insert: {
          creado_en?: string
          datos_sin_cuenta?: Json | null
          destino_id?: string | null
          estado?: string
          id?: string
          resuelto_en?: string | null
          resuelto_por?: string | null
          solicitante_id: string
          tipo_relacion: Database["public"]["Enums"]["enum_tipo_relacion"]
        }
        Update: {
          creado_en?: string
          datos_sin_cuenta?: Json | null
          destino_id?: string | null
          estado?: string
          id?: string
          resuelto_en?: string | null
          resuelto_por?: string | null
          solicitante_id?: string
          tipo_relacion?: Database["public"]["Enums"]["enum_tipo_relacion"]
        }
        Relationships: [
          {
            foreignKeyName: "solicitudes_relacion_familiar_destino_id_fkey"
            columns: ["destino_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_relacion_familiar_destino_id_fkey"
            columns: ["destino_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "solicitudes_relacion_familiar_destino_id_fkey"
            columns: ["destino_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "solicitudes_relacion_familiar_destino_id_fkey"
            columns: ["destino_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "solicitudes_relacion_familiar_destino_id_fkey"
            columns: ["destino_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "solicitudes_relacion_familiar_resuelto_por_fkey"
            columns: ["resuelto_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_relacion_familiar_resuelto_por_fkey"
            columns: ["resuelto_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "solicitudes_relacion_familiar_resuelto_por_fkey"
            columns: ["resuelto_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "solicitudes_relacion_familiar_resuelto_por_fkey"
            columns: ["resuelto_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "solicitudes_relacion_familiar_resuelto_por_fkey"
            columns: ["resuelto_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "solicitudes_relacion_familiar_solicitante_id_fkey"
            columns: ["solicitante_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_relacion_familiar_solicitante_id_fkey"
            columns: ["solicitante_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "solicitudes_relacion_familiar_solicitante_id_fkey"
            columns: ["solicitante_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "solicitudes_relacion_familiar_solicitante_id_fkey"
            columns: ["solicitante_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "solicitudes_relacion_familiar_solicitante_id_fkey"
            columns: ["solicitante_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      support_event_outbox: {
        Row: {
          attempts: number
          available_at: string
          created_at: string
          event_key: string
          event_type: string
          id: string
          last_error: string | null
          locked_at: string | null
          payload: NonNullable<Json>
          status: string
          ticket_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          available_at?: string
          created_at?: string
          event_key: string
          event_type: string
          id?: string
          last_error?: string | null
          locked_at?: string | null
          payload?: NonNullable<Json>
          status?: string
          ticket_id: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          available_at?: string
          created_at?: string
          event_key?: string
          event_type?: string
          id?: string
          last_error?: string | null
          locked_at?: string | null
          payload?: NonNullable<Json>
          status?: string
          ticket_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_event_outbox_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_ticket_attachments: {
        Row: {
          bucket: string
          byte_size: number
          checksum_sha256: string | null
          content_type: string
          created_at: string
          id: string
          kind: string
          object_key: string
          original_filename: string
          rejection_reason: string | null
          retention_expires_at: string | null
          status: string
          ticket_id: string
          updated_at: string
          uploaded_by_usuario_id: string
        }
        ComputedFields: never
        Insert: {
          bucket?: string
          byte_size: number
          checksum_sha256?: string | null
          content_type: string
          created_at?: string
          id?: string
          kind: string
          object_key: string
          original_filename: string
          rejection_reason?: string | null
          retention_expires_at?: string | null
          status?: string
          ticket_id: string
          updated_at?: string
          uploaded_by_usuario_id: string
        }
        Update: {
          bucket?: string
          byte_size?: number
          checksum_sha256?: string | null
          content_type?: string
          created_at?: string
          id?: string
          kind?: string
          object_key?: string
          original_filename?: string
          rejection_reason?: string | null
          retention_expires_at?: string | null
          status?: string
          ticket_id?: string
          updated_at?: string
          uploaded_by_usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_ticket_attachments_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_ticket_attachments_uploaded_by_usuario_id_fkey"
            columns: ["uploaded_by_usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_ticket_attachments_uploaded_by_usuario_id_fkey"
            columns: ["uploaded_by_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "support_ticket_attachments_uploaded_by_usuario_id_fkey"
            columns: ["uploaded_by_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "support_ticket_attachments_uploaded_by_usuario_id_fkey"
            columns: ["uploaded_by_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "support_ticket_attachments_uploaded_by_usuario_id_fkey"
            columns: ["uploaded_by_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      support_ticket_events: {
        Row: {
          action: string
          actor_usuario_id: string | null
          created_at: string
          id: string
          idempotency_key: string | null
          metadata: NonNullable<Json>
          target_id: string | null
          target_type: string
          ticket_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_usuario_id?: string | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          metadata?: NonNullable<Json>
          target_id?: string | null
          target_type: string
          ticket_id?: string | null
        }
        Update: {
          action?: string
          actor_usuario_id?: string | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          metadata?: NonNullable<Json>
          target_id?: string | null
          target_type?: string
          ticket_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_ticket_events_actor_usuario_id_fkey"
            columns: ["actor_usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_ticket_events_actor_usuario_id_fkey"
            columns: ["actor_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "support_ticket_events_actor_usuario_id_fkey"
            columns: ["actor_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "support_ticket_events_actor_usuario_id_fkey"
            columns: ["actor_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "support_ticket_events_actor_usuario_id_fkey"
            columns: ["actor_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "support_ticket_events_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_ticket_messages: {
        Row: {
          author_usuario_id: string
          body: string
          created_at: string
          id: string
          is_internal: boolean
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          author_usuario_id: string
          body: string
          created_at?: string
          id?: string
          is_internal?: boolean
          ticket_id: string
        }
        Update: {
          author_usuario_id?: string
          body?: string
          created_at?: string
          id?: string
          is_internal?: boolean
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_ticket_messages_author_usuario_id_fkey"
            columns: ["author_usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_ticket_messages_author_usuario_id_fkey"
            columns: ["author_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "support_ticket_messages_author_usuario_id_fkey"
            columns: ["author_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "support_ticket_messages_author_usuario_id_fkey"
            columns: ["author_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "support_ticket_messages_author_usuario_id_fkey"
            columns: ["author_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "support_ticket_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          app_build_version: string | null
          assignee_usuario_id: string | null
          browser_name: string | null
          campus_id: string | null
          category: string
          closed_at: string | null
          created_at: string
          current_route: string | null
          description: string
          diagnostics_consent: boolean
          id: string
          os_name: string | null
          reporter_usuario_id: string
          search_vector: unknown
          sentry_event_id: string | null
          severity: string
          status: string
          ticket_number: number
          title: string
          updated_at: string
          viewport: string | null
        }
        ComputedFields: never
        Insert: {
          app_build_version?: string | null
          assignee_usuario_id?: string | null
          browser_name?: string | null
          campus_id?: string | null
          category: string
          closed_at?: string | null
          created_at?: string
          current_route?: string | null
          description: string
          diagnostics_consent?: boolean
          id?: string
          os_name?: string | null
          reporter_usuario_id: string
          search_vector?: never
          sentry_event_id?: string | null
          severity?: string
          status?: string
          ticket_number?: number
          title: string
          updated_at?: string
          viewport?: string | null
        }
        Update: {
          app_build_version?: string | null
          assignee_usuario_id?: string | null
          browser_name?: string | null
          campus_id?: string | null
          category?: string
          closed_at?: string | null
          created_at?: string
          current_route?: string | null
          description?: string
          diagnostics_consent?: boolean
          id?: string
          os_name?: string | null
          reporter_usuario_id?: string
          search_vector?: never
          sentry_event_id?: string | null
          severity?: string
          status?: string
          ticket_number?: number
          title?: string
          updated_at?: string
          viewport?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_assignee_usuario_id_fkey"
            columns: ["assignee_usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_assignee_usuario_id_fkey"
            columns: ["assignee_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "support_tickets_assignee_usuario_id_fkey"
            columns: ["assignee_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "support_tickets_assignee_usuario_id_fkey"
            columns: ["assignee_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "support_tickets_assignee_usuario_id_fkey"
            columns: ["assignee_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "support_tickets_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_reporter_usuario_id_fkey"
            columns: ["reporter_usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_reporter_usuario_id_fkey"
            columns: ["reporter_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "support_tickets_reporter_usuario_id_fkey"
            columns: ["reporter_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "support_tickets_reporter_usuario_id_fkey"
            columns: ["reporter_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "support_tickets_reporter_usuario_id_fkey"
            columns: ["reporter_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      support_user_capabilities: {
        Row: {
          capability: string
          granted_at: string
          granted_by_usuario_id: string | null
          id: string
          revoked_at: string | null
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          capability: string
          granted_at?: string
          granted_by_usuario_id?: string | null
          id?: string
          revoked_at?: string | null
          usuario_id: string
        }
        Update: {
          capability?: string
          granted_at?: string
          granted_by_usuario_id?: string | null
          id?: string
          revoked_at?: string | null
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_user_capabilities_granted_by_usuario_id_fkey"
            columns: ["granted_by_usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_user_capabilities_granted_by_usuario_id_fkey"
            columns: ["granted_by_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "support_user_capabilities_granted_by_usuario_id_fkey"
            columns: ["granted_by_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "support_user_capabilities_granted_by_usuario_id_fkey"
            columns: ["granted_by_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "support_user_capabilities_granted_by_usuario_id_fkey"
            columns: ["granted_by_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "support_user_capabilities_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_user_capabilities_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "support_user_capabilities_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "support_user_capabilities_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "support_user_capabilities_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      taller_asistencias: {
        Row: {
          correccion_de_asistencia_id: string | null
          created_at: string
          estado: string
          id: string
          inscripcion_id: string
          motivo: string | null
          persona_id: string
          sesion_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          correccion_de_asistencia_id?: string | null
          created_at?: string
          estado: string
          id?: string
          inscripcion_id: string
          motivo?: string | null
          persona_id: string
          sesion_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          correccion_de_asistencia_id?: string | null
          created_at?: string
          estado?: string
          id?: string
          inscripcion_id?: string
          motivo?: string | null
          persona_id?: string
          sesion_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "taller_asistencias_correccion_de_asistencia_id_fkey"
            columns: ["correccion_de_asistencia_id"]
            isOneToOne: false
            referencedRelation: "taller_asistencias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_asistencias_inscripcion_id_fkey"
            columns: ["inscripcion_id"]
            isOneToOne: false
            referencedRelation: "taller_inscripciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_asistencias_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_asistencias_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_asistencias_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_asistencias_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_asistencias_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_asistencias_sesion_id_fkey"
            columns: ["sesion_id"]
            isOneToOne: false
            referencedRelation: "taller_sesiones"
            referencedColumns: ["id"]
          },
        ]
      }
      taller_avisame_lugar: {
        Row: {
          created_at: string
          edicion_id: string
          email: string
          id: string
          ip_hash: string
          nombre: string
          notificado_en: string | null
          usuario_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          edicion_id: string
          email: string
          id?: string
          ip_hash: string
          nombre: string
          notificado_en?: string | null
          usuario_id?: string | null
        }
        Update: {
          created_at?: string
          edicion_id?: string
          email?: string
          id?: string
          ip_hash?: string
          nombre?: string
          notificado_en?: string | null
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "taller_avisame_lugar_edicion_id_fkey"
            columns: ["edicion_id"]
            isOneToOne: false
            referencedRelation: "taller_ediciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_avisame_lugar_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_avisame_lugar_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_avisame_lugar_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_avisame_lugar_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_avisame_lugar_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      taller_aviso_textos: {
        Row: {
          asunto: string
          clase_id: string | null
          id: string
          mensaje: string
          taller_id: string
          tipo: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          asunto: string
          clase_id?: string | null
          id?: string
          mensaje: string
          taller_id: string
          tipo: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          asunto?: string
          clase_id?: string | null
          id?: string
          mensaje?: string
          taller_id?: string
          tipo?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "taller_aviso_textos_clase_id_fkey"
            columns: ["clase_id"]
            isOneToOne: false
            referencedRelation: "taller_plantilla_clases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_aviso_textos_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_aviso_textos_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_aviso_textos_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_aviso_textos_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_aviso_textos_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_aviso_textos_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      taller_avisos_envios: {
        Row: {
          asunto: string
          clave: string
          created_at: string
          datos: NonNullable<Json>
          disponible_en: string
          edicion_id: string | null
          email: string | null
          enviado_en: string | null
          error: string | null
          estado: string
          id: string
          intentos: number
          nombre: string | null
          persona_id: string | null
          taller_id: string | null
          tipo: string
        }
        ComputedFields: never
        Insert: {
          asunto: string
          clave: string
          created_at?: string
          datos?: NonNullable<Json>
          disponible_en?: string
          edicion_id?: string | null
          email?: string | null
          enviado_en?: string | null
          error?: string | null
          estado?: string
          id?: string
          intentos?: number
          nombre?: string | null
          persona_id?: string | null
          taller_id?: string | null
          tipo: string
        }
        Update: {
          asunto?: string
          clave?: string
          created_at?: string
          datos?: NonNullable<Json>
          disponible_en?: string
          edicion_id?: string | null
          email?: string | null
          enviado_en?: string | null
          error?: string | null
          estado?: string
          id?: string
          intentos?: number
          nombre?: string | null
          persona_id?: string | null
          taller_id?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "taller_avisos_envios_edicion_id_fkey"
            columns: ["edicion_id"]
            isOneToOne: false
            referencedRelation: "taller_ediciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_avisos_envios_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_avisos_envios_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_avisos_envios_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_avisos_envios_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_avisos_envios_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_avisos_envios_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
        ]
      }
      taller_catalogo_etiquetas: {
        Row: {
          created_at: string
          etiqueta: string
          taller_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          etiqueta: string
          taller_id: string
        }
        Update: {
          created_at?: string
          etiqueta?: string
          taller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "taller_catalogo_etiquetas_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "taller_ediciones"
            referencedColumns: ["id"]
          },
        ]
      }
      taller_certificados: {
        Row: {
          codigo_verificacion: string
          created_at: string
          fecha_completitud: string
          firmantes_snapshot: NonNullable<Json>
          id: string
          inscripcion_id: string
          motivo_revocacion: string | null
          nombre_pareja_snapshot: string | null
          nombre_participante_snapshot: string
          nombre_taller_snapshot: string
          pdf_storage_path: string | null
          persona_id: string
          revocado_at: string | null
          taller_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          codigo_verificacion: string
          created_at?: string
          fecha_completitud?: string
          firmantes_snapshot?: NonNullable<Json>
          id?: string
          inscripcion_id: string
          motivo_revocacion?: string | null
          nombre_pareja_snapshot?: string | null
          nombre_participante_snapshot: string
          nombre_taller_snapshot: string
          pdf_storage_path?: string | null
          persona_id: string
          revocado_at?: string | null
          taller_id: string
          version?: number
        }
        Update: {
          codigo_verificacion?: string
          created_at?: string
          fecha_completitud?: string
          firmantes_snapshot?: NonNullable<Json>
          id?: string
          inscripcion_id?: string
          motivo_revocacion?: string | null
          nombre_pareja_snapshot?: string | null
          nombre_participante_snapshot?: string
          nombre_taller_snapshot?: string
          pdf_storage_path?: string | null
          persona_id?: string
          revocado_at?: string | null
          taller_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "taller_certificados_inscripcion_id_fkey"
            columns: ["inscripcion_id"]
            isOneToOne: false
            referencedRelation: "taller_inscripciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_certificados_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_certificados_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_certificados_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_certificados_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_certificados_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_certificados_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "taller_ediciones"
            referencedColumns: ["id"]
          },
        ]
      }
      taller_ediciones: {
        Row: {
          abierta_igual_en: string | null
          abierta_igual_motivo: string | null
          abierta_igual_por: string | null
          cerrada_en: string | null
          cerrada_por: string | null
          cierre_inscripcion: string | null
          created_at: string
          duracion_estimada_minutos_snapshot: number
          estado: string
          fecha_fin: string | null
          fecha_inicio: string | null
          firmantes: NonNullable<Json>
          id: string
          indicaciones: string | null
          link_type: string | null
          lugar: string | null
          modalidad_inscripcion: string
          modalidad_inscripcion_snapshot: string
          nombre_snapshot: string
          operating_core_event_id: string
          periodo_general_id: string | null
          recurrence_rule: Json | null
          reprogramacion_motivo: string | null
          reprogramada_en: string | null
          reprogramada_por: string | null
          sesiones_snapshot: number
          suspendida_en: string | null
          suspendida_por: string | null
          suspension_fecha_anterior: string | null
          suspension_mensaje: string | null
          suspension_motivo: string | null
          taller_id: string | null
          temporada_id: string | null
          tipo: string
          updated_at: string
          version: number
          talleres_estado_efectivo: string | null
        }
        ComputedFields: "talleres_estado_efectivo"
        Insert: {
          abierta_igual_en?: string | null
          abierta_igual_motivo?: string | null
          abierta_igual_por?: string | null
          cerrada_en?: string | null
          cerrada_por?: string | null
          cierre_inscripcion?: string | null
          created_at?: string
          duracion_estimada_minutos_snapshot: number
          estado: string
          fecha_fin?: string | null
          fecha_inicio?: string | null
          firmantes?: NonNullable<Json>
          id?: string
          indicaciones?: string | null
          link_type?: string | null
          lugar?: string | null
          modalidad_inscripcion: string
          modalidad_inscripcion_snapshot: string
          nombre_snapshot: string
          operating_core_event_id: string
          periodo_general_id?: string | null
          recurrence_rule?: Json | null
          reprogramacion_motivo?: string | null
          reprogramada_en?: string | null
          reprogramada_por?: string | null
          sesiones_snapshot: number
          suspendida_en?: string | null
          suspendida_por?: string | null
          suspension_fecha_anterior?: string | null
          suspension_mensaje?: string | null
          suspension_motivo?: string | null
          taller_id?: string | null
          temporada_id?: string | null
          tipo: string
          updated_at?: string
          version?: number
        }
        Update: {
          abierta_igual_en?: string | null
          abierta_igual_motivo?: string | null
          abierta_igual_por?: string | null
          cerrada_en?: string | null
          cerrada_por?: string | null
          cierre_inscripcion?: string | null
          created_at?: string
          duracion_estimada_minutos_snapshot?: number
          estado?: string
          fecha_fin?: string | null
          fecha_inicio?: string | null
          firmantes?: NonNullable<Json>
          id?: string
          indicaciones?: string | null
          link_type?: string | null
          lugar?: string | null
          modalidad_inscripcion?: string
          modalidad_inscripcion_snapshot?: string
          nombre_snapshot?: string
          operating_core_event_id?: string
          periodo_general_id?: string | null
          recurrence_rule?: Json | null
          reprogramacion_motivo?: string | null
          reprogramada_en?: string | null
          reprogramada_por?: string | null
          sesiones_snapshot?: number
          suspendida_en?: string | null
          suspendida_por?: string | null
          suspension_fecha_anterior?: string | null
          suspension_mensaje?: string | null
          suspension_motivo?: string | null
          taller_id?: string | null
          temporada_id?: string | null
          tipo?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "taller_ediciones_abierta_igual_por_fkey"
            columns: ["abierta_igual_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_ediciones_abierta_igual_por_fkey"
            columns: ["abierta_igual_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_ediciones_abierta_igual_por_fkey"
            columns: ["abierta_igual_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_ediciones_abierta_igual_por_fkey"
            columns: ["abierta_igual_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_ediciones_abierta_igual_por_fkey"
            columns: ["abierta_igual_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_ediciones_cerrada_por_fkey"
            columns: ["cerrada_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_ediciones_cerrada_por_fkey"
            columns: ["cerrada_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_ediciones_cerrada_por_fkey"
            columns: ["cerrada_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_ediciones_cerrada_por_fkey"
            columns: ["cerrada_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_ediciones_cerrada_por_fkey"
            columns: ["cerrada_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_ediciones_operating_core_event_id_fkey"
            columns: ["operating_core_event_id"]
            isOneToOne: true
            referencedRelation: "operating_core_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_ediciones_periodo_general_id_fkey"
            columns: ["periodo_general_id"]
            isOneToOne: false
            referencedRelation: "taller_periodos_generales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_ediciones_reprogramada_por_fkey"
            columns: ["reprogramada_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_ediciones_reprogramada_por_fkey"
            columns: ["reprogramada_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_ediciones_reprogramada_por_fkey"
            columns: ["reprogramada_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_ediciones_reprogramada_por_fkey"
            columns: ["reprogramada_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_ediciones_reprogramada_por_fkey"
            columns: ["reprogramada_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_ediciones_suspendida_por_fkey"
            columns: ["suspendida_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_ediciones_suspendida_por_fkey"
            columns: ["suspendida_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_ediciones_suspendida_por_fkey"
            columns: ["suspendida_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_ediciones_suspendida_por_fkey"
            columns: ["suspendida_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_ediciones_suspendida_por_fkey"
            columns: ["suspendida_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_ediciones_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_ediciones_temporada_id_fkey"
            columns: ["temporada_id"]
            isOneToOne: false
            referencedRelation: "talleres_temporadas"
            referencedColumns: ["id"]
          },
        ]
      }
      taller_eventos: {
        Row: {
          actor_persona_id: string
          cohorte_id: string | null
          created_at: string
          emitted_to_outbox: boolean
          grupo_id: string | null
          id: string
          occurred_at: string
          payload: NonNullable<Json>
          persona_id: string
          schema_version: string
          taller_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          actor_persona_id: string
          cohorte_id?: string | null
          created_at?: string
          emitted_to_outbox?: boolean
          grupo_id?: string | null
          id?: string
          occurred_at?: string
          payload?: NonNullable<Json>
          persona_id: string
          schema_version: string
          taller_id: string
          version?: number
        }
        Update: {
          actor_persona_id?: string
          cohorte_id?: string | null
          created_at?: string
          emitted_to_outbox?: boolean
          grupo_id?: string | null
          id?: string
          occurred_at?: string
          payload?: NonNullable<Json>
          persona_id?: string
          schema_version?: string
          taller_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "taller_eventos_actor_persona_id_fkey"
            columns: ["actor_persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_eventos_actor_persona_id_fkey"
            columns: ["actor_persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_eventos_actor_persona_id_fkey"
            columns: ["actor_persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_eventos_actor_persona_id_fkey"
            columns: ["actor_persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_eventos_actor_persona_id_fkey"
            columns: ["actor_persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_eventos_cohorte_id_fkey"
            columns: ["cohorte_id"]
            isOneToOne: false
            referencedRelation: "talleres_crecimiento_cohortes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_eventos_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "taller_grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_eventos_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_eventos_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_eventos_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_eventos_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_eventos_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_eventos_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "taller_ediciones"
            referencedColumns: ["id"]
          },
        ]
      }
      taller_grupo_asignaciones: {
        Row: {
          activo: boolean
          approved_by_director_id: string | null
          created_at: string
          ended_at: string | null
          grupo_id: string
          id: string
          motivo_retiro: string | null
          persona_id: string
          rol: string
          started_at: string | null
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          approved_by_director_id?: string | null
          created_at?: string
          ended_at?: string | null
          grupo_id: string
          id?: string
          motivo_retiro?: string | null
          persona_id: string
          rol: string
          started_at?: string | null
          updated_at?: string
          version?: number
        }
        Update: {
          activo?: boolean
          approved_by_director_id?: string | null
          created_at?: string
          ended_at?: string | null
          grupo_id?: string
          id?: string
          motivo_retiro?: string | null
          persona_id?: string
          rol?: string
          started_at?: string | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "taller_grupo_asignaciones_approved_by_director_id_fkey"
            columns: ["approved_by_director_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_grupo_asignaciones_approved_by_director_id_fkey"
            columns: ["approved_by_director_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_grupo_asignaciones_approved_by_director_id_fkey"
            columns: ["approved_by_director_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_grupo_asignaciones_approved_by_director_id_fkey"
            columns: ["approved_by_director_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_grupo_asignaciones_approved_by_director_id_fkey"
            columns: ["approved_by_director_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_grupo_asignaciones_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "taller_grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_grupo_asignaciones_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_grupo_asignaciones_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_grupo_asignaciones_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_grupo_asignaciones_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_grupo_asignaciones_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      taller_grupos: {
        Row: {
          capacidad: number
          cohorte_id: string
          completed_at: string | null
          created_at: string
          estado: string
          id: string
          nombre: string
          recursos_snapshot: Json | null
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          capacidad: number
          cohorte_id: string
          completed_at?: string | null
          created_at?: string
          estado: string
          id?: string
          nombre: string
          recursos_snapshot?: Json | null
          updated_at?: string
          version?: number
        }
        Update: {
          capacidad?: number
          cohorte_id?: string
          completed_at?: string | null
          created_at?: string
          estado?: string
          id?: string
          nombre?: string
          recursos_snapshot?: Json | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "taller_grupos_cohorte_id_fkey"
            columns: ["cohorte_id"]
            isOneToOne: false
            referencedRelation: "talleres_crecimiento_cohortes"
            referencedColumns: ["id"]
          },
        ]
      }
      taller_inscripciones: {
        Row: {
          cohorte_id: string
          companero_id: string | null
          confirmacion_canal: string | null
          confirmacion_estado: string | null
          confirmacion_limite: string | null
          confirmacion_motivo: string | null
          confirmada_en: string | null
          confirmada_por: string | null
          conyuge_registrado_descartado: boolean
          created_at: string
          estado: string
          grupo_id: string | null
          id: string
          link_type: string | null
          mensaje_no_aprobado: string | null
          motivo_no_aprobado: string | null
          ocurrencia_objetivo: string | null
          origen: string
          pareja_origen: string | null
          persona_principal_id: string
          por_verificar: boolean
          sobre_cupo: boolean
          sobre_cupo_en: string | null
          sobre_cupo_por: string | null
          taller_id: string
          unit_estado: string | null
          unit_estado_report_id: string | null
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          cohorte_id: string
          companero_id?: string | null
          confirmacion_canal?: string | null
          confirmacion_estado?: string | null
          confirmacion_limite?: string | null
          confirmacion_motivo?: string | null
          confirmada_en?: string | null
          confirmada_por?: string | null
          conyuge_registrado_descartado?: boolean
          created_at?: string
          estado: string
          grupo_id?: string | null
          id?: string
          link_type?: string | null
          mensaje_no_aprobado?: string | null
          motivo_no_aprobado?: string | null
          ocurrencia_objetivo?: string | null
          origen?: string
          pareja_origen?: string | null
          persona_principal_id: string
          por_verificar?: boolean
          sobre_cupo?: boolean
          sobre_cupo_en?: string | null
          sobre_cupo_por?: string | null
          taller_id: string
          unit_estado?: string | null
          unit_estado_report_id?: string | null
          updated_at?: string
          version?: number
        }
        Update: {
          cohorte_id?: string
          companero_id?: string | null
          confirmacion_canal?: string | null
          confirmacion_estado?: string | null
          confirmacion_limite?: string | null
          confirmacion_motivo?: string | null
          confirmada_en?: string | null
          confirmada_por?: string | null
          conyuge_registrado_descartado?: boolean
          created_at?: string
          estado?: string
          grupo_id?: string | null
          id?: string
          link_type?: string | null
          mensaje_no_aprobado?: string | null
          motivo_no_aprobado?: string | null
          ocurrencia_objetivo?: string | null
          origen?: string
          pareja_origen?: string | null
          persona_principal_id?: string
          por_verificar?: boolean
          sobre_cupo?: boolean
          sobre_cupo_en?: string | null
          sobre_cupo_por?: string | null
          taller_id?: string
          unit_estado?: string | null
          unit_estado_report_id?: string | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "taller_inscripciones_cohorte_id_fkey"
            columns: ["cohorte_id"]
            isOneToOne: false
            referencedRelation: "talleres_crecimiento_cohortes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_inscripciones_companero_id_fkey"
            columns: ["companero_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_inscripciones_companero_id_fkey"
            columns: ["companero_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_inscripciones_companero_id_fkey"
            columns: ["companero_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_inscripciones_companero_id_fkey"
            columns: ["companero_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_inscripciones_companero_id_fkey"
            columns: ["companero_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_inscripciones_confirmada_por_fkey"
            columns: ["confirmada_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_inscripciones_confirmada_por_fkey"
            columns: ["confirmada_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_inscripciones_confirmada_por_fkey"
            columns: ["confirmada_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_inscripciones_confirmada_por_fkey"
            columns: ["confirmada_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_inscripciones_confirmada_por_fkey"
            columns: ["confirmada_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_inscripciones_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "taller_grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_inscripciones_persona_principal_id_fkey"
            columns: ["persona_principal_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_inscripciones_persona_principal_id_fkey"
            columns: ["persona_principal_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_inscripciones_persona_principal_id_fkey"
            columns: ["persona_principal_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_inscripciones_persona_principal_id_fkey"
            columns: ["persona_principal_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_inscripciones_persona_principal_id_fkey"
            columns: ["persona_principal_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_inscripciones_sobre_cupo_por_fkey"
            columns: ["sobre_cupo_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_inscripciones_sobre_cupo_por_fkey"
            columns: ["sobre_cupo_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_inscripciones_sobre_cupo_por_fkey"
            columns: ["sobre_cupo_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_inscripciones_sobre_cupo_por_fkey"
            columns: ["sobre_cupo_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_inscripciones_sobre_cupo_por_fkey"
            columns: ["sobre_cupo_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_inscripciones_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "taller_ediciones"
            referencedColumns: ["id"]
          },
        ]
      }
      taller_periodos_generales: {
        Row: {
          created_at: string
          edicion_label: string
          fecha_apertura_automatica: string | null
          fecha_apertura_manual: string | null
          fecha_cierre_automatico: string | null
          fecha_cierre_manual: string | null
          fecha_cierre_real: string | null
          id: string
          motivo_cierre: string | null
          taller_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          edicion_label: string
          fecha_apertura_automatica?: string | null
          fecha_apertura_manual?: string | null
          fecha_cierre_automatico?: string | null
          fecha_cierre_manual?: string | null
          fecha_cierre_real?: string | null
          id?: string
          motivo_cierre?: string | null
          taller_id: string
          version?: number
        }
        Update: {
          created_at?: string
          edicion_label?: string
          fecha_apertura_automatica?: string | null
          fecha_apertura_manual?: string | null
          fecha_cierre_automatico?: string | null
          fecha_cierre_manual?: string | null
          fecha_cierre_real?: string | null
          id?: string
          motivo_cierre?: string | null
          taller_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "taller_periodos_generales_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "taller_ediciones"
            referencedColumns: ["id"]
          },
        ]
      }
      taller_plantilla_clases: {
        Row: {
          activo: boolean
          created_at: string
          id: string
          numero: number
          taller_id: string
          tema: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          created_at?: string
          id?: string
          numero: number
          taller_id: string
          tema: string
          updated_at?: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          id?: string
          numero?: number
          taller_id?: string
          tema?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "taller_plantilla_clases_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
        ]
      }
      taller_plantilla_facilitadores: {
        Row: {
          created_at: string
          id: string
          persona_id: string
          plantilla_grupo_id: string
          rol: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          persona_id: string
          plantilla_grupo_id: string
          rol: string
        }
        Update: {
          created_at?: string
          id?: string
          persona_id?: string
          plantilla_grupo_id?: string
          rol?: string
        }
        Relationships: [
          {
            foreignKeyName: "taller_plantilla_facilitadores_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_plantilla_facilitadores_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_plantilla_facilitadores_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_plantilla_facilitadores_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_plantilla_facilitadores_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_plantilla_facilitadores_plantilla_grupo_id_fkey"
            columns: ["plantilla_grupo_id"]
            isOneToOne: false
            referencedRelation: "taller_plantilla_grupos"
            referencedColumns: ["id"]
          },
        ]
      }
      taller_plantilla_grupos: {
        Row: {
          activo: boolean
          capacidad: number
          created_at: string
          id: string
          nombre: string
          orden: number
          taller_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          capacidad?: number
          created_at?: string
          id?: string
          nombre: string
          orden?: number
          taller_id: string
          updated_at?: string
        }
        Update: {
          activo?: boolean
          capacidad?: number
          created_at?: string
          id?: string
          nombre?: string
          orden?: number
          taller_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "taller_plantilla_grupos_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
        ]
      }
      taller_recuperaciones: {
        Row: {
          created_at: string
          created_by: string | null
          dada_por: string
          fecha: string
          id: string
          nota: string | null
          persona_id: string
          sesion_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          dada_por: string
          fecha: string
          id?: string
          nota?: string | null
          persona_id: string
          sesion_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          dada_por?: string
          fecha?: string
          id?: string
          nota?: string | null
          persona_id?: string
          sesion_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "taller_recuperaciones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_recuperaciones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_recuperaciones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_recuperaciones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_recuperaciones_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_recuperaciones_dada_por_fkey"
            columns: ["dada_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_recuperaciones_dada_por_fkey"
            columns: ["dada_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_recuperaciones_dada_por_fkey"
            columns: ["dada_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_recuperaciones_dada_por_fkey"
            columns: ["dada_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_recuperaciones_dada_por_fkey"
            columns: ["dada_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_recuperaciones_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_recuperaciones_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_recuperaciones_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_recuperaciones_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_recuperaciones_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_recuperaciones_sesion_id_fkey"
            columns: ["sesion_id"]
            isOneToOne: false
            referencedRelation: "taller_sesiones"
            referencedColumns: ["id"]
          },
        ]
      }
      taller_reporte_correcciones: {
        Row: {
          autor_persona_id: string
          contenido_anterior: NonNullable<Json>
          contenido_nuevo: NonNullable<Json>
          created_at: string
          id: string
          motivo: string
          reporte_id: string
        }
        ComputedFields: never
        Insert: {
          autor_persona_id: string
          contenido_anterior: NonNullable<Json>
          contenido_nuevo: NonNullable<Json>
          created_at?: string
          id?: string
          motivo: string
          reporte_id: string
        }
        Update: {
          autor_persona_id?: string
          contenido_anterior?: NonNullable<Json>
          contenido_nuevo?: NonNullable<Json>
          created_at?: string
          id?: string
          motivo?: string
          reporte_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "taller_reporte_correcciones_autor_persona_id_fkey"
            columns: ["autor_persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_reporte_correcciones_autor_persona_id_fkey"
            columns: ["autor_persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_reporte_correcciones_autor_persona_id_fkey"
            columns: ["autor_persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_reporte_correcciones_autor_persona_id_fkey"
            columns: ["autor_persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_reporte_correcciones_autor_persona_id_fkey"
            columns: ["autor_persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_reporte_correcciones_reporte_id_fkey"
            columns: ["reporte_id"]
            isOneToOne: false
            referencedRelation: "taller_reportes"
            referencedColumns: ["id"]
          },
        ]
      }
      taller_reportes: {
        Row: {
          created_at: string
          estado: string
          firma_lider_fecha: string | null
          firma_lider_persona_id: string | null
          grupo_id: string
          id: string
          observaciones_generales: string
          reabierto_motivo: string | null
          reabierto_por_persona_id: string | null
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          estado: string
          firma_lider_fecha?: string | null
          firma_lider_persona_id?: string | null
          grupo_id: string
          id?: string
          observaciones_generales: string
          reabierto_motivo?: string | null
          reabierto_por_persona_id?: string | null
          updated_at?: string
          version?: number
        }
        Update: {
          created_at?: string
          estado?: string
          firma_lider_fecha?: string | null
          firma_lider_persona_id?: string | null
          grupo_id?: string
          id?: string
          observaciones_generales?: string
          reabierto_motivo?: string | null
          reabierto_por_persona_id?: string | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "taller_reportes_firma_lider_persona_id_fkey"
            columns: ["firma_lider_persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_reportes_firma_lider_persona_id_fkey"
            columns: ["firma_lider_persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_reportes_firma_lider_persona_id_fkey"
            columns: ["firma_lider_persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_reportes_firma_lider_persona_id_fkey"
            columns: ["firma_lider_persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_reportes_firma_lider_persona_id_fkey"
            columns: ["firma_lider_persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "taller_reportes_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "taller_grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_reportes_reabierto_por_persona_id_fkey"
            columns: ["reabierto_por_persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_reportes_reabierto_por_persona_id_fkey"
            columns: ["reabierto_por_persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_reportes_reabierto_por_persona_id_fkey"
            columns: ["reabierto_por_persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_reportes_reabierto_por_persona_id_fkey"
            columns: ["reabierto_por_persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_reportes_reabierto_por_persona_id_fkey"
            columns: ["reabierto_por_persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      taller_reserva_codigos: {
        Row: {
          bloqueado: boolean
          codigo_hash: string
          created_at: string
          edicion_id: string
          expira_en: string
          id: string
          intentos: number
          ip_hash: string
          reenvios: number
          token_expira_en: string | null
          token_hash: string | null
          token_usado_en: string | null
          ultimo_envio_en: string
          usado_en: string | null
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          bloqueado?: boolean
          codigo_hash: string
          created_at?: string
          edicion_id: string
          expira_en?: string
          id?: string
          intentos?: number
          ip_hash: string
          reenvios?: number
          token_expira_en?: string | null
          token_hash?: string | null
          token_usado_en?: string | null
          ultimo_envio_en?: string
          usado_en?: string | null
          usuario_id: string
        }
        Update: {
          bloqueado?: boolean
          codigo_hash?: string
          created_at?: string
          edicion_id?: string
          expira_en?: string
          id?: string
          intentos?: number
          ip_hash?: string
          reenvios?: number
          token_expira_en?: string | null
          token_hash?: string | null
          token_usado_en?: string | null
          ultimo_envio_en?: string
          usado_en?: string | null
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "taller_reserva_codigos_edicion_id_fkey"
            columns: ["edicion_id"]
            isOneToOne: false
            referencedRelation: "taller_ediciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_reserva_codigos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_reserva_codigos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_reserva_codigos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_reserva_codigos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_reserva_codigos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      taller_sesiones: {
        Row: {
          created_at: string
          estado: string
          fecha_programada: string
          fecha_realizada: string | null
          grupo_id: string
          id: string
          meeting_time_applies_to: string | null
          meeting_time_override: string | null
          numero: number
          plantilla_clase_id: string | null
          tema: string | null
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          estado?: string
          fecha_programada: string
          fecha_realizada?: string | null
          grupo_id: string
          id?: string
          meeting_time_applies_to?: string | null
          meeting_time_override?: string | null
          numero: number
          plantilla_clase_id?: string | null
          tema?: string | null
          updated_at?: string
          version?: number
        }
        Update: {
          created_at?: string
          estado?: string
          fecha_programada?: string
          fecha_realizada?: string | null
          grupo_id?: string
          id?: string
          meeting_time_applies_to?: string | null
          meeting_time_override?: string | null
          numero?: number
          plantilla_clase_id?: string | null
          tema?: string | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "taller_sesiones_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "taller_grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_sesiones_plantilla_clase_id_fkey"
            columns: ["plantilla_clase_id"]
            isOneToOne: false
            referencedRelation: "taller_plantilla_clases"
            referencedColumns: ["id"]
          },
        ]
      }
      taller_solicitudes_retiro: {
        Row: {
          created_at: string
          estado: string
          grupo_asignacion_id: string | null
          id: string
          inscripcion_id: string | null
          motivo: string
          solicitante_persona_id: string
          tipo: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          estado: string
          grupo_asignacion_id?: string | null
          id?: string
          inscripcion_id?: string | null
          motivo: string
          solicitante_persona_id: string
          tipo: string
          updated_at?: string
          version?: number
        }
        Update: {
          created_at?: string
          estado?: string
          grupo_asignacion_id?: string | null
          id?: string
          inscripcion_id?: string | null
          motivo?: string
          solicitante_persona_id?: string
          tipo?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "taller_solicitudes_retiro_grupo_asignacion_id_fkey"
            columns: ["grupo_asignacion_id"]
            isOneToOne: false
            referencedRelation: "taller_grupo_asignaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_solicitudes_retiro_inscripcion_id_fkey"
            columns: ["inscripcion_id"]
            isOneToOne: false
            referencedRelation: "taller_inscripciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_solicitudes_retiro_solicitante_persona_id_fkey"
            columns: ["solicitante_persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taller_solicitudes_retiro_solicitante_persona_id_fkey"
            columns: ["solicitante_persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "taller_solicitudes_retiro_solicitante_persona_id_fkey"
            columns: ["solicitante_persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "taller_solicitudes_retiro_solicitante_persona_id_fkey"
            columns: ["solicitante_persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "taller_solicitudes_retiro_solicitante_persona_id_fkey"
            columns: ["solicitante_persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      talleres: {
        Row: {
          ancla_ediciones: string | null
          avisos_config: NonNullable<Json>
          cadencia_dias: number
          cierre_inscripcion_offset_dias: number
          clases_minimas_para_completar: number | null
          created_at: string
          created_by_persona_id: string | null
          descripcion: string | null
          dream_team_equipo_id: string | null
          duracion_minutos: number | null
          estado: string
          genero_requerido: Database["public"]["Enums"]["enum_genero"] | null
          id: string
          inscripcion_automatica: boolean
          intervalo_ediciones_dias: number | null
          minimo_inscritos: number | null
          modalidad_default: string
          momento_envio_acceso: string
          nombre: string
          permite_recuperar_clases: boolean
          publico: boolean
          regimen: string
          slug: string
          tipo: string
          updated_at: string
          version: number
          vinculo: string | null
        }
        ComputedFields: never
        Insert: {
          ancla_ediciones?: string | null
          avisos_config?: NonNullable<Json>
          cadencia_dias?: number
          cierre_inscripcion_offset_dias?: number
          clases_minimas_para_completar?: number | null
          created_at?: string
          created_by_persona_id?: string | null
          descripcion?: string | null
          dream_team_equipo_id?: string | null
          duracion_minutos?: number | null
          estado?: string
          genero_requerido?: Database["public"]["Enums"]["enum_genero"] | null
          id?: string
          inscripcion_automatica?: boolean
          intervalo_ediciones_dias?: number | null
          minimo_inscritos?: number | null
          modalidad_default?: string
          momento_envio_acceso?: string
          nombre: string
          permite_recuperar_clases?: boolean
          publico?: boolean
          regimen?: string
          slug: string
          tipo?: string
          updated_at?: string
          version?: number
          vinculo?: string | null
        }
        Update: {
          ancla_ediciones?: string | null
          avisos_config?: NonNullable<Json>
          cadencia_dias?: number
          cierre_inscripcion_offset_dias?: number
          clases_minimas_para_completar?: number | null
          created_at?: string
          created_by_persona_id?: string | null
          descripcion?: string | null
          dream_team_equipo_id?: string | null
          duracion_minutos?: number | null
          estado?: string
          genero_requerido?: Database["public"]["Enums"]["enum_genero"] | null
          id?: string
          inscripcion_automatica?: boolean
          intervalo_ediciones_dias?: number | null
          minimo_inscritos?: number | null
          modalidad_default?: string
          momento_envio_acceso?: string
          nombre?: string
          permite_recuperar_clases?: boolean
          publico?: boolean
          regimen?: string
          slug?: string
          tipo?: string
          updated_at?: string
          version?: number
          vinculo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talleres_created_by_persona_id_fkey"
            columns: ["created_by_persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talleres_created_by_persona_id_fkey"
            columns: ["created_by_persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "talleres_created_by_persona_id_fkey"
            columns: ["created_by_persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "talleres_created_by_persona_id_fkey"
            columns: ["created_by_persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "talleres_created_by_persona_id_fkey"
            columns: ["created_by_persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "talleres_dream_team_equipo_id_fkey"
            columns: ["dream_team_equipo_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
        ]
      }
      talleres_crecimiento_cohortes: {
        Row: {
          created_at: string
          dream_team_equipo_id: string
          edicion: string
          ended_at: string | null
          id: string
          started_at: string | null
          taller_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dream_team_equipo_id: string
          edicion: string
          ended_at?: string | null
          id?: string
          started_at?: string | null
          taller_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          created_at?: string
          dream_team_equipo_id?: string
          edicion?: string
          ended_at?: string | null
          id?: string
          started_at?: string | null
          taller_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "talleres_crecimiento_cohortes_dream_team_equipo_id_fkey"
            columns: ["dream_team_equipo_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talleres_crecimiento_cohortes_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "taller_ediciones"
            referencedColumns: ["id"]
          },
        ]
      }
      talleres_role_capability_map: {
        Row: {
          capability_key: string
          rol: string
          scope_type: string
        }
        ComputedFields: never
        Insert: {
          capability_key: string
          rol: string
          scope_type: string
        }
        Update: {
          capability_key?: string
          rol?: string
          scope_type?: string
        }
        Relationships: []
      }
      talleres_temporada_talleres: {
        Row: {
          created_at: string
          id: string
          taller_id: string
          temporada_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          taller_id: string
          temporada_id: string
        }
        Update: {
          created_at?: string
          id?: string
          taller_id?: string
          temporada_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "talleres_temporada_talleres_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talleres_temporada_talleres_temporada_id_fkey"
            columns: ["temporada_id"]
            isOneToOne: false
            referencedRelation: "talleres_temporadas"
            referencedColumns: ["id"]
          },
        ]
      }
      talleres_temporadas: {
        Row: {
          created_at: string
          created_by_persona_id: string | null
          descripcion: string | null
          dream_team_equipo_id: string
          estado: string
          fecha_apertura: string
          fecha_cierre: string
          id: string
          nombre: string
          slug: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by_persona_id?: string | null
          descripcion?: string | null
          dream_team_equipo_id: string
          estado?: string
          fecha_apertura: string
          fecha_cierre: string
          id?: string
          nombre: string
          slug: string
          updated_at?: string
          version?: number
        }
        Update: {
          created_at?: string
          created_by_persona_id?: string | null
          descripcion?: string | null
          dream_team_equipo_id?: string
          estado?: string
          fecha_apertura?: string
          fecha_cierre?: string
          id?: string
          nombre?: string
          slug?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "talleres_temporadas_dream_team_equipo_id_fkey"
            columns: ["dream_team_equipo_id"]
            isOneToOne: false
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
        ]
      }
      temporadas: {
        Row: {
          activa: boolean
          estado: string
          fecha_fin: string
          fecha_inicio: string
          id: string
          nombre: string
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          estado?: string
          fecha_fin: string
          fecha_inicio: string
          id?: string
          nombre: string
        }
        Update: {
          activa?: boolean
          estado?: string
          fecha_fin?: string
          fecha_inicio?: string
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      tipos_grupo: {
        Row: {
          activo: boolean
          actualizado_en: string
          campus_id: string | null
          color_hex: string | null
          creado_en: string
          descripcion: string | null
          es_confidencial: boolean
          icono: string | null
          id: string
          nombre: string
          requiere_aprobacion_ingreso: boolean
          requiere_ruta_previa: boolean
          slug: string
          usa_casa_anfitriona: boolean
          usa_grupos_matrimonio: boolean
          usa_temporadas: boolean
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          actualizado_en?: string
          campus_id?: string | null
          color_hex?: string | null
          creado_en?: string
          descripcion?: string | null
          es_confidencial?: boolean
          icono?: string | null
          id?: string
          nombre: string
          requiere_aprobacion_ingreso?: boolean
          requiere_ruta_previa?: boolean
          slug: string
          usa_casa_anfitriona?: boolean
          usa_grupos_matrimonio?: boolean
          usa_temporadas?: boolean
        }
        Update: {
          activo?: boolean
          actualizado_en?: string
          campus_id?: string | null
          color_hex?: string | null
          creado_en?: string
          descripcion?: string | null
          es_confidencial?: boolean
          icono?: string | null
          id?: string
          nombre?: string
          requiere_aprobacion_ingreso?: boolean
          requiere_ruta_previa?: boolean
          slug?: string
          usa_casa_anfitriona?: boolean
          usa_grupos_matrimonio?: boolean
          usa_temporadas?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "tipos_grupo_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
        ]
      }
      uno_a_uno: {
        Row: {
          actualizado_en: string
          cancelado_en: string | null
          celebracion: string | null
          creado_en: string
          creado_por: string | null
          estado: string
          fecha_hora: string
          id: string
          lugar: string | null
          motivo_cancelacion: string | null
          nota_privada: string | null
          por_linea_pastor: boolean
          realizado_en: string | null
          recordatorio_enviado_en: string | null
          resumen: string | null
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          cancelado_en?: string | null
          celebracion?: string | null
          creado_en?: string
          creado_por?: string | null
          estado?: string
          fecha_hora: string
          id?: string
          lugar?: string | null
          motivo_cancelacion?: string | null
          nota_privada?: string | null
          por_linea_pastor?: boolean
          realizado_en?: string | null
          recordatorio_enviado_en?: string | null
          resumen?: string | null
        }
        Update: {
          actualizado_en?: string
          cancelado_en?: string | null
          celebracion?: string | null
          creado_en?: string
          creado_por?: string | null
          estado?: string
          fecha_hora?: string
          id?: string
          lugar?: string | null
          motivo_cancelacion?: string | null
          nota_privada?: string | null
          por_linea_pastor?: boolean
          realizado_en?: string | null
          recordatorio_enviado_en?: string | null
          resumen?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "uno_a_uno_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uno_a_uno_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "uno_a_uno_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      uno_a_uno_acuerdos: {
        Row: {
          creado_en: string
          creado_por: string | null
          cumplido_en: string | null
          cumplido_por: string | null
          descartado_en: string | null
          descartado_por: string | null
          editado_en: string | null
          editado_por: string | null
          estado: string
          fecha_limite: string | null
          id: string
          motivo_descarte: string | null
          orden: number
          reabierto_en: string | null
          reabierto_por: string | null
          responsables: string[]
          texto: string
          uno_a_uno_id: string
        }
        ComputedFields: never
        Insert: {
          creado_en?: string
          creado_por?: string | null
          cumplido_en?: string | null
          cumplido_por?: string | null
          descartado_en?: string | null
          descartado_por?: string | null
          editado_en?: string | null
          editado_por?: string | null
          estado?: string
          fecha_limite?: string | null
          id?: string
          motivo_descarte?: string | null
          orden: number
          reabierto_en?: string | null
          reabierto_por?: string | null
          responsables?: string[]
          texto: string
          uno_a_uno_id: string
        }
        Update: {
          creado_en?: string
          creado_por?: string | null
          cumplido_en?: string | null
          cumplido_por?: string | null
          descartado_en?: string | null
          descartado_por?: string | null
          editado_en?: string | null
          editado_por?: string | null
          estado?: string
          fecha_limite?: string | null
          id?: string
          motivo_descarte?: string | null
          orden?: number
          reabierto_en?: string | null
          reabierto_por?: string | null
          responsables?: string[]
          texto?: string
          uno_a_uno_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "uno_a_uno_acuerdos_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_cumplido_por_fkey"
            columns: ["cumplido_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_cumplido_por_fkey"
            columns: ["cumplido_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_cumplido_por_fkey"
            columns: ["cumplido_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_cumplido_por_fkey"
            columns: ["cumplido_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_cumplido_por_fkey"
            columns: ["cumplido_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_descartado_por_fkey"
            columns: ["descartado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_descartado_por_fkey"
            columns: ["descartado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_descartado_por_fkey"
            columns: ["descartado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_descartado_por_fkey"
            columns: ["descartado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_descartado_por_fkey"
            columns: ["descartado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_editado_por_fkey"
            columns: ["editado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_editado_por_fkey"
            columns: ["editado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_editado_por_fkey"
            columns: ["editado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_editado_por_fkey"
            columns: ["editado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_editado_por_fkey"
            columns: ["editado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_reabierto_por_fkey"
            columns: ["reabierto_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_reabierto_por_fkey"
            columns: ["reabierto_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_reabierto_por_fkey"
            columns: ["reabierto_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_reabierto_por_fkey"
            columns: ["reabierto_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_reabierto_por_fkey"
            columns: ["reabierto_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "uno_a_uno_acuerdos_uno_a_uno_id_fkey"
            columns: ["uno_a_uno_id"]
            isOneToOne: false
            referencedRelation: "uno_a_uno"
            referencedColumns: ["id"]
          },
        ]
      }
      uno_a_uno_config: {
        Row: {
          dias_esperados: number
          id: boolean
        }
        ComputedFields: never
        Insert: {
          dias_esperados?: number
          id?: boolean
        }
        Update: {
          dias_esperados?: number
          id?: boolean
        }
        Relationships: []
      }
      uno_a_uno_config_direccion: {
        Row: {
          dias_esperados: number
          direccion_id: string
        }
        ComputedFields: never
        Insert: {
          dias_esperados: number
          direccion_id: string
        }
        Update: {
          dias_esperados?: number
          direccion_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "uno_a_uno_config_direccion_direccion_id_fkey"
            columns: ["direccion_id"]
            isOneToOne: true
            referencedRelation: "dream_team_equipos"
            referencedColumns: ["id"]
          },
        ]
      }
      uno_a_uno_linea_pastor: {
        Row: {
          incluido: boolean
          pastor_id: string
          persona_id: string
        }
        ComputedFields: never
        Insert: {
          incluido: boolean
          pastor_id: string
          persona_id: string
        }
        Update: {
          incluido?: boolean
          pastor_id?: string
          persona_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "uno_a_uno_linea_pastor_pastor_id_fkey"
            columns: ["pastor_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uno_a_uno_linea_pastor_pastor_id_fkey"
            columns: ["pastor_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_linea_pastor_pastor_id_fkey"
            columns: ["pastor_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_linea_pastor_pastor_id_fkey"
            columns: ["pastor_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "uno_a_uno_linea_pastor_pastor_id_fkey"
            columns: ["pastor_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "uno_a_uno_linea_pastor_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uno_a_uno_linea_pastor_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_linea_pastor_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_linea_pastor_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "uno_a_uno_linea_pastor_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      uno_a_uno_personas: {
        Row: {
          lado: string
          uno_a_uno_id: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          lado: string
          uno_a_uno_id: string
          usuario_id: string
        }
        Update: {
          lado?: string
          uno_a_uno_id?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "uno_a_uno_personas_uno_a_uno_id_fkey"
            columns: ["uno_a_uno_id"]
            isOneToOne: false
            referencedRelation: "uno_a_uno"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uno_a_uno_personas_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uno_a_uno_personas_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_personas_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_personas_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "uno_a_uno_personas_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      uno_a_uno_recordatorios: {
        Row: {
          creado_en: string
          disponible_en: string
          email: string
          enviado_en: string | null
          error: string | null
          estado: string
          fecha_hora: string
          id: string
          intentos: number
          uno_a_uno_id: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          creado_en?: string
          disponible_en?: string
          email: string
          enviado_en?: string | null
          error?: string | null
          estado?: string
          fecha_hora: string
          id?: string
          intentos?: number
          uno_a_uno_id: string
          usuario_id: string
        }
        Update: {
          creado_en?: string
          disponible_en?: string
          email?: string
          enviado_en?: string | null
          error?: string | null
          estado?: string
          fecha_hora?: string
          id?: string
          intentos?: number
          uno_a_uno_id?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "uno_a_uno_recordatorios_uno_a_uno_id_fkey"
            columns: ["uno_a_uno_id"]
            isOneToOne: false
            referencedRelation: "uno_a_uno"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uno_a_uno_recordatorios_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uno_a_uno_recordatorios_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_recordatorios_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "uno_a_uno_recordatorios_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "uno_a_uno_recordatorios_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      usuario_campus: {
        Row: {
          campus_id: string
          created_at: string
          es_campus_principal: boolean
          id: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          campus_id: string
          created_at?: string
          es_campus_principal?: boolean
          id?: string
          usuario_id: string
        }
        Update: {
          campus_id?: string
          created_at?: string
          es_campus_principal?: boolean
          id?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "usuario_campus_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usuario_campus_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usuario_campus_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "usuario_campus_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "usuario_campus_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "usuario_campus_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      usuario_roles: {
        Row: {
          id: string
          rol_id: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          rol_id: string
          usuario_id: string
        }
        Update: {
          id?: string
          rol_id?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_usuario_roles_rol_id"
            columns: ["rol_id"]
            isOneToOne: false
            referencedRelation: "roles_sistema"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_usuario_roles_usuario_id"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_usuario_roles_usuario_id"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "fk_usuario_roles_usuario_id"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "fk_usuario_roles_usuario_id"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "fk_usuario_roles_usuario_id"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "usuario_roles_rol_id_fkey"
            columns: ["rol_id"]
            isOneToOne: false
            referencedRelation: "roles_sistema"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usuario_roles_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usuario_roles_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "usuario_roles_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "usuario_roles_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "usuario_roles_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      usuario_roles_respaldo_20261208: {
        Row: {
          accion: string
          motivo: string
          registrado_en: string
          rol: string
          rol_id: string
          usuario_id: string
          usuario_rol_id: string
        }
        ComputedFields: never
        Insert: {
          accion: string
          motivo: string
          registrado_en?: string
          rol: string
          rol_id: string
          usuario_id: string
          usuario_rol_id: string
        }
        Update: {
          accion?: string
          motivo?: string
          registrado_en?: string
          rol?: string
          rol_id?: string
          usuario_id?: string
          usuario_rol_id?: string
        }
        Relationships: []
      }
      usuarios: {
        Row: {
          apellido: string
          auth_id: string | null
          bautizado: boolean | null
          cedula: string | null
          creado_por: string | null
          direccion_id: string | null
          email: string | null
          estado_civil: Database["public"]["Enums"]["enum_estado_civil"]
          familia_id: string | null
          fecha_bautizo: string | null
          fecha_nacimiento: string | null
          fecha_registro: string
          foto_perfil_url: string | null
          genero: Database["public"]["Enums"]["enum_genero"]
          id: string
          nombre: string
          ocupacion_id: string | null
          profesion_id: string | null
          redes_sociales: string | null
          respuesta_hijos: string | null
          respuesta_hijos_at: string | null
          talla_franela: string | null
          telefono: string | null
        }
        ComputedFields: never
        Insert: {
          apellido: string
          auth_id?: string | null
          bautizado?: boolean | null
          cedula?: string | null
          creado_por?: string | null
          direccion_id?: string | null
          email?: string | null
          estado_civil: Database["public"]["Enums"]["enum_estado_civil"]
          familia_id?: string | null
          fecha_bautizo?: string | null
          fecha_nacimiento?: string | null
          fecha_registro?: string
          foto_perfil_url?: string | null
          genero: Database["public"]["Enums"]["enum_genero"]
          id?: string
          nombre: string
          ocupacion_id?: string | null
          profesion_id?: string | null
          redes_sociales?: string | null
          respuesta_hijos?: string | null
          respuesta_hijos_at?: string | null
          talla_franela?: string | null
          telefono?: string | null
        }
        Update: {
          apellido?: string
          auth_id?: string | null
          bautizado?: boolean | null
          cedula?: string | null
          creado_por?: string | null
          direccion_id?: string | null
          email?: string | null
          estado_civil?: Database["public"]["Enums"]["enum_estado_civil"]
          familia_id?: string | null
          fecha_bautizo?: string | null
          fecha_nacimiento?: string | null
          fecha_registro?: string
          foto_perfil_url?: string | null
          genero?: Database["public"]["Enums"]["enum_genero"]
          id?: string
          nombre?: string
          ocupacion_id?: string | null
          profesion_id?: string | null
          redes_sociales?: string | null
          respuesta_hijos?: string | null
          respuesta_hijos_at?: string | null
          talla_franela?: string | null
          telefono?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_direccion_id"
            columns: ["direccion_id"]
            isOneToOne: false
            referencedRelation: "direcciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_familia_id"
            columns: ["familia_id"]
            isOneToOne: false
            referencedRelation: "familias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_ocupacion_id"
            columns: ["ocupacion_id"]
            isOneToOne: false
            referencedRelation: "ocupaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_profesion_id"
            columns: ["profesion_id"]
            isOneToOne: false
            referencedRelation: "profesiones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usuarios_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usuarios_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "usuarios_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "usuarios_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "usuarios_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "usuarios_direccion_id_fkey"
            columns: ["direccion_id"]
            isOneToOne: false
            referencedRelation: "direcciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usuarios_familia_id_fkey"
            columns: ["familia_id"]
            isOneToOne: false
            referencedRelation: "familias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usuarios_ocupacion_id_fkey"
            columns: ["ocupacion_id"]
            isOneToOne: false
            referencedRelation: "ocupaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usuarios_profesion_id_fkey"
            columns: ["profesion_id"]
            isOneToOne: false
            referencedRelation: "profesiones"
            referencedColumns: ["id"]
          },
        ]
      }
      usuarios_cedula_normalizacion: {
        Row: {
          antes: string | null
          despues: string
          id: string
          normalizado_en: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          antes?: string | null
          despues: string
          id?: string
          normalizado_en?: string
          usuario_id: string
        }
        Update: {
          antes?: string | null
          despues?: string
          id?: string
          normalizado_en?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "usuarios_cedula_normalizacion_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usuarios_cedula_normalizacion_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "usuarios_cedula_normalizacion_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "usuarios_cedula_normalizacion_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "usuarios_cedula_normalizacion_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      usuarios_telefono_normalizacion: {
        Row: {
          antes: string | null
          despues: string
          id: string
          normalizado_en: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          antes?: string | null
          despues: string
          id?: string
          normalizado_en?: string
          usuario_id: string
        }
        Update: {
          antes?: string | null
          despues?: string
          id?: string
          normalizado_en?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "usuarios_telefono_normalizacion_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usuarios_telefono_normalizacion_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "usuarios_telefono_normalizacion_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "usuarios_telefono_normalizacion_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "usuarios_telefono_normalizacion_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      vinculos_pendientes: {
        Row: {
          auth_user_id: string
          creado_en: string
          estado: string
          ficha_id: string
          id: string
          resuelto_en: string | null
          resuelto_por: string | null
        }
        ComputedFields: never
        Insert: {
          auth_user_id: string
          creado_en?: string
          estado?: string
          ficha_id: string
          id?: string
          resuelto_en?: string | null
          resuelto_por?: string | null
        }
        Update: {
          auth_user_id?: string
          creado_en?: string
          estado?: string
          ficha_id?: string
          id?: string
          resuelto_en?: string | null
          resuelto_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vinculos_pendientes_ficha_id_fkey"
            columns: ["ficha_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vinculos_pendientes_ficha_id_fkey"
            columns: ["ficha_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "vinculos_pendientes_ficha_id_fkey"
            columns: ["ficha_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "vinculos_pendientes_ficha_id_fkey"
            columns: ["ficha_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "vinculos_pendientes_ficha_id_fkey"
            columns: ["ficha_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
          {
            foreignKeyName: "vinculos_pendientes_resuelto_por_fkey"
            columns: ["resuelto_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vinculos_pendientes_resuelto_por_fkey"
            columns: ["resuelto_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "vinculos_pendientes_resuelto_por_fkey"
            columns: ["resuelto_por"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "vinculos_pendientes_resuelto_por_fkey"
            columns: ["resuelto_por"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "vinculos_pendientes_resuelto_por_fkey"
            columns: ["resuelto_por"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
    }
    Views: {
      v_casas_anfitrionas_disponibles: {
        Row: {
          anfitrion_foto: string | null
          anfitrion_id: string | null
          anfitrion_nombre: string | null
          barrio: string | null
          calle: string | null
          capacidad_maxima: number | null
          co_anfitrion_foto: string | null
          co_anfitrion_id: string | null
          co_anfitrion_nombre: string | null
          disponibilidad: Json | null
          fotos_urls: string[] | null
          grupos_usando: number | null
          id: string | null
          latitud: number | null
          longitud: number | null
          nombre_lugar: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_directores_etapa_segmento: {
        Row: {
          apellido: string | null
          ciudades: string[] | null
          director_etapa_segmento_lider_id: string | null
          nombre: string | null
          segmento_id: string | null
          usuario_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "segmento_lideres_segmento_id_fkey"
            columns: ["segmento_id"]
            isOneToOne: false
            referencedRelation: "segmentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "segmento_lideres_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "segmento_lideres_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "segmento_lideres_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "segmento_lideres_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "segmento_lideres_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      v_grupos_supervisiones: {
        Row: {
          created_at: string | null
          director_etapa_id: string | null
          director_etapa_usuario_id: string | null
          estado_aprobacion: string | null
          grupo_id: string | null
          lider_usuario_id: string | null
          segmento_id: string | null
          temporada_id: string | null
          total_miembros: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "director_etapa_grupos_director_etapa_id_fkey"
            columns: ["director_etapa_id"]
            isOneToOne: false
            referencedRelation: "segmento_lideres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "director_etapa_grupos_director_etapa_id_fkey"
            columns: ["director_etapa_id"]
            isOneToOne: false
            referencedRelation: "v_directores_etapa_segmento"
            referencedColumns: ["director_etapa_segmento_lider_id"]
          },
          {
            foreignKeyName: "grupos_segmento_id_fkey"
            columns: ["segmento_id"]
            isOneToOne: false
            referencedRelation: "segmentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupos_temporada_id_fkey"
            columns: ["temporada_id"]
            isOneToOne: false
            referencedRelation: "temporadas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "segmento_lideres_usuario_id_fkey"
            columns: ["director_etapa_usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "segmento_lideres_usuario_id_fkey"
            columns: ["director_etapa_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "segmento_lideres_usuario_id_fkey"
            columns: ["director_etapa_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "segmento_lideres_usuario_id_fkey"
            columns: ["director_etapa_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "segmento_lideres_usuario_id_fkey"
            columns: ["director_etapa_usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      v_historial_miembro: {
        Row: {
          creado_en: string | null
          grupo_destino: string | null
          grupo_origen: string | null
          id: string | null
          motivo: string | null
          realizado_por_apellido: string | null
          realizado_por_nombre: string | null
          rol_anterior: string | null
          rol_nuevo: string | null
          temporada: string | null
          tipo_movimiento: string | null
          usuario_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "historial_movimientos_grupo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "historial_movimientos_grupo_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      v_lideres_con_pareja: {
        Row: {
          apellido: string | null
          estado_civil: Database["public"]["Enums"]["enum_estado_civil"] | null
          fecha_asignacion: string | null
          foto_perfil_url: string | null
          grupo_id: string | null
          nombre: string | null
          pareja_apellido: string | null
          pareja_en_grupo: boolean | null
          pareja_id: string | null
          pareja_nombre: string | null
          rol: Database["public"]["Enums"]["enum_rol_grupo"] | null
          usuario_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "grupo_miembros_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupo_miembros_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "v_grupos_supervisiones"
            referencedColumns: ["grupo_id"]
          },
          {
            foreignKeyName: "grupo_miembros_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "v_mapa_grupos_vida"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupo_miembros_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupo_miembros_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "grupo_miembros_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "grupo_miembros_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "grupo_miembros_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      v_mapa_grupos_vida: {
        Row: {
          anfitrion_nombre: string | null
          capacidad_maxima: number | null
          co_anfitrion_nombre: string | null
          dia_reunion: Database["public"]["Enums"]["enum_dia_semana"] | null
          direccion: string | null
          estado_ciclo: string | null
          hora_reunion: string | null
          id: string | null
          latitud: number | null
          lideres: Json | null
          longitud: number | null
          lugar_reunion: string | null
          nombre: string | null
          segmento: string | null
          temporada: string | null
          total_miembros: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_salud_miembros_grupo: {
        Row: {
          grupo_id: string | null
          nivel_riesgo: string | null
          nombre_completo: string | null
          pct_asistencia: number | null
          rol: Database["public"]["Enums"]["enum_rol_grupo"] | null
          semanas_ausente: number | null
          total_ausencias: number | null
          total_eventos: number | null
          total_presencias: number | null
          ultima_vez_presente: string | null
          usuario_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "grupo_miembros_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupo_miembros_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "v_grupos_supervisiones"
            referencedColumns: ["grupo_id"]
          },
          {
            foreignKeyName: "grupo_miembros_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "v_mapa_grupos_vida"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupo_miembros_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupo_miembros_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["anfitrion_id"]
          },
          {
            foreignKeyName: "grupo_miembros_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_casas_anfitrionas_disponibles"
            referencedColumns: ["co_anfitrion_id"]
          },
          {
            foreignKeyName: "grupo_miembros_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_lideres_con_pareja"
            referencedColumns: ["pareja_id"]
          },
          {
            foreignKeyName: "grupo_miembros_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "v_solicitudes_pendientes"
            referencedColumns: ["miembro_id"]
          },
        ]
      }
      v_solicitudes_pendientes: {
        Row: {
          creado_en: string | null
          estado: string | null
          expira_en: string | null
          grupo_id: string | null
          grupo_nombre: string | null
          grupo_origen_id: string | null
          grupo_origen_nombre: string | null
          id: string | null
          miembro_apellido: string | null
          miembro_foto: string | null
          miembro_id: string | null
          miembro_nombre: string | null
          motivo: string | null
          rol_solicitado: string | null
          segmento_nombre: string | null
          solicitante_apellido: string | null
          solicitante_nombre: string | null
          temporada_estado: string | null
          temporada_id: string | null
          temporada_nombre: string | null
          tipo: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "solicitudes_grupo_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "v_grupos_supervisiones"
            referencedColumns: ["grupo_id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "v_mapa_grupos_vida"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_grupo_origen_id_fkey"
            columns: ["grupo_origen_id"]
            isOneToOne: false
            referencedRelation: "grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_grupo_origen_id_fkey"
            columns: ["grupo_origen_id"]
            isOneToOne: false
            referencedRelation: "v_grupos_supervisiones"
            referencedColumns: ["grupo_id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_grupo_origen_id_fkey"
            columns: ["grupo_origen_id"]
            isOneToOne: false
            referencedRelation: "v_mapa_grupos_vida"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_grupo_temporada_id_fkey"
            columns: ["temporada_id"]
            isOneToOne: false
            referencedRelation: "temporadas"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _puede_ver_segmento_lider: {
        Args: {
          sl_row: Omit<
            Database["public"]["Tables"]["segmento_lideres"]["Row"],
            Database["public"]["Tables"]["segmento_lideres"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      actualizar_rol_miembro: {
        Args: {
          p_auth_id: string
          p_grupo_id: string
          p_rol: Database["public"]["Enums"]["enum_rol_grupo"]
          p_usuario_id: string
        }
        Returns: Json
      }
      actualizar_usuario_y_direccion: {
        Args: {
          p_apellido: string
          p_barrio: string
          p_calle: string
          p_cedula: string
          p_codigo_postal: string
          p_direccion_id: string
          p_email: string
          p_estado_civil: string
          p_fecha_nacimiento: string
          p_genero: string
          p_latitud: number
          p_longitud: number
          p_nombre: string
          p_ocupacion_id: string
          p_parroquia_id: string
          p_profesion_id: string
          p_referencia: string
          p_telefono: string
          p_user_id: string
        }
        Returns: string
      }
      agregar_miembro_a_grupo: {
        Args: {
          p_auth_id: string
          p_grupo_id: string
          p_rol?: Database["public"]["Enums"]["enum_rol_grupo"]
          p_usuario_id: string
        }
        Returns: Json
      }
      agregar_relacion_familiar_segura: {
        Args: {
          p_auth_id: string
          p_tipo_relacion: Database["public"]["Enums"]["enum_tipo_relacion"]
          p_usuario1_id: string
          p_usuario2_id: string
        }
        Returns: Json
      }
      asignar_casa_anfitriona_a_grupo: {
        Args: { p_auth_id: string; p_casa_id: string; p_grupo_id: string }
        Returns: Json
      }
      asignar_director_etapa_a_ubicacion: {
        Args: {
          p_accion: string
          p_auth_id: string
          p_director_etapa_id: string
          p_segmento_ubicacion_id: string
        }
        Returns: {
          director_etapa_id: string
          id: string
          segmento_ubicacion_id: string
        }[]
      }
      asignar_lider_matrimonio: {
        Args: {
          p_auth_id: string
          p_grupo_id: string
          p_incluir_conyugue?: boolean
          p_lider_id: string
        }
        Returns: Json
      }
      assign_support_ticket: {
        Args: { p_assignee_usuario_id: string; p_ticket_id: string }
        Returns: undefined
      }
      assign_talleres_capabilities_for_role: {
        Args: { p_persona_id: string; p_rol: string; p_taller_id: string }
        Returns: number
      }
      auth_dream_team_alcance_equipos: {
        Args: { p_keys: string[] }
        Returns: string[]
      }
      auth_dream_team_alcance_global: {
        Args: { p_keys: string[] }
        Returns: boolean
      }
      auth_has_dream_team_capability: {
        Args: { p_capability_key: string }
        Returns: boolean
      }
      auth_has_dream_team_capability_in_tree: {
        Args: { p_capability_key: string; p_equipo_id: string }
        Returns: boolean
      }
      auth_has_operating_core_capability: {
        Args: { p_capability: string }
        Returns: boolean
      }
      auth_has_talleres_capability: {
        Args: { p_capability_key: string }
        Returns: boolean
      }
      auth_has_talleres_capability_scoped: {
        Args: { p_capability_key: string; p_equipo_id: string }
        Returns: boolean
      }
      aviso_marcar_leido: { Args: { p_aviso_id: string }; Returns: boolean }
      buscar_usuarios_para_grupo: {
        Args: {
          p_auth_id: string
          p_grupo_id: string
          p_limit?: number
          p_query: string
        }
        Returns: {
          apellido: string
          email: string
          id: string
          nombre: string
          telefono: string
          ya_es_miembro: boolean
        }[]
      }
      buscar_usuarios_para_relacion_familiar: {
        Args: {
          p_auth_id: string
          p_busqueda?: string
          p_limite?: number
          p_usuario_base_id: string
        }
        Returns: {
          apellido: string
          foto_perfil_url: string
          id: string
          nombre: string
          total_count: number
        }[]
      }
      cambiar_rol_usuarios: {
        Args: { p_auth_id: string; p_rol: string; p_usuario_ids: string[] }
        Returns: undefined
      }
      casas_map_actor_can_approve_review: {
        Args: { p_auth_id: string; p_casa_id: string }
        Returns: boolean
      }
      casas_map_auth_matches_actor: {
        Args: { p_auth_id: string }
        Returns: boolean
      }
      casas_map_backfill_approved_location_audit: {
        Args: {
          p_approval_reference?: string
          p_auth_id: string
          p_dry_run?: boolean
        }
        Returns: Json
      }
      casas_map_director_general_can_view_group: {
        Args: { p_grupo_id: string; p_user_id: string }
        Returns: boolean
      }
      casas_map_user_can_view_group: {
        Args: { p_auth_id: string; p_grupo_id: string }
        Returns: boolean
      }
      casas_zona: {
        Args: { p_casa_ids: string[] }
        Returns: {
          barrio: string
          capacidad: number
          id: string
          nombre_lugar: string
        }[]
      }
      claim_operating_core_notification_outbox_batch: {
        Args: { p_limit?: number; p_lock_timeout?: string }
        Returns: {
          attempt_count: number
          available_at: string
          created_at: string
          dispatched_at: string | null
          id: string
          kind: string
          last_error: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          next_retry_at: string | null
          payload: NonNullable<Json>
          sent_at: string | null
          status: Database["public"]["Enums"]["operating_core_notification_outbox_status"]
          subject_id: string | null
          target_address: string
          target_kind: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "operating_core_notification_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_support_event_outbox_batch: {
        Args: { p_limit?: number; p_lock_timeout?: string }
        Returns: {
          attempts: number
          available_at: string
          created_at: string
          event_key: string
          event_type: string
          id: string
          last_error: string | null
          locked_at: string | null
          payload: NonNullable<Json>
          status: string
          ticket_id: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "support_event_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      cohort_belongs_to_talleres_experience: {
        Args: { p_cohorte_id: string }
        Returns: boolean
      }
      consumir_limite_accion: {
        Args: {
          p_accion: string
          p_actor: string
          p_max: number
          p_ventana: string
        }
        Returns: boolean
      }
      contar_solicitudes_pendientes: {
        Args: { p_auth_id: string }
        Returns: number
      }
      conyuge_director_etapa_id: {
        Args: { p_segmento_lider_id: string }
        Returns: string
      }
      copiloto_equipos_dirigidos: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      copiloto_equipos_pendientes: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      copiloto_es_direccion_gdv: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      crear_grupo: {
        Args: {
          p_auth_id: string
          p_campus_id?: string
          p_nombre: string
          p_segmento_id: string
          p_temporada_id: string
        }
        Returns: string
      }
      crear_grupo_con_director: {
        Args: {
          p_director_etapa_segmento_lider_id: string
          p_nombre: string
          p_segmento_id: string
          p_temporada_id: string
        }
        Returns: string
      }
      crear_solicitud_grupo: {
        Args: {
          p_auth_id: string
          p_grupo_id: string
          p_grupo_origen_id?: string
          p_motivo?: string
          p_rol_solicitado?: string
          p_tipo: string
          p_usuario_id: string
        }
        Returns: Json
      }
      create_staff_support_ticket_reply: {
        Args: { p_body: string; p_ticket_id: string }
        Returns: string
      }
      create_staff_support_ticket_reply_with_outbox: {
        Args: { p_body: string; p_ticket_id: string }
        Returns: Json
      }
      create_support_ticket_message_with_outbox: {
        Args: { p_body: string; p_ticket_id: string }
        Returns: Json
      }
      create_support_ticket_with_outbox: {
        Args: {
          p_app_build_version?: string
          p_browser_name?: string
          p_category: string
          p_current_route?: string
          p_description: string
          p_diagnostics_consent?: boolean
          p_os_name?: string
          p_sentry_event_id?: string
          p_subject: string
          p_viewport?: string
        }
        Returns: Json
      }
      create_taller_abstract: {
        Args: {
          p_descripcion: string
          p_equipo_id: string
          p_modalidad_default: string
          p_nombre: string
          p_parent_equipo_id: string
          p_regimen?: string
          p_slug: string
        }
        Returns: Json
      }
      dps_asistencia_escribir: {
        Args: {
          p_actor: string
          p_convocados: boolean[]
          p_estado: string
          p_personas: string[]
          p_plan_id: string
          p_solo_sin_marcar: boolean
        }
        Returns: number
      }
      dps_asistencia_habilitada: {
        Args: { p_equipo_id: string }
        Returns: boolean
      }
      dps_asistencia_marcar: {
        Args: {
          p_estado: string
          p_persona_ids: string[]
          p_plan_id: string
          p_solo_sin_marcar?: boolean
        }
        Returns: Json
      }
      dps_asistencia_marcar_equipo: {
        Args: { p_equipo_id: string; p_estado: string; p_plan_id: string }
        Returns: number
      }
      dps_asistencia_planilla: {
        Args: { p_equipo_id?: string; p_plan_id: string }
        Returns: Json
      }
      dps_asistencia_resincronizar: {
        Args: { p_personas: string[]; p_plan_id: string }
        Returns: undefined
      }
      dps_aviso_json: { Args: { p_aviso_id: string }; Returns: Json }
      dps_aviso_token_confirmar: { Args: { p_token: string }; Returns: Json }
      dps_aviso_token_leer: { Args: { p_token: string }; Returns: Json }
      dps_aviso_token_vista: {
        Args: { p_aviso_id: string; p_estado: string }
        Returns: Json
      }
      dps_aviso_visto: { Args: { p_plan_id: string }; Returns: boolean }
      dps_avisos_asignaciones: {
        Args: { p_plan_ids: string[] }
        Returns: {
          clave: string
          persona_id: string
          plan_id: string
          rol: Json
        }[]
      }
      dps_avisos_correos_encolar: {
        Args: { p_actor: string; p_tocados: Json }
        Returns: Json
      }
      dps_avisos_correos_reclamar: {
        Args: { p_limite?: number; p_tope_diario?: number }
        Returns: {
          datos: Json
          email: string
          id: string
          intentos: number
          nombre: string
          responder_email: string
          responder_nombre: string
          tipo: string
        }[]
      }
      dps_avisos_correos_resultado: {
        Args: { p_error?: string; p_id: string; p_ok: boolean }
        Returns: boolean
      }
      dps_avisos_correos_soltar: { Args: { p_ids: string[] }; Returns: number }
      dps_avisos_diff: {
        Args: { p_plan_ids: string[] }
        Returns: {
          aviso_id: string
          claves: string[]
          estado: string
          persona_id: string
          plan_id: string
          reinicia: boolean
          roles: Json
          tipo: string
        }[]
      }
      dps_avisos_enviar: { Args: { p_plan_ids: string[] }; Returns: Json }
      dps_avisos_estado: { Args: { p_plan_ids: string[] }; Returns: Json }
      dps_avisos_no_puede_encolar: {
        Args: { p_aviso_id: string }
        Returns: boolean
      }
      dps_avisos_pendientes: { Args: { p_plan_ids: string[] }; Returns: Json }
      dps_avisos_preparar: { Args: { p_plan_ids: string[] }; Returns: string[] }
      dps_avisos_tokens_registrar: { Args: { p_tokens: Json }; Returns: number }
      dps_buscar_personas: {
        Args: { p_limite?: number; p_texto: string }
        Returns: {
          apellido: string
          id: string
          iniciales: string
          nombre: string
        }[]
      }
      dps_candidatos_puesto: {
        Args: { p_busqueda?: string; p_plan_id: string; p_puesto_id: string }
        Returns: {
          apellido: string
          en_este_puesto: boolean
          equipo: string
          equipo_id: string
          iniciales: string
          nombre: string
          persona_id: string
          puestos_del_dia: Json
          rol: string
          servicio_id: string
          ya_convocado_en_plan: boolean
        }[]
      }
      dps_config_guardar: {
        Args: { p_horarios: Json; p_llegada: string }
        Returns: Json
      }
      dps_config_leer: { Args: Record<PropertyKey, never>; Returns: Json }
      dps_convocar: {
        Args: { p_plan_id: string; p_puesto_id: string; p_servicio_id: string }
        Returns: string
      }
      dps_copiar_plan: {
        Args: {
          p_destino_id: string
          p_origen_id: string
          p_reemplazar?: boolean
        }
        Returns: Json
      }
      dps_correo_valido: { Args: { p_email: string }; Returns: string }
      dps_desconvocar: {
        Args: { p_persona_id: string; p_plan_id: string; p_puesto_id: string }
        Returns: boolean
      }
      dps_directores_deseados: {
        Args: Record<PropertyKey, never>
        Returns: {
          persona_id: string
          puesto_id: string
          servicio_id: string
        }[]
      }
      dps_directores_direcciones: {
        Args: Record<PropertyKey, never>
        Returns: {
          direccion_equipo_id: string
          nombre: string
          orden: number
        }[]
      }
      dps_directores_puestos_sincronizar: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      dps_directores_retirar_sembrados: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      dps_directores_sincronizar: {
        Args: { p_plan_id: string }
        Returns: undefined
      }
      dps_en_subarbol: {
        Args: { p_ancestro: string; p_equipo_id: string }
        Returns: boolean
      }
      dps_equipo_cantantes: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      dps_equipo_produccion_creativa: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      dps_equipo_productores: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      dps_equipo_valido: { Args: { p_equipo_id: string }; Returns: boolean }
      dps_equipos: {
        Args: Record<PropertyKey, never>
        Returns: {
          equipo_id: string
          label: string
          parent_equipo_id: string
          profundidad: number
          ruta: string
        }[]
      }
      dps_equipos_asistibles: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      dps_equipos_para_puesto: {
        Args: { p_equipo_id: string }
        Returns: string[]
      }
      dps_es_configurador: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      dps_evento_crear: {
        Args: {
          p_desde: string
          p_hasta?: string
          p_tipo: string
          p_titulo: string
        }
        Returns: Json
      }
      dps_exigir_configurador: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      dps_exigir_planificador: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      dps_fecha_bloqueada_agregar: {
        Args: { p_desde: string; p_hasta: string; p_nota?: string }
        Returns: Json
      }
      dps_fecha_bloqueada_json: { Args: { p_id: string }; Returns: Json }
      dps_fecha_bloqueada_quitar: { Args: { p_id: string }; Returns: boolean }
      dps_historial_persona: {
        Args: { p_desde: string; p_hasta: string; p_persona_id: string }
        Returns: Json
      }
      dps_horarios_normalizar: { Args: { p_horarios: Json }; Returns: Json }
      dps_iniciales: {
        Args: { p_apellido: string; p_nombre: string }
        Returns: string
      }
      dps_lista_agregar: {
        Args: { p_lista: string; p_persona_id: string }
        Returns: Json
      }
      dps_lista_equipo: { Args: { p_lista: string }; Returns: string }
      dps_lista_leer: { Args: { p_lista: string }; Returns: Json }
      dps_lista_puede_editar: { Args: { p_lista: string }; Returns: boolean }
      dps_lista_quitar: {
        Args: { p_lista: string; p_persona_id: string }
        Returns: Json
      }
      dps_lista_tiene: {
        Args: { p_lista: string; p_persona_id: string }
        Returns: boolean
      }
      dps_mi_servicio: { Args: { p_plan_id: string }; Returns: Json }
      dps_mis_fechas_bloqueadas: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      dps_mis_servicios: { Args: Record<PropertyKey, never>; Returns: Json }
      dps_orden_agregar: {
        Args: {
          p_duracion_seg: number
          p_fase?: string
          p_plan_id: string
          p_posicion?: number
          p_tipo: string
          p_titulo: string
        }
        Returns: Json
      }
      dps_orden_copiar: {
        Args: {
          p_destino_id: string
          p_origen_id: string
          p_reemplazar?: boolean
        }
        Returns: number
      }
      dps_orden_eliminar: { Args: { p_item_id: string }; Returns: boolean }
      dps_orden_item_guardar: {
        Args: {
          p_duracion_seg: number
          p_fase: string
          p_item_id: string
          p_notas: string
          p_responsable: string
          p_titulo: string
        }
        Returns: Json
      }
      dps_orden_item_json: { Args: { p_item_id: string }; Returns: Json }
      dps_orden_leer: { Args: { p_plan_id: string }; Returns: Json }
      dps_orden_mover: {
        Args: { p_item_id: string; p_posicion: number }
        Returns: number
      }
      dps_orden_plantilla: { Args: { p_plan_id: string }; Returns: Json }
      dps_pasan_asistencia_guardar: {
        Args: { p_equipo_id: string; p_habilitado: boolean }
        Returns: undefined
      }
      dps_persona_json: {
        Args: { p_persona_id: string; p_texto: string }
        Returns: Json
      }
      dps_personas_bloqueadas: {
        Args: { p_plan_id: string }
        Returns: {
          nota: string
          persona_id: string
        }[]
      }
      dps_plan_anterior: { Args: { p_plan_id: string }; Returns: string }
      dps_plan_campo: {
        Args: { p_campo: string; p_plan_id: string; p_valor: Json }
        Returns: Json
      }
      dps_plan_crear: {
        Args: { p_fecha: string; p_tipo: string; p_titulo?: string }
        Returns: string
      }
      dps_plan_eliminar: {
        Args: { p_plan_id: string; p_todo_el_evento?: boolean }
        Returns: number
      }
      dps_plan_equipos: { Args: { p_plan_id: string }; Returns: Json }
      dps_plan_horarios_guardar: {
        Args: { p_horarios: Json; p_llegada: string; p_plan_id: string }
        Returns: Json
      }
      dps_plan_json: { Args: { p_plan_id: string }; Returns: Json }
      dps_plan_leer: { Args: { p_plan_id: string }; Returns: Json }
      dps_plan_mover: {
        Args: { p_fecha: string; p_plan_id: string }
        Returns: Json
      }
      dps_planes_rango: {
        Args: { p_desde: string; p_hasta: string }
        Returns: Json
      }
      dps_planificador_agregar: {
        Args: { p_persona_id: string }
        Returns: undefined
      }
      dps_planificador_quitar: {
        Args: { p_persona_id: string }
        Returns: undefined
      }
      dps_puede_pasar_asistencia: {
        Args: { p_equipo_id: string }
        Returns: boolean
      }
      dps_puede_planificar: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      dps_puede_ver: { Args: Record<PropertyKey, never>; Returns: boolean }
      dps_puesto_desactivar: { Args: { p_id: string }; Returns: undefined }
      dps_puesto_guardar: {
        Args: {
          p_cantidad?: number
          p_equipo_id: string
          p_id: string
          p_nombre: string
          p_orden?: number
        }
        Returns: string
      }
      dps_puestos_listar: {
        Args: { p_equipo_id?: string }
        Returns: {
          cantidad: number
          equipo: string
          equipo_id: string
          id: string
          nombre: string
          orden: number
          ruta: string
        }[]
      }
      dps_raiz: { Args: Record<PropertyKey, never>; Returns: string }
      dps_raiz_musica: { Args: Record<PropertyKey, never>; Returns: string }
      dps_recordatorio_destinatarios: {
        Args: { p_fecha: string }
        Returns: {
          aviso_id: string
          email: string
          estado: string
          persona_id: string
          plan_id: string
        }[]
      }
      dps_recordatorio_equipo: { Args: { p_plan_id: string }; Returns: Json }
      dps_recordatorio_guardar: {
        Args: { p_activo: boolean; p_dias: number }
        Returns: Json
      }
      dps_recordatorio_json: { Args: Record<PropertyKey, never>; Returns: Json }
      dps_recordatorio_resumen: { Args: { p_fecha: string }; Returns: Json }
      dps_recordatorios_encolar: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      dps_recordatorios_encolar_fecha: {
        Args: { p_dias: number; p_fecha: string }
        Returns: Json
      }
      dps_responder: {
        Args: { p_motivo?: string; p_plan_id: string; p_respuesta: string }
        Returns: Json
      }
      dps_serie_actualizar: {
        Args: {
          p_color: string
          p_enlace?: string
          p_nombre: string
          p_semanas: number
          p_serie_id: string
          p_sinopsis?: string
        }
        Returns: Json
      }
      dps_serie_crear: {
        Args: {
          p_color: string
          p_enlace?: string
          p_nombre: string
          p_primer_domingo: string
          p_semanas: number
          p_sinopsis?: string
        }
        Returns: Json
      }
      dps_serie_imagen: {
        Args: { p_path: string; p_serie_id: string }
        Returns: undefined
      }
      dps_serie_semanas: {
        Args: {
          p_actor: string
          p_desde: number
          p_hasta: number
          p_serie_id: string
        }
        Returns: Json
      }
      dps_serie_validar: {
        Args: {
          p_color: string
          p_enlace: string
          p_nombre: string
          p_semanas: number
          p_sinopsis: string
        }
        Returns: undefined
      }
      dps_subarbol: { Args: { p_equipo_id: string }; Returns: string[] }
      dream_team_apply_servicio_grants: {
        Args: { p_accion: string; p_grants: Json; p_persona_id: string }
        Returns: number
      }
      dream_team_areas_resumen: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      dream_team_asistencia_candidatos: {
        Args: { p_equipo: string }
        Returns: {
          apellido: string
          nombre: string
          persona_id: string
          servicio_id: string
          subarea: string
          subarea_id: string
        }[]
      }
      dream_team_asistencia_designados: {
        Args: { p_equipo: string }
        Returns: {
          apellido: string
          created_at: string
          designado_por: string
          nombre: string
          usuario_id: string
        }[]
      }
      dream_team_asistencia_designar: {
        Args: { p_equipo: string; p_usuario: string }
        Returns: boolean
      }
      dream_team_asistencia_equipos: {
        Args: { p_equipo: string }
        Returns: {
          equipo_id: string
        }[]
      }
      dream_team_asistencia_esperados: {
        Args: { p_equipo: string; p_fecha: string; p_turno: string }
        Returns: {
          servicio_id: string
        }[]
      }
      dream_team_asistencia_marcables: {
        Args: Record<PropertyKey, never>
        Returns: {
          campus: string
          campus_id: string
          equipo: string
          equipo_id: string
          fecha: string
          hora: string
          turno: string
          turno_id: string
        }[]
      }
      dream_team_asistencia_marcar: {
        Args: {
          p_equipo: string
          p_estado: string
          p_fecha: string
          p_servicio: string
          p_turno: string
        }
        Returns: Json
      }
      dream_team_asistencia_planilla: {
        Args: { p_equipo: string; p_fecha: string; p_turno: string }
        Returns: Json
      }
      dream_team_asistencia_propias: {
        Args: Record<PropertyKey, never>
        Returns: {
          equipo_id: string
        }[]
      }
      dream_team_asistencia_puede_designar: {
        Args: { p_equipo: string }
        Returns: boolean
      }
      dream_team_asistencia_puede_pasar_alguna: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      dream_team_asistencia_quitar_designado: {
        Args: { p_equipo: string; p_usuario: string }
        Returns: boolean
      }
      dream_team_asistencia_validar: {
        Args: { p_equipo: string; p_fecha: string; p_turno: string }
        Returns: string
      }
      dream_team_autoridad_director: {
        Args: { p_equipo_id: string }
        Returns: boolean
      }
      dream_team_cambiar_area: {
        Args: {
          p_equipo_destino: string
          p_motivo: string
          p_nota: string
          p_rol_destino: string
          p_servicio: string
        }
        Returns: string
      }
      dream_team_cambiar_area_destinos: {
        Args: { p_servicio: string }
        Returns: {
          dirige: boolean
          equipo_id: string
          experiencia: string
          roles: Json
          ruta: string
        }[]
      }
      dream_team_cambiar_area_mover: {
        Args: {
          p_actor_id: string
          p_equipo_destino_id: string
          p_motivo: string
          p_nota: string
          p_rol_destino_id: string
          p_servicio_id: string
        }
        Returns: string
      }
      dream_team_cambiar_area_validar: {
        Args: {
          p_equipo_destino_id: string
          p_motivo: string
          p_rol_destino_id: string
          p_servicio_id: string
        }
        Returns: undefined
      }
      dream_team_cargar_voluntarios: {
        Args: {
          p_actor: string
          p_aplicar?: boolean
          p_campus_id: string
          p_filas: Json
          p_fuente: string
        }
        Returns: {
          cedula: string
          detalle: string
          fila: number
          persona_accion: string
          persona_id: string
          servicio_accion: string
          servicio_id: string
        }[]
      }
      dream_team_clave_nombre: {
        Args: { p_apellido: string; p_nombre: string }
        Returns: string
      }
      dream_team_cobertura_equipos: {
        Args: Record<PropertyKey, never>
        Returns: {
          area: string
          area_id: string
          equipo: string
          equipo_id: string
        }[]
      }
      dream_team_cobertura_resumen: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      dream_team_cobertura_sin_cubrir: {
        Args: { p_equipos: string[] }
        Returns: {
          equipo_id: string
          esperados: number
          faltan: number
          fecha: string
          hora: string
          minimo: number
          turno: string
          turno_id: string
        }[]
      }
      dream_team_cobertura_urgentes: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      dream_team_contactos_personas: {
        Args: { p_persona_ids: string[] }
        Returns: {
          id: string
          telefono: string
          tiene_cuenta: boolean
        }[]
      }
      dream_team_director_alcanza_persona: {
        Args: { p_persona_id: string }
        Returns: boolean
      }
      dream_team_editar_ficha: {
        Args: { p_datos: Json; p_persona_id: string }
        Returns: Json
      }
      dream_team_equipo_cambiar_activo: {
        Args: { p_activo: boolean; p_equipo: string }
        Returns: Json
      }
      dream_team_equipo_crear: {
        Args: { p_label: string; p_padre: string }
        Returns: Json
      }
      dream_team_equipo_es_ancla_dps: {
        Args: { p_equipo_id: string }
        Returns: boolean
      }
      dream_team_equipo_json: { Args: { p_equipo_id: string }; Returns: Json }
      dream_team_equipo_mover: {
        Args: { p_equipo: string; p_nuevo_padre: string }
        Returns: Json
      }
      dream_team_equipo_renombrar: {
        Args: { p_equipo: string; p_label: string }
        Returns: Json
      }
      dream_team_equipo_ruta: { Args: { p_equipo_id: string }; Returns: string }
      dream_team_equipos_anclas_dps: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      dream_team_equipos_director: {
        Args: Record<PropertyKey, never>
        Returns: {
          equipo_id: string
        }[]
      }
      dream_team_equipos_registrables: {
        Args: Record<PropertyKey, never>
        Returns: {
          equipo_id: string
        }[]
      }
      dream_team_equipos_registro: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      dream_team_estructura_gdv: {
        Args: Record<PropertyKey, never>
        Returns: {
          label: string
          nodo_id: string
          parent_id: string
          responsables: Json
          tipo: string
        }[]
      }
      dream_team_ficha_actor_es_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      dream_team_ficha_persona: {
        Args: { p_persona_id: string }
        Returns: Json
      }
      dream_team_fichas_editables: {
        Args: { p_ids: string[] }
        Returns: string[]
      }
      dream_team_gdv_visibilidad: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          tipo: string
        }[]
      }
      dream_team_gestiona_equipo: {
        Args: { p_equipo_id: string }
        Returns: boolean
      }
      dream_team_grants_de_servicio: {
        Args: {
          p_equipo_id: string
          p_experiencia: string
          p_rol_id: string
          p_rol_label: string
        }
        Returns: {
          capability_key: string
          experience: string
          scope_id: string
          scope_type: string
        }[]
      }
      dream_team_iglesia_resumen: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      dream_team_lideres_gdv: {
        Args: Record<PropertyKey, never>
        Returns: {
          desde: string
          equipo_id: string
          persona_id: string
          rol: string
        }[]
      }
      dream_team_mi_servicio: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      dream_team_nivel_desde_label: {
        Args: { p_label: string }
        Returns: string
      }
      dream_team_normalizar_etiqueta: { Args: { p: string }; Returns: string }
      dream_team_opciones_registro: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      dream_team_pendientes: {
        Args: { p_tipo?: string }
        Returns: {
          desde: string
          detalle: Json
          equipo_id: string
          equipo_ruta: string
          ficha_editable: boolean
          invitable: boolean
          persona_id: string
          persona_nombre: string
          servicio_estado: string
          servicio_id: string
          servicio_version: number
          tiene_correo: boolean
          tiene_cuenta: boolean
          tipo: string
        }[]
      }
      dream_team_pendientes_filas: {
        Args: Record<PropertyKey, never>
        Returns: {
          desde: string
          detalle: Json
          equipo_id: string
          equipo_ruta: string
          invitable: boolean
          persona_id: string
          persona_nombre: string
          servicio_estado: string
          servicio_id: string
          servicio_version: number
          tiene_correo: boolean
          tiene_cuenta: boolean
          tipo: string
        }[]
      }
      dream_team_pendientes_resumen: {
        Args: Record<PropertyKey, never>
        Returns: {
          areas_sin_servidores: number
          areas_total: number
          fecha_nacimiento: number
          fichas_incompletas: number
          genero_estado_civil: number
          invitaciones_vencidas: number
          personas_en_orden: number
          personas_total: number
          por_activar: number
          porcentaje: number
          sin_cedula: number
          sin_cuenta: number
          sin_telefono: number
          sin_turno: number
          solicitudes: number
          urgentes: number
        }[]
      }
      dream_team_persona_por_cedula: {
        Args: { p_cedula: string }
        Returns: {
          apellido: string
          id: string
          nombre: string
        }[]
      }
      dream_team_puede_editar_ficha: {
        Args: { p_persona_id: string }
        Returns: boolean
      }
      dream_team_puede_gestionar_turno: {
        Args: { p_turno_id: string }
        Returns: boolean
      }
      dream_team_puede_pasar_asistencia: {
        Args: { p_equipo: string; p_usuario?: string }
        Returns: boolean
      }
      dream_team_puede_registrar_persona: {
        Args: { p_equipo_id: string }
        Returns: boolean
      }
      dream_team_puede_resolver_cambio_area: {
        Args: { p_destino: string; p_origen: string }
        Returns: boolean
      }
      dream_team_puede_solicitar_cambio_area: {
        Args: { p_equipo_id: string }
        Returns: boolean
      }
      dream_team_rangos_edad: {
        Args: { p_persona_ids: string[] }
        Returns: {
          id: string
          rango: string
        }[]
      }
      dream_team_registrar_persona: {
        Args: {
          p_apellido: string
          p_bautizado?: boolean
          p_campus_id?: string
          p_cedula?: string
          p_equipo_id: string
          p_estado_civil: Database["public"]["Enums"]["enum_estado_civil"]
          p_fecha_bautizo?: string
          p_fecha_nacimiento?: string
          p_genero: Database["public"]["Enums"]["enum_genero"]
          p_nombre: string
          p_redes_sociales?: string
          p_representante_id?: string
          p_representante_tipo?: Database["public"]["Enums"]["enum_tipo_relacion"]
          p_rol_id: string
          p_talla_franela?: string
          p_telefono?: string
        }
        Returns: Json
      }
      dream_team_resolver_nombres: {
        Args: { p_persona_ids: string[] }
        Returns: {
          apellido: string
          id: string
          nombre: string
        }[]
      }
      dream_team_resolver_solicitud_cambio_area: {
        Args: { p_aprobar: boolean; p_respuesta: string; p_solicitud: string }
        Returns: string
      }
      dream_team_servicio_borrar_si_sin_historial: {
        Args: { p_servicio: string }
        Returns: boolean
      }
      dream_team_servicio_borrar_si_sin_historial_en: {
        Args: { p_ahora: string; p_servicio: string }
        Returns: boolean
      }
      dream_team_servicio_cambiar_rol: {
        Args: { p_nota?: string; p_rol: string; p_servicio: string }
        Returns: Json
      }
      dream_team_servicio_cambiar_rol_validar: {
        Args: { p_rol: string; p_servicio: string }
        Returns: undefined
      }
      dream_team_servicio_roles_cambiables: {
        Args: { p_servicio: string }
        Returns: {
          actual: boolean
          asignable: boolean
          id: string
          label: string
          nivel: string
        }[]
      }
      dream_team_solicitar_cambio_area: {
        Args: {
          p_equipo_destino: string
          p_motivo: string
          p_nota: string
          p_rol_destino: string
          p_servicio: string
        }
        Returns: string
      }
      dream_team_solicitudes_cambio_area: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          destino_ruta: string
          equipo_destino_id: string
          equipo_origen_id: string
          es_mia: boolean
          estado: string
          id: string
          motivo: string
          nota: string
          origen_ruta: string
          persona_id: string
          persona_nombre: string
          puede_resolver: boolean
          respuesta: string
          resuelto_at: string
          resuelto_por_nombre: string
          rol_destino: string
          rol_destino_id: string
          rol_origen: string
          servicio_destino_id: string
          servicio_id: string
          solicitante_id: string
          solicitante_nombre: string
        }[]
      }
      dream_team_tiene_servicio: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      dream_team_turno_activo_en: {
        Args: { p_fecha: string; p_turno_id: string }
        Returns: boolean
      }
      dream_team_turno_fecha_borrar: {
        Args: { p_turno_fecha_id: string }
        Returns: boolean
      }
      dream_team_turno_fecha_guardar: {
        Args: {
          p_fecha: string
          p_hora?: string
          p_nota?: string
          p_turno_fecha_id?: string
          p_turno_id: string
        }
        Returns: string
      }
      dream_team_turno_fecha_servidores_fijar: {
        Args: { p_servicio_ids: string[]; p_turno_fecha_id: string }
        Returns: number
      }
      dream_team_turno_minimo_fijar: {
        Args: { p_equipo: string; p_minimo: number; p_turno: string }
        Returns: number
      }
      dream_team_turno_sirve_en: {
        Args: { p_domingo: string; p_fecha_ancla: string; p_frecuencia: string }
        Returns: boolean
      }
      dream_team_turnos_del_equipo: {
        Args: { p_campus_id: string; p_equipo_id: string }
        Returns: string[]
      }
      eliminar_miembro_de_grupo: {
        Args: { p_auth_id: string; p_grupo_id: string; p_usuario_id: string }
        Returns: Json
      }
      eliminar_relacion_familiar: {
        Args: { p_relacion_id: string }
        Returns: undefined
      }
      eliminar_relacion_familiar_segura: {
        Args: { p_auth_id: string; p_relacion_id: string }
        Returns: Json
      }
      emit_taller_certificado: {
        Args: { p_codigo_verificacion: string; p_inscripcion_id: string }
        Returns: Json
      }
      es_admin_o_pastor: { Args: { p_auth_id: string }; Returns: boolean }
      es_director_de_grupo: {
        Args: { p_grupo_id: string; p_user_id: string }
        Returns: boolean
      }
      es_director_general_de_grupo: {
        Args: { p_auth_id: string; p_grupo_id: string }
        Returns: boolean
      }
      es_lider_de_grupo: {
        Args: { p_grupo_id: string; p_user_id: string }
        Returns: boolean
      }
      es_lider_usuario: { Args: { target_user_id: string }; Returns: boolean }
      es_superadmin: { Args: { p_auth_uid: string }; Returns: boolean }
      estudiantes_acceso: { Args: Record<PropertyKey, never>; Returns: Json }
      estudiantes_buscar_personas: {
        Args: {
          p_apellido?: string
          p_cedula?: string
          p_grupo_id: string
          p_nombre?: string
          p_telefono?: string
        }
        Returns: {
          apellido: string
          coincide: string[]
          en_este_grupo: boolean
          grupo: string
          grupo_id: string
          nombre: string
          persona_id: string
        }[]
      }
      estudiantes_campus_visible: {
        Args: { p_campus_id: string }
        Returns: boolean
      }
      estudiantes_coincidencias: {
        Args: {
          p_apellido: string
          p_campus_id: string
          p_cedula: string
          p_nombre: string
          p_telefono: string
        }
        Returns: {
          coincide: string[]
          persona_id: string
        }[]
      }
      estudiantes_confirmar_miembro: {
        Args: { p_grupo_id: string; p_persona_id: string }
        Returns: boolean
      }
      estudiantes_en_vivo: {
        Args: { p_ambito_id: string; p_fecha: string; p_turno_id: string }
        Returns: Json
      }
      estudiantes_es_subarea_grupos: {
        Args: { p_label: string }
        Returns: boolean
      }
      estudiantes_escala_campus: {
        Args: { p_campus_id: string }
        Returns: {
          ambito: string
          ambito_id: string
          etiqueta: string
          numero: number
        }[]
      }
      estudiantes_ficha: { Args: { p_persona_id: string }; Returns: Json }
      estudiantes_ficha_asegurar: {
        Args: {
          p_actor: string
          p_anio: number
          p_campus_id: string
          p_persona_id: string
        }
        Returns: undefined
      }
      estudiantes_ficha_guardar: {
        Args: {
          p_anio_actual: number
          p_anio_final: number
          p_persona_id: string
        }
        Returns: undefined
      }
      estudiantes_grupo_activar: {
        Args: { p_activo: boolean; p_grupo_id: string }
        Returns: undefined
      }
      estudiantes_grupo_crear: {
        Args: {
          p_anio?: number
          p_campus_id: string
          p_dia_semana?: number
          p_hora?: string
          p_nombre: string
          p_subarea_id: string
          p_zona?: string
        }
        Returns: string
      }
      estudiantes_grupo_editar: {
        Args: {
          p_anio: number
          p_dia_semana: number
          p_grupo_id: string
          p_hora: string
          p_nombre: string
          p_zona: string
        }
        Returns: undefined
      }
      estudiantes_grupo_historial: {
        Args: { p_grupo_id: string; p_reuniones?: number }
        Returns: Json
      }
      estudiantes_grupo_horario: { Args: { p_grupo_id: string }; Returns: Json }
      estudiantes_grupo_integrantes: {
        Args: { p_grupo_id: string }
        Returns: Json
      }
      estudiantes_grupo_lideres_fijar: {
        Args: { p_grupo_id: string; p_servicio_ids: string[] }
        Returns: number
      }
      estudiantes_grupo_lideres_historial: {
        Args: { p_grupo_id: string }
        Returns: {
          apellido: string
          cerrado_por_nombre: string
          desde: string
          hasta: string
          nombre: string
          persona_id: string
          rol: string
          servicio_id: string
        }[]
      }
      estudiantes_grupo_lista: {
        Args: { p_fecha: string; p_grupo_id: string; p_turno_id?: string }
        Returns: Json
      }
      estudiantes_grupo_miembro_agregar: {
        Args: { p_estado?: string; p_grupo_id: string; p_persona_id: string }
        Returns: string
      }
      estudiantes_grupo_miembro_mover: {
        Args: { p_grupo_id: string; p_persona_id: string }
        Returns: string
      }
      estudiantes_grupo_miembro_quitar: {
        Args: { p_grupo_id: string; p_persona_id: string }
        Returns: boolean
      }
      estudiantes_grupo_sesiones: {
        Args: { p_dias?: number; p_grupo_id: string }
        Returns: {
          ausentes: number
          fecha: string
          hora: string
          lugar: string
          marcados: number
          presentes: number
          reunion_id: string
          turno: string
          turno_id: string
          visitantes: number
        }[]
      }
      estudiantes_iglesia_serie: { Args: { p_semanas?: number }; Returns: Json }
      estudiantes_incorporar: {
        Args: {
          p_actor: string
          p_desde: string
          p_estado: string
          p_grupo_id: string
          p_persona_id: string
        }
        Returns: string
      }
      estudiantes_inicio_resumen: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      estudiantes_lideres_disponibles: {
        Args: { p_campus_id: string; p_subarea_id: string }
        Returns: {
          apellido: string
          nombre: string
          persona_id: string
          rol: string
          servicio_id: string
        }[]
      }
      estudiantes_marca_guardar: {
        Args: {
          p_actor: string
          p_era_visitante: boolean
          p_estado: string
          p_persona_id: string
          p_reunion_id: string
        }
        Returns: undefined
      }
      estudiantes_marcar: {
        Args: {
          p_estado: string
          p_fecha: string
          p_grupo_id: string
          p_persona_id: string
          p_turno_id: string
        }
        Returns: Json
      }
      estudiantes_mi_grupo: { Args: Record<PropertyKey, never>; Returns: Json }
      estudiantes_mis_grupos: {
        Args: { p_incluir_inactivos?: boolean }
        Returns: {
          activo: boolean
          ambito: string
          ambito_id: string
          anio: number
          anio_etiqueta: string
          campus_id: string
          dia_semana: number
          experiencia: string
          grupo_id: string
          hora: string
          lideres: Json
          miembros: number
          nombre: string
          puede_gestionar: boolean
          puede_ver_vivo: boolean
          soy_lider: boolean
          subarea: string
          subarea_id: string
          visitantes: number
          zona: string
        }[]
      }
      estudiantes_nivel_en_campus: {
        Args: { p_campus_id: string; p_subarea_id: string }
        Returns: number
      }
      estudiantes_nivel_grupo: { Args: { p_grupo_id: string }; Returns: number }
      estudiantes_nivel_subarea: {
        Args: { p_subarea_id: string }
        Returns: number
      }
      estudiantes_persona_en_campus: {
        Args: { p_campus_id: string; p_persona_id: string }
        Returns: boolean
      }
      estudiantes_promocion_aplicar: {
        Args: { p_campus_id: string; p_decisiones: Json }
        Returns: Json
      }
      estudiantes_promocion_autoridad: {
        Args: { p_campus_id: string }
        Returns: boolean
      }
      estudiantes_promocion_destino: {
        Args: {
          p_anio: number
          p_campus_id: string
          p_nombre: string
          p_nombre_actual: string
          p_nombre_base: string
          p_subarea_id: string
        }
        Returns: Json
      }
      estudiantes_promocion_egresan: {
        Args: { p_campus_id: string }
        Returns: {
          grupo_id: string
          persona_id: string
        }[]
      }
      estudiantes_promocion_escala: {
        Args: { p_campus_id: string }
        Returns: {
          inside_out_id: string
          io_primero: number
          io_ultimo: number
          t_primero: number
          t_ultimo: number
          transit_id: string
        }[]
      }
      estudiantes_promocion_nombre_libre: {
        Args: { p_base: string; p_subarea_id: string; p_usados: string[] }
        Returns: string
      }
      estudiantes_promocion_plan: {
        Args: { p_campus_id: string; p_decisiones: Json }
        Returns: {
          anio: number
          grupo_id: string
          nombre: string
          nombre_actual: string
          nombre_base: string
          orden: number
          origen_id: string
          subarea_id: string
          tipo: string
        }[]
      }
      estudiantes_promocion_reasignar: {
        Args: {
          p_actor: string
          p_detalle: string
          p_equipo_id: string
          p_servicio_id: string
        }
        Returns: string
      }
      estudiantes_promocion_renombrar: {
        Args: { p_a: string; p_de: string; p_nombre: string }
        Returns: string
      }
      estudiantes_promocion_retirar: {
        Args: { p_actor: string; p_detalle: string; p_servicio_id: string }
        Returns: boolean
      }
      estudiantes_promocion_rol_destino: {
        Args: { p_equipo_id: string; p_rol_id: string }
        Returns: string
      }
      estudiantes_promocion_turnos_destino: {
        Args: { p_equipo_id: string; p_servicio_id: string }
        Returns: {
          fecha_ancla: string
          frecuencia: string
          turno_id: string
        }[]
      }
      estudiantes_promocion_vista: {
        Args: { p_campus_id: string }
        Returns: Json
      }
      estudiantes_puede_marcar_voluntarios: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      estudiantes_registro_padre_autoridad: {
        Args: { p_ambito_id: string; p_campus_id: string }
        Returns: boolean
      }
      estudiantes_registro_padre_coincidencias: {
        Args: { p_solicitud_id: string }
        Returns: string[]
      }
      estudiantes_registro_padre_decidir: {
        Args: {
          p_aprobar: boolean
          p_existente?: string
          p_grupo?: string
          p_motivo?: string
          p_solicitud: string
        }
        Returns: Json
      }
      estudiantes_registro_padre_pendientes: {
        Args: { p_campus?: string }
        Returns: Json
      }
      estudiantes_registro_padre_solicitar: {
        Args: { p_campus?: string; p_datos: Json }
        Returns: Json
      }
      estudiantes_reporte_asistencia: {
        Args: {
          p_ambito_id: string
          p_campus_id: string
          p_desde: string
          p_hasta: string
          p_subarea_id?: string
        }
        Returns: Json
      }
      estudiantes_reporte_conexiones: {
        Args: {
          p_ambito_id: string
          p_campus_id: string
          p_desde: string
          p_hasta: string
          p_persona_id?: string
          p_subarea_id?: string
        }
        Returns: Json
      }
      estudiantes_reporte_detalle: {
        Args: {
          p_ambito_id?: string
          p_desde: string
          p_grupo_id?: string
          p_hasta: string
          p_persona_id?: string
        }
        Returns: Json
      }
      estudiantes_reporte_embudo: {
        Args: {
          p_ambito_id: string
          p_campus_id: string
          p_subarea_id?: string
        }
        Returns: Json
      }
      estudiantes_reporte_fechas: {
        Args: { p_desde: string; p_grupo_id: string; p_hasta: string }
        Returns: string[]
      }
      estudiantes_reporte_grupo: {
        Args: { p_desde: string; p_grupo_id: string; p_hasta: string }
        Returns: Json
      }
      estudiantes_reporte_personas: {
        Args: {
          p_desde: string
          p_grupos: string[]
          p_hasta: string
          p_personas: string[]
        }
        Returns: {
          ausencias_seguidas: number
          ausentes: number
          grupos_en_rango: Json
          persona_id: string
          porcentaje: number
          presentes: number
          reuniones: number
          sin_marcar: number
          ultima_presente: string
        }[]
      }
      estudiantes_reporte_subareas: {
        Args: { p_ambito_id: string; p_campus_id: string; p_subarea_id: string }
        Returns: {
          en_filtro: boolean
          label: string
          subarea_id: string
        }[]
      }
      estudiantes_reporte_voluntarios: {
        Args: {
          p_campus_id?: string
          p_desde: string
          p_hasta: string
          p_turno_id?: string
        }
        Returns: Json
      }
      estudiantes_representante_agregar: {
        Args: {
          p_grupo_id: string
          p_persona_id: string
          p_representante: Json
        }
        Returns: Json
      }
      estudiantes_representante_quitar: {
        Args: {
          p_grupo_id: string
          p_persona_id: string
          p_representante_id: string
        }
        Returns: boolean
      }
      estudiantes_reunion_guardar: {
        Args: {
          p_fecha: string
          p_grupo_id: string
          p_lugar?: string
          p_turno_id: string
        }
        Returns: string
      }
      estudiantes_reunion_id: {
        Args: {
          p_actor: string
          p_crear: boolean
          p_fecha: string
          p_grupo_id: string
          p_turno_id: string
        }
        Returns: string
      }
      estudiantes_sesion_validar: {
        Args: {
          p_ambito_id: string
          p_campus_id: string
          p_fecha: string
          p_turno_id: string
        }
        Returns: undefined
      }
      estudiantes_sin_grupo: {
        Args: { p_grupo_id: string }
        Returns: {
          anio_etiqueta: string
          apellido: string
          nombre: string
          persona_id: string
          retirado_at: string
          ultimo_grupo: string
        }[]
      }
      estudiantes_subareas_gestionables: {
        Args: Record<PropertyKey, never>
        Returns: {
          ambito: string
          ambito_id: string
          campus: string
          campus_id: string
          experiencia: string
          responsables: Json
          subarea: string
          subarea_id: string
        }[]
      }
      estudiantes_tiene_rol_sistema: {
        Args: { p_rol: string }
        Returns: boolean
      }
      estudiantes_visitante_agregar: {
        Args: {
          p_fecha: string
          p_grupo_id: string
          p_persona_id: string
          p_turno_id: string
        }
        Returns: Json
      }
      estudiantes_visitante_crear: {
        Args: {
          p_datos: Json
          p_fecha: string
          p_grupo_id: string
          p_turno_id: string
        }
        Returns: Json
      }
      estudiantes_visitas: {
        Args: { p_grupo_id: string; p_hasta: string; p_persona_id: string }
        Returns: number
      }
      estudiantes_vivo_opciones: {
        Args: { p_dias?: number }
        Returns: {
          ambito: string
          ambito_id: string
          campus: string
          campus_id: string
          fecha: string
          hora: string
          turno: string
          turno_id: string
        }[]
      }
      estudiantes_voluntarios_congelado_desde: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      estudiantes_voluntarios_congelar: {
        Args: { p_fecha: string; p_turno_id: string }
        Returns: boolean
      }
      estudiantes_voluntarios_congelar_pendientes: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      estudiantes_voluntarios_del_turno: {
        Args: { p_fecha: string; p_turno_id: string }
        Returns: {
          ambito_id: string
          equipo_id: string
          esperado: boolean
          servicio_id: string
          sin_turno: boolean
        }[]
      }
      estudiantes_voluntarios_del_turno_vivo: {
        Args: { p_fecha: string; p_turno_id: string }
        Returns: {
          ambito_id: string
          equipo_id: string
          esperado: boolean
          servicio_id: string
          sin_turno: boolean
        }[]
      }
      estudiantes_voluntarios_equipos: {
        Args: Record<PropertyKey, never>
        Returns: {
          ambito_id: string
          equipo_id: string
        }[]
      }
      estudiantes_voluntarios_marcables: {
        Args: { p_campus_id: string }
        Returns: {
          ambito_id: string
          campus_id: string
          equipo_id: string
        }[]
      }
      estudiantes_voluntarios_marcar: {
        Args: {
          p_estado: string
          p_fecha: string
          p_servicio_ids: string[]
          p_solo_sin_marcar?: boolean
          p_turno_id: string
        }
        Returns: Json
      }
      estudiantes_voluntarios_participa: {
        Args: Record<PropertyKey, never>
        Returns: {
          ambito_id: string
          turno_id: string
        }[]
      }
      estudiantes_voluntarios_planilla: {
        Args: { p_fecha: string; p_turno_id: string }
        Returns: Json
      }
      estudiantes_voluntarios_turnos: {
        Args: Record<PropertyKey, never>
        Returns: {
          campus: string
          campus_id: string
          dia_semana: number
          fechas: string[]
          hora: string
          id: string
          nombre: string
          orden: number
          tipo: string
        }[]
      }
      expirar_solicitudes_vencidas: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      familia_buscar: { Args: { p_q: string }; Returns: Json }
      familia_cancelar: { Args: { p_id: string }; Returns: Json }
      familia_crear_relacion: {
        Args: {
          p_destino: string
          p_solicitante: string
          p_tipo: Database["public"]["Enums"]["enum_tipo_relacion"]
        }
        Returns: Json
      }
      familia_etiqueta: {
        Args: { p_apellido: string; p_nombre: string }
        Returns: string
      }
      familia_mis_solicitudes: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      familia_pendientes_listar: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      familia_puede_resolver: {
        Args: { p_solicitud: string }
        Returns: boolean
      }
      familia_quitar: { Args: { p_relacion_id: string }; Returns: Json }
      familia_resolver: {
        Args: { p_aprobar: boolean; p_id: string }
        Returns: Json
      }
      familia_responder: {
        Args: { p_aceptar: boolean; p_id: string }
        Returns: Json
      }
      familia_solicitar: {
        Args: {
          p_candidato: string
          p_tipo: Database["public"]["Enums"]["enum_tipo_relacion"]
        }
        Returns: Json
      }
      familia_solicitar_sin_cuenta: {
        Args: {
          p_datos: Json
          p_tipo: Database["public"]["Enums"]["enum_tipo_relacion"]
        }
        Returns: Json
      }
      familia_tipo_inverso: {
        Args: { p_tipo: Database["public"]["Enums"]["enum_tipo_relacion"] }
        Returns: Database["public"]["Enums"]["enum_tipo_relacion"]
      }
      familia_verificar: {
        Args: {
          p_candidato: string
          p_dia?: number
          p_mes?: number
          p_ultimos4?: string
        }
        Returns: Json
      }
      ficha_tiene_invitacion_abierta: {
        Args: { p_usuario_id: string }
        Returns: boolean
      }
      gdv_dg_grupos_activos_visibles: {
        Args: { p_usuario_id: string }
        Returns: string[]
      }
      gdv_dg_grupos_visibles: {
        Args: { p_usuario_id: string }
        Returns: string[]
      }
      gdv_dg_ve_grupo: {
        Args: { p_grupo_id: string; p_usuario_id: string }
        Returns: boolean
      }
      gdv_dirige_grupos_vida: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      gdv_etapa_salud: { Args: { p_semanas?: number }; Returns: Json }
      gdv_genero_no_coincide: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      gdv_grupos_sin_reporte: { Args: { p_semanas?: number }; Returns: Json }
      gdv_iglesia_salud: {
        Args: { p_segmento?: string; p_semanas?: number }
        Returns: Json
      }
      gdv_mi_proxima_reunion: {
        Args: Record<PropertyKey, never>
        Returns: {
          barrio: string
          calle: string
          casa_nombre: string
          dia_reunion: string
          grupo_id: string
          grupo_nombre: string
          hora_reunion: string
          latitud: number
          longitud: number
          referencia: string
        }[]
      }
      gdv_mis_grupos_anteriores: {
        Args: Record<PropertyKey, never>
        Returns: {
          eliminado: boolean
          grupo_id: string
          lideres: string[]
          nombre: string
          sigue_activo: boolean
          temporada: string
        }[]
      }
      gdv_receso_semana: {
        Args: { p_fecha: string; p_grupo: string }
        Returns: Json
      }
      gdv_segmentos_resumen: { Args: { p_semanas?: number }; Returns: Json }
      gdv_semana_en_receso: {
        Args: { p_desde: string; p_grupo: string }
        Returns: boolean
      }
      generate_taller_sesiones: { Args: { p_grupo_id: string }; Returns: Json }
      get_my_internal_id: { Args: Record<PropertyKey, never>; Returns: string }
      grant_support_capability: {
        Args: { p_capability: string; p_target_usuario_id: string }
        Returns: undefined
      }
      hizo_proximo_paso: { Args: { p_usuario_id: string }; Returns: boolean }
      interes_grupo_vida_embudo: {
        Args: { p_desde: string; p_usuario: string }
        Returns: {
          corto_plazo: boolean
          grupo_vida: boolean
        }[]
      }
      interes_grupo_vida_listado: {
        Args: { p_campus?: string }
        Returns: {
          apellido: string
          campus_id: string
          created_at: string
          dia_preferido: string
          email: string
          entro_grupo_vida: boolean
          estado: string
          id: string
          inicio_corto_plazo: boolean
          nombre: string
          telefono: string
          usuario_id: string
          zona: string
        }[]
      }
      interes_grupo_vida_marcar: {
        Args: { p_estado: string; p_id: string }
        Returns: undefined
      }
      interes_grupo_vida_metrica: { Args: { p_campus?: string }; Returns: Json }
      interes_grupo_vida_mio: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      interes_grupo_vida_registrar: {
        Args: { p_dia?: string; p_zona?: string }
        Returns: string
      }
      interes_servir_anclas: {
        Args: Record<PropertyKey, never>
        Returns: {
          destino: string
          equipo_id: string
          nombre: string
          orden: number
        }[]
      }
      interes_servir_areas: {
        Args: Record<PropertyKey, never>
        Returns: {
          destino: string
          destino_nombre: string
          id: string
          nombre: string
        }[]
      }
      interes_servir_bandeja: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      interes_servir_cerrar: { Args: { p_id: string }; Returns: Json }
      interes_servir_contactado: { Args: { p_id: string }; Returns: Json }
      interes_servir_destinos: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      interes_servir_enviar: {
        Args: { p_destino: string; p_id: string }
        Returns: Json
      }
      interes_servir_es_director: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      interes_servir_marcar: {
        Args: { p_estado: string; p_id: string }
        Returns: Json
      }
      interes_servir_mio: { Args: Record<PropertyKey, never>; Returns: Json }
      interes_servir_nodo_dream_team: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      interes_servir_registrar: {
        Args: { p_areas: string[]; p_comentario?: string }
        Returns: Json
      }
      invitacion_acceso_consultar: {
        Args: { p_token_hash: string }
        Returns: Json
      }
      invitacion_acceso_pendientes_de_envio: {
        Args: Record<PropertyKey, never>
        Returns: {
          edicion_id: string
          inscripcion_id: string
          invitacion_id: string
        }[]
      }
      invitacion_acceso_preparar_envio: {
        Args: {
          p_expira_en: string
          p_invitacion_id: string
          p_token_hash: string
        }
        Returns: Json
      }
      invitacion_acceso_registrar_envio: {
        Args: { p_error?: string; p_id: string; p_ok: boolean }
        Returns: Json
      }
      invitacion_acceso_verificar: {
        Args: { p_cedula: string; p_token_hash: string }
        Returns: Json
      }
      invitacion_acceso_vincular: {
        Args: {
          p_auth_user_id: string
          p_confirma_conyuge: boolean
          p_id: string
        }
        Returns: Json
      }
      invitacion_cuenta_cancelar: {
        Args: { p_usuario_id: string }
        Returns: Json
      }
      invitacion_cuenta_crear: {
        Args: {
          p_email: string
          p_reemplazar_email?: boolean
          p_usuario_id: string
        }
        Returns: Json
      }
      invitacion_cuenta_estado: {
        Args: { p_usuario_id: string }
        Returns: Json
      }
      invitacion_cuenta_estados: {
        Args: { p_usuario_ids: string[] }
        Returns: {
          aceptada_at: string
          created_at: string
          email: string
          estado: string
          id: string
          invitado_por_nombre: string
          usuario_id: string
        }[]
      }
      invitacion_cuenta_puede_invitar: {
        Args: { p_usuario_id: string }
        Returns: boolean
      }
      invitacion_cuenta_registrar_envio: {
        Args: { p_auth_user_id: string; p_id: string }
        Returns: undefined
      }
      invitacion_cuenta_sin_cuenta: {
        Args: { p_usuario_ids: string[] }
        Returns: string[]
      }
      invitacion_cuenta_vincular: {
        Args: { p_auth_user_id: string; p_email: string }
        Returns: string
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      listar_eventos_grupo: {
        Args: {
          p_auth_id: string
          p_grupo_id: string
          p_limit?: number
          p_offset?: number
        }
        Returns: {
          fecha: string
          hora: string
          id: string
          notas: string
          porcentaje: number
          presentes: number
          tema: string
          total: number
        }[]
      }
      listar_usuarios_con_permisos: {
        Args: {
          p_auth_id: string
          p_busqueda?: string
          p_campus_id?: string
          p_con_email?: boolean
          p_con_telefono?: boolean
          p_contexto_relacion?: boolean
          p_en_grupo?: boolean
          p_limite?: number
          p_offset?: number
          p_roles_filtro?: string[]
        }
        Returns: {
          apellido: string
          cedula: string
          email: string
          fecha_registro: string
          foto_perfil_url: string
          id: string
          nombre: string
          puede_ver: boolean
          rol_nombre_interno: string
          rol_nombre_visible: string
          telefono: string
          total_count: number
        }[]
      }
      listar_usuarios_con_permisos_v2: {
        Args: {
          p_auth_id: string
          p_busqueda?: string
          p_campus_id?: string
          p_con_cuenta?: boolean
          p_con_email?: boolean
          p_con_telefono?: boolean
          p_contexto_relacion?: boolean
          p_en_grupo?: boolean
          p_limite?: number
          p_nuevos_dias?: number
          p_offset?: number
          p_orden?: string
          p_roles_filtro?: string[]
        }
        Returns: {
          apellido: string
          campus_nombre: string
          cedula: string
          cuenta: string
          email: string
          es_de_mi_grupo: boolean
          fecha_registro: string
          foto_perfil_url: string
          grupo_id: string
          grupo_nombre: string
          id: string
          nombre: string
          puede_ver: boolean
          rol_nombre_interno: string
          rol_nombre_visible: string
          telefono: string
          total_count: number
        }[]
      }
      marcar_proximo_paso: {
        Args: { p_hecho: boolean; p_nota?: string; p_usuario_id: string }
        Returns: Json
      }
      mark_operating_core_notification_outbox_dispatched: {
        Args: { p_dispatched_at?: string; p_id: string }
        Returns: undefined
      }
      mark_operating_core_notification_outbox_failed: {
        Args: { p_id: string; p_last_error: string; p_next_attempt_at: string }
        Returns: undefined
      }
      mi_campus_principal: { Args: { p_auth_uid: string }; Returns: string }
      mis_acuerdos: {
        Args: Record<PropertyKey, never>
        Returns: {
          cumplido_en: string
          descartado_en: string
          dirigidos: Json
          editado_en: string
          editado_por: string
          estado: string
          fecha_hora: string
          fecha_limite: string
          id: string
          lideres: Json
          mi_lado: string
          motivo_descarte: string
          orden: number
          reabierto_en: string
          reabierto_por: string
          responsables: Json
          texto: string
          uno_a_uno_id: string
          vencido: boolean
        }[]
      }
      mis_avisos: {
        Args: Record<PropertyKey, never>
        Returns: {
          clave: string | null
          created_at: string
          cuerpo: string | null
          datos: NonNullable<Json>
          expira_at: string | null
          id: string
          leido_at: string | null
          persona_id: string
          tipo: string
          titulo: string
          url: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "avisos_persona"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      mis_campus_ids: { Args: { p_auth_uid: string }; Returns: string[] }
      mis_dias_esperados: { Args: Record<PropertyKey, never>; Returns: number }
      mis_dirigidos: {
        Args: Record<PropertyKey, never>
        Returns: {
          apellido: string
          contextos: string[]
          conyuge_id: string
          conyuge_lider: Json
          nombre: string
          usuario_id: string
        }[]
      }
      mis_hijos_de: { Args: { p_persona: string }; Returns: string[] }
      mis_hijos_estudiante: { Args: { p_hijo: string }; Returns: Json }
      mis_hijos_responder: { Args: { p_respuesta: string }; Returns: string }
      mis_hijos_resumen: { Args: Record<PropertyKey, never>; Returns: Json }
      mis_hijos_visita_activa: {
        Args: Record<PropertyKey, never>
        Returns: {
          codigo: string
          entrada_at: string
          estado: string
          nino_id: string
          nombre: string
          salon: string
        }[]
      }
      mis_lideres: {
        Args: Record<PropertyKey, never>
        Returns: {
          apellido: string
          contextos: string[]
          conyuge_id: string
          nombre: string
          usuario_id: string
        }[]
      }
      mis_llamados: {
        Args: Record<PropertyKey, never>
        Returns: {
          atendido_at: string
          created_at: string
          llamado_id: string
          motivo: string
          nino_id: string
          nombre: string
          nota: string
          salon: string
        }[]
      }
      mis_llamados_atender: { Args: { p_llamado: string }; Returns: undefined }
      mis_uno_a_uno: {
        Args: { p_desde?: string; p_hasta?: string }
        Returns: {
          acuerdos_pendientes: number
          acuerdos_total: number
          cancelado_en: string
          celebracion: string
          dirigidos: Json
          estado: string
          fecha_hora: string
          id: string
          lideres: Json
          lugar: string
          mi_lado: string
          motivo_cancelacion: string
          nota_privada: string
          realizado_en: string
          resumen: string
        }[]
      }
      ninos_actualizar_nino: {
        Args: { p: Json; p_nino_id: string }
        Returns: undefined
      }
      ninos_aplicar_ficha: {
        Args: { p: Json; p_nino_id: string; p_origen: string }
        Returns: string[]
      }
      ninos_aviso_autorizados: {
        Args: { p_auth_id: string; p_nino_id: string }
        Returns: Json
      }
      ninos_buscar_codigo: {
        Args: { p_codigo: string; p_fecha: string; p_turno_id: string }
        Returns: {
          apellido: string
          autorizados: Json
          checkin_id: string
          entrada_at: string
          nino_id: string
          nombre: string
          retirado_por_nombre: string
          salida_at: string
          salon: string
          salon_id: string
        }[]
      }
      ninos_buscar_familias: { Args: { p_q: string }; Returns: Json }
      ninos_buscar_hijos_revisar_edad: {
        Args: { p_padre_id: string; p_q: string }
        Returns: Json
      }
      ninos_buscar_hijos_vincular: {
        Args: { p_padre_id: string; p_q: string }
        Returns: Json
      }
      ninos_buscar_padre: {
        Args: { p_cedula: string; p_telefono: string }
        Returns: Json
      }
      ninos_campus_operables: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      ninos_carpeta_guardar: {
        Args: {
          p_area: string
          p_campus_id: string
          p_distribucion: string
          p_mantener_regulares: boolean
        }
        Returns: string
      }
      ninos_checkin: {
        Args: {
          p_fecha: string
          p_forzados?: string[]
          p_nino_ids: string[]
          p_salon_ids: string[]
          p_turno_id: string
        }
        Returns: {
          capacidad: number
          codigo: string
          nino_id: string
          ocupacion: number
          salon_id: string
          sobre_capacidad: boolean
        }[]
      }
      ninos_checkin_desde_salon: {
        Args: {
          p_fecha: string
          p_nino_id: string
          p_salon_id: string
          p_turno_id: string
        }
        Returns: Json
      }
      ninos_checkout: {
        Args: {
          p_codigo: string
          p_fecha: string
          p_motivo_otra?: string
          p_nino_ids?: string[]
          p_retirado_por: string
          p_turno_id: string
        }
        Returns: {
          nino_id: string
          salida_at: string
          salon_id: string
        }[]
      }
      ninos_clave_persona: { Args: { p_nombre: string }; Returns: string }
      ninos_cobertura_area_turnos: {
        Args: { p_areas: string[] }
        Returns: {
          area_id: string
          campus_id: string
          minimo_efectivo: number
          minimo_guardado: number
          suma_salones: number
          turno_id: string
        }[]
      }
      ninos_cobertura_minimo_fijar: {
        Args: { p_equipo: string; p_minimo: number; p_turno: string }
        Returns: number
      }
      ninos_cobertura_minimos_leer: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      ninos_cobertura_resumen: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      ninos_conyuge_de: { Args: { p_usuario_id: string }; Returns: Json }
      ninos_correos_visita: {
        Args: {
          p_evento: string
          p_fecha: string
          p_nino_ids: string[]
          p_turno_id: string
        }
        Returns: {
          codigo: string
          email: string
          entrada_at: string
          nino_genero: string
          nino_nombre: string
          padre_id: string
          padre_nombre: string
          retirado_por_nombre: string
          salida_at: string
          salon: string
          visita_id: string
        }[]
      }
      ninos_crear_ficha: {
        Args: { p_autorizados: Json; p_ficha: Json; p_nino_id: string }
        Returns: undefined
      }
      ninos_custodia_clave: { Args: { p_nombre: string }; Returns: string }
      ninos_custodia_de: {
        Args: { p_nino_ids: string[] }
        Returns: {
          nino_id: string
          notas: string
          persona_nombre: string
          relacion: string
          respaldo: string
        }[]
      }
      ninos_custodia_guardar: {
        Args: {
          p_activa?: boolean
          p_id: string
          p_nino_id: string
          p_notas: string
          p_persona_nombre: string
          p_relacion: string
          p_respaldo: string
        }
        Returns: string
      }
      ninos_custodia_lista: {
        Args: { p_nino_id: string }
        Returns: {
          activa: boolean
          created_by: string
          id: string
          notas: string
          persona_nombre: string
          relacion: string
          respaldo: string
          updated_at: string
          updated_by: string
        }[]
      }
      ninos_custodia_me_restringe: {
        Args: { p_nino_id: string }
        Returns: boolean
      }
      ninos_custodia_puede: { Args: { p_nino_id: string }; Returns: boolean }
      ninos_custodia_restringe: {
        Args: { p_nino_id: string; p_persona_id: string }
        Returns: boolean
      }
      ninos_edad_maxima_anos: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      ninos_edad_meses: {
        Args: { p_fecha: string; p_nacimiento: string }
        Returns: number
      }
      ninos_edad_para_salon: {
        Args: {
          p_corte_dia: number
          p_corte_mes: number
          p_fecha: string
          p_nacimiento: string
          p_promocion_dia: number
          p_promocion_mes: number
        }
        Returns: number
      }
      ninos_en_alcance: {
        Args: { p_campus: string[]; p_persona_id: string }
        Returns: boolean
      }
      ninos_en_mi_alcance: { Args: { p_persona_id: string }; Returns: boolean }
      ninos_en_rango_edad: {
        Args: { p_fecha_nacimiento: string }
        Returns: boolean
      }
      ninos_en_vivo: {
        Args: { p_campus_id: string; p_fecha: string; p_turno_id: string }
        Returns: Json
      }
      ninos_enmascarar: {
        Args: { p_valor: string; p_visibles: number }
        Returns: string
      }
      ninos_es_hijo_vinculado: { Args: { p_nino_id: string }; Returns: boolean }
      ninos_es_mayor_de_edad: {
        Args: { p_usuario_id: string }
        Returns: boolean
      }
      ninos_es_mi_hijo: { Args: { p_nino_id: string }; Returns: boolean }
      ninos_es_visitante: {
        Args: { p_fecha: string; p_nino_id: string }
        Returns: boolean
      }
      ninos_es_visitante_lote: {
        Args: { p_fecha: string; p_nino_ids: string[] }
        Returns: {
          nino_id: string
          visitante: boolean
          visitas_previas: number
        }[]
      }
      ninos_evento_archivar: {
        Args: { p_activo?: boolean; p_evento_id: string }
        Returns: boolean
      }
      ninos_evento_guardar: {
        Args: {
          p_anuncio_mesa?: string
          p_avisos_push?: boolean
          p_campus_id: string
          p_dia_semana?: number
          p_evento_id: string
          p_fecha_fin?: string
          p_fecha_inicio?: string
          p_integracion_dream_team?: boolean
          p_nombre: string
          p_orden?: number
          p_precheck_app?: boolean
          p_tipo: string
          p_visitante_una_vez?: boolean
        }
        Returns: string
      }
      ninos_evento_sync_fechas: {
        Args: { p_evento_id: string }
        Returns: undefined
      }
      ninos_eventos_admin: { Args: { p_campus_id: string }; Returns: Json }
      ninos_eventos_sembrar: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      ninos_familia_cuenta: { Args: { p_padre_id: string }; Returns: Json }
      ninos_familia_cuenta_invitar: {
        Args: { p_email: string; p_padre_id: string }
        Returns: Json
      }
      ninos_familia_hijos: { Args: { p_padre_id: string }; Returns: Json }
      ninos_familia_invitar: {
        Args: { p_email: string; p_padre_id: string }
        Returns: Json
      }
      ninos_familia_padres: { Args: { p_padre_id: string }; Returns: Json }
      ninos_familia_puede_invitar: {
        Args: { p_padre_id: string }
        Returns: boolean
      }
      ninos_ficha_estado: { Args: { p_nino_id: string }; Returns: Json }
      ninos_guardar_email_padre: {
        Args: { p_email: string; p_padre_id: string }
        Returns: boolean
      }
      ninos_hijos_coincidencias: {
        Args: { p_hijos: Json; p_padre_id: string }
        Returns: Json
      }
      ninos_horario_agregar: {
        Args: {
          p_abre_min_antes?: number
          p_cierra_min_despues?: number
          p_evento_id: string
          p_hora?: string
          p_nombre?: string
          p_turno_id?: string
        }
        Returns: string
      }
      ninos_horario_de_turno: {
        Args: { p_turno_id: string }
        Returns: {
          abre_min_antes: number
          cierra_min_despues: number
        }[]
      }
      ninos_horario_quitar: { Args: { p_horario_id: string }; Returns: Json }
      ninos_horario_ventana_guardar: {
        Args: {
          p_abre_min_antes: number
          p_cierra_min_despues: number
          p_horario_id: string
        }
        Returns: string
      }
      ninos_hoy: { Args: Record<PropertyKey, never>; Returns: string }
      ninos_iglesia_serie: { Args: { p_semanas?: number }; Returns: Json }
      ninos_impresion_agente_estacion: {
        Args: { p_token_hash: string }
        Returns: Json
      }
      ninos_impresion_agente_reclamar: {
        Args: { p_estacion_id: string; p_max?: number }
        Returns: Json
      }
      ninos_impresion_agente_reportar: {
        Args: {
          p_error?: string
          p_estacion_id: string
          p_estado: string
          p_impresion_id: string
        }
        Returns: Json
      }
      ninos_impresion_encolar: {
        Args: {
          p_estacion_id: string
          p_fecha: string
          p_nino_ids: string[]
          p_turno_id: string
        }
        Returns: Json
      }
      ninos_impresion_estacion_actualizar: {
        Args: {
          p_activa: boolean
          p_alto_mm: number
          p_ancho_mm: number
          p_dpi: number
          p_estacion_id: string
          p_nombre: string
        }
        Returns: Json
      }
      ninos_impresion_estacion_crear: {
        Args: {
          p_alto_mm: number
          p_ancho_mm: number
          p_campus_id: string
          p_dpi: number
          p_nombre: string
        }
        Returns: Json
      }
      ninos_impresion_estacion_fila: {
        Args: {
          e: Omit<
            Database["public"]["Tables"]["ninos_estaciones_impresion"]["Row"],
            Database["public"]["Tables"]["ninos_estaciones_impresion"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      ninos_impresion_estacion_operable: {
        Args: { p_estacion_id: string }
        Returns: string
      }
      ninos_impresion_estacion_rotar_token: {
        Args: { p_estacion_id: string }
        Returns: Json
      }
      ninos_impresion_estaciones: {
        Args: Record<PropertyKey, never>
        Returns: {
          activa: boolean
          alto_mm: number
          ancho_mm: number
          campus_id: string
          dpi: number
          id: string
          nombre: string
          pendientes: number
          puede_administrar: boolean
          ultima_conexion: string
        }[]
      }
      ninos_impresion_insertar: {
        Args: {
          p_checkin_ids: string[]
          p_estacion_id: string
          p_motivo?: string
          p_ninos: boolean
          p_nota?: string
          p_representantes: boolean
        }
        Returns: Json
      }
      ninos_impresion_medidas_validas: {
        Args: { p_alto_mm: number; p_ancho_mm: number; p_dpi: number }
        Returns: boolean
      }
      ninos_impresion_nuevo_token: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      ninos_impresion_puede_administrar: {
        Args: { p_campus_id: string }
        Returns: boolean
      }
      ninos_impresion_puede_operar: {
        Args: { p_campus_id: string }
        Returns: boolean
      }
      ninos_impresion_reimpresiones: {
        Args: { p_campus_id: string; p_desde?: string; p_hasta?: string }
        Returns: {
          codigo: string
          created_at: string
          error: string
          estacion: string
          estacion_id: string
          estado: string
          id: string
          motivo: string
          nino: string
          ninos: Json
          nota: string
          quien: string
          tipo: string
        }[]
      }
      ninos_impresion_reimprimir: {
        Args: {
          p_codigo: string
          p_estacion_id: string
          p_fecha: string
          p_motivo: string
          p_nino_id: string
          p_nota?: string
          p_tipo: string
          p_turno_id: string
        }
        Returns: Json
      }
      ninos_inicio_resumen: {
        Args: { p_campus?: string; p_turno?: string }
        Returns: Json
      }
      ninos_lista_salon: {
        Args: { p_fecha: string; p_salon_id: string; p_turno_id: string }
        Returns: {
          alergias: string
          apellido: string
          autoriza_imagen: boolean
          cambio_panal: boolean
          codigo: string
          entrada_at: string
          fecha_nacimiento: string
          grado: number
          habitos: string
          necesidades_especiales: string
          nino_id: string
          nombre: string
          puede_comer: boolean
        }[]
      }
      ninos_llamado_cancelar: {
        Args: { p_llamado: string }
        Returns: undefined
      }
      ninos_llamados_salon: {
        Args: { p_salon: string }
        Returns: {
          atendido_at: string
          checkin_id: string
          llamado_at: string
          llamado_id: string
          motivo: string
          nino_id: string
          nota: string
        }[]
      }
      ninos_llamar_padre: {
        Args: { p_checkin: string; p_motivo: string; p_nota?: string }
        Returns: string
      }
      ninos_mi_servicio_hoy: {
        Args: Record<PropertyKey, never>
        Returns: {
          hora: string
          rol: string
          salon: string
          salon_id: string
          turno: string
          turno_id: string
        }[]
      }
      ninos_mis_hijos: { Args: Record<PropertyKey, never>; Returns: Json }
      ninos_mis_hijos_campus: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      ninos_mis_hijos_en_salon: {
        Args: { p_fecha?: string; p_salon: string }
        Returns: {
          nino_id: string
        }[]
      }
      ninos_mis_hijos_guardar: {
        Args: { p: Json; p_nino_id: string }
        Returns: Json
      }
      ninos_mis_hijos_pendientes: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      ninos_mis_hijos_registrar: { Args: { p: Json }; Returns: Json }
      ninos_mis_prechecks: { Args: Record<PropertyKey, never>; Returns: Json }
      ninos_mover_salon: {
        Args: {
          p_fecha: string
          p_motivo?: string
          p_nino_id: string
          p_salon_destino_id: string
          p_turno_id: string
        }
        Returns: Json
      }
      ninos_ocupacion: {
        Args: { p_fecha: string; p_turno_id: string }
        Returns: {
          area: string
          capacidad: number
          nombre: string
          orden: number
          presentes: number
          salon_id: string
        }[]
      }
      ninos_padre_coincidencias: {
        Args: { p_cedula: string; p_telefono: string }
        Returns: Json
      }
      ninos_personas_retiro: {
        Args: { p_nino_id: string }
        Returns: {
          nombre: string
          relacion: string
          telefono: string
          tipo: string
        }[]
      }
      ninos_precheck_avisar: {
        Args: { p_nino_ids: string[]; p_turno_id: string }
        Returns: Json
      }
      ninos_precheck_cancelar: { Args: { p_turno_id: string }; Returns: Json }
      ninos_precheck_en_ventana: {
        Args: { p_turno_id: string }
        Returns: boolean
      }
      ninos_prechecks_pendientes: {
        Args: { p_fecha: string; p_turno_id: string }
        Returns: Json
      }
      ninos_preregistro_avisar: {
        Args: {
          p_id: string
          p_ip_hash: string
          p_token_hash: string
          p_turno_id: string
        }
        Returns: string
      }
      ninos_preregistro_campus: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          nombre: string
        }[]
      }
      ninos_preregistro_confirmar_cuenta: {
        Args: { p: Json; p_solicitante: string }
        Returns: Json
      }
      ninos_preregistro_crear:
        | {
            Args: { p_campus_id: string; p_ip_hash: string; p_payload: Json }
            Returns: string
          }
        | {
            Args: {
              p_campus_id: string
              p_ip_hash: string
              p_payload: Json
              p_token_hash: string
            }
            Returns: Json
          }
      ninos_preregistro_invitar: {
        Args: { p_email: string; p_id: string }
        Returns: Json
      }
      ninos_preregistro_resolver: {
        Args: { p_accion: string; p_id: string; p_payload?: Json }
        Returns: Json
      }
      ninos_preregistro_servicios_hoy: {
        Args: { p_campus_id: string }
        Returns: Json
      }
      ninos_preregistros_cuentas: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      ninos_preregistros_pendientes: {
        Args: Record<PropertyKey, never>
        Returns: {
          campus_id: string
          created_at: string
          id: string
          payload: Json
        }[]
      }
      ninos_programas_serie: { Args: { p_semanas?: number }; Returns: Json }
      ninos_puede_configurar: {
        Args: { p_equipo_id: string }
        Returns: boolean
      }
      ninos_puede_configurar_algun_area: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      ninos_puede_configurar_algun_area_campus: {
        Args: { p_campus_id: string }
        Returns: boolean
      }
      ninos_puede_configurar_campus: {
        Args: { p_campus_id: string }
        Returns: boolean
      }
      ninos_puede_marcar_voluntarios: {
        Args: { p_equipo_id: string }
        Returns: boolean
      }
      ninos_puede_marcar_voluntarios_algun_area: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      ninos_puede_operar: { Args: { p_equipo_id: string }; Returns: boolean }
      ninos_puede_operar_algun_area: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      ninos_puede_operar_campus: {
        Args: { p_campus_id: string }
        Returns: boolean
      }
      ninos_puede_ver_algun_salon: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      ninos_puede_ver_salon: { Args: { p_equipo_id: string }; Returns: boolean }
      ninos_rango_busqueda: {
        Args: { p_apellido: string; p_nombre: string; p_word: string }
        Returns: number
      }
      ninos_registrar_familia: { Args: { p: Json }; Returns: Json }
      ninos_registrar_familia_mesa: { Args: { p: Json }; Returns: Json }
      ninos_reporte_asistencia: {
        Args: {
          p_campus_id?: string
          p_desde: string
          p_hasta: string
          p_turno_id?: string
        }
        Returns: Json
      }
      ninos_reporte_voluntarios: {
        Args: {
          p_campus_id?: string
          p_desde: string
          p_hasta: string
          p_turno_id?: string
        }
        Returns: Json
      }
      ninos_retiro_opciones: {
        Args: {
          p_codigo: string
          p_fecha: string
          p_nino_ids?: string[]
          p_turno_id: string
        }
        Returns: {
          nombre: string
          relacion: string
          telefono: string
          tipo: string
        }[]
      }
      ninos_retiros_recientes: {
        Args: { p_fecha: string; p_limite?: number; p_turno_id: string }
        Returns: Json
      }
      ninos_revisar_edad_candidato: {
        Args: { p_usuario_id: string }
        Returns: boolean
      }
      ninos_salon_corresponde: {
        Args: { p_fecha: string; p_nino_id: string; p_salon_id: string }
        Returns: boolean
      }
      ninos_salon_esperado: {
        Args: { p_campus_id: string; p_fecha: string; p_nino_id: string }
        Returns: string
      }
      ninos_salon_estado: {
        Args: { p_fecha: string; p_salon_id: string; p_turno_id: string }
        Returns: Json
      }
      ninos_salon_fecha_referencia: {
        Args: {
          p_corte_dia: number
          p_corte_mes: number
          p_fecha: string
          p_promocion_dia: number
          p_promocion_mes: number
        }
        Returns: string
      }
      ninos_salon_reglas_guardar: {
        Args: {
          p_abierto: boolean
          p_corte_dia?: number
          p_corte_mes?: number
          p_cupo_visitantes: number
          p_min_voluntarios: number
          p_ninos_por_voluntario: number
          p_opcion_merienda: boolean
          p_opcion_panal: boolean
          p_promocion_dia?: number
          p_promocion_mes?: number
          p_salon_id: string
        }
        Returns: string
      }
      ninos_salon_voluntarios: {
        Args: { p_fecha: string; p_salon_id: string; p_turno_id: string }
        Returns: Json
      }
      ninos_sirve_en_subarea: {
        Args: { p_equipo_id: string; p_labels: string[] }
        Returns: boolean
      }
      ninos_texto: { Args: { p: Json; p_key: string }; Returns: string }
      ninos_turno_en_uso: { Args: { p_turno_id: string }; Returns: boolean }
      ninos_turno_hora_en: {
        Args: { p_fecha: string; p_turno_id: string }
        Returns: string
      }
      ninos_turno_ocurre_en: {
        Args: { p_fecha: string; p_turno_id: string }
        Returns: boolean
      }
      ninos_usuario_actual: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      ninos_vincular_padre: {
        Args: { p_nino_ids: string[]; p_padre_id: string; p_padre_nuevo: Json }
        Returns: Json
      }
      ninos_vincular_revisando_edad: {
        Args: {
          p_fecha_nacimiento: string
          p_nino_id: string
          p_padre_id: string
          p_padre_nuevo: Json
        }
        Returns: Json
      }
      ninos_voluntario_salon_asignar: {
        Args: {
          p_fecha?: string
          p_salon_id: string
          p_servicio_id: string
          p_turno_id?: string
        }
        Returns: Json
      }
      ninos_voluntarios_congelado_desde: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      ninos_voluntarios_congelar: {
        Args: { p_fecha: string; p_turno_id: string }
        Returns: boolean
      }
      ninos_voluntarios_congelar_pendientes: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      ninos_voluntarios_del_turno: {
        Args: { p_fecha: string; p_turno_id: string }
        Returns: {
          area_id: string
          equipo_id: string
          esperado: boolean
          servicio_id: string
          sin_turno: boolean
        }[]
      }
      ninos_voluntarios_del_turno_vivo: {
        Args: { p_fecha: string; p_turno_id: string }
        Returns: {
          area_id: string
          equipo_id: string
          esperado: boolean
          servicio_id: string
          sin_turno: boolean
        }[]
      }
      ninos_voluntarios_equipos: {
        Args: { p_campus_id: string }
        Returns: {
          area_id: string
          campus_id: string
          equipo_id: string
        }[]
      }
      ninos_voluntarios_marcables: {
        Args: { p_campus_id: string }
        Returns: {
          area_id: string
          campus_id: string
          equipo_id: string
        }[]
      }
      ninos_voluntarios_marcar: {
        Args: {
          p_estado: string
          p_fecha: string
          p_servicio_ids: string[]
          p_solo_sin_marcar?: boolean
          p_turno_id: string
        }
        Returns: Json
      }
      ninos_voluntarios_planilla: {
        Args: { p_fecha: string; p_turno_id: string }
        Returns: Json
      }
      ninos_voluntarios_salones: {
        Args: { p_fecha: string; p_turno_id: string }
        Returns: Json
      }
      ninos_voluntarios_turnos: {
        Args: Record<PropertyKey, never>
        Returns: {
          campus: string
          campus_id: string
          dia_semana: number
          fechas: string[]
          hora: string
          id: string
          nombre: string
          orden: number
          tipo: string
        }[]
      }
      normalizar_cedula_ve: { Args: { p: string }; Returns: string }
      normalizar_telefono_ve: { Args: { p: string }; Returns: string }
      obtener_asistencia_evento: {
        Args: { p_auth_id: string; p_evento_id: string }
        Returns: {
          apellido: string
          fecha_registro: string
          motivo_inasistencia: string
          motivo_tardanza: string
          motivo_tardanza_otro: string
          nombre: string
          nota: string
          presente: boolean
          registrado_por_usuario_id: string
          rol: string
          tiempo_tardanza: number
          tipo_presencia: string
          usuario_id: string
        }[]
      }
      obtener_asistencia_persona: {
        Args: {
          p_auth_id: string
          p_fecha_fin?: string
          p_fecha_inicio?: string
          p_usuario_id: string
        }
        Returns: Json
      }
      obtener_auditoria_miembros: {
        Args: {
          p_action?: string
          p_actor_query?: string
          p_auth_id: string
          p_desde?: string
          p_grupo_id?: string
          p_hasta?: string
          p_limit?: number
          p_offset?: number
          p_usuario_id?: string
        }
        Returns: {
          action: string
          actor_auth_id: string
          actor_nombre: string
          actor_usuario_id: string
          grupo_id: string
          happened_at: string
          id: string
          new_data: Json
          old_data: Json
          total_count: number
          usuario_email: string
          usuario_id: string
          usuario_nombre: string
        }[]
      }
      obtener_casas_revision_pendiente: {
        Args: { p_auth_id: string }
        Returns: {
          casa_id: string
          casa_nombre: string
          created_at: string
          requested_by: string
          review_id: string
          review_type: string
        }[]
      }
      obtener_casas_visibles_ids: {
        Args: { p_auth_id: string }
        Returns: string[]
      }
      obtener_conyugue: {
        Args: { p_usuario_id: string }
        Returns: {
          apellido: string
          foto_perfil_url: string
          id: string
          nombre: string
        }[]
      }
      obtener_dashboard_riesgo: {
        Args: { p_auth_id: string; p_campus_id?: string }
        Returns: Json
      }
      obtener_datos_dashboard: { Args: { p_auth_id: string }; Returns: Json }
      obtener_detalle_grupo: {
        Args: { p_auth_id: string; p_grupo_id: string }
        Returns: Json
      }
      obtener_detalle_usuario: { Args: { p_user_id: string }; Returns: Json }
      obtener_estadisticas_usuarios_con_permisos: {
        Args: {
          p_auth_id: string
          p_busqueda?: string
          p_campus_id?: string
          p_con_email?: boolean
          p_con_telefono?: boolean
          p_en_grupo?: boolean
          p_roles_filtro?: string[]
        }
        Returns: {
          con_email: number
          con_telefono: number
          registrados_hoy: number
          total_usuarios: number
        }[]
      }
      obtener_estadisticas_usuarios_con_permisos_v2: {
        Args: {
          p_auth_id: string
          p_busqueda?: string
          p_campus_id?: string
          p_con_cuenta?: boolean
          p_con_email?: boolean
          p_con_telefono?: boolean
          p_en_grupo?: boolean
          p_nuevos_dias?: number
          p_roles_filtro?: string[]
        }
        Returns: {
          con_email: number
          con_telefono: number
          invitadas: number
          nuevos_7d: number
          registrados_hoy: number
          sin_cuenta: number
          sin_grupo: number
          sin_telefono: number
          total_usuarios: number
        }[]
      }
      obtener_evento_grupo: {
        Args: { p_auth_id: string; p_evento_id: string }
        Returns: {
          conteo_visitantes: number
          descripcion: string
          fecha: string
          grupo_id: string
          hora: string
          id: string
          motivo_no_reunion: string
          no_hubo_reunion: boolean
          notas: string
          notas_privadas_lider: string
          puntos_oracion: string
          tema: string
        }[]
      }
      obtener_eventos_con_notas: {
        Args: { p_auth_id: string; p_limite?: number }
        Returns: Json
      }
      obtener_grupos_para_usuario: {
        Args: {
          p_activo?: boolean
          p_auth_id: string
          p_busqueda?: string
          p_eliminado?: boolean
          p_estado_temporal?: string
          p_limit?: number
          p_municipio_id?: string
          p_offset?: number
          p_parroquia_id?: string
          p_segmento_id?: string
          p_solo_mios?: boolean
          p_temporada_id?: string
        }
        Returns: {
          activo: boolean
          eliminado: boolean
          estado_temporal: string
          fecha_creacion: string
          hay_mis_grupos: boolean
          id: string
          lideres: Json
          miembros_count: number
          municipio_id: string
          municipio_nombre: string
          nombre: string
          parroquia_id: string
          parroquia_nombre: string
          segmento_nombre: string
          soy_lider: boolean
          soy_miembro: boolean
          supervisado_por_mi: boolean
          temporada_nombre: string
          total_count: number
        }[]
      }
      obtener_grupos_sin_casa_anfitriona: {
        Args: { p_auth_id: string; p_scope?: string }
        Returns: {
          estado_ciclo: string
          grupo_id: string
          grupo_nombre: string
          segmento: string
          temporada: string
        }[]
      }
      obtener_kpis_grupos_para_usuario: {
        Args: { p_auth_id: string; p_campus_id?: string }
        Returns: {
          desviacion_miembros: number
          fecha_ultima_actualizacion: string
          pct_aprobados: number
          pct_con_lider: number
          pct_sin_director: number
          promedio_miembros: number
          total_aprobados: number
          total_con_lider: number
          total_grupos: number
          total_sin_director: number
        }[]
      }
      obtener_mapa_grupos_vida_host_homes: {
        Args: { p_auth_id: string; p_scope?: string }
        Returns: {
          barrio: string
          capacidad_maxima: number
          casa_id: string
          casa_nombre: string
          dia_reunion: string
          estado_ciclo: string
          grupo_id: string
          grupo_nombre: string
          hora_reunion: string
          latitud: number
          longitud: number
          notas_publicas: string
          segmento: string
          temporada: string
          total_miembros: number
        }[]
      }
      obtener_mapa_miembros: {
        Args: { p_auth_id: string; p_scope?: string }
        Returns: {
          grupo_id: string
          grupo_nombre: string
          latitud: number
          longitud: number
          nombre: string
          usuario_id: string
        }[]
      }
      obtener_miembros_en_riesgo: { Args: { p_auth_id: string }; Returns: Json }
      obtener_permisos_casa_anfitriona: {
        Args: { p_auth_id: string; p_casa_id?: string }
        Returns: Json
      }
      obtener_ranking_asistencia_grupo: {
        Args: {
          p_auth_id: string
          p_fecha_fin?: string
          p_fecha_inicio?: string
          p_grupo_id: string
          p_modo?: string
        }
        Returns: Json
      }
      obtener_reporte_asistencia_grupo: {
        Args: {
          p_auth_id: string
          p_fecha_fin?: string
          p_fecha_inicio?: string
          p_grupo_id: string
        }
        Returns: Json
      }
      obtener_reporte_asistencia_usuario: {
        Args: {
          p_auth_id: string
          p_fecha_fin?: string
          p_fecha_inicio?: string
          p_usuario_id: string
        }
        Returns: Json
      }
      obtener_reporte_crecimiento_neto: {
        Args: {
          p_auth_id: string
          p_campus_id?: string
          p_grupo_id?: string
          p_meses?: number
        }
        Returns: Json
      }
      obtener_reporte_retencion: {
        Args: {
          p_auth_id: string
          p_campus_id?: string
          p_temporada_actual_id: string
          p_temporada_anterior_id?: string
        }
        Returns: Json
      }
      obtener_reporte_semanal_asistencia: {
        Args: {
          p_auth_id: string
          p_fecha_semana?: string
          p_incluir_todos?: boolean
        }
        Returns: Json
      }
      obtener_roles_sistema_usuario: {
        Args: { p_auth_id: string }
        Returns: string[]
      }
      obtener_roles_usuario: { Args: { p_auth_id: string }; Returns: string[] }
      obtener_segmentos_para_director: {
        Args: { p_auth_id: string; p_campus_id?: string }
        Returns: {
          id: string
          nombre: string
        }[]
      }
      open_edicion: {
        Args: {
          p_duracion_estimada_minutos: number
          p_fecha_fin_periodo: string
          p_fecha_inicio_periodo: string
          p_firmantes: Json
          p_link_type: string
          p_modalidad_inscripcion: string
          p_nombre_edicion: string
          p_sesiones_estimadas: number
          p_taller_id: string
          p_temporada_id: string
          p_tipo: string
        }
        Returns: Json
      }
      operating_core_claim_public_token: {
        Args: { p_consuming_persona_id?: string; p_token_hash: string }
        Returns: {
          captured_by_persona_id: string | null
          consumed_at: string | null
          consumed_by_persona_id: string | null
          created_at: string
          expires_at: string
          metadata: NonNullable<Json>
          persona_id: string | null
          resource_id: string
          resource_type: string
          token_hash: string
        }
        SetofOptions: {
          from: "*"
          to: "operating_core_public_tokens"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      operating_core_materialize_event_instances: {
        Args: {
          p_event_id: string
          p_horizon_days?: number
          p_now_iso?: string
        }
        Returns: {
          capacity_operativa: number
          created_at: string
          end_time: string
          estado: Database["public"]["Enums"]["operating_core_event_estado"]
          event_id: string
          horizon_days: number
          id: string
          instance_date: string
          lifecycle: Database["public"]["Enums"]["operating_core_instance_lifecycle"]
          metadata: NonNullable<Json>
          recurrence_rule: Json | null
          start_time: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "operating_core_event_instances"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      operating_core_promote_waitlist: {
        Args: { p_event_id: string; p_slot_released?: number }
        Returns: {
          captured_by_persona_id: string | null
          confirmation_mode: Database["public"]["Enums"]["operating_core_registration_confirmation_mode"]
          created_at: string
          estado: Database["public"]["Enums"]["operating_core_registration_estado"]
          event_id: string
          id: string
          persona_id: string
          reason: string | null
          updated_at: string
          version: number
          waitlist_position: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "operating_core_registrations"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      personas_buscar: {
        Args: { p_limit?: number; p_q: string }
        Returns: {
          apellido: string
          email: string
          id: string
          nombre: string
        }[]
      }
      personas_buscar_coincidencias: {
        Args: { p_limite?: number; p_q: string }
        Returns: {
          id: string
        }[]
      }
      personas_con_proximo_paso: {
        Args: { p_ids: string[] }
        Returns: string[]
      }
      personas_fusion_buscar: {
        Args: { p_q: string }
        Returns: {
          apellido: string
          email: string
          id: string
          nombre: string
          tiene_cuenta: boolean
        }[]
      }
      personas_fusion_resumen: { Args: { p_ids: string[] }; Returns: Json }
      personas_fusion_solo_reasigna: {
        Args: { p_new: Json; p_old: Json }
        Returns: boolean
      }
      personas_fusionar: {
        Args: { p_queda: string; p_se_va: string; p_simular?: boolean }
        Returns: Json
      }
      personas_posibles_duplicados: {
        Args: {
          p_apellido: string
          p_cedula?: string
          p_nombre: string
          p_telefono?: string
        }
        Returns: {
          apellido: string
          campus: string
          coincide: string[]
          id: string
          nombre: string
          servicios: number
          tiene_cuenta: boolean
        }[]
      }
      planner_alcance_actor: {
        Args: Record<PropertyKey, never>
        Returns: {
          roles: string[]
          segmentos: string[]
          usuario_id: string
          ve_todo: boolean
        }[]
      }
      planner_banco: {
        Args: { p_temporada_id: string }
        Returns: {
          apellido: string
          conyuge_id: string
          edad: number
          estado_civil: string
          fecha_registro: string
          genero: string
          grupo_actual_id: string
          grupo_actual_nombre: string
          grupo_actual_rol: string
          grupo_actual_segmento_id: string
          grupos_en_temporada: number
          municipio_id: string
          municipio_nombre: string
          nombre: string
          origen_grupo_id: string
          origen_grupo_nombre: string
          origen_lideres: Json
          origen_rol: string
          otras_temporadas: Json
          segmento_sugerido_id: string
          segmento_sugerido_nombre: string
          tiene_direccion: boolean
          usuario_id: string
        }[]
      }
      planner_bloqueos: {
        Args: { p_temporada_id: string }
        Returns: {
          detalle: string
          grupo_id: string
          grupo_nombre: string
          segmento_id: string
          tipo: string
          usuario_id: string
        }[]
      }
      planner_bloqueos_temporada: {
        Args: { p_temporada_id: string }
        Returns: {
          detalle: string
          grupo_id: string
          grupo_nombre: string
          segmento_id: string
          tipo: string
          usuario_id: string
        }[]
      }
      planner_cohorte: { Args: { p_nombre: string }; Returns: string }
      planner_crear_grupo: {
        Args: { p_datos: Json; p_temporada_id: string }
        Returns: Json
      }
      planner_crear_temporada: {
        Args: { p_fecha_fin: string; p_fecha_inicio: string; p_nombre: string }
        Returns: Json
      }
      planner_deshacer_paso: { Args: { p_paso_id: string }; Returns: Json }
      planner_directores_etapa_elegibles: {
        Args: Record<PropertyKey, never>
        Returns: {
          apellido: string
          id: string
          nombre: string
          segmento_id: string
        }[]
      }
      planner_editar_grupo: {
        Args: { p_cambios: Json; p_grupo_id: string }
        Returns: Json
      }
      planner_eliminar_grupo: { Args: { p_grupo_id: string }; Returns: Json }
      planner_estado_publicacion: {
        Args: { p_temporada_id: string }
        Returns: Json
      }
      planner_guardar_cambios: {
        Args: { p_cambios: Json; p_temporada_id: string }
        Returns: Json
      }
      planner_guardar_planificacion: {
        Args: {
          p_grupos: Json
          p_grupos_eliminados?: string[]
          p_temporada_id: string
          p_temporada_origen_id: string
        }
        Returns: Json
      }
      planner_historial: {
        Args: { p_antes?: string; p_limite?: number; p_temporada_id: string }
        Returns: {
          accion: string
          actor_id: string
          actor_nombre: string
          creado_en: string
          descripcion: string
          deshace_paso_id: string
          deshecho_por: string
          deshecho_por_nombre: string
          grupo_ids: string[]
          motivo_no_deshacer: string
          numero: number
          paso_id: string
          puede_deshacer: boolean
          segmentos: Json
          usuario_ids: string[]
        }[]
      }
      planner_lideres_origen: {
        Args: { p_temporada_origen_id: string }
        Returns: {
          lider_id: string
          usuario_id: string
        }[]
      }
      planner_marcar_segmento: {
        Args: {
          p_segmento_id: string
          p_temporada_id: string
          p_terminado: boolean
        }
        Returns: Json
      }
      planner_mover_personas: {
        Args: {
          p_grupo_destino: string
          p_rol: string
          p_temporada_id: string
          p_usuarios: string[]
        }
        Returns: Json
      }
      planner_paso_aplicar: { Args: { p_foto: Json }; Returns: undefined }
      planner_paso_foto: {
        Args: { p_grupos: string[]; p_miembros: Json }
        Returns: Json
      }
      planner_paso_lista: { Args: { p_textos: string[] }; Returns: string }
      planner_paso_motivo_no_deshacer: {
        Args: { p_dirige: boolean; p_paso_id: string; p_usuario_id: string }
        Returns: Record<string, unknown>
      }
      planner_paso_registrar: {
        Args: {
          p_accion: string
          p_actor: string
          p_antes: Json
          p_descripcion: string
          p_deshace_paso_id?: string
          p_despues: Json
          p_grupo_ids: string[]
          p_temporada_id: string
          p_usuario_ids: string[]
        }
        Returns: Json
      }
      planner_paso_validar_grupo: {
        Args: { p_datos: Json; p_grupo_id: string; p_temporada_id: string }
        Returns: Json
      }
      planner_publicar: { Args: { p_temporada_id: string }; Returns: Json }
      planner_publicar_temporada: {
        Args: {
          p_activar?: boolean
          p_temporada_id: string
          p_temporada_origen_id?: string
        }
        Returns: Json
      }
      planner_tablero: {
        Args: { p_temporada_id: string }
        Returns: {
          activo: boolean
          aprendices: Json
          capacidad_maxima: number
          dia_reunion: string
          directores: Json
          estado_aprobacion: string
          estado_ciclo: string
          grupo_id: string
          hora_reunion: string
          lideres: Json
          localidad_id: string
          localidad_municipio_id: string
          localidad_municipio_nombre: string
          localidad_nombre: string
          miembros: Json
          nombre: string
          segmento_id: string
          segmento_nombre: string
        }[]
      }
      planner_temporada_origen: {
        Args: { p_temporada_id: string }
        Returns: string
      }
      planner_temporadas: { Args: Record<PropertyKey, never>; Returns: Json }
      procesar_aprobacion_casa_anfitriona: {
        Args: {
          p_accion: string
          p_auth_id: string
          p_casa_id: string
          p_notas?: string
        }
        Returns: Json
      }
      procesar_revision_ubicacion_casa: {
        Args: {
          p_accion: string
          p_auth_id: string
          p_notas?: string
          p_review_id: string
        }
        Returns: Json
      }
      procesar_solicitud_grupo: {
        Args: {
          p_accion: string
          p_auth_id: string
          p_notas?: string
          p_solicitud_id: string
        }
        Returns: Json
      }
      proximo_paso_ediciones_abiertas: {
        Args: Record<PropertyKey, never>
        Returns: {
          clases: Json
          cupo_restante: number
          edicion_id: string
          fecha_fin: string
          fecha_inicio: string
          hora: string
          indicaciones: string
          lugar: string
          nombre: string
        }[]
      }
      proximo_paso_hecho: { Args: { p_usuario_id: string }; Returns: boolean }
      proximo_paso_nodo: { Args: Record<PropertyKey, never>; Returns: string }
      proximo_paso_puede_marcar: {
        Args: { p_usuario_id: string }
        Returns: boolean
      }
      proximo_paso_puede_ver: {
        Args: { p_usuario_id: string }
        Returns: boolean
      }
      proximo_paso_resumen: { Args: Record<PropertyKey, never>; Returns: Json }
      proximos_cumpleanos_mis_grupos: {
        Args: { p_dias?: number }
        Returns: {
          apellido: string
          dia: number
          grupo_id: string
          grupo_nombre: string
          mes: number
          nombre: string
          proxima: string
          usuario_id: string
        }[]
      }
      proximos_cumpleanos_mis_personas: {
        Args: { p_dias?: number }
        Returns: {
          actual: boolean
          apellido: string
          contexto: string
          nombre: string
          proxima: string
          tipo: string
          usuario_id: string
        }[]
      }
      puede_aprobar_casa_anfitriona: {
        Args: { p_auth_id: string; p_casa_id: string }
        Returns: boolean
      }
      puede_asignar_casa_anfitriona_a_grupo: {
        Args: { p_auth_id: string; p_casa_id: string; p_grupo_id: string }
        Returns: boolean
      }
      puede_cambiar_estado_casa_anfitriona: {
        Args: { p_auth_id: string; p_casa_id: string }
        Returns: boolean
      }
      puede_crear_casa_anfitriona_para: {
        Args: { p_auth_id: string; p_usuario_id: string }
        Returns: boolean
      }
      puede_crear_grupo: {
        Args: { p_auth_id: string; p_segmento_id: string }
        Returns: boolean
      }
      puede_crear_usuario: { Args: { p_auth_id: string }; Returns: boolean }
      puede_editar_casa_anfitriona: {
        Args: { p_auth_id: string; p_casa_id: string }
        Returns: boolean
      }
      puede_editar_direccion: {
        Args: { p_direccion_id: string }
        Returns: boolean
      }
      puede_editar_grupo: {
        Args: { p_auth_id: string; p_grupo_id: string }
        Returns: boolean
      }
      puede_editar_usuario: {
        Args: { p_auth_id: string; p_target_user_id: string }
        Returns: boolean
      }
      puede_gestionar_casas: { Args: { p_auth_id: string }; Returns: boolean }
      puede_gestionar_miembros: {
        Args: { p_auth_id: string; p_grupo_id: string }
        Returns: boolean
      }
      puede_gestionar_relacion_familiar: {
        Args: {
          p_auth_id: string
          p_usuario1_id: string
          p_usuario2_id: string
        }
        Returns: boolean
      }
      puede_ver_asistencia_persona: {
        Args: { p_auth_id: string; p_usuario_id: string }
        Returns: boolean
      }
      puede_ver_casa_anfitriona: {
        Args: { p_auth_id: string; p_casa_id: string }
        Returns: boolean
      }
      puede_ver_debug_toolbar: { Args: { p_auth_id: string }; Returns: boolean }
      puede_ver_direccion: {
        Args: { p_direccion_id: string }
        Returns: boolean
      }
      puede_ver_direccion_casa: {
        Args: { p_casa_id: string }
        Returns: boolean
      }
      puede_ver_grupo: {
        Args: { p_grupo_id: string; p_user_id: string }
        Returns: boolean
      }
      puede_ver_grupo_reporte_asistencia: {
        Args: { p_auth_id: string; p_grupo_id: string }
        Returns: boolean
      }
      puede_ver_relacion_familiar: {
        Args: {
          p_auth_id: string
          p_usuario1_id: string
          p_usuario2_id: string
        }
        Returns: boolean
      }
      puede_ver_usuario: {
        Args: { p_target_user_id: string; p_viewer_id: string }
        Returns: boolean
      }
      puede_ver_usuario_ficha: {
        Args: { p_auth_id: string; p_target_user_id: string }
        Returns: boolean
      }
      receso_cubre: {
        Args: {
          p_ambito: string
          p_campus: string
          p_equipo: string
          p_fecha: string
        }
        Returns: boolean
      }
      recesos_eliminar: { Args: { p_id: string }; Returns: string }
      recesos_equipos_ambito: { Args: { p_ambito: string }; Returns: string[] }
      recesos_equipos_dirigidos: {
        Args: { p_ambito: string }
        Returns: string[]
      }
      recesos_guardar: {
        Args: {
          p_ambito: string
          p_campus?: string
          p_equipo?: string
          p_fecha_fin: string
          p_fecha_inicio: string
          p_id?: string
          p_motivo: string
          p_segmento?: string
        }
        Returns: string
      }
      recesos_listar: { Args: { p_ambito: string }; Returns: Json }
      record_support_external_inbound_update: {
        Args: {
          p_author_usuario_id: string
          p_idempotency_key: string
          p_is_internal: boolean
          p_message_body: string
          p_ticket_id: string
        }
        Returns: {
          duplicate: boolean
          event_id: string
          message_id: string
        }[]
      }
      registrar_asistencia: {
        Args: {
          p_asistencias?: Json
          p_auth_id: string
          p_conteo_visitantes?: number
          p_descripcion?: string
          p_fecha: string
          p_forzar_edicion?: boolean
          p_grupo_id: string
          p_hora?: string
          p_motivo_no_reunion?: string
          p_no_hubo_reunion?: boolean
          p_notas?: string
          p_notas_privadas_lider?: string
          p_puntos_oracion?: string
          p_tema?: string
        }
        Returns: Json
      }
      reserva_publica_consumir: {
        Args: {
          p_accion: string
          p_clave: string
          p_ip_hash: string
          p_max_clave: number
          p_max_global: number
          p_max_ip: number
          p_ventana_clave: string
          p_ventana_global: string
          p_ventana_ip: string
        }
        Returns: boolean
      }
      resumen_dashboard_admin: { Args: { p_campus_id?: string }; Returns: Json }
      revoke_support_capability: {
        Args: { p_capability: string; p_target_usuario_id: string }
        Returns: undefined
      }
      roles_derivados_reparar: {
        Args: { p_quitar_lider: string[] }
        Returns: undefined
      }
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      soporte_resumen: { Args: Record<PropertyKey, never>; Returns: Json }
      sugerir_nombre_grupo: {
        Args: {
          p_segmento_id: string
          p_temporada_id: string
          p_ubicacion: string
        }
        Returns: string
      }
      taller_emit_overdue_event: {
        Args: { p_current_date?: string; p_taller_id: string }
        Returns: number
      }
      taller_es_corto_plazo: { Args: { p_taller: string }; Returns: boolean }
      talleres_abrir_igual: {
        Args: { p_edicion_id: string; p_motivo?: string }
        Returns: Json
      }
      talleres_agregar_taller_a_temporada: {
        Args: { p_taller_id: string; p_temporada_id: string }
        Returns: Json
      }
      talleres_anular_recuperacion: { Args: { p_id: string }; Returns: Json }
      talleres_asignar_inscripciones_a_grupo: {
        Args: { p_grupo_id: string; p_inscripcion_ids: string[] }
        Returns: Json
      }
      talleres_avisame_lugar_agregar: {
        Args: {
          p_edicion_id: string
          p_email: string
          p_ip_hash: string
          p_nombre: string
        }
        Returns: Json
      }
      talleres_avisame_lugar_contar: {
        Args: { p_edicion_ids: string[] }
        Returns: {
          edicion_id: string
          pendientes: number
        }[]
      }
      talleres_avisame_notificar: {
        Args: { p_edicion_id: string }
        Returns: number
      }
      talleres_aviso_activo: {
        Args: { p_taller_id: string; p_tipo: string }
        Returns: boolean
      }
      talleres_aviso_detalles: { Args: { p_edicion_id: string }; Returns: Json }
      talleres_aviso_detalles_texto: {
        Args: { p_detalles: Json }
        Returns: string
      }
      talleres_aviso_emitir: {
        Args: {
          p_asunto: string
          p_clave: string
          p_cta?: string
          p_cuerpo: string
          p_datos: Json
          p_edicion_id: string
          p_email?: string
          p_nombre?: string
          p_persona_id: string
          p_taller_id: string
          p_tipo: string
          p_titulo: string
          p_url: string
        }
        Returns: boolean
      }
      talleres_aviso_fecha: { Args: { p_dia: string }; Returns: string }
      talleres_aviso_grupo_info: { Args: { p_grupo_id: string }; Returns: Json }
      talleres_aviso_hora: { Args: { p_hora: string }; Returns: string }
      talleres_aviso_inscripcion: {
        Args: { p_evento: string; p_inscripcion_id: string; p_motivo?: string }
        Returns: number
      }
      talleres_aviso_texto_guardar: {
        Args: {
          p_asunto: string
          p_clase_id: string
          p_mensaje: string
          p_taller_id: string
          p_tipo: string
        }
        Returns: Json
      }
      talleres_aviso_texto_render: {
        Args: { p_datos: Json; p_plantilla: string }
        Returns: string
      }
      talleres_aviso_texto_restaurar: {
        Args: { p_clase_id?: string; p_taller_id: string; p_tipo: string }
        Returns: boolean
      }
      talleres_aviso_textos_puede: {
        Args: { p_escribir: boolean; p_taller_id: string }
        Returns: boolean
      }
      talleres_aviso_variables: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      talleres_avisos_config_guardar: {
        Args: { p_activo: boolean; p_taller_id: string; p_tipo: string }
        Returns: Json
      }
      talleres_avisos_envios_reclamar: {
        Args: { p_limite?: number; p_tope_diario?: number }
        Returns: {
          asunto: string
          clave: string
          datos: Json
          email: string
          id: string
          intentos: number
          nombre: string
          tipo: string
        }[]
      }
      talleres_avisos_envios_resultado: {
        Args: { p_error?: string; p_id: string; p_ok: boolean }
        Returns: undefined
      }
      talleres_avisos_limpiar: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      talleres_avisos_panel: { Args: { p_taller_id: string }; Returns: Json }
      talleres_avisos_recordatorios_encolar: {
        Args: { p_ahora?: string }
        Returns: number
      }
      talleres_buscar_pareja_por_cedula: {
        Args: { p_cedula: string; p_edicion_id: string }
        Returns: Json
      }
      talleres_buscar_personas: {
        Args: { p_limit?: number; p_q: string }
        Returns: {
          apellido: string
          email: string
          id: string
          nombre: string
        }[]
      }
      talleres_cedula_pareja_normalizada: {
        Args: { p_cedula: string }
        Returns: string
      }
      talleres_cerrar_clase: { Args: { p_sesion_id: string }; Returns: Json }
      talleres_cerrar_confirmaciones_vencidas: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      talleres_cerrar_edicion: { Args: { p_edicion_id: string }; Returns: Json }
      talleres_certificado_firmantes: {
        Args: { p_firmantes: Json }
        Returns: Json
      }
      talleres_cierre_resultados: {
        Args: { p_edicion_id: string }
        Returns: {
          clases_presente: number
          clases_total: number
          companero_nombre: string
          grupo_id: string
          grupo_nombre: string
          inscripcion_id: string
          minimo: number
          persona_id: string
          persona_nombre: string
          resultado: string
        }[]
      }
      talleres_codigo_certificado: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      talleres_cohorte_equipo_personas: {
        Args: { p_cohorte_id: string }
        Returns: {
          activo: boolean
          apellido: string
          grupo_id: string
          nombre: string
          persona_id: string
          rol: string
        }[]
      }
      talleres_confirmar_cambio_fecha: {
        Args: {
          p_inscripcion_id: string
          p_motivo?: string
          p_respuesta: string
        }
        Returns: Json
      }
      talleres_confirmar_por_telefono: {
        Args: { p_inscripcion_id: string }
        Returns: Json
      }
      talleres_conyuge_unico: {
        Args: { p_persona_id: string }
        Returns: string
      }
      talleres_coord_inscripciones_personas: {
        Args: { p_inscripcion_ids: string[] }
        Returns: {
          comp_apellido: string
          comp_nombre: string
          companero_id: string
          inscripcion_id: string
          persona_principal_id: string
          pp_apellido: string
          pp_email: string
          pp_nombre: string
        }[]
      }
      talleres_crear_edicion: {
        Args: {
          p_adelantar?: number
          p_fecha_inicio?: string
          p_taller_id: string
          p_temporada_id?: string
        }
        Returns: Json
      }
      talleres_crear_temporada: {
        Args: {
          p_equipo_id: string
          p_fecha_apertura: string
          p_fecha_cierre: string
          p_nombre: string
          p_taller_ids?: string[]
        }
        Returns: Json
      }
      talleres_cupo_edicion: {
        Args: { p_edicion_id: string }
        Returns: {
          cupo: number
          disponibles: number
          ocupados: number
          sobre_cupo: number
          unidad: string
        }[]
      }
      talleres_cupo_edicion_calculo: {
        Args: { p_edicion_id: string }
        Returns: {
          cupo: number
          disponibles: number
          ocupados: number
          sobre_cupo: number
        }[]
      }
      talleres_edicion_bajo_minimo: {
        Args: { p_edicion_id: string }
        Returns: boolean
      }
      talleres_editar_clase: {
        Args: {
          p_fecha_programada: string
          p_sesion_id: string
          p_tema: string
        }
        Returns: Json
      }
      talleres_editar_grupo: {
        Args: { p_capacidad: number; p_grupo_id: string; p_nombre: string }
        Returns: Json
      }
      talleres_emitir_certificado_persona: {
        Args: {
          p_codigo?: string
          p_edicion_id: string
          p_firmantes_snapshot: Json
          p_inscripcion_id: string
          p_nombre_pareja: string
          p_nombre_participante: string
          p_nombre_taller: string
          p_persona_id: string
        }
        Returns: Json
      }
      talleres_enviar_reporte: {
        Args: { p_grupo_id: string; p_observaciones?: string }
        Returns: Json
      }
      talleres_equipo_de_cohorte: {
        Args: { p_cohorte_id: string }
        Returns: string
      }
      talleres_equipo_de_edicion: {
        Args: { p_edicion_id: string }
        Returns: string
      }
      talleres_equipo_de_grupo: {
        Args: { p_grupo_id: string }
        Returns: string
      }
      talleres_equipo_de_inscripcion: {
        Args: { p_inscripcion_id: string }
        Returns: string
      }
      talleres_equipo_de_plantilla_grupo: {
        Args: { p_plantilla_grupo_id: string }
        Returns: string
      }
      talleres_equipo_de_reporte: {
        Args: { p_reporte_id: string }
        Returns: string
      }
      talleres_equipo_de_solicitud: {
        Args: { p_grupo_asignacion_id: string; p_inscripcion_id: string }
        Returns: string
      }
      talleres_equipo_de_temporada: {
        Args: { p_temporada_id: string }
        Returns: string
      }
      talleres_es_miembro_del_grupo: {
        Args: { p_grupo_id: string }
        Returns: boolean
      }
      talleres_es_servidor_activo_del_taller: {
        Args: { p_persona_id: string; p_taller_id: string }
        Returns: boolean
      }
      talleres_estado_efectivo:
        | {
            Args: {
              p_edicion: Omit<
                Database["public"]["Tables"]["taller_ediciones"]["Row"],
                Database["public"]["Tables"]["taller_ediciones"]["ComputedFields"]
              >
            }
            Returns: string
          }
        | { Args: { p_edicion_id: string }; Returns: string }
      talleres_fin_del_dia: { Args: { p_dia: string }; Returns: string }
      talleres_grupo_equipo_personas: {
        Args: { p_grupo_id: string }
        Returns: {
          activo: boolean
          apellido: string
          asignacion_id: string
          nombre: string
          persona_id: string
          rol: string
        }[]
      }
      talleres_hoy: { Args: Record<PropertyKey, never>; Returns: string }
      talleres_iglesia_resumen: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      talleres_inscribir_sobre_cupo: {
        Args: {
          p_companero_id?: string
          p_edicion_id: string
          p_persona_id: string
        }
        Returns: Json
      }
      talleres_inscribirme: {
        Args: { p_edicion_id: string; p_pareja?: Json }
        Returns: Json
      }
      talleres_inscripcion_crear_core: {
        Args: {
          p_companero_id: string
          p_conyuge_descartado: boolean
          p_edicion_id: string
          p_origen: string
          p_pareja_origen: string
          p_por_verificar: boolean
          p_principal_id: string
          p_vinculo: string
        }
        Returns: Json
      }
      talleres_inscripciones_sobre_cupo_personas: {
        Args: { p_inscripcion_ids: string[] }
        Returns: {
          inscripcion_id: string
          sobre_cupo_en: string
          sobre_cupo_por_apellido: string
          sobre_cupo_por_nombre: string
        }[]
      }
      talleres_instanciar_edicion: {
        Args: {
          p_fecha_inicio: string
          p_nombre: string
          p_sesiones_fallback?: number
          p_taller_id: string
          p_temporada_id: string
        }
        Returns: Json
      }
      talleres_mi_conyuge_registrado: {
        Args: Record<PropertyKey, never>
        Returns: {
          apellido: string
          foto_perfil_url: string
          nombre: string
        }[]
      }
      talleres_mi_liderazgo_resumen: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      talleres_minimo_aprobados: {
        Args: { p_edicion_id: string }
        Returns: number
      }
      talleres_minimo_panel: { Args: { p_edicion_id: string }; Returns: Json }
      talleres_mis_cambios_de_fecha: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      talleres_mis_permisos: { Args: { p_equipo_id: string }; Returns: Json }
      talleres_mis_talleres_inicio: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      talleres_mover_plantilla_clase: {
        Args: { p_clase_id: string; p_direccion: string }
        Returns: Json
      }
      talleres_nodo_en_arbol: {
        Args: { p_nodo: string; p_raiz: string }
        Returns: boolean
      }
      talleres_pareja_por_cedula: {
        Args: {
          p_actor_id: string
          p_cedula_normalizada: string
          p_edicion_id: string
        }
        Returns: string
      }
      talleres_pendientes_resumen: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      talleres_persona_activa_en_edicion: {
        Args: { p_edicion_id: string; p_persona_id: string }
        Returns: boolean
      }
      talleres_plantilla_facilitadores_personas: {
        Args: { p_taller_id: string }
        Returns: {
          apellido: string
          nombre: string
          persona_id: string
          plantilla_grupo_id: string
          rol: string
        }[]
      }
      talleres_por_taller_resumen: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      talleres_previsualizar_cierre: {
        Args: { p_edicion_id: string }
        Returns: Json
      }
      talleres_primeras_clases: {
        Args: { p_edicion_ids: string[] }
        Returns: {
          edicion_id: string
          fecha: string
        }[]
      }
      talleres_publico_catalogo: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      talleres_publico_taller: { Args: { p_slug: string }; Returns: Json }
      talleres_publico_taller_json: {
        Args: { p_taller_id: string }
        Returns: Json
      }
      talleres_quitar_taller_de_temporada: {
        Args: { p_taller_id: string; p_temporada_id: string }
        Returns: Json
      }
      talleres_refrescar_estados: {
        Args: { p_taller_id?: string }
        Returns: number
      }
      talleres_registrar_asistencia: {
        Args: { p_marcas: Json; p_sesion_id: string }
        Returns: Json
      }
      talleres_registrar_recuperacion: {
        Args: {
          p_dada_por?: string
          p_fecha: string
          p_nota?: string
          p_persona_id: string
          p_sesion_id: string
        }
        Returns: Json
      }
      talleres_reprogramacion_persona: {
        Args: { p_edicion_id: string }
        Returns: {
          reprogramacion_motivo: string
          reprogramada_en: string
          reprogramada_por_apellido: string
          reprogramada_por_nombre: string
        }[]
      }
      talleres_reprogramar_edicion: {
        Args: {
          p_cierre_inscripcion?: string
          p_edicion_id: string
          p_fecha_inicio?: string
          p_motivo?: string
        }
        Returns: Json
      }
      talleres_reprogramar_edicion_mover: {
        Args: {
          p_cierre_inscripcion: string
          p_edicion: Omit<
            Database["public"]["Tables"]["taller_ediciones"]["Row"],
            Database["public"]["Tables"]["taller_ediciones"]["ComputedFields"]
          >
          p_fecha_inicio: string
          p_motivo: string
        }
        Returns: Json
      }
      talleres_reserva_avisos_retirar: {
        Args: { p_edicion_id: string; p_persona_id: string }
        Returns: undefined
      }
      talleres_reserva_codigo_envio: {
        Args: { p_aviso_texto: string; p_codigo_id: string }
        Returns: Json
      }
      talleres_reserva_codigo_reenviar: {
        Args: {
          p_aviso_texto?: string
          p_codigo_hash_nuevo: string
          p_codigo_id: string
          p_ip_hash: string
        }
        Returns: Json
      }
      talleres_reserva_codigo_verificar: {
        Args: {
          p_codigo_hash: string
          p_codigo_id: string
          p_ip_hash: string
          p_token_hash: string
        }
        Returns: Json
      }
      talleres_reserva_crear: {
        Args: { p_datos: Json; p_edicion_id: string; p_ip_hash: string }
        Returns: Json
      }
      talleres_reserva_edicion_publica: {
        Args: { p_edicion_id: string }
        Returns: boolean
      }
      talleres_reserva_email_mascara: {
        Args: { p_email: string }
        Returns: string
      }
      talleres_reserva_es_menor: {
        Args: { p_persona_id: string }
        Returns: boolean
      }
      talleres_reserva_ficha: {
        Args: { p_contacto_requerido: boolean; p_ficha: Json }
        Returns: Json
      }
      talleres_reserva_ficha_crear: {
        Args: { p_estado_civil: string; p_ficha: Json }
        Returns: string
      }
      talleres_reserva_identificar: {
        Args: {
          p_aviso_texto?: string
          p_cedula: string
          p_codigo_hash: string
          p_edicion_id: string
          p_ip_hash: string
        }
        Returns: Json
      }
      talleres_resolver_solicitud_retiro: {
        Args: { p_accion: string; p_motivo?: string; p_solicitud_id: string }
        Returns: Json
      }
      talleres_rol_en_grupo: { Args: { p_grupo_id: string }; Returns: string }
      talleres_servidores_del_taller: {
        Args: { p_taller_id: string }
        Returns: {
          apellido: string
          equipo_label: string
          nombre: string
          persona_id: string
          rol_servicio: string
        }[]
      }
      talleres_suspender_edicion: {
        Args: {
          p_edicion_id: string
          p_mensaje?: string
          p_motivo?: string
          p_nueva_fecha_inicio: string
          p_nuevo_cierre?: string
        }
        Returns: Json
      }
      tiene_rol_de_liderazgo: { Args: { p_auth_id: string }; Returns: boolean }
      uno_a_uno_acceso: { Args: Record<PropertyKey, never>; Returns: Json }
      uno_a_uno_acuerdo_editar: {
        Args: {
          p_fecha_limite: string
          p_id: string
          p_responsables: string[]
          p_texto: string
        }
        Returns: undefined
      }
      uno_a_uno_acuerdo_estado: {
        Args: { p_estado: string; p_id: string; p_motivo?: string }
        Returns: undefined
      }
      uno_a_uno_acuerdos_crear: {
        Args: { p_acuerdos: Json; p_autor: string; p_uno_a_uno_id: string }
        Returns: undefined
      }
      uno_a_uno_agendar: {
        Args: {
          p_con_conyuge_dirigido?: boolean
          p_con_conyuge_lider?: boolean
          p_dirigido_id: string
          p_fecha_hora: string
          p_lugar?: string
        }
        Returns: string
      }
      uno_a_uno_cancelar: {
        Args: { p_id: string; p_motivo?: string }
        Returns: undefined
      }
      uno_a_uno_config_guardar: {
        Args: { p_dias: number; p_direcciones?: Json }
        Returns: undefined
      }
      uno_a_uno_config_leer: { Args: Record<PropertyKey, never>; Returns: Json }
      uno_a_uno_crear: {
        Args: {
          p_celebracion?: string
          p_con_conyuge_dirigido?: boolean
          p_con_conyuge_lider?: boolean
          p_dirigido: string
          p_estado: string
          p_fecha_hora: string
          p_lider: string
          p_lugar: string
          p_nota_privada: string
          p_resumen: string
        }
        Returns: string
      }
      uno_a_uno_dias_esperados_de: {
        Args: { p_usuario: string }
        Returns: number
      }
      uno_a_uno_dias_esperados_en: {
        Args: { p_direcciones: string[] }
        Returns: number
      }
      uno_a_uno_dirigidos_de: {
        Args: { p_usuario: string }
        Returns: {
          contextos: string[]
          usuario_id: string
        }[]
      }
      uno_a_uno_iglesia_resumen: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      uno_a_uno_linea_pastor_ajustar: {
        Args: { p_incluido: boolean; p_pastor: string; p_persona: string }
        Returns: undefined
      }
      uno_a_uno_linea_pastor_leer: {
        Args: { p_pastor: string }
        Returns: {
          apellido: string
          contexto: string
          incluido: boolean
          nombre: string
          origen: string
          persona_id: string
        }[]
      }
      uno_a_uno_lineas_pastor: {
        Args: { p_pastor?: string }
        Returns: {
          contexto: string
          incluido: boolean
          origen: string
          pastor_id: string
          persona_id: string
        }[]
      }
      uno_a_uno_pastores: {
        Args: Record<PropertyKey, never>
        Returns: {
          apellido: string
          nombre: string
          usuario_id: string
        }[]
      }
      uno_a_uno_recordatorios_encolar: {
        Args: { p_ahora?: string }
        Returns: number
      }
      uno_a_uno_recordatorios_reclamar: {
        Args: { p_personas?: number; p_tope_diario?: number }
        Returns: {
          con_quien: Json
          email: string
          fecha_hora: string
          id: string
          intentos: number
          lado: string
          lugar: string
          nombre: string
          uno_a_uno_id: string
          usuario_id: string
        }[]
      }
      uno_a_uno_recordatorios_resultado: {
        Args: { p_error?: string; p_id: string; p_ok: boolean }
        Returns: undefined
      }
      uno_a_uno_registrar: {
        Args: {
          p_acuerdos?: Json
          p_celebracion?: string
          p_fecha_hora?: string
          p_id: string
          p_nota_privada?: string
          p_resumen: string
        }
        Returns: undefined
      }
      uno_a_uno_registrar_sin_agenda: {
        Args: {
          p_acuerdos?: Json
          p_celebracion?: string
          p_con_conyuge_dirigido?: boolean
          p_con_conyuge_lider?: boolean
          p_dirigido_id: string
          p_fecha_hora: string
          p_lugar?: string
          p_nota_privada?: string
          p_resumen: string
        }
        Returns: string
      }
      uno_a_uno_relaciones: {
        Args: Record<PropertyKey, never>
        Returns: {
          contexto: string
          dirigido_id: string
          lider_id: string
        }[]
      }
      uno_a_uno_reprogramar: {
        Args: { p_fecha_hora: string; p_id: string; p_lugar?: string }
        Returns: undefined
      }
      uno_a_uno_segmentos_resumen: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      uno_a_uno_supervisados_de: {
        Args: { p_usuario: string }
        Returns: {
          usuario_id: string
        }[]
      }
      uno_a_uno_supervision: {
        Args: { p_desde?: string; p_hasta?: string }
        Returns: {
          acuerdos: Json
          cancelado_en: string
          celebracion: string
          dirigidos: Json
          estado: string
          fecha_hora: string
          id: string
          lideres: Json
          lugar: string
          motivo_cancelacion: string
          realizado_en: string
          resumen: string
        }[]
      }
      uno_a_uno_supervision_cargos: {
        Args: { p_caller: string; p_todo: boolean }
        Returns: {
          contexto: string
          dirigido_id: string
          en_cadena: boolean
          fila_id: string
          fila_ids: string[]
          fila_rango: number
          lider_id: string
        }[]
      }
      uno_a_uno_supervision_lider: {
        Args: { p_dias?: number; p_fila?: string; p_lider: string }
        Returns: {
          acuerdos_cumplidos: number
          acuerdos_vencian: number
          lideres: Json
          personas: Json
          uno_a_uno_ids: string[]
        }[]
      }
      uno_a_uno_supervision_lideres: {
        Args: { p_dias?: number }
        Returns: {
          acuerdos_pendientes: number
          acuerdos_vencidos: number
          acuerdos_vencidos_ids: string[]
          agendados: number
          apellido: string
          atrasado: boolean
          contextos: string[]
          dias_esperados: number
          dirigidos: number
          fila_id: string
          nombre: string
          pareja: Json
          rango: number
          realizados: number
          rol: string
          ubicaciones: Json
          ultimo_realizado: string
          usuario_id: string
        }[]
      }
      uno_a_uno_ubicaciones: {
        Args: Record<PropertyKey, never>
        Returns: {
          area: string
          area_id: string
          direccion: string
          direccion_id: string
          equipo: string
          equipo_id: string
          lider_id: string
        }[]
      }
      update_support_ticket_status: {
        Args: { p_status: string; p_ticket_id: string }
        Returns: undefined
      }
      update_support_ticket_status_with_outbox: {
        Args: { p_status: string; p_ticket_id: string }
        Returns: Json
      }
      usuarios_lista_filtrada: {
        Args: {
          p_auth_id: string
          p_busqueda: string
          p_campus_id: string
          p_con_cuenta: boolean
          p_con_email: boolean
          p_con_telefono: boolean
          p_contexto_relacion: boolean
          p_en_grupo: boolean
          p_nuevos_dias: number
          p_roles_filtro: string[]
        }
        Returns: {
          apellido: string
          auth_id: string
          cedula: string
          email: string
          fecha_registro: string
          foto_perfil_url: string
          id: string
          nombre: string
          rol_nombre_interno: string
          rol_nombre_visible: string
          telefono: string
        }[]
      }
      verificar_certificado_publico: {
        Args: { p_codigo: string }
        Returns: {
          codigo_verificacion: string
          fecha_completitud: string
          firmantes_snapshot: Json
          id: string
          nombre_pareja_snapshot: string
          nombre_participante_snapshot: string
          nombre_taller_snapshot: string
          persona_id: string
          taller_id: string
        }[]
      }
      vinculo_pendiente_puede_resolver: {
        Args: { p_actor: string; p_ficha: string }
        Returns: boolean
      }
      vinculo_pendiente_resolver: {
        Args: { p_aprobar: boolean; p_id: string }
        Returns: Json
      }
      vinculos_pendientes_listar: {
        Args: Record<PropertyKey, never>
        Returns: {
          cedula_enmascarada: string
          correo_solicitante: string
          creado_en: string
          ficha_id: string
          id: string
          nombre_enmascarado: string
        }[]
      }
    }
    Enums: {
      dream_team_estado:
        | "postulado"
        | "en_orientacion"
        | "activo"
        | "en_pausa"
        | "inactivo"
        | "retirado"
      dream_team_obligatoriedad: "requerido" | "opcional" | "no_aplica"
      dream_team_requisito_estado:
        | "pendiente"
        | "completado"
        | "vencido"
        | "no_aplica"
      dream_team_requisito_tipo:
        | "documento"
        | "capacitacion"
        | "entrevista"
        | "firma"
        | "otro"
      dream_team_transicion_motivo:
        | "admin_asignacion"
        | "admin_promocion"
        | "admin_pausa"
        | "admin_reactivacion"
        | "admin_retiro"
        | "reasignacion"
        | "requisito_vencido"
        | "gdv_liderazgo_removed"
        | "auto_pausa"
        | "otro"
      enum_dia_semana:
        | "Lunes"
        | "Martes"
        | "Miércoles"
        | "Jueves"
        | "Viernes"
        | "Sábado"
        | "Domingo"
      enum_estado_civil:
        | "Soltero"
        | "Casado"
        | "Divorciado"
        | "Viudo"
        | "No especificado"
      enum_genero: "Masculino" | "Femenino" | "Otro"
      enum_rol_grupo: "Líder" | "Colíder" | "Miembro"
      enum_tipo_lider: "director_general" | "director_etapa"
      enum_tipo_relacion:
        | "conyuge"
        | "padre"
        | "hijo"
        | "tutor"
        | "hermano"
        | "otro_familiar"
        | "abuelo"
        | "tio"
      operating_core_capacity_source: "base" | "override"
      operating_core_event_estado: "active" | "cancelled"
      operating_core_event_kind:
        | "service"
        | "group_meeting"
        | "workshop"
        | "activity"
        | "custom"
      operating_core_form_lifecycle: "draft" | "published" | "archived"
      operating_core_instance_lifecycle:
        | "scheduled"
        | "ongoing"
        | "completed"
        | "cancelled"
      operating_core_notification_outbox_status:
        | "pending"
        | "processing"
        | "dispatched"
        | "failed"
      operating_core_participation_kind:
        | "visitor_capture"
        | "registration"
        | "cancellation"
        | "check_in"
        | "check_out"
        | "attendance"
        | "attendance_update"
        | "service_assignment"
        | "requirement_update"
        | "transition"
        | "document_received"
        | "pastoral_one_on_one_logged"
        | "pastoral_one_on_one_completed"
        | "pastoral_one_on_one_cancelled"
        | "pastoral_one_on_one_note_logged"
        | "pastoral_one_on_one_followup_set"
        | "pastoral_one_on_one_followup_completed"
        | "pastoral_one_on_one_step_validated"
        | "pastoral_triada_formed"
        | "pastoral_triada_member_added"
        | "pastoral_triada_member_removed"
        | "pastoral_triada_disbanded"
        | "pastoral_triada_step_suggested"
        | "pastoral_triada_step_validated"
        | "pastoral_crisis_detected"
      operating_core_participation_status:
        | "recorded"
        | "corrected"
        | "superseded"
        | "rejected"
      operating_core_recurrence_freq: "daily" | "weekly" | "monthly" | "yearly"
      operating_core_registration_confirmation_mode: "automatic" | "manual"
      operating_core_registration_estado:
        | "pendiente"
        | "confirmada"
        | "asistida"
        | "no_asistio"
        | "cancelada"
        | "rechazada"
      operating_core_service_estado: "active" | "disabled" | "removed"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      dream_team_estado: [
        "postulado",
        "en_orientacion",
        "activo",
        "en_pausa",
        "inactivo",
        "retirado",
      ],
      dream_team_obligatoriedad: ["requerido", "opcional", "no_aplica"],
      dream_team_requisito_estado: [
        "pendiente",
        "completado",
        "vencido",
        "no_aplica",
      ],
      dream_team_requisito_tipo: [
        "documento",
        "capacitacion",
        "entrevista",
        "firma",
        "otro",
      ],
      dream_team_transicion_motivo: [
        "admin_asignacion",
        "admin_promocion",
        "admin_pausa",
        "admin_reactivacion",
        "admin_retiro",
        "reasignacion",
        "requisito_vencido",
        "gdv_liderazgo_removed",
        "auto_pausa",
        "otro",
      ],
      enum_dia_semana: [
        "Lunes",
        "Martes",
        "Miércoles",
        "Jueves",
        "Viernes",
        "Sábado",
        "Domingo",
      ],
      enum_estado_civil: [
        "Soltero",
        "Casado",
        "Divorciado",
        "Viudo",
        "No especificado",
      ],
      enum_genero: ["Masculino", "Femenino", "Otro"],
      enum_rol_grupo: ["Líder", "Colíder", "Miembro"],
      enum_tipo_lider: ["director_general", "director_etapa"],
      enum_tipo_relacion: [
        "conyuge",
        "padre",
        "hijo",
        "tutor",
        "hermano",
        "otro_familiar",
        "abuelo",
        "tio",
      ],
      operating_core_capacity_source: ["base", "override"],
      operating_core_event_estado: ["active", "cancelled"],
      operating_core_event_kind: [
        "service",
        "group_meeting",
        "workshop",
        "activity",
        "custom",
      ],
      operating_core_form_lifecycle: ["draft", "published", "archived"],
      operating_core_instance_lifecycle: [
        "scheduled",
        "ongoing",
        "completed",
        "cancelled",
      ],
      operating_core_notification_outbox_status: [
        "pending",
        "processing",
        "dispatched",
        "failed",
      ],
      operating_core_participation_kind: [
        "visitor_capture",
        "registration",
        "cancellation",
        "check_in",
        "check_out",
        "attendance",
        "attendance_update",
        "service_assignment",
        "requirement_update",
        "transition",
        "document_received",
        "pastoral_one_on_one_logged",
        "pastoral_one_on_one_completed",
        "pastoral_one_on_one_cancelled",
        "pastoral_one_on_one_note_logged",
        "pastoral_one_on_one_followup_set",
        "pastoral_one_on_one_followup_completed",
        "pastoral_one_on_one_step_validated",
        "pastoral_triada_formed",
        "pastoral_triada_member_added",
        "pastoral_triada_member_removed",
        "pastoral_triada_disbanded",
        "pastoral_triada_step_suggested",
        "pastoral_triada_step_validated",
        "pastoral_crisis_detected",
      ],
      operating_core_participation_status: [
        "recorded",
        "corrected",
        "superseded",
        "rejected",
      ],
      operating_core_recurrence_freq: ["daily", "weekly", "monthly", "yearly"],
      operating_core_registration_confirmation_mode: ["automatic", "manual"],
      operating_core_registration_estado: [
        "pendiente",
        "confirmada",
        "asistida",
        "no_asistio",
        "cancelada",
        "rechazada",
      ],
      operating_core_service_estado: ["active", "disabled", "removed"],
    },
  },
} as const
