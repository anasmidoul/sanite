import type { Region } from "../regions.ts";

const at = "https://esaude.sergas.gal/EPACI_epaciente/";

/** Facts: the public script and texts of the portal (version 01.34), read in 2026. Its menu comes from the server, so the parts are opened by their address. */
export const galicia: Region = {
  name: "Galicia", portal: "É-Saúde",
  start: at, hosts: ["esaude.sergas.gal"],
  // The page "home" has the same address before and after the login.
  login: "^esaude\\.sergas\\.gal/($|EPACI_epaciente/($|oauth2|terms))", loginWords: ["Acceder a É-Saúde", "requiere autenticación", "require autenticación"],
  sections: {
    meds: { url: `${at}home`, note: "The medicines are a document: press «Hoja de medicación activa», if this page has it. Some medicines can be left out of it: they are in «Documentos con PIN de confidencialidad», and only the patient types that PIN." },
    appointments: { url: `${at}schedule`, note: "The page says how many months it covers. A visit with «No se efectuará» or «Non se efectuará» will NOT take place." },
    "past-appointments": { url: `${at}activity`, note: "It shows one year at a time: choose another one in the list of years." },
    reports: { url: `${at}sergas-reports`, note: "Press a report to open it. Those under «Informes aún no disponibles» can only be opened from the day that stands there." },
    "waiting-lists": { url: `${at}surgical-waiting-list`, note: "Only waiting lists for an operation." },
  },
  menu: ["Menú de usuario"], named: [["#btnUserActions", "Menú de usuario"]],
  steps: ["Hoja de medicación activa", "Folla de medicación activa", "Plan de dispensación", "Justificante", "Xustificante"],
  never: [
    "Volver a ser yo", "Guardar modificaciones", "Modificación de datos de contacto", "Modificación de tus suscripciones", "Mi perfil", "Ajustes", "Mis datos personales", "No volver a mostrar estos avisos",
    "Marcar como favorito", "Asociaciones", "Comunidades", "Entrenamiento en salud",
    "Volver a ser eu", "Gardar modificacións", "Modificación das túas subscricións", "O meu perfil", "Axustes", "Os meus datos personais", "Non volver a amosar estos avisos", "Asociacións", "Entrenamento en saúde",
  ],
  neverAt: '[href*="/profile"]', pressable: "app-sergas-report a", opensAt: "app-sergas-report a",
  warn: [["Vas a acceder a los datos de", "This question changes to the record of ANOTHER person. Say yes only if the patient asked for exactly that."], ["Vas acceder ós datos de", "This question changes to the record of ANOTHER person. Say yes only if the patient asked for exactly that."]],
  notes: [
    "This tool only reads here. Booking and cancelling are on another site, «Cita previa» at cita.sergas.gal, which this tool does not know. The patient can do it there by hand.",
    "The site does not name lab results or diagnoses as a part of their own. They may be among the reports.",
    "If the patient can open the record of somebody else, the page says «Accedido por».",
  ],
};
