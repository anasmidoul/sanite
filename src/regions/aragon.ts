import type { Region } from "../regions.ts";

const RECORD = "https://www.saludinforma.es/portalsi/web/salud/servicios-prestaciones/carpeta-de-sanite";
const VISITS = "https://www.saludinforma.es/CitaPreviaTotem/citaprevia/start.htm";
const GUESSED = "The words of this menu are only known from the page before the login.";

/** Facts: the public login pages, scripts and styles of saludinforma.es, December 2026. Nobody has seen the pages after the login. crearcita.htm and anulacita.htm act as soon as they are opened: they must never be an address here. */
export const aragon: Region = {
  name: "Aragón", portal: "Salud Informa / Carpeta de Salud",
  start: RECORD, hosts: ["www.saludinforma.es"],
  login: "^www\\.saludinforma\\.es/CitaPreviaTotem/(start|validate|startExit|muestraPinSanidad)\\.htm",
  // The record has the same address before and after the login, and the booking login can stand in a frame.
  loginForm: "form#validationForm,form#captchaForm,#mfe_iframe,#sessionCaducada",
  sections: {
    meds: { url: RECORD, path: [["Hoja de tratamiento", "Tratamiento", "Medicación"]], note: GUESSED },
    appointments: { url: VISITS, note: "These are the visits of the booking pages. A visit with a specialist can stand in a part of its own." },
    "past-appointments": { url: VISITS, note: "Past visits have a part of their own on this page. Look for its heading or tab." },
    reports: { url: RECORD, path: [["Informes", "Informes de alta", "Informes médicos"]], unfold: "#botonInformes", note: GUESSED },
    summary: { url: RECORD, path: [["Historia clínica de atención primaria", "Historia clínica"]], note: GUESSED },
    "waiting-lists": { url: RECORD, path: [["Lista de espera quirúrgica", "Lista de espera"]], note: "Only the list for operations. The tool does not ask to leave it." },
    book: { url: VISITS, path: [["Solicitar una nueva cita", "Solicitar nueva cita", "Solicitar cita", "Nueva cita"]], note: "Only up to 30 days ahead. Marked days in the calendar are probably your own visits, not free days. The only sure proof of a booking is the visit in your list: open appointments." },
    cancel: { url: VISITS, note: "Each visit of primary care should have a sign to cancel it. For a specialist the site only sends a request. After you close a question, open this part again before the next one: the site can answer both together." },
  },
  never: ["Mis datos", "Mis mensajes", "Opinión usuarios"],
  neverAt: '.icono_modificar,.icono_telefonica,#modificarEspecializada,#cambiarATelefonicaEspecializada,#confirmacionEmail,#confirmacionAnulacionLeq,form[id^="envAnu"],[onclick*="Leq"],.botonRepresentados,.entrarRep,.salirRep,#btnVideoConsulta,#btnVideoConsultaAvaiable,[href*="anularCitaVacunacionCovid"],[onclick*="anularCitaVacunacionCovid"]',
  oneQuestion: true,
  warn: [
    ["Desea confirmarla", "«Confirmar» books this visit at once."],
    ["Si continúa se anulará la cita", "One button cancels the visit at once, the other only closes this question. A button «Cancelar» can be the one that only closes it and keeps the visit."],
    ["se solicitará la anulación de la cita", "This only asks for the visit to be cancelled. It is NOT cancelled until the hospital says so."],
    ["no puede ser reservada desde el portal SaludInforma", "If you cancel this visit, you cannot book it again on this site."],
    ["anular TODAS sus citas", "This cancels ALL those visits, not one."],
    ["renovación de su tratamiento de larga duración", "This is no usual visit: it asks the doctor to renew a long treatment."],
  ],
  notes: [
    "The record and the visits have two logins. The tool starts at the record. The first time you open appointments, book or cancel, the site can ask for the second login: log in there in the Chrome window and repeat. If a login with Cl@ve or a certificate does nothing there, open «Cita primaria / especializada» in the menu of the site and log in on that page.",
    "Logging out can leave the other one of the two logins open on the site. The tool then closes Chrome and deletes its data, so nobody can go on with it here.",
    "If you do not want that second login, go back to «Carpeta de salud» in the Chrome window before you open a part of the record.",
    "The login with the health card opens only the visits, and has a question that only you may answer.",
    "Lab results and vaccines are not named on this site as far as we know. That does not mean that you have none.",
  ],
};
