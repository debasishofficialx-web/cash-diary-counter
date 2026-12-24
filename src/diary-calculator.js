import { getAccounts, getAccount, addAccount, addBatchMovements } from './database.js';
import { getDiaryCategories, addDiaryCategory } from './daily-ledger.js';

const money = (paise) =>
  '₹' + (Number(paise || 0) / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

const accountIcons = {
  upi: '📱', airtel: '🔴', jio: '🔵', vodafone: '🟣', aeps: '🏦'
};

async function loadDiaryAccounts() {
  const categories = await getDiaryCategories();

  // Preserve the legacy accounts and transaction history. Create only
  // missing accounts for categories, without changing existing balances.
  for (const category of categories) {
    const existing = await getAccount(category.id);
    if (!existing) {
      await addAccount({
        id: category.id,
        name: category.name,
        openingBalance: 0
      });
    }
  }

  const accounts = await getAccounts();
  const categoryIds = new Set(categories.map(category => category.id));
  return accounts.filter(account =>
    account.id !== 'cash' && categoryIds.has(account.id)
  );
}

export async function renderDiaryCalculator(container) {
  if (!container) throw new Error('Diary Calculator-এর জায়গা পাওয়া যায়নি।');

  let accounts = await loadDiaryAccounts();

  const render = (notice = '') => {
    container.innerHTML = `
      <section class="panel">
        <div style="font-weight:850;color:#10294b;margin-bottom:5px">📒 Diary Calculator</div>
        <p style="font-size:12px;color:#748197;margin-bottom:15px">
          প্রতিটি মাধ্যমে বর্তমানে থাকা ব্যালেন্স দেখো। নিচে নতুন জমার টাকা লিখে Save করলে
          আগের ব্যালেন্সের সঙ্গে যোগ হবে। পুরোনো লেনদেনের ইতিহাসও থাকবে।
        </p>

        <div id="diaryAmountFields">
          ${accounts.map(account => `
            <div style="border:1px solid #e7ebf2;border-radius:12px;padding:12px;margin-bottom:11px">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:9px">
                <span style="font-size:14px;font-weight:850;color:#10294b">
                  ${accountIcons[account.id] || '📒'} ${escapeHtml(account.name)}
                </span>
                <strong style="font-size:14px;color:#159b62;white-space:nowrap">
                  ${money(account.balancePaise)}
                </strong>
              </div>
              <label style="display:block;font-size:11px;font-weight:750;color:#748197;margin-bottom:5px">
                নতুন যোগের পরিমাণ
              </label>
              <input class="diary-amount-input" data-account-id="${escapeHtml(account.id)}"
                type="number" inputmode="decimal" min="0" step="0.01"
                placeholder="টাকার পরিমাণ"
                aria-label="${escapeHtml(account.name)} নতুন টাকার পরিমাণ"
                style="width:100%;min-width:0;padding:11px;border:1px solid #e7ebf2;border-radius:9px;font:inherit;font-size:15px;outline-color:#2468d8" />
            </div>
          `).join('')}
        </div>

        <label style="display:block;margin:5px 0 14px">
          <span style="display:block;font-size:12px;font-weight:750;margin-bottom:6px">বিবরণ (ঐচ্ছিক)</span>
          <input id="diaryDescription" type="text" maxlength="120" placeholder="যেমন: আজকের জমা"
            style="width:100%;padding:12px;border:1px solid #e7ebf2;border-radius:11px;font:inherit" />
        </label>

        <div style="background:#f3f6fb;border:1px solid #e7ebf2;border-radius:13px;padding:13px;margin-bottom:14px">
          <div style="font-size:12px;color:#748197;font-weight:750">নতুন যোগ হওয়া মোট টাকা</div>
          <div id="diaryLiveTotal" style="font-size:23px;font-weight:900;color:#159b62;margin-top:4px">₹0.00</div>
        </div>

        <div id="diaryMessage" role="status" style="font-size:12px;margin-bottom:10px">${escapeHtml(notice)}</div>
        <button id="diarySaveButton" class="primary-btn" type="button">✓ ব্যালেন্সে যোগ করুন</button>
      </section>

      <section class="panel" style="margin-top:12px">
        <div style="font-weight:850;color:#10294b;margin-bottom:5px">＋ নতুন ক্যাটাগরি</div>
        <p style="font-size:12px;color:#748197;margin-bottom:10px">নিজের প্রয়োজনমতো নতুন Diary মাধ্যম যোগ করতে পারো।</p>
        <div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px">
          <input id="newDiaryCategory" type="text" maxlength="30" placeholder="ক্যাটাগরির নাম"
            style="min-width:0;width:100%;padding:11px;border:1px solid #e7ebf2;border-radius:10px;font:inherit" />
          <button id="addDiaryCategoryButton" type="button"
            style="border:0;background:#10294b;color:white;border-radius:10px;padding:0 13px;font-weight:750">যোগ করুন</button>
        </div>
        <div id="categoryMessage" role="status" style="font-size:12px;margin-top:8px"></div>
      </section>
    `;

    const amountInputs = [...container.querySelectorAll('.diary-amount-input')];
    const totalElement = container.querySelector('#diaryLiveTotal');
    const messageElement = container.querySelector('#diaryMessage');
    const saveButton = container.querySelector('#diarySaveButton');

    const calculateTotalPaise = () => amountInputs.reduce((total, input) => {
      const amount = Number(input.value);
      if (!input.value.trim() || !Number.isFinite(amount) || amount <= 0) return total;
      return total + Math.round((amount + Number.EPSILON) * 100);
    }, 0);

    const updateTotal = () => { totalElement.textContent = money(calculateTotalPaise()); };
    amountInputs.forEach(input => input.addEventListener('input', updateTotal));

    saveButton.addEventListener('click', async () => {
      const movements = amountInputs
        .filter(input => input.value.trim() !== '')
        .map(input => ({ accountId: input.dataset.accountId, amount: Number(input.value) }));

      if (!movements.length) {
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
        accounts = await loadDiaryAccounts();
        render(`সফল! ${result.savedCount}টি মাধ্যমের ব্যালেন্স আপডেট হয়েছে।`);
        const success = container.querySelector('#diaryMessage');
        success.style.color = '#159b62';
      } catch (error) {
        messageElement.style.color = '#df4545';
        messageElement.textContent = error.message || 'টাকা সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।';
        saveButton.disabled = false;
        saveButton.textContent = '✓ ব্যালেন্সে যোগ করুন';
      }
    });

    container.querySelector('#addDiaryCategoryButton').addEventListener('click', async () => {
      const input = container.querySelector('#newDiaryCategory');
      const message = container.querySelector('#categoryMessage');
      const name = input.value.trim();

      if (!name) {
        message.style.color = '#df4545';
        message.textContent = 'ক্যাটাগরির নাম লিখুন।';
        return;
      }

      const button = container.querySelector('#addDiaryCategoryButton');
      button.disabled = true;
      button.textContent = 'যোগ হচ্ছে...';

      try {
        const categoryId = await addDiaryCategory(name);
        const existing = await getAccount(categoryId);
        if (!existing) await addAccount({ id: categoryId, name, openingBalance: 0 });

        accounts = await loadDiaryAccounts();
        render(`${name} ক্যাটাগরি যোগ হয়েছে।`);
        container.querySelector('#diaryMessage').style.color = '#159b62';
      } catch (error) {
        message.style.color = '#df4545';
        message.textContent = error.message || 'ক্যাটাগরি যোগ করা যায়নি।';
        button.disabled = false;
        button.textContent = 'যোগ করুন';
      }
    });
  };

  render();
}
