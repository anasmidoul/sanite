/* oxlint-disable no-unused-vars -- the pages use these */
document.head.insertAdjacentHTML("beforeend", "<style>[hidden]{display:none!important}[role=dialog]{position:fixed;top:5%;left:20%;width:60%;min-height:60px;background:#fff;border:1px solid;z-index:9}.v-progress-circular{width:40px;height:40px}</style>");
document.write(`<nav aria-label="Menú principal"><a href="home">Inicio</a> <a href="citas">Citas</a> <button>Ajustes</button> <button onclick="bye.hidden=false">Cerrar sesión</button></nav>
<div id="bye" role="dialog" hidden><h2>Cierre de sesión</h2><p>¿Seguro que quieres cerrar sesión como LUCÍA PRUEBA INVENTADA?</p><button onclick="location='/aplicaciones/scs/miscs/inicio'">Cerrar sesión</button><button onclick="bye.hidden=true">Mantener perfil abierto</button></div><div id="toast"></div>`);
const WAIT = '<div class="spinner-container"><div class="v-progress-circular" role="progressbar"></div></div>';
// The file is saved from memory, and its address is dropped at once.
const save = async () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([await (await fetch("/informe.pdf")).blob()], { type: "application/pdf" })); a.download = "1234.pdf"; a.click(); URL.revokeObjectURL(a.href); toast.textContent = "El informe se ha descargado correctamente."; };
