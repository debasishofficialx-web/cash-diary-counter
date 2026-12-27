import './style.css';
import upiLogo from './assets/upi-3d.png';
import aepsLogo from './assets/aeps-3d.png';
import { openDatabase, getDay, saveDay, getAllDays, getCategories, addCategory, exportAllData } from './database.js';

const app = document.querySelector('#app');
const NOTES = [500, 200, 100, 50, 20, 10];
const COINS = [20, 10, 5, 2, 1];
let page = 'home';
let selectedDate = localDate();
let day = null;
let categories = [];
let toastTimer;
function localDate() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
function money(value) { return '₹' + (Number(value || 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function rupees(value) { return Math.round(Number(value || 0) * 100); }
function totalCounts(obj, denoms) { return denoms.reduce((s,n) => s + n * Math.max(0, Number(obj?.[n] || 0)), 0) * 100; }
function cashTotal(d = day) { return totalCounts(d.notes, NOTES) + totalCounts(d.coins, COINS); }
function diaryTotal(d = day) { return categories.reduce((s,c) => s + Math.max(0, Number(d.diary?.[c.id] || 0)), 0); }
function grandTotal(d = day) { return cashTotal(d) + diaryTotal(d); }
function expensesTotal(d = day) { return (d.expenses || []).reduce((s,x) => s + Math.max(0, Number(x.amountPaise || 0)), 0); }
function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function dateLabel(date, opts = { day:'numeric', month:'short', year:'numeric' }) { return new Date(`${date}T00:00:00`).toLocaleDateString('bn-IN', opts); }
function toast(message) { let el = document.querySelector('.toast'); if (!el) { el = document.createElement('div'); el.className='toast'; document.body.append(el); } el.textContent=message; el.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('show'),2200); }
async function persist() { day = await saveDay(day); }
function header(title, subtitle = '') { return `<header class="page-head"><div class="head-row"><button class="back-btn" data-page="home" aria-label="হোম">‹</button><div class="head-copy"><div class="head-title">${title}</div><div class="head-sub">${subtitle}</div></div><button class="head-setting" data-page="settings" aria-label="সেটিংস">⚙</button></div></header>`; }
function nav() { const items=[['home','⌂','হোম'],['cash','▤','Cash'],['diary','▣','Diary'],['history','◷','ইতিহাস'],['settings','⚙','সেটিংস']]; return `<nav class="bottom-nav">${items.map(([id,icon,label])=>`<button class="nav-item ${page===id?'active':''}" data-page="${id}"><span>${icon}</span>${label}</button>`).join('')}</nav>`; }
function home() { const cash=cashTotal(), diary=diaryTotal(), total=cash+diary; return `<header class="home-head"><div class="home-brand"><div class="brand-mark">₹</div><div><div class="brand-name">Cash Diary Counter</div><div class="brand-caption">আপনার প্রতিদিনের টাকার হিসাব</div></div><button class="head-setting" data-page="settings">⚙</button></div><div class="home-date">${dateLabel(selectedDate,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</div></header><main class="content home-content"><section class="grand-card"><div class="grand-top"><span>GRAND TOTAL</span><span class="live-pill"><i></i> আজকের হিসাব</span></div><div class="grand-amount">${money(total)}</div><div class="grand-equation">Cash Balance <b>${money(cash)}</b><span>+</span> Diary Balance <b>${money(diary)}</b></div><div class="grand-shine"></div></section><div class="section-line"><h2>আমার ব্যালেন্স</h2><span>আজকের</span></div><section class="balance-cards"><button class="balance-tile cash-tile" data-page="cash"><span class="tile-icon">💵</span><span class="tile-label">Cash Counter</span><strong>${money(cash)}</strong><small>নোট ও কয়েন</small><span class="tile-arrow">↗</span></button><button class="balance-tile diary-tile" data-page="diary"><span class="tile-icon">📒</span><span class="tile-label">Diary Calculator</span><strong>${money(diary)}</strong><small>${categories.length}টি ক্যাটাগরি</small><span class="tile-arrow">↗</span></button></section><div class="section-line"><h2>প্রধান মেনু</h2><span>QUICK ACCESS</span></div><section class="menu-grid"><button class="menu-tile" data-page="cash"><span class="menu-icon blue-icon">💵</span><b>Cash Counter</b><small>Note + Coin গুনুন</small></button><button class="menu-tile" data-page="diary"><span class="menu-icon purple-icon">📒</span><b>Diary Calculator</b><small>মাধ্যমের ব্যালেন্স</small></button><button class="menu-tile" data-page="daily"><span class="menu-icon green-icon">🧮</span><b>আজকের হিসাব</b><small>দৈনিক সারাংশ ও খরচ</small></button><button class="menu-tile" data-page="history"><span class="menu-icon gold-icon">🗓️</span><b>হিসাবের ইতিহাস</b><small>আগের দিনের রেকর্ড</small></button></section><div class="daily-note"><span>✦</span><div><b>প্রতিদিনের হিসাব আলাদা থাকবে</b><small>নতুন দিনে আগের দিনের ব্যালেন্স নিজে থেকে যোগ হবে না।</small></div></div></main>${nav()}`; }
function denominationRows(kind, values) {
 const data=kind==='notes'?day.notes:day.coins;
 return values.map(n=>{
  const qty=Math.max(0,Number(data[n]||0));
  return `<div class="denom-row ${kind==='notes'?'note-row':'coin-row'}">
   <span class="denom-art note-art note-art-${n}" aria-hidden="true">₹${n}</span><b class="denom-value">₹${n}</b>
   <div class="stepper">
    <button class="minus-count" data-count="${kind}:${n}:-1" aria-label="কমাও">−</button>
    <input class="qty-input" type="text" inputmode="numeric" pattern="[0-9]*" lang="en" value="${qty}" data-qty="${kind}:${n}" aria-label="₹${n} এর সংখ্যা">
    <button class="plus-count" data-count="${kind}:${n}:1" aria-label="বাড়াও">+</button>
   </div>
   <strong class="line-total">${money(n*qty*100)}</strong>
  </div>`;
 }).join('');
}
function cashPage() {
 const nt=totalCounts(day.notes,NOTES), ct=totalCounts(day.coins,COINS);
 return `<header class="page-head cash-ref-head">
  <div class="head-row">
   <button class="back-btn" data-page="home" aria-label="হোম">‹</button>
   <span class="cash-ref-brand-icon" aria-hidden="true">💵</span>
   <div class="head-copy"><div class="head-title">Cash Counter</div><div class="head-sub">নোট ও কয়েনের হিসাব করুন</div></div>
   <button class="head-setting" data-page="settings" aria-label="সেটিংস">⚙</button>
  </div>
 </header>
 <main class="content cash-screen cash-ref-screen">
  <div class="cash-ref-toolbar">
   <span class="cash-ref-date"><span>▦</span>${dateLabel(selectedDate,{day:'2-digit',month:'2-digit',year:'numeric'})}</span>
   <div class="cash-ref-actions">
    <button id="clear-cash" class="clear-cash"><span>▤</span> Clear</button>
    <button id="view-entries" class="view-entries"><span>▤</span> View Entry</button>
    <button id="save-cash" class="save-cash"><span>▣</span> Save</button>
   </div>
  </div>
  <section class="cash-ref-workspace">
   <section class="cash-ref-notes">
    <div class="cash-ref-panel-title"><span><b>💵</b> নোট (Notes)</span><strong>মোট: <i id="notes-total">${money(nt)}</i></strong></div>
    <div class="cash-ref-note-rows">
     ${NOTES.map(n=>{const qty=Math.max(0,Number(day.notes[n]||0));return `<div class="cash-ref-note-row">
      <span class="cash-ref-note-tile tile-${n}">₹${n}</span><b class="cash-ref-denom">₹${n}</b>
      <div class="cash-ref-stepper"><button class="minus-count" data-count="notes:${n}:-1" aria-label="কমাও">−</button><input class="qty-input" type="text" inputmode="numeric" pattern="[0-9]*" lang="en" value="${qty}" data-qty="notes:${n}" aria-label="₹${n} নোটের সংখ্যা"><button class="plus-count" data-count="notes:${n}:1" aria-label="বাড়াও">+</button></div>
      <strong class="cash-ref-amount">${money(n*qty*100)}</strong>
     </div>`;}).join('')}
    </div>
    <div class="cash-ref-subtotal"><span>💵　নোটের মোট (Total Notes)</span><strong id="notes-subtotal">${money(nt)}</strong></div>
   </section>
   <section class="cash-ref-coins">
    <div class="cash-ref-panel-title"><span><b>🪙</b> কয়েন (Coins)</span><strong>মোট: <i id="coins-total">${money(ct)}</i></strong></div>
    <div class="cash-ref-coin-grid">${COINS.map(n=>{const qty=Math.max(0,Number(day.coins[n]||0));return `<div class="cash-ref-coin-cell"><span class="cash-ref-coin coin-${n}"><small>₹</small><b>${n}</b></span><b class="cash-ref-coin-denom">₹${n}</b><input class="qty-input cash-ref-coin-qty" type="text" inputmode="numeric" pattern="[0-9]*" lang="en" value="${qty}" data-qty="coins:${n}" aria-label="₹${n} কয়েনের সংখ্যা"><strong class="cash-ref-coin-amount">${money(n*qty*100)}</strong></div>`;}).join('')}</div>
    <div class="cash-ref-subtotal"><span>🪙　কয়েনের মোট (Total Coins)</span><strong id="coins-subtotal">${money(ct)}</strong></div>
   </section>
  </section>
  <section class="cash-ref-grand"><span class="cash-ref-bag">💰</span><span class="cash-ref-grand-label">Cash Counter মোট ব্যালেন্স<small>(নোট + কয়েন)</small></span><strong id="cash-grand">${money(nt+ct)}</strong></section>
 </main>`;
}
function diaryPage() {
 const total=diaryTotal();
 const priority=['airtel','vodafone','jio','upi','aeps'];
 const ordered=[...categories].sort((a,b)=>{
   const ai=priority.indexOf(a.id), bi=priority.indexOf(b.id);
   return (ai<0?99:ai)-(bi<0?99:bi);
 });
 return `${header('Diary Calculator','ক্যাটাগরিগুলির ব্যালেন্স হিসাব করুন')}
 <main class="content diary-screen">
  <section class="diary-hero-3d">
   <div class="diary-hero-icon-3d">▦</div>
   <div class="diary-hero-copy-3d"><b>ডায়েরি ক্যালকুলেটর মোট ব্যালেন্স</b><small>(সব ক্যাটাগরির যোগফল)</small></div>
   <strong id="diary-grand-live">${money(total)}</strong>
  </section>
  <section class="diary-board-3d">
   <div class="diary-board-head-3d"><h2>☷ ক্যাটাগরি তালিকা</h2><button id="add-category" class="diary-add-3d">＋ নতুন ক্যাটাগরি</button></div>
   <div class="diary-rows-3d">
   ${ordered.map(c=>{
     const id=esc(c.id), name=esc(c.name);
     const logo=c.id==='upi'?'<img src="${upiLogo}" alt="UPI logo">':
       c.id==='aeps'?'<img src="${aepsLogo}" alt="AEPS logo">':
       `<span class="diary-emoji-logo ${c.id}">${c.id==='airtel'?'airtel':c.id==='vodafone'?'Vi':'Jio'}</span>`;
     const val=(Math.max(0,Number(day.diary?.[c.id]||0))/100).toFixed(2);
     return `<div class="diary-row-3d ${id}">
       <div class="diary-logo-3d">${logo}</div>
       <div class="diary-name-3d"><b>${name}</b><small>${name} লেনদেনের ব্যালেন্স</small></div>
       <label class="diary-money-input"><span>₹</span><input type="number" inputmode="decimal" min="0" step="0.01" placeholder="0.00" value="${val}" data-diary-input="${id}" aria-label="${name} ব্যালেন্স"></label>
     </div>`;
   }).join('')}
   </div>
   <div class="diary-total-3d"><span>▦ মোট ব্যালেন্স (সকল ক্যাটাগরি)</span><strong id="diary-total-bottom">${money(total)}</strong></div>
  </section>
  <p class="diary-note-3d">ⓘ নোট: এটি ডায়েরি ক্যালকুলেটরের ব্যালেন্স। Cash Counter-এর সঙ্গে যোগ হলে হোমপেজে Grand Total (মোট ব্যালেন্স) দেখাবে।</p>
  <div id="diary-inline-status" class="diary-inline-status" role="status"></div>
 </main>${nav()}`;
}
function dailyPage() { const total=grandTotal(), spent=expensesTotal(); return `${header('আজকের হিসাব','প্রতিদিনের সম্পূর্ণ হিসাব')}<main class="content"><section class="date-select-card"><label for="date-select">হিসাবের তারিখ</label><input id="date-select" type="date" value="${selectedDate}"></section><section class="daily-summary"><div><small>Cash + Diary (মোট)</small><strong>${money(total)}</strong></div><div class="summary-split"><span>Cash <b>${money(cashTotal())}</b></span><span>Diary <b>${money(diaryTotal())}</b></span></div></section><section class="expense-panel"><div class="section-line"><h2>আজকের খরচ</h2><button class="text-add" id="add-expense">＋ খরচ যোগ</button></div><div id="expense-list">${(day.expenses||[]).length?(day.expenses||[]).map((x,i)=>`<div class="expense-row"><div><b>${esc(x.description)}</b><small>খরচ</small></div><strong>− ${money(x.amountPaise)}</strong><button data-remove-expense="${i}" aria-label="খরচ মুছুন">×</button></div>`).join(''):'<div class="empty-state">এখনও কোনো খরচ যোগ করা হয়নি।</div>'}</div></section><section class="remaining-card"><span>খরচ বাদে অবশিষ্ট</span><strong>${money(total-spent)}</strong><small>Grand Total − মোট খরচ</small></section><button class="primary-button" id="save-daily">✓ আজকের হিসাব সংরক্ষণ করুন</button></main>${nav()}`; }
function historyPage() { return `${header('হিসাবের ইতিহাস','প্রতিটি দিনের আলাদা সংরক্ষিত হিসাব')}<main class="content"><div id="history-list" class="history-list"><div class="empty-state">ইতিহাস লোড হচ্ছে...</div></div></main>${nav()}`; }
function settingsPage() { return `${header('সেটিংস','অ্যাপ ও ডেটা ব্যবস্থাপনা')}<main class="content"><section class="settings-card"><div class="settings-icon">📱</div><div><b>Cash Diary Counter</b><small>Version 2.0 · Offline App</small></div></section><section class="settings-group"><h3>ডেটা ব্যাকআপ</h3><p>তোমার দৈনিক হিসাব ও ক্যাটাগরির JSON ব্যাকআপ ফোনে সংরক্ষণ করো।</p><button class="primary-button" id="export-data">↓ ডেটা ব্যাকআপ ডাউনলোড</button></section><section class="settings-group"><h3>অ্যাপ সম্পর্কে</h3><p>এই অ্যাপের হিসাব ফোনের নিজস্ব Offline Database-এ থাকে। ইন্টারনেট ছাড়াই ব্যবহার করা যাবে।</p><div class="settings-line"><span>ডেটা সংরক্ষণ</span><b>এই ডিভাইসে</b></div><div class="settings-line"><span>দৈনিক হিসাব</span><b>আলাদা তারিখ অনুযায়ী</b></div></section><div class="warning-note">মনে রাখবে: অ্যাপ আনইনস্টল বা App Data Clear করলে ফোনে থাকা ডেটা মুছে যেতে পারে। নিয়মিত ব্যাকআপ রাখো।</div></main>${nav()}`; }
async function render() { if (!day) day=await getDay(selectedDate); categories=await getCategories(); if(page==='home') app.innerHTML=home(); else if(page==='cash') app.innerHTML=cashPage(); else if(page==='diary') app.innerHTML=diaryPage(); else if(page==='daily') app.innerHTML=dailyPage(); else if(page==='history') { app.innerHTML=historyPage(); await renderHistory(); } else app.innerHTML=settingsPage(); }
async function renderHistory() { const list=await getAllDays(); const el=document.querySelector('#history-list'); if(!el)return; const records=list.filter(d=>{const c=totalCounts(d.notes,NOTES)+totalCounts(d.coins,COINS); const t=c+categories.reduce((s,x)=>s+Math.max(0,Number(d.diary?.[x.id]||0)),0); return t>0||(d.expenses||[]).length;}); el.innerHTML=records.length?records.map(d=>{const cash=totalCounts(d.notes,NOTES)+totalCounts(d.coins,COINS); const diary=categories.reduce((s,x)=>s+Math.max(0,Number(d.diary?.[x.id]||0)),0); const total=cash+diary; const spent=(d.expenses||[]).reduce((s,x)=>s+Number(x.amountPaise||0),0); return `<button class="history-card" data-history-date="${d.date}"><span class="history-calendar">▦</span><span class="history-copy"><b>${dateLabel(d.date,{day:'numeric',month:'long',year:'numeric'})}</b><small>Cash ${money(cash)} · Diary ${money(diary)}</small></span><span class="history-amount"><b>${money(total)}</b><small>খরচ ${money(spent)}</small></span><span class="history-chevron">›</span></button>`;}).join(''):'<div class="empty-state">এখনও কোনো হিসাব সংরক্ষণ করা হয়নি।</div>'; }
async function switchPage(next) { page=next; if(next==='home') selectedDate=localDate(); day=await getDay(selectedDate); await render(); window.scrollTo(0,0); }
app.addEventListener('click', async e=>{
 const pageBtn=e.target.closest('[data-page]'); if(pageBtn){await switchPage(pageBtn.dataset.page);return;}
 const count=e.target.closest('[data-count]'); if(count){const [kind,n,delta]=count.dataset.count.split(':');const target=kind==='notes'?day.notes:day.coins;target[n]=Math.max(0,Number(target[n]||0)+Number(delta));const input=document.querySelector(`[data-qty="${kind}:${n}"]`);if(input)input.value=String(target[n]);await persist();updateCashTotals(kind,n);return;}
 if(e.target.closest('#add-category')){const name=prompt('নতুন ক্যাটাগরির নাম লিখুন:');if(!name)return;try{const item=await addCategory(name);day.diary[item.id]=0;await persist();await render();toast('নতুন ক্যাটাগরি যোগ হয়েছে।');}catch(err){toast(err.message);}return;}
 if(e.target.closest('#add-expense')){const description=prompt('খরচের বিবরণ লিখুন:');if(!description?.trim())return;const value=prompt('খরচের পরিমাণ লিখুন (₹):');if(value===null)return;const amount=Number(value);if(!Number.isFinite(amount)||amount<=0){toast('সঠিক খরচের পরিমাণ লিখুন।');return;}day.expenses=day.expenses||[];day.expenses.push({description:description.trim(),amountPaise:rupees(amount),createdAt:new Date().toISOString()});await persist();await render();return;}
 const remove=e.target.closest('[data-remove-expense]');if(remove){day.expenses.splice(Number(remove.dataset.removeExpense),1);await persist();await render();return;}
 const hist=e.target.closest('[data-history-date]');if(hist){selectedDate=hist.dataset.historyDate;day=await getDay(selectedDate);page='daily';await render();window.scrollTo(0,0);return;}
 if(e.target.closest('#clear-cash')){if(!confirm('আজকের সব নোট ও কয়েনের সংখ্যা মুছে ফেলবেন?'))return;day.notes={};day.coins={};await persist();await render();toast('Cash Counter পরিষ্কার হয়েছে।');return;}
 if(e.target.closest('#save-cash')){await persist();toast('Cash হিসাব সংরক্ষণ হয়েছে।');return;}
 if(e.target.closest('#view-entries')){page='history';await render();return;}
 if(e.target.closest('#save-daily')){await persist();toast('এই দিনের হিসাব সংরক্ষণ হয়েছে।');return;}
 if(e.target.closest('#export-data')){const data=await exportAllData();const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`cash-diary-backup-${localDate()}.json`;a.click();URL.revokeObjectURL(url);toast('ব্যাকআপ ডাউনলোড শুরু হয়েছে।');return;}
});
function updateCashTotals(kind,n){const nt=totalCounts(day.notes,NOTES),ct=totalCounts(day.coins,COINS);const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=money(v);};set('notes-total',nt);set('notes-subtotal',nt);set('coins-total',ct);set('coins-subtotal',ct);set('cash-grand',nt+ct);const input=document.querySelector(`[data-qty="${kind}:${n}"]`);const row=input?.closest('.cash-ref-note-row');const cell=input?.closest('.cash-ref-coin-cell');const line=row?.querySelector('.cash-ref-amount')||cell?.querySelector('.cash-ref-coin-amount');if(line)line.textContent=money(Number(n)*Number((kind==='notes'?day.notes:day.coins)[n]||0)*100);}
app.addEventListener('focusin',e=>{const input=e.target.closest('[data-qty]');if(input){input.select();requestAnimationFrame(()=>input.select());}});
app.addEventListener('input',e=>{
 const diaryInput=e.target.closest('[data-diary-input]');
 if(diaryInput){
   const amount=Math.max(0,Number(diaryInput.value)||0);
   day.diary[diaryInput.dataset.diaryInput]=Math.round((amount+Number.EPSILON)*100);
   const total=diaryTotal();
   const top=document.getElementById('diary-grand-live'), bottom=document.getElementById('diary-total-bottom');
   if(top)top.textContent=money(total); if(bottom)bottom.textContent=money(total);
   return;
 }
 const input=e.target.closest('[data-qty]');if(!input)return;const [kind,n]=input.dataset.qty.split(':');let raw=input.value.replace(/[^0-9]/g,'').replace(/^0+(?=\d)/,'');if(input.value!==raw)input.value=raw;const value=raw===''?0:Number(raw);(kind==='notes'?day.notes:day.coins)[n]=value;updateCashTotals(kind,n);});
app.addEventListener('change',async e=>{
 const diaryInput=e.target.closest('[data-diary-input]');
 if(diaryInput){
   const amount=Math.max(0,Number(diaryInput.value)||0);
   day.diary[diaryInput.dataset.diaryInput]=Math.round((amount+Number.EPSILON)*100);
   await persist();
   const status=document.getElementById('diary-inline-status');
   if(status)status.textContent='✓ ব্যালেন্স সংরক্ষণ হয়েছে';
   return;
 }
 const input=e.target.closest('[data-qty]');if(input){const [kind,n]=input.dataset.qty.split(':');if(input.value==='')input.value='0';(kind==='notes'?day.notes:day.coins)[n]=Math.max(0,Number(input.value)||0);await persist();updateCashTotals(kind,n);return;}});
app.addEventListener('change',async e=>{if(e.target.id==='date-select'){selectedDate=e.target.value||localDate();day=await getDay(selectedDate);await render();}});
async function start(){try{await openDatabase();day=await getDay(selectedDate);await render();}catch(error){app.innerHTML=`<main class="content"><section class="error-card"><h2>অ্যাপ চালু করা যায়নি</h2><p>${esc(error.message)}</p><button class="primary-button" onclick="location.reload()">আবার চেষ্টা করুন</button></section></main>`;}}
start();
