import { JOINTS } from "./state.js";
import { createMannequin } from "./mannequin.js";
import { createSkeleton } from "./skeleton.js";

export function createRig(THREE, scene) {
  const root = new THREE.Group();
  root.position.y = 0.94;
  scene.add(root);
  const pivots = {};
  function pivot(id, parent, x, y, z = 0) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    parent.add(group);
    pivots[id] = group;
    return group;
  }
  pivot("neck", root, 0, 0.535);
  for (const side of ["l", "r"]) {
    const sign = side === "l" ? 1 : -1;
    const shoulder = pivot("shoulder_"+side, root, sign*0.235, 0.475);
    const elbow = pivot("elbow_"+side, shoulder, 0, -0.30);
    pivot("wrist_"+side, elbow, 0, -0.27);
    const hip = pivot("hip_"+side, root, sign*0.105, -0.045);
    const knee = pivot("knee_"+side, hip, 0, -0.445);
    pivot("ankle_"+side, knee, 0, -0.425);
  }
  const visual = createMannequin(THREE, root, pivots);
  const skeleton = createSkeleton(THREE, scene, pivots);
  let mode = "mannequin";
  function sync(state) {
    for (const {id} of JOINTS) {
      const {p,r,y} = state.pose[id];
      pivots[id].rotation.set(THREE.MathUtils.degToRad(p), THREE.MathUtils.degToRad(y), THREE.MathUtils.degToRad(r));
    }
    root.updateMatrixWorld(true);
    visual.update(state);
    skeleton.update(state);
  }
  function setMode(value) {
    mode = value;
    visual.meshes.forEach(mesh => { mesh.visible = mode !== "skeleton"; });
    skeleton.group.visible = mode !== "mannequin";
    skeleton.pickables.forEach(node => {node.visible = mode !== "mannequin";});
  }
  setMode(mode);
  return { root, pivots, sync, setMode, skeleton,
    pickables: [...visual.pickables, ...skeleton.pickables],
    materials: [...visual.materials, ...skeleton.materials] };
}
