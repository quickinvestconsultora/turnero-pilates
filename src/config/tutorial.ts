// Contenido del tutorial que ven las alumnas ("Ayuda" en la app). Si cambia algo de cómo
// funciona la app (reglas, textos, pantallas), se actualiza acá y listo: cada apartado es un
// título y una lista de pasos o ideas.
//
// Reglas que mencionan los textos y que viven en otro lado (si las cambiás, cambiá también acá):
//   - Cancelar hasta 2 horas antes ........ HORAS_LIMITE_CANCELAR (src/servicios/turnos.ts)
//   - Formas de pago y precios ............. src/config/pagos.ts y src/config/precios.ts

export type ApartadoTutorial = {
  titulo: string
  pasos: string[]
}

export const TUTORIAL: ApartadoTutorial[] = [
  {
    titulo: 'Reservar un turno',
    pasos: [
      'La app abre en "Mis turnos". Para reservar, tocá "Turnos disponibles" y después el día, para ver sus horarios.',
      'Elegí el horario y tocá "Reservar".',
      'Si el horario está completo, tocá "Anotarme en espera": si se libera un lugar, te anotamos sola y te avisamos.',
      'Tus reservas las ves en la solapa "Mis turnos".',
    ],
  },
  {
    titulo: 'Dejar un turno fijo',
    pasos: [
      'Apenas reservás un turno de un horario que se repite, te preguntamos si querés dejarlo fijo.',
      'Si decís que sí, te anotamos sola todas las semanas en ese día y horario, mientras haya lugar.',
      'Si un día no podés venir, cancelás solo ese turno y el resto sigue igual.',
      'En "Mis turnos" ves tus turnos fijos de los próximos 90 días.',
      'Para dejar de ser fija: Mis turnos → "Mis horarios fijos" → "Dejar de ser fija". Se cancelan todos tus próximos turnos de ese horario.',
      'También podés reservar todos los turnos del mes de un mismo horario con el botón "Reservar los ... de [mes]".',
    ],
  },
  {
    titulo: 'Cancelar o cambiar un turno',
    pasos: [
      'Entrá a "Mis turnos". En cada turno tenés **Cambiar** (lo pasás a otro horario de una vez, sin perder el tuyo si el nuevo se completa) y **Cancelar** (si no vas a venir).',
      'Arriba ves cuántas clases llevás anotadas cada mes, y de cuántas es tu plan.',
      'Podés cancelar hasta 2 horas antes del turno. Después de ese momento ya no se puede desde la app: escribile al estudio.',
      'Tu plan tiene un máximo de clases por mes (las de la semana por 4: con 2 por semana son 8 por mes), y las podés repartir en las semanas como quieras. Si ya las reservaste todas, igual podés usar "Cambiar" para pasar una a otro horario del mismo mes.',
    ],
  },
  {
    titulo: 'Pagar tu abono o tu clase',
    pasos: [
      'Cuando tengas que pagar, la app te muestra los valores y las formas de pago.',
      'Se paga por transferencia al alias que ves en pantalla.',
      'Después de pagar, mandá el comprobante desde "Mi cuenta" → "Mis pagos" → "Ya pagué: subir comprobante".',
      'El estudio confirma tu pago y desde ese momento ves cuándo vence tu abono: 30 días después de que empezó.',
      'Tus pagos y recibos quedan en "Mi cuenta" → "Mis pagos".',
    ],
  },
  {
    titulo: 'Feriados y clases suspendidas',
    pasos: [
      'Los días sin clases (por ejemplo un feriado) aparecen en la lista con una etiqueta roja y no se pueden reservar.',
      'Si tenías un turno ese día, en "Mis turnos" te figura como sin efecto. No cuenta como una cancelación tuya.',
    ],
  },
  {
    titulo: 'Tener la app en el celular y recibir avisos',
    pasos: [
      'En iPhone: abrí la app en Safari, tocá "Compartir" y elegí "Agregar a inicio".',
      'En Android: abrila en Chrome y tocá "Instalar" (o el menú ⋮ → "Agregar a pantalla de inicio").',
      'En "Mi cuenta" podés activar las notificaciones para recibir recordatorios de tus clases.',
      'Cada turno tiene "Agregar al calendario" para que te avise en tu agenda.',
    ],
  },
  {
    titulo: 'Mi cuenta y mis datos',
    pasos: [
      '"Mis datos" (arriba): completá tu ficha, objetivo, lesiones y contacto de emergencia, para que las profesoras te conozcan.',
      '"Mi cuenta": tu progreso, tus clases, tus pagos y las notificaciones.',
      'Si pasan 6 meses sin que entres a la app y no tenés un abono vigente, tu cuenta se desactiva y te sacamos de los turnos. Si pasan otros 6 meses sin entrar, se borran tus datos. Para reactivarla, escribile al estudio.',
    ],
  },
]
