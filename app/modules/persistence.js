import { JOINTS } from "./state.js";

const ids = JOINTS.map(joint => joint.id);
function keys(value, expected) {
  return value && typeof value === "object" && !Array.isArray(value)
    && JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...expected].sort());
}

export function decodePose(text) {
  if (typeof text !== "string" || text.length > 65536) throw new Error("El archivo supera el tamaño permitido.");
  let data;
  try { data = JSON.parse(text); }
  catch { throw new Error("El archivo no contiene JSON válido."); }
  if (!keys(data, ["schemaVersion", "rigVersion", "name", "rotations", "locked"])
      || data.schemaVersion !== 1 || data.rigVersion !== "posefinder-1"
      || typeof data.name !== "string" || !data.name.trim() || data.name.length > 80
      || !keys(data.rotations, ids) || !keys(data.locked, ids)) {
    throw new Error("Estructura o versión de pose no compatible.");
  }
  for (const id of ids) {
    const angles = data.rotations[id];
    if (!keys(angles, ["p", "r", "y"]) || typeof data.locked[id] !== "boolean"
        || !Object.values(angles).every(value => typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 175)) {
      throw new Error("Articulaciones, ángulos o bloqueos inválidos.");
    }
  }
  return data;
}

export function encodePose(state, name) {
  return decodePose(JSON.stringify({
    schemaVersion: 1, rigVersion: "posefinder-1", name,
    rotations: state.pose, locked: state.locked
  }));
}
