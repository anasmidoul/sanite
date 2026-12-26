import type { Control } from "./page.ts";
import { nacional } from "./regions/nacional.ts";

export const SECTIONS = {
  meds: "the medicines you have prescribed", appointments: "your next visits", "past-appointments": "the visits you have had", reports: "your reports", labs: "your lab results",
  summary: "your diagnoses or the summary of your record", vaccines: "your vaccines", "waiting-lists": "your waiting lists", book: "booking a visit", cancel: "cancelling a visit",
} as const;
export type Section = keyof typeof SECTIONS;

/** Where a part of a portal is: an address that only shows a page, or the menu entries to press one after the other, each by any of its names. */
export interface Way { url?: string; path?: string[][]; /** What the patient should know about this part. */ note?: string }

/** The facts of one region's portal, from its public pages. The engine that uses them is the same for all. */
export interface Region {
  name: string; portal: string;
  /** Where the login starts. */ start: string;
  /** The portal's own hosts. The tool reads and presses nothing anywhere else. */ hosts: string[];
  /** Its pages come without https, by the portal's own choice. */ http?: boolean;
  /** Login and public pages on those hosts, as a pattern of host, path and #. The tool does not look at them. */ login: string;
  /** Pages that only somebody who is logged in sees, in the same form. Without it, the patient has to say that they are in. */ inside?: string;
  /** Pressed first if an entry of the menu is not in sight. */ menu?: string[];
  sections: Partial<Record<Section, Way>>;
  /** Buttons that only lead to the next step of a form, as the region's own manual or public code shows. */ steps?: string[];
  /** Buttons that the tool never presses here, beside those that it presses nowhere. */ never?: string[];
  /** The same by their place in the page, for buttons without clear words. */ neverAt?: string;
  /** The same by the heading that they stand under. */ neverUnder?: string[];
  /** What only a login page has, where its address does not say it. */ loginForm?: string;
  /** Only one question of a page may be answered before that part is opened again. */ oneQuestion?: boolean;
  /** What is known to be missing or special, for the patient. */ notes: string[];
}

/** Letters and digits only, so that accents, capitals and signs do not matter. */
export const plainWords = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Never pressed, whoever asks: what it does is not about reading or a visit, and is hard to take back. In Spanish, Catalan, Galician and Basque. */
const NEVER = new RegExp([
  "\\b(des)?ocult(ar|a|o|os|acion)\\b", "\\bdon(ante|acion|ar)\\b", "\\bvoluntad(es)? anticipad", "\\bvontades? anticipad", "\\bultimas voluntades", "\\binstruccion(es)? previas?\\b", "\\btestamento vital",
  "\\bcambi(o|ar|a) (de |tu |su |mi )*(medic|facultativ|pediatr|enfermer|profesional|centro|contrasena|clave|pin\\b|domicilio|direccion|telefono|correo|email|datos)", "\\bcanvi(ar)? (de |el |la )*(metge|centre|contrasenya|dades)", "\\bcambi(ar|o) de (medico|centro)",
  "\\b(modificar|actualizar|editar) (los |tus |sus |mis |el |la )*(datos|telefono|correo|email|contacto|contrasena|domicilio|direccion)", "\\b(contrasena|contrasenya|contrasinal|pasahitza|password)\\b",
  "\\b(autoriz(ar|acion|aciones|o)|consentimientos?|representantes?|delegar|delegacion)\\b", "\\bfirm(ar|a|o)\\b", "\\bautofirma\\b", "\\b(encuesta|enquesta|valora(r|cion)? (la|esta|el)|sugerencias?|reclamacion(es)?|quejas?|incidencias?)\\b",
  "\\b(dar(se|me)? de baja|baja laboral|incapacidad|parte de baja)\\b", "\\b(pagar|pago|abonar|tasas?)\\b", "\\b(cerrar|pechar|tancar|finalizar) (la |tu |mi )?(sesion|sessio)\\b", "\\b(desconectar(se)?|saioa itxi|irten|salir|sair|sortir|logout|log out)\\b",
].join("|"));
/** Choosing one of these says something in the patient's name. */
const DECLARES = /\b(acept(o|a|ar)|accepto|consient|autoriz|declar|he leid|he llegit|lin e acepto|confirm)/;
/** These only show something. */
const SHOWS = /^(ver|veure|ikusi|consult(a|ar|e|es)|mostrar|muestra|detalles?|detall|xehetasun(ak)?|informacion|mas|mes|menos|volver|tornar|itzuli|atras|enrere|cerrar|tancar|pechar|itxi|buscar|cercar|bilatu|filtrar|filtros?|limpiar|ordenar|descargar?|descarregar|deskargatu|imprimir|inicio|inici|hasiera|menu|abrir|obrir|anterior(es)?|pagina|primera|ultima|siguiente pagina|\d{1,4})\b/;
const CHANGES = /\b(anul|cancel|eliminar|borrar|esborrar|ezabatu|suprimir|confirm|baiezt|reserv|solicit|sol licit|eskatu|pedir|pide|demanar|enviar|bidali|guardar|desar|gorde|grabar|registrar|acept|accept|modific|cambi|canvi|renov|marcar|tramitar|proponer|finalizar)/;
const CHANGES_AT = /(anula|crear|cancel|elimin|borra|delete|remove|baja|confirm|reserva\b|logout|salir|desconect)/i;

/**
 * "never": the tool does not press it. "yes": it can change something, so the patient says yes to exactly that button first. "free": it only shows something, or fills in a form that is not sent yet.
 * What nobody knows needs a yes.
 */
export function risk(control: Control, region: Pick<Region, "steps" | "never" | "neverUnder">): "free" | "yes" | "never" {
  const name = plainWords(control.name);
  const is = (list: string[] = []) => list.some((w) => plainWords(w) === name);
  if (control.kind === "file" || control.outside || control.barred || is(region.never) || (control.under && region.neverUnder?.some((w) => plainWords(w) === plainWords(control.under))) || NEVER.test(name)) return "never";
  if (control.kind === "field") return "free";
  // A box to tick that says nothing about itself can do anything.
  if (control.kind === "choice" && name.startsWith("no words")) return "never";
  if (control.kind === "choice") return DECLARES.test(name) ? "yes" : "free";
  if (is(region.steps)) return "free";
  if (control.kind === "link") return CHANGES_AT.test(control.at ?? "") || /^(anul|cancel|eliminar|borrar|confirm|reservar|acept)/.test(name) ? "yes" : "free";
  // An hour can be booked by pressing it.
  if (/\b\d{1,2}[:.]\d{2}\b/.test(control.name)) return "yes";
  return !CHANGES.test(name) && (control.toggle || SHOWS.test(name)) ? "free" : "yes";
}

/** By the word typed after "salud login". */
export const REGIONS: Record<string, Region> = { nacional };
