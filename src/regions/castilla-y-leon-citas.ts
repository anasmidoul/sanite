import type { Region } from "../regions.ts";

const way = { path: [["Profesional Sanitario"]] };

/** Facts: the public template, script and messages of the booking page, read in 2026. No part has an address here, because a reload logs the patient out. */
export const castillaYLeonCitas: Region = {
  name: "Castilla y León, booking", portal: "Cita previa Sacyl",
  start: "https://citaweb.saludcastillayleon.es/CitaPreviaWeb/#/start", hosts: ["citaweb.saludcastillayleon.es"],
  login: "^citaweb\\.saludcastillayleon\\.es/(?!CitaPreviaWeb/[^#]*#/(citas|resguardo))", inside: "/CitaPreviaWeb/[^#]*#/citas",
  sections: {
    appointments: { ...way, note: "Specialist visits are under «Citas Especializada». If that button is not there, this does NOT mean that there are none: the site also hides it when they do not load." },
    book: { ...way, note: "Choose the kind of professional, then the reason, which only the patient can choose, and press «Solicitar Cita». Then write the day (dd/mm/yyyy) first and the hour after it. The site gives no list of free hours, only the first free one after that moment." },
    cancel: { ...way, note: "«Anular Cita» beside a visit opens a question that names the visit. «SI» cancels it, «NO» keeps it." },
  },
  // Each of these only opens or closes a question, as the script shows.
  steps: ["Solicitar Cita", "Anular Cita", "NO", "OK"],
  never: ["Enviar", "Enviar por E-mail", "Imprimir", "Cancelar/Cambiar paciente", "Cambiar paciente"], neverAt: 'a:has([title*="mail" i]),a:has([title="Imprimir"])',
  // Links without an address, which nothing else shows to be buttons.
  pressable: "[ng-click]",
  release: ["Para Reservar esta cita pulse ACEPTAR", "Cancelar"],
  logOut: ["Cancelar/Cambiar paciente", "Cambiar paciente"],
  warn: [
    // Only the small form for the day and the hour has this button.
    ["Limpiar", "«Reservar» books nothing yet, but the site then HOLDS a real hour for this patient. Press it only once for each wish of the patient, never to look around, and always answer the message that follows."],
    ["Para Reservar esta cita pulse ACEPTAR", "The site is HOLDING this hour now. Always answer: «Aceptar» books it, «Cancelar» gives it back. If the patient does not decide soon, press «Cancelar». Do not close the window before."],
    ["No se han podido obtener las citas", "The visits did NOT load. This does not mean that there are none."],
  ],
  notes: [
    "The patient types the card code, the first surname and the letters of the picture by hand, in the Chrome window.",
    "Do not reload that page or open it in a second tab: the site then logs out, and an hour that it holds may stay taken.",
    "«Reservar» makes the site hold a real hour. So the tool makes only one search for each wish of the patient, and the message after it must always be answered.",
    "The tool sends nothing to the administrative desk, and no receipt by e-mail, because that also changes the contact data on the health card.",
    "The record is on another site, which this tool opens as «castilla-y-leon» after this session is ended.",
  ],
};
