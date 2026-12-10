// DPV POS — 100% Offline Point of Sale, Barcode Scanner, AI Sorter & Inventory Engine
// Powered by DPV Digital Solutions • © 2026

const STORAGE_KEYS = {
  PRODUCTS: 'dpv_pos_products_v1',
  SALES: 'dpv_pos_sales_v1',
  SETTINGS: 'dpv_pos_settings_v1'
};

const DEFAULT_PRODUCTS = [
  { id: '1', sku: '4800016644801', name: 'Lucky Me Pancit Canton Original', category: 'FOOD', price: 16.00, stock: 48, minStock: 10 },
  { id: '2', sku: '4800092110511', name: 'Argentina Corned Beef 175g', category: 'FOOD', price: 42.00, stock: 24, minStock: 6 },
  { id: '3', sku: '4800361390804', name: 'Nescafe Classic Stick 2g', category: 'FOOD', price: 4.00, stock: 120, minStock: 20 },
  { id: '4', sku: '4800016123456', name: 'Bear Brand Fortified 33g', category: 'FOOD', price: 14.00, stock: 35, minStock: 10 },
  { id: '5', sku: '4806502720112', name: 'Silver Swan Soy Sauce 385ml', category: 'FOOD', price: 24.00, stock: 18, minStock: 5 },
  { id: '6', sku: '4800888145123', name: 'Safeguard Pure White 60g', category: 'NON-FOOD', price: 25.00, stock: 4, minStock: 5 }
];

const DEFAULT_SETTINGS = {
  storeName: 'DPV POS Store',
  storeAddress: 'Philippines',
  receiptNote: 'Salamat sa inyong pagbili!',
  paperWidth: '58mm'
};

const storedProductsRaw = localStorage.getItem(STORAGE_KEYS.PRODUCTS);
let products = storedProductsRaw !== null ? JSON.parse(storedProductsRaw) : DEFAULT_PRODUCTS;
let sales = JSON.parse(localStorage.getItem(STORAGE_KEYS.SALES)) || [];
let settings = { ...DEFAULT_SETTINGS, ...(JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS)) || {}) };
let cart = [];

function saveAll() {
  localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
  localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify(sales));
  localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
}

function formatPHP(amount) {
  return '₱' + Number(amount || 0).toFixed(2);
}

// Splash screen & Offline SW
window.addEventListener('DOMContentLoaded', () => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  setTimeout(() => {
    const splash = document.getElementById('splashScreen');
    if (splash) splash.classList.add('fade-out');
  }, 850);

  applySettingsUI();
  renderCategories();
  renderPosProducts();
  renderInventoryTable();
  renderSalesHistory();
});

// Tabs
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
  });
});

// Categories & POS Grid
function renderCategories() {
  const select = document.getElementById('categoryFilter');
  const cats = ['ALL', ...new Set(products.map(p => p.category))];
  select.innerHTML = cats.map(c => `<option value="${c}">${c === 'ALL' ? 'All Categories' : c}</option>`).join('');
}

function renderPosProducts() {
  const query = document.getElementById('posSearch').value.toLowerCase().trim();
  const cat = document.getElementById('categoryFilter').value;
  const grid = document.getElementById('productGrid');

  if (products.length === 0) {
    grid.innerHTML = '<p class="muted-text" style="grid-column:1/-1;">Walang produkto sa listahan. Pumunta sa <strong>⚡ AI Sorter</strong> o <strong>Inventory → Import CSV</strong>.</p>';
    return;
  }

  const filtered = products.filter(p => {
    const matchesCat = cat === 'ALL' || p.category === cat;
    const matchesQuery = p.name.toLowerCase().includes(query) || p.sku.toLowerCase().includes(query);
    return matchesCat && matchesQuery;
  });

  grid.innerHTML = filtered.map(p => `
    <div class="product-card ${p.stock <= 0 ? 'out-of-stock' : ''}" onclick="addToCart('${p.id}')">
      <div>
        <div class="prod-cat">${p.category}</div>
        <div class="prod-title">${p.name}</div>
      </div>
      <div class="prod-meta">
        <span class="prod-price">${formatPHP(p.price)}</span>
        <span class="${p.stock <= p.minStock ? 'badge-low' : 'muted-text'}">Stock: ${p.stock}</span>
      </div>
    </div>
  `).join('');
}

const posSearchInput = document.getElementById('posSearch');
posSearchInput.addEventListener('input', renderPosProducts);
// USB Barcode Gun instant add on Enter
posSearchInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    const code = posSearchInput.value.trim();
    if (!code) return;
    const exactMatch = products.find(p => p.sku.toLowerCase() === code.toLowerCase());
    if (exactMatch) {
      addToCart(exactMatch.id);
      posSearchInput.value = '';
      renderPosProducts();
    }
  }
});
document.getElementById('categoryFilter').addEventListener('change', renderPosProducts);

// Camera & Manual Barcode Scanner
let scannerStream = null;
let scannerInterval = null;
const scannerModal = document.getElementById('scannerModal');

document.getElementById('openScannerBtn').addEventListener('click', async () => {
  scannerModal.classList.remove('hidden');
  const video = document.getElementById('scannerVideo');
  const statusEl = document.getElementById('scannerStatus');
  const manualInput = document.getElementById('manualBarcodeInput');
  manualInput.value = '';
  setTimeout(() => manualInput.focus(), 100);

  try {
    scannerStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    video.srcObject = scannerStream;
    await video.play();

    if ('BarcodeDetector' in window) {
      const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'] });
      statusEl.textContent = 'Camera ready — Itapat ang barcode sa frame.';
      scannerInterval = setInterval(async () => {
        try {
          const barcodes = await detector.detect(video);
          if (barcodes.length > 0) {
            handleScannedCode(barcodes[0].rawValue);
          }
        } catch {}
      }, 400);
    } else {
      statusEl.textContent = 'Camera active (gamitin ang USB scanner o i-type ang barcode sa ibaba).';
    }
  } catch {
    statusEl.textContent = 'Walang camera access — gamitin ang USB barcode scanner o manual input sa ibaba.';
  }
});

function stopScanner() {
  if (scannerInterval) {
    clearInterval(scannerInterval);
    scannerInterval = null;
  }
  if (scannerStream) {
    scannerStream.getTracks().forEach(t => t.stop());
    scannerStream = null;
  }
  scannerModal.classList.add('hidden');
}

function handleScannedCode(code) {
  const clean = String(code || '').trim();
  if (!clean) return;
  const matched = products.find(p => p.sku.toLowerCase() === clean.toLowerCase());
  if (matched) {
    addToCart(matched.id);
    stopScanner();
  } else {
    document.getElementById('scannerStatus').textContent = `Hindi nakita ang SKU: ${clean}`;
  }
}

document.getElementById('manualBarcodeInput').addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    handleScannedCode(e.target.value);
    e.target.value = '';
  }
});

document.getElementById('closeScannerModalBtn').addEventListener('click', stopScanner);

// Cart Logic
window.addToCart = function(productId) {
  const product = products.find(p => p.id === productId);
  if (!product || product.stock <= 0) return;

  const existing = cart.find(item => item.id === productId);
  if (existing) {
    if (existing.qty < product.stock) {
      existing.qty += 1;
    } else {
      alert('Insufficient stock available.');
    }
  } else {
    cart.push({ id: product.id, name: product.name, price: product.price, qty: 1 });
  }
  renderCart();
};

window.updateCartQty = function(productId, delta) {
  const item = cart.find(c => c.id === productId);
  const product = products.find(p => p.id === productId);
  if (!item || !product) return;

  const nextQty = item.qty + delta;
  if (nextQty <= 0) {
    cart = cart.filter(c => c.id !== productId);
  } else if (nextQty <= product.stock) {
    item.qty = nextQty;
  }
  renderCart();
};

function getCartTotal() {
  return cart.reduce((sum, item) => sum + item.price * item.qty, 0);
}

function renderCart() {
  const container = document.getElementById('cartItems');
  container.innerHTML = cart.length === 0
    ? '<p class="muted-text">No items in order.</p>'
    : cart.map(item => `
      <div class="cart-item">
        <div>
          <strong>${item.name}</strong>
          <div class="muted-text">${formatPHP(item.price)} × ${item.qty}</div>
        </div>
        <div class="qty-controls">
          <button class="qty-btn" onclick="updateCartQty('${item.id}', -1)">-</button>
          <span>${item.qty}</span>
          <button class="qty-btn" onclick="updateCartQty('${item.id}', 1)">+</button>
        </div>
      </div>
    `).join('');

  const totalCount = cart.reduce((sum, i) => sum + i.qty, 0);
  const totalAmt = getCartTotal();
  document.getElementById('cartCount').textContent = totalCount;
  document.getElementById('cartTotal').textContent = formatPHP(totalAmt);
  updateChangeDisplay();
}

function updateChangeDisplay() {
  const total = getCartTotal();
  const cash = parseFloat(document.getElementById('cashInput').value) || 0;
  const change = Math.max(0, cash - total);
  document.getElementById('changeAmount').textContent = formatPHP(change);
}

document.getElementById('cashInput').addEventListener('input', updateChangeDisplay);

document.querySelectorAll('.quick-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const val = btn.dataset.amt;
    document.getElementById('cashInput').value = val === 'exact' ? getCartTotal().toFixed(2) : val;
    updateChangeDisplay();
  });
});

document.getElementById('clearCartBtn').addEventListener('click', () => {
  cart = [];
  document.getElementById('cashInput').value = '';
  renderCart();
});

// Checkout
document.getElementById('checkoutBtn').addEventListener('click', () => {
  if (cart.length === 0) {
    alert('Cart is empty.');
    return;
  }
  const total = getCartTotal();
  const cash = parseFloat(document.getElementById('cashInput').value) || 0;
  if (cash < total) {
    alert('Cash tendered is less than total amount.');
    return;
  }

  cart.forEach(item => {
    const prod = products.find(p => p.id === item.id);
    if (prod) prod.stock = Math.max(0, prod.stock - item.qty);
  });

  const tx = {
    receiptNo: 'DPV-' + Date.now().toString().slice(-6),
    date: new Date().toLocaleString(),
    dateIso: new Date().toISOString().slice(0, 10),
    items: [...cart],
    total,
    cash,
    change: cash - total
  };

  sales.unshift(tx);
  saveAll();

  cart = [];
  document.getElementById('cashInput').value = '';
  renderCart();
  renderPosProducts();
  renderInventoryTable();
  renderSalesHistory();
  showReceipt(tx);
});

function showReceipt(tx) {
  const paper = document.getElementById('receiptPrintable');
  paper.style.maxWidth = settings.paperWidth === '80mm' ? '340px' : '240px';
  paper.style.margin = '0 auto';
  paper.innerHTML = `
    <div style="text-align:center;">
      <strong>${settings.storeName}</strong><br/>
      <span>${settings.storeAddress}</span><br/>
      <span>Receipt: ${tx.receiptNo}</span><br/>
      <span>${tx.date}</span>
    </div>
    <hr style="margin:8px 0;border-top:1px dashed #333;"/>
    ${tx.items.map(i => `
      <div style="display:flex;justify-content:space-between;">
        <span>${i.qty}x ${i.name}</span>
        <span>${formatPHP(i.price * i.qty)}</span>
      </div>
    `).join('')}
    <hr style="margin:8px 0;border-top:1px dashed #333;"/>
    <div style="display:flex;justify-content:space-between;font-weight:bold;">
      <span>TOTAL:</span><span>${formatPHP(tx.total)}</span>
    </div>
    <div style="display:flex;justify-content:space-between;">
      <span>CASH:</span><span>${formatPHP(tx.cash)}</span>
    </div>
    <div style="display:flex;justify-content:space-between;">
      <span>CHANGE:</span><span>${formatPHP(tx.change)}</span>
    </div>
    <hr style="margin:8px 0;border-top:1px dashed #333;"/>
    <div style="text-align:center;font-size:0.75rem;">
      ${settings.receiptNote}<br/>
      Powered by DPV Digital Solutions • © 2026
    </div>
  `;
  document.getElementById('receiptModal').classList.remove('hidden');
}

document.getElementById('printReceiptBtn').addEventListener('click', () => window.print());
document.getElementById('closeReceiptModalBtn').addEventListener('click', () => {
  document.getElementById('receiptModal').classList.add('hidden');
});

// Inventory Table & CRUD
function renderInventoryTable() {
  const tbody = document.getElementById('inventoryTableBody');
  if (products.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:#9cb5aa;padding:1.25rem;">Malinis ang inventory. Mag-import ng bagong .CSV o gamitin ang ⚡ AI Sorter tab.</td></tr>';
    return;
  }
  tbody.innerHTML = products.map(p => {
    const isLow = p.stock <= p.minStock;
    return `
      <tr>
        <td>${p.sku}</td>
        <td><strong>${p.name}</strong></td>
        <td>${p.category}</td>
        <td>${formatPHP(p.price)}</td>
        <td>${p.stock}</td>
        <td>${p.minStock}</td>
        <td><span class="${isLow ? 'badge-low' : 'badge-ok'}">${isLow ? 'LOW STOCK' : 'IN STOCK'}</span></td>
        <td>
          <button class="qty-btn" onclick="editProduct('${p.id}')">✎</button>
          <button class="btn-danger-sm" onclick="deleteProduct('${p.id}')">Del</button>
        </td>
      </tr>
    `;
  }).join('');
}

const productModal = document.getElementById('productModal');
document.getElementById('openAddProductModalBtn').addEventListener('click', () => {
  document.getElementById('productForm').reset();
  document.getElementById('prodId').value = '';
  document.getElementById('productModalTitle').textContent = 'Add New Product';
  productModal.classList.remove('hidden');
});

document.getElementById('closeProductModalBtn').addEventListener('click', () => {
  productModal.classList.add('hidden');
});

window.editProduct = function(id) {
  const p = products.find(item => item.id === id);
  if (!p) return;
  document.getElementById('prodId').value = p.id;
  document.getElementById('prodSku').value = p.sku;
  document.getElementById('prodName').value = p.name;
  document.getElementById('prodCategory').value = p.category;
  document.getElementById('prodPrice').value = p.price;
  document.getElementById('prodStock').value = p.stock;
  document.getElementById('prodMinStock').value = p.minStock;
  document.getElementById('productModalTitle').textContent = 'Edit Product';
  productModal.classList.remove('hidden');
};

window.deleteProduct = function(id) {
  if (!confirm('Delete this product?')) return;
  products = products.filter(p => p.id !== id);
  saveAll();
  renderCategories();
  renderPosProducts();
  renderInventoryTable();
  renderSalesHistory();
};

document.getElementById('productForm').addEventListener('submit', e => {
  e.preventDefault();
  const id = document.getElementById('prodId').value;
  const entry = {
    id: id || Date.now().toString(),
    sku: document.getElementById('prodSku').value.trim(),
    name: document.getElementById('prodName').value.trim(),
    category: document.getElementById('prodCategory').value.trim(),
    price: parseFloat(document.getElementById('prodPrice').value),
    stock: parseInt(document.getElementById('prodStock').value, 10),
    minStock: parseInt(document.getElementById('prodMinStock').value, 10)
  };

  if (id) {
    const idx = products.findIndex(p => p.id === id);
    if (idx !== -1) products[idx] = entry;
  } else {
    products.push(entry);
  }

  saveAll();
  productModal.classList.add('hidden');
  renderCategories();
  renderPosProducts();
  renderInventoryTable();
  renderSalesHistory();
});

// CSV Sync (Compatible with DPV StockList)
document.getElementById('exportInventoryCsvBtn').addEventListener('click', () => {
  const headers = ['SKU,ProductName,Category,Price,Stock,MinStock,Status'];
  const rows = products.map(p =>
    `"${p.sku}","${p.name.replace(/"/g, '""')}","${p.category}",${p.price},${p.stock},${p.minStock},${p.stock <= p.minStock ? 'RESTOCK' : 'OK'}`
  );
  downloadFile('dpv_pos_inventory_sync.csv', [headers, ...rows].join('\n'), 'text/csv');
});

document.getElementById('importInventoryCsvInput').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = evt => {
    const lines = evt.target.result.split(/\r?\n/).slice(1).filter(Boolean);
    lines.forEach(line => {
      const cols = line.split(',').map(c => c.replace(/^"|"$/g, '').trim());
      if (cols.length >= 5) {
        const [sku, name, category, price, stock, minStock] = cols;
        const existing = products.find(p => p.sku === sku);
        if (existing) {
          existing.name = name;
          existing.category = category;
          existing.price = parseFloat(price) || existing.price;
          existing.stock = parseInt(stock, 10) || 0;
          existing.minStock = parseInt(minStock, 10) || 5;
        } else {
          products.push({
            id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
            sku, name, category,
            price: parseFloat(price) || 0,
            stock: parseInt(stock, 10) || 0,
            minStock: parseInt(minStock, 10) || 5
          });
        }
      }
    });
    saveAll();
    renderCategories();
    renderPosProducts();
    renderInventoryTable();
    renderSalesHistory();
    e.target.value = '';
    alert('CSV Inventory imported successfully!');
  };
  reader.readAsText(file);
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

function classifyProduct(name) {
  const lower = name.toLowerCase();
  for (const kw of NON_FOOD_KEYWORDS) {
    if (lower.includes(kw)) return 'NON-FOOD';
  }
  if (/\b(ml|liter|l)\b/.test(lower) && /(soap|wash|shampoo|lotion|bleach|cleaner|alcohol|cologne|fabcon)/.test(lower)) {
    return 'NON-FOOD';
  }
  return 'FOOD';
}

let aiSortedItems = [];

function renderAiPosTables() {
  const food = aiSortedItems.filter(i => i.group === 'FOOD');
  const nonFood = aiSortedItems.filter(i => i.group === 'NON-FOOD');

  document.getElementById('aiPosFoodCount').textContent = food.length;
  document.getElementById('aiPosNonFoodCount').textContent = nonFood.length;

  const makeRow = item => `
    <tr>
      <td><strong>${item.name}</strong></td>
      <td>${formatPHP(item.price)}</td>
      <td>${item.stock}</td>
      <td>
        <select class="qty-btn" onchange="switchAiPosGroup(${item.id}, this.value)">
          <option value="FOOD" ${item.group === 'FOOD' ? 'selected' : ''}>FOOD</option>
          <option value="NON-FOOD" ${item.group === 'NON-FOOD' ? 'selected' : ''}>NON-FOOD</option>
        </select>
      </td>
    </tr>
  `;

  document.getElementById('aiPosFoodBody').innerHTML = food.map(makeRow).join('');
  document.getElementById('aiPosNonFoodBody').innerHTML = nonFood.map(makeRow).join('');
}

window.switchAiPosGroup = function(id, group) {
  const found = aiSortedItems.find(i => i.id === id);
  if (found) {
    found.group = group;
    renderAiPosTables();
  }
};

document.getElementById('aiGenerateBtn').addEventListener('click', () => {
  const raw = document.getElementById('aiRawInput').value;
  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) {
    alert('Mag-paste muna ng listahan ng paninda bago pindutin ang GENERATE.');
    return;
  }
  const cleanLines = lines.filter((l, idx) => !(idx === 0 && /productname|itemname|sku/i.test(l)));
  aiSortedItems = cleanLines.map((line, idx) => {
    let parts = line.includes('\t') ? line.split('\t') : line.split(',');
    parts = parts.map(p => p.replace(/^"|"$/g, '').trim()).filter(Boolean);
    let sku = '';
    let name = '';
    let price = 0;
    let stock = 10;

    if (parts.length >= 4 && /^\d{6,}$/.test(parts[0])) {
      sku = parts[0];
      name = parts[1];
      price = parseFloat(parts[2]) || 0;
      stock = parseInt(parts[3], 10) || 10;
    } else if (parts.length >= 3) {
      name = parts[0];
      price = parseFloat(parts[1]) || 0;
      stock = parseInt(parts[2], 10) || 10;
    } else if (parts.length === 2) {
      name = parts[0];
      price = parseFloat(parts[1]) || 0;
    } else {
      name = parts[0];
    }
    if (!sku) sku = 'DPV' + String(100000 + idx + 1);
    return { id: idx, sku, name, price, stock, group: classifyProduct(name) };
  });
  renderAiPosTables();
});

document.getElementById('aiLoadSampleBtn').addEventListener('click', () => {
  document.getElementById('aiRawInput').value = [
    'Lucky Me Pancit Canton Original, 16, 48',
    'Safeguard Pure White 60g, 25, 12',
    'Argentina Corned Beef 175g, 42, 24',
    'Surf Powder Fabcon 65g, 15, 30',
    'Nescafe Classic Stick 2g, 4, 120',
    'Joy Dishwashing Liquid Sachet, 12, 40',
    'Bear Brand Fortified 33g, 14, 35',
    'Colgate Toothpaste Sachet, 10, 25'
  ].join('\n');
});

document.getElementById('aiClearBtn').addEventListener('click', () => {
  document.getElementById('aiRawInput').value = '';
  aiSortedItems = [];
  renderAiPosTables();
});

document.getElementById('aiPushToPosBtn').addEventListener('click', () => {
  if (!aiSortedItems.length) {
    alert('Pindutin muna ang ⚡ GENERATE & AI SORT bago idagdag.');
    return;
  }
  const ordered = [
    ...aiSortedItems.filter(i => i.group === 'FOOD'),
    ...aiSortedItems.filter(i => i.group === 'NON-FOOD')
  ];
  ordered.forEach(item => {
    products.push({
      id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
      sku: item.sku,
      name: item.name,
      category: item.group,
      price: item.price,
      stock: item.stock,
      minStock: 5
    });
  });
  saveAll();
  renderCategories();
  renderPosProducts();
  renderInventoryTable();
  renderSalesHistory();
  alert(`Naidagdag na ang ${ordered.length} sorted items (Food & Non-Food) sa POS Inventory!`);
});

function buildAiCsv(items) {
  const header = 'SKU,ProductName,Category,Price,Stock,MinStock,Status';
  const rows = items.map(i =>
    `"${i.sku}","${i.name.replace(/"/g, '""')}","${i.group}",${i.price.toFixed(2)},${i.stock},5,${i.stock <= 5 ? 'RESTOCK' : 'OK'}`
  );
  return [header, ...rows].join('\n');
}

document.getElementById('dlAiPosFoodBtn').addEventListener('click', () => {
  const food = aiSortedItems.filter(i => i.group === 'FOOD');
  if (!food.length) return alert('Walang Food items na naka-sort.');
  downloadFile('dpv_pos_FOOD.csv', buildAiCsv(food), 'text/csv');
});

document.getElementById('dlAiPosNonFoodBtn').addEventListener('click', () => {
  const nonFood = aiSortedItems.filter(i => i.group === 'NON-FOOD');
  if (!nonFood.length) return alert('Walang Non-Food items na naka-sort.');
  downloadFile('dpv_pos_NONFOOD.csv', buildAiCsv(nonFood), 'text/csv');
});

// Sales History & KPIs
function renderSalesHistory() {
  const todayIso = new Date().toISOString().slice(0, 10);
  const todayTotal = sales
    .filter(s => s.dateIso === todayIso)
    .reduce((sum, s) => sum + s.total, 0);
  const lowCount = products.filter(p => p.stock <= p.minStock).length;

  document.getElementById('todaySalesKpi').textContent = formatPHP(todayTotal);
  document.getElementById('totalTxKpi').textContent = sales.length;
  document.getElementById('lowStockKpi').textContent = lowCount;

  const tbody = document.getElementById('salesTableBody');
  tbody.innerHTML = sales.map((s, idx) => `
    <tr>
      <td><strong>${s.receiptNo}</strong></td>
      <td>${s.date}</td>
      <td>${s.items.reduce((sum, i) => sum + i.qty, 0)} item(s)</td>
      <td>${formatPHP(s.total)}</td>
      <td>${formatPHP(s.cash)}</td>
      <td>${formatPHP(s.change)}</td>
      <td><button class="qty-btn" onclick="viewPastReceipt(${idx})">View</button></td>
    </tr>
  `).join('');
}

window.viewPastReceipt = function(index) {
  if (sales[index]) showReceipt(sales[index]);
};

document.getElementById('exportSalesCsvBtn').addEventListener('click', () => {
  const headers = ['ReceiptNo,Date,Total,Cash,Change'];
  const rows = sales.map(s => `"${s.receiptNo}","${s.date}",${s.total},${s.cash},${s.change}`);
  downloadFile('dpv_pos_sales_report.csv', [headers, ...rows].join('\n'), 'text/csv');
});

document.getElementById('clearSalesBtn').addEventListener('click', () => {
  if (!confirm('Clear all sales history?')) return;
  sales = [];
  saveAll();
  renderSalesHistory();
});

// Settings, JSON Backup & CSV Reset
function applySettingsUI() {
  document.getElementById('headerStoreName').textContent = settings.storeName;
  document.getElementById('settingStoreName').value = settings.storeName;
  document.getElementById('settingStoreAddress').value = settings.storeAddress;
  document.getElementById('settingReceiptNote').value = settings.receiptNote;
  document.getElementById('settingPaperWidth').value = settings.paperWidth || '58mm';
}

document.getElementById('saveSettingsBtn').addEventListener('click', () => {
  settings.storeName = document.getElementById('settingStoreName').value.trim() || 'DPV POS Store';
  settings.storeAddress = document.getElementById('settingStoreAddress').value.trim() || 'Philippines';
  settings.receiptNote = document.getElementById('settingReceiptNote').value.trim() || 'Salamat sa pagbili!';
  settings.paperWidth = document.getElementById('settingPaperWidth').value;
  saveAll();
  applySettingsUI();
  alert('Store settings saved!');
});

document.getElementById('resetCsvDataBtn').addEventListener('click', () => {
  if (!confirm('Sigurado ka bang buburahin ang LAHAT ng produkto at lumang .CSV data? Magiging malinis ang inventory para sa bagong .CSV.')) return;
  products = [];
  cart = [];
  saveAll();
  renderCart();
  renderCategories();
  renderPosProducts();
  renderInventoryTable();
  renderSalesHistory();
  alert('Nalinis na ang lahat ng lumang .CSV / Inventory data! Pwede ka nang mag-import ng bagong .CSV.');
});

document.getElementById('backupJsonBtn').addEventListener('click', () => {
  const payload = JSON.stringify({ products, sales, settings }, null, 2);
  downloadFile('dpv_pos_full_backup.json', payload, 'application/json');
});

document.getElementById('restoreJsonInput').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = evt => {
    try {
      const data = JSON.parse(evt.target.result);
      if (data.products) products = data.products;
      if (data.sales) sales = data.sales;
      if (data.settings) settings = data.settings;
      saveAll();
      applySettingsUI();
      renderCategories();
      renderPosProducts();
      renderInventoryTable();
      renderSalesHistory();
      alert('Backup restored successfully!');
    } catch {
      alert('Invalid backup file.');
    }
  };
  reader.readAsText(file);
});

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
