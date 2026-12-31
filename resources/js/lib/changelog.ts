// Novedades que se muestran al entrar al sistema.
// Con cada actualización visible para el usuario, agregar una entrada ARRIBA con un id nuevo.
// El texto lo leen operadores y administradores: sin términos técnicos.

export type ChangelogEntry = {
  id: string
  date: string // dd/mm/aaaa
  title: string
  items: string[]
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    id: "2026-12-31-calendario",
    date: "31/12/2026",
    title: "Calendario de rangos con fechas unificadas",
    items: [
      "En los selectores de rango de fechas (Dashboard, Auditoría, Almacenamiento y Control de operadores), el encabezado del calendario ahora muestra el rango como día/mes/año (por ejemplo 10/12/2026 – 20/12/2026).",
    ],
  },
  {
    id: "2026-12-31-fechas-campanas",
    date: "31/12/2026",
    title: "Fechas de campañas con el formato unificado",
    items: [
      "En Campañas, la fecha y hora de inicio de las campañas programadas ahora se muestra como día/mes/año (por ejemplo 31/12/2026 16:30).",
    ],
  },
  {
    id: "2026-12-31-fechas",
    date: "31/12/2026",
    title: "Fechas con el mismo formato en todo el sistema",
    items: [
      "Las fechas del Dashboard, de Mi perfil y de Almacenamiento ahora se muestran siempre como día/mes/año (por ejemplo 31/12/2026).",
    ],
  },
  {
    id: "2026-12-31-aviso-config",
    date: "31/12/2026",
    title: "Aviso por falta de operadores configurable",
    items: [
      "En Configuración, dentro de Bot, ahora se puede cambiar el mensaje que recibe el paciente cuando no hay operadores disponibles.",
      "También se puede elegir cuántos minutos espera el paciente antes de recibir ese aviso.",
    ],
  },
  {
    id: "2026-12-31",
    date: "31/12/2026",
    title: "Chats sin operador disponible",
    items: [
      "Si un paciente espera y no hay operadores disponibles, recibe un aviso de que su consulta quedó registrada y será respondida apenas alguien pueda atenderlo.",
      "Esos chats siguen abiertos para que los tome el primer operador que se conecte.",
      "Si el último mensaje fue del operador y el paciente no respondió, el chat se archiva solo por inactividad en lugar de quedar sin asignar.",
    ],
  },
  {
    id: "2026-12-22",
    date: "22/12/2026",
    title: "Chats que el bot no pudo responder",
    items: [
      "Si el bot no logra contestar un mensaje por un problema de conexión, el sistema lo reintenta solo a los pocos minutos.",
      "Si no se resuelve, el chat pasa a atención manual con la etiqueta “Sin respuesta” (ícono rojo en la lista) para que un operador lo retome.",
    ],
  },
  {
    id: "2026-12-18",
    date: "18/12/2026",
    title: "Datos del paciente en el panel de información",
    items: [
      "Nueva sección “Datos personales del paciente”, debajo de Acciones: DNI, nombre, fecha de nacimiento, domicilio, contacto, obra social y plan.",
      "Los datos se completan cuando se busca al paciente por DNI o cuando se registra por el chat.",
      "La información general ahora se abre desde el botón de conexión, junto al de historial.",
      "Las variables del chat quedan visibles solo para administradores.",
    ],
  },
  {
    id: "2026-12-09",
    date: "09/12/2026",
    title: "Reprogramación de turnos cancelados",
    items: [
      "Cuando un paciente pide reprogramar, el panel muestra la fecha del turno cancelado y el profesional.",
      "En la lista de chats, las reprogramaciones se identifican con un reloj.",
      "La etiqueta de reprogramación se quita al cerrar o archivar el chat.",
    ],
  },
]
