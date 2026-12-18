/* مكتبة محلية في المتصفح: مجموعات ومحفوظات. مفيش سيرفر ومفيش حساب. */
const KEY = "kashshaf.lib.v1";

const uid = () => "c" + Math.random().toString(36).slice(2, 9);

function blank() {
  return { collections: [{ id: uid(), name: "عام", createdAt: Date.now(), items: [] }] };
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blank();
    const d = JSON.parse(raw);
    if (!d || !Array.isArray(d.collections) || !d.collections.length) return blank();
    return d;
  } catch { return blank(); }
}

export function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}

export function addCollection(state, name) {
  const c = { id: uid(), name: name.trim() || "مجموعة", createdAt: Date.now(), items: [] };
  state.collections.push(c);
  save(state);
  return c;
}

export function removeCollection(state, id) {
  state.collections = state.collections.filter((c) => c.id !== id);
  if (!state.collections.length) state.collections = blank().collections;
  save(state);
  return state;
}

export function addItem(state, { collectionId, title, question, answerText, sources, mode }) {
  const col = state.collections.find((c) => c.id === collectionId) || state.collections[0];
  const item = {
    id: uid(), title: title || question.slice(0, 80), question,
    answerText, sources: sources.map((s) => ({ ...s })), mode: mode || "demo", createdAt: Date.now()
  };
  col.items.unshift(item);
  save(state);
  return item;
}

export function removeItem(state, collectionId, itemId) {
  const col = state.collections.find((c) => c.id === collectionId);
  if (col) col.items = col.items.filter((i) => i.id !== itemId);
  save(state);
  return state;
}

export function count(state) {
  return state.collections.reduce((n, c) => n + c.items.length, 0);
}

export function allItems(state) {
  return state.collections.flatMap((c) => c.items.map((i) => ({ ...i, collection: c.name })));
}
