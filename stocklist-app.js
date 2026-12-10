// DPV StockList — 100% Offline Grocery Ordering, Restock & Built-in AI Sorter
// Powered by DPV Digital Solutions • © 2026

const STOCKLIST_KEY = 'dpv_stocklist_items_v1';
const STOCKLIST_META_KEY = 'dpv_stocklist_meta_v1';

const DEFAULT_GROCERY_ITEMS = [
  { id: '1', sku: '4800888145123', name: 'Safeguard Pure White 60g', category: 'NON-FOOD', orderQty: 12, tag: 'RESTOCK', note: 'Low stock in POS', checked: false },
  { id: '2', sku: '4800016644801', name: 'Lucky Me Pancit Canton Original', category: 'FOOD', orderQty: 24, tag: 'EXPIRY', note: 'PAKI CHECK NG EXPIRATION', checked: false },
  { id: '3', sku: '4800361390804', name: 'Nescafe Classic Stick 2g', category: 'FOOD', orderQty: 0, tag: 'SKIP', note: 'WAG KUMUHA - Marami pang stock sa bodega', checked: false },
  { id: '4', sku: '4800092110511', name: 'Argentina Corned Beef 175g', category: 'FOOD', orderQty: 12, tag: 'EXPIRY', note: 'PAKI CHECK NG EXPIRATION', checked: false }
];

const storedGroceryRaw = localStorage.getItem(STOCKLIST_KEY);
let groceryItems = storedGroceryRaw !== null ? JSON.parse(storedGroceryRaw) : DEFAULT_GROCERY_ITEMS;
let meta = JSON.parse(localStorage.getItem(STOCKLIST_META_KEY)) || {
  storeName: 'DPV POS Store',
  supplierEmail: ''
};

function saveStocklist() {
  localStorage.setItem(STOCKLIST_KEY, JSON.stringify(groceryItems));
  localStorage.setItem(STOCKLIST_META_KEY, JSON.stringify(meta));
}

window.addEventListener('DOMContentLoaded', () => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  document.getElementById('storeNameInput').value = meta.storeName;
  document.getElementById('supplierEmailInput').value = meta.supplierEmail;
  renderChecklist();
  renderMasterTable();
  updateOrderSummary();
});

// Tabs
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
    if (btn.dataset.tab === 'orderTab') updateOrderSummary();
  });
});

// Checklist Render & Toggle
function renderChecklist() {
  const query = document.getElementById('checklistSearch').value.toLowerCase().trim();
  const status = document.getElementById('checklistStatusFilter').value;
  const container = document.getElementById('checklistContainer');

  if (groceryItems.length === 0) {
    container.innerHTML = '<p class="muted-text">Malinis ang checklist. Mag-import ng bagong .CSV o gamitin ang ⚡ AI Sorter tab.</p>';
    return;
  }

  const filtered = groceryItems.filter(item => {
    const matchesQuery =
      item.name.toLowerCase().includes(query) ||
      item.note.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query);

    if (!matchesQuery) return false;
    if (status === 'NEEDED') return item.tag !== 'SKIP' && !item.checked;
    if (status === 'SKIP') return item.tag === 'SKIP';
    if (status === 'CHECKED') return item.checked;
    return true;
  });

  container.innerHTML = filtered.map(item => {
    const isSkip = item.tag === 'SKIP';
    const labelMap = {
      RESTOCK: 'RESTOCK',
      EXPIRY: 'PAKI CHECK NG EXPIRATION',
      SKIP: 'WAG KUMUHA'
    };
    return `
      <div class="check-card ${item.checked ? 'checked' : ''} ${isSkip ? 'skip-card' : ''}" onclick="toggleCheckItem('${item.id}')">
        <div class="check-top">
          <div>
            <span class="muted-text">${item.category}</span>
            <h3>${item.checked ? '☑' : '☐'} ${item.name}</h3>
          </div>
          <span class="tag-pill tag-${item.tag}">${labelMap[item.tag] || item.tag}</span>
        </div>
        <div>
          <div>Order Qty: <strong>${isSkip ? '0 (SKIP)' : item.orderQty + ' pcs'}</strong></div>
          ${item.note ? `<div class="note-box">Note: ${item.note}</div>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

window.toggleCheckItem = function(id) {
  const item = groceryItems.find(i => i.id === id);
  if (!item || item.tag === 'SKIP') return;
  item.checked = !item.checked;
  saveStocklist();
  renderChecklist();
};

document.getElementById('checklistSearch').addEventListener('input', renderChecklist);
document.getElementById('checklistStatusFilter').addEventListener('change', renderChecklist);

// Auto-Load Low Stock directly from DPV POS localStorage
document.getElementById('loadLowStockBtn').addEventListener('click', () => {
  const posRaw = localStorage.getItem('dpv_pos_products_v1');
  if (!posRaw) {
    alert('No local DPV POS database found on this browser. Use "Import POS CSV" instead.');
    return;
  }
  const posProducts = JSON.parse(posRaw);
  let addedCount = 0;
  posProducts.forEach(p => {
    if (p.stock <= p.minStock) {
      const existing = groceryItems.find(g => g.sku === p.sku);
      const suggestedQty = Math.max(1, (p.minStock * 2) - p.stock);
      const isFood = classifyGroceryItem(p.name) === 'FOOD';
      if (existing) {
        existing.orderQty = suggestedQty;
        existing.tag = isFood ? 'EXPIRY' : 'RESTOCK';
        existing.checked = false;
      } else {
        groceryItems.push({
          id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
          sku: p.sku,
          name: p.name,
          category: p.category || (isFood ? 'FOOD' : 'NON-FOOD'),
          orderQty: suggestedQty,
          tag: isFood ? 'EXPIRY' : 'RESTOCK',
          note: isFood ? `PAKI CHECK NG EXPIRATION (POS Stock: ${p.stock})` : `POS Stock: ${p.stock} (Min: ${p.minStock})`,
          checked: false
        });
      }
      addedCount++;
    }
  });
  saveStocklist();
  renderChecklist();
  renderMasterTable();
  updateOrderSummary();
  alert(`Synced ${addedCount} low-stock item(s) from DPV POS!`);
});

// Import CSV from DPV POS
document.getElementById('importPosCsvInput').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = evt => {
    const lines = evt.target.result.split(/\r?\n/).slice(1).filter(Boolean);
    lines.forEach(line => {
      const cols = line.split(',').map(c => c.replace(/^"|"$/g, '').trim());
      if (cols.length >= 6) {
        const [sku, name, category, , stock, minStock] = cols;
        const stk = parseInt(stock, 10) || 0;
        const min = parseInt(minStock, 10) || 5;
        if (stk <= min) {
          const existing = groceryItems.find(g => g.sku === sku);
          const qty = Math.max(1, (min * 2) - stk);
          const isFood = classifyGroceryItem(name) === 'FOOD';
          if (existing) {
            existing.orderQty = qty;
            existing.tag = isFood ? 'EXPIRY' : 'RESTOCK';
            existing.checked = false;
          } else {
            groceryItems.push({
              id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
              sku, name,
              category: category || (isFood ? 'FOOD' : 'NON-FOOD'),
              orderQty: qty,
              tag: isFood ? 'EXPIRY' : 'RESTOCK',
              note: isFood ? `PAKI CHECK NG EXPIRATION (Stock: ${stk})` : `Imported from POS (Stock: ${stk})`,
              checked: false
            });
          }
        }
      }
    });
    saveStocklist();
    renderChecklist();
    renderMasterTable();
    updateOrderSummary();
    e.target.value = '';
    alert('POS CSV imported into Restock Checklist!');
  };
  reader.readAsText(file);
});

// Master Grocery List CRUD
function renderMasterTable() {
  const tbody = document.getElementById('masterTableBody');
  if (groceryItems.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#9cb5aa;padding:1.25rem;">Malinis ang Master Grocery List. Mag-import ng bagong .CSV o gamitin ang ⚡ AI Sorter tab.</td></tr>';
    return;
  }
  tbody.innerHTML = groceryItems.map(item => `
    <tr>
      <td>${item.sku}</td>
      <td><strong>${item.name}</strong></td>
      <td>${item.category}</td>
      <td>${item.tag === 'SKIP' ? '0' : item.orderQty}</td>
      <td><span class="tag-pill tag-${item.tag}">${item.tag}</span></td>
      <td>${item.note || '-'}</td>
      <td>
        <button class="qty-btn" onclick="editMasterItem('${item.id}')">✎</button>
        <button class="btn-danger-sm" onclick="deleteMasterItem('${item.id}')">Del</button>
      </td>
    </tr>
  `).join('');
}

const masterModal = document.getElementById('masterModal');
document.getElementById('openMasterModalBtn').addEventListener('click', () => {
  document.getElementById('masterForm').reset();
  document.getElementById('itemId').value = '';
  document.getElementById('masterModalTitle').textContent = 'Add Master Grocery Item';
  masterModal.classList.remove('hidden');
});

document.getElementById('closeMasterModalBtn').addEventListener('click', () => {
  masterModal.classList.add('hidden');
});

window.editMasterItem = function(id) {
  const item = groceryItems.find(i => i.id === id);
  if (!item) return;
  document.getElementById('itemId').value = item.id;
  document.getElementById('itemSku').value = item.sku;
  document.getElementById('itemName').value = item.name;
  document.getElementById('itemCategory').value = item.category;
  document.getElementById('itemOrderQty').value = item.orderQty;
  document.getElementById('itemTag').value = item.tag;
  document.getElementById('itemNote').value = item.note;
  document.getElementById('masterModalTitle').textContent = 'Edit Master Grocery Item';
  masterModal.classList.remove('hidden');
};

window.deleteMasterItem = function(id) {
  if (!confirm('Remove item from Master Grocery List?')) return;
  groceryItems = groceryItems.filter(i => i.id !== id);
  saveStocklist();
  renderChecklist();
  renderMasterTable();
  updateOrderSummary();
};

document.getElementById('masterForm').addEventListener('submit', e => {
  e.preventDefault();
  const id = document.getElementById('itemId').value;
  const tag = document.getElementById('itemTag').value;
  let note = document.getElementById('itemNote').value.trim();
  if (!note && tag === 'EXPIRY') note = 'PAKI CHECK NG EXPIRATION';
  if (!note && tag === 'SKIP') note = 'WAG KUMUHA';

  const entry = {
    id: id || Date.now().toString(),
    sku: document.getElementById('itemSku').value.trim(),
    name: document.getElementById('itemName').value.trim(),
    category: document.getElementById('itemCategory').value.trim(),
    orderQty: tag === 'SKIP' ? 0 : parseInt(document.getElementById('itemOrderQty').value, 10) || 0,
    tag,
    note,
    checked: false
  };

  if (id) {
    const idx = groceryItems.findIndex(i => i.id === id);
    if (idx !== -1) groceryItems[idx] = entry;
  } else {
    groceryItems.push(entry);
  }

  saveStocklist();
  masterModal.classList.add('hidden');
  renderChecklist();
  renderMasterTable();
  updateOrderSummary();
});

document.getElementById('exportMasterCsvBtn').addEventListener('click', () => {
  const headers = ['SKU,ItemName,Category,OrderQty,Tag,Note'];
  const rows = groceryItems.map(i =>
    `"${i.sku}","${i.name.replace(/"/g, '""')}","${i.category}",${i.orderQty},"${i.tag}","${i.note.replace(/"/g, '""')}"`
  );
  downloadCsvFile('dpv_stocklist_master.csv', [headers, ...rows].join('\n'));
});

// Built-in Offline AI Sorter (Food vs Non-Food)
const NON_FOOD_KEYWORDS = [
  'safeguard', 'palmolive', 'sunsilk', 'head & shoulders', 'head and shoulders', 'clear', 'dove', 'creamsilk', 'cream silk',
  'surf', 'ariel', 'tide', 'breeze', 'downy', 'zonrox', 'joy', 'smart', 'pride', 'calla', 'champion', 'perla',
  'colgate', 'close up', 'closeup', 'hapee', 'toothbrush', 'toothpaste', 'sabon', 'soap', 'shampoo', 'conditioner',
  'detergent', 'fabcon', 'bleach', 'dishwashing', 'tissue', 'napkin', 'modess', 'whisper', 'charmee', 'eq', 'pampers',
  'diaper', 'alcohol', 'green cross', 'casino', 'betadine', 'band aid', 'cotton', 'rexona', 'axe', 'nivea', 'vaseline',
  'ponds', 'eskinol', 'master', 'silka', 'kojie', 'lotion', 'deodorant', 'cologne', 'perfume', 'baby powder', 'johnson',
  'baygon', 'off lotion', 'katol', 'lion tiger', 'posporo', 'match', 'lighter', 'candle', 'kandila', 'battery', 'eveready',
  'plastic', 'sando bag', 'cup', 'spoon', 'fork', 'plate', 'foil', 'cling wrap', 'scotch brite', 'sponge', 'walis',
  'floorwax', 'starwax', 'glade', 'albatross', 'lysol', 'domex', 'mr muscle', 'dog food', 'cat food', 'whiskas', 'pedigree',
  'cigarette', 'marlboro', 'mighty', 'winston', 'fortune', 'camel', 'vape', 'pod'
];

function classifyGroceryItem(name) {
  const lower = name.toLowerCase();
  for (const kw of NON_FOOD_KEYWORDS) {
    if (lower.includes(kw)) return 'NON-FOOD';
  }
  if (/\b(ml|liter|l)\b/.test(lower) && /(soap|wash|shampoo|lotion|bleach|cleaner|alcohol|cologne|fabcon)/.test(lower)) {
    return 'NON-FOOD';
  }
  return 'FOOD';
}

let aiSortedStockItems = [];

function renderAiStockTables() {
  const food = aiSortedStockItems.filter(i => i.group === 'FOOD');
  const nonFood = aiSortedStockItems.filter(i => i.group === 'NON-FOOD');

  document.getElementById('aiFoodCount').textContent = food.length;
  document.getElementById('aiNonFoodCount').textContent = nonFood.length;

  const makeRow = item => `
    <tr>
      <td><strong>${item.name}</strong></td>
      <td>${item.orderQty}</td>
      <td><span class="tag-pill tag-${item.group === 'FOOD' ? 'EXPIRY' : 'RESTOCK'}">${item.group === 'FOOD' ? 'EXPIRY' : 'RESTOCK'}</span></td>
      <td>
        <select class="qty-btn" onchange="switchAiStockGroup(${item.id}, this.value)">
          <option value="FOOD" ${item.group === 'FOOD' ? 'selected' : ''}>FOOD</option>
          <option value="NON-FOOD" ${item.group === 'NON-FOOD' ? 'selected' : ''}>NON-FOOD</option>
        </select>
      </td>
    </tr>
  `;

  document.getElementById('aiFoodTableBody').innerHTML = food.map(makeRow).join('');
  document.getElementById('aiNonFoodTableBody').innerHTML = nonFood.map(makeRow).join('');
}

window.switchAiStockGroup = function(id, group) {
  const found = aiSortedStockItems.find(i => i.id === id);
  if (found) {
    found.group = group;
    renderAiStockTables();
  }
};

document.getElementById('aiStockGenerateBtn').addEventListener('click', () => {
  const raw = document.getElementById('aiStockRawInput').value;
  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) {
    alert('Mag-paste muna ng mga bibilhin sa box bago pindutin ang GENERATE.');
    return;
  }
  const cleanLines = lines.filter((l, idx) => !(idx === 0 && /itemname|productname|sku/i.test(l)));
  aiSortedStockItems = cleanLines.map((line, idx) => {
    let parts = line.includes('\t') ? line.split('\t') : line.split(',');
    parts = parts.map(p => p.replace(/^"|"$/g, '').trim()).filter(Boolean);
    const name = parts[0];
    const orderQty = parts.length >= 2 ? (parseInt(parts[1], 10) || 10) : 10;
    const sku = 'DPV' + String(200000 + idx + 1);
    const group = classifyGroceryItem(name);
    return { id: idx, sku, name, orderQty, group };
  });
  renderAiStockTables();
});

document.getElementById('aiStockSampleBtn').addEventListener('click', () => {
  document.getElementById('aiStockRawInput').value = [
    'Lucky Me Pancit Canton Original, 24',
    'Safeguard Pure White 60g, 12',
    'Argentina Corned Beef 175g, 12',
    'Surf Powder Fabcon 65g, 20',
    'Nescafe Classic Stick 2g, 50',
    'Joy Dishwashing Liquid Sachet, 30',
    'Bear Brand Fortified 33g, 24',
    'Colgate Toothpaste Sachet, 15'
  ].join('\n');
});

document.getElementById('aiStockClearBtn').addEventListener('click', () => {
  document.getElementById('aiStockRawInput').value = '';
  aiSortedStockItems = [];
  renderAiStockTables();
});

document.getElementById('aiStockPushBtn').addEventListener('click', () => {
  if (!aiSortedStockItems.length) {
    alert('Pindutin muna ang ⚡ GENERATE & AI SORT bago idagdag.');
    return;
  }
  const ordered = [
    ...aiSortedStockItems.filter(i => i.group === 'FOOD'),
    ...aiSortedStockItems.filter(i => i.group === 'NON-FOOD')
  ];
  ordered.forEach(item => {
    const isFood = item.group === 'FOOD';
    groceryItems.push({
      id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
      sku: item.sku,
      name: item.name,
      category: item.group,
      orderQty: item.orderQty,
      tag: isFood ? 'EXPIRY' : 'RESTOCK',
      note: isFood ? 'PAKI CHECK NG EXPIRATION' : 'Standard Restock',
      checked: false
    });
  });
  saveStocklist();
  renderChecklist();
  renderMasterTable();
  updateOrderSummary();
  alert(`Naidagdag na ang ${ordered.length} sorted items (Food & Non-Food) sa StockList!`);
});

function buildAiStockCsv(items) {
  const header = 'SKU,ItemName,Category,OrderQty,Tag,Note';
  const rows = items.map(i => {
    const isFood = i.group === 'FOOD';
    return `"${i.sku}","${i.name.replace(/"/g, '""')}","${i.group}",${i.orderQty},"${isFood ? 'EXPIRY' : 'RESTOCK'}","${isFood ? 'PAKI CHECK NG EXPIRATION' : 'Standard Restock'}"`;
  });
  return [header, ...rows].join('\n');
}

document.getElementById('dlAiFoodCsvBtn').addEventListener('click', () => {
  const food = aiSortedStockItems.filter(i => i.group === 'FOOD');
  if (!food.length) return alert('Walang Food items na naka-sort.');
  downloadCsvFile('dpv_stocklist_FOOD.csv', buildAiStockCsv(food));
});

document.getElementById('dlAiNonFoodCsvBtn').addEventListener('click', () => {
  const nonFood = aiSortedStockItems.filter(i => i.group === 'NON-FOOD');
  if (!nonFood.length) return alert('Walang Non-Food items na naka-sort.');
  downloadCsvFile('dpv_stocklist_NONFOOD.csv', buildAiStockCsv(nonFood));
});

function downloadCsvFile(filename, content) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// Reset CSV & Grocery List in Settings
document.getElementById('resetStockCsvBtn').addEventListener('click', () => {
  if (!confirm('Sigurado ka bang buburahin ang LAHAT ng lumang .CSV at Master Grocery List items?')) return;
  groceryItems = [];
  saveStocklist();
  renderChecklist();
  renderMasterTable();
  updateOrderSummary();
  alert('Nalinis na ang lahat ng lumang .CSV at Grocery List items! Pwede ka nang mag-import ng bagong .CSV.');
});

// Send Order Summary
function updateOrderSummary() {
  meta.storeName = document.getElementById('storeNameInput').value.trim() || 'DPV POS Store';
  meta.supplierEmail = document.getElementById('supplierEmailInput').value.trim();
  saveStocklist();

  const foodOrder = groceryItems.filter(i => i.tag !== 'SKIP' && i.orderQty > 0 && i.category.toUpperCase() !== 'NON-FOOD');
  const nonFoodOrder = groceryItems.filter(i => i.tag !== 'SKIP' && i.orderQty > 0 && i.category.toUpperCase() === 'NON-FOOD');
  const doNotBuy = groceryItems.filter(i => i.tag === 'SKIP');

  const lines = [
    `PURCHASE / RESTOCK ORDER — ${meta.storeName}`,
    `Date: ${new Date().toLocaleDateString()}`,
    `----------------------------------------`,
    ...(foodOrder.length ? [
      `FOOD ITEMS (${foodOrder.length}):`,
      ...foodOrder.map((i, idx) => `${idx + 1}. ${i.name} — ${i.orderQty} pcs${i.note ? ' [' + i.note + ']' : ''}`),
      ``
    ] : []),
    ...(nonFoodOrder.length ? [
      `NON-FOOD ITEMS (${nonFoodOrder.length}):`,
      ...nonFoodOrder.map((i, idx) => `${idx + 1}. ${i.name} — ${i.orderQty} pcs${i.note ? ' [' + i.note + ']' : ''}`),
      ``
    ] : []),
    ...(doNotBuy.length ? [
      `DO NOT INCLUDE (WAG KUMUHA):`,
      ...doNotBuy.map(i => `- ${i.name}${i.note ? ' (' + i.note + ')' : ''}`),
      ``
    ] : []),
    `----------------------------------------`,
    `Powered by DPV Digital Solutions • © 2026`
  ];

  document.getElementById('orderPreviewText').value = lines.join('\n');
}

document.getElementById('storeNameInput').addEventListener('input', updateOrderSummary);
document.getElementById('supplierEmailInput').addEventListener('input', updateOrderSummary);

document.getElementById('copyOrderBtn').addEventListener('click', () => {
  const txt = document.getElementById('orderPreviewText');
  txt.select();
  navigator.clipboard?.writeText(txt.value);
  alert('Order list copied to clipboard!');
});

document.getElementById('downloadOrderTxtBtn').addEventListener('click', () => {
  const content = document.getElementById('orderPreviewText').value;
  const blob = new Blob([content], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `DPV_Restock_Order_${new Date().toISOString().slice(0, 10)}.txt`;
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById('sendEmailOrderBtn').addEventListener('click', () => {
  updateOrderSummary();
  const subject = encodeURIComponent(`Restock Order - ${meta.storeName} (${new Date().toLocaleDateString()})`);
  const body = encodeURIComponent(document.getElementById('orderPreviewText').value);
  window.location.href = `mailto:${meta.supplierEmail}?subject=${subject}&body=${body}`;
});
