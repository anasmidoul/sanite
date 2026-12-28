// Puts this site's own address in the sentence to copy, and makes the copy buttons work. Without it, the page still says everything.
for (const here of document.querySelectorAll(".here")) here.textContent = location.origin;
for (const button of document.querySelectorAll("button[data-copy]")) {
  const label = button.textContent;
  button.hidden = false;
  button.onclick = async () => {
    const text = document.getElementById(button.dataset.copy);
    try {
      await navigator.clipboard.writeText(text.textContent);
      button.textContent = button.dataset.done;
      setTimeout(() => { button.textContent = label; }, 2000);
    } catch {
      getSelection().selectAllChildren(text); // The browser said no: then it is at least selected.
    }
  };
}
