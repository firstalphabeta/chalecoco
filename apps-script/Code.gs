/** ChaleCoco backend: Google Sheet as database.
 * The Products sheet uses: id | name | tagline | desc | qty | image | price | active
 * Set the admin password in Project Settings > Script properties as ADMIN_PW.
 */
const PRODUCT_SHEET = 'Products';
const PRODUCT_COLS = ['id', 'name', 'tagline', 'desc', 'qty', 'image', 'price', 'active'];
const VISIT_COLS = ['timestamp', 'event', 'session_id', 'referrer', 'path', 'product_id'];
const ORDER_COLS = ['id', 'created_at', 'item', 'quantity', 'amount', 'status'];
const SETTING_KEYS = ['whatsapp', 'instagram', 'facebook', 'tiktok'];
const DEFAULT_SETTINGS = {
  whatsapp: '233531014722',
  instagram: 'https://www.instagram.com/chalecocogh?jplx=MTIyM2dtMXhyMWZ1NQ%3D%3D&utm_source=qr',
  facebook: 'https://www.facebook.com/share/1EnE5HpKDB/?mibextid=wwXIfr',
  tiktok: 'https://www.tiktok.com/@chalecocogh?_r=1&_t=ZS-9BxeVDvFhDg'
};
const ADMIN_ALLOWED_ORIGINS = ['https://firstalphabeta.github.io', 'http://127.0.0.1:4173'];
const DEFAULT_PRODUCTS = [
  ['weekend', 'The Me-Time Weekend', 'Sip. Relax. Repeat.', 'Treat yourself to 5+ fresh coconuts and a weekend of pure refreshment.', '5+ coconuts', 'assets/couple.webp', '', true],
  ['party', 'The Family & Friends Party', 'Bring the beach to your backyard.', '50+ fresh coconuts for a crowd that loves to celebrate.', '50+ coconuts', 'assets/stall.webp', '', true],
  ['corporate', 'The Corporate Chill-Out', 'Because great teams deserve a refreshing break.', '100+ fresh coconuts to elevate your office events, offsites, and hangouts.', '100+ coconuts', 'corporate.jpg', '', true],
  ['bottles', 'The Ice-Cold Coconut Water Pack', 'Hydration, bottled and chilled.', '5+ bottles of pure, ice-cold coconut water, ready to grab and go.', '5+ bottles', 'assets/cooler.webp', '', true]
];
const out = value => ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
const okPw = pw => pw && pw === PropertiesService.getScriptProperties().getProperty('ADMIN_PW');

function productSheet() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error('Bind this Apps Script project to the ChaleCoco Google Sheet.');
  let sheet = spreadsheet.getSheetByName(PRODUCT_SHEET);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(PRODUCT_SHEET);
    sheet.appendRow(PRODUCT_COLS);
    DEFAULT_PRODUCTS.forEach(product => sheet.appendRow(product));
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(PRODUCT_COLS);
  }
  return sheet;
}

function dataSheet(name, headers) {
  const spreadsheet = SpreadsheetApp.getActive();
  let sheet = spreadsheet.getSheetByName(name);
  if (!sheet) sheet = spreadsheet.insertSheet(name);
  if (sheet.getLastRow() === 0) sheet.appendRow(headers);
  return sheet;
}

function productRows() {
  const values = productSheet().getDataRange().getValues();
  values.shift();
  return values.filter(row => row[0] !== '').map(row =>
    Object.fromEntries(PRODUCT_COLS.map((column, index) => [
      column,
      column === 'active' ? (row[index] === true || String(row[index]).toUpperCase() === 'TRUE') : String(row[index])
    ]))
  );
}

function readSettings() {
  const values = dataSheet('Settings', ['key', 'value']).getDataRange().getDisplayValues().slice(1);
  const settings = { ...DEFAULT_SETTINGS };
  values.forEach(([key, value]) => {
    if (SETTING_KEYS.includes(key)) settings[key] = value;
  });
  return settings;
}

function saveSettings(updates) {
  const settings = { ...readSettings() };
  SETTING_KEYS.forEach(key => {
    if (key in updates) settings[key] = String(updates[key] || '').trim();
  });
  if (!/^\d{8,15}$/.test(settings.whatsapp)) return { error: 'WhatsApp number must contain 8 to 15 digits.' };
  for (const key of ['instagram', 'facebook', 'tiktok']) {
    if (settings[key] && !/^https:\/\/[^\s]+$/i.test(settings[key])) {
      return { error: `${key} link must be a valid HTTPS URL or left blank.` };
    }
  }
  const sheet = dataSheet('Settings', ['key', 'value']);
  sheet.clearContents();
  sheet.appendRow(['key', 'value']);
  SETTING_KEYS.forEach(key => sheet.appendRow([key, settings[key]]));
  return { settings };
}

function readOrders() {
  const values = dataSheet('Orders', ORDER_COLS).getDataRange().getValues().slice(1);
  const timeZone = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  return values.filter(row => row[0] !== '').map(row => ({
    id: String(row[0]),
    createdAt: row[1] instanceof Date ? Utilities.formatDate(row[1], timeZone, 'yyyy-MM-dd') : String(row[1]),
    item: String(row[2]),
    quantity: String(row[3]),
    amount: String(row[4]),
    status: String(row[5])
  })).reverse();
}

function readAnalytics() {
  const sheet = dataSheet('Visits', VISIT_COLS);
  const values = sheet.getDataRange().getValues().slice(1).filter(row => row[0] !== '');
  const pageViews = values.filter(row => row[1] === 'page_view');
  const whatsappClicks = values.filter(row => row[1] === 'whatsapp_click');
  const sessions = new Set(pageViews.map(row => String(row[2])).filter(Boolean));
  const timezone = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  const formatDay = date => Utilities.formatDate(date, timezone, 'yyyy-MM-dd');
  const dailyMap = new Map();
  const productClicks = new Map();
  for (let offset = 6; offset >= 0; offset--) {
    const date = new Date();
    date.setDate(date.getDate() - offset);
    dailyMap.set(formatDay(date), { date: formatDay(date), visits: 0, whatsappClicks: 0 });
  }
  const referrers = new Map();
  values.forEach(row => {
    const date = row[0] instanceof Date ? row[0] : new Date(row[0]);
    if (Number.isNaN(date.getTime())) return;
    const day = dailyMap.get(formatDay(date));
    if (day && row[1] === 'page_view') day.visits++;
    if (day && row[1] === 'whatsapp_click') day.whatsappClicks++;
    if (row[1] === 'page_view') {
      const source = String(row[3] || 'Direct');
      referrers.set(source, (referrers.get(source) || 0) + 1);
    }
    if (row[1] === 'whatsapp_click' && row[5]) {
      const product = String(row[5]);
      productClicks.set(product, (productClicks.get(product) || 0) + 1);
    }
  });
  return {
    totalVisits: pageViews.length,
    uniqueSessions: sessions.size,
    whatsappClicks: whatsappClicks.length,
    daily: [...dailyMap.values()],
    productClicks: [...productClicks.entries()]
      .map(([product, count]) => ({ product, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
    referrers: [...referrers.entries()]
      .map(([source, count]) => ({ source, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10)
  };
}

function dashboardData() {
  return {
    products: productRows(),
    settings: readSettings(),
    analytics: readAnalytics(),
    orders: readOrders()
  };
}

function recordEvent(event, sessionId, referrer, path, productId) {
  if (!['page_view', 'whatsapp_click'].includes(event)) return { error: 'Invalid tracking event.' };
  const id = String(sessionId || '').slice(0, 80);
  if (!id) return { error: 'A temporary session identifier is required.' };
  const sheet = dataSheet('Visits', VISIT_COLS);
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    sheet.appendRow([
      new Date(), event, id, String(referrer || 'Direct').slice(0, 160),
      String(path || '/').slice(0, 160), String(productId || '').slice(0, 80)
    ]);
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

function performAdminAction_(body) {
  if (!body || !body.action) throw new Error('An admin action is required.');
  if (body.action === 'admin_load') return dashboardData();
  if (body.action === 'add') {
    const product = body.p || {};
    if (!String(product.name || '').trim()) throw new Error('Product name is required.');
    productSheet().appendRow([
      Utilities.getUuid().slice(0, 8), product.name, product.tagline || '', product.desc || '',
      product.qty || '', product.image || '', product.price || '', true
    ]);
  } else if (['update', 'delete'].includes(body.action)) {
    const sheet = productSheet();
    const ids = sheet.getRange(1, 1, sheet.getLastRow(), 1).getValues().map(row => String(row[0]));
    const index = ids.indexOf(String(body.id));
    if (index < 1) throw new Error('Product not found.');
    if (body.action === 'delete') {
      sheet.deleteRow(index + 1);
    } else {
      const product = body.p || {};
      PRODUCT_COLS.slice(1).forEach((column, offset) => {
        if (column in product) sheet.getRange(index + 1, offset + 2).setValue(product[column]);
      });
    }
  } else if (body.action === 'update_settings') {
    const result = saveSettings(body.settings || {});
    if (result.error) throw new Error(result.error);
  } else if (body.action === 'add_order') {
    const order = body.order || {};
    const quantity = Number(order.quantity);
    const amount = order.amount === '' || order.amount === undefined || order.amount === null
      ? '' : Number(order.amount);
    const status = order.status || 'New';
    if (!String(order.item || '').trim()) throw new Error('Order item is required.');
    if (!Number.isFinite(quantity) || quantity <= 0) throw new Error('Quantity must be greater than zero.');
    if (amount !== '' && (!Number.isFinite(amount) || amount < 0)) throw new Error('Amount must be zero or more.');
    if (!['New', 'Confirmed', 'Completed', 'Cancelled'].includes(status)) throw new Error('Invalid order status.');
    const date = String(order.date || '').trim();
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Order date must be a valid calendar date.');
    const timeZone = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
    const createdAt = date ? Utilities.parseDate(date, timeZone, 'yyyy-MM-dd') : new Date();
    if (date && Utilities.formatDate(createdAt, timeZone, 'yyyy-MM-dd') !== date) {
      throw new Error('Order date must be a valid calendar date.');
    }
    dataSheet('Orders', ORDER_COLS).appendRow([
      Utilities.getUuid().slice(0, 8), createdAt, String(order.item).trim(), quantity, amount, status
    ]);
  } else if (body.action === 'update_order') {
    const order = body.order || {};
    if (!['New', 'Confirmed', 'Completed', 'Cancelled'].includes(order.status)) {
      throw new Error('Invalid order status.');
    }
    const sheet = dataSheet('Orders', ORDER_COLS);
    const ids = sheet.getRange(1, 1, sheet.getLastRow(), 1).getValues().map(row => String(row[0]));
    const index = ids.indexOf(String(order.id));
    if (index < 1) throw new Error('Order not found.');
    sheet.getRange(index + 1, 6).setValue(order.status);
  } else if (body.action === 'delete_order') {
    const sheet = dataSheet('Orders', ORDER_COLS);
    const ids = sheet.getRange(1, 1, sheet.getLastRow(), 1).getValues().map(row => String(row[0]));
    const index = ids.indexOf(String(body.id));
    if (index < 1) throw new Error('Order not found.');
    sheet.deleteRow(index + 1);
  } else {
    throw new Error('Unknown action.');
  }
  return { ok: true, ...dashboardData() };
}

function doGet(e) {
  const params = e.parameter || {};
  if (params.track) {
    return out(recordEvent(params.track, params.sid, params.referrer, params.path, params.product));
  }
  const allProducts = productRows();
  const payload = {
    products: allProducts.filter(product => product.active),
    settings: readSettings()
  };
  if (params.callback) {
    if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(params.callback)) return out({ error: 'Invalid callback.' });
    const json = JSON.stringify(payload).replace(/</g, '\\u003c');
    return ContentService.createTextOutput(params.callback + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return out(payload);
}

function adminTransportOutput_(requestId, origin, result) {
  const message = JSON.stringify({ source: 'chalecoco-admin', requestId, result })
    .replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return HtmlService.createHtmlOutput(
    '<!doctype html><meta charset="utf-8"><script>window.top.postMessage(' +
      message + ',' + JSON.stringify(origin) + ');</script>'
  ).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  const params = e.parameter || {};
  if (params.transport === 'admin_rpc') {
    if (!ADMIN_ALLOWED_ORIGINS.includes(params.origin)) {
      return ContentService.createTextOutput('Admin origin is not allowed.');
    }
    let result;
    try {
      const body = JSON.parse(params.payload || '{}');
      if (!okPw(body.pw)) result = { error: 'Wrong password.' };
      else result = performAdminAction_(body);
    } catch (error) {
      result = { error: error.message };
    }
    return adminTransportOutput_(params.requestId, params.origin, result);
  }
  const body = JSON.parse(e.postData.contents);
  if (body.action === 'track') {
    return out(recordEvent(body.event, body.sessionId, body.referrer, body.path, body.productId));
  }
  if (!okPw(body.pw)) return out({ error: 'Wrong password.' });
  try {
    return out(performAdminAction_(body));
  } catch (error) {
    return out({ error: error.message });
  }
}
