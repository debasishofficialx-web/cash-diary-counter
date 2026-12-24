const DB_NAME = 'cash-diary-counter';
const DB_VERSION = 1;

const DEFAULT_ACCOUNTS = [
  { id: 'cash', name: 'Cash', type: 'cash', openingBalance: 0 },
  { id: 'upi', name: 'UPI', type: 'upi', openingBalance: 0 },
  { id: 'airtel', name: 'Airtel', type: 'digital', openingBalance: 0 },
  { id: 'jio', name: 'Jio', type: 'digital', openingBalance: 0 },
  { id: 'vodafone', name: 'Vodafone', type: 'digital', openingBalance: 0 }
];

let databasePromise;

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(
      transaction.error || new Error('Database transaction aborted.')
    );
    transaction.onerror = () => reject(transaction.error);
  });
}

export function openDatabase() {
  if (!('indexedDB' in window)) {
    return Promise.reject(
      new Error('এই ডিভাইসে Offline Database সমর্থিত নয়।')
    );
  }

  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains('accounts')) {
          const accounts = db.createObjectStore('accounts', {
            keyPath: 'id'
          });
          accounts.createIndex('name', 'name', { unique: false });
        }

        if (!db.objectStoreNames.contains('transactions')) {
          const transactions = db.createObjectStore('transactions', {
            keyPath: 'id'
          });
          transactions.createIndex('date', 'date', { unique: false });
          transactions.createIndex('accountId', 'accountId', {
            unique: false
          });
        }

        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
      };

      request.onsuccess = async () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          databasePromise = null;
        };

        try {
          await seedDefaultAccounts(db);
          resolve(db);
        } catch (error) {
          databasePromise = null;
          reject(error);
        }
      };

      request.onerror = () => {
        databasePromise = null;
        reject(request.error);
      };

      request.onblocked = () => {
        reject(new Error('Database আপডেট আটকে আছে। অন্য খোলা ট্যাব বন্ধ করুন।'));
      };
    });
  }

  return databasePromise;
}

async function seedDefaultAccounts(db) {
  const tx = db.transaction('accounts', 'readwrite');
  const store = tx.objectStore('accounts');

  for (const account of DEFAULT_ACCOUNTS) {
    const existing = await requestResult(store.get(account.id));
    if (!existing) {
      store.add({
        ...account,
        balancePaise: 0,
        isActive: true,
        createdAt: new Date().toISOString()
      });
    }
  }

  await transactionDone(tx);
}

function toPaise(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('সঠিক টাকার পরিমাণ লিখুন।');
  }
  return Math.round((value + Number.EPSILON) * 100);
}

function makeId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `tx-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function getAccounts() {
  const db = await openDatabase();
  const tx = db.transaction('accounts', 'readonly');
  const result = await requestResult(
    tx.objectStore('accounts').getAll()
  );
  await transactionDone(tx);

  return result
    .filter(account => account.isActive)
    .sort((a, b) => {
      const order = ['cash', 'upi', 'airtel', 'jio', 'vodafone'];
      return order.indexOf(a.id) - order.indexOf(b.id);
    });
}

export async function getAccount(accountId) {
  const db = await openDatabase();
  const tx = db.transaction('accounts', 'readonly');
  const account = await requestResult(
    tx.objectStore('accounts').get(accountId)
  );
  await transactionDone(tx);
  return account || null;
}

export async function getGrandTotalPaise() {
  const accounts = await getAccounts();
  return accounts.reduce(
    (total, account) => total + (account.balancePaise || 0),
    0
  );
}

export async function getTransactions({ accountId, limit } = {}) {
  const db = await openDatabase();
  const tx = db.transaction('transactions', 'readonly');
  const store = tx.objectStore('transactions');

  let records;
  if (accountId) {
    records = await requestResult(
      store.index('accountId').getAll(accountId)
    );
  } else {
    records = await requestResult(store.getAll());
  }

  await transactionDone(tx);

  records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return Number.isInteger(limit) && limit > 0
    ? records.slice(0, limit)
    : records;
}

/**
 * Adds money to or removes money from one account.
 * amount is expressed in rupees.
 * type must be "in" or "out".
 * The account balance and history record are saved atomically.
 */
export async function addMovement({
  accountId,
  type,
  amount,
  description = '',
  date = new Date().toISOString()
}) {
  if (!['in', 'out'].includes(type)) {
    throw new Error('লেনদেনের ধরন সঠিক নয়।');
  }

  const amountPaise = toPaise(amount);
  const db = await openDatabase();
  const tx = db.transaction(
    ['accounts', 'transactions'],
    'readwrite'
  );

  const accounts = tx.objectStore('accounts');
  const history = tx.objectStore('transactions');
  const account = await requestResult(accounts.get(accountId));

  if (!account || !account.isActive) {
    tx.abort();
    throw new Error('নির্বাচিত মাধ্যম পাওয়া যায়নি।');
  }

  const currentBalance = account.balancePaise || 0;

  if (type === 'out' && amountPaise > currentBalance) {
    tx.abort();
    throw new Error('এই মাধ্যমে পর্যাপ্ত ব্যালেন্স নেই।');
  }

  const nextBalance = type === 'in'
    ? currentBalance + amountPaise
    : currentBalance - amountPaise;

  account.balancePaise = nextBalance;
  account.updatedAt = new Date().toISOString();

  accounts.put(account);
  history.add({
    id: makeId(),
    accountId,
    accountName: account.name,
    type,
    amountPaise,
    balanceAfterPaise: nextBalance,
    description: String(description).trim(),
    date,
    createdAt: new Date().toISOString()
  });

  await transactionDone(tx);
  return { account, balancePaise: nextBalance };
}

/**
 * Adds multiple incoming amounts to their respective accounts.
 * Each amount is expressed in rupees. Existing balances are increased,
 * never replaced. All balances and history entries save atomically.
 */
export async function addBatchMovements({
  movements,
  description = '',
  date = new Date().toISOString()
}) {
  if (!Array.isArray(movements) || movements.length === 0) {
    throw new Error('অন্তত একটি মাধ্যমের টাকার পরিমাণ লিখুন।');
  }

  const prepared = movements.map(item => ({
    accountId: String(item?.accountId || '').trim(),
    amountPaise: toPaise(item?.amount)
  }));

  const accountIds = prepared.map(item => item.accountId);
  if (accountIds.some(id => !id) || new Set(accountIds).size !== accountIds.length) {
    throw new Error('মাধ্যম সঠিক নয় অথবা একই মাধ্যম একাধিকবার দেওয়া হয়েছে।');
  }

  const db = await openDatabase();
  const tx = db.transaction(
    ['accounts', 'transactions'],
    'readwrite'
  );

  const accounts = tx.objectStore('accounts');
  const history = tx.objectStore('transactions');
  const updatedAccounts = [];

  for (const item of prepared) {
    const account = await requestResult(accounts.get(item.accountId));

    if (!account || !account.isActive) {
      tx.abort();
      throw new Error('নির্বাচিত মাধ্যম পাওয়া যায়নি।');
    }

    const nextBalance = (account.balancePaise || 0) + item.amountPaise;
    account.balancePaise = nextBalance;
    account.updatedAt = new Date().toISOString();

    accounts.put(account);
    history.add({
      id: makeId(),
      accountId: account.id,
      accountName: account.name,
      type: 'in',
      amountPaise: item.amountPaise,
      balanceAfterPaise: nextBalance,
      description: String(description).trim(),
      date,
      createdAt: new Date().toISOString(),
      source: 'diary-calculator'
    });

    updatedAccounts.push(account);
  }

  await transactionDone(tx);
  return { savedCount: updatedAccounts.length, accounts: updatedAccounts };
}

/**
 * Reconciles a counted Cash total with the saved Cash balance.
 * Only the difference is recorded, preventing the full counted
 * amount from being added twice.
 */
export async function reconcileCashCount(countedAmount, description = 'Cash count adjustment') {
  const countedPaise = Number(countedAmount);
  if (!Number.isSafeInteger(countedPaise) || countedPaise < 0) {
    throw new Error('গোনা টাকার পরিমাণ সঠিক নয়।');
  }

  const db = await openDatabase();
  const tx = db.transaction(
    ['accounts', 'transactions'],
    'readwrite'
  );

  const accounts = tx.objectStore('accounts');
  const history = tx.objectStore('transactions');
  const account = await requestResult(accounts.get('cash'));

  if (!account) {
    tx.abort();
    throw new Error('Cash account পাওয়া যায়নি।');
  }

  const current = account.balancePaise || 0;
  const difference = countedPaise - current;

  if (difference === 0) {
    await transactionDone(tx);
    return { changed: false, balancePaise: current };
  }

  account.balancePaise = countedPaise;
  account.updatedAt = new Date().toISOString();
  accounts.put(account);

  history.add({
    id: makeId(),
    accountId: 'cash',
    accountName: account.name,
    type: difference > 0 ? 'in' : 'out',
    amountPaise: Math.abs(difference),
    balanceAfterPaise: countedPaise,
    description: String(description).trim(),
    date: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    source: 'cash-counter-adjustment'
  });

  await transactionDone(tx);
  return { changed: true, balancePaise: countedPaise };
}

export async function addAccount({ id, name, openingBalance = 0 }) {
  const cleanName = String(name || '').trim();
  if (!cleanName) throw new Error('মাধ্যমের নাম লিখুন।');

  const balancePaise = openingBalance === 0
    ? 0
    : toPaise(openingBalance);

  const db = await openDatabase();
  const tx = db.transaction('accounts', 'readwrite');
  const store = tx.objectStore('accounts');

  const accountId = id || `custom-${makeId()}`;
  const existing = await requestResult(store.get(accountId));

  if (existing) {
    tx.abort();
    throw new Error('এই মাধ্যমটি আগে থেকেই আছে।');
  }

  store.add({
    id: accountId,
    name: cleanName,
    type: 'custom',
    balancePaise,
    isActive: true,
    createdAt: new Date().toISOString()
  });

  await transactionDone(tx);
  return accountId;
}
