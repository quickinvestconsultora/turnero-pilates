import { useEffect, useState } from 'react'

// ISO (2026-12-31) -> "31/12/2026"
function aTexto(iso: string): string {
  const [a, m, d] = iso.split('-')
  return a && m && d ? `${d}/${m}/${a}` : ''
}

// "31/12/2026" -> ISO, o null si no es una fecha real.
function aIso(texto: string): string | null {
  const t = texto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!t) return null
  const d = Number(t[1])
  const m = Number(t[2])
  const a = Number(t[3])
  const f = new Date(a, m - 1, d)
  if (f.getFullYear() !== a || f.getMonth() !== m - 1 || f.getDate() !== d) return null
  return `${t[3]}-${t[2]}-${t[1]}`
}

// Campo de fecha escrito como día/mes/año (se ponen solas las barras). Trabaja con fechas en
// formato ISO (2026-12-31); si lo escrito no es una fecha completa y real, avisa con "".
export default function CampoFecha({
  id,
  valor,
  onCambio,
  requerido = false,
}: {
  id: string
  valor: string
  onCambio: (iso: string) => void
  requerido?: boolean
}) {
  const [texto, setTexto] = useState(aTexto(valor))

  // Si la fecha cambia desde afuera (por ejemplo, un cálculo), se actualiza lo escrito.
  useEffect(() => {
    if (valor && aIso(texto) !== valor) setTexto(aTexto(valor))
    if (!valor && aIso(texto)) setTexto('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor])

  const escribir = (crudo: string) => {
    const digitos = crudo.replace(/\D/g, '').slice(0, 8)
    let t = digitos.slice(0, 2)
    if (digitos.length > 2) t += '/' + digitos.slice(2, 4)
    if (digitos.length > 4) t += '/' + digitos.slice(4)
    setTexto(t)
    onCambio(aIso(t) ?? '')
  }

  return (
    <input
      id={id}
      value={texto}
      onChange={(e) => escribir(e.target.value)}
      inputMode="numeric"
      placeholder="dd/mm/aaaa"
      maxLength={10}
      required={requerido}
      autoComplete="off"
    />
  )
}
