export function initNavigation(signal) {
  const spaces = { trabajo: "Espacio de trabajo", editor: "Editor de poses", comparador: "Comparador" };
  const spaceLinks = document.querySelectorAll("[data-space-link]");
  const workLayout = document.getElementById("workLayout");
  const comparisonLayout = document.getElementById("comparisonLayout");
  const spaceTitle = document.getElementById("spaceTitle");
  const comparisonTitle = document.getElementById("comparisonTitle");
  const workspaceSections = document.querySelectorAll("[data-workspace-only]");
  let focusResults = false;

  function showSpace(moveFocus = false) {
    const hash = location.hash.slice(1);
    const space = Object.hasOwn(spaces, hash) ? hash : "trabajo";
    if (hash === "contenido") return;
    const comparing = space === "comparador";
    document.body.dataset.space = space;
    workLayout.hidden = comparing;
    comparisonLayout.hidden = !comparing;
    workspaceSections.forEach(section => { section.hidden = space !== "trabajo"; });
    spaceTitle.textContent = comparing ? spaces.trabajo : spaces[space];
    spaceLinks.forEach(link => {
      if (link.dataset.spaceLink === space) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    if (!moveFocus) return;
    const target = focusResults ? document.getElementById("resultsTitle") : comparing ? comparisonTitle : spaceTitle;
    focusResults = false;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "nearest" });
  }

  document.querySelector("[data-return-results]").addEventListener("click", () => { focusResults = true; }, { signal });
  window.addEventListener("hashchange", () => showSpace(true), { signal });

  showSpace();
}
