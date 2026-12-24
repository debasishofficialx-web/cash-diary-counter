import './style.css';
import { openDatabase, getAccounts, getGrandTotalPaise } from './database.js';
import { renderCashCounter } from './cash-counter.js';
import { renderDiaryCalculator } from './diary-calculator.js';

const $ = (id) => document.getElementById(id);

let currentPage = 'home';

const money = (paise) =>
  '₹' + (Number(paise || 0) / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

function renderHomeShell() {
  $('app').innerHTML = `
    <header class="topbar">
      <div class="topbar-row">
        <div class="brand">💰 Cash Diary Counter</div>
        <button class="header-icon" onclick="navigate('settings')" aria-label="Settings">⚙</button>
      </div>
      <div class="date-text" id="todayDate"></div>
    </header>

    <main class="container">
      <section class="total-card">
        <div class="eyebrow">মোট টাকা (Grand Total)</div>
        <div class="total-amount" id="grandTotal">${money(0)}</div>
        <div class="total-note">বর্তমান সর্বমোট ব্যালেন্স</div>
      </section>

      <h3 class="section-heading">আমার টাকার হিসাব</h3>
      <section class="balance-grid" id="balanceGrid">
        <div class="balance-card"><div class="balance-name">হিসাব লোড হচ্ছে...</div></div>
      </section>

      <h3 class="section-heading">দ্রুত ব্যবহার</h3>
      <section class="action-grid">
        <button class="action-card" onclick="navigate('cash')">
          <div class="action-icon">💵</div>
          <div class="action-title">Cash Counter</div>
          <div class="action-subtitle">নোট ও কয়েন গোনা</div>
        </button>
        <button class="action-card" onclick="navigate('diary')">
          <div class="action-icon">📒</div>
          <div class="action-title">Diary Calculator</div>
          <div class="action-subtitle">বিভিন্ন মাধ্যমের হিসাব</div>
        </button>
        <button class="action-card" onclick="navigate('movement')">
          <div class="action-icon">↕️</div>
          <div class="action-title">Money In / Out</div>
          <div class="action-subtitle">টাকা যোগ ও বের করা</div>
        </button>
        <button class="action-card" onclick="navigate('history')">
          <div class="action-icon">🕘</div>
          <div class="action-title">History</div>
          <div class="action-subtitle">লেনদেনের ইতিহাস</div>
        </button>
      </section>
    </main>
  `;

  $('todayDate').textContent = new Date().toLocaleDateString('bn-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}

async function refreshHomeBalances() {
  const [accounts, totalPaise] = await Promise.all([
    getAccounts(),
    getGrandTotalPaise()
  ]);

  const totalElement = $('grandTotal');
  const grid = $('balanceGrid');
  if (!totalElement || !grid) return;

  totalElement.textContent = money(totalPaise);

  const accountIcons = {
    cash: '💵',
    upi: '📱',
    airtel: '🔴',
    jio: '🔵',
    vodafone: '🟣'
  };

  grid.innerHTML = accounts.map((account) => `
    <div class="balance-card">
      <div class="balance-icon">${accountIcons[account.id] || '💳'}</div>
      <div class="balance-name">${escapeHtml(account.name)}</div>
      <div class="balance-value">${money(account.balancePaise)}</div>
    </div>
  `).join('');
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

const pageNames = {
  movement: ['Money In / Out', 'টাকা যোগ ও বের হওয়ার হিসাব'],
  history: ['History', 'পুরোনো হিসাব ও পরিবর্তনের ইতিহাস'],
  settings: ['Settings', 'অ্যাপের সেটিংস']
};

async function renderPage(page) {
  currentPage = page;

  if (page === 'home') {
    renderHomeShell();
    try {
      await refreshHomeBalances();
    } catch (error) {
      const grid = $('balanceGrid');
      if (grid) grid.innerHTML = `<p role="alert">${escapeHtml(error.message || 'হিসাব লোড করা যায়নি।')}</p>`;
    }
    return;
  }

  if (page === 'cash') {
    $('app').innerHTML = `
      <header class="topbar">
        <div class="topbar-row">
          <div class="brand">Cash Diary Counter</div>
          <button class="header-icon" onclick="navigate('home')" aria-label="Home">⌂</button>
        </div>
      </header>
      <main class="container">
        <div id="cashCounterMount"></div>
        <button class="primary-btn" style="margin-top:10px" onclick="navigate('home')">← Home-এ ফিরে যাও</button>
      </main>
    `;

    try {
      await renderCashCounter($('cashCounterMount'));
    } catch (error) {
      $('cashCounterMount').innerHTML = `
        <section class="panel" role="alert">
          <h2 class="page-title">Cash Counter খোলা যায়নি</h2>
          <p class="page-subtitle">${escapeHtml(error.message || 'একটু পরে আবার চেষ্টা করুন।')}</p>
        </section>
      `;
    }
    return;
  }

  if (page === 'diary') {
    $('app').innerHTML = `
      <header class="topbar">
        <div class="topbar-row">
          <div class="brand">Cash Diary Counter</div>
          <button class="header-icon" onclick="navigate('home')" aria-label="Home">⌂</button>
        </div>
      </header>
      <main class="container">
        <h2 class="page-title">Diary Calculator</h2>
        <p class="page-subtitle">বিভিন্ন মাধ্যমে থাকা টাকা একসঙ্গে হিসাব করে যোগ করো</p>
        <div id="diaryCalculatorMount"></div>
        <button class="primary-btn" style="margin-top:10px" onclick="navigate('home')">← Home-এ ফিরে যাও</button>
      </main>
    `;

    try {
      await renderDiaryCalculator($('diaryCalculatorMount'));
    } catch (error) {
      $('diaryCalculatorMount').innerHTML = `
        <section class="panel" role="alert">
          <h2 class="page-title">Diary Calculator খোলা যায়নি</h2>
          <p class="page-subtitle">${escapeHtml(error.message || 'একটু পরে আবার চেষ্টা করুন।')}</p>
        </section>
      `;
    }
    return;
  }

  const [title, subtitle] = pageNames[page] || ['Page', ''];
  $('app').innerHTML = `
    <header class="topbar">
      <div class="topbar-row">
        <div class="brand">Cash Diary Counter</div>
        <button class="header-icon" onclick="navigate('home')" aria-label="Home">⌂</button>
      </div>
    </header>
    <main class="container">
      <h2 class="page-title">${title}</h2>
      <p class="page-subtitle">${subtitle}</p>
      <section class="panel">
        <div style="font-size:38px;text-align:center;margin:15px">
          ${page === 'movement' ? '↕️' : page === 'history' ? '🕘' : '⚙️'}
        </div>
        <p style="text-align:center;font-weight:750">${title}</p>
        <p style="text-align:center;color:#748197;font-size:12px;margin-top:8px">
          এই অংশটি পরবর্তী ধাপে তৈরি করা হবে।
        </p>
      </section>
      <button class="primary-btn" onclick="navigate('home')">← Home-এ ফিরে যাও</button>
    </main>
  `;
}

window.navigate = (page) => {
  renderPage(page);
};

async function startApp() {
  try {
    await openDatabase();
    await renderPage('home');
  } catch (error) {
    $('app').innerHTML = `
      <main class="container">
        <section class="panel" role="alert">
          <h2 class="page-title">অ্যাপ চালু করা যায়নি</h2>
          <p class="page-subtitle">${escapeHtml(error.message || 'Database খুলতে সমস্যা হয়েছে।')}</p>
          <button class="primary-btn" onclick="location.reload()">আবার চেষ্টা করুন</button>
        </section>
      </main>
    `;
  }
}

startApp();
