import { reconcileCashCount, getAccount } from './database.js';

const DENOMINATIONS = {
  note: [
    { value: 500, label: '₹500' },
    { value: 200, label: '₹200' },
    { value: 100, label: '₹100' },
    { value: 50, label: '₹50' },
    { value: 20, label: '₹20' },
    { value: 10, label: '₹10' }
  ],
  coin: [
    { value: 20, label: '₹20' },
    { value: 10, label: '₹10' },
    { value: 5, label: '₹5' },
    { value: 2, label: '₹2' },
    { value: 1, label: '₹1' }
  ]
};

const money = (value) => '₹' + Number(value || 0).toLocaleString('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

const createCounts = () => ({
  note: Object.fromEntries(DENOMINATIONS.note.map(item => [item.value, 0])),
  coin: Object.fromEntries(DENOMINATIONS.coin.map(item => [item.value, 0]))
});

function totalFor(kind, counts) {
  return DENOMINATIONS[kind].reduce(
    (sum, item) => sum + item.value * (counts[kind][item.value] || 0), 0
  );
}

function renderHome(container, counts, previousBalance, message = '') {
  const noteTotal = totalFor('note', counts);
  const coinTotal = totalFor('coin', counts);
  const cashTotal = noteTotal + coinTotal;

  container.innerHTML = `
    <section class="panel" style="background:#080b10;color:#fff;border:1px solid #252d38;padding:16px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
        <div>
          <h2 style="font-size:20px;color:#fff;margin:0">💵 Cash Counter</h2>
          <p style="font-size:12px;color:#aab4c2;margin-top:5px">নোট ও কয়েন আলাদা করে গুনুন</p>
        </div>
        <div style="font-size:28px">🪙</div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:18px">
        <button type="button" data-open-kind="note" style="text-align:left;background:#151c27;color:#fff;border:1px solid #354153;border-radius:13px;padding:15px 12px">
          <div style="font-size:23px">💵</div>
          <div style="font-size:15px;font-weight:800;margin-top:7px">Note</div>
          <div style="font-size:12px;color:#aab4c2;margin-top:5px">নোট গুনুন</div>
          <div style="font-size:18px;font-weight:850;color:#f5c84c;margin-top:10px">${money(noteTotal)}</div>
        </button>
        <button type="button" data-open-kind="coin" style="text-align:left;background:#151c27;color:#fff;border:1px solid #354153;border-radius:13px;padding:15px 12px">
          <div style="font-size:23px">🪙</div>
          <div style="font-size:15px;font-weight:800;margin-top:7px">Coin</div>
          <div style="font-size:12px;color:#aab4c2;margin-top:5px">কয়েন গুনুন</div>
          <div style="font-size:18px;font-weight:850;color:#f5c84c;margin-top:10px">${money(coinTotal)}</div>
        </button>
      </div>

      <div style="background:#1c2735;border:1px solid #354153;border-radius:13px;padding:15px;margin-top:14px">
        <div style="font-size:12px;color:#c5ced9">Note + Coin = Cash Total</div>
        <div style="font-size:28px;font-weight:900;color:#8ee6aa;margin-top:5px">${money(cashTotal)}</div>
        <div style="display:flex;justify-content:space-between;gap:8px;margin-top:10px;font-size:12px;color:#c5ced9">
          <span>Note: ${money(noteTotal)}</span><span>Coin: ${money(coinTotal)}</span>
        </div>
      </div>

      <div style="background:#111821;border-radius:11px;padding:12px;margin-top:12px">
        <div style="font-size:12px;color:#aab4c2">আগের Cash Balance</div>
        <strong data-previous-balance style="display:block;color:#fff;font-size:18px;margin-top:4px">${money(previousBalance)}</strong>
      </div>

      <label style="display:block;font-size:12px;color:#d7dfeb;font-weight:700;margin:15px 0 6px" for="cash-count-description">বিবরণ (ঐচ্ছিক)</label>
      <input id="cash-count-description" type="text" maxlength="200" placeholder="যেমন: দিনের শেষের ক্যাশ গণনা" style="width:100%;background:#fff;color:#17243a;border:1px solid #465366;border-radius:9px;padding:11px;font:inherit">
      <p data-cash-message role="status" aria-live="polite" style="font-size:12px;margin:10px 0;color:#8ee6aa">${escapeHtml(message)}</p>
      <button type="button" data-save-cash style="width:100%;border:0;border-radius:10px;padding:13px;background:#f5c84c;color:#171717;font-weight:850">গোনা টাকা সংরক্ষণ করুন</button>
      <p style="font-size:11px;line-height:1.5;color:#aab4c2;margin-top:9px">সংরক্ষণ করলে আগের Cash account-এর সঙ্গে গোনা নগদ টাকার পার্থক্য হিসাবের ইতিহাসে যোগ হবে।</p>
    </section>
  `;

  container.querySelectorAll('[data-open-kind]').forEach(button => {
    button.addEventListener('click', () => renderCountPage(container, counts, button.dataset.openKind, previousBalance));
  });

  const saveButton = container.querySelector('[data-save-cash]');
  saveButton.addEventListener('click', async () => {
    const messageElement = container.querySelector('[data-cash-message]');
    saveButton.disabled = true;
    saveButton.textContent = 'সংরক্ষণ হচ্ছে...';
    messageElement.textContent = '';

    try {
      const description = container.querySelector('#cash-count-description').value.trim() || 'Cash Counter গণনা';
      const result = await reconcileCashCount(Math.round(cashTotal * 100), description);
      const updatedBalance = Number(result.balancePaise || 0) / 100;
      renderHome(container, counts, updatedBalance,
        result.changed
          ? `সফলভাবে সংরক্ষিত। Cash-এর নতুন ব্যালেন্স ${money(updatedBalance)}।`
          : `কোনো পরিবর্তন হয়নি। Cash ব্যালেন্স ${money(updatedBalance)}।`
      );
    } catch (error) {
      messageElement.style.color = '#ff9b9b';
      messageElement.textContent = error?.message || 'সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।';
      saveButton.disabled = false;
      saveButton.textContent = 'আবার চেষ্টা করুন';
    }
  });
}

function renderCountPage(container, counts, kind, previousBalance) {
  const isNote = kind === 'note';
  const title = isNote ? 'Note Counter' : 'Coin Counter';
  const items = DENOMINATIONS[kind];

  const rows = items.map(item => {
    const count = counts[kind][item.value] || 0;
    return `
      <div data-count-row="${item.value}" style="display:grid;grid-template-columns:58px 36px minmax(38px,1fr) 36px minmax(75px,auto);align-items:center;gap:6px;background:#151c27;border:1px solid #303b4b;border-radius:11px;padding:9px 7px">
        <strong style="color:#f5c84c;font-size:14px">${item.label}</strong>
        <button type="button" data-minus="${item.value}" aria-label="${item.label} কমান" style="height:34px;border:1px solid #536174;border-radius:8px;background:#263243;color:#fff;font-size:20px">−</button>
        <input data-count="${item.value}" type="number" min="0" step="1" inputmode="numeric" value="${count}" aria-label="${item.label} সংখ্যা" style="width:100%;min-width:0;text-align:center;padding:8px 2px;border:1px solid #536174;border-radius:8px;background:#fff;color:#111;font:inherit;font-weight:750">
        <button type="button" data-plus="${item.value}" aria-label="${item.label} বাড়ান" style="height:34px;border:1px solid #536174;border-radius:8px;background:#263243;color:#fff;font-size:20px">+</button>
        <strong data-line-total style="text-align:right;color:#8ee6aa;font-size:12px">${money(item.value * count)}</strong>
      </div>
    `;
  }).join('');

  container.innerHTML = `
    <section class="panel" style="background:#080b10;color:#fff;border:1px solid #252d38;padding:15px">
      <button type="button" data-back style="border:1px solid #465366;background:#151c27;color:#fff;border-radius:9px;padding:8px 12px;font-weight:700">← Cash Counter</button>
      <h2 style="font-size:20px;color:#fff;margin:16px 0 4px">${isNote ? '💵' : '🪙'} ${title}</h2>
      <p style="font-size:12px;color:#aab4c2;margin-bottom:14px">${isNote ? 'প্রতিটি নোটের সংখ্যা লিখুন অথবা + / − চাপুন।' : 'প্রতিটি কয়েনের সংখ্যা লিখুন অথবা + / − চাপুন।'}</p>
      <div style="display:grid;gap:8px">${rows}</div>
      <div style="background:#1c2735;border:1px solid #354153;border-radius:12px;padding:14px;margin-top:14px">
        <div style="font-size:12px;color:#c5ced9">${isNote ? 'মোট নোটের টাকা' : 'মোট কয়েনের টাকা'}</div>
        <strong data-kind-total style="display:block;font-size:25px;color:#8ee6aa;margin-top:4px">${money(totalFor(kind, counts))}</strong>
      </div>
    </section>
  `;

  container.querySelector('[data-back]').addEventListener('click', () => renderHome(container, counts, previousBalance));

  const refresh = () => {
    container.querySelectorAll('[data-count-row]').forEach(row => {
      const value = Number(row.dataset.countRow);
      const count = counts[kind][value] || 0;
      row.querySelector('[data-count]').value = String(count);
      row.querySelector('[data-line-total]').textContent = money(value * count);
    });
    container.querySelector('[data-kind-total]').textContent = money(totalFor(kind, counts));
  };

  container.querySelectorAll('[data-count]').forEach(input => {
    input.addEventListener('input', () => {
      const value = Number(input.dataset.count);
      const parsed = input.value === '' ? 0 : Math.max(0, Math.floor(Number(input.value) || 0));
      counts[kind][value] = parsed;
      refresh();
    });
  });

  container.querySelectorAll('[data-minus]').forEach(button => {
    button.addEventListener('click', () => {
      const value = Number(button.dataset.minus);
      counts[kind][value] = Math.max(0, (counts[kind][value] || 0) - 1);
      refresh();
    });
  });

  container.querySelectorAll('[data-plus]').forEach(button => {
    button.addEventListener('click', () => {
      const value = Number(button.dataset.plus);
      counts[kind][value] = (counts[kind][value] || 0) + 1;
      refresh();
    });
  });
}

export async function renderCashCounter(container) {
  if (!container) throw new Error('Cash Counter দেখানোর জায়গা পাওয়া যায়নি।');

  const cashAccount = await getAccount('cash');
  if (!cashAccount) throw new Error('Cash account পাওয়া যায়নি।');

  const counts = createCounts();
  const previousBalance = Number(cashAccount.balancePaise || 0) / 100;
  renderHome(container, counts, previousBalance);
}

export { DENOMINATIONS };
