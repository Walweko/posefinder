import { createHistory } from "./history.js";
import { initEditorTools } from "./editor-tools.js";
import { initManipulation } from "./manipulation.js";
import { CATEGORIES, JOINTS, POSE_SUGGESTIONS, PRESETS, emptyPose } from "./state.js";

export function initEditor({ THREE, scene, canvas, camera, controls, rig, state, signal, invalidate = () => {} }) {
  const {root,pivots,pickables,sync}=rig;
  let tools, manipulation;
  const history=createHistory(state,()=>{updateUI();});
  const toRad = THREE.MathUtils.degToRad;
  const clampAngle = v => Math.max(-175, Math.min(175, Math.round(v)));
  const yprReadout = document.getElementById("yprReadout");
  const jointsCountLabel = document.getElementById("jointsCountLabel");

  function syncRig() {
    sync(state);
    invalidate();
    const cur = state.pose[state.selected];
    yprReadout.textContent = `G ${cur.y}° · I ${cur.p}° · A ${cur.r}°`;
    const unlockedCount = JOINTS.filter(j => !state.locked[j.id]).length;
    jointsCountLabel.textContent = `${unlockedCount}/${JOINTS.length} articulaciones libres`;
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
    const item = JOINTS.find(j => j.id === state.selected);
    const v = state.pose[state.selected];
    selectedJointTitleEl.textContent = `${item.label}${state.locked[state.selected] ? " (Bloqueado)" : ""}`;
    toggleLockSelectedBtn.textContent = state.locked[state.selected] ? "Desbloquear" : "Bloquear";
    pSlider.value = v.p; rSlider.value = v.r; ySlider.value = v.y;
    pVal.textContent = `${v.p}°`; rVal.textContent = `${v.r}°`; yVal.textContent = `${v.y}°`;
    [[pSlider, v.p], [rSlider, v.r], [ySlider, v.y]].forEach(([slider, degrees]) => {
      slider.disabled = state.locked[state.selected];
      slider.setAttribute("aria-valuetext", `${degrees} grados`);
    });

    document.querySelectorAll(".joint-pill").forEach(btn => {
      const jid = btn.dataset.id;
      btn.setAttribute("aria-pressed", String(jid === state.selected));
      btn.toggleAttribute("data-locked", state.locked[jid]);
      btn.setAttribute("aria-label", state.locked[jid] ? `${btn.textContent}, bloqueada` : btn.textContent);
    });
    document.querySelectorAll(".suggestion-item").forEach(button => {
      const suggestion = POSE_SUGGESTIONS.find(item => item.id === button.dataset.poseId);
      button.setAttribute("aria-pressed", String(JOINTS.every(({ id }) =>
        ["p", "r", "y"].every(axis => state.pose[id][axis] === suggestion.pose[id][axis]))));
    });
    syncRig();
    tools?.update();
    manipulation?.update();
  }

  function applyPoseToMannequin(targetPose) {
    history.edit(() => { JOINTS.forEach(({ id }) => {
      if (!state.locked[id] && targetPose[id]) {
        state.pose[id] = { ...targetPose[id] };
      }
    });
    }); updateUI();
    renderSuggestions();
  }

  /* Permite que módulos externos (imagen o video) imiten una pose en el maniquí */
  function applyDetectedPose(detectedPose) {
    if (!detectedPose || typeof detectedPose !== "object") return;
    applyPoseToMannequin(detectedPose);
  }
  window.applyDetectedPose = applyDetectedPose;
  signal.addEventListener("abort", () => {
    if (window.applyDetectedPose === applyDetectedPose) delete window.applyDetectedPose;
  }, { once: true });

  JOINTS.forEach(j => {
    const btn = document.createElement("button");
    btn.className = "joint-pill";
    btn.dataset.id = j.id;
    btn.textContent = j.label;
    btn.addEventListener("click", () => { state.selected = j.id; updateUI(); }, { signal });
    jointPillsEl.appendChild(btn);
  });

  [[pSlider, "p"], [rSlider, "r"], [ySlider, "y"]].forEach(([sl, k]) => {
    sl.addEventListener("input", () => {
      if (state.locked[state.selected]) return;
      history.begin();
      state.pose[state.selected][k] = Number(sl.value);
      updateUI();
    }, { signal });
    sl.addEventListener("change",()=>history.commit(),{signal});
    sl.addEventListener("blur",()=>history.commit(),{signal});
  });

  toggleLockSelectedBtn.addEventListener("click", () => {
    history.edit(()=>{state.locked[state.selected] = !state.locked[state.selected];});
    updateUI();
  }, { signal });

  document.getElementById("lockAllBtn").addEventListener("click", () => {
    history.edit(()=>{JOINTS.forEach(j => { state.locked[j.id] = true; });});
    updateUI();
  }, { signal });

  document.getElementById("clearLocksBtn").addEventListener("click", () => {
    history.edit(()=>{JOINTS.forEach(j => { state.locked[j.id] = false; });});
    updateUI();
  }, { signal });

  document.getElementById("presetSelect").addEventListener("change", e => {
    const key = e.target.value;
    if (!PRESETS[key]) return;
    applyPoseToMannequin(PRESETS[key]);
  }, { signal });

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
  let drag = null; // { id, pointerId, offset }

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

    const cur = state.pose[id];

    if (HINGE.has(id)) {
      // Bisagra: gira solo sobre X. El hueso cuelga en -Y y gira hacia -Z con p positivo.
      const p = Math.atan2(-want.z, -want.y) * 180 / Math.PI;
      state.pose[id] = applyLimits(id, { p: clampAngle(p), r: cur.r, y: cur.y });
      return;
    }

    // Articulación esférica: giro mínimo desde la orientación actual (conserva la torsión)
    const q0 = tmpQ2.setFromEuler(tmpE.set(toRad(cur.p), toRad(cur.y), toRad(cur.r), "XYZ"));
    const have = TIP_OFFSET[id].clone().normalize().applyQuaternion(q0);
    const delta = new THREE.Quaternion().setFromUnitVectors(have, want);
    const q1 = delta.multiply(q0);
    const e = new THREE.Euler().setFromQuaternion(q1, "XYZ");

    state.pose[id] = applyLimits(id, {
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

  manipulation=initManipulation({THREE,scene,camera,canvas,controls,rig,state,history,refresh:updateUI,signal,invalidate});

  // En fase de captura para ganarle a OrbitControls y que la cámara no gire al mover un miembro
  canvas.addEventListener("pointerdown", e => {
    if (drag) return;
    setPointerNdc(e);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(pickables, false).find(hit=>hit.object.visible);
    if (!hit || !hit.object.userData.jointId) return;

    const grabbed = hit.object.userData.jointId;
    const id = hit.object.userData.isNode && NODE_DRIVER[grabbed] ? NODE_DRIVER[grabbed] : grabbed;

    state.selected = id;
    updateUI();
    if (state.locked[id]) return;

    // Plano que mira a la cámara y pasa por la punta que vamos a mover
    root.updateMatrixWorld(true);
    const tip = pivots[id].localToWorld(TIP_OFFSET[id].clone());
    camera.getWorldDirection(tmpV);
    dragPlane.setFromNormalAndCoplanarPoint(tmpV, tip);
    const start = pointerOnPlane();
    if (!start) return;

    e.preventDefault();
    history.commit();
    history.begin();
    drag = { id, pointerId: e.pointerId, offset: tip.clone().sub(start) };
    controls.enabled = false;
    canvas.setPointerCapture(e.pointerId);
    e.stopPropagation();
  }, { capture: true, signal });

  canvas.addEventListener("pointermove", e => {
    if (drag && drag.pointerId !== e.pointerId) return;
    setPointerNdc(e);
    raycaster.setFromCamera(pointer, camera);

    if (!drag) {
      const hit = raycaster.intersectObjects(pickables, false).find(hit=>hit.object.visible);
      const nextHover = hit ? hit.object.userData.jointId : null;
      if (nextHover !== state.hovered) {
        state.hovered = nextHover;
        canvas.style.cursor = state.hovered ? "grab" : "default";
        syncRig();
      }
      return;
    }

    canvas.style.cursor = "grabbing";
    const p = pointerOnPlane();
    if (!p) return;
    solveDrag(p.clone().add(drag.offset));
    updateUI();
  }, { signal });

  function endDrag(e) {
    if (!drag || drag.pointerId !== e.pointerId) return;
    drag = null;
    canvas.style.cursor = state.hovered ? "grab" : "default";
    controls.enabled = true;
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    history.commit();
    renderSuggestions();
  }

  canvas.addEventListener("pointerup", endDrag, { signal });
  canvas.addEventListener("pointercancel", endDrag, { signal });
  canvas.addEventListener("lostpointercapture", endDrag, { signal });

  signal.addEventListener("abort", () => {
    if (drag) endDrag({ pointerId: drag.pointerId });
  }, { once: true });

  document.getElementById("resetBtn").addEventListener("click", () => {
    applyPoseToMannequin(emptyPose());
  }, { signal });

  document.getElementById("mirrorBtn").addEventListener("click", () => {
    history.edit(()=>{ ["shoulder", "elbow", "wrist", "hip", "knee", "ankle"].forEach(part => {
      const lId = `${part}_l`;
      const rId = `${part}_r`;
      if (state.locked[lId] || state.locked[rId]) return;
      const l = { ...state.pose[lId] };
      const r = { ...state.pose[rId] };
      state.pose[lId] = { p: r.p, r: -r.r, y: -r.y };
      state.pose[rId] = { p: l.p, r: -l.r, y: -l.y };
    });
    if (!state.locked.neck) {
      state.pose.neck.r = -state.pose.neck.r;
      state.pose.neck.y = -state.pose.neck.y;
    }
    });
    updateUI();
    renderSuggestions();
  }, { signal });

  function similarityScore(a, b) {
    let diff = 0, count = 0;
    JOINTS.forEach(({ id }) => {
      if (state.locked[id]) return;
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

  function renderPosePreviews() {
    // Una copia para ilustrar las sugerencias sin mover el rig ni la cámara de consulta.
    const previewRig = root.clone(true);
    const originals = [], copies = [];
    root.traverse(node => originals.push(node));
    previewRig.traverse(node => copies.push(node));
    const previewJoints = Object.fromEntries(JOINTS.map(({ id }) => [id, copies[originals.indexOf(pivots[id])]]));
    const previewCamera = new THREE.PerspectiveCamera(30, 1.2, 0.1, 100);
    previewCamera.position.set(3.1, 1.5, 3.9);
    previewCamera.lookAt(0, 0.92, 0);
    previewCamera.updateMatrixWorld(true);
    const point = world => {
      const p = world.project(previewCamera);
      return [(30 + 30 * p.x).toFixed(1), (25 - 25 * p.y).toFixed(1)];
    };

    return new Map(POSE_SUGGESTIONS.map(item => {
      for (const { id } of JOINTS) {
        const { p, r, y } = item.pose[id];
        previewJoints[id].rotation.set(toRad(p), toRad(y), toRad(r));
      }
      previewRig.updateMatrixWorld(true);
      const joints = Object.fromEntries(JOINTS.map(({ id }) => [id, point(previewJoints[id].getWorldPosition(new THREE.Vector3()))]));
      const [headX, headY] = point(previewJoints.neck.localToWorld(new THREE.Vector3(0, 0.205, 0)));
      function line(ids, shade, width) {
        return `<polyline points="${ids.map(id => joints[id].join(",")).join(" ")}" stroke="${shade}" stroke-width="${width}"/>`;
      }
      const torso = ["shoulder_l", "shoulder_r", "hip_r", "hip_l"].map(id => joints[id].join(",")).join(" ");
      return [item.id, `<svg class="suggestion-preview" viewBox="0 0 60 50" aria-hidden="true">
        <g fill="none" stroke-linecap="round" stroke-linejoin="round">
          ${line(["shoulder_r", "elbow_r", "wrist_r"], "#8d8d8d", 2.8)}
          ${line(["hip_r", "knee_r", "ankle_r"], "#8d8d8d", 3.5)}
          <polygon points="${torso}" fill="#b2b2b2" stroke="#b2b2b2" stroke-width="2"/>
          ${line(["shoulder_l", "elbow_l", "wrist_l"], "#cfcfcf", 2.8)}
          ${line(["hip_l", "knee_l", "ankle_l"], "#cfcfcf", 3.5)}
        </g><circle cx="${headX}" cy="${headY}" r="3" fill="#d6d6d6"/>
      </svg>`];
    }));
  }

  const posePreviews = renderPosePreviews();

  function renderSuggestions() {
    const baseList = state.selectedCategory
      ? POSE_SUGGESTIONS.filter(item => item.category === state.selectedCategory)
      : POSE_SUGGESTIONS;

    suggestionFilterTextEl.textContent = state.selectedCategory || "Todas";

    const ranked = baseList
      .map(item => ({ ...item, score: similarityScore(state.pose, item.pose) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);

    suggestionsListEl.innerHTML = "";
    ranked.forEach(item => {
      const row = document.createElement("button");
      row.type = "button";
      row.setAttribute("aria-pressed", String(JOINTS.every(({id}) => ["p","r","y"].every(axis => state.pose[id][axis] === item.pose[id][axis]))));
      row.className = "suggestion-item";
      row.dataset.poseId = item.id;
      row.innerHTML = `
        ${posePreviews.get(item.id)}
        <span class="suggestion-copy">
          <span class="suggestion-name">${item.name}</span>
          <span class="suggestion-meta">${item.score}% de afinidad</span>
        </span>
        <svg class="icon suggestion-action" aria-hidden="true"><use href="#icon-chevron"/></svg>
      `;
      suggestionsListEl.appendChild(row);
    });
  }

  suggestionsListEl.addEventListener("click", event => {
    const id = event.target.closest("button[data-pose-id]")?.dataset.poseId;
    const item = POSE_SUGGESTIONS.find(pose => pose.id === id);
    if (!item) return;
    applyPoseToMannequin(item.pose);
    suggestionsListEl.querySelector(`[data-pose-id="${id}"]`)?.focus();
  }, { signal });

  const categoryButtonsEl = document.getElementById("categoryButtons");
  CATEGORIES.forEach(cat => {
    const btn = document.createElement("button");
    btn.textContent = cat;
    btn.setAttribute("aria-pressed", "false");
    btn.addEventListener("click", () => {
      if (state.selectedCategory === cat) {
        state.selectedCategory = null;
      } else {
        state.selectedCategory = cat;
        const matchingPose = POSE_SUGGESTIONS.find(p => p.category === cat);
        if (matchingPose) {
          applyPoseToMannequin(matchingPose.pose);
        }
      }
      categoryButtonsEl.querySelectorAll("button").forEach(button => {
        button.setAttribute("aria-pressed", String(button.textContent === state.selectedCategory));
      });
      renderSuggestions();
    }, { signal });
    categoryButtonsEl.appendChild(btn);
  });

  tools=initEditorTools({state,history,refresh:updateUI,signal});
  document.getElementById("undoBtn").addEventListener("click",()=>history.undo(),{signal});
  document.getElementById("redoBtn").addEventListener("click",()=>history.redo(),{signal});
  document.getElementById("resetJointBtn").addEventListener("click",()=>{
    if(state.locked[state.selected])return;
    history.edit(()=>{state.pose[state.selected]={p:0,r:0,y:0};});
  },{signal});
  document.getElementById("displayMode").addEventListener("change",event=>{rig.setMode(event.target.value);invalidate();},{signal});
  window.addEventListener("keydown",event=>{
    if(document.body.dataset.space!=="editor" || !(event.ctrlKey || event.metaKey) || event.altKey
       || event.target.closest("input,textarea,select,[contenteditable=true]"))return;
    const key=event.key.toLowerCase();
    if(key==="z" || key==="y"){
      event.preventDefault();
      if(key==="y" || event.shiftKey)history.redo();else history.undo();
    }
  },{signal});
  renderSuggestions();
  return { updateUI, renderSuggestions };
}
