const form = document.getElementById('genForm');
const resultEl = document.getElementById('result');
const chainSelect = document.getElementById('chainSelect');
const formatSelect = document.getElementById('formatSelect');

let lastResult = null;
let generatedCount = 0;
let fullHistory = [];
let historyPage = 1;

async function loadChains() {
  try {
    const resp = await fetch('/api/chains');
    const json = await resp.json();
    if (!json.success) throw new Error(json.error || 'failed');
    populateChains(json.chains || []);
  } catch (err) {
    chainSelect.innerHTML = '<option>Error</option>';
  }
}

function populateChains(chains) {
  chainSelect.innerHTML = '';
  for (const c of chains) {
    const opt = document.createElement('option');
    opt.value = c.ticker;
    opt.textContent = c.ticker;
    opt.dataset.formats = JSON.stringify(c.formats || {});
    chainSelect.appendChild(opt);
  }
  const evmOpt = Array.from(chainSelect.options).find(o => o.value === 'EVM');
  if (evmOpt) chainSelect.value = 'EVM';
  updateFormats();
}

function updateFormats() {
  const opt = chainSelect.selectedOptions[0];
  if (!opt) return;
  const formats = JSON.parse(opt.dataset.formats || '{}');
  formatSelect.innerHTML = '<option value="">Default</option>';
  for (const key in formats) {
    const o = document.createElement('option');
    o.value = key;
    o.textContent = key;
    formatSelect.appendChild(o);
  }
}

chainSelect.addEventListener('change', updateFormats);

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  resultEl.innerHTML = '<div style="padding:20px; text-align:center; color:var(--accent)">...</div>';
  const formData = new FormData(form);
  try {
    const resp = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chain: formData.get('chain'),
        mnemonic: formData.get('mnemonic').trim(),
        number: parseInt(formData.get('number')) || 1,
        format: formData.get('format')
      }),
    });
    const json = await resp.json();
    if (!json.success) throw new Error(json.error);
    generatedCount++;
    document.getElementById('counterGenerated').textContent = generatedCount;
    showResult(json.result);
    refreshHistory();
  } catch (err) {
    resultEl.innerHTML = `<div style="color:var(--danger)">${err.message}</div>`;
  }
});

function showResult(result) {
  const el = document.getElementById('result');
  el.innerHTML = '';
  let addrs = [];
  if (result.addresses) addrs = result.addresses;
  else if (result.address) addrs = [result];
  else if (result.wallet?.addresses) addrs = result.wallet.addresses;

  const list = document.createElement('div');
  addrs.forEach(item => {
    const row = document.createElement('div');
    row.className = 'address-row';
    const addr = item.address || item;
    row.innerHTML = `<div class="address-text">${addr}</div>`;
    
    const acts = document.createElement('div');
    acts.style.display = 'flex';
    acts.style.gap = '8px';
    
    const cp = document.createElement('button');
    cp.className = 'small-btn secondary';
    cp.textContent = 'Copy';
    cp.onclick = () => {
      navigator.clipboard.writeText(addr);
      cp.textContent = 'Copied';
      setTimeout(() => cp.textContent = 'Copy', 1000);
    };
    
    const qr = document.createElement('button');
    qr.className = 'small-btn secondary';
    qr.textContent = 'QR';
    const qrc = document.createElement('div');
    qrc.style.display = 'none';
    qrc.style.marginTop = '8px';
    qrc.style.background = 'white';
    qrc.style.padding = '8px';
    qrc.style.borderRadius = '8px';
    qr.onclick = () => {
      if (qrc.style.display === 'none') {
        qrc.style.display = 'block';
        qrc.innerHTML = '';
        new QRCode(qrc, { text: addr, width: 100, height: 100 });
      } else qrc.style.display = 'none';
    };

    acts.appendChild(cp);
    acts.appendChild(qr);
    row.appendChild(acts);
    row.appendChild(qrc);

    if (document.getElementById('togglePrivate').checked) {
      const pk = item.privateKey || item.privateWif || item.private;
      if (pk) {
        const pkd = document.createElement('div');
        pkd.style.cssText = 'margin-top:8px; font-size:10px; color:var(--danger); word-break:break-all; font-family:monospace;';
        pkd.textContent = pk;
        row.appendChild(pkd);
      }
    }
    list.appendChild(row);
  });
  el.appendChild(list);

  const m = result.mnemonic || result.wallet?.mnemonic;
  if (m) {
    const md = document.createElement('div');
    md.style.cssText = 'margin-bottom:12px; padding:10px; background:rgba(124,58,237,0.1); border-radius:10px; border:1px solid var(--accent); font-size:11px;';
    md.innerHTML = `<div style="opacity:0.6; margin-bottom:4px">MNEMONIC</div><div style="word-break:break-all">${m}</div>`;
    el.prepend(md);
  }
}

async function refreshHistory() {
  const resp = await fetch('/api/history');
  const json = await resp.json();
  if (json.success) {
    fullHistory = json.history || [];
    document.getElementById('counterHistory').textContent = fullHistory.length;
    renderHistory();
  }
}

function renderHistory() {
  const list = document.getElementById('historyList');
  if (!list) return;
  list.innerHTML = '';
  const items = fullHistory.slice((historyPage - 1) * 10, historyPage * 10);
  items.forEach(h => {
    const li = document.createElement('li');
    li.className = 'history-item';
    li.innerHTML = `
      <div class="history-meta"><span style="color:var(--accent)">${h.chain}</span><span>${new Date(h.ts).toLocaleDateString()}</span></div>
      <div style="font-size:10px; opacity:0.6; overflow:hidden; text-overflow:ellipsis; white-space:nowrap">${JSON.stringify(h.options)}</div>
    `;
    list.appendChild(li);
  });
  document.getElementById('historyPageInfo').textContent = `${historyPage} / ${Math.max(1, Math.ceil(fullHistory.length / 10))}`;
}

function showPage(p) {
  document.querySelectorAll('.nav-link').forEach(l => l.classList.toggle('active', l.dataset.page === p));
  document.getElementById('page-generate').classList.toggle('hidden', p !== 'generate');
  document.getElementById('page-history').classList.toggle('hidden', p !== 'history');
  document.getElementById('pageTitle').textContent = p === 'history' ? 'History' : 'Generate';
  if (p === 'history') refreshHistory();
}

document.querySelectorAll('.nav-link').forEach(a => a.onclick = (e) => {
  e.preventDefault();
  const p = e.currentTarget.dataset.page;
  location.hash = p;
  showPage(p);
});

document.getElementById('clearHistory')?.addEventListener('click', async () => {
  if (confirm('Clear?')) { await fetch('/api/history/clear', {method:'POST'}); refreshHistory(); }
});

document.getElementById('historyPrev')?.addEventListener('click', () => { if (historyPage > 1) { historyPage--; renderHistory(); } });
document.getElementById('historyNext')?.addEventListener('click', () => { if (historyPage < Math.ceil(fullHistory.length/10)) { historyPage++; renderHistory(); } });

loadChains();
refreshHistory();
showPage(location.hash.replace('#','') || 'generate');
