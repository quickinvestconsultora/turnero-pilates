import { useState } from 'react'
import type { ChangeEvent } from 'react'
import { adjuntarComprobanteAPago, urlComprobante } from '../servicios/comprobantes'

// En el historial de pagos de la ficha: adjuntar, ver o cambiar el comprobante de un pago.
export default function ComprobanteDePago({
  pagoId,
  alumnaId,
  ruta,
  onCambio,
  onError,
}: {
  pagoId: string
  alumnaId: string
  ruta: string | null
  onCambio: () => void
  onError: (mensaje: string) => void
}) {
  const [ocupado, setOcupado] = useState(false)

  const elegir = async (e: ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    onError('')
    setOcupado(true)
    try {
      await adjuntarComprobanteAPago(pagoId, alumnaId, archivo, ruta)
      onCambio()
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo adjuntar el comprobante.')
    } finally {
      setOcupado(false)
    }
  }

  const ver = async () => {
    onError('')
    // La ventana se abre antes de pedir el link para que el celular no la bloquee.
    const ventana = window.open('', '_blank')
    try {
      const url = await urlComprobante(ruta as string)
      if (ventana) ventana.location.href = url
      else window.location.href = url
    } catch (err) {
      ventana?.close()
      onError(err instanceof Error ? err.message : 'No se pudo abrir el comprobante.')
    }
  }

  return (
    <>
      {ruta && (
        <button type="button" className="link-secundario" onClick={() => void ver()}>
          Ver comprobante
        </button>
      )}
      <label className="link-secundario etiqueta-adjuntar">
        {ocupado ? 'Subiendo...' : ruta ? 'Cambiar' : 'Adjuntar comprobante'}
        <input type="file" accept="image/*,application/pdf" onChange={elegir} disabled={ocupado} className="oculto-visualmente" />
      </label>
    </>
  )
}
