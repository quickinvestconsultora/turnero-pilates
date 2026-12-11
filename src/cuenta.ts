import type { Perfil } from './tipos'
import { hoyIso, sumarDias } from './fechas'

// "Al día" no se renueva solo: cubre turnos hasta `al_dia_hasta`. Pasada esa
// fecha el abono está vencido y hay que volver a confirmar el pago.
export function abonoVencido(p: Pick<Perfil, 'estado_cuenta' | 'al_dia_hasta'>): boolean {
  return p.estado_cuenta === 'al_dia' && p.al_dia_hasta !== null && p.al_dia_hasta < hoyIso()
}

// El abono dura 30 días desde que empieza.
export const DIAS_ABONO = 30

// Hasta cuándo queda al pagar: 30 días desde el vencimiento que ya tenía (si todavía no llegó, o si es
// una fecha real y venció hace poco, así se respeta su día) o desde el día del pago.
export function proximoVencimiento(
  p: Pick<Perfil, 'al_dia_hasta' | 'abono_fecha_cargada'>,
  fechaPago: string,
): string {
  const actual = p.al_dia_hasta
  if (actual) {
    const atraso = (Date.parse(fechaPago) - Date.parse(actual)) / 86_400_000
    if (atraso <= 0 || (p.abono_fecha_cargada && atraso <= 15)) return sumarDias(actual, DIAS_ABONO)
  }
  return sumarDias(fechaPago, DIAS_ABONO)
}

// "2026-12-31" -> "31/12/2026"
export function fechaCompleta(iso: string): string {
  const [a, m, d] = iso.split('-')
  return `${d}/${m}/${a}`
}
// '2026-10-31' -> '31/10'
export function diaMes(iso: string): string {
  const [, m, d] = iso.split('-').map(Number)
  return `${d}/${m}`
}
