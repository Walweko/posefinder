import * as THREE from "https://esm.sh/three@0.169.0";
import { OrbitControls } from "https://esm.sh/three@0.169.0/examples/jsm/controls/OrbitControls.js";

const JOINTS = [
  { id: "neck", label: "Cuello" },
  { id: "shoulder_l", label: "Hombro I" },
  { id: "shoulder_r", label: "Hombro D" },
  { id: "elbow_l", label: "Codo I" },
  { id: "elbow_r", label: "Codo D" },
  { id: "wrist_l", label: "Muñeca I" },
  { id: "wrist_r", label: "Muñeca D" },
  { id: "hip_l", label: "Cadera I" },
  { id: "hip_r", label: "Cadera D" },
  { id: "knee_l", label: "Rodilla I" },
  { id: "knee_r", label: "Rodilla D" },
  { id: "ankle_l", label: "Tobillo I" },
  { id: "ankle_r", label: "Tobillo D" }
];

const CATEGORIES = [
  "Sentado",
  "De pie",
  "Acostado",
  "Agachado",
  "Corriendo",
  "Caminando",
  "Saltando",
  "Acción",
  "Pelea",
  "Baile"
];

const emptyPose = () => Object.fromEntries(JOINTS.map(j => [j.id, { p: 0, r: 0, y: 0 }]));

const PRESETS = {
  standing: emptyPose(),
  sitting: {
    ...emptyPose(),
    hip_l: { p: -90, r: 4, y: 0 },
    hip_r: { p: -90, r: -4, y: 0 },
    knee_l: { p: 90, r: 0, y: 0 },
    knee_r: { p: 90, r: 0, y: 0 }
  },
  arms_up: {
    ...emptyPose(),
    shoulder_l: { p: -165, r: 8, y: 0 },
    shoulder_r: { p: -165, r: -8, y: 0 }
  },
  lunge: {
    ...emptyPose(),
    hip_l: { p: -55, r: 0, y: 0 },
    knee_l: { p: 65, r: 0, y: 0 },
    hip_r: { p: 32, r: 0, y: 0 },
    knee_r: { p: 18, r: 0, y: 0 },
    shoulder_l: { p: 28, r: 8, y: 0 },
    shoulder_r: { p: -28, r: -8, y: 0 }
  },
  crouch: {
    ...emptyPose(),
    hip_l: { p: -75, r: 10, y: 0 },
    hip_r: { p: -75, r: -10, y: 0 },
    knee_l: { p: 105, r: 0, y: 0 },
    knee_r: { p: 105, r: 0, y: 0 },
    shoulder_l: { p: -35, r: 16, y: 0 },
    shoulder_r: { p: -35, r: -16, y: 0 }
  }
};

const POSE_SUGGESTIONS = [
  {
    id: "fight-guard",
    name: "Guardia de Pelea",
    category: "Pelea",
    pose: {
      ...emptyPose(),
      hip_l: { p: -28, r: 8, y: 0 },
      knee_l: { p: 34, r: 0, y: 0 },
      hip_r: { p: 18, r: -6, y: 0 },
      knee_r: { p: 20, r: 0, y: 0 },
      shoulder_r: { p: -68, r: -14, y: 0 },
      elbow_r: { p: -82, r: 0, y: 0 },
      shoulder_l: { p: -42, r: 14, y: 0 },
      elbow_l: { p: -64, r: 0, y: 0 },
      neck: { p: 8, r: 0, y: -12 }
    }
  },
  {
    id: "fight-jab",
    name: "Golpe Recto / Jab",
    category: "Pelea",
    pose: {
      ...emptyPose(),
      hip_l: { p: -34, r: 6, y: 0 },
      knee_l: { p: 38, r: 0, y: 0 },
      shoulder_r: { p: -88, r: -10, y: 0 },
      elbow_r: { p: -12, r: 0, y: 0 },
      shoulder_l: { p: -45, r: 16, y: 0 },
      elbow_l: { p: -78, r: 0, y: 0 }
    }
  },
  {
    id: "sit-base",
    name: "Sentado Estable",
    category: "Sentado",
    pose: PRESETS.sitting
  },
  {
    id: "stand-base",
    name: "De Pie Neutral",
    category: "De pie",
    pose: PRESETS.standing
  },
  {
    id: "lie-base",
    name: "Acostado / Reposo",
    category: "Acostado",
    pose: {
      ...emptyPose(),
      hip_l: { p: -8, r: 6, y: 0 },
      hip_r: { p: -8, r: -6, y: 0 },
      shoulder_l: { p: -12, r: 14, y: 0 },
      shoulder_r: { p: -12, r: -14, y: 0 }
    }
  },
  {
    id: "crouch-base",
    name: "Agachado Bajo",
    category: "Agachado",
    pose: PRESETS.crouch
  },
  {
    id: "run-stride",
    name: "Zancada Corriendo",
    category: "Corriendo",
    pose: {
      ...emptyPose(),
      hip_l: { p: -65, r: 0, y: 0 },
      knee_l: { p: 80, r: 0, y: 0 },
      hip_r: { p: 42, r: 0, y: 0 },
      knee_r: { p: 45, r: 0, y: 0 },
      shoulder_l: { p: 45, r: 8, y: 0 },
      shoulder_r: { p: -55, r: -8, y: 0 }
    }
  },
  {
    id: "walk-step",
    name: "Paso Caminando",
    category: "Caminando",
    pose: PRESETS.lunge
  },
  {
    id: "jump-reach",
    name: "Salto Impulso",
    category: "Saltando",
    pose: {
      ...emptyPose(),
      shoulder_l: { p: -145, r: 14, y: 0 },
      shoulder_r: { p: -145, r: -14, y: 0 },
      knee_l: { p: 36, r: 0, y: 0 },
      knee_r: { p: 36, r: 0, y: 0 }
    }
  },
  {
    id: "action-reach",
    name: "Alcance Arriba",
    category: "Acción",
    pose: PRESETS.arms_up
  },
  {
    id: "dance-twist",
    name: "Pose de Baile",
    category: "Baile",
    pose: {
      ...emptyPose(),
      neck: { p: -8, r: 10, y: 20 },
      shoulder_l: { p: -92, r: 22, y: 0 },
      shoulder_r: { p: -25, r: -35, y: 0 },
      hip_r: { p: -26, r: -10, y: 0 },
      knee_r: { p: 32, r: 0, y: 0 }
    }
  }
];

let pose = emptyPose();
let locked = Object.fromEntries(JOINTS.map(j => [j.id, false]));
let selected = "neck";
let hovered = null;
let selectedCategory = null;

const canvas = document.getElementById("sceneCanvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
camera.position.set(0, 1.32, 3.65);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 1.0, 0);
controls.enableDamping = true;

scene.add(new THREE.AmbientLight(0xbfd7ff, 0.72));
const keyLight = new THREE.DirectionalLight(0xf0f9ff, 1.85);
keyLight.position.set(2.4, 4.2, 3.2);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
rimLight.position.set(-2.6, 2.2, -2.5);
scene.add(rimLight);

const floorMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(8, 8),
  new THREE.ShadowMaterial({ opacity: 0.35 })
);
floorMesh.rotation.x = -Math.PI / 2;
floorMesh.receiveShadow = true;
scene.add(floorMesh);

const grid = new THREE.GridHelper(4.4, 18, 0x38bdf8, 0x1a2740);
grid.position.y = 0.001;
scene.add(grid);

const boneMat = new THREE.MeshStandardMaterial({ color: 0xe6edf7, roughness: 0.52, metalness: 0.05 });
const accentBoneMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.58, metalness: 0.06 });
const nodeMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.32, metalness: 0.12 });
const hoverMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.5, roughness: 0.25 });
const activeMat = new THREE.MeshStandardMaterial({ color: 0x2dd4bf, emissive: 0x0f766e, emissiveIntensity: 0.7, roughness: 0.22 });
const lockedMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x92400e, emissiveIntensity: 0.45, roughness: 0.3 });

const pivots = {};
const nodes = {};
const pickables = [];

function shadeMesh(mesh, jointId = null) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (jointId) {
    mesh.userData.jointId = jointId;
    pickables.push(mesh);
  }
  return mesh;
}

function bone(len, rad = 0.036, mat = boneMat, jointId = null) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(rad, Math.max(0.02, len - rad * 2), 8, 16), mat);
  m.position.y = -len / 2;
  return shadeMesh(m, jointId);
}

function node(id, size = 0.062) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(size, 16, 16), nodeMat.clone());
  m.userData.jointId = id;
  m.userData.isNode = true;
  m.castShadow = true;
  m.receiveShadow = true;
  nodes[id] = m;
  pickables.push(m);
  return m;
}

const root = new THREE.Group();
root.position.y = 0.94;
scene.add(root);

const pelvis = shadeMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.115, 0.12, 18), accentBoneMat));
pelvis.scale.set(1.08, 1.0, 0.78);
root.add(pelvis);

const torso = shadeMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.125, 0.45, 20), boneMat));
torso.scale.set(1.12, 1.0, 0.72);
torso.position.y = 0.285;
root.add(torso);

const neckP = new THREE.Group();
neckP.position.set(0, 0.535, 0);
neckP.add(node("neck", 0.052));
neckP.add(bone(0.095, 0.041, accentBoneMat, "neck"));

const skullGroup = new THREE.Group();
skullGroup.position.set(0, 0.205, -0.008);

const craniumDome = shadeMesh(new THREE.Mesh(new THREE.SphereGeometry(0.118, 22, 22), boneMat), "neck");
craniumDome.scale.set(0.88, 1.02, 1.12);
craniumDome.position.set(0, 0.025, -0.005);
skullGroup.add(craniumDome);

const jawBlock = shadeMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.056, 0.105, 16), accentBoneMat), "neck");
jawBlock.scale.set(0.95, 1.0, 0.92);
jawBlock.position.set(0, -0.068, 0.015);
skullGroup.add(jawBlock);

neckP.add(skullGroup);
pivots.neck = neckP;
root.add(neckP);

function addArm(side) {
  const s = side === "l" ? 1 : -1;
  const sh = new THREE.Group();
  sh.position.set(s * 0.235, 0.475, 0);
  sh.add(node(`shoulder_${side}`, 0.058));
  sh.add(bone(0.29, 0.042, boneMat, `shoulder_${side}`));

  const el = new THREE.Group();
  el.position.set(0, -0.30, 0);
  el.add(node(`elbow_${side}`, 0.052));
  el.add(bone(0.26, 0.036, accentBoneMat, `elbow_${side}`));

  const wr = new THREE.Group();
  wr.position.set(0, -0.27, 0);
  wr.add(node(`wrist_${side}`, 0.048));

  const palm = shadeMesh(new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 16), boneMat), `wrist_${side}`);
  palm.scale.set(0.58, 1.38, 0.92);
  palm.position.set(0, -0.068, 0.008);
  wr.add(palm);

  el.add(wr);
  sh.add(el);
  root.add(sh);
  pivots[`shoulder_${side}`] = sh;
  pivots[`elbow_${side}`] = el;
  pivots[`wrist_${side}`] = wr;
}

function addLeg(side) {
  const s = side === "l" ? 1 : -1;
  const hp = new THREE.Group();
  hp.position.set(s * 0.105, -0.045, 0);
  hp.add(node(`hip_${side}`, 0.06));
  hp.add(bone(0.435, 0.05, boneMat, `hip_${side}`));

  const kn = new THREE.Group();
  kn.position.set(0, -0.445, 0);
  kn.add(node(`knee_${side}`, 0.054));
  kn.add(bone(0.415, 0.043, accentBoneMat, `knee_${side}`));

  const an = new THREE.Group();
  an.position.set(0, -0.425, 0);
  an.add(node(`ankle_${side}`, 0.048));

  const foot = shadeMesh(new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.05, 0.225), boneMat), `ankle_${side}`);
  foot.position.set(0, -0.032, 0.07);
  an.add(foot);

  kn.add(an);
  hp.add(kn);
  root.add(hp);
  pivots[`hip_${side}`] = hp;
  pivots[`knee_${side}`] = kn;
  pivots[`ankle_${side}`] = an;
}

addArm("l"); addArm("r");
addLeg("l"); addLeg("r");

const toRad = THREE.MathUtils.degToRad;
const clampAngle = v => Math.max(-175, Math.min(175, Math.round(v)));

function syncRig() {
  JOINTS.forEach(({ id }) => {
    const { p, r, y } = pose[id];
    pivots[id].rotation.set(toRad(p), toRad(y), toRad(r));
    const n = nodes[id];
    if (locked[id]) {
      n.material = lockedMat;
      n.scale.setScalar(1.06);
    } else if (id === selected) {
      n.material = activeMat;
      n.scale.setScalar(1.18);
    } else if (id === hovered) {
      n.material = hoverMat;
      n.scale.setScalar(1.12);
    } else {
      n.material = nodeMat;
      n.scale.setScalar(1.0);
    }
  });

  const cur = pose[selected];
  document.getElementById("yprReadout").textContent = `Y ${cur.y}° · P ${cur.p}° · R ${cur.r}°`;
  const unlockedCount = JOINTS.filter(j => !locked[j.id]).length;
  document.getElementById("jointsCountLabel").textContent = `${unlockedCount}/${JOINTS.length} libres`;
}

const jointPillsEl = document.getElementById("jointPills");
const selectedJointTitleEl = document.getElementById("selectedJointTitle");
const toggleLockSelectedBtn = document.getElementById("toggleLockSelectedBtn");
const pSlider = document.getElementById("pSlider");
const rSlider = document.getElementById("rSlider");
const ySlider = document.getElementById("ySlider");
const pVal = document.getElementById("pVal");
const rVal = document.getElementById("rVal");
const yVal = document.getElementById("yVal");

function updateUI() {
  const item = JOINTS.find(j => j.id === selected);
  const v = pose[selected];
  selectedJointTitleEl.textContent = `${item.label}${locked[selected] ? " (Bloqueado)" : ""}`;
  toggleLockSelectedBtn.textContent = locked[selected] ? "Desbloquear" : "Bloquear";
  pSlider.value = v.p; rSlider.value = v.r; ySlider.value = v.y;
  pVal.textContent = `${v.p}°`; rVal.textContent = `${v.r}°`; yVal.textContent = `${v.y}°`;

  document.querySelectorAll(".joint-pill").forEach(btn => {
    const jid = btn.dataset.id;
    btn.classList.toggle("active", jid === selected);
    btn.style.borderColor = locked[jid] ? "#f59e0b" : "";
  });
  syncRig();
}

function applyPoseToMannequin(targetPose) {
  JOINTS.forEach(({ id }) => {
    if (!locked[id] && targetPose[id]) {
      pose[id] = { ...targetPose[id] };
    }
  });
  updateUI();
  renderSuggestions();
}

/* Permite que módulos externos (imagen o video) imiten una pose en el maniquí */
window.applyDetectedPose = (detectedPose) => {
  if (!detectedPose || typeof detectedPose !== "object") return;
  applyPoseToMannequin(detectedPose);
};

JOINTS.forEach(j => {
  const btn = document.createElement("button");
  btn.className = "joint-pill";
  btn.dataset.id = j.id;
  btn.textContent = j.label;
  btn.onclick = () => { selected = j.id; updateUI(); };
  jointPillsEl.appendChild(btn);
});

[[pSlider, "p"], [rSlider, "r"], [ySlider, "y"]].forEach(([sl, k]) => {
  sl.oninput = () => {
    if (locked[selected]) return;
    pose[selected][k] = Number(sl.value);
    updateUI();
  };
});

toggleLockSelectedBtn.onclick = () => {
  locked[selected] = !locked[selected];
  updateUI();
};

document.getElementById("lockAllBtn").onclick = () => {
  JOINTS.forEach(j => { locked[j.id] = true; });
  updateUI();
};

document.getElementById("clearLocksBtn").onclick = () => {
  JOINTS.forEach(j => { locked[j.id] = false; });
  updateUI();
};

document.getElementById("presetSelect").onchange = e => {
  const key = e.target.value;
  if (!PRESETS[key]) return;
  applyPoseToMannequin(PRESETS[key]);
};

document.querySelectorAll("[data-view]").forEach(btn => {
  btn.onclick = () => {
    const v = btn.dataset.view;
    controls.target.set(0, 1.0, 0);
    if (v === "front") camera.position.set(0, 1.32, 3.65);
    if (v === "side") camera.position.set(3.65, 1.32, 0);
    if (v === "back") camera.position.set(0, 1.32, -3.65);
    controls.update();
  };
});

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

/* ---------- Arrastre natural (cinemática inversa simple) ----------
   - Agarras una articulación (esfera) y el segmento anterior la sigue.
     Ej.: arrastras la muñeca -> el codo dobla; arrastras el codo -> el brazo gira.
   - Agarras un hueso (miembro) y ese miembro se orienta hacia el cursor.
   - El movimiento es sobre el plano de la cámara: cambia de vista
     (Frente / Lado / Espalda) para acomodar la profundidad.
   - Codos y rodillas solo doblan hacia donde se doblan de verdad, y las
     demás articulaciones tienen límites razonables. */

// Articulación que debe girar cuando agarras el nodo de otra
const NODE_DRIVER = {
  elbow_l: "shoulder_l", elbow_r: "shoulder_r",
  wrist_l: "elbow_l",    wrist_r: "elbow_r",
  knee_l: "hip_l",       knee_r: "hip_r",
  ankle_l: "knee_l",     ankle_r: "knee_r"
};

// Punto que sigue al cursor, en coordenadas locales del pivote que gira
const TIP_OFFSET = {
  neck: new THREE.Vector3(0, 0.205, 0),
  shoulder_l: new THREE.Vector3(0, -0.30, 0), shoulder_r: new THREE.Vector3(0, -0.30, 0),
  elbow_l: new THREE.Vector3(0, -0.27, 0),    elbow_r: new THREE.Vector3(0, -0.27, 0),
  wrist_l: new THREE.Vector3(0, -0.10, 0),    wrist_r: new THREE.Vector3(0, -0.10, 0),
  hip_l: new THREE.Vector3(0, -0.445, 0),     hip_r: new THREE.Vector3(0, -0.445, 0),
  knee_l: new THREE.Vector3(0, -0.425, 0),    knee_r: new THREE.Vector3(0, -0.425, 0),
  ankle_l: new THREE.Vector3(0, -0.03, 0.14), ankle_r: new THREE.Vector3(0, -0.03, 0.14)
};

// Articulaciones de bisagra (solo doblan en un eje)
const HINGE = new Set(["elbow_l", "elbow_r", "knee_l", "knee_r"]);

// Límites en grados (lado izquierdo; en el derecho se espejan roll y yaw)
const LIMITS = {
  neck:     { p: [-60, 60],   r: [-45, 45],  y: [-85, 85] },
  elbow:    { p: [-150, 0] },
  knee:     { p: [0, 150] },
  hip:      { p: [-130, 45], r: [-25, 60] },
  wrist:    { p: [-70, 70],   r: [-45, 45] },
  ankle:    { p: [-45, 45],   r: [-25, 25] }
};

function applyLimits(id, v) {
  const base = id.split("_")[0];
  const lim = LIMITS[base];
  if (!lim) return v;
  const isRight = id.endsWith("_r");
  const out = { ...v };
  ["p", "r", "y"].forEach(ax => {
    if (!lim[ax]) return;
    let [lo, hi] = lim[ax];
    if (isRight && ax !== "p") [lo, hi] = [-hi, -lo];
    out[ax] = Math.max(lo, Math.min(hi, out[ax]));
  });
  return out;
}

const tmpV = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const tmpQ2 = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const dragPlane = new THREE.Plane();
const planeHit = new THREE.Vector3();
let drag = null; // { id, offset }

function pointerOnPlane() {
  return raycaster.ray.intersectPlane(dragPlane, planeHit) ? planeHit : null;
}

function solveDrag(target) {
  const id = drag.id;
  const pivot = pivots[id];
  root.updateMatrixWorld(true);

  const pivotPos = pivot.getWorldPosition(new THREE.Vector3());
  const parentQ = pivot.parent.getWorldQuaternion(new THREE.Quaternion());

  // Dirección deseada, expresada en el espacio del padre
  const want = tmpV.copy(target).sub(pivotPos);
  if (want.lengthSq() < 1e-8) return;
  want.applyQuaternion(tmpQ.copy(parentQ).invert()).normalize();

  const cur = pose[id];

  if (HINGE.has(id)) {
    // Bisagra: gira solo sobre X. El hueso cuelga en -Y y gira hacia -Z con p positivo.
    const p = Math.atan2(-want.z, -want.y) * 180 / Math.PI;
    pose[id] = applyLimits(id, { p: clampAngle(p), r: cur.r, y: cur.y });
    return;
  }

  // Articulación esférica: giro mínimo desde la orientación actual (conserva la torsión)
  const q0 = tmpQ2.setFromEuler(tmpE.set(toRad(cur.p), toRad(cur.y), toRad(cur.r), "XYZ"));
  const have = TIP_OFFSET[id].clone().normalize().applyQuaternion(q0);
  const delta = new THREE.Quaternion().setFromUnitVectors(have, want);
  const q1 = delta.multiply(q0);
  const e = new THREE.Euler().setFromQuaternion(q1, "XYZ");

  pose[id] = applyLimits(id, {
    p: clampAngle(e.x * 180 / Math.PI),
    r: clampAngle(e.z * 180 / Math.PI),
    y: clampAngle(e.y * 180 / Math.PI)
  });
}

function setPointerNdc(e) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
}

// En fase de captura para ganarle a OrbitControls y que la cámara no gire al mover un miembro
canvas.addEventListener("pointerdown", e => {
  setPointerNdc(e);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(pickables, false)[0];
  if (!hit || !hit.object.userData.jointId) return;

  const grabbed = hit.object.userData.jointId;
  const id = hit.object.userData.isNode && NODE_DRIVER[grabbed] ? NODE_DRIVER[grabbed] : grabbed;

  selected = id;
  updateUI();
  if (locked[id]) return;

  // Plano que mira a la cámara y pasa por la punta que vamos a mover
  root.updateMatrixWorld(true);
  const tip = pivots[id].localToWorld(TIP_OFFSET[id].clone());
  camera.getWorldDirection(tmpV);
  dragPlane.setFromNormalAndCoplanarPoint(tmpV, tip);
  const start = pointerOnPlane();
  if (!start) return;

  drag = { id, offset: tip.clone().sub(start) };
  controls.enabled = false;
  canvas.setPointerCapture(e.pointerId);
  e.stopPropagation();
}, true);

canvas.addEventListener("pointermove", e => {
  setPointerNdc(e);
  raycaster.setFromCamera(pointer, camera);

  if (!drag) {
    const hit = raycaster.intersectObjects(pickables, false)[0];
    const nextHover = hit ? hit.object.userData.jointId : null;
    if (nextHover !== hovered) {
      hovered = nextHover;
      canvas.style.cursor = hovered ? "grab" : "default";
      syncRig();
    }
    return;
  }

  canvas.style.cursor = "grabbing";
  const p = pointerOnPlane();
  if (!p) return;
  solveDrag(p.clone().add(drag.offset));
  updateUI();
});

function endDrag(e) {
  if (!drag) return;
  drag = null;
  canvas.style.cursor = hovered ? "grab" : "default";
  controls.enabled = true;
  if (canvas.hasPointerCapture(e.pointerId)) {
    canvas.releasePointerCapture(e.pointerId);
  }
  renderSuggestions();
}

canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);

document.getElementById("resetBtn").onclick = () => {
  applyPoseToMannequin(emptyPose());
};

document.getElementById("mirrorBtn").onclick = () => {
  ["shoulder", "elbow", "wrist", "hip", "knee", "ankle"].forEach(part => {
    const lId = `${part}_l`;
    const rId = `${part}_r`;
    if (locked[lId] || locked[rId]) return;
    const l = { ...pose[lId] };
    const r = { ...pose[rId] };
    pose[lId] = { p: r.p, r: -r.r, y: -r.y };
    pose[rId] = { p: l.p, r: -l.r, y: -l.y };
  });
  if (!locked.neck) {
    pose.neck.r = -pose.neck.r;
    pose.neck.y = -pose.neck.y;
  }
  updateUI();
  renderSuggestions();
};

function similarityScore(a, b) {
  let diff = 0, count = 0;
  JOINTS.forEach(({ id }) => {
    if (locked[id]) return;
    ["p", "r", "y"].forEach(ax => {
      diff += Math.abs(a[id][ax] - b[id][ax]);
      count++;
    });
  });
  if (count === 0) return 100;
  return Math.max(0, Math.round(100 - (diff / count / 175) * 100));
}

const suggestionsListEl = document.getElementById("suggestionsList");
const suggestionFilterTextEl = document.getElementById("suggestionFilterText");

function renderSuggestions() {
  const baseList = selectedCategory
    ? POSE_SUGGESTIONS.filter(item => item.category === selectedCategory)
    : POSE_SUGGESTIONS;

  suggestionFilterTextEl.textContent = selectedCategory || "Todas";

  const ranked = baseList
    .map(item => ({ ...item, score: similarityScore(pose, item.pose) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  suggestionsListEl.innerHTML = "";
  ranked.forEach(item => {
    const row = document.createElement("div");
    row.className = "suggestion-item";
    row.innerHTML = `
      <div>
        <div class="suggestion-name">${item.name}</div>
        <div class="suggestion-meta">${item.category} · ${item.score}% similar</div>
      </div>
      <button>Aplicar</button>
    `;
    row.querySelector("button").onclick = () => {
      applyPoseToMannequin(item.pose);
    };
    suggestionsListEl.appendChild(row);
  });
}

/* ---------- Búsqueda de poses parecidas (servidor Python: server.py) ----------
   El maniquí se proyecta a 17 puntos COCO en 2D (como los que detecta YOLO en una foto)
   y el servidor los compara con la galería usando buscador_poses.py.
   - "Coincidir vista": usa la vista actual de la cámara.
   - "Cualquier vista": proyecta el maniquí desde 8 ángulos alrededor y se queda
     con las mejores coincidencias de todos. */
const API_URL = window.POSEFINDER_API || "";   // vacío = mismo servidor que sirve la página
const VIEW_AZIMUTHS = [0, 45, 90, 135, 180, 225, 270, 315];
const RESULTS_TOP = 12;
const searchCam = new THREE.PerspectiveCamera(40, 1, 0.1, 100);

const COCO_FROM_RIG = {
  5: "shoulder_l", 6: "shoulder_r", 7: "elbow_l", 8: "elbow_r", 9: "wrist_l", 10: "wrist_r",
  11: "hip_l", 12: "hip_r", 13: "knee_l", 14: "knee_r", 15: "ankle_l", 16: "ankle_r"
};

// 17 puntos COCO [x, y, confianza] en píxeles de pantalla (y hacia abajo)
function rigKeypoints(cam, w, h) {
  root.updateMatrixWorld(true);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  const toPx = v => {
    v.project(cam);
    return [(v.x * 0.5 + 0.5) * w, (-v.y * 0.5 + 0.5) * h];
  };
  const kp = Array.from({ length: 17 }, () => [0, 0, 0]);
  // Nariz: punta de la cara del cráneo. Ojos y orejas no existen en el maniquí (confianza 0).
  kp[0] = [...toPx(pivots.neck.localToWorld(new THREE.Vector3(0, 0.19, 0.105))), 1];
  Object.entries(COCO_FROM_RIG).forEach(([i, id]) => {
    kp[i] = [...toPx(pivots[id].getWorldPosition(new THREE.Vector3())), 1];
  });
  return kp;
}

function buildQueryPoses() {
  const w = canvas.clientWidth || 300;
  const h = canvas.clientHeight || 250;
  if (document.getElementById("viewModeSelect").value === "match") {
    return [rigKeypoints(camera, w, h)];
  }
  searchCam.aspect = w / h;
  return VIEW_AZIMUTHS.map(deg => {
    const a = toRad(deg);
    searchCam.position.set(Math.sin(a) * 3.65, 1.32, Math.cos(a) * 3.65);
    searchCam.lookAt(0, 1.0, 0);
    return rigKeypoints(searchCam, w, h);
  });
}

const resultsAreaEl = document.getElementById("referenceImagesArea");
let searchToken = 0;

function showResultsMessage(text) {
  resultsAreaEl.innerHTML = "";
  const p = document.createElement("p");
  p.className = "results-message";
  p.textContent = text;
  resultsAreaEl.appendChild(p);
}

function safeUrl(u) {
  return typeof u === "string" && /^https?:\/\//i.test(u) ? u : null;
}

function renderResults(items) {
  if (!items.length) {
    showResultsMessage("No se encontraron poses parecidas. Prueba mover el maniquí o cambiar la vista.");
    return;
  }
  resultsAreaEl.innerHTML = "";
  const grid = document.createElement("div");
  grid.className = "results-grid";

  items.forEach(r => {
    const card = document.createElement("article");
    card.className = "result-card";

    const img = document.createElement("img");
    img.loading = "lazy";
    img.alt = "Pose de referencia";
    img.src = `${API_URL}/api/recorte/${r.id}?espejo=${r.espejo ? 1 : 0}`;
    card.appendChild(img);

    const pct = Math.round(Math.max(0, 1 - r.angulo_grados / 60) * 100);
    const meta = document.createElement("div");
    meta.className = "result-meta";
    const score = document.createElement("strong");
    score.textContent = `${pct}% similar`;
    const detail = document.createElement("span");
    detail.textContent = `${Math.round(r.angulo_grados)}° de diferencia${r.espejo ? " · espejo" : ""}`;
    meta.append(score, detail);

    const src = safeUrl(r.fuente);
    if (src) {
      const a = document.createElement("a");
      a.href = src;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = r.licencia ? `Fuente · ${r.licencia}` : "Fuente";
      meta.appendChild(a);
    }
    card.appendChild(meta);
    grid.appendChild(card);
  });
  resultsAreaEl.appendChild(grid);
}

async function searchSimilarPoses() {
  const token = ++searchToken;
  showResultsMessage("Buscando poses parecidas…");
  try {
    const resp = await fetch(`${API_URL}/api/buscar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ poses: buildQueryPoses(), top: RESULTS_TOP, espejo: true })
    });
    const data = await resp.json().catch(() => ({}));
    if (token !== searchToken) return;           // llegó una búsqueda más nueva
    if (!resp.ok) throw new Error(data.error || `Error ${resp.status}`);
    renderResults(data.resultados || []);
  } catch (err) {
    if (token !== searchToken) return;
    showResultsMessage(
      `No se pudo buscar: ${err.message}. ¿Está corriendo server.py? Abre la página desde http://localhost:5000`
    );
  }
}

function triggerPoseSearch(source = "pose") {
  renderSuggestions();
  const queryText = "";   // sin filtro de texto: se busca solo por la pose del maniquí
  document.getElementById("activeQueryMeta").textContent = "Buscar por pose actual";

  window.dispatchEvent(new CustomEvent("pose-search-requested", {
    detail: {
      source,
      queryText,
      category: selectedCategory,
      pose: structuredClone(pose)
    }
  }));

  searchSimilarPoses();
}

document.getElementById("searchBtn").onclick = () => {
  document.getElementById("suggestionsBox").scrollIntoView({ behavior: "smooth", block: "nearest" });
  triggerPoseSearch("mannequin-button");
};

document.getElementById("centerSearchBtn").onclick = () => {
  triggerPoseSearch("center-bar");
};


/* Controles de entrada: Imagen y Video */
const imageFileInput = document.getElementById("imageFileInput");
const uploadedImgPreview = document.getElementById("uploadedImgPreview");
const imgPlaceholder = document.getElementById("imgPlaceholder");
const imgStatusText = document.getElementById("imgStatusText");

let selectedImageFile = null;
const imageSearchBtn = document.getElementById("imageSearchBtn");

imageFileInput.onchange = e => {
  const file = e.target.files?.[0];
  if (!file) return;
  selectedImageFile = file;
  imageSearchBtn.disabled = false;
  uploadedImgPreview.src = URL.createObjectURL(file);
  uploadedImgPreview.style.display = "block";
  imgPlaceholder.style.display = "none";
  imgStatusText.textContent = `Imagen: ${file.name}`;
  window.dispatchEvent(new CustomEvent("pose-media-loaded", {
    detail: { type: "image", file, element: uploadedImgPreview }
  }));
};

/* ---------- Buscar poses parecidas a una foto subida (POST /api/imagen) ----------
   El servidor detecta a la persona con YOLO, compara su pose con la galería y devuelve
   los mismos resultados que la búsqueda con el maniquí (se dibujan con renderResults). */
imageSearchBtn.onclick = async () => {
  if (!selectedImageFile) return;
  const form = new FormData();
  form.append("imagen", selectedImageFile);
  form.append("top", String(RESULTS_TOP));
  form.append("espejo", "1");

  imageSearchBtn.disabled = true;
  imageSearchBtn.textContent = "Analizando imagen…";
  document.getElementById("activeQueryMeta").textContent = `Imagen: ${selectedImageFile.name}`;
  showResultsMessage("Detectando la pose de la imagen y buscando poses parecidas…");
  try {
    const resp = await fetch(`${API_URL}/api/imagen`, { method: "POST", body: form });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.error || `Error ${resp.status}`);
    if (data.consulta) uploadedImgPreview.src = data.consulta;   // foto con el esqueleto detectado
    imgStatusText.textContent = data.personas_detectadas > 1
      ? `${data.personas_detectadas} personas detectadas · se usó la más grande`
      : `Imagen: ${selectedImageFile.name}`;
    renderResults(data.resultados || []);
  } catch (err) {
    showResultsMessage(`No se pudo buscar con la imagen: ${err.message}`);
  } finally {
    imageSearchBtn.disabled = false;
    imageSearchBtn.textContent = "Buscar poses de esta imagen";
  }
};

const videoFileInput = document.getElementById("videoFileInput");
const uploadedVideoPreview = document.getElementById("uploadedVideoPreview");
const vidPlaceholder = document.getElementById("vidPlaceholder");
const videoStatusText = document.getElementById("videoStatusText");

let selectedVideoFile = null;
const videoSearchBtn = document.getElementById("videoSearchBtn");

videoFileInput.onchange = e => {
  const file = e.target.files?.[0];
  if (!file) return;
  selectedVideoFile = file;
  videoSearchBtn.disabled = false;
  uploadedVideoPreview.src = URL.createObjectURL(file);
  uploadedVideoPreview.style.display = "block";
  vidPlaceholder.style.display = "none";
  videoStatusText.textContent = `Video: ${file.name}`;
  window.dispatchEvent(new CustomEvent("pose-media-loaded", {
    detail: { type: "video", file, element: uploadedVideoPreview }
  }));
};

/* ---------- Buscar la pose del maniquí dentro de un video (POST /api/video) ----------
   Se envía el video + los 17 puntos del maniquí (las mismas vistas que en la búsqueda de imágenes).
   El servidor devuelve los frames donde aparece la pose, ya sin duplicados. */
function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, "0");
  return `${m}:${s}`;
}

function renderVideoResults(data) {
  const frames = data.frames || [];
  resultsAreaEl.innerHTML = "";
  const info = document.createElement("p");
  info.className = "results-message";
  info.style.marginBottom = "10px";
  info.textContent = frames.length
    ? `Se encontró la pose en ${frames.length} momento(s) distintos del video ` +
      `(${data.frames_analizados} frames analizados, ${data.candidatos} candidatos antes de quitar duplicados). ` +
      `Toca una imagen para ir a ese momento en el video.`
    : `No se encontró la pose en el video (${data.frames_analizados} frames analizados). ` +
      `Prueba con "Coincidencia amplia" o ajusta el maniquí.`;
  resultsAreaEl.appendChild(info);
  if (!frames.length) return;

  const grid = document.createElement("div");
  grid.className = "results-grid";
  frames.forEach(f => {
    const card = document.createElement("article");
    card.className = "result-card";
    card.style.cursor = "pointer";

    const img = document.createElement("img");
    img.loading = "lazy";
    img.alt = `Frame en ${formatTime(f.segundos)}`;
    img.src = `${API_URL}${f.url}`;
    card.appendChild(img);

    const meta = document.createElement("div");
    meta.className = "result-meta";
    const score = document.createElement("strong");
    score.textContent = `${f.similitud}% similar`;
    const detail = document.createElement("span");
    detail.textContent = `Minuto ${formatTime(f.segundos)}${f.espejo ? " · espejo" : ""}`;
    meta.append(score, detail);
    card.appendChild(meta);

    card.onclick = () => {
      uploadedVideoPreview.currentTime = f.segundos;
      uploadedVideoPreview.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    grid.appendChild(card);
  });
  resultsAreaEl.appendChild(grid);
}

videoSearchBtn.onclick = async () => {
  if (!selectedVideoFile) return;
  const form = new FormData();
  form.append("video", selectedVideoFile);
  form.append("poses", JSON.stringify(buildQueryPoses()));
  form.append("tolerancia", document.getElementById("videoToleranceSelect").value);
  form.append("espejo", "1");

  videoSearchBtn.disabled = true;
  videoSearchBtn.textContent = "Analizando video…";
  videoStatusText.textContent = "Analizando… puede tardar uno o dos minutos";
  document.getElementById("activeQueryMeta").textContent = `Video: ${selectedVideoFile.name}`;
  showResultsMessage("Analizando el video: buscando la pose, confirmando y quitando duplicados…");
  try {
    const resp = await fetch(`${API_URL}/api/video`, { method: "POST", body: form });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.error || `Error ${resp.status}`);
    renderVideoResults(data);
    videoStatusText.textContent = `Video: ${selectedVideoFile.name}`;
  } catch (err) {
    showResultsMessage(`No se pudo analizar el video: ${err.message}`);
    videoStatusText.textContent = "Error al analizar el video";
  } finally {
    videoSearchBtn.disabled = false;
    videoSearchBtn.textContent = "Buscar pose en el video";
  }
};

const categoryButtonsEl = document.getElementById("categoryButtons");
CATEGORIES.forEach(cat => {
  const btn = document.createElement("button");
  btn.textContent = cat;
  btn.onclick = () => {
    if (selectedCategory === cat) {
      selectedCategory = null;
      btn.classList.remove("active");
    } else {
      selectedCategory = cat;
      categoryButtonsEl.querySelectorAll("button").forEach(b => b.classList.toggle("active", b.textContent === cat));
      const matchingPose = POSE_SUGGESTIONS.find(p => p.category === cat);
      if (matchingPose) {
        applyPoseToMannequin(matchingPose.pose);
      }
    }
    renderSuggestions();
  };
  categoryButtonsEl.appendChild(btn);
});

function onResize() {
  const w = canvas.parentElement.clientWidth;
  const h = canvas.parentElement.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", onResize);
onResize();
updateUI();
renderSuggestions();

(function loop() {
  requestAnimationFrame(loop);
  controls.update();
  renderer.render(scene, camera);
})();