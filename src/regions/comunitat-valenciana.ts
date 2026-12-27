import type { Region } from "../regions.ts";

const url = "https://hseavs.san.gva.es/hse/hseportal/inicio";
const menu = ["Informes médicos", "Informes mèdics"];
const title = "Look at the title above the table: if it is not the one of this part, the list did NOT load, and the table is an older one.";

/** Facts: the public script and texts of the portal, read in 2026. A reload keeps the login and closes a menu that was left open. */
export const comunitatValenciana: Region = {
  name: "Comunitat Valenciana", portal: "Historia de Salud Electrónica",
  start: url, hosts: ["hseavs.san.gva.es"],
  login: "^hseavs\\.san\\.gva\\.es/($|hse/($|rest/|portalconfig|hseportal/($|desconexion|mantenimiento)))",
  loginWords: ["Acceso denegado. Serás redirigido", "no dispone de acceso habilitado a este portal", "No se ha podido completar la autenticación", "no disposa d'accés habilitat a aquest portal", "No s'ha pogut completar l'autenticació"],
  sections: {
    reports: { url, path: [menu], note: `This opens the menu of the reports. Press the kind that you want. ${title}` },
    labs: { url, path: [menu, ["Pruebas de Laboratorio", "Proves de Laboratori"]], title: ["Pruebas de Laboratorio", "Proves de Laboratori"], note: `The values are only inside each report: press its «Visualizar informe». ${title}` },
    summary: { url, path: [menu, ["Historia Clínica Resumida", "Història Clínica Resumida"]], title: ["Historia Clínica Resumida", "Història Clínica Resumida"], note: `The summary is a document: press its «Visualizar informe». ${title}` },
  },
  // The entries of its menus, the buttons that open a report, and the one for the next page of a list.
  steps: [
    ...menu, "Informes médicos nacionales", "Informes mèdics nacionals", "Resumen de Paciente Europeo", "Resum de Pacient Europeu", "Historia Clínica Resumida", "Història Clínica Resumida",
    "Informe Clínico de Urgencias", "Informe Clínic d'Urgències", "Informe Clínico de Alta Hospitalización", "Informe Clínic d'Alta Hospitalització", "Informe Clínico de Consulta Externa", "Informe Clínic de Consulta Externa",
    "Informe Clínico de Hospitalización a Domicilio", "Informe Clínic d'Hospitalització a Domicili", "Informe Clínico de Atención Primaria", "Cuidados de Enfermería", "Cures d'Infermeria",
    "Pruebas de Laboratorio", "Proves de Laboratori", "Pruebas de Imagen", "Proves d'Imatge", "Otras Pruebas Diagnósticas", "Visualizar informe", "Siguiente", "Següent",
  ],
  never: ["Mostrar informe", "Enviar", "Presentar reclamació", "Compartir imágenes", "Compartir imatges", "Copiar URL", "Copiar PIN", "Desconnectar"], neverUnder: ["Visibilidad", "Visibilitat", "Incidencia", "Incidència"],
  warn: [["Error al consultar", "That list did NOT load. The table on the page is an older one, from the part that was open before."]],
  notes: [
    "This site has only reports, lab results, images and a summary. It has no list of medicines, no visits, no vaccines and no waiting lists.",
    "Booking and the next visits are on another site: GVA +Salut, or sede.gva.es. The tool does not go there. The patient can do it there by hand.",
    "The site ends the session after 10 minutes without use. The tool does not press «Mantener sesión».",
    "A report about an image appears only 30 days after it was signed.",
  ],
};
