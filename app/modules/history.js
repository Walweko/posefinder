export function createHistory(state, onChange) {
  const past = [], future = [];
  let pending = null;
  const snapshot = () => structuredClone({ pose: state.pose, locked: state.locked });
  const restore = value => {
    state.pose = structuredClone(value.pose);
    state.locked = structuredClone(value.locked);
    onChange();
  };
  function begin() { pending ??= snapshot(); }
  function commit() {
    if (!pending) return;
    if (JSON.stringify(pending) !== JSON.stringify(snapshot())) {
      past.push(pending);
      if (past.length > 50) past.shift();
      future.length = 0;
    }
    pending = null;
    onChange();
  }
  return {
    begin, commit,
    edit(action) { commit(); begin(); action(); commit(); },
    undo() {
      commit();
      if (!past.length) return;
      future.push(snapshot());
      restore(past.pop());
    },
    redo() {
      commit();
      if (!future.length) return;
      past.push(snapshot());
      restore(future.pop());
    },
    get canUndo() { return past.length > 0 || pending !== null; },
    get canRedo() { return future.length > 0; }
  };
}
