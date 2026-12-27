import type { Region } from "../regions.ts";

/** Facts: the official manuals, with pictures of 2014 and about 2015, and the public login page of December 2026. */
export const laRioja: Region = {
  name: "La Rioja", portal: "Carpeta del Ciudadano",
  // The login leads back to http.
  start: "https://carpetaciudadano.riojasalud.es/", hosts: ["carpetaciudadano.riojasalud.es"], http: true,
  // Matches nothing: the login is on a host of its own, where the tool only waits.
  login: "(?!)",
  sections: {
    meds: { path: [["Mi historial clínico"], ["Recetas"]] },
    appointments: { path: [["Inicio"]], note: "This is the summary on the first page. The lists themselves are under «Mis citas médicas»: «Citas de Atención Primaria» and «Citas de Atención Especializada»." },
    reports: { path: [["Mi historial clínico"], ["Informes y pruebas"]], note: "Choose a type of report first. Some tests have to be asked for under «Informes y pruebas diagnósticas»: that sends a request." },
    labs: { path: [["Mi historial clínico"], ["Informes y pruebas"]], note: "Lab results are under «Resultados de pruebas de laboratorio»." },
    summary: { path: [["Mi historial clínico"], ["Informes y pruebas"]], note: "The summary of your record is the report «Historia Clínica Resumida»." },
    vaccines: { path: [["Mi historial clínico"], ["Historial de vacunación"]], note: "The site gives your vaccines as a PDF." },
    book: { path: [["Mis citas médicas"], ["Citas de Atención Primaria"]], note: "Primary care only. The site offers the first free hour, and one press on it probably books it at once. Nobody who made this tool has seen the steps here, so any button may be the one that books." },
    cancel: { path: [["Mis citas médicas"], ["Citas de Atención Primaria"]], note: "Primary care only. Specialist visits can only be seen here. The first press on «Anular» may already cancel." },
  },
  steps: ["Mis citas médicas", "Mi historial clínico", "Citas de Atención Primaria", "Citas de Atención Especializada", "Historia Clínica Resumida", "Atención Primaria", "Cuidados de enfermería", "Atención en urgencias", "Alta de hospitalización", "Resultados de pruebas de Imagen", "Resultados de pruebas de laboratorio"],
  never: ["Administración", "Contactar", "Petición de nueva Tarjeta Sanitaria", "Suscripciones", "Protección de acceso por tarjeta", "Protección acceso con tarjeta", "Habilitación App móvil", "Solicitar nuevo acceso", "Revocar", "Donaciones de sangre"],
  neverUnder: ["Peticiones pendientes de pruebas", "No hay peticiones pendientes de pruebas"],
  warn: [["Peticiones pendientes de pruebas", "«Solicitar» beside «Peticiones pendientes de pruebas» sends a request for tests. It books no visit, and the tool does not press it."]],
  notes: [
    "If the site first asks whose record to open, such as yours or a child's, choose it yourself in the Chrome window.",
    "The words of the pages after the login are guesses from manuals of about 2014, so a part may not be found.",
    "For booking alone there is another site, which asks only for CIP or TIS and NIF or NIE: la-rioja-citas.",
    "The manuals name no past visits and no waiting lists.",
  ],
};
