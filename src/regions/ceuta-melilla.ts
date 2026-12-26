import type { Region } from "../regions.ts";
import { nacional } from "./nacional.ts";

/** The same product as the viewer of the Ministry of Health, at another host. Facts: its public start page (version 10.2.4), read in 2026. The pages after the login are only known from the manual named there. */
export const ceutaMelilla: Region = {
  ...nacional, name: "Ceuta and Melilla", portal: "Historia Clínica Digital, INGESA",
  start: "https://hcdingesa.sanidad.gob.es/hcdSnsWeb/ciudadano/indexAction.do", hosts: ["hcdingesa.sanidad.gob.es", "hcdingesa-cc.sanidad.gob.es"],
  // Other copies of this product have already moved to the addresses under "app".
  login: "^[^/]+/($|hcdSnsWeb/($|ciudadano/(index|loginCert)Action|app/ciudadano/(inicio|cerrarSesion)))", inside: undefined,
  notes: [
    "This site has documents, but no visits, no booking and no list of prescriptions. Visits with the family doctor and the nurse are on another site, which this tool opens as «ceuta-melilla-citas» after this session is ended.",
    "After a login with a certificate the documents may be on the page at once. Then the tool can say that it did not find the way, although they are there.",
    "The site can write down everything that is done there.",
  ],
};
