export const API_URL = window.POSEFINDER_API || "";
export const RESULTS_TOP = 12;

export async function requestJSON(path, options) {
  const response = await fetch(`${API_URL}${path}`, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Error ${response.status}`);
  return data;
}

export function resultError(error) {
  return error instanceof TypeError ? "Comprueba la conexión con el servidor local." : error.message;
}
