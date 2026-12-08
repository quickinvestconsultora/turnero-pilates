import { useState } from 'react'
import type { FormEvent } from 'react'
import { crearClientaSinApp } from '../servicios/clientes'

// Alta de una clienta que no usa la app: solo sus datos. Queda como una clienta más (turnos, fijos,
// pagos) y la maneja el estudio.
export default function AltaClientaSinApp({
  onCreada,
  onCerrar,
}: {
  onCreada: (clienta: { id: string; nombre: string }) => void
  onCerrar: () => void
}) {
  const [nombre, setNombre] = useState('')
  const [apellido, setApellido] = useState('')
  const [telefono, setTelefono] = useState('')
  const [dni, setDni] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setEnviando(true)
    try {
      const id = await crearClientaSinApp({ nombre, apellido, telefono, dni })
      onCreada({ id, nombre: `${nombre.trim()} ${apellido.trim()}`.trim() })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la clienta.')
      setEnviando(false)
    }
  }

  return (
    <form className="form-caja" onSubmit={enviar}>
      <strong>Nueva clienta sin app</strong>
      <div className="grilla-campos">
        <div>
          <label htmlFor="sa-nombre">Nombre</label>
          <input id="sa-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
        </div>
        <div>
          <label htmlFor="sa-apellido">Apellido</label>
          <input id="sa-apellido" value={apellido} onChange={(e) => setApellido(e.target.value)} required />
        </div>
        <div>
          <label htmlFor="sa-telefono">Celular</label>
          <input id="sa-telefono" value={telefono} onChange={(e) => setTelefono(e.target.value)} inputMode="tel" />
        </div>
        <div>
          <label htmlFor="sa-dni">DNI (opcional)</label>
          <input id="sa-dni" value={dni} onChange={(e) => setDni(e.target.value)} inputMode="numeric" />
        </div>
      </div>
      {error && <p className="mensaje-error">{error}</p>}
      <div className="barra-acciones">
        <button type="submit" disabled={enviando}>
          {enviando ? 'Creando...' : 'Crear y cargarle turnos'}
        </button>
        <button type="button" className="link-secundario" onClick={onCerrar}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
