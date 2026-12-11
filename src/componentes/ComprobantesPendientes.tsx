import { useCallback, useEffect, useState } from 'react'
import {
  listarComprobantesPendientes,
  resolverComprobante,
  urlComprobante,
} from '../servicios/comprobantes'
import type { ComprobanteConAlumna } from '../servicios/comprobantes'
import { fechaCompleta, proximoVencimiento } from '../cuenta'
import { registrarPago } from '../servicios/clientes'
import { hoyIso } from '../fechas'
import { PRECIOS_MENSUALES } from '../config/precios'
import { nombreCompleto } from '../personas'
import EnlaceWhatsApp from './EnlaceWhatsApp'

// Lo que mandaron las alumnas para que el estudio confirme: se abre el comprobante y, con un solo
// toque en Aprobar, se registra el pago y queda al día: el vencimiento pasa solo al período siguiente
// (30 días contando desde que empezó). El monto sale del plan de la clienta si lo tiene cargado.
// Si no corresponde, se rechaza.
export default function ComprobantesPendientes({ onCambio }: { onCambio: () => void }) {
  const [lista, setLista] = useState<ComprobanteConAlumna[]>([])
  const [error, setError] = useState('')
  const [aprobando, setAprobando] = useState<string | null>(null)
  const [aviso, setAviso] = useState('')

  const cargar = useCallback(async () => {
    try {
      setLista(await listarComprobantesPendientes())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los comprobantes.')
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  if (lista.length === 0 && !error) return null

  const ver = async (c: ComprobanteConAlumna) => {
    setError('')
    try {
      window.open(await urlComprobante(c.ruta), '_blank', 'noopener')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo abrir el comprobante.')
    }
  }

  const aprobar = async (c: ComprobanteConAlumna) => {
    setError('')
    setAviso('')
    setAprobando(c.id)
    try {
      const cliente = {
        al_dia_hasta: c.perfiles?.al_dia_hasta ?? null,
        abono_fecha_cargada: c.perfiles?.abono_fecha_cargada,
      }
      const hasta = proximoVencimiento(cliente, hoyIso())
      const plan = PRECIOS_MENSUALES.find((p) => p.clasesPorSemana === c.perfiles?.clases_por_semana)
      await registrarPago({
        alumnaId: c.alumna_id,
        monto: plan ? Number(plan.precio.replace(/\D/g, '')) : null,
        medio: 'transferencia',
        nota: 'Comprobante aprobado',
        hasta,
      })
      await resolverComprobante(c.id, 'aprobado')
      setAviso(`Pago aprobado: ${c.perfiles ? nombreCompleto(c.perfiles) : 'la alumna'} queda al día hasta el ${fechaCompleta(hasta)}.`)
      await cargar()
      onCambio()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo aprobar.')
    } finally {
      setAprobando(null)
    }
  }

  const rechazar = async (c: ComprobanteConAlumna) => {
    if (!window.confirm('¿Rechazar este comprobante? La alumna sigue sin estar al día.')) return
    setError('')
    try {
      await resolverComprobante(c.id, 'rechazado')
      await cargar()
      onCambio()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo rechazar.')
    }
  }

  return (
    <section className="comprobantes-pendientes">
      <h3>Pagos para confirmar ({lista.length})</h3>
      {error && <p className="mensaje-error">{error}</p>}
      {aviso && <p className="mensaje-ok">{aviso}</p>}
      <ul>
        {lista.map((c) => {
          const nombre = c.perfiles ? nombreCompleto(c.perfiles) : 'Alumna'
          return (
            <li key={c.id}>
              <div className="comprobante-datos">
                <strong>{nombre}</strong>
                <span className="turno-detalle">
                  {new Date(c.creado_en).toLocaleString('es-AR', {
                    day: 'numeric',
                    month: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                  {c.nota ? ` · ${c.nota}` : ''}
                </span>
              </div>
              <div className="barra-acciones">
                <button type="button" className="link-secundario" onClick={() => ver(c)}>
                  Ver comprobante
                </button>
                <button type="button" disabled={aprobando === c.id} onClick={() => void aprobar(c)}>
                  {aprobando === c.id ? 'Aprobando...' : 'Aprobar'}
                </button>
                <button type="button" className="link-peligro" onClick={() => rechazar(c)}>
                  Rechazar
                </button>
                {c.perfiles && (
                  <EnlaceWhatsApp
                    telefono={c.perfiles.telefono}
                    mensaje={`Hola ${c.perfiles.nombre.trim() || 'hola'}! Te escribimos de FORTEVA Studio por el comprobante que subiste.`}
                  />
                )}
              </div>

            </li>
          )
        })}
      </ul>
    </section>
  )
}
