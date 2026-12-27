import type { Region } from "../regions.ts";

/** Facts: the public start page and its script, read in 2026. The words of the menu are a guess: they come from the public list «Consultas disponibles». */
export const castillaYLeon: Region = {
  name: "Castilla y León", portal: "Carpeta del Paciente",
  start: "https://ciudadano.saludcastillayleon.es/capa/", hosts: ["ciudadano.saludcastillayleon.es"],
  // The start page can have the same address before and after the login.
  login: "^ciudadano\\.saludcastillayleon\\.es/($|capa/log(in|out)(/|\\.|$))", loginForm: "#btn-acceder-clave,#btn-acceder-certificado",
  loginWords: ["desde otra pestaña del navegador", "finalizada por motivos de seguridad"],
  menu: ["Informes"],
  sections: {
    meds: { path: [["Hoja de Medicación", "Visualización y descarga de la Hoja de Medicación"]] },
    appointments: { path: [["Consulta de citas pendientes de Atención Primaria", "Citas pendientes de Atención Primaria", "Citas pendientes"]], note: "Only visits in primary care. Specialist visits can be on the booking site." },
    reports: { path: [["Informes"]], note: "There are several kinds of reports, each with its own entry in the menu. If they are not listed, press «Informes» again: it opens and closes that list. If a report opens inside the page, press its «Descargar» if it has one: only then does the tool read the document itself." },
    summary: { path: [["Informe de Historia Clínica Resumida de Atención Primaria", "Historia Clínica Resumida de Atención Primaria", "Historia Clínica Resumida"]] },
    vaccines: { path: [["Hoja de vacunación"]] },
  },
  steps: [
    "Hoja de Medicación", "Hoja de vacunación", "Informes", "Informes de alta de hospitalización", "Informes de alta de urgencias", "Informes de cuidados al alta de enfermería", "Informes de consultas externas",
    "Informes de cribado de retinopatía diabética", "Informe de Pautas de Anticoagulación", "Informes de radiología", "Imágenes de radiología", "Informe de Historia Clínica Resumida de Atención Primaria",
  ],
  never: [
    "Modificación de Datos de Contacto en Tarjeta Sanitaria", "Modificación de Datos de Contacto", "Guardar", "Acceso a Carpeta de Paciente Tutorizado", "Regístrate",
    "Consulta de bajas laborales",
  ],
  warn: [["información puede no estar actualizada", "That part did NOT load. What is still on the page can be old, or belong to the part that was open before. Do not rely on it."]],
  notes: [
    "The names of the entries in the menu are a GUESS, because nothing after the login is public. If the tool does not find a part, look for it among the numbered buttons.",
    "Its public list of contents does not name lab results, past visits or waiting lists.",
    "Booking is on another site with its own login, which this tool opens as «castilla-y-leon-citas» after this session is ended.",
    "Keep only one tab of this site open: a second one can end the session.",
  ],
};
