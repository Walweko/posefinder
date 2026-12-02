export function initWorkspace(state, signal) {
  const compact = matchMedia("(max-width: 650px)");
  function collapseLibrary() {
    document.getElementById("poseLibrary").open = !compact.matches;
  }
  compact.addEventListener("change", collapseLibrary, { signal });
  collapseLibrary();
  const stage = document.getElementById("viewportStage");
  const photoControls = document.getElementById("imageFileInput").closest("details");
  const videoControls = document.getElementById("videoFileInput").closest("details");
  const imagePreview = photoControls.querySelector(".media-preview-box");
  const videoPreview = videoControls.querySelector(".media-preview-box");
  imagePreview.classList.add("query-preview");
  videoPreview.classList.add("query-preview");
  stage.append(imagePreview, videoPreview);
  photoControls.open = videoControls.open = true;

  function refresh() {
    const editing = document.body.dataset.space === "editor";
    document.querySelectorAll("[data-editor-only]").forEach(element => {element.hidden=!editing;});
    const mode = editing ? "pose" : state.mode;
    document.body.dataset.mode = mode;
    imagePreview.hidden = mode !== "image";
    videoPreview.hidden = mode !== "video";
    photoControls.hidden = editing || mode !== "image";
    videoControls.hidden = editing || mode !== "video";
    document.getElementById("poseSearchBar").hidden = editing || mode === "image";
    document.getElementById("centerSearchBtn").hidden = mode !== "pose";
    document.getElementById("poseSearchTitle").textContent = mode === "video" ? "Pose que buscar en el video" : "Búsqueda por maniquí";
    document.getElementById("poseInspector").hidden = mode === "image";
    document.getElementById("poseLibrary").hidden = mode === "image";
    const hint = document.getElementById("modeHint");
    hint.hidden = mode !== "image";
    hint.textContent = "Elige una fotografía y busca referencias con una pose similar.";
    document.getElementById("viewportKind").textContent = { pose: "Maniquí 3D", image: "Fotografía de consulta", video: "Video de consulta" }[mode];
    document.querySelectorAll("[data-mode]").forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.mode === state.mode));
    });
  }

  document.querySelectorAll("[data-mode]").forEach(button => {
    button.addEventListener("click", () => {
      if (button.dataset.mode === state.mode) return;
      state.mode = button.dataset.mode;
      document.getElementById("uploadedVideoPreview").pause();
      refresh();
      window.dispatchEvent(new Event("pose-mode-changed"));
    }, { signal });
  });
  window.addEventListener("hashchange", refresh, { signal });
  refresh();
}
