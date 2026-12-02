function freeze(value) {
  if (!value || typeof value !== "object" || value instanceof Blob || Object.isFrozen(value)) return value;
  Object.values(value).forEach(freeze);
  return Object.freeze(value);
}

export function createComparison(selection) {
  if (!selection?.queryId || !selection.snapshot || !selection.reference || !selection.references?.length) {
    throw new Error("La selección no contiene una comparación válida.");
  }
  const data = structuredClone(selection);
  const index = data.references.findIndex(reference => JSON.stringify(reference) === JSON.stringify(data.reference));
  if (index < 0) throw new Error("La referencia no pertenece a esta consulta.");
  return freeze({ ...data, index, reference: data.references[index] });
}

export function selectComparison(comparison, index) {
  if (!Number.isInteger(index) || !comparison.references[index]) throw new Error("Coincidencia no disponible.");
  return Object.freeze({ ...comparison, index, reference: comparison.references[index] });
}

export function winningCamera(comparison) {
  if (comparison.snapshot.mode === "image") return null;
  return comparison.snapshot.cameras?.[comparison.reference.vista] ?? null;
}
export function comparisonViewport(width, height, frameWidth, frameHeight) {
  return {
    width: Math.min(width, height * frameWidth / frameHeight),
    height: Math.min(height, width * frameHeight / frameWidth)
  };
}
