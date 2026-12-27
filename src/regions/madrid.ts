import type { Region } from "../regions.ts";

/** Facts: the public login page with its scripts and texts, and the information page of the region, read in 2026. That the menu uses the words of that page is likely, not certain. */
export const madrid: Region = {
  name: "Comunidad de Madrid", portal: "Mi Carpeta de Salud",
  start: "https://www.carpetavirtual.sanidadmadrid.org/cavi/mvc/inicio/login", hosts: ["www.carpetavirtual.sanidadmadrid.org"],
  login: "^www\\.carpetavirtual\\.sanidadmadrid\\.org/($|cavi/($|mvc/($|info/|inicio/(login|brokerid))))", loginForm: "#certAcceder",
  loginWords: ["Ha caducado la sesión", "Su sesión ha terminado al"],
  menu: ["Mi información clínica", "Datos clínicos"],
  sections: {
    meds: { path: [["Medicación", "Medicación activa"]] },
    appointments: { path: [["Mi calendario de citas"]], note: "Only visits that are still to come. This page may have buttons that change or cancel a visit: nobody has tried them with this tool." },
    reports: { path: [["Informes de consulta, alta y urgencias"]] },
    labs: { path: [["Pruebas de laboratorio"]], note: "Those of primary care go back only 2 years." },
    summary: { path: [["Problemas de salud en Atención Primaria", "Problemas de salud"]], note: "These are the health problems written down in primary care. Allergies have their own entry, «Alergias y reacciones»." },
    vaccines: { path: [["Vacunas"]] },
  },
  // The entries of its menu.
  steps: ["Mi información clínica", "Datos clínicos", "Medicación", "Historial farmacológico", "Mi calendario de citas", "Pruebas de laboratorio", "Alergias y reacciones", "Vacunas", "Cuidados de enfermería", "Datos de mi salud"],
  never: ["Añadir nueva alergia", "Añadir nueva vacuna", "Mi consulta online", "Mis datos administrativos", "Solicitud de acompañamiento a pacientes", "Libre elección sanitaria", "Ayúdenos a mejorar"],
  neverAt: ".editicon,.borraricon", pressable: ".detailicon",
  warn: [["No se ha podido cargar el listado", "That list did NOT load. This does not mean that there is nothing."]],
  notes: [
    "This tool only reads here. Booking and cancelling are on another site, «Cita sanitaria» of the Comunidad de Madrid, which this tool does not know. The patient can do it there by hand.",
    "A login in another browser ends this session, so do not use both at the same time.",
    "The waiting list for operations is under «Más servicios sanitarios». The tool does not open it.",
    "The site itself says that it does not show everything and that it can have mistakes.",
  ],
};
