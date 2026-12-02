import { RESULTS_TOP, requestJSON, resultError } from "./api.js";
import { createQueries } from "./queries.js";

export function initSearch({ state, results, media: { image, video }, getViewer, signal }) {
  const meta = document.getElementById("activeQueryMeta");
  const cancelButton = document.getElementById("cancelQueryBtn");
  const tolerance = document.getElementById("videoToleranceSelect");
  const labels = { pose: "Maniquí 3D", image: "Fotografía", video: "Video" };
  const queries = createQueries(state, signal, message => {
    results.showResultsMessage(message, "cancelled");
    cancelButton.hidden = true;
    image.setBusy(false);
    video.setBusy(false);
  });
  const selectResult = (query, reference) => {
    if (!queries.isCurrent(query)) return;
    state.selectedResult = Object.freeze({ queryId: query.id, snapshot: query.snapshot, reference: Object.freeze(structuredClone(reference)),
      references: structuredClone(query.snapshot.mode === "video" ? query.response.frames : query.response.resultados),
      annotation: query.response.consulta ?? null, geometry: structuredClone(query.response.geometria ?? null) });
    window.dispatchEvent(new CustomEvent("pose-reference-selected", { detail: state.selectedResult }));
  };
  cancelButton.addEventListener("click", () => queries.cancel(), { signal });
  window.addEventListener("pose-mode-changed", () => { if (state.query?.status === "loading") queries.cancel("Consulta cancelada al cambiar de modalidad. Inicia una búsqueda cuando estés listo."); }, { signal });
  for (const event of ["pose-media-loaded", "pose-media-removed"]) {
    window.addEventListener(event, e => {
      if (state.query?.snapshot.mode === e.detail.type) queries.cancel("Consulta cancelada al cambiar el medio de consulta.");
    }, { signal });
  }

  async function search(mode) {
    const viewer = getViewer();
    const medium = mode === "image" ? image : video;
    const file = mode === "pose" ? null : medium.file;
    if ((mode !== "image" && !viewer) || (mode !== "pose" && !file)) return;
    const poses = mode === "image" ? null : viewer.buildQueryPoses();
    const snapshot = {
      mode, file, filename: file?.name ?? null,
      pose: structuredClone(state.pose),
      category: state.selectedCategory,
      poses: poses && structuredClone(poses),
      cameras: mode === "image" ? null : viewer.buildQueryPoses.captureViews(),
      viewMode: document.getElementById("viewModeSelect").value,
      top: RESULTS_TOP, espejo: true,
      tolerancia: mode === "video" ? tolerance.value : null
    };
    const query = queries.begin(snapshot);
    image.setBusy(false);
    video.setBusy(false);
    if (mode !== "pose") medium.setBusy(true);
    cancelButton.hidden = false;
    meta.textContent = `${labels[mode]}${file ? " · " + file.name : " · Pose actual"}`;
    results.showResultsMessage({
      pose: "Buscando poses similares…",
      image: "Detectando la pose y buscando referencias…",
      video: "Buscando la pose en el video…"
    }[mode], "loading");

    let body;
    let headers;
    if (mode === "pose") {
      viewer.renderSuggestions();
      window.dispatchEvent(new CustomEvent("pose-search-requested", {
        detail: { source: "center-bar", queryText: "", category: snapshot.category, pose: structuredClone(snapshot.pose) }
      }));
      body = JSON.stringify({ poses, top: snapshot.top, espejo: snapshot.espejo });
      headers = { "Content-Type": "application/json" };
    } else {
      body = new FormData();
      body.append(mode === "image" ? "imagen" : "video", file);
      if (mode === "image") body.append("top", String(snapshot.top));
      else {
        body.append("poses", JSON.stringify(poses));
        body.append("tolerancia", snapshot.tolerancia);
      }
      body.append("espejo", "1");
    }

    const requestSignal = AbortSignal.any([signal, query.controller.signal, ...(mode === "image" ? [] : [viewer.signal])]);
    function onGraphicsAbort() {
      if (queries.isCurrent(query)) queries.cancel("Consulta cancelada porque el visor dejó de estar disponible. El servidor puede seguir procesándola.");
    }
    if (mode !== "image") viewer.signal.addEventListener("abort", onGraphicsAbort, { once: true });
    try {
      const data = await requestJSON({ pose: "/api/buscar?geometria=1", image: "/api/imagen?geometria=1", video: "/api/video?geometria=1" }[mode],
        { method: "POST", body, headers, signal: requestSignal });
      if (!queries.isCurrent(query) || requestSignal.aborted) return;
      query.response = structuredClone(data);
      query.status = (mode === "video" ? data.frames : data.resultados)?.length ? "success" : "empty";
      if (mode === "image") {
        if (data.consulta) image.showAnnotation(data.consulta);
        image.setStatus(data.personas_detectadas > 1
          ? `${data.personas_detectadas} personas detectadas · se usó la más grande` : file.name);
      }
      if (mode === "video") {
        results.renderVideoResults(data, seconds => {
          if (!queries.isCurrent(query) || video.file !== file) return;
          video.seek(seconds);
          selectResult(query, data.frames.find(frame => frame.segundos === seconds));
        }, reference => {
          selectResult(query, reference);
          location.hash = "comparador";
        });
        video.setStatus(file.name);
      } else {
        results.renderResults(data.resultados || [], mode === "image" ? "No se encontraron poses parecidas. Prueba con otra fotografía." : undefined,
          reference => selectResult(query, reference));
      }
    } catch (error) {
      if (!queries.isCurrent(query)) return;
      if (requestSignal.aborted) {
        queries.cancel("Consulta cancelada porque el visor dejó de estar disponible.");
        return;
      }
      query.status = "error";
      results.showResultsMessage(`No se pudo buscar. ${resultError(error)}`, "error");
    } finally {
      if (mode !== "image") viewer.signal.removeEventListener("abort", onGraphicsAbort);
      if (queries.isCurrent(query)) {
        cancelButton.hidden = true;
        image.setBusy(false);
        video.setBusy(false);
      }
    }
  }
  for (const [id, mode] of [["centerSearchBtn", "pose"], ["imageSearchBtn", "image"], ["videoSearchBtn", "video"]]) {
    document.getElementById(id).addEventListener("click", () => search(mode), { signal });
  }
}
