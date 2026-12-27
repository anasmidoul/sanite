import type { Region } from "../regions.ts";

/** ClicSalud+. Facts: its public pages of December 2026 for the login, the menu and the addresses, and its official videos of 2018 for the pages after the login. */
export const andalucia: Region = {
  name: "Andalucía", portal: "ClicSalud+",
  start: "https://www.sspa.juntadeandalucia.es/servicioandaluzdesalud/clicsalud/", hosts: ["www.sspa.juntadeandalucia.es"],
  login: "^www\\.sspa\\.juntadeandalucia\\.es/(?!servicioandaluzdesalud/clicsalud/)|/clicsalud/pages/anonimo/",
  // The first page has the same address before and after the login.
  loginForm: "#buttonDatosPersonalesAcceso,#lnkAfirma,#lnkAClave", loginWords: ["Acceder con:"],
  sections: {
    meds: { path: [["Medicación"]], note: "The name of a medicine opens its «Histórico», with each time it was collected." },
    appointments: { path: [["Mis citas"]], note: "Not every visit is here: those with the dentist, social work and follow-up programmes can be missing." },
    "past-appointments": { path: [["Mis citas"], ["Citas pasadas", "Ver histórico"]], note: "It goes back 12 months for primary care, and 5 years for hospital visits and tests." },
    reports: { path: [["Informes clínicos"]], note: "X-rays and other images are under «Pruebas de imagen», which the tool may not be able to read." },
    labs: { path: [["Pruebas analíticas"]] },
    summary: { path: [["Datos básicos de salud"]] },
    vaccines: { path: [["Vacunas"]], note: "«Mis beneficiarios» holds the vaccines of your children, not yours." },
    "waiting-lists": { path: [["Lista de espera quirúrgica"]], note: "This is only the waiting list for operations." },
    book: { path: [["Pedir cita atención primaria"]], note: "Primary care only. Two months stand side by side with the same day numbers: the name of the month stands above its days, and only days with a button are free. The site marks days with afternoon hours only by a round frame, which the tool does not show. You can have one such visit at a time: if you have one, the page shows that visit, and for another one it has to be cancelled first." },
    cancel: { path: [["Mis citas"]] },
  },
  steps: ["Medicina de familia", "Enfermería", "Gestiones administrativas", "Citas pendientes", "Citas pasadas", "Todas", "Todos", "Atención primaria", "Consultas hospitalarias", "Pruebas diagnósticas", "Hospitalización", "Consultas externas", "Urgencias"],
  never: ["Gestionar tarjeta sanitaria", "Renovar tarjeta sanitaria", "Desplazamiento temporal", "Elección de centro y profesional", "Datos de contacto", "Seguimiento", "Buzón de contacto", "Voluntad vital anticipada", "Compartir"],
  neverAt: "#abrePdfCertificado",
  warn: [
    ["Confirmar cita", "«Aceptar» books at once, without another question. Check the day, the month and the hour in «Nueva cita» first. It is booked only if «Mis citas» then has the visit with that day and hour. If nothing seems to happen, do not press it again: look at «Mis citas»."],
    ["Cancelar cita", "«Cancelar cita» cancels the visit itself, perhaps without another question. It does not close a window. For a hospital visit it can also end the guarantee of a maximum waiting time."],
    ["Solicitud de cita", "A «Solicitud de cita» is only a request without a day. The centre gives the day later. It is not a booked visit."],
  ],
  notes: [
    "The button «Datos personales» is enough only for primary care visits. For your health data, log in with a certificate, DNIe or Cl@ve with the advanced registration.",
    "The words of booking and of most pages come from official videos of 2018, so something can look different today.",
    "The tool asks for a yes before it opens a medicine, a report or an hour, because it cannot tell from the name what the button does. In 2018 these only opened the next page.",
  ],
};
