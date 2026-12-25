const DB_NAME = 'cash-diary-counter-v2';
const DB_VERSION = 1;
const DEFAULT_CATEGORIES = [
  { id: 'airtel', name: 'Airtel', icon: '🔴' },
  { id: 'vodafone', name: 'Vodafone', icon: '🟣' },
  { id: 'jio', name: 'Jio', icon: '🔵' },
  { id: 'aeps', name: 'AEPS', icon: '🏦' },
  { id: 'upi', name: 'UPI', icon: '📱' }
];
let dbPromise;
const req = request => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error('ডেটাবেসে সমস্যা হয়েছে।'));
});
const done = tx => new Promise((resolve, reject) => {
  tx.oncomplete = resolve;
  tx.onabort = tx.onerror = () => reject(tx.error || new Error('ডেটা সংরক্ষণ করা যায়নি।'));
});
export function openDatabase() {
  if (!('indexedDB' in window)) return Promise.reject(new Error('এই ডিভাইসে Offline Database পাওয়া যাচ্ছে না।'));
  if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('days')) db.createObjectStore('days', { keyPath: 'date' });
      if (!db.objectStoreNames.contains('categories')) db.createObjectStore('categories', { keyPath: 'id' });
    };
    request.onsuccess = async () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); dbPromise = null; };
      try {
        const tx = db.transaction('categories', 'readwrite');
        const store = tx.objectStore('categories');
        for (const item of DEFAULT_CATEGORIES) {
          const existing = await req(store.get(item.id));
          if (!existing) store.add({ ...item, active: true, createdAt: new Date().toISOString() });
        }
        await done(tx);
        resolve(db);
      } catch (error) { db.close(); dbPromise = null; reject(error); }
    };
    request.onerror = () => { dbPromise = null; reject(request.error); };
  });
  return dbPromise;
}
export async function getDay(date) {
  const db = await openDatabase(); const tx = db.transaction('days', 'readonly');
  const item = await req(tx.objectStore('days').get(date)); await done(tx);
  return item || { date, notes: {}, coins: {}, diary: {}, expenses: [], updatedAt: null };
}
export async function saveDay(day) {
  const db = await openDatabase(); const tx = db.transaction('days', 'readwrite');
  const clean = { ...day, updatedAt: new Date().toISOString() };
  tx.objectStore('days').put(clean); await done(tx); return clean;
}
export async function getAllDays() {
  const db = await openDatabase(); const tx = db.transaction('days', 'readonly');
  const items = await req(tx.objectStore('days').getAll()); await done(tx);
  return items.sort((a, b) => b.date.localeCompare(a.date));
}
export async function getCategories() {
  const db = await openDatabase(); const tx = db.transaction('categories', 'readonly');
  const items = await req(tx.objectStore('categories').getAll()); await done(tx);
  return items.filter(x => x.active !== false).sort((a,b) => a.createdAt.localeCompare(b.createdAt));
}
export async function addCategory(name, icon = '📒') {
  const clean = String(name || '').trim();
  if (!clean || clean.length > 30) throw new Error('ক্যাটাগরির নাম ১ থেকে ৩০ অক্ষরের মধ্যে লিখুন।');
  const list = await getCategories();
  if (list.some(x => x.name.toLocaleLowerCase() === clean.toLocaleLowerCase())) throw new Error('এই ক্যাটাগরি আগে থেকেই আছে।');
  const item = { id: `custom-${Date.now()}-${Math.random().toString(36).slice(2,7)}`, name: clean, icon, active: true, createdAt: new Date().toISOString() };
  const db = await openDatabase(); const tx = db.transaction('categories', 'readwrite');
  tx.objectStore('categories').add(item); await done(tx); return item;
}
export async function exportAllData() {
  return { app: 'Cash Diary Counter', version: 2, exportedAt: new Date().toISOString(), days: await getAllDays(), categories: await getCategories() };
}
