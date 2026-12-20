/** «مكتبة الميداليات»: medals saved from the medal designer, kept in this browser (IndexedDB) and offered in the book studio */
export interface MedalLibraryItem {
  id: string;
  nameAr: string;
  thumb?: string;
  glb: ArrayBuffer;
  attachMode: 'cord-dual' | 'cord-top' | 'cover-pin';
  openingType: 'hole' | 'slit';
  created: number;
}

const DB = 'medal-library', STORE = 'items';
export const MEDAL_LIBRARY_EVENT = 'medal-library-changed';

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then((db) => new Promise<T>((res, rej) => {
    const tx = db.transaction(STORE, mode), q = fn(tx.objectStore(STORE));
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
    tx.oncomplete = () => db.close();
  }));
}
export async function listMedals(): Promise<MedalLibraryItem[]> {
  const all = await run<MedalLibraryItem[]>('readonly', (s) => s.getAll() as IDBRequest<MedalLibraryItem[]>);
  return all.sort((a, b) => b.created - a.created);
}
export async function saveMedal(item: MedalLibraryItem): Promise<void> {
  await run('readwrite', (s) => s.put(item));
  window.dispatchEvent(new Event(MEDAL_LIBRARY_EVENT));
}
export async function deleteMedal(id: string): Promise<void> {
  await run('readwrite', (s) => s.delete(id));
  window.dispatchEvent(new Event(MEDAL_LIBRARY_EVENT));
}
