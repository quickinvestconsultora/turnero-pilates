import { useCallback, useEffect, useState } from 'react'

// Cuánto se recuerda en qué pantalla estaba la persona. Sirve para cuando el celular descarta la
// pestaña al irse a otra web: al volver (dentro de este rato) abre donde estaba.
const VIGENCIA_MS = 30 * 60 * 1000

function leer<T extends string>(clave: string): T | null {
  try {
    const dato = JSON.parse(localStorage.getItem(clave) ?? 'null') as { v: T; t: number } | null
    return dato && Date.now() - dato.t < VIGENCIA_MS ? dato.v : null
  } catch {
    return null
  }
}

// Como useState, pero recuerda el valor por un rato (en este navegador).
export function useRecordado<T extends string>(clave: string, inicial: T): [T, (v: T) => void] {
  const completa = `forteva-pantalla-${clave}`
  const [valor, setValor] = useState<T>(() => leer<T>(completa) ?? inicial)

  const guardar = useCallback(() => {
    try {
      localStorage.setItem(completa, JSON.stringify({ v: valor, t: Date.now() }))
    } catch {
      // sin almacenamiento: simplemente no se recuerda
    }
  }, [completa, valor])

  // Se guarda al cambiar y también al irse de la pestaña, para que el rato cuente desde ahí.
  useEffect(() => {
    guardar()
    document.addEventListener('visibilitychange', guardar)
    return () => document.removeEventListener('visibilitychange', guardar)
  }, [guardar])

  return [valor, setValor]
}
