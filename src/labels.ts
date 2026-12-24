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
    otherSections: ["Cites anteriors", "Citas anteriores"],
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
    otherSections: [] as string[],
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
    // LMS shows it only where its own online booking is in use.
    booking: { from: "appointments" as const, under: null, link: ["Sol·licitar cita d'atenció primària", "Solicitar cita de atención primaria"] },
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
} as const;
export type Screen = (typeof LISTS)[keyof typeof LISTS];
/** Screens whose items the tool opens, each on a page of its own. */
export type ItemScreen = "meds" | "appointments";

export type LinkedPage = keyof Labels["links"];

/** What "salud inspect" can show. "page" is whatever the user has open. */
export const INSPECTIONS = ["meds", "previous-meds", "appointments", "past-appointments", "reports", "notifications", "booking", "page"] as const;
export type Inspection = (typeof INSPECTIONS)[number];

// What "salud inspect" may print. Structure words only: values that describe a person's care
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
  // The date filter of the reports.
  "Navegació del mes", "Mes anterior", "Mes següent",
  "Dades personals", "Datos personales", "Inici", "Inicio", "Informació clínica", "Información clínica", "Cites i agenda", "Citas y agenda",
];

/** Printed only on the pages of eConsulta and booking. Anywhere else these words could be the title of a visit or a report. */
export const CARE_LABELS: string[] = [
  "eConsulta", "eConsulta d'atenció primària", "eConsulta de atención primaria", "eConsulta d'altres especialitats", "eConsulta de otras especialidades",
  // Booking. No reason, day, hour, place or outcome.
  "Sol·licitud de cites d'atenció primària", "Solicitud de citas de atención primaria", "Sol·licitud de cites i consultes", "Solicitud de citas y consultas",
  "Cites i consultes d'atenció primària", "Accedir", "Acceder", "Cerca assistida", "Búsqueda asistida", "Cerca directa", "Búsqueda directa",
  "Destacats", "Destacados", "Símptomes i cures", "Síntomas y curas", "Medicació i vacunes", "Medicación y vacunas", "Seguiment i control", "Seguimiento y control",
  "Altres consultes de salut", "Otras consultas de salud", "Sol·licitar cita o gestió", "Solicitar cita o gestión", "Assistent digital", "Asistente digital",
  "Sortir", "Salir", "Botó, Sortir", "Botón, Salir",
  "Seleccionar", "Seleccionar Hora",
  "Navegació de la setmana", "Navegación de la semana", "Setmana anterior", "Semana anterior", "Setmana següent", "Semana siguiente",
];

/** In this order: the page answers with positions in it. */
export const INSPECT_LABELS: string[] = [...PLAIN_LABELS, ...CARE_LABELS];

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
