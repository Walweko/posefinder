export function createProjection(THREE, { canvas, camera }, { root, pivots }, viewMode) {
  let capturedCameras = [];
  const toRad = THREE.MathUtils.degToRad;
  const VIEW_AZIMUTHS = [0, 45, 90, 135, 180, 225, 270, 315];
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
    capturedCameras.push({ world: cam.matrixWorld.toArray(), projection: cam.projectionMatrix.toArray(), width: w, height: h });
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
    capturedCameras = [];
    const w = canvas.clientWidth || 300;
    const h = canvas.clientHeight || 250;
    if (viewMode.value === "match") {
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

  buildQueryPoses.captureViews = () => structuredClone(capturedCameras);
  return buildQueryPoses;
}
