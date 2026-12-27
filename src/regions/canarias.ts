import type { Region } from "../regions.ts";

const SITE = "https://www3.gobiernodecanarias.org/aplicaciones/scs/miscs";

/** miSCS. Facts: the site's public files, read in December 2026. */
export const canarias: Region = {
  name: "Canarias", portal: "miSCS",
  start: `${SITE}/inicio`, hosts: ["www3.gobiernodecanarias.org"],
  login: "^www3\\.gobiernodecanarias\\.org/aplicaciones/scs/miscs/($|inicio|login-|crear-cuenta|politica-privacidad)",
  inside: "^www3\\.gobiernodecanarias\\.org/aplicaciones/scs/miscs/(home|medicacion|historial-clinico|citas|perfil|ajustes|tarjeta-sanitaria)",
  sections: {
    meds: { url: `${SITE}/medicacion`, unfold: ".v-expansion-panel-title", note: "This list has dates, but probably no doses. «Abrir mi receta electrónica en PDF» may say more." },
    appointments: { url: `${SITE}/citas`, note: "Visits of family members stand in the same list: look at the name on each one. For hospital visits, press «Atención Especializada»." },
    "past-appointments": { url: `${SITE}/citas`, path: [["Citas pasadas"]], note: "Visits of family members stand in the same list: look at the name on each one." },
    "waiting-lists": { url: `${SITE}/citas`, path: [["Lista de espera"]], note: "Look at the name on each entry: it can be a family member's." },
    reports: { url: `${SITE}/historial-clinico/informes_clinicos`, note: "More reports are under «Informes de consultas externas», «Informes de radiología y otras pruebas diagnósticas» and «Otros informes y documentos»." },
    labs: { url: `${SITE}/historial-clinico/analiticas`, note: "The values are inside each «Mostrar informe»." },
    summary: { url: `${SITE}/historial-clinico/diagnosticos_medicos`, note: "«Activos» and «Cerrados» are two lists: look at both. «Alergias» and «Antecedentes» are parts of their own." },
    vaccines: { url: `${SITE}/historial-clinico/vacunas` },
    book: { url: `${SITE}/citas`, path: [["Nueva cita"]], note: "Look at «Paciente» first: it can be a family member. The arrows of the calendar have no words, only «prev» or «next» in their sign. Check the hour in the summary." },
    cancel: { url: `${SITE}/citas`, note: "Press «Mostrar detalle» at the visit, then «Cancelar cita», and «Cancelar cita» again in the question. Afterwards open the list again: only that tells if it worked. Visits made by your doctor or nurse can only be cancelled by phone." },
  },
  steps: ["Saltar introducción", "Atención Primaria", "Atención Especializada", "Nueva cita", "Cita presencial", "Cita telefónica", "Lo antes posible", "Continuar", "Saltar este paso", "Mantener cita"],
  never: [
    // What happens to the old visit if this fails is not known.
    "Modificar cita",
    // On a page without access this logs out.
    "Iniciar sesión",
    "Vincular nuevo perfil", "Eliminar perfil vinculado", "Enviar Solicitud", "Crear cuenta", "Renovar receta", "Configurar toma", "Añadir recordatorio", "Fijar Documento", "Renombar", "Eliminar documento",
  ],
  // The only boxes to tick here say that a medicine was taken, or change settings.
  neverAt: '.v-selection-control,input[type="checkbox"]',
  warn: [
    ["¡Cita cancelada!", "This does NOT prove it: the site writes these words even when the cancelling failed. Open the list of your visits again. If the visit is still there, it is NOT cancelled. If the list is empty or an error stands there, ask your centre by phone."],
    ["Seguro que quieres cancelar tu cita", "Here «Cancelar cita» CANCELS the visit at once, and «Mantener cita» keeps it."],
    ["Aún no ", "This is not proof that there is nothing: when this site fails to load a list, it can write the same words. If you expected something here, open it again later or ask your centre."],
    ["Confirma tu cita", "«Confirmar» books at once. Check the patient, the day and the hour first. It is only booked if the site then writes «Tu cita ha sido correctamente programada»."],
    ["agendar esta nueva cita ese mismo día", "«Agrupar cita» changes the day that you chose. «Saltar este paso» keeps it."],
    ["no tienes acceso a esta sección", "You logged in for primary care visits only, so this says nothing about your record. To see it, log out and log in under «Todos los servicios»."],
  ],
  pressable: ".fc-daygrid-day:has(.selectable-event)",
  chosenAt: ".type-hour.selected",
  opensAt: ".fc-customPrevButton-button,.fc-customNextButton-button",
  logOut: ["Cerrar sesión", "Cerrar sesión"],
  notes: [
    "After 5 minutes without use the site logs you out. Then log in again in the Chrome window.",
    "The first time, the site leads you to its privacy page. Read it and accept it yourself in the Chrome window, or no part opens. The tool does not look at that page.",
    "Log in under «Todos los servicios»: the login for primary care visits does not open your record.",
    "Visits of family members who are linked to you stand in the same list as yours.",
    "To move a visit, call your centre or do it yourself in the Chrome window: the tool never presses «Modificar cita».",
  ],
};
