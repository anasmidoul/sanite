import type { Region } from "../regions.ts";

const RECORD = "https://miastursalud.sespa.es/miastursalud";

/** Mi asturSalud. Facts: the citizen manual v.2.05 of 2025, and the site's public files of December 2026. */
export const asturias: Region = {
  name: "Asturias", portal: "Mi asturSalud",
  start: "https://miastursalud.sespa.es/", hosts: ["miastursalud.sespa.es"],
  login: "^miastursalud\\.sespa\\.es/($|login|logout|miastursalud/(privacy|error|post-logout))", inside: "^miastursalud\\.sespa\\.es/miastursalud/",
  menu: ["Menú"],
  sections: {
    meds: { url: `${RECORD}/medicacion` },
    appointments: { url: `${RECORD}/citas`, note: "Hospital visits are only in this list after a login with Cl@ve. To open a visit, press its row: the tool asks for a yes, but this only shows it." },
    reports: { url: `${RECORD}/informes`, note: "To open a report, press its row." },
    labs: { url: `${RECORD}/informes`, note: "Lab results have no part of their own: they are among all the reports. To open one, press its row." },
    summary: { url: `${RECORD}/home`, path: [["Problemas y Antecedentes", "Problemas/Antecedentes"]], note: "«Problemas» and «Antecedentes» are two lists: look at both. Allergies are under «Alergias» on the first page." },
    vaccines: { url: `${RECORD}/home`, path: [["Vacunas"]], note: "«Administradas» are the vaccines that were given. «Negadas» is a list of its own: those were not given." },
    book: { url: `${RECORD}/citas`, path: [["Solicitar cita de At. Primaria"]], note: "Only for primary care. The site proposes one hour, and «Seleccionar otro horario» shows others. The booked hour can be up to 30 minutes later than the one you choose: read it again at the end." },
    cancel: { url: `${RECORD}/citas`, note: "Press the row of the visit, then «Cancelar Cita». A question follows, and there «Aceptar» cancels the visit and «Cancelar» keeps it. This is only for primary care." },
  },
  steps: ["Próximas citas", "Calendario", "Solicitar cita de At. Primaria", "Medicina de Familia", "Pediatría", "Enfermería", "Cita Presencial", "Cita Telefónica", "Seleccionar otro horario", "Continuar", "No, contactaré con mi centro de salud", "Administradas", "Negadas", "Problemas", "Antecedentes", "Personales", "Familiares"],
  never: [
    "Añadir nueva tarjeta", "Añadir", "Eliminar usuario", "Accesos delegados voluntarios", "Escanear tarjeta sanitaria virtual", "Preferencias de comunicación", "Marcar como leídas", "Borrar seleccionadas", "Acceder a la videoconsulta",
    "Trámites online", "Solicitar trámite", "Solicitar nuevo trámite", "Cancelar solicitud",
    // Hospital visits: these lead to a request that people at the hospital read.
    "Modificar cita", "Anular cita", "Realizar solicitud",
  ],
  warn: [
    ["eliminará automáticamente la/s anterior/es", "If you go on and book, the site DELETES the visit that you already have with this professional. Stop here if you want to keep it."],
    ["indíquenos el motivo de la cita", "«Confirmar» books at once, without another question. If you already have a visit with this professional, the site deletes that one."],
    ["Si, registrar cita administrativa", "«Si, registrar cita administrativa» books at once, and only with the office of your centre, not with a doctor or nurse. «No, contactaré con mi centro de salud» books nothing."],
    ["deseas anular la cita", "Here «Aceptar» CANCELS the visit, and «Cancelar» keeps it."],
    ["sólo se visualizan citas de Atención Primaria", "This list is not complete: hospital visits are missing. To see them, log out and log in with Cl@ve."],
  ],
  // Every row of this page is a report, and pressing it only downloads that.
  opensAt: "ion-item", opensOn: "/informes$",
  logOutAt: `${RECORD}/home`,
  // The site makes whole rows and cards into buttons. Those that hold a button or a field of their own are left alone.
  pressable: ":is(ion-item,ion-card):not(:has(ion-item,ion-button,button,a,input,textarea,ion-select,ion-input,ion-textarea,ion-checkbox,ion-radio,ion-toggle))",
  notes: [
    "Log in with Cl@ve: with the health card alone the site only has your primary care visits.",
    "If the site first asks you to accept its terms of use, read them and decide yourself in the Chrome window. The tool does not look at that page.",
    "Only primary care visits can be booked or cancelled here. For the hospital the site only has a request form, which the tool does not press.",
    "The tool knows no list of past visits here. «Listas de espera» seems to have general waiting times, not your own place.",
  ],
};
