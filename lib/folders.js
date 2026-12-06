// Folders: names live in chrome.storage.local so a folder can exist before it holds any chat.
// Folders used by saved chats are always included too.
const KEY = 'archivFolders';
// "/" is kept so folders can be nested (Dev/Bugs)
const clean = (n) => String(n || '').replace(/[\\:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s*\/\s*/g, '/').replace(/\/{2,}/g, '/').replace(/^\/+|\/+$/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);

export async function storedFolders() {
  try { const r = await chrome.storage.local.get(KEY); return Array.isArray(r[KEY]) ? r[KEY].filter((x) => typeof x === 'string') : []; } catch { return []; }
}
/** All folder names (stored + used by chats), sorted, no duplicates. */
export async function allFolders(chats = []) {
  const set = new Set(await storedFolders());
  for (const c of chats) if (c && c.folder) set.add(c.folder);
  return [...set].sort((a, b) => a.localeCompare(b));
}
/** Create a folder. Returns its cleaned name, or '' when the name is empty. */
export async function addFolder(name) {
  const n = clean(name); if (!n) return '';
  const cur = await storedFolders();
  if (!cur.some((x) => x.toLowerCase() === n.toLowerCase())) { cur.push(n); await chrome.storage.local.set({ [KEY]: cur }); }
  return (cur.find((x) => x.toLowerCase() === n.toLowerCase()) || n);
}
export async function removeFolder(name) {
  const cur = await storedFolders();
  await chrome.storage.local.set({ [KEY]: cur.filter((x) => x !== name) });
}
export const cleanFolderName = clean;
