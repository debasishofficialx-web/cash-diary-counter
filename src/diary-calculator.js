import { getAccounts, addBatchMovements } from './database.js';

const money = (paise) =>
  '₹' + (Number(paise || 0) / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[char]);

const accountIcons = {
  upi: '📱',
  airtel: '🔴',
  jio: '🔵',
  vodafone: '🟣'
};

export async function renderDiaryCalculator(container) {
  if (!container) {
    throw new Error('Diary Calculator-এর জায়গা পাওয়া যায়নি।');
  }

  const accounts = (await getAccounts()).filter(account => account.id !== 'cash');

  if (accounts.length === 0) {
    container.innerHTML = `
      <section class="panel">
        <p style="text-align:center;color:#748197">
          কোনো ডিজিটাল মাধ্যম পাওয়া যায়নি।
        </p>
      </section>
    `;
    return;
  }

  container.innerHTML = `
    <section class="panel">
      <div style="font-weight:850;color:#10294b;margin-bottom:5px">
        📒 Diary Calculator
      </div>
      <p style="font-size:12px;color:#748197;margin-bottom:15px">
        প্রতিটি মাধ্যমে বর্তমানে যত টাকা যোগ করতে চাও, লিখে Save করো।
        আগের ব্যালেন্সের সঙ্গে নতুন টাকা যোগ হবে।
      </p>

      <div id="diaryAmountFields">
        ${accounts.map(account => `
          <label style="display:block;margin-bottom:13px">
            <span style="display:block;font-size:13px;font-weight:800;margin-bottom:6px">
              ${accountIcons[account.id] || '💳'} ${escapeHtml(account.name)}
            </span>
            <input
              class="diary-amount-input"
              data-account-id="${escapeHtml(account.id)}"
              type="number"
              inputmode="decimal"
              min="0"
              step="0.01"
              placeholder="টাকার পরিমাণ"
              style="width:100%;padding:13px;border:1px solid #e7ebf2;border-radius:11px;font:inherit;font-size:16px;outline-color:#2468d8"
            />
          </label>
        `).join('')}
      </div>

      <label style="display:block;margin:4px 0 14px">
        <span style="display:block;font-size:12px;font-weight:750;margin-bottom:6px">
          বিবরণ (ঐচ্ছিক)
        </span>
        <input
          id="diaryDescription"
          type="text"
          maxlength="120"
          placeholder="যেমন: আজকের জমা"
          style="width:100%;padding:12px;border:1px solid #e7ebf2;border-radius:11px;font:inherit"
        />
      </label>

      <div style="background:#f3f6fb;border:1px solid #e7ebf2;border-radius:13px;padding:13px;margin-bottom:14px">
        <div style="font-size:12px;color:#748197;font-weight:750">
          নতুন যোগ হওয়া মোট টাকা
        </div>
        <div id="diaryLiveTotal" style="font-size:24px;font-weight:900;color:#159b62;margin-top:4px">
          ₹0.00
        </div>
      </div>

      <div id="diaryMessage" role="status" style="font-size:12px;margin-bottom:10px"></div>
      <button id="diarySaveButton" class="primary-btn" type="button">
        ✓ ব্যালেন্সে যোগ করুন
      </button>
    </section>
  `;

  const amountInputs = [...container.querySelectorAll('.diary-amount-input')];
  const totalElement = container.querySelector('#diaryLiveTotal');
  const messageElement = container.querySelector('#diaryMessage');
  const saveButton = container.querySelector('#diarySaveButton');

  const calculateTotalPaise = () => amountInputs.reduce((total, input) => {
    const amount = Number(input.value);
    if (!input.value.trim() || !Number.isFinite(amount) || amount <= 0) {
      return total;
    }
    return total + Math.round((amount + Number.EPSILON) * 100);
  }, 0);

  const updateTotal = () => {
    totalElement.textContent = money(calculateTotalPaise());
  };

  amountInputs.forEach(input => input.addEventListener('input', updateTotal));

  saveButton.addEventListener('click', async () => {
    const movements = amountInputs
      .filter(input => input.value.trim() !== '')
      .map(input => ({
        accountId: input.dataset.accountId,
        amount: Number(input.value)
      }));

    if (movements.length === 0) {
      messageElement.style.color = '#df4545';
      messageElement.textContent = 'অন্তত একটি মাধ্যমে টাকার পরিমাণ লিখুন।';
      return;
    }

    if (movements.some(item => !Number.isFinite(item.amount) || item.amount <= 0)) {
      messageElement.style.color = '#df4545';
      messageElement.textContent = 'প্রতিটি টাকার পরিমাণ শূন্যের বেশি হতে হবে।';
      return;
    }

    saveButton.disabled = true;
    saveButton.textContent = 'সংরক্ষণ হচ্ছে...';
    messageElement.textContent = '';

    try {
      const result = await addBatchMovements({
        movements,
        description: container.querySelector('#diaryDescription').value
      });

      amountInputs.forEach(input => {
        input.value = '';
      });
      container.querySelector('#diaryDescription').value = '';
      updateTotal();

      messageElement.style.color = '#159b62';
      messageElement.textContent =
        `সফল! ${result.savedCount}টি মাধ্যমের ব্যালেন্স আপডেট হয়েছে।`;
    } catch (error) {
      messageElement.style.color = '#df4545';
      messageElement.textContent =
        error.message || 'টাকা সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।';
    } finally {
      saveButton.disabled = false;
      saveButton.textContent = '✓ ব্যালেন্সে যোগ করুন';
    }
  });
}
