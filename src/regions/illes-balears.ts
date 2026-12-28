import type { Region } from "../regions.ts";

const AT = "https://espaisalut.ibsalut.es/es/";
const ERROR = "This is an error of the site. It does NOT mean that there is nothing.";
const HOSPITAL = "The form for hospital visits only sends a request by e-mail, and the tool does not send it. The visit is NOT cancelled until the hospital confirms it.";

/** Facts: the route table, the fixed texts and the public modules of EspaiSalut, December 2026. The booking is known from them, the lists after the login are not. */
export const illesBalears: Region = {
  name: "Illes Balears", portal: "EspaiSalut",
  start: AT, hosts: ["espaisalut.ibsalut.es"],
  login: "^espaisalut\\.ibsalut\\.es/((es|en-GB|de)/)?(services/|secur/|error-sso)",
  // The same addresses open for guests too. Their link is a picture beside "Accede con", as seen on the site on 27 December 2026.
  loginForm: ".h-login .h-clave-icon", loginWords: ["Acceder", "Accedir"],
  sections: {
    meds: { url: `${AT}menu-medicacion/hoja`, note: "The days to collect them are in «Calendario de dispensación»." },
    appointments: { url: `${AT}menu-citas/proximas`, note: "A visit that was just booked or cancelled can take a while to change here." },
    "past-appointments": { url: `${AT}menu-citas/anteriores` },
    reports: { url: `${AT}menu-historia/informes` },
    labs: { url: `${AT}menu-historia/resultados`, note: "Lab results and other tests are together here." },
    "waiting-lists": { url: `${AT}menu-citas/espera` },
    book: { url: `${AT}menu-citas/nueva-cita`, note: "Only primary care, and probably only visits of the next 15 days that are not urgent. Pressing a visit opens a question, and «Confirmar» there books at once. If the site says nothing after it, nobody knows whether it is booked: open appointments, and do not press again." },
    cancel: { url: `${AT}menu-citas/proximas`, note: HOSPITAL },
  },
  steps: ["Otras fechas"],
  // On the form for hospital visits, "Siguiente" sends the request at once.
  never: ["Siguiente", "Següent", "Enviar solicitud", "Solicitar", "Solicitar de nuevo", "Solicitar acceso", "Otorgar acceso", "Acceso autorizado", "Subir archivo", "Guardar", "Editar", "Eliminar", "Acepto las condiciones", "Quiero dejar de recibir notificaciones"],
  neverAt: 'c-i-blwc-solicitud-anular-cita,[href*="/menu-tramites"],[href*="/quejas"],[href*="/tsv"]',
  pressable: ".cd-cita-card",
  warn: [
    ["Desea confirmar su cita en", "This question does not say the day and the hour. They are those of the visit that you pressed. «Confirmar» books it at once, «Volver» does not."],
    ["Desea cancelar su cita", "This question does not say which visit. It is the one that you pressed. «Anular» cancels it at once, «Volver» keeps it."],
    ["Solicitud de anulación de citas hospitalarias", HOSPITAL],
    ["Su anulación está en espera de confirmación", "The visit is NOT cancelled yet."],
    ["Su cita ha sido guardada con éxito", "The list of the visits can be late. If the visit is not there yet, do not book again."],
    ["Error Inesperado, recargue la página", "Do not repeat it: it can have worked. Open appointments first."],
    ["no cuenta con teléfono de contacto", "The site wants a telephone number first. The tool does not change your data: do that yourself in the Chrome window."],
    ["Acceso no disponible a esta sección", "This does NOT mean that there is nothing. Look in the Chrome window whether you are still logged in."],
    ["Error al obtener", ERROR], ["No se han podido cargar", ERROR], ["No se han encontrado datos válidos", ERROR],
  ],
  notes: [
    "This site has no list of diagnoses or vaccines in its menu. «Alergias» («Alergias conocidas») is under «Historia clínica».",
    `To cancel a visit in a hospital, use the site yourself. ${HOSPITAL}`,
    "If you opened the record of another person, «Cerrar Sesión» only leaves that person, and you stay logged in. Do that yourself in the Chrome window before «sanite logout».",
  ],
};
