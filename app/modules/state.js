export const JOINTS = [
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

export const CATEGORIES = [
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

export const emptyPose = () => Object.fromEntries(JOINTS.map(j => [j.id, { p: 0, r: 0, y: 0 }]));

export const PRESETS = {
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

export const POSE_SUGGESTIONS = [
  {
    id: "fight-guard",
    name: "Guardia de pelea",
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
    name: "Golpe recto",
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
    name: "Sentado estable",
    category: "Sentado",
    pose: PRESETS.sitting
  },
  {
    id: "stand-base",
    name: "De pie, pose neutra",
    category: "De pie",
    pose: PRESETS.standing
  },
  {
    id: "lie-base",
    name: "Acostado en reposo",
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
    name: "Agachado",
    category: "Agachado",
    pose: PRESETS.crouch
  },
  {
    id: "run-stride",
    name: "Zancada al correr",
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
    name: "Paso al caminar",
    category: "Caminando",
    pose: PRESETS.lunge
  },
  {
    id: "jump-reach",
    name: "Impulso de salto",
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
    name: "Brazos arriba",
    category: "Acción",
    pose: PRESETS.arms_up
  },
  {
    id: "dance-twist",
    name: "Pose de baile",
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

export function createState() {
  return {
    mode: "pose",
    query: null,
    selectedResult: null,
    pose: emptyPose(),
    locked: Object.fromEntries(JOINTS.map(j => [j.id, false])),
    selected: "neck",
    hovered: null,
    selectedCategory: null
  };
}
