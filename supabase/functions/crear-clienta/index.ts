// Edge Function de Supabase: el estudio da de alta a una clienta que no usa la app. Se le crea una
// cuenta sin acceso (mail interno que no existe, sin contraseña) para que tenga turnos, fijos y
// pagos como cualquier otra. Solo la puede llamar el staff.
//
// La llama la app con la sesion del administrador: dejar activada la opcion "Verify JWT".
// Cuerpo: {"nombre": "...", "apellido": "...", "telefono": "...", "dni": "..."}.
// No necesita secretos propios: usa los que Supabase ya pone.
//
// Nota: este archivo no usa acentos graves ni plantillas de texto a proposito, para que se pueda
// copiar y pegar en el editor de Supabase sin que se rompa.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function json(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { ...CORS, 'content-type': 'application/json' },
  })
}

function texto(valor: unknown): string {
  return String(valor ?? '').trim().slice(0, 80)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  const url = Deno.env.get('SUPABASE_URL')!
  const comoUsuario = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: sesion } = await comoUsuario.auth.getUser()
  if (!sesion.user) return json({ error: 'Tenés que iniciar sesión.' }, 401)

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: perfil } = await admin.from('perfiles').select('rol').eq('id', sesion.user.id).maybeSingle()
  if (!perfil || perfil.rol !== 'staff') return json({ error: 'Solo el estudio puede dar de alta clientas.' }, 403)

  const cuerpo = await req.json().catch(() => ({}))
  const nombre = texto(cuerpo.nombre)
  const apellido = texto(cuerpo.apellido)
  if (!nombre || !apellido) return json({ error: 'Faltan el nombre y el apellido.' }, 400)

  const { data: creado, error } = await admin.auth.admin.createUser({
    email: 'manual-' + crypto.randomUUID() + '@sin-app.invalid',
    email_confirm: true,
    user_metadata: { nombre, apellido, telefono: texto(cuerpo.telefono), dni: texto(cuerpo.dni) },
  })
  if (error || !creado.user) return json({ error: error ? error.message : 'No se pudo crear la clienta.' }, 500)

  const { error: errorPerfil } = await admin.from('perfiles').update({ sin_app: true }).eq('id', creado.user.id)
  if (errorPerfil) {
    await admin.auth.admin.deleteUser(creado.user.id)
    return json({ error: errorPerfil.message }, 500)
  }
  return json({ id: creado.user.id })
})
