import { initComparison } from "./modules/comparison.js";
import { initWorkspace } from "./modules/workspace.js";
import { initEditor } from "./modules/editor.js";
import { initMedia } from "./modules/media.js";
import { initNavigation } from "./modules/navigation.js";
import { createProjection } from "./modules/projection.js";
import { initResults } from "./modules/results.js";
import { createRig } from "./modules/rig.js";
import { initSearch } from "./modules/search.js";
import { createState } from "./modules/state.js";

const session = new AbortController();
const { signal } = session;
const graphics = new AbortController();
const state = createState();
const canvas = document.getElementById("sceneCanvas");
const status = document.getElementById("viewerStatus");
const controls3D = "[data-view], #presetSelect, #poseSearchBar button, #viewModeSelect, "
  + "#videoFileInput, #videoToleranceSelect, #poseInspector button, #poseInspector input, "
  + "#categoryButtons button, #suggestionsList button, [data-editor-only] button, [data-editor-only] select, [data-editor-only] input";

initNavigation(signal);
const results = initResults(signal);
const media = initMedia(signal);
initWorkspace(state, signal);
initComparison({media,signal});
let viewer = null;

function setGraphicsAvailable(available) {
  document.querySelectorAll(controls3D).forEach(control => { control.disabled = !available; });
  media.video.setAvailable(available);
}

function showUnavailable(message) {
  viewer = null;
  graphics.abort();
  setGraphicsAvailable(false);
  canvas.hidden = true;
  status.textContent = `${message} Puedes seguir buscando por fotografía.`;
  status.hidden = false;
}

setGraphicsAvailable(false);
initSearch({ state, results, media, getViewer: () => viewer, signal });
window.addEventListener("pagehide", event => {
  if (!event.persisted) {
    session.abort();
    graphics.abort();
  }
}, { signal });

async function initViewer() {
  let createScene;
  try {
    ({ createScene } = await import("./modules/scene.js"));
  } catch {
    if (!signal.aborted) showUnavailable("No se pudieron cargar los recursos del visor 3D.");
    return;
  }
  if (signal.aborted) return;

  try {
    const scene = createScene({
      canvas,
      viewportStage: document.getElementById("viewportStage"),
      workLayout: document.getElementById("workLayout"),
      signal: graphics.signal,
      onLost: () => showUnavailable("Se perdió el contexto gráfico del visor 3D.")
    });
    const rig = createRig(scene.THREE, scene.scene);
    rig.materials.forEach(material => scene.materials.add(material));
    const editor = initEditor({ ...scene, rig, state, signal: graphics.signal });
    viewer = {
      signal: graphics.signal,
      buildQueryPoses: createProjection(scene.THREE, scene, rig, document.getElementById("viewModeSelect")),
      renderSuggestions: editor.renderSuggestions
    };
    setGraphicsAvailable(true);
    editor.updateUI();
    scene.start();
  } catch {
    showUnavailable("El visor 3D necesita WebGL 2 y no pudo iniciarse.");
  }
}

initViewer();
