// Texts copied from La Meva Salut's public translation files (Catalan, Spanish), read on 24 December 2026.
// They are used only to recognise parts of the page.

const MEDS_ERRORS = [
  "S'ha produït un error a l'hora de carregar la teva medicació. Si us plau, torna-ho a provar més tard.",
  "Se ha producido un error al cargar tu medicación. Por favor, inténtalo de nuevo más tarde.",
];
const AGENDA_ERRORS = [
  "No s'han pogut carregar les cites per un error tècnic. La disponibilitat de cites no es pot confirmar en aquest moment.",
  "No se han podido cargar las citas por un error técnico. La disponibilidad de citas no se puede confirmar en este momento.",
  "Error de comunicació amb el sistema.", "Error de comunicación con el sistema.",
];
const DIAGNOSES_ERRORS = [
  "S'ha produït un error en carregar els teus diagnòstics. Si us plau, torna-ho a provar més tard.",
  "Se ha producido un error al cargar tus diagnósticos. Por favor, inténtalo de nuevo más tarde.",
];

const UNREAD = ["Tens notificacions pendents de llegir.", "Tienes notificaciones pendientes de leer."];
export const LABELS = {
  main: ["Contingut principal", "Contenido principal"],
  profileButton: ["Obrir el menú de perfil", "Abrir el menú de perfil"],
  profileMenu: ["Menú d'usuari", "Menú de usuario"],
  profileMenuClose: ["Tancar menú d'usuari", "Cerrar menú de usuario"],
  consulting: ["Consultant", "Consultando a"],
  changeProfile: ["(Canviar de perfil)", "(Canvia)", "(Cambiar de perfil)", "(Cambia)"],
  logout: ["Tancar sessió", "Cerrar sesión"],
  logoutQuestion: ["Vols sortir de La Meva Salut?", "¿Quiere salir de La Meva Salut?"],
  logoutAccept: ["Acceptar", "Aceptar"],
  expired: [
    "Avís: la sessió ha caducat per inactivitat. Torna a identificar-te per continuar.",
    "Aviso: la sesión ha caducado por inactividad. Vuelve a identificarte para continuar.",
  ],
  // No pager is known on these screens. Finding one means there is more than the tool reads.
  pager: [
    "Següent", "Siguiente", "Pàgina següent", "Página siguiente", "Pàgina anterior", "Página anterior", "Anar a la pàgina següent", "Ir a la página siguiente",
    "Primera pàgina", "Primera página", "Última pàgina", "Última página",
    "Veure més", "Ver más", "Mostrar més", "Mostrar más", "Mostra'n més", "Carregar més", "Cargar más", "Carrega'n més",
  ],
  nextPage: ["Pàgina següent", "Página siguiente"],
  pagerRegion: ["Paginació", "Paginación", "Navegació per pàgines", "Navegación por páginas"],
  // Beginnings of LMS's result counter ("... 12 resultats. Mostrant de l'1 al 10") and of its date filter.
  counter: ["S'han trobat un total de", "Se han encontrado un total de"],
  filter: ["Mostrant resultats", "Mostrando resultados"],

  meds: {
    path: "/medicacio",
    detailPath: "/medicacio/medicacio-detall",
    title: ["Medicació", "Medicación"],
    sections: {
      active: ["Medicació vigent", "Medicación vigente"],
      asNeeded: ["Medicació vigent en cas de necessitat", "Medicación vigente en caso de necesidad"],
    },
    otherSections: ["Medicació anterior", "Medicación anterior", "Accions relacionades", "Acciones relacionadas", "Pla de medicació", "Plan de medicación"],
    empty: [
      "Ara mateix no consta cap medicament ni producte sanitari prescrit. Si creus que n'hi hauria d'haver algun, contacta amb el teu professional de salut.",
      "Actualmente no consta ningún medicamento ni producto sanitario prescrito. Si crees que debería haber alguno, contacta con tu profesional de salud.",
    ],
    errors: MEDS_ERRORS,
    notices: [] as string[],
    unnamed: ["Prescripció sense nom", "Prescripción sin nombre"],
    validity: ["Vigència", "Vigencia"],
  },
  "previous-meds": {
    path: "/medicacio/historial",
    title: ["Medicació anterior", "Medicación anterior"],
    // The title is the only heading above the cards.
    sections: { finished: ["Medicació anterior", "Medicación anterior"] },
    otherSections: ["Accions relacionades", "Acciones relacionadas"],
    empty: [
      "Ara mateix no consta cap medicament ni producte sanitari prescrit en els darrers 3 anys que ja no sigui vigent. Si creus que n'hi hauria d'haver algun, contacta amb el teu professional de salut.",
      "Actualmente no consta ningún medicamento ni producto sanitario prescrito en los últimos 3 años que ya no esté vigente. Si crees que debería haber alguno, contacta con tu profesional de salud.",
    ],
    errors: MEDS_ERRORS,
    notices: [] as string[],
    ended: ["Finalitzat el", "Finalizado el"],
  },

  medDetail: {
    what: ["Què és", "Qué es"],
    how: ["Com es pren", "Cómo se toma"],
    prescriber: ["Professional que l'ha prescrit", "Profesional que lo ha prescrito"],
    dispensing: ["Última dispensació", "Última dispensación"],
  },
  /** Rows of an opened prescription that are known and left out on purpose. */
  medOtherRows: ["Format", "Formato", "Tipus de tractament", "Tipo de tratamiento", "Col·lectiu", "Colectivo", "Codi identificador", "Código identificador"],
  medRows: {
    activeIngredient: ["Principi actiu", "Principio activo"],
    duration: ["Durada del tractament", "Duración del tratamiento"],
    validity: ["Vigència de la prescripció", "Vigencia de la prescripción"],
    doseAndFrequency: ["Dosi i freqüència", "Dosis y frecuencia"],
    route: ["Administració", "Administración"],
    comments: ["Comentaris", "Comentarios"],
    prescriberName: ["Nom complet", "Nombre completo"],
    prescriberSpecialty: ["Especialitat", "Especialidad"],
    prescriberCentre: ["Centre", "Centro"],
    dispensedProduct: ["Nom del medicament o producte sanitari", "Nombre del medicamento o producto sanitario"],
    dispensedDate: ["Dia en què es va recollir", "Dia en que se recogió"],
    dispensedPlace: ["Farmàcia o lloc de dispensació", "Farmacia o lugar de dispensación"],
  },

  appointments: {
    path: "/cites-agenda/agenda",
    detailPath: "/cites-agenda/agenda/detall-cita",
    title: ["Agenda"],
    sections: { upcoming: ["Properes cites", "Próximas citas"] },
    otherSections: ["Cites anteriors", "Citas anteriores", "Accions relacionades", "Acciones relacionadas"],
    empty: [
      "Actualment no tens cap cita pendent.", "Actualmente no tienes ninguna cita pendiente.",
      "No consta cap cita registrada.", "No consta ninguna cita registrada.",
    ],
    errors: AGENDA_ERRORS,
    notices: [
      "Consulta les cites que tens programades per a visites i proves diagnòstiques. És possible que no es mostrin totes ja que els centres sanitaris s'estan incorporant progressivament a l'agenda.",
      "Consulta las citas que tienes programadas para visitas y pruebas diagnósticas. Es posible que no se muestren todas ya que los centros sanitarios se están incorporando progresivamente a la agenda.",
    ],
  },
  "past-appointments": {
    path: "/cites-agenda/agenda/cites-anteriors",
    title: ["Cites anteriors", "Citas anteriores"],
    sections: { past: ["Llistat de cites anteriors", "Listado de citas anteriores"] },
    otherSections: ["Accions relacionades", "Acciones relacionadas"],
    empty: ["No consta cap cita registrada.", "No consta ninguna cita registrada."],
    errors: AGENDA_ERRORS,
    notices: [
      "Consulta la informació i els documents adjunts de les cites anteriors. Pot ser que no es mostrin totes les cites perquè alguns centres sanitaris encara s'estan incorporant a l'agenda.",
      "Consulta la información y los documentos adjuntos de las citas anteriores. Es posible que no se muestren todas las citas porque algunos centros sanitarios todavía se están incorporando a la agenda.",
    ],
  },
  reports: {
    path: "/informacio-clinica/informes",
    title: ["Informes i resultats", "Informes y resultados"],
    empty: [
      "Actualment, no consta cap informe clínic ni cap arxiu de prova diagnòstica d'imatge a la teva història clínica.",
      "Actualmente, no consta ningún informe clínico ni ningún archivo de prueba diagnóstica de imagen en tu historia clínica.",
    ],
    errors: ["Error de comunicació amb el sistema.", "Error de comunicación con el sistema."],
    notices: [
      "Si trobes a faltar algun informe o arxiu d'imatge, posa't en contacte amb el centre on et van atendre.",
      "Si no encuentras algún informe o archivo de imagen, ponte en contacto con el centro donde te atendieron.",
    ],
  },
  notifications: {
    path: "/llistat-notificacions",
    title: ["Notificacions", "Notificaciones"],
    heading: ["Llistat de notificacions", "Listado de notificaciones"],
    /** The bell, only while something is unread. */
    bell: UNREAD,
    empty: ["No tens cap notificació.", "No tienes ninguna notificación."],
    errors: [
      "S'ha produït un error durant la càrrega de les notificacions. No s'ha pogut determinar si hi ha notificacions o no.",
      "Se ha producido un error durante la carga de las notificaciones. No se ha podido determinar si hay notificaciones o no.",
    ],
    notices: [
      "Aquest servei està en fase de prova i s'està implementant de manera progressiva a La Meva Salut.",
      "Este servicio está en fase de prueba y se está implementando de manera progresiva en La Meva Salut.",
      "Pots canviar de perfil per consultar les notificacions enviades a les persones a les quals tens accés autoritzat dins de La Meva Salut.",
      "Puedes cambiar de perfil para consultar las notificaciones enviadas a las personas a las cuales tienes acceso autorizado de La Meva Salut.",
    ],
    // This button is only read, for the number of unread ones: "Marcar totes com a llegides (2 pendents de llegir)".
    markAll: ["Marcar totes com a llegides", "Marcar todas como leídas"],
    pending: ["pendent de llegir", "pendents de llegir", "pendiente de leer", "pendientes de leer"],
  },
  diagnoses: {
    path: "/informacio-clinica/diagnostics",
    title: ["Diagnòstics", "Diagnósticos"],
    sections: { active: ["Diagnòstics actius", "Diagnósticos activos"] },
    otherSections: ["Diagnòstics inactius", "Diagnósticos inactivos", "Accions relacionades", "Acciones relacionadas"],
    empty: [
      "Actualment no consta cap diagnòstic. Si creus que n'hi hauria d'haver algun, contacta amb el teu centre.", "Actualmente no consta ningún diagnóstico. Si crees que debería haber alguno, contacta con tu centro.",
      // It also says this when it could not load the inactive ones. So only the page of those speaks for them.
      "No consta cap diagnòstic, ni actiu ni inactiu, a la teva història clínica.", "No consta ningún diagnóstico, ni activo ni inactivo, en tu historia clínica.",
    ],
    errors: DIAGNOSES_ERRORS,
    notices: [] as string[],
    dated: ["Actiu des de", "Activo desde"],
  },
  // By its own address: LMS leaves out its link to this page when the list behind it did not load.
  "past-diagnoses": {
    path: "/informacio-clinica/diagnostics-inactius",
    title: ["Diagnòstics inactius", "Diagnósticos inactivos"],
    // The title is the only heading above the cards.
    sections: { inactive: ["Diagnòstics inactius", "Diagnósticos inactivos"] },
    otherSections: ["Accions relacionades", "Acciones relacionadas"],
    empty: ["Actualment no consta cap diagnòstic. Si creus que n'hi hauria d'haver algun, contacta amb el teu centre.", "Actualmente no consta ningún diagnóstico. Si crees que debería haber alguno, contacta con tu centro."],
    errors: DIAGNOSES_ERRORS,
    notices: [] as string[],
    dated: ["Inactiu des de", "Inactivo desde"],
  },
  "waiting-lists": {
    path: "/cites-agenda/llistes-espera",
    title: ["Llistes d'espera", "Listas de espera"],
    empty: ["No s'han trobat dades.", "No se han encontrado datos."],
    errors: ["Error de comunicació amb el sistema.", "Error de comunicación con el sistema."],
    notices: [
      "Per a més informació sobre la teva intervenció, posa't en contacte amb el centre sanitari assignat. Troba les dades al cercador de centres.",
      "Para más información sobre tu intervención, ponte en contacto con el centro sanitario asignado. Encuentra los datos en el buscador de centros.",
      "En cas que es superi el temps de garantia establert per a una intervenció quirúrgica, es pot fer una reclamació.",
      "En caso de que se supere el tiempo de garantía establecido para una intervención quirúrgica, se puede hacer una reclamación.",
    ],
    guideDate: ["Data orientativa", "Fecha orientativa"],
    rows: {
      includedOn: ["Inclusió en llista", "Inclusión en lista"],
      intervention: ["Tipus d'intervenció", "Tipo de intervención"],
      longestWait: ["Temps màxim d'espera establert pel CatSalut", "Tiempo máximo de espera establecido por el CatSalut"],
      averageWait: ["Temps mitjà d'espera en aquest centre", "Tiempo medio de espera en este centro"],
      sentFrom: ["Derivat del centre", "Derivado del centro"],
    },
    /** The same general text for everybody. */
    otherRows: ["Informació de referència", "Información de referencia"],
  },
  appointmentActions: ["Accions relacionades amb aquesta cita", "Acciones relacionadas con esta cita"],
  reportDocument: ["Document", "Documento"],
  reportImage: ["Imatge", "Imagen"],
  /** The first date of the reports filter, and the name of its calendar. The rest of the calendar is always in Catalan. */
  reportSince: ["Des de", "Desde"],
  monthBefore: ["Mes anterior"],
  monthAfter: ["Mes següent"],

  /**
   * Links on one screen that open another one. Pressing them changes nothing. Without them, going straight to the address
   * of a page that an account does not have ends on the login help page, which looks like an ended session.
   */
  links: {
    "previous-meds": { from: "meds" as const, under: ["Medicació anterior", "Medicación anterior"], link: ["Consultar"] },
    "past-appointments": { from: "appointments" as const, under: ["Cites anteriors", "Citas anteriores"], link: ["Veure cites anteriors", "Ver citas anteriores"] },
    // The bell, wherever it is. LMS has it only with the new page of notifications; the address can also open the old one.
    notifications: {
      from: "appointments" as const, under: [],
      link: [...UNREAD, "No tens notificacions pendents de llegir.", "No tienes notificaciones pendientes de leer."],
    },
    // LMS shows it only where its new online booking is in use.
    booking: { from: "appointments" as const, under: null, link: ["Sol·licitar cita d'atenció primària", "Solicitar cita de atención primaria"] },
    // The other way there, for every account: the header, and then a card on the page of that section.
    visits: { from: "appointments" as const, under: [], link: ["Cites i agenda", "Citas y agenda"] },
    request: { from: "appointments" as const, under: null, link: ["Sol·licitud de cites d'atenció primària", "Solicitud de citas de atención primaria", "Sol·licitud de cites i consultes", "Solicitud de citas y consultas"] },
    // In the profile menu, only while LMS uses its older page of notifications. Then there is no bell.
    "old-notifications": { from: "appointments" as const, under: [], link: ["Notificacions rebudes", "Notificaciones recibidas"] },
  },

  /**
   * Controls that send, book, cancel, mark as read or upload, and the assistant, which can book by itself. The tool never presses them,
   * nor anything around or inside them. The one exception is the last button of a booking, in "send" of agent.ts. Only letters are compared, without "Botó, " in front or "(2 pendents)" behind.
   */
  never: {
    names: [
      "Enviar sol·licitud", "Enviar solicitud", "Sol·licitar cita", "Solicitar cita", "Sol·licitar cita o gestió", "Solicitar cita o gestión", "Assistent digital", "Asistente digital",
      "Anul·lar la cita", "Anular la cita", "Confirmar l'anul·lació", "Confirmar la anulación", "Marcar totes com a llegides", "Marcar todas como leídas",
      "Enviar", "Fer una nova consulta", "Hacer una nueva consulta", "Adjuntar arxius", "Adjuntar archivos",
    ],
    before: ["Botó", "Botón", "Enllaç a", "Enlace a"],
    ids: ["submit-button"],
    notification: ["Notificació:", "Notificación:"],
  },

  booking: {
    paths: {
      list: "/cites-agenda/solicitud", proposal: "/cites-agenda/solicitud/proposta", calendar: "/cites-agenda/solicitud/proposta/modificar-data", refused: "/cites-agenda/solicitud/error-solicitud", confirmed: "/cites-agenda/solicitud/confirmada",
    },
    title: ["Sol·licitud de cites d'atenció primària", "Solicitud de citas de atención primaria"],
    oldTitle: ["Sol·licitud de cites i consultes", "Solicitud de citas y consultas"],
    /** What the older page opens in a new tab: only the site for primary care. */
    oldSite: ["Cites i consultes d'atenció primària", "Citas y consultas de atención primaria"],
    access: ["Accedir", "Acceder"],
    /** The parts of a form there that look the same for every reason. */
    olderSteps: ["#diaContainer", "#horaContainer", "#submitContainer"],
    sections: [
      "Destacats", "Destacados", "Símptomes i cures", "Síntomas y curas", "Medicació i vacunes", "Medicación y vacunas", "Seguiment i control", "Seguimiento y control",
      "Altres consultes de salut", "Otras consultas de salud",
    ],
    /** Headings over links that are not reasons, or over other headings. */
    otherSections: ["Accions relacionades", "Acciones relacionadas", "Cerca assistida", "Búsqueda asistida", "Cerca directa", "Búsqueda directa"],
    linkTo: ["Enllaç a", "Enlace a"],
    linkAction: ["Acceder"],
    assistant: ["Assistent digital", "Asistente digital"],
    /** What LMS's public code opens for each reason. Only the first kind may be pressed. */
    kinds: {
      slots: [
        "Símptomes gripals", "Síntomas gripales", "Febre", "Fiebre", "Cura d'una ferida o nafra", "Cura de una herida o llaga", "Dolor o molèsties a l'orella", "Dolor o molestias en la oreja", "Tos",
        "Erupció cutània i/o picor", "Erupciones cutáneas y/o picazón", "Mal de queixal", "Dolor de muelas", "Administració de medicació injectable", "Administración de medicación inyectable",
        "Seguiment d'un problema de salut crònic", "Seguimiento de un problema de salud crónico", "Cita per a la renovació de la baixa mèdica", "Cita para la renovación de la baja médica",
        "Seguiment posterior a una visita d'urgència", "Seguimiento posterior a una visita de urgencia",
      ],
      asks_questions_first: ["Vacunació de la grip i/o COVID-19", "Vacunación contra la gripe y/o COVID-19"],
      request_only: ["Atenció de la salut sexual i reproductiva", "Atención de la salud sexual y reproductiva"],
      other_list: [
        "Vacunes i altres immunitzacions", "Vacunas y otras inmunizaciones", "Dubtes sobre tractament o medicació", "Dudas sobre tratamiento o medicación",
        "Resultats d'una prova", "Resultados de una prueba", "Altres motius", "Otras opciones",
      ],
    },
    /** How LMS's own messages begin on these pages. Any other message, question or field there stops the tool. */
    messages: {
      urgent: ["Recorda que aquest canal no és per a urgències.", "Recuerda que este canal no es para urgencias."],
      error: ["S'ha produït un error en processar la teva sol·licitud.", "Se ha producido un error al procesar tu solicitud."],
      pending: ["Es podrà crear una nova sol·licitud quan les actuals s'hagin gestionat.", "Se podrá crear una nueva solicitud cuando las actuales se hayan gestionado."],
      askCentre: ["Per més informació, posa't en contacte amb el teu centre d'atenció primària", "Para más información, ponte en contacto con tu centro de atención primaria", "Posa't en contacte amb el teu centre d'atenció primària perquè", "Ponte en contacto con tu centro de atención primaria para que"],
      unavailable: ["No es pot tramitar la sol·licitud de cita en línia perquè el teu metge/ssa no", "No se puede tramitar la solicitud de cita en línea porque tu médico/a no"],
      none: ["Ara mateix no hi ha cites disponibles en línia per a aquest motiu", "Ahora mismo no hay citas disponibles en línea para este motivo"],
      sickLeave: ["La baixa laboral no es pot sol·licitar per aquest canal", "La baja laboral no se puede solicitar por este canal"],
      replaced: ["La proposta de cita anterior ja no està disponible.", "La propuesta de cita anterior ya no está disponible."],
      updated: ["La teva cita s'ha actualitzat correctament.", "Tu cita se ha actualizado correctamente."],
      // The patient's phone number follows. It never leaves the page.
      phone: ["Aquesta visita es farà per telèfon al número", "Esta visita se hará por teléfono al número"],
      noHours: ["No hi ha hores disponibles per al dia seleccionat.", "No hay horas disponibles para el día seleccionado."],
      hoursError: ["No s'han pogut carregar les hores disponibles", "No se han podido cargar las horas disponibles"],
    },
    slot: ["Proposta de cita", "Propuesta de cita"],
    request: ["Destinatari de la sol·licitud", "Destinatario de la solicitud"],
    document: ["Sol·licitud de document mèdic", "Solicitud de documento médico"],
    mustWrite: ["Motiu (Obligatori)", "Motivo (Obligatorio)"],
    rows: { date: ["Data", "Fecha"], time: ["Hora"], place: ["Lloc", "Lugar"], service: ["Servei", "Servicio"], professional: ["Professional", "Profesional"] },
    /** The first kind of visit is the only one with a place. */
    visitKinds: ["presencial", "telefònica", "telefónica", "domiciliària", "domiciliaria"],
    notGiven: ["Sense informació", "Sin información"],
    change: ["Canviar la data i l'hora", "Cambiar la fecha y la hora", "Canviar la data i hora de la proposta de cita", "Cambiar la fecha y hora de la propuesta de cita"],
    nextWeek: ["Setmana següent", "Semana siguiente"],
    hours: ["Seleccionar Hora"],
    hoursLoading: ["Carregant franjas horàries"],
    /** Goes back to the proposal with the day and hour chosen. It sends nothing. */
    choose: ["Seleccionar"],
    /** Books at once. LMS asks nothing after it. */
    send: ["Enviar sol·licitud", "Enviar solicitud"],
    back: ["Tornar", "Volver"],
    leave: ["Sortir", "Salir", "Botó, Sortir", "Botón, Salir"],
    /** The only questions of LMS the tool answers. All of them only leave, or go on waiting. */
    questions: [
      { ask: ["Segur que vols tornar?", "¿Seguro que quieres volver?"], answer: ["Tornar sense desar", "Volver sin guardar"] },
      { ask: ["Segur que vols sortir?", "¿Seguro que quieres salir?"], answer: ["Sortir", "Salir"] },
      { ask: ["Sol·licitud en procés", "Solicitud en proceso"], answer: ["Esperar"] },
    ],
  },

  // LMS uses this as the title of a visit that has none.
  appointmentUntitled: ["Detall de la cita", "Detalle de la cita"],
  appointmentInfo: ["Informació principal de la cita", "Información principal de la cita"],
  appointmentRows: {
    date: ["Data", "Fecha"],
    time: ["Hora"],
    service: ["Servei", "Servicio"],
    professional: ["Professional", "Profesional"],
    notes: ["Observacions", "Observaciones"],
  },
  appointmentPlace: ["Lloc", "Lugar", "Domicili", "Domicilio", "Telèfon de contacte", "Teléfono de contacto"],
  appointmentCentre: ["Centre que ha programat la cita", "Centro que te ha programado la cita"],
};

export type Labels = typeof LABELS;
/** Every list the tool can read, by the command that asks for it. */
export const LISTS = {
  meds: "meds", "meds --previous": "previous-meds", appointments: "appointments", "appointments --past": "past-appointments", reports: "reports", notifications: "notifications",
  diagnoses: "diagnoses", "diagnoses --past": "past-diagnoses", "waiting-lists": "waiting-lists",
} as const;
export type Screen = (typeof LISTS)[keyof typeof LISTS];
/** Screens whose items the tool opens, each on a page of its own. */
export type ItemScreen = "meds" | "appointments";

export type LinkedPage = keyof Labels["links"];

/** What "sanite inspect" can show. "page" is whatever the user has open. */
export const INSPECTIONS = ["meds", "previous-meds", "appointments", "past-appointments", "reports", "notifications", "booking", "page"] as const;
export type Inspection = (typeof INSPECTIONS)[number];

// What "sanite inspect" may print. Structure words only: values that describe a person's care
// (visit type, phone or in person and the place label that gives it away, ready to collect, "no appointments")
// are left out on purpose.
export const PLAIN_LABELS: string[] = [
  ...LABELS.main, ...LABELS.profileButton, ...LABELS.profileMenu, ...LABELS.profileMenuClose, ...LABELS.consulting,
  ...LABELS.changeProfile, ...LABELS.logout, ...LABELS.expired, ...LABELS.pager, ...LABELS.pagerRegion,
  ...LABELS.meds.title, ...Object.values(LABELS.meds.sections).flat(), ...LABELS.meds.otherSections, ...LABELS.meds.errors, ...LABELS.meds.validity,
  ...Object.values(LABELS.medDetail).flat(), ...Object.values(LABELS.medRows).flat(),
  ...LABELS.appointments.title, ...Object.values(LABELS.appointments.sections).flat(), ...LABELS.appointments.otherSections,
  ...LABELS.appointments.errors, ...LABELS.appointments.notices, ...LABELS.appointmentInfo,
  ...Object.values(LABELS.appointmentRows).flat(), ...LABELS.appointmentCentre,
  ...LABELS.reports.title, ...LABELS.reports.errors, ...LABELS.reports.notices, ...LABELS.reportDocument, ...LABELS.reportImage,
  "Filtres d'informes", "Des de", "Desde", "Fins a", "Hasta", "Tipus d'informe", "Tipo de informe", "Centre sanitari", "Centro sanitario", "Visualitzar", "Visualizar", "Compartir",
  "Format", "Formato", "Tipus de tractament", "Tipo de tratamiento", "Col·lectiu", "Colectivo", "Codi identificador", "Código identificador",
  "Esmorzar", "Desayuno", "Dinar", "Comida", "Berenar", "Merienda", "Sopar", "Cena", "Ressopó", "Resopón",
  "Prescripció vigent fins al", "Prescripción vigente hasta el", "Número de prescripció", "Número de prescripción",
  "Consultar", "Descarregar", "Descargar", "Tornar", "Volver", "Veure cites anteriors", "Ver citas anteriores",
  "Sol·licitar cita d'atenció primària", "Solicitar cita de atención primaria", "Accions relacionades amb aquesta cita", "Acciones relacionadas con esta cita",
  "Anul·lar la cita", "Anular la cita", "Afegir al calendari", "Añadir al calendario", "Veure el justificant", "Ver el justificante",
  "Saltar al contingut principal", "Saltar al contenido principal", "Navegació de perfil", "Navegación de perfil",
  // Notifications, previous medication and past appointments.
  "Notificacions", "Notificaciones", "Llistat de notificacions", "Listado de notificaciones",
  "Gestions relacionades", "Gestiones relacionadas", "Preferències de notificacions", "Preferencias de notificaciones",
  "Llistat de cites anteriors", "Listado de citas anteriores", "Lista de navegación",
  // Diagnoses and waiting lists. Not whether there are any: the page of the active ones has "Diagnòstics inactius" on it only if there are some.
  ...LABELS.diagnoses.title, ...LABELS.diagnoses.sections.active, ...LABELS["waiting-lists"].title,
  // The date filter of the reports.
  "Navegació del mes", "Mes anterior", "Mes següent",
  "Dades personals", "Datos personales", "Inici", "Inicio", "Informació clínica", "Información clínica", "Cites i agenda", "Citas y agenda",
];

/** Printed only on the pages of eConsulta and booking. Anywhere else these words could be the title of a visit or a report. */
export const CARE_LABELS: string[] = [
  "eConsulta", "eConsulta d'atenció primària", "eConsulta de atención primaria", "eConsulta d'altres especialitats", "eConsulta de otras especialidades",
  // Booking. No reason, day, hour, place or outcome.
  ...[LABELS.booking.title, LABELS.booking.oldTitle, LABELS.booking.sections, LABELS.booking.linkAction, LABELS.booking.assistant, LABELS.booking.leave, LABELS.booking.choose, LABELS.booking.hours, LABELS.booking.nextWeek].flat(),
  "Cites i consultes d'atenció primària", "Accedir", "Cerca assistida", "Búsqueda asistida", "Cerca directa", "Búsqueda directa", "Sol·licitar cita o gestió", "Solicitar cita o gestión",
  "Navegació de la setmana", "Navegación de la semana", "Setmana anterior", "Semana anterior",
];

/** Printed only on the older booking site. No reason, day, hour, name or place. "#" and "." are its public ids and classes. */
const OLDER_LABELS: string[] = [
  ...LABELS.booking.olderSteps, "#centreContainer", "#diaContainerNoTime", "#diaFinalContainerNoTime", "#errorDiv", "#overlay-back", "#mainForm", "#msgContainer",
  ".ui-datepicker", ".ui-datepicker-header", ".ui-datepicker-prev", ".ui-datepicker-next", ".ui-datepicker-title", ".ui-datepicker-calendar", ".dateAvailable", ".dateNotAvailable", ".ui-state-active", ".ui-datepicker-current-day",
  ".ui-state-disabled", ".dropdown-hores-mob", ".dropdown-toggle", ".dropdown-menu", ".dropdown-item", ".cultureSwitcher", ".user-dropdown", ".loader-container", ".buttonSolicitar", ".buttonSolicitarMobil", ".button-gestio-cites", ".button-solicitar-cites",
  ".box-meves-dades-mob", ".box", ".boxCalendar", ".boxBorderBottom", ".boxBorderTop", ".go-back", ".text-inquiry", ".propostaVisitaInfoOK", ".propostaVisitaInfoKO", ".warningBoxYellow", ".uploadFilesInfo", ".popup-content", ".buttonConfirmAccept", ".buttonConfirmCancel",
  "Cites, consultes i gestions", "Citas, consultas y gestiones", "Veure les teves cites", "Ver tus citas", "Destacats", "Destacados", "Motius", "Motivos", "Les meves dades", "Mis datos", "Nom", "Nombre", "CIP", "Centre", "Centro",
  "Selecciona la data.", "Selecciona la fecha.", "Selecciona l'hora.", "Selecciona la hora.", "Selecció hora", "Selección hora", "Sol·licitar", "Solicitar", "Consulta no presencial", "Desconnectar", "Desconectar",
  "Descarregar comprovant", "Descargar comprobante", "Anul·lar cita", "Anular cita",
];

/** If the tool cannot read the first page of that site, it tells the lines that have only words of this list. They are those of the public manual and of any page. No line of them is about one person: no illness, nothing that the site only offers to some, such as the midwife, and nothing that says that there is a visit or none, such as "tens" or "cap". */
export const OLDER_WORDS: string[] = (
  "veure les las teves meves totes cites cita visita visites consulta consultes consultar gestió gestions gestiona gestionar programar programades pendents properes demanar demana sol·licitar sol·licitud sol·licituds motiu motius altres presencial amb el la els l d del de i o a per en un una s et si que què com aquí no " +
  "metge metgessa essa ssa medicina infermer infermera infermeria família professional professionals sanitari equip centre centres atenció primària seguiment problema salut administració medicació tractament dubtes " +
  "tràmits administratius informació explica breument necessites agenda llista llistat detall estat resum calendari dia data hora mes setmana selecciona seleccionar tria triar cerca cercar opció opcions següents continua continuar següent torna tornar enrere accedir entrar tancar sortir desconnectar inici menú ajuda " +
  "idioma codi usuari identificació telèfon adreça accepta acceptar accepto he llegit condicions ús política privacitat protecció dades personals consentiment galetes legal avís nota important error ha produït sessió caducat carregant espera destacats urgent servei serveis disponible disponibles moment intenta més tard temporalment manteniment actualment línia " +
  "ver tus mis todas citas visitas consultas gestión gestiones programadas pendientes próximas pedir pide solicitar solicitud solicitudes motivo motivos otros con los y para se cómo médico médica enfermero enfermera enfermería familia profesional profesionales sanitario equipo centro centros atención primaria " +
  "seguimiento salud administración medicación tratamiento dudas trámites administrativos información brevemente necesitas lista detalle estado resumen calendario día fecha elige elegir opción opciones siguientes siguiente vuelve volver atrás acceder cerrar salir desconectar inicio ayuda " +
  "código usuario identificación teléfono dirección acepta aceptar acepto leído condiciones uso privacidad protección datos personales consentimiento cookies aviso importante producido sesión caducado cargando destacados urgente servicio servicios momento inténtalo tarde temporalmente mantenimiento actualmente línea"
).split(" ");

/** In this order: the page answers with positions in it. */
export const INSPECT_LABELS: string[] = [...PLAIN_LABELS, ...CARE_LABELS, ...OLDER_LABELS];

export const INSPECT_TAGS: string[] = (
  "a abbr address article aside b blockquote body br button caption cite code col colgroup dd del details dialog div dl dt em fieldset " +
  "figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr i iframe img input ins label legend li main menu nav ol optgroup option output " +
  "p picture pre progress q s section select small span strong sub summary sup svg table tbody td textarea tfoot th thead time tr u ul video"
).split(" ");

export const INSPECT_ROLES: string[] = (
  "alert alertdialog application article banner button cell checkbox columnheader combobox complementary contentinfo dialog document feed figure " +
  "form grid gridcell group heading img link list listbox listitem log main marquee math menu menubar menuitem menuitemcheckbox menuitemradio " +
  "navigation none note option presentation progressbar radio radiogroup region row rowgroup rowheader scrollbar search searchbox separator " +
  "slider spinbutton status switch tab table tablist tabpanel textbox timer toolbar tooltip tree treegrid treeitem"
).split(" ");
