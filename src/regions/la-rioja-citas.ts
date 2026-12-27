import type { Region } from "../regions.ts";

/** Facts: the public login page of December 2026, and an unofficial guide of November 2017 with pictures of the pages after it. */
export const laRiojaCitas: Region = {
  name: "La Rioja, booking", portal: "Cita previa Rioja Salud",
  start: "https://cita-previa.riojasalud.es/", hosts: ["cita-previa.riojasalud.es"],
  // Matches nothing: no address is known to be only for the login, so the page itself has to say it.
  login: "(?!)", loginForm: "#cip", loginWords: ["Acceso a Cita Previa"],
  // All on one page. Its address after the login is not known, so the tool stays on it.
  sections: {
    appointments: { note: "Only visits in primary care. Those with specialists are in the Carpeta del Ciudadano: la-rioja." },
    book: { note: "The site offers one hour: the first free one from the day and hour in the form. If you want another one, change the day or the hour and search again. Which button takes the offer is not public, so any button beside it may book." },
    cancel: { note: "«Anular» stands beside the visit. The first press may already cancel." },
  },
  // They only look for a free hour.
  steps: ["Buscar cita médico", "Buscar cita enfermera"],
  warn: [["Ya dispone de cita para su", "The site allows one visit with each professional. For another one, the visit you have must be cancelled first, and nobody can promise that a new one is free."]],
  notes: ["This site has only primary care visits: seeing, booking and cancelling them.", "The words of the pages after the login come from a guide of 2017, so something can look different today."],
};
