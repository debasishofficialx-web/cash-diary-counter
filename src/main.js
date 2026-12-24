import './style.css';
import { openDatabase, getAccounts, getGrandTotalPaise, getAccount, addAccount } from './database.js';
import { renderCashCounter } from './cash-counter.js';
import { renderDiaryCalculator } from './diary-calculator.js';
import {
  getDiaryCategories,
  addDiaryCategory,
  getDailyRecord,
  getDailyRecords,
  saveDailyRecord,
  formatLedgerMoney
} from './daily-ledger.js';

const $ = (id) => document.getElementById(id);
let currentPage = 'home';
let expenseRows = [];

const money = (paise) => '₹' + (Number(paise || 0) / 100).toLocaleString('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

const todayISO = () => {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

function renderHomeShell() {
  $('app').innerHTML = `
    <header class="topbar">
      <div class="topbar-row"><div class="brand">💰 Cash Diary Counter</div>
        <button class="header-icon" onclick="navigate('settings')" aria-label="Settings">⚙</button>
      </div><div class="date-text" id="todayDate"></div>
    </header>
    <main class="container">
      <section class="total-card"><div class="eyebrow">বর্তমান মোট টাকা (Grand Total)</div>
        <div class="total-amount" id="grandTotal">${money(0)}</div>
        <div class="total-note">Cash + সব Diary মাধ্যমের বর্তমান ব্যালেন্স</div>
      </section>
      <h3 class="section-heading">আমার টাকার হিসাব</h3>
      <section class="balance-grid" id="balanceGrid"><div class="balance-card"><div class="balance-name">হিসাব লোড হচ্ছে...</div></div></section>
      <h3 class="section-heading">প্রধান মেনু</h3>
      <section class="action-grid">
        <button class="action-card" onclick="navigate('cash')"><div class="action-icon">💵</div><div class="action-title">Cash Counter</div><div class="action-subtitle">Note + Coin</div></button>
        <button class="action-card" onclick="navigate('diary')"><div class="action-icon">📒</div><div class="action-title">Diary Calculator</div><div class="action-subtitle">Airtel, Vodafone, Jio, AEPS, UPI</div></button>
        <button class="action-card" onclick="navigate('daily')"><div class="action-icon">🧮</div><div class="action-title">দৈনিক হিসাব</div><div class="action-subtitle">মোট টাকা, খরচ ও অবশিষ্ট</div></button>
        <button class="action-card" onclick="navigate('ledger-history')"><div class="action-icon">🗓️</div><div class="action-title">হিসাবের ইতিহাস</div><div class="action-subtitle">দিন অনুযায়ী সংরক্ষিত হিসাব</div></button>
        <button class="action-card" onclick="navigate('settings')"><div class="action-icon">⚙️</div><div class="action-title">সেটিংস</div><div class="action-subtitle">অ্যাপের সেটিংস</div></button>
      </section>
    </main>
    <nav class="bottom-nav">
      <button class="nav-btn active" onclick="navigate('home')"><span class="nav-icon">⌂</span>হোম</button>
      <button class="nav-btn" onclick="navigate('cash')"><span class="nav-icon">💵</span>Cash</button>
      <button class="nav-btn" onclick="navigate('diary')"><span class="nav-icon">📒</span>Diary</button>
      <button class="nav-btn" onclick="navigate('ledger-history')"><span class="nav-icon">🕘</span>ইতিহাস</button>
      <button class="nav-btn" onclick="navigate('settings')"><span class="nav-icon">⚙</span>সেটিং</button>
    </nav>`;
  $('todayDate').textContent = new Date().toLocaleDateString('bn-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

async function refreshHomeBalances() {
  const [accounts, totalPaise] = await Promise.all([getAccounts(), getGrandTotalPaise()]);
  if (!$('grandTotal') || !$('balanceGrid')) return;
  $('grandTotal').textContent = money(totalPaise);
  const icons = { cash: '💵', upi: '📱', airtel: '🔴', jio: '🔵', vodafone: '🟣', aeps: '🏦' };
  $('balanceGrid').innerHTML = accounts.map(account => `
    <div class="balance-card"><div class="balance-icon">${icons[account.id] || '💳'}</div>
      <div class="balance-name">${escapeHtml(account.name)}</div><div class="balance-value">${money(account.balancePaise)}</div>
    </div>`).join('');
}

function pageShell(title, subtitle, content) {
  $('app').innerHTML = `<header class="topbar"><div class="topbar-row"><div class="brand">${escapeHtml(title)}</div>
    <button class="header-icon" onclick="navigate('home')" aria-label="Home">⌂</button></div></header>
    <main class="container"><p class="page-subtitle">${escapeHtml(subtitle || '')}</p>${content}
    <button class="primary-btn" style="margin-top:10px" onclick="navigate('home')">← হোমে ফিরে যান</button></main>`;
}

function updateDailyPreview() {
  const cash = Math.max(0, Number($('dailyNotes')?.value || 0));
  const diary = [...document.querySelectorAll('[data-diary-balance]')].reduce((sum, input) => sum + Math.max(0, Number(input.value || 0)), 0);
  const expenses = [...document.querySelectorAll('[data-expense-amount]')].reduce((sum, input) => sum + Math.max(0, Number(input.value || 0)), 0);
  const gross = cash + diary;
  $('dailyGross').textContent = formatLedgerMoney(Math.round(gross * 100));
  $('dailyExpenseTotal').textContent = formatLedgerMoney(Math.round(expenses * 100));
  $('dailyRemaining').textContent = formatLedgerMoney(Math.round((gross - expenses) * 100));
}

function renderExpenseRows() {
  const mount = $('expenseRows');
  if (!mount) return;
  mount.innerHTML = expenseRows.map((row, index) => `<div class="panel" style="padding:10px;display:grid;grid-template-columns:1fr 105px 34px;gap:7px;align-items:center">
    <input data-expense-description="${index}" maxlength="80" placeholder="খরচের বিবরণ" value="${escapeHtml(row.description)}" style="min-width:0;padding:10px;border:1px solid var(--border);border-radius:9px;font:inherit">
    <input data-expense-amount="${index}" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="টাকা" value="${escapeHtml(row.amount)}" style="min-width:0;padding:10px;border:1px solid var(--border);border-radius:9px;font:inherit">
    <button type="button" data-remove-expense="${index}" aria-label="খরচ বাদ দিন" style="border:0;background:#fee;color:#b42318;border-radius:8px;padding:8px">×</button>
  </div>`).join('');
  mount.querySelectorAll('input').forEach(input => input.addEventListener('input', () => {
    const i = Number(input.dataset.expenseDescription ?? input.dataset.expenseAmount);
    if (input.dataset.expenseDescription !== undefined) expenseRows[i].description = input.value;
    else expenseRows[i].amount = input.value;
    updateDailyPreview();
  }));
  mount.querySelectorAll('[data-remove-expense]').forEach(button => button.addEventListener('click', () => {
    expenseRows.splice(Number(button.dataset.removeExpense), 1); renderExpenseRows(); updateDailyPreview();
  }));
}

async function getLiveDailySnapshot(categories) {
  // Create only missing Diary accounts. Existing accounts, balances and transactions remain untouched.
  for (const category of categories) {
    const existingAccount = await getAccount(category.id);
    if (!existingAccount) {
      await addAccount({ id: category.id, name: category.name, openingBalance: 0 });
    }
  }

  const accounts = await getAccounts();
  const byId = new Map(accounts.map(account => [account.id, account]));
  const cashPaise = Number(byId.get('cash')?.balancePaise || 0);
  const diaryBalances = categories.map(category => {
    const account = byId.get(category.id);
    return {
      categoryId: category.id,
      categoryName: category.name,
      amount: Number(account?.balancePaise || 0) / 100
    };
  });
  return { cash: cashPaise / 100, diaryBalances };
}

function fillDailySnapshot(snapshot) {
  $('dailyNotes').value = Number(snapshot.cash || 0).toFixed(2);
  document.querySelectorAll('[data-diary-balance]').forEach(input => {
    const item = snapshot.diaryBalances.find(balance => balance.categoryId === input.dataset.diaryBalance);
    input.value = item ? Number(item.amount || 0).toFixed(2) : '0.00';
  });
  updateDailyPreview();
}

async function renderDailyPage() {
  const categories = await getDiaryCategories();
  const date = todayISO();
  const existing = await getDailyRecord(date);
  const liveSnapshot = await getLiveDailySnapshot(categories);
  expenseRows = existing?.expenses?.map(item => ({ description: item.description, amount: (item.amountPaise / 100).toFixed(2) })) || [];
  const oldBalances = new Map((existing?.diaryBalances || []).map(item => [item.categoryId, item.amountPaise / 100]));
  const cashValue = existing ? existing.cashTotalPaise / 100 : liveSnapshot.cash;

  pageShell('দৈনিক হিসাব', 'আজকের Cash Counter + Diary Calculator-এর বর্তমান ব্যালেন্স থেকে হিসাব তৈরি হবে।', `
    <section class="panel">
      <label style="display:block;font-weight:750;margin-bottom:6px">তারিখ</label>
      <input id="dailyDate" type="date" value="${date}" style="width:100%;padding:12px;border:1px solid var(--border);border-radius:10px;font:inherit">
      <p style="font-size:11px;color:var(--muted);margin-top:6px">আগের দিনের হিসাব আলাদা থাকবে। নতুন দিনের হিসাব সেই দিনের বর্তমান ব্যালেন্স থেকে শুরু হবে।</p>
    </section>
    <section class="panel">
      <h3 style="margin-bottom:8px;color:var(--navy)">💵 Cash Counter-এর মোট</h3>
      <div style="font-size:12px;color:var(--muted);margin-bottom:6px">Note + Coin (Cash Counter-এ সংরক্ষিত মোট ব্যালেন্স)</div>
      <input id="dailyNotes" type="number" min="0" step="0.01" value="${cashValue.toFixed(2)}" readonly
        style="width:100%;padding:12px;border:1px solid var(--border);border-radius:10px;font:inherit;background:#f3f6fb;font-weight:800">
      <input id="dailyCoins" type="hidden" value="0">
    </section>
    <section class="panel"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px"><h3 style="color:var(--navy)">📒 Diary Calculator-এর বর্তমান ব্যালেন্স</h3>
      <button id="addCategory" type="button" style="border:0;background:var(--navy);color:white;border-radius:9px;padding:8px 10px">+ ক্যাটাগরি</button></div>
      <div id="dailyCategoryRows">${categories.map(category => {
        const amount = existing
          ? (oldBalances.get(category.id) ?? 0)
          : (liveSnapshot.diaryBalances.find(item => item.categoryId === category.id)?.amount ?? 0);
        return `<label style="display:block;margin-bottom:11px"><span style="display:block;font-size:13px;font-weight:750;margin-bottom:5px">${escapeHtml(category.icon || '📒')} ${escapeHtml(category.name)}</span>
        <input data-diary-balance="${escapeHtml(category.id)}" type="number" min="0" step="0.01" value="${amount.toFixed(2)}" readonly
          style="width:100%;padding:11px;border:1px solid var(--border);border-radius:10px;font:inherit;background:#f3f6fb;font-weight:700"></label>`;
      }).join('')}</div>
      <p style="font-size:11px;color:var(--muted)">এই ব্যালেন্সগুলো Diary Calculator থেকে স্বয়ংক্রিয়ভাবে এসেছে।</p>
    </section>
    <section class="panel"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><h3 style="color:var(--navy)">আজকের খরচ</h3><button id="addExpense" type="button" style="border:0;background:#fee;color:#b42318;border-radius:9px;padding:8px 10px">+ খরচ যোগ</button></div><div id="expenseRows"></div></section>
    <section class="panel" style="background:#101820;color:white;border-color:#101820">
      <div style="display:flex;justify-content:space-between;padding:7px 0"><span>Cash + Diary</span><strong id="dailyGross">₹0.00</strong></div>
      <div style="display:flex;justify-content:space-between;padding:7px 0;color:#ff9999"><span>মোট খরচ</span><strong id="dailyExpenseTotal">₹0.00</strong></div>
      <div style="border-top:1px solid #ffffff40;margin-top:7px;padding-top:13px;display:flex;justify-content:space-between;font-size:18px;color:#9ef0b2"><strong>অবশিষ্ট টাকা</strong><strong id="dailyRemaining">₹0.00</strong></div>
    </section>
    <p id="dailyMessage" role="status" style="font-size:13px;margin:8px 0"></p>
    <button id="saveDaily" class="primary-btn" type="button">✓ আজকের হিসাব সংরক্ষণ করুন</button>`);

  renderExpenseRows();
  $('addExpense').addEventListener('click', () => { expenseRows.push({ description: '', amount: '' }); renderExpenseRows(); });
  $('addCategory').addEventListener('click', async () => {
    const name = prompt('নতুন ক্যাটাগরির নাম লিখুন (যেমন: নতুন Wallet):');
    if (!name) return;
    try { await addDiaryCategory(name); await renderDailyPage(); }
    catch (error) { alert(error.message || 'ক্যাটাগরি যোগ করা যায়নি।'); }
  });

  $('dailyDate').addEventListener('change', async () => {
    const chosen = $('dailyDate').value;
    if (!chosen) return;
    const record = await getDailyRecord(chosen);
    if (record) {
      $('dailyNotes').value = (record.cashTotalPaise / 100).toFixed(2);
      const balances = new Map(record.diaryBalances.map(item => [item.categoryId, item.amountPaise / 100]));
      document.querySelectorAll('[data-diary-balance]').forEach(input => input.value = (balances.get(input.dataset.diaryBalance) ?? 0).toFixed(2));
      expenseRows = record.expenses.map(item => ({ description: item.description, amount: (item.amountPaise / 100).toFixed(2) }));
    } else if (chosen === todayISO()) {
      fillDailySnapshot(liveSnapshot);
      expenseRows = [];
    } else {
      $('dailyNotes').value = '0.00';
      document.querySelectorAll('[data-diary-balance]').forEach(input => input.value = '0.00');
      expenseRows = [];
    }
    renderExpenseRows();
    updateDailyPreview();
  });

  $('saveDaily').addEventListener('click', async () => {
    const message = $('dailyMessage'); const button = $('saveDaily');
    const diaryBalances = [...document.querySelectorAll('[data-diary-balance]')].map(input => ({
      categoryId: input.dataset.diaryBalance,
      categoryName: input.closest('label').querySelector('span').textContent.replace(/^\S+\s*/, '').trim(),
      amount: Number(input.value || 0)
    }));
    const expenses = expenseRows.filter(row => row.description.trim() || row.amount.trim()).map(row => ({ description: row.description, amount: Number(row.amount) }));
    try {
      button.disabled = true; button.textContent = 'সংরক্ষণ হচ্ছে...'; message.textContent = '';
      const record = await saveDailyRecord({
        date: $('dailyDate').value,
        notes: Number($('dailyNotes').value || 0),
        coins: 0,
        diaryBalances,
        expenses
      });
      message.style.color = 'var(--green)';
      message.textContent = `সংরক্ষিত! আজকের মোট ${formatLedgerMoney(record.grossPaise)}, খরচ ${formatLedgerMoney(record.expenseTotalPaise)}, অবশিষ্ট ${formatLedgerMoney(record.remainingPaise)}।`;
    } catch (error) {
      message.style.color = 'var(--red)';
      message.textContent = error.message || 'হিসাব সংরক্ষণ করা যায়নি।';
    } finally {
      button.disabled = false;
      button.textContent = '✓ আজকের হিসাব সংরক্ষণ করুন';
    }
  });
  updateDailyPreview();
}

async function renderLedgerHistory() {
  const records = await getDailyRecords();
  pageShell('হিসাবের ইতিহাস', 'প্রতিদিনের মোট, খরচ ও অবশিষ্ট টাকার রেকর্ড।', records.length ? records.map(record => `
    <section class="panel"><div style="font-weight:850;color:var(--navy);margin-bottom:9px">${new Date(`${record.date}T00:00:00`).toLocaleDateString('bn-IN',{day:'numeric',month:'long',year:'numeric'})}</div>
    <div style="display:flex;justify-content:space-between;padding:4px 0"><span>Cash (Note + Coin)</span><strong>${formatLedgerMoney(record.cashTotalPaise)}</strong></div>
    <div style="display:flex;justify-content:space-between;padding:4px 0"><span>Diary মোট</span><strong>${formatLedgerMoney(record.diaryTotalPaise)}</strong></div>
    <div style="display:flex;justify-content:space-between;padding:4px 0"><span>সর্বমোট</span><strong>${formatLedgerMoney(record.grossPaise)}</strong></div>
    <div style="display:flex;justify-content:space-between;padding:4px 0;color:var(--red)"><span>খরচ</span><strong>− ${formatLedgerMoney(record.expenseTotalPaise)}</strong></div>
    <div style="display:flex;justify-content:space-between;border-top:1px solid var(--border);padding-top:9px;margin-top:5px;color:var(--green)"><strong>অবশিষ্ট</strong><strong>${formatLedgerMoney(record.remainingPaise)}</strong></div>
    <button type="button" data-edit-date="${record.date}" style="margin-top:10px;width:100%;padding:9px;border:1px solid var(--border);border-radius:9px;background:#f3f6fb;color:var(--navy);font-weight:700">এই দিনের হিসাব দেখুন / সম্পাদনা</button></section>`).join('') : '<section class="panel" style="text-align:center;color:var(--muted)">এখনও কোনো দৈনিক হিসাব সংরক্ষণ করা হয়নি।</section>');
  document.querySelectorAll('[data-edit-date]').forEach(button => button.addEventListener('click', () => {
    navigate('daily'); setTimeout(() => { if ($('dailyDate')) { $('dailyDate').value = button.dataset.editDate; $('dailyDate').dispatchEvent(new Event('change')); } }, 100);
  }));
}

async function renderPage(page) {
  currentPage = page;
  if (page === 'home') {
    renderHomeShell();
    try { await refreshHomeBalances(); }
    catch (error) { if ($('balanceGrid')) $('balanceGrid').innerHTML = `<p role="alert">${escapeHtml(error.message || 'হিসাব লোড করা যায়নি।')}</p>`; }
    return;
  }
  if (page === 'cash') {
    pageShell('Cash Counter', 'নোট ও কয়েন আলাদা করে গুনুন।', '<div id="cashCounterMount"></div>');
    try { await renderCashCounter($('cashCounterMount')); }
    catch (error) { $('cashCounterMount').innerHTML = `<section class="panel" role="alert">${escapeHtml(error.message || 'Cash Counter খোলা যায়নি।')}</section>`; }
    return;
  }
  if (page === 'diary') {
    pageShell('Diary Calculator', 'বিভিন্ন মাধ্যমে থাকা টাকার হিসাব।', '<div id="diaryCalculatorMount"></div>');
    try { await renderDiaryCalculator($('diaryCalculatorMount')); }
    catch (error) { $('diaryCalculatorMount').innerHTML = `<section class="panel" role="alert">${escapeHtml(error.message || 'Diary Calculator খোলা যায়নি।')}</section>`; }
    return;
  }
  if (page === 'daily') { try { await renderDailyPage(); } catch (error) { pageShell('দৈনিক হিসাব', error.message, ''); } return; }
  if (page === 'ledger-history') { try { await renderLedgerHistory(); } catch (error) { pageShell('হিসাবের ইতিহাস', error.message, ''); } return; }
  if (page === 'settings') { pageShell('সেটিং', 'অ্যাপের সেটিংস', '<section class="panel">সেটিংসের অংশ পরবর্তী ধাপে তৈরি করা হবে।</section>'); return; }
  pageShell('পৃষ্ঠা', '', '<section class="panel">এই অংশটি পরবর্তী ধাপে তৈরি করা হবে।</section>');
}

window.navigate = (page) => { renderPage(page); };

async function startApp() {
  try { await openDatabase(); await renderPage('home'); }
  catch (error) {
    $('app').innerHTML = `<main class="container"><section class="panel" role="alert"><h2 class="page-title">অ্যাপ চালু করা যায়নি</h2><p class="page-subtitle">${escapeHtml(error.message || 'Database খুলতে সমস্যা হয়েছে।')}</p><button class="primary-btn" onclick="location.reload()">আবার চেষ্টা করুন</button></section></main>`;
  }
}

startApp();
