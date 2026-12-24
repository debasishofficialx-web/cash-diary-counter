import { reconcileCashCount, getAccount } from './database.js';

const DENOMINATIONS = [
  { value: 500, label: '₹500', kind: 'note' },
  { value: 200, label: '₹200', kind: 'note' },
  { value: 100, label: '₹100', kind: 'note' },
  { value: 50, label: '₹50', kind: 'note' },
  { value: 20, label: '₹20', kind: 'note' },
  { value: 10, label: '₹10', kind: 'note' },
  { value: 20, label: '₹20', kind: 'coin' },
  { value: 10, label: '₹10', kind: 'coin' },
  { value: 5, label: '₹5', kind: 'coin' },
  { value: 2, label: '₹2', kind: 'coin' },
  { value: 1, label: '₹1', kind: 'coin' }
];

const formatMoney = (amount) =>
  '₹' + Number(amount).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);

function calculateTotal(root) {
  let total = 0;

  root.querySelectorAll('[data-denomination]').forEach((input) => {
    const denomination = Number(input.dataset.denomination);
    const count = Math.max(0, Math.floor(Number(input.value) || 0));
    total += denomination * count;
  });

  return total;
}

function updateSummary(root) {
  const total = calculateTotal(root);
  const totalElement = root.querySelector('[data-cash-total]');
  if (totalElement) totalElement.textContent = formatMoney(total);

  root.querySelectorAll('[data-denomination]').forEach((input) => {
    const row = input.closest('[data-cash-row]');
    const amountElement = row?.querySelector('[data-row-total]');
    const count = Math.max(0, Math.floor(Number(input.value) || 0));
    if (amountElement) {
      amountElement.textContent = formatMoney(
        Number(input.dataset.denomination) * count
      );
    }
  });

  return total;
}

/**
 * Renders the cash note-and-coin counter inside the supplied element.
 * Save reconciles the counted physical cash against the existing Cash
 * account balance, recording only the difference in transaction history.
 */
export async function renderCashCounter(container) {
  if (!container) {
    throw new Error('Cash Counter দেখানোর জায়গা পাওয়া যায়নি।');
  }

  const cashAccount = await getAccount('cash');
  if (!cashAccount) {
    throw new Error('Cash account পাওয়া যায়নি।');
  }

  const previousBalance = (cashAccount.balancePaise || 0) / 100;

  container.innerHTML = `
    <section class="panel" style="padding:16px">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
        <div>
          <h2 class="page-title" style="margin:0">Cash Counter</h2>
          <p class="page-subtitle" style="margin:5px 0 0">নোট ও কয়েন গুনে নগদ টাকার হিসাব</p>
        </div>
        <div style="font-size:30px" aria-hidden="true">💵</div>
      </div>

      <div style="background:#eef3fa;border-radius:12px;padding:12px;margin:14px 0">
        <div style="font-size:12px;color:#748197">আগের Cash Balance</div>
        <strong data-previous-balance style="display:block;font-size:20px;color:#10294b;margin-top:4px">
          ${formatMoney(previousBalance)}
        </strong>
      </div>

      <h3 style="font-size:14px;color:#10294b;margin:18px 0 10px">নোটের হিসাব</h3>
      <div style="display:grid;gap:8px">
        ${DENOMINATIONS.filter(item => item.kind === 'note').map((item, index) => `
          <div data-cash-row style="display:grid;grid-template-columns:58px minmax(65px,1fr) minmax(85px,1fr);align-items:center;gap:8px;background:#fff;border:1px solid #e7ebf2;border-radius:11px;padding:9px">
            <strong style="color:#10294b">${item.label}</strong>
            <input data-denomination="${item.value}" data-kind="note" data-index="${index}" type="number" min="0" step="1" inputmode="numeric" value="0" aria-label="${item.label} নোটের সংখ্যা" style="width:100%;min-width:0;border:1px solid #dce3ed;border-radius:8px;padding:9px;text-align:center;font:inherit">
            <strong data-row-total style="text-align:right;font-size:13px">₹0.00</strong>
          </div>
        `).join('')}
      </div>

      <h3 style="font-size:14px;color:#10294b;margin:20px 0 10px">কয়েনের হিসাব</h3>
      <div style="display:grid;gap:8px">
        ${DENOMINATIONS.filter(item => item.kind === 'coin').map((item, index) => `
          <div data-cash-row style="display:grid;grid-template-columns:58px minmax(65px,1fr) minmax(85px,1fr);align-items:center;gap:8px;background:#fff;border:1px solid #e7ebf2;border-radius:11px;padding:9px">
            <strong style="color:#10294b">${item.label}</strong>
            <input data-denomination="${item.value}" data-kind="coin" data-index="${index}" type="number" min="0" step="1" inputmode="numeric" value="0" aria-label="${item.label} কয়েনের সংখ্যা" style="width:100%;min-width:0;border:1px solid #dce3ed;border-radius:8px;padding:9px;text-align:center;font:inherit">
            <strong data-row-total style="text-align:right;font-size:13px">₹0.00</strong>
          </div>
        `).join('')}
      </div>

      <div style="background:#10294b;color:#fff;border-radius:15px;padding:17px;margin-top:18px">
        <div style="font-size:12px;color:#e9c66e;font-weight:700">গোনা মোট টাকা</div>
        <div data-cash-total style="font-size:28px;font-weight:850;margin-top:5px">${formatMoney(0)}</div>
      </div>

      <label style="display:block;font-size:12px;font-weight:700;margin:16px 0 6px;color:#10294b" for="cash-count-description">
        বিবরণ (ঐচ্ছিক)
      </label>
      <input id="cash-count-description" type="text" maxlength="200" placeholder="যেমন: দিনের শেষের ক্যাশ গণনা" style="width:100%;border:1px solid #dce3ed;border-radius:10px;padding:12px;font:inherit">

      <p data-cash-message role="status" aria-live="polite" style="font-size:12px;margin:10px 0;color:#748197"></p>
      <button type="button" data-save-cash class="primary-btn">গোনা টাকা সংরক্ষণ করো</button>
    </section>
  `;

  const inputs = container.querySelectorAll('[data-denomination]');
  inputs.forEach((input) => {
    input.addEventListener('input', () => {
      if (input.value !== '') {
        const parsed = Math.max(0, Math.floor(Number(input.value) || 0));
        input.value = String(parsed);
      }
      updateSummary(container);
    });
  });

  const saveButton = container.querySelector('[data-save-cash]');
  const message = container.querySelector('[data-cash-message]');

  saveButton.addEventListener('click', async () => {
    const totalRupees = updateSummary(container);
    const totalPaise = Math.round(totalRupees * 100);
    const description =
      container.querySelector('#cash-count-description').value.trim() ||
      'Cash Counter গণনা';

    saveButton.disabled = true;
    saveButton.textContent = 'সংরক্ষণ হচ্ছে...';
    message.textContent = '';

    try {
      const result = await reconcileCashCount(totalPaise, description);
      const current = result.balancePaise / 100;

      container.querySelector('[data-previous-balance]').textContent =
        formatMoney(current);

      message.style.color = '#159b62';
      message.textContent = result.changed
        ? `সফলভাবে সংরক্ষিত। Cash-এর নতুন ব্যালেন্স ${formatMoney(current)}।`
        : `কোনো পরিবর্তন হয়নি। Cash ব্যালেন্স ${formatMoney(current)}।`;

      saveButton.textContent = 'আবার গণনা সংরক্ষণ করো';
    } catch (error) {
      message.style.color = '#df4545';
      message.textContent = error?.message || 'সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।';
      saveButton.textContent = 'আবার চেষ্টা করো';
    } finally {
      saveButton.disabled = false;
    }
  });

  updateSummary(container);
}

export { DENOMINATIONS };
