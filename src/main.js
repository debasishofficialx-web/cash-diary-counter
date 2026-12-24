import './style.css';

const $ = (id) => document.getElementById(id);

let currentPage = 'home';

const money = (value) =>
  '₹' + Number(value).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

function renderHome() {
  $('app').innerHTML = `
    <header class="topbar">
      <div class="topbar-row">
        <div class="brand">💰 Cash Diary Counter</div>
        <button class="header-icon" onclick="navigate('settings')">⚙</button>
      </div>
      <div class="date-text" id="todayDate"></div>
    </header>

    <main class="container">
      <section class="total-card">
        <div class="eyebrow">মোট টাকা (Grand Total)</div>
        <div class="total-amount">${money(0)}</div>
        <div class="total-note">বর্তমান সর্বমোট ব্যালেন্স</div>
      </section>

      <h3 class="section-heading">আমার টাকার হিসাব</h3>

      <section class="balance-grid">
        ${[
          ['💵', 'Cash', 0],
          ['📱', 'UPI', 0],
          ['🔴', 'Airtel', 0],
          ['🔵', 'Jio', 0],
          ['🔴', 'Vodafone', 0],
          ['➕', 'অন্যান্য', 0]
        ].map(item => `
          <div class="balance-card">
            <div class="balance-icon">${item[0]}</div>
            <div class="balance-name">${item[1]}</div>
            <div class="balance-value">${money(item[2])}</div>
          </div>
        `).join('')}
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

  $('todayDate').textContent =
    new Date().toLocaleDateString('bn-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
}

const pageNames = {
  cash: ['Cash Counter', 'নোট ও কয়েন গুনে নগদ টাকার হিসাব'],
  diary: ['Diary Calculator', 'বিভিন্ন মাধ্যমে থাকা টাকার হিসাব'],
  movement: ['Money In / Out', 'টাকা যোগ ও বের হওয়ার হিসাব'],
  history: ['History', 'পুরোনো হিসাব ও পরিবর্তনের ইতিহাস'],
  settings: ['Settings', 'অ্যাপের সেটিংস']
};

function renderPage(page) {
  if (page === 'home') {
    renderHome();
    return;
  }

  const [title, subtitle] = pageNames[page] || pageNames.home;

  $('app').innerHTML = `
    <header class="topbar">
      <div class="topbar-row">
        <div class="brand">Cash Diary Counter</div>
        <button class="header-icon" onclick="navigate('home')">⌂</button>
      </div>
    </header>

    <main class="container">
      <h2 class="page-title">${title}</h2>
      <p class="page-subtitle">${subtitle}</p>

      <section class="panel">
        <div style="font-size:38px;text-align:center;margin:15px">
          ${page === 'cash' ? '💵' :
            page === 'diary' ? '📒' :
            page === 'movement' ? '↕️' :
            page === 'history' ? '🕘' : '⚙️'}
        </div>
        <p style="text-align:center;font-weight:750">
          ${title}
        </p>
        <p style="text-align:center;color:#748197;font-size:12px;margin-top:8px">
          এই অংশটি পরবর্তী ধাপে তৈরি করা হবে।
        </p>
      </section>

      <button class="primary-btn" onclick="navigate('home')">
        ← Home-এ ফিরে যাও
      </button>
    </main>
  `;
}

window.navigate = (page) => {
  currentPage = page;
  renderPage(currentPage);
};

function startApp() {
  renderHome();
}

startApp();
