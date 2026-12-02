// Solo la identidad vigente puede aplicar resultados o efectos sobre la interfaz.
export function createQueries(state, signal, onCancel) {
  function isCurrent(query) {
    return !signal.aborted && state.query === query && !query.controller.signal.aborted;
  }

  function cancel(message = "Consulta cancelada en el cliente. El servidor puede seguir procesándola.") {
    const query = state.query;
    if (!query) return;
    query.controller.abort();
    state.query = null;
    state.selectedResult = null;
    onCancel(message);
  }

  function begin(snapshot) {
    state.query?.controller.abort();
    const query = {
      id: crypto.randomUUID(),
      snapshot: freeze(snapshot),
      controller: new AbortController(),
      status: "loading",
      response: null
    };
    state.query = query;
    state.selectedResult = null;
    return query;
  }

  signal.addEventListener("abort", () => state.query?.controller.abort(), { once: true });
  return { begin, cancel, isCurrent };
}

function freeze(value) {
  if (!value || typeof value !== "object" || value instanceof Blob || Object.isFrozen(value)) return value;
  Object.values(value).forEach(freeze);
  return Object.freeze(value);
}
