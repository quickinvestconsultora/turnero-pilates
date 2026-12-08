import type { Perfil } from './tipos'
import { hoyIso } from './fechas'

// "Al día" no se renueva solo: cubre turnos hasta `al_dia_hasta`. Pasada esa
// fecha el abono está vencido y hay que volver a confirmar el pago.
export function abonoVencido(p: Pick<Perfil, 'estado_cuenta' | 'al_dia_hasta'>): boolean {
  return p.estado_cuenta === 'al_dia' && p.al_dia_hasta !== null && p.al_dia_hasta < hoyIso()
}

// Mismo día del mes siguiente (31/1 -> 28/2).
export function sumarUnMes(iso: string): string {
  const [a, m, d] = iso.split('-').map(Number)
  const ultimo = new Date(a, m + 1, 0).getDate()
  const fecha = new Date(a, m, Math.min(d, ultimo))
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`
}

// Hasta cuándo queda al pagar un mes: un mes desde el vencimiento que ya tenía (si todavía no
// llegó, o si es una fecha real y venció hace poco, para respetar su día) o desde el día del pago.
export function proximoVencimiento(
  p: Pick<Perfil, 'al_dia_hasta' | 'abono_fecha_cargada'>,
  fechaPago: string,
): string {
  const actual = p.al_dia_hasta
  if (actual) {
    const atraso = (Date.parse(fechaPago) - Date.parse(actual)) / 86_400_000
    if (atraso <= 0 || (p.abono_fecha_cargada && atraso <= 15)) return sumarUnMes(actual)
  }
  return sumarUnMes(fechaPago)
}

// '2026-10-31' -> '31/10'
export function diaMes(iso: string): string {
  const [, m, d] = iso.split('-').map(Number)
  return `${d}/${m}`
}
