/* oxlint-disable no-unused-vars -- the pages use these */
// Stand-ins for the parts of Ionic that matter here: what a component keeps to itself, screens that stay in the page but are hidden, questions, and the sign of loading.
document.head.insertAdjacentHTML("beforeend", "<style>ion-app,ion-content,ion-header,ion-footer,ion-card,ion-item,ion-label,ion-list,ion-list-header,ion-accordion,ion-infinite-scroll,.ion-page{display:block}.ion-page-hidden,[hidden]{display:none!important}ion-alert,ion-loading,ion-modal{display:block;position:fixed;top:10%;left:20%;width:50%;min-height:40px;background:#fff;border:1px solid;z-index:9}</style>");
const part = (name, html) => customElements.define(name, class extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    this.attachShadow({ mode: "open" }).innerHTML = html(this);
    // As on the site, nothing in the page's own text says that this can be pressed.
    const press = this.onclick;
    if (press) { this.removeAttribute("onclick"); this.addEventListener("click", press); }
  }
});
for (const name of ["ion-button", "ion-segment-button"]) part(name, () => '<button class="button-native" type="button"><slot></slot></button>');
for (const name of ["ion-item", "ion-card"]) part(name, (el) => (el.hasAttribute("button") || el.slot === "header" ? '<button class="button-native" type="button"><slot></slot></button>' : "<slot></slot>"));
for (const name of ["ion-content", "ion-title", "ion-toolbar", "ion-list-header"]) part(name, () => "<slot></slot>");
part("ion-back-button", () => '<button type="button" aria-label="back">Atrás</button>');
part("ion-menu-button", () => '<button type="button" aria-label="menu"><svg width="20" height="20"></svg></button>');
part("ion-select", (el) => `<button type="button">${el.dataset.value}</button>`);
const $ = (s) => document.querySelector(s);
const show = (id) => { for (const p of document.querySelectorAll(".ion-page")) p.classList.toggle("ion-page-hidden", p.id !== id); };
const question = (title, text, buttons) => {
  const box = document.createElement("ion-alert");
  box.setAttribute("role", "alertdialog");
  box.innerHTML = `<h2>${title}</h2><div>${text}</div>`;
  for (const [name, then] of buttons) { const b = document.createElement("button"); b.textContent = name; b.onclick = () => { box.remove(); then?.(); }; box.append(b); }
  document.body.append(box);
};
const wait = (text, then) => {
  const box = document.createElement("ion-loading");
  box.innerHTML = `<div class="loading-spinner"></div><div>${text}</div>`;
  document.body.append(box);
  setTimeout(() => { box.remove(); then(); }, 900);
};
const paper = async () => URL.createObjectURL(new Blob([await (await fetch("/informe.pdf")).blob()], { type: "application/pdf" }));
const save = async () => { const a = document.createElement("a"); a.href = await paper(); a.download = "informe.pdf"; a.click(); };
