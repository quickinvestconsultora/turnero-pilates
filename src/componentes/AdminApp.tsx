import { useEffect, useState } from 'react'
import { useRecordado } from '../recordar'
import type { Perfil } from '../tipos'
import { cerrarSesion } from '../servicios/perfil'
import { contarComprobantesPendientes } from '../servicios/comprobantes'
import CabeceraApp from './CabeceraApp'
import Hoy from './Hoy'
import AgendaStaff from './AgendaStaff'
import SemanaGrilla from './SemanaGrilla'
import PlantillasStaff from './PlantillasStaff'
import Estadisticas from './Estadisticas'
import Clientes from './Clientes'
import Profesores from './Profesores'
import Respaldo from './Respaldo'
import Reactivar from './Reactivar'
import Resumen from './Resumen'
import Finanzas from './Finanzas'
import type { PestañaFinanzas } from './Finanzas'
import AnunciosStaff from './AnunciosStaff'
import Solapas from './Solapas'
import Referidos from './Referidos'
import Opiniones from './Opiniones'
import FotoPrecios from './FotoPrecios'

type Vista = 'hoy' | 'agenda' | 'semana' | 'plantillas' | 'administracion'
type Seccion = 'resumen' | 'clientes' | 'profesores' | 'finanzas' | 'mas'
type SubClientes = 'lista' | 'reactivar' | 'referidos'
type SubMas = 'estadisticas' | 'opiniones' | 'anuncios' | 'precios' | 'respaldo'

// A dónde pueden llevar los atajos del Resumen.
type Destino = 'clientes' | 'reactivar' | 'cobros' | 'egresos' | 'estadisticas' | 'opiniones'

const PESTAÑAS: [Vista, string][] = [
  ['hoy', 'Hoy'],
  ['agenda', 'Agenda'],
  ['semana', 'Semana'],
  ['plantillas', 'Turnos fijos'],
  ['administracion', 'Administración'],
]

export default function AdminApp({ perfil }: { perfil: Perfil }) {
  const [vista, setVista] = useRecordado<Vista>('admin-vista', 'hoy')
  const [seccion, setSeccion] = useRecordado<Seccion>('admin-seccion', 'resumen')
  const [subClientes, setSubClientes] = useRecordado<SubClientes>('admin-clientes', 'lista')
  const [subMas, setSubMas] = useRecordado<SubMas>('admin-mas', 'estadisticas')
  const [pendientes, setPendientes] = useState(0)
  const [pestañaFinanzas, setPestañaFinanzas] = useState<PestañaFinanzas>('panorama')

  // Los atajos del Resumen llevan directo a la pantalla que corresponde.
  const irA = (destino: Destino) => {
    if (destino === 'cobros' || destino === 'egresos') {
      setPestañaFinanzas(destino === 'cobros' ? 'cobros' : 'gastos')
      setSeccion('finanzas')
    } else if (destino === 'clientes' || destino === 'reactivar') {
      setSubClientes(destino === 'reactivar' ? 'reactivar' : 'lista')
      setSeccion('clientes')
    } else {
      setSubMas(destino === 'opiniones' ? 'opiniones' : 'estadisticas')
      setSeccion('mas')
    }
  }

  // Cantidad de comprobantes esperando confirmación. Se ve como número en
  // "Administración" y en "Clientes". Se actualiza al cambiar de pantalla,
  // que es cuando se resuelven.
  useEffect(() => {
    contarComprobantesPendientes()
      .then(setPendientes)
      .catch(() => setPendientes(0))
  }, [vista, seccion])

  return (
    <div className="app">
      <CabeceraApp
        titulo={
          <strong>
            {perfil.nombre || 'Staff'}
            <span className="etiqueta-rol">Administración</span>
          </strong>
        }
        acciones={
          <button type="button" className="link-secundario" onClick={cerrarSesion}>
            Salir
          </button>
        }
      />

      <nav className="tabs tabs-scroll">
        {PESTAÑAS.map(([clave, etiqueta]) => (
          <button
            key={clave}
            type="button"
            className={vista === clave ? 'tab activa' : 'tab'}
            onClick={() => setVista(clave)}
          >
            {etiqueta}
            {clave === 'administracion' && pendientes > 0 && (
              <span className="pastilla">{pendientes}</span>
            )}
          </button>
        ))}
      </nav>

      {vista === 'administracion' && (
        <Solapas
          etiqueta="Secciones de administración"
          activa={seccion}
          onElegir={(clave) => {
            if (clave === 'finanzas') setPestañaFinanzas('panorama')
            setSeccion(clave)
          }}
          items={[
            { clave: 'resumen', etiqueta: 'Resumen' },
            { clave: 'clientes', etiqueta: 'Clientes', pastilla: pendientes },
            { clave: 'profesores', etiqueta: 'Profesores' },
            { clave: 'finanzas', etiqueta: 'Finanzas' },
            { clave: 'mas', etiqueta: 'Más' },
          ]}
        />
      )}

      <main className="contenido">
        {vista === 'hoy' && <Hoy />}
        {vista === 'agenda' && <AgendaStaff />}
        {vista === 'semana' && <SemanaGrilla />}
        {vista === 'plantillas' && <PlantillasStaff />}
        {vista === 'administracion' && seccion === 'resumen' && <Resumen onIr={irA} />}
        {vista === 'administracion' && seccion === 'clientes' && (
          <>
            <Solapas
              interna
              etiqueta="Clientes"
              activa={subClientes}
              onElegir={setSubClientes}
              items={[
                { clave: 'lista', etiqueta: 'Todas las alumnas' },
                { clave: 'reactivar', etiqueta: 'Para reactivar' },
                { clave: 'referidos', etiqueta: 'Referidos' },
              ]}
            />
            {subClientes === 'lista' && <Clientes />}
            {subClientes === 'reactivar' && <Reactivar />}
            {subClientes === 'referidos' && <Referidos />}
          </>
        )}
        {vista === 'administracion' && seccion === 'profesores' && <Profesores />}
        {vista === 'administracion' && seccion === 'finanzas' && <Finanzas inicial={pestañaFinanzas} />}
        {vista === 'administracion' && seccion === 'mas' && (
          <>
            <Solapas
              interna
              etiqueta="Más opciones"
              activa={subMas}
              onElegir={setSubMas}
              items={[
                { clave: 'estadisticas', etiqueta: 'Estadísticas' },
                { clave: 'opiniones', etiqueta: 'Opiniones' },
                { clave: 'anuncios', etiqueta: 'Anuncios' },
                { clave: 'precios', etiqueta: 'Precios' },
                { clave: 'respaldo', etiqueta: 'Respaldo' },
              ]}
            />
            {subMas === 'estadisticas' && <Estadisticas />}
            {subMas === 'opiniones' && <Opiniones />}
            {subMas === 'anuncios' && <AnunciosStaff />}
            {subMas === 'precios' && <FotoPrecios />}
            {subMas === 'respaldo' && <Respaldo />}
          </>
        )}
      </main>
    </div>
  )
}
