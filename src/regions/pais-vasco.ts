import type { Region } from "../regions.ts";

const CODE = "The «Código de Cita» with its number is the only proof of a booked visit. Write it down: outside the record you need it to cancel.";
const ACTIVITY = ["Actividad", "Jarduera", "Actividad > ver más", "Jarduera > ikusi gehiago"];

/** Facts: the public questions and answers of the Carpeta de Salud and of Cita Previa, the public scripts of both, December 2026, and the course about them of KZgunea, the Basque Government's digital learning service, with pictures of 2024 and 2025. The Basque words of the menu are mostly not known. */
export const paisVasco: Region = {
  name: "País Vasco", portal: "Osakidetza, Carpeta de Salud",
  start: "https://micarpetasaludberria.osakidetza.eus/web/guest/acceso", hosts: ["micarpetasaludberria.osakidetza.eus", "zitaberria.osakidetza.eus"],
  login: "^micarpetasaludberria\\.osakidetza\\.eus/((eu|es)/)?(web/guest(/?$|/(acceso|faq)(/|$))|$)|^zitaberria\\.osakidetza\\.eus/o22PlamWar/(iniciologin|login)\\.do",
  loginForm: 'form#izenpeForm,input[name="tisPac"]',
  // The user's name at the top opens the entries to log out.
  menu: ["Inicio", "Hasiera", "Menú de usuario"], named: [["#dropdownMenuButton", "Menú de usuario"]],
  sections: {
    meds: { path: [["Tratamiento", "Tratamendua", "Tratamiento activo > ver más", "Tratamendu aktiboa > ikusi gehiago"]], note: "«Suspendidos» and «Finalizados» show the medicines that were stopped or have ended." },
    appointments: { path: [["Citas", ...ACTIVITY]], note: "Visits can stand among other recent activity." },
    "past-appointments": { path: [ACTIVITY], note: "Visits stand among other activity. «Desde enero» and «Hasta diciembre» choose the year: then press «Buscar»." },
    reports: { path: [["Informes y analíticas", "Txostenak eta analitikak"]], note: "Reports and lab results are one list, with several pages. A result comes 7 days after its date, so one that is not there can still come." },
    labs: { path: [["Informes y analíticas", "Txostenak eta analitikak"]], note: "Reports and lab results are one list, with several pages. A result comes 7 days after its date, so one that is not there can still come." },
    vaccines: { path: [["Más información clínica", "Informazio kliniko gehiago"], ["Vacunas", "Historial de vacunación"]], note: "Vaccines given by the old health offices are missing there." },
    "waiting-lists": { path: [["Trámites", "Izapideak"], ["Lista de espera", "Lista de Espera Quirúrgica", "Kirurgiako itxarote-zerrenda"]], note: "Only operations, and only the most frequent ones." },
    book: { path: [["Nueva cita", "Zita berria"]], note: `Only primary care. First you choose the hour, and then «Confirmar cita» books it at once. If the button after the hour has another name, take it for the one that books. ${CODE}` },
    cancel: { path: [["Citas", ...ACTIVITY]], note: "Only visits of primary care can be cancelled here, not those of a hospital. A visit cannot be moved: cancel it and book another one." },
  },
  steps: ["Suspendidos", "Finalizados", "Pedir una nueva cita", "Consultar o anular mis citas", "Volver paso anterior"],
  // A button of the booking that could go on under this name.
  ask: ["Buscar", "Bilatu"],
  never: ["Nueva entrada", "Nueva duda", "Dudas con mi médico", "Aportar información", "Recordatorio de cita", "Datos", "Acceso a Terceros", "Generar código"],
  warn: [["Código de Cita", CODE], ["zitaren kodea", CODE], ["seguro/a que quiere cancelar la cita", "«Sí, cancelar la cita» cancels the visit at once. «No cancelar la cita» keeps it."]],
  notes: [
    "The first time, the site asks you to accept its legal notice. Only you can do that, in the Chrome window.",
    "If you can open the records of other people, look at the name in the Chrome window: the tool cannot tell whose record is open.",
    "The questions and answers of this site name no list of diagnoses. Allergies are in «Alergias», under «Más información clínica».",
    "After booking, if a part is not found, go back to the first page of the record in the Chrome window and repeat.",
  ],
};
