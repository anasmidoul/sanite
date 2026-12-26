import type { Region } from "../regions.ts";

const HOME = "https://saludextremadura.ses.es/csonline/index.xhtml";
const VISITS = "https://saludextremadura.ses.es/csonline/aud/citas/consultarCitas.xhtml";

/** Facts: the portal's public pages, its menu, help and legal terms, of December 2026. Nobody has seen a page after the login. */
export const extremadura: Region = {
  name: "Extremadura", portal: "Centro de Salud Online",
  start: "https://saludextremadura.ses.es/csonline/", hosts: ["saludextremadura.ses.es"],
  login: "^saludextremadura\\.ses\\.es/(?!csonline/)|/csonline/publico/",
  // The first page may have the same address before and after the login.
  loginWords: ["ENTRAR", "Para entrar en el Centro de Salud Online introduce los siguientes datos"],
  menu: ["Mi historial clínico"],
  sections: {
    meds: { url: HOME, path: [["Consultar mis tratamientos"]], note: "The doses of Sintrom are apart, under «Pautas de Sintrom»." },
    appointments: { url: VISITS, note: "Past visits have no entry of their own. «Calendario», under «Gestión de citas», may have them." },
    reports: { url: HOME, path: [["Informes"]], note: "Choose a type of report first. The list, also an empty one, is only about that type." },
    labs: { url: HOME, path: [["Resultados de laboratorio"]], note: "The sign on the left of a row opens its values. The site marks values out of range only with an orange colour, which the tool does not show: compare them with the range." },
    summary: { url: HOME, path: [["Mi historia clínica"]] },
    vaccines: { url: HOME, path: [["Mi historia clínica"]], note: "Your vaccines are its part «Vacunaciones». «Calendario Vacunas» in the menu is the general calendar, not yours." },
    book: { url: "https://saludextremadura.ses.es/csonline/aud/citas/tipoCita.xhtml", note: "Family doctor or paediatrician. «Demanda» is for a health problem, «Administrativa» for papers and long-term prescriptions. The steps after that are not public: any button there may be the one that books." },
    cancel: { url: VISITS, note: "«Anular» is this site's word for cancelling a visit. «CANCELAR» closes a window in the parts that are public. The question that follows is not public, so the first press may already cancel." },
  },
  steps: ["Administrativa", "Demanda"],
  never: ["Usuario Restringido", "Alta en servicios informativos", "Baja de servicios informativos", "Problemas con la aplicación", "Autocita COVID", "Certificado COVID Digital UE", "Tarjeta Sanitaria Virtual", "No volver a mostrar.", "Datos de contacto", "Certificado Digital", "Cl@ve"],
  warn: [["Acceso a zona segura", "This part needs the stronger login. Log in with a certificate or Cl@ve yourself in the Chrome window. It does NOT mean that there is nothing."]],
  notes: [
    "CIP and birth date are enough only for primary care visits. For your health data, log in with a certificate, DNIe or Cl@ve.",
    "The portal's legal terms forbid copying or reusing its contents, even for private use, except where the law allows it. Whether you use this tool or an AI here all the same is your decision.",
    "Nobody who made this tool has seen the pages after the login: a part may not be found, and its words may differ.",
    "It has no waiting lists.",
  ],
};
