import { derivedSimilarity } from "./comparison-metrics.js";
import { API_URL } from "./api.js";

export function initResults(signal) {
  const resultsAreaEl = document.getElementById("referenceImagesArea");
  const resultsAnnouncement = document.getElementById("resultsAnnouncement");
  const resultsPanel = document.getElementById("resultados");
  const resultsToggle = document.getElementById("toggleResults");

  function setResultsExpanded(expanded) {
    resultsPanel.toggleAttribute("data-expanded", expanded);
    resultsAreaEl.hidden = !expanded;
    const label = expanded ? "Contraer resultados" : "Mostrar resultados";
    resultsToggle.setAttribute("aria-expanded", String(expanded));
    resultsToggle.setAttribute("aria-label", label);
    resultsToggle.title = label;
  }

  resultsToggle.addEventListener("click", () => setResultsExpanded(resultsAreaEl.hidden), { signal });

  function showResultsMessage(text, state = "empty") {
    if (state === "loading") setResultsExpanded(true);
    const p = document.createElement("p");
    p.className = "results-message";
    p.dataset.state = state;
    p.textContent = text;
    resultsAreaEl.setAttribute("aria-busy", String(state === "loading"));
    resultsAreaEl.replaceChildren(p);
    resultsAnnouncement.textContent = text;
    if (state === "loading" && !resultsAreaEl.closest("[hidden]")) {
      p.scrollIntoView({ block: "nearest" });
    }
    return p;
  }

  function safeUrl(u) {
    return typeof u === "string" && /^https?:\/\//i.test(u) ? u : null;
  }

  function renderResults(items, emptyText = "No se encontraron poses parecidas. Prueba mover el maniquí o cambiar la vista.", onSelect = () => {}) {
    if (!items.length) {
      showResultsMessage(emptyText);
      return;
    }
    const grid = document.createElement("div");
    grid.className = "results-grid";

    items.forEach((r, index) => {
      const card = document.createElement("article");
      card.className = "result-card";

      const img = document.createElement("img");
      img.loading = "lazy";
      img.alt = `Pose de referencia ${index + 1}`;
      img.width = 210;
      img.height = 184;
      img.src = `${API_URL}/api/recorte/${r.id}?espejo=${r.espejo ? 1 : 0}`;
      card.appendChild(img);

      const pct = derivedSimilarity(r.angulo_grados);
      const meta = document.createElement("div");
      meta.className = "result-meta";
      const score = document.createElement("strong");
      score.textContent = `${pct}%`;
      const label = document.createElement("span");
      label.className = "result-label";
      label.textContent = "Similitud derivada";
      const detail = document.createElement("span");
      detail.className = "result-angle";
      detail.textContent = `${Math.round(r.angulo_grados)}° de diferencia${r.espejo ? " · espejo" : ""}`;
      meta.append(label, score, detail);

      const src = safeUrl(r.fuente);
      if (src) {
        const a = document.createElement("a");
        a.href = src;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = r.licencia ? `Fuente · ${r.licencia}` : "Fuente";
        meta.appendChild(a);
      }
      const select = document.createElement("button");
      select.type = "button";
      select.textContent = "Seleccionar referencia";
      select.setAttribute("aria-pressed", "false");
      select.addEventListener("click", () => {
        grid.querySelectorAll("[aria-pressed]").forEach(button => button.setAttribute("aria-pressed", String(button === select)));
        onSelect(r);
      });
      meta.appendChild(select);
      const compare = document.createElement("button");
      compare.type = "button";
      compare.className = "compare-result";
      compare.textContent = "Comparar";
      compare.addEventListener("click", () => { onSelect(r); location.hash = "comparador"; });
      meta.appendChild(compare);
      card.appendChild(meta);
      grid.appendChild(card);
    });
    resultsAreaEl.replaceChildren(grid);
    resultsAreaEl.setAttribute("aria-busy", "false");
    resultsAnnouncement.textContent = items.length === 1 ? "Una pose encontrada." : `${items.length} poses encontradas.`;
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = (sec % 60).toFixed(1).padStart(4, "0");
    return `${m}:${s}`;
  }

  function renderVideoResults(data, seekVideo, onCompare = () => {}) {
    const frames = data.frames || [];
    const info = document.createElement("p");
    info.className = "results-message";
    if (!frames.length) {
      showResultsMessage(`Sin coincidencias en ${data.frames_analizados} fotogramas. Prueba con tolerancia amplia o ajusta el maniquí.`);
      return;
    }
    const count = frames.length === 1 ? "Una coincidencia" : `${frames.length} coincidencias`;
    info.textContent = `${count} en ${data.frames_analizados} fotogramas analizados.`;

    const grid = document.createElement("div");
    grid.className = "results-grid";
    frames.forEach(f => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "result-card";
      card.setAttribute("aria-label", `Ir a ${formatTime(f.segundos)} del video, ${f.angulo_grados} grados de diferencia`);

      const img = document.createElement("img");
      img.loading = "lazy";
      img.alt = "";
      img.width = 210;
      img.height = 184;
      img.src = `${API_URL}${f.url}`;
      card.appendChild(img);

      const meta = document.createElement("span");
      meta.className = "result-meta";
      const score = document.createElement("strong");
      score.textContent = `${f.similitud}%`;
      const label = document.createElement("span");
      label.className = "result-label";
      label.textContent = "Similitud derivada";
      const detail = document.createElement("span");
      detail.className = "result-angle";
      detail.textContent = `${formatTime(f.segundos)} · ${f.angulo_grados}°${f.espejo ? " · espejo" : ""}`;
      meta.append(label, score, detail);
      card.appendChild(meta);

      card.onclick = () => seekVideo(f.segundos);
      const item = document.createElement("div");
      item.className = "video-result-item";
      const compare = document.createElement("button");
      compare.type = "button";
      compare.className = "compare-result";
      compare.textContent = "Comparar fotograma";
      compare.addEventListener("click", () => onCompare(f));
      item.append(card, compare);
      grid.appendChild(item);
    });
    resultsAreaEl.replaceChildren(info, grid);
    resultsAreaEl.setAttribute("aria-busy", "false");
    resultsAnnouncement.textContent = info.textContent;
  }

  return { showResultsMessage, renderResults, renderVideoResults };
}
