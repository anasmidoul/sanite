import type { Region } from "../regions.ts";

/** Facts: the public first page and its scripts, read in 2026. The steps after it are only known from a description by ONCE of 2019. */
export const ceutaMelillaCitas: Region = {
  name: "Ceuta and Melilla, booking", portal: "Cita previa INGESA",
  start: "https://citaweb-ingesa.sanidad.gob.es/IngesaCitaWeb/citaprevia/inicio", hosts: ["citaweb-ingesa.sanidad.gob.es"],
  login: "^citaweb-ingesa\\.sanidad\\.gob\\.es/($|estaticos/|IngesaCitaWeb/($|citaprevia/($|inicio)))",
  // The card code works like a password, also if a later page asks for it again.
  loginForm: "#cip,#protdatosaccion",
  menu: ["Anterior"],
  sections: {
    appointments: { path: [["Consultar citas", "Consultar"]], note: "If the way is not found, press «Anterior» until the choice between a new visit and your visits is there." },
    book: { path: [["Solicitar nueva cita", "Solicitar nuevas citas", "Nueva cita"]], note: "The steps are: the doctor or nurse, the day, a part of the day, the hour, and «Confirmar». Days without a number in brackets cannot be chosen. The hours appear below." },
    // Never "Eliminar cita": a button beside one visit could have that name.
    cancel: { path: [["Eliminar citas pendientes", "Eliminar citas"]], note: "«Anular» beside a visit should open a question first. The answer to that question cancels the visit." },
  },
  never: ["Modificar", "Modificar cita", "Modificar citas", "Modificar citas aprobadas", "Borrar Paciente", "Nuevo Paciente"], neverAt: '[id*="modific" i],[onclick*="modific" i],[href*="modific" i]',
  pressable: ".btn,.btnhoras",
  warn: [
    ["Confirmar", "«Confirmar» does at once what this page asks. It can book a visit or cancel one."],
    ["Cita confirmada", "This message goes away after 20 seconds. The proof is the visit in the list: open «appointments»."],
  ],
  notes: [
    "There is no password. The patient types the code of their health card (CIP) and ticks the legal box by hand, in the Chrome window. If a later page asks for a DNI or NIE, they type that there too.",
    "Only visits with the family doctor and the nurse are here, no hospital visits.",
    "The pages after the first one are known only from a description of 2019, so words and steps can be different.",
    "The tool never presses «Modificar»: nobody knows whether the old visit is lost if a change stops halfway.",
  ],
};
