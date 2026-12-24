const DB_NAME = 'cash-diary-daily-ledger';
const DB_VERSION = 1;

let databasePromise;

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || new Error('সংরক্ষণ করা যায়নি।'));
    tx.onerror = () => reject(tx.error || new Error('ডেটাবেসে সমস্যা হয়েছে।'));
  });
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() ||
    `item-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function toPaise(value, allowZero = true) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || (!allowZero && amount === 0)) {
    throw new Error('সঠিক টাকার পরিমাণ লিখুন।');
  }
  return Math.round((amount + Number.EPSILON) * 100);
}

export function openLedger() {
  if (!('indexedDB' in window)) {
    return Promise.reject(new Error('Offline হিসাব সংরক্ষণ সমর্থিত নয়।'));
  }

  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains('categories')) {
          const store = db.createObjectStore('categories', { keyPath: 'id' });
          store.createIndex('name', 'name', { unique: true });
        }

        if (!db.objectStoreNames.contains('dailyRecords')) {
          const store = db.createObjectStore('dailyRecords', { keyPath: 'date' });
          store.createIndex('savedAt', 'savedAt', { unique: false });
        }
      };

      request.onsuccess = async () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          databasePromise = null;
        };

        try {
          await seedCategories(db);
          resolve(db);
        } catch (error) {
          databasePromise = null;
          db.close();
          reject(error);
        }
      };

      request.onerror = () => {
        databasePromise = null;
        reject(request.error);
      };
    });
  }

  return databasePromise;
}

async function seedCategories(db) {
  const tx = db.transaction('categories', 'readwrite');
  const done = transactionDone(tx);
  const store = tx.objectStore('categories');

  const defaults = [
    { id: 'airtel', name: 'Airtel', icon: '🔴' },
    { id: 'vodafone', name: 'Vodafone', icon: '🟣' },
    { id: 'jio', name: 'Jio', icon: '🔵' },
    { id: 'aeps', name: 'AEPS', icon: '🏦' },
    { id: 'upi', name: 'UPI', icon: '📱' }
  ];

  const request = store.getAll();
  request.onsuccess = () => {
    const ids = new Set(request.result.map(item => item.id));

    for (const item of defaults) {
      if (!ids.has(item.id)) {
        store.add({
          ...item,
          createdAt: new Date().toISOString(),
          isActive: true
        });
      }
    }
  };

  await done;
}

export async function getDiaryCategories() {
  const db = await openLedger();
  const tx = db.transaction('categories', 'readonly');
  const done = transactionDone(tx);
  const items = await requestResult(tx.objectStore('categories').getAll());
  await done;

  return items
    .filter(item => item.isActive !== false)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function addDiaryCategory(name) {
  const cleanName = String(name || '').trim();

  if (!cleanName) throw new Error('ক্যাটাগরির নাম লিখুন।');
  if (cleanName.length > 30) throw new Error('নাম ৩০ অক্ষরের মধ্যে রাখুন।');

  const db = await openLedger();
  const tx = db.transaction('categories', 'readwrite');
  const done = transactionDone(tx);
  const store = tx.objectStore('categories');
  const id = `custom-${makeId()}`;
  let duplicate = false;

  const request = store.getAll();
  request.onsuccess = () => {
    duplicate = request.result.some(item =>
      item.name.toLocaleLowerCase() === cleanName.toLocaleLowerCase()
    );

    if (!duplicate) {
      store.add({
        id,
        name: cleanName,
        icon: '📒',
        createdAt: new Date().toISOString(),
        isActive: true
      });
    }
  };

  await done;

  if (duplicate) {
    throw new Error('এই ক্যাটাগরিটি আগে থেকেই আছে।');
  }

  return id;
}

export async function getDailyRecord(date) {
  const db = await openLedger();
  const tx = db.transaction('dailyRecords', 'readonly');
  const done = transactionDone(tx);
  const record = await requestResult(tx.objectStore('dailyRecords').get(date));
  await done;
  return record || null;
}

export async function getDailyRecords() {
  const db = await openLedger();
  const tx = db.transaction('dailyRecords', 'readonly');
  const done = transactionDone(tx);
  const records = await requestResult(tx.objectStore('dailyRecords').getAll());
  await done;

  return records.sort((a, b) => b.date.localeCompare(a.date));
}

export async function saveDailyRecord({
  date,
  notes,
  coins,
  diaryBalances,
  expenses
}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) {
    throw new Error('তারিখ সঠিক নয়।');
  }

  const notesPaise = toPaise(notes);
  const coinsPaise = toPaise(coins);

  const cleanBalances = (Array.isArray(diaryBalances) ? diaryBalances : [])
    .map(item => ({
      categoryId: String(item.categoryId || ''),
      categoryName: String(item.categoryName || '').trim(),
      amountPaise: toPaise(item.amount)
    }))
    .filter(item => item.categoryId && item.categoryName);

  const cleanExpenses = (Array.isArray(expenses) ? expenses : [])
    .map(item => ({
      id: item.id || makeId(),
      description: String(item.description || '').trim(),
      amountPaise: toPaise(item.amount, false)
    }));

  if (cleanExpenses.some(item => !item.description)) {
    throw new Error('প্রতিটি খরচের বিবরণ লিখুন।');
  }

  const diaryTotalPaise = cleanBalances.reduce(
    (sum, item) => sum + item.amountPaise, 0
  );

  const cashTotalPaise = notesPaise + coinsPaise;
  const grossPaise = cashTotalPaise + diaryTotalPaise;

  const expenseTotalPaise = cleanExpenses.reduce(
    (sum, item) => sum + item.amountPaise, 0
  );

  if (expenseTotalPaise > grossPaise) {
    throw new Error('খরচের মোট টাকা দিনের মোট টাকার চেয়ে বেশি হতে পারবে না।');
  }

  const record = {
    date,
    notesPaise,
    coinsPaise,
    cashTotalPaise,
    diaryBalances: cleanBalances,
    diaryTotalPaise,
    grossPaise,
    expenses: cleanExpenses,
    expenseTotalPaise,
    remainingPaise: grossPaise - expenseTotalPaise,
    savedAt: new Date().toISOString()
  };

  const db = await openLedger();
  const tx = db.transaction('dailyRecords', 'readwrite');
  const done = transactionDone(tx);

  tx.objectStore('dailyRecords').put(record);
  await done;

  return record;
}

export function formatLedgerMoney(paise) {
  return '₹' + (Number(paise || 0) / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}
