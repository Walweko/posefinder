const missing = "No disponible";
const number = (value, digits) => Number.isFinite(value)
  ? value.toLocaleString("es", { minimumFractionDigits: digits, maximumFractionDigits: digits }) : missing;

export function derivedSimilarity(angle) {
  return Math.round(Math.max(0, 1 - angle / 60) * 100);
}

export function comparisonMetrics(snapshot, reference) {
  const similarity = snapshot.mode === "video" ? reference.similitud
    : Number.isFinite(reference.angulo_grados) ? derivedSimilarity(reference.angulo_grados) : null;
  return {
    similarity: Number.isFinite(similarity) ? number(similarity, 0) + "%" : missing,
    angle: Number.isFinite(reference.angulo_grados) ? number(reference.angulo_grados, 2) + "°" : missing,
    coverage: Number.isFinite(reference.cobertura) ? number(reference.cobertura * 100, 0) + "%" : missing,
    distance: number(reference.distancia, 5),
    view: Number.isInteger(reference.vista) ? String(reference.vista + 1) : missing,
    mirror: typeof reference.espejo === "boolean" ? reference.espejo ? "Sí" : "No" : missing,
    time: Number.isFinite(reference.segundos) ? number(reference.segundos, 2) + " s" : missing
  };
}

export function referencePresentation(mode, reference) {
  return mode === "video"
    ? { url: reference.url, reflected: reference.espejo === true }
    : { url: "/api/recorte/" + reference.id + "?espejo=" + (reference.espejo ? "1" : "0"), reflected: false };
}
