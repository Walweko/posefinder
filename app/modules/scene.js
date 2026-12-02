import * as THREE from "https://esm.sh/three@0.169.0";
import { OrbitControls } from "https://esm.sh/three@0.169.0/examples/jsm/controls/OrbitControls.js";

export function createScene({ canvas, viewportStage, workLayout, signal, onLost }) {
  const context = canvas.getContext("webgl2", { antialias: true, alpha: true });
  if (!context) throw new Error("WebGL 2 no está disponible.");
  const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(0, 1.32, 3.65);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 1.0, 0);
  controls.enableDamping = true;
  controls.listenToKeyEvents(canvas);
  canvas.addEventListener("keydown", event => {
    if (!controls.enabled || !["+", "=", "-"].includes(event.key)) return;
    event.preventDefault();
    camera.position.sub(controls.target).multiplyScalar(event.key === "-" ? 1.1 : 1 / 1.1).add(controls.target);
    controls.update();
    clearCameraSelection();
  }, { signal });

  scene.add(new THREE.HemisphereLight(0xffffff, 0x565656, 1.3));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
  keyLight.position.set(-2.1, 6, 3.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.015;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xffffff, 1.45);
  rimLight.position.set(2.8, 2.6, -2.9);
  scene.add(rimLight);

  const floorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.ShadowMaterial({ opacity: 0.42 })
  );
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  const grid = new THREE.GridHelper(4.4, 18, 0x5a5a5a, 0x444444);
  grid.material.transparent = true;
  grid.material.opacity = 0.33;
  grid.position.y = 0.001;
  scene.add(grid);

  const viewButtons = document.querySelectorAll("[data-view]");
  viewButtons.forEach(btn => {
    btn.addEventListener("click", () => {
      const v = btn.dataset.view;
      controls.target.set(0, 1.0, 0);
      if (v === "front") camera.position.set(0, 1.32, 3.65);
      if (v === "side") camera.position.set(3.65, 1.32, 0);
      if (v === "back") camera.position.set(0, 1.32, -3.65);
      controls.update();
      viewButtons.forEach(button => button.setAttribute("aria-pressed", String(button === btn)));
    }, { signal });
  });
  function clearCameraSelection() {
    viewButtons.forEach(button => button.setAttribute("aria-pressed", "false"));
  }
  controls.addEventListener("start", clearCameraSelection);

  function onResize() {
    const w = canvas.parentElement.clientWidth;
    const h = canvas.parentElement.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  const observer = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    const { clientWidth, clientHeight } = canvas;
    if (!width || !height || !clientWidth || !clientHeight) return;
    // El margen del encuadre es exclusivamente visual, incluidas las zonas recortadas.
    const scale = Math.min(width / clientWidth, height / (clientHeight - 20));
    viewportStage.style.setProperty("--viewport-scale", scale);
    // Más resolución de dibujo sin cambiar los píxeles CSS de la consulta.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio * scale, 2));
    dirty = true;
    controls.rotateSpeed = 1 / scale;
    controls.panSpeed = 1 / scale;
  });
  observer.observe(viewportStage);

  let frame = null;
  let dirty = true;
  const lastPosition = new THREE.Vector3(Infinity, Infinity, Infinity);
  const lastQuaternion = new THREE.Quaternion(0, 0, 0, 0);
  function pause() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
  }
  function draw() {
    controls.update();
    // Mantener la integración de OrbitControls; omitir solo el envío GPU idéntico.
    if (dirty || !lastPosition.equals(camera.position) || !lastQuaternion.equals(camera.quaternion)) {
      renderer.render(scene, camera);
      lastPosition.copy(camera.position);
      lastQuaternion.copy(camera.quaternion);
      dirty = false;
    }
    frame = requestAnimationFrame(draw);
  }
  function updateRendering() {
    if (document.hidden || workLayout.hidden || document.body.dataset.mode === "image") pause();
    else if (frame === null) {
      // Una entrada directa al Comparador deja el lienzo sin dimensiones hasta abrir el visor.
      onResize();
      draw();
    }
  }

  window.addEventListener("resize", onResize, { signal });
  window.addEventListener("hashchange", updateRendering, { signal });
  window.addEventListener("pose-mode-changed", updateRendering, { signal });
  document.addEventListener("visibilitychange", updateRendering, { signal });
  window.addEventListener("pagehide", pause, { signal });
  window.addEventListener("pageshow", updateRendering, { signal });
  canvas.addEventListener("webglcontextlost", onLost, { signal });

  const materials = new Set();
  signal.addEventListener("abort", () => {
    pause();
    observer.disconnect();
    controls.removeEventListener("start", clearCameraSelection);
    controls.dispose();
    const geometries = new Set();
    scene.traverse(object => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) materials.add(object.material);
      object.shadow?.dispose();
    });
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => material.dispose());
    renderer.dispose();
  }, { once: true });

  return { THREE, canvas, camera, controls, scene, materials, invalidate: () => { dirty = true; }, start: updateRendering };
}
