import type { Control } from "./page.ts";
import { andalucia } from "./regions/andalucia.ts";
import { aragon } from "./regions/aragon.ts";
import { asturias } from "./regions/asturias.ts";
import { canarias } from "./regions/canarias.ts";
import { castillaLaMancha } from "./regions/castilla-la-mancha.ts";
import { castillaYLeon } from "./regions/castilla-y-leon.ts";
import { castillaYLeonCitas } from "./regions/castilla-y-leon-citas.ts";
import { ceutaMelilla } from "./regions/ceuta-melilla.ts";
import { ceutaMelillaCitas } from "./regions/ceuta-melilla-citas.ts";
import { comunitatValenciana } from "./regions/comunitat-valenciana.ts";
import { extremadura } from "./regions/extremadura.ts";
import { galicia } from "./regions/galicia.ts";
import { illesBalears } from "./regions/illes-balears.ts";
import { laRioja } from "./regions/la-rioja.ts";
import { laRiojaCitas } from "./regions/la-rioja-citas.ts";
import { madrid } from "./regions/madrid.ts";
import { nacional } from "./regions/nacional.ts";
import { paisVasco } from "./regions/pais-vasco.ts";

export const SECTIONS = {
  meds: "the medicines you have prescribed", appointments: "your next visits", "past-appointments": "the visits you have had", reports: "your reports", labs: "your lab results",
  summary: "your diagnoses or the summary of your record", vaccines: "your vaccines", "waiting-lists": "your waiting lists", book: "booking a visit", cancel: "cancelling a visit",
} as const;
export type Section = keyof typeof SECTIONS;

/** Where a part of a portal is: an address that only shows a page, the menu entries to press one after the other, each by any of its names, or first the address and then the entries. */
export interface Way { url?: string; path?: string[][]; /** Closed rows that are opened at once, because what they hold is not there before. */ unfold?: string; /** Its heading on the page. Without it the page still shows another part. */ title?: string[]; /** What the patient should know about this part. */ note?: string }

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
  /** Buttons that need a yes here, although their words sound harmless. */ ask?: string[];
  /** Buttons that the tool never presses here, beside those that it presses nowhere. */ never?: string[];
  /** The same by their place in the page, for buttons without clear words. */ neverAt?: string;
  /** The same by the heading that they stand under. */ neverUnder?: string[];
  /** What only a login page has, where its address does not say it. */ loginForm?: string;
  /** The same by its words: the name of a button, or a sentence. */ loginWords?: string[];
  /** The buttons that log out, one after the other, where the usual words are not enough. */ logOut?: string[];
  /** The page that has them, if not every page does. */ logOutAt?: string;
  /** The words of a question that holds a real hour, and the button that gives it back before the logout. */ release?: [words: string, button: string];
  /** What this page makes a button without any sign of it. */ pressable?: string;
  /** What the patient must know when these words of the site are on the page. */ warn?: [words: string, warning: string][];
  /** Buttons that only open what they show, by their place in the page: a visit or a report of a list, whose name is its own text. */ opensAt?: string;
  /** Only on these pages, as a pattern of their path. */ opensOn?: string;
  /** What is chosen, where the page shows it with a colour alone. */ chosenAt?: string;
  /** Names for buttons whose own words do not say what they are, by their place. */ named?: [at: string, name: string][];
  /** Only one question of a page may be answered before that part is opened again. */ oneQuestion?: boolean;
  /** What is known to be missing or special, for the patient. */ notes: string[];
}

/** Letters and digits only, so that accents, capitals and signs do not matter. */
export const plainWords = (text: string) => text.normalize("NFD").replace(/[\p{M}\p{Cf}]/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Never pressed, whoever asks: what it does is not about reading or a visit, and is hard to take back. In Spanish, Catalan, Galician and Basque. */
const NEVER = new RegExp([
  "\\b(des)?ocult(ar|a|o|os|acion)\\b", "\\b(amagar|agochar|ezkutatu)\\b", "\\b(aldatu|canviar?|trocar) .*(mediku|sendagile|zentro|metge|centre|medico)", "\\bdon(ante|acion|ar)\\b", "\\bvoluntad(es)? anticipad", "\\bvontades? anticipad", "\\bvoluntats? anticipad", "\\bultimas voluntades", "\\binstruccion(es)? previas?\\b", "\\btestamento vital",
  "\\bcambi(o|ar|a) (de |tu |su |mi )*(medic|facultativ|pediatr|enfermer|profesional|centro|contrasena|clave|pin\\b|domicilio|direccion|telefono|correo|email|datos)", "\\bcanvi(ar)? (de |el |la )*(metge|centre|contrasenya|dades)", "\\bcambi(ar|o) de (medico|centro)",
  "\\b(modificar|actualizar|actualitzar|editar) (los |tus |sus |mis |el |la |les |meues |meves |os |meus )*(datos|dades|telefon|correo|correu|email|contact|contrasena|domicili|direccion|adreca)", "\\b(contrasena|contrasenya|contrasinal|pasahitza|password)\\b",
  "\\b(autoriz(ar|acion|aciones|o)|consentimientos?|representantes?|delegar|delegacion)\\b", "\\bfirm(ar|a|o)\\b", "\\bautofirma\\b", "\\b(encuesta|enquesta|valora(r|cion)? (la|esta|el)|sugerencias?|reclamacion(es)?|quejas?|incidencias?)\\b",
  "\\b(mantener|mantindre|continuar|prolongar|renovar) (la |tu |mi )?(sesion|sessio)\\b", "\\b(dar(se|me)? de baja|baja laboral|incapacidad|parte de baja)\\b", "\\b(pagar|pago|abonar|tasas?)\\b", "\\b(cerrar|pechar|tancar|finalizar) (la |tu |mi )?(sesion|sessio)\\b", "\\b(descon+ectar(se)?|saioa itxi|irten|salir|sair|sortir|logout|log out)\\b",
].join("|"));
const MONTHS = "enero|febrero|marzo|abril|mayo|junio|julio|agosto|sep?tiembre|octubre|noviembre|diciembre|gener|febrer|marc|abril|maig|juny|juliol|agost|setembre|desembre|xaneiro|febreiro|maio|xuno|xullo|outubro|novembro|decembro";
const DAYS = "lunes|martes|miercoles|jueves|viernes|sabado|domingo|dilluns|dimarts|dimecres|dijous|divendres|dissabte|diumenge|luns|mercores|xoves|venres";
/** Choosing one of these says something in the patient's name. */
const DECLARES = /\b(acept(o|a|ar)|accept(o|a|ar)|consent|consient|autoriz|autoritz|declar|he leid|he llegit|lin e acepto|confirm|de acuerdo|d acord|onartzen|ados nago|no (hi )?(asisti|assisti|acudi|podre|puedo|puc|quiero|vull|voy|ire)|asistire|assistire|acudire)/;
/** Whole names that only show something: a word for it, and then at most what it shows. */
const SHOWS = new RegExp(`^((ver|veure|ikusi|consultar?|mostrar|muestra|visualizar|visualitzar|abrir|obrir|volver|tornar|itzuli|atras|enrere|cerrar|tancar|pechar|itxi|buscar|cercar|bilatu|filtrar|filtros?|limpiar|ordenar|descargar?|descarregar|deskargatu|imprimir|inicio|inici|hasiera|menu|detalles?|detall|xehetasun(ak)?|informacion|mas|mes|menos|anterior(es)?|primera|ultima|siguiente (pagina|mes|semana)|(mes|semana|pagina) (siguiente|anterior))( (a|al|el|la|los|las|els|les|de|del|en|mi|mis|mas|mes|todos?|todas?|tots|totes|cita|citas|cites|informes?|documentos?|document|pdf|web|detalles?|detall|listado|lista|llista|inicio|inici|menu|pagina|resultados?|resultats?|analiticas?|pruebas?|historial|medicacion|medicamentos?|vacunas?|receta|tratamiento|hoja|informacion|ventana|\\d{1,4}))*|(ver|veure|visualizar|visualitzar|mostrar|descargar|descarregar|imprimir)( (?!(y|i|e|o|eta)\\b)[^ ]+)+|(pagina )?\\d{1,4}|\\d{1,2}( (de|del|d|\\d{1,4}|${MONTHS}|${DAYS}))+)$`);
const CHANGES = /\b(anul|cancel|elimin|borrar|esborra|ezabatu|baliogabetu|suprimi|confirm|baiezt|baieztatu|berrets|reserv|solicit|sol licit|eskatu|eskaera|pedir|pide|demana|enviar|enviament|bidali|guardar|desar|gorde|garda|grabar|registrar|acept|accept|onartu|modific|cambi|canvi|aldatu|renov|marcar|tramit|proponer|finaliz|firm|rechaz|rebutj|liberar|citar|recibid|si$|bai$|ok$|(cerrar|tancar|pechar) (la |esta |mi )?(cita|cites|visita))/;
/** On a link these words are clear enough, or it begins with a verb that nobody knows. On a list they mostly ask to choose. */
const LINK_CHANGES = /\b(renunci|quitar|treure|desist|dejar|deixar|aplaz|ajorn|posponer|validar|elegir|escog|escoll|triar|aukeratu|coger|agafar|apunt|inscri|asign|retirar|revoc|rehus|declin|activar|desactivar|bloque|abandon)/;
const DOES = /^(?!(acceder|entrar|ir|saber|leer|conocer|accedir|anar|llegir|navegar|lugar|hogar|mujer|familiar|auxiliar|escolar|ayer|taller|alquiler)\b)\p{L}+(ar|er|ir)(se|me|te|la|lo|las|los)?\b/u;
/** An hour can be booked by choosing it. */
const HOUR = /(?<![\d.])\d{1,2}\s*[:.h]\s*\d{2}(?!\d|\.\d)|^\s*([01]?\d|2[0-3]) [0-5]\d\s*$/;
/** On a link these say nothing about where it leads. */
const VAGUE = /^(si|bai|ok|continuar|continua|jarraitu|seguir|finalizar|entendido|dacord|no words.*)$/;

/**
 * "never": the tool does not press it. "yes": it can change something, so the patient says yes to exactly that button first. "free": it only shows something, or fills in a form that is not sent yet.
 * What nobody knows needs a yes.
 */
export function risk(control: Control, region: Pick<Region, "steps" | "ask" | "never" | "neverUnder">): "free" | "yes" | "never" {
  const name = plainWords(control.name);
  const is = (list: string[] = []) => list.some((w) => plainWords(w) === name);
  if (control.kind === "file" || control.outside || control.barred || is(region.never) || (control.under && region.neverUnder?.some((w) => `${plainWords(control.under)} `.startsWith(`${plainWords(w)} `))) || NEVER.test(plainWords(control.name + control.hint))) return "never";
  if (control.kind === "field") return "free";
  // A box to tick that says nothing about itself can do anything.
  if (control.kind === "choice" && name.startsWith("no words") && !HOUR.test(control.name)) return "never";
  if (is(region.ask)) return "yes";
  // A step whose title says that it books or cancels is no such step.
  if ((is(region.steps) && !control.hint) || control.opens) return "free";
  const changes = CHANGES.test(name) || control.acts;
  // What only opens a part of the page can name the hour of a visit.
  if (control.toggle) return changes ? "yes" : "free";
  if (changes || HOUR.test(control.name)) return "yes";
  if (control.kind === "choice") return DECLARES.test(name) ? "yes" : "free";
  if (control.kind === "link") return VAGUE.test(name) || DECLARES.test(name) || (!SHOWS.test(name) && (LINK_CHANGES.test(name) || DOES.test(name))) ? "yes" : "free";
  return SHOWS.test(name) ? "free" : "yes";
}
/** Choosing this entry of a list can do it at once. */
export const riskyChoice = (value: string) => CHANGES.test(plainWords(value)) || DECLARES.test(plainWords(value)) || HOUR.test(value);

/** By the word typed after "sanite login". */
export const REGIONS: Record<string, Region> = {
  nacional, andalucia, aragon, asturias, "illes-balears": illesBalears, canarias, "castilla-la-mancha": castillaLaMancha, "castilla-y-leon": castillaYLeon, "castilla-y-leon-citas": castillaYLeonCitas, "ceuta-melilla": ceutaMelilla, "ceuta-melilla-citas": ceutaMelillaCitas, "comunitat-valenciana": comunitatValenciana, extremadura, galicia, madrid, "pais-vasco": paisVasco, "la-rioja": laRioja, "la-rioja-citas": laRiojaCitas,
};
