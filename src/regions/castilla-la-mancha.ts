import type { Region } from "../regions.ts";

const VISITS = [["Inicio"], ["Cita Atención Primaria"], ["Ver citas"]];

/** Mi Salud Digital. Facts: the site's public files of November 2026. The login lives only in the page's memory, so an address would end it: every way here goes through the menu. */
export const castillaLaMancha: Region = {
  name: "Castilla-La Mancha", portal: "Mi Salud Digital",
  start: "https://sescam.jccm.es/misaluddigital/app/inicio", hosts: ["sescam.jccm.es"],
  login: "^sescam\\.jccm\\.es/(kcauth/|misaluddigital/(callback|app/identify))", loginWords: ["IDENTIFICARME"],
  sections: {
    meds: { path: [["Carpeta de Salud"], ["MEDICACIÓN"], ["Medicación Atención Primaria"]], unfold: 'ion-accordion:not(.accordion-expanded) > [slot="header"]', note: "The dose is inside the row of each medicine. The site may keep only one row open: press the others one by one. These are only the medicines from primary care." },
    appointments: { path: [...VISITS, ["Citas pendientes"]], note: "These are only the primary care visits. For the hospital, press «Inicio» and then «CITA ATENCIÓN HOSPITALARIA»." },
    "past-appointments": { path: [...VISITS, ["Citas pasadas"]], note: "These are only the primary care visits. For the hospital, press «Inicio» and then «CITA ATENCIÓN HOSPITALARIA»." },
    reports: { path: [["Carpeta de Salud"], ["INFORMES"], ["Informes Atención Primaria"]], note: "These are only the reports from primary care, from the day after the visit on. For the others, press «Carpeta de Salud», «INFORMES» and «Informes Atención Hospitalaria»." },
    labs: { path: [["Carpeta de Salud"], ["INFORMES"], ["Informes clínicos"]], note: "The values are inside each «Ver informe»." },
    vaccines: { path: [["Carpeta de Salud"], ["VACUNAS"]], note: "Not every vaccine in this list was given: look for «Administrada», «No Administrada», «Rechazada» or «Anulada»." },
    book: { path: [["Inicio"], ["Cita Atención Primaria"], ["Pedir cita"]], note: "Only for primary care. Choose a group, a reason and an hour: the tool asks for a yes each time, but nothing is booked before «Confirmar cita seleccionada»." },
    cancel: { path: [...VISITS, ["Citas pendientes"]], note: "Press «Anular cita» at the visit. A question follows, and there «Confirmar» cancels the visit and «Cancelar» keeps it. This is only for primary care." },
  },
  steps: [
    "Carpeta de Salud", "MEDICACIÓN", "Medicación Atención Primaria", "Activa", "Disponible en farmacia", "No activa", "INFORMES", "Informes Atención Primaria", "Informes Atención Hospitalaria", "Informes clínicos", "ALERGIAS", "VACUNAS", "ORTOPEDIA", "TAO",
    "Cita Atención Primaria", "CITA ATENCIÓN HOSPITALARIA", "Citas pendientes", "Citas pasadas", "Pedir cita", "Justificante de asistencia",
  ],
  never: [
    // That screen asks people not to use an AI for its list.
    "Medicación Atención Hospitalaria",
    "Cambiar", "Guardar cambios", "Deseo recibir notificaciones", "Activar usuario", "Desactivar usuario", "Desvincular dispositivo", "Notificación SMS", "CIP favoritos", "Videoconsulta", "Reprogramar", "Confirmo que comprendo y acepto estas condiciones.",
    "PASTILLERO DIGITAL", "Finalizar medicamento", "Reactivar medicamento", "Eliminar medicamento", "Eliminar", "Añadir pauta", "Actualizar pauta", "GUARDAR", "DONA SANGRE", "WiSESCAM", "SECRON", "SALUD RESPONDE",
  ],
  warn: [
    ["Confirmar cita seleccionada", "«Confirmar cita seleccionada» can book at once, without another question. It books the hour that is marked «(chosen)». If none is, look at the Chrome window first."],
    ["Indique el número de teléfono donde desee que le llamen", "«Aceptar» in this window books at once. «Cancelar» goes back."],
    ["Datos Adicionales", "«Aceptar» in this window books at once. «Cancelar» goes back."],
    ["Cita confirmada en otra hora", "Your hour was gone, and the site has ALREADY booked the other hour that it names. «Confirmar» keeps that visit. «Cancelar» deletes it. If you do nothing, it probably stays booked."],
    ["desea anular la cita seleccionada", "Here «Confirmar» CANCELS the visit, and «Cancelar» keeps it. Compare the day and hour first."],
    ["confirme su teléfono de contacto", "Answer this question about your telephone yourself, in the Chrome window."],
    ["no uses Google o Inteligencia Artificial", "The site asks people not to search this list with Google or an AI. Read it yourself in the Chrome window, and ask your doctor or pharmacist about it."],
  ],
  // The site makes whole cards and rows into buttons. Those that hold a button of their own are left alone.
  pressable: 'ion-card:not(:has(ion-item,ion-button,button,a,input)),ion-accordion > [slot="header"],#lista-tramites ion-list-header,#lista-tramites ion-item',
  chosenAt: ".hueco-selected",
  named: [[".btn-logout", "Cerrar sesión"]], logOut: ["Cerrar sesión", "Sí"],
  notes: [
    "The login lives only in the open page. If you reload that page or type an address there, you have to log in again.",
    "The page with your hospital medicines asks people not to use an AI for that list. So the tool does not open it: read it yourself in the Chrome window.",
    "The tool knows no diagnoses and no waiting lists here. Allergies are under «Carpeta de Salud».",
    "Only primary care visits can be booked or cancelled here. Hospital visits can only be looked at.",
    "The site can switch off some of its parts. Then the tool does not find the way to them.",
  ],
};
