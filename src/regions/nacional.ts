import type { Region } from "../regions.ts";

/** The viewer of the Ministry of Health. Facts: its public start page, and the citizen manual of Castilla-La Mancha of 2018 for the pages after the login. */
export const nacional: Region = {
  name: "all of Spain", portal: "Historia Clínica Digital del Sistema Nacional de Salud",
  start: "https://hcdsns.sanidad.gob.es/", hosts: ["hcdsns.sanidad.gob.es"],
  login: "^hcdsns\\.sanidad\\.gob\\.es/($|HcdSnsWebCC/entradaCarpetaCiudadana)", inside: "/HcdSnsWebCC/",
  sections: {
    reports: { path: [["OBTENER COPIA U OCULTAR SUS INFORMES CLÍNICOS > Entrar"]], note: "Each region answers for itself, and one can fail while the others answer. «Informe» opens a document in a new tab." },
    labs: { path: [["OBTENER COPIA U OCULTAR SUS INFORMES CLÍNICOS > Entrar"]], note: "Lab results and images come only after a search: tick «Resultados de pruebas de laboratorio» under «Tipo de Informe», and press «Buscar»." },
    summary: { path: [["OBTENER COPIA U OCULTAR SUS INFORMES CLÍNICOS > Entrar"]], note: "Diagnoses, allergies, vaccines and medicines are inside the document «Historia Clínica Resumida»: press its «Informe»." },
  },
  steps: ["Informe", "Buscar", "Volver", "Ordenación"],
  never: ["Comunicar incidencias", "INCIDENCIA", "RESPONDER"], neverUnder: ["Oculto", "Ocultar", "S. Salud"],
  notes: ["This site has documents from every region, but no visits, no booking and no list of prescriptions.", "It writes down every look at the record."],
};
