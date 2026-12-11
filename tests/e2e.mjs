// ชุดทดสอบกดจริง (Playwright): เปิดแอปในเบราว์เซอร์ขนาด iPhone แล้วกดแบบคนใช้
// หลังบ้านเป็นของจำลอง (tests/fake-backend.mjs) ไม่แตะ Google Sheet จริง
// รันเอง: npm i --no-save playwright && npx playwright install chromium && node tests/e2e.mjs
// เพิ่มเคส: แก้บั๊กอะไร ให้เขียนเคสที่กดซ้ำบั๊กนั้นไว้ด้านล่าง บั๊กเดิมจะไม่กลับมา
import { chromium, devices } from 'playwright';
import http from 'node:http';
import vm from 'node:vm';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBackend, beDate } from './fake-backend.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = join(ROOT, 'tests', 'shots'); // ภาพหน้าจอตอนเคสพัง (Action แนบให้ดาวน์โหลด)

// ---------- เปิดเว็บจากไฟล์ใน repo ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = join(ROOT, p);
  if (!f.startsWith(ROOT) || !existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' });
  r.end(readFileSync(f));
}).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));
const APP = `http://127.0.0.1:${server.address().port}/?k=test`;

const browser = await chromium.launch();

// เปิดแอปใหม่ 1 ครั้งต่อเคส (ข้อมูลจำลองเริ่มใหม่ทุกเคส)
// opt.delay = {ชื่อคำสั่ง: ms} หน่วงคำตอบหลังบ้านเฉพาะคำสั่งนั้น · opt.dropFirst = ชื่อคำสั่งที่ "ลงชีตแล้วแต่คำตอบหาย" ครั้งแรก (จำลองเน็ตหลุด)
async function openApp(opt = {}) {
  const be = createBackend(opt.setup);
  const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'th-TH', timezoneId: 'Asia/Bangkok' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000); // หาปุ่มไม่เจอภายใน 8 วิ = พัง (ไม่ต้องรอ 30 วิ)
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const confirms = []; // กล่องถาม "ถูกต้องไหม?" (confirm) = กดตกลงให้ และจดข้อความไว้ตรวจ · alert = นับเป็น error
  page.on('dialog', (d) => { if (d.type() === 'confirm') confirms.push(d.message()); else errors.push(`แอปเด้งข้อความ: ${d.message()}`); d.accept(); });
  const dropped = new Set();
  await ctx.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    if (u.hostname === 'script.google.com') {
      const body = JSON.parse(route.request().postData() || '{}');
      const res = be.handle(body);
      const wait = opt.delay && opt.delay[body.fn];
      if (wait) await new Promise((ok) => setTimeout(ok, wait));
      if (opt.dropFirst === body.fn && !dropped.has(body.fn)) { dropped.add(body.fn); return route.abort('internetdisconnected'); }
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(res) });
    }
    if (u.hostname === 'cdn.jsdelivr.net') return route.continue(); // Bootstrap (หน้าต่าง/Modal ต้องใช้)
    if (u.hostname === 'cdnjs.cloudflare.com' && u.pathname.includes('/leaflet/')) return route.continue(); // Leaflet (เคสแผนที่ไร่) · ภาพแผนที่ยังตัดทิ้ง
    return route.abort(); // เว็บภายนอกอื่น (ฟอนต์ อากาศ แผนที่ ราคา) ไม่ใช้ในเทสต์ · ตัดทิ้งให้เร็วและไม่พังเพราะเว็บอื่นล่ม
  });
  // opt.storage = {key: value} ใส่ localStorage ก่อนเปิดแอป (จำลองของที่ค้างในเครื่องจากครั้งก่อน)
  if (opt.storage) await ctx.addInitScript((kv) => { if (!sessionStorage.getItem('__seeded')) { Object.entries(kv).forEach(([k, v]) => localStorage.setItem(k, v)); sessionStorage.setItem('__seeded', '1'); } }, opt.storage);
  await page.goto(APP);
  await page.waitForFunction(() => typeof gData !== 'undefined' && gData.plots && gData.plots.length === 2, null, { timeout: 15000 }); // โหลดข้อมูลจำลองเสร็จ
  return { be, ctx, page, errors, confirms };
}

// แตะแบบคน: เลื่อนให้อยู่กลางจอก่อน (Playwright เลื่อนชิดขอบบน → ไปอยู่ใต้แถบหัวที่ค้างอยู่ → กดไม่โดน = เทสต์พังมั่ว)
async function tap(loc) {
  await loc.waitFor({ state: 'visible' });
  await loc.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await loc.click();
}

// เส้นทางหลัก: แท็บแปลง → แตะแปลง → "+ จดงานแปลงนี้" → ฟอร์ม (ขึ้นน้ำเป็นค่าเริ่ม)
async function openForm(page, plotName) {
  await tap(page.locator('.tab-btn[data-tab="all"]'));
  await tap(page.locator('.plot-row', { hasText: plotName }));
  await tap(page.getByText('+ จดงานแปลงนี้'));
  await page.locator('#actModal.show').waitFor();
  expect(await page.locator('#btn_g_water.active').count() === 1, 'ฟอร์มไม่ได้เลือก "ขึ้นน้ำ" เป็นค่าเริ่ม');
}
const tickWorker = (page, name) => tap(page.locator('#actModal label', { hasText: name }));
async function openWaterForm(page, plotName) {
  await openForm(page, plotName);
  await tickWorker(page, 'สมชาย');
}
// ฟอร์มฉีดยา: เลือกยา + จำนวนถัง (ยา Becano ในข้อมูลจำลอง: 20 ml/ถัง สต็อก 1,000 ml)
async function openChemForm(page, plotName, tanks) {
  await openForm(page, plotName);
  await tap(page.locator('#btn_g_chem'));
  await tap(page.locator('#actModal label', { hasText: 'Becano' }));
  await page.locator('#chem_qty').fill(String(tanks));
  await tickWorker(page, 'สมชาย');
}
const stockOf = (be, name) => Number(be.state.inventory.find((i) => i.name === name).stock);
const saveAndClose = async (page) => { await tap(page.locator('#btnSaveAct')); await page.locator('#actModal').waitFor({ state: 'hidden', timeout: 10000 }); };

// ---------- เคส ----------
const cases = [];
const test = (name, fn, opt) => cases.push({ name, fn, opt });
const expect = (ok, msg) => { if (!ok) throw new Error(msg); };

test('เปิดแอปได้ ไม่มี error · เห็นแปลงครบ', async ({ page, errors }) => {
  await tap(page.locator('.tab-btn[data-tab="all"]'));
  await page.getByText('ทดสอบ หน้าบ้าน').first().waitFor();
  await page.getByText('ทดสอบ หลังโรงเรือน').first().waitFor();
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
});

test('จดงานขึ้นน้ำจากหน้าแปลง → ส่งหลังบ้านครั้งเดียว ข้อมูลถูก หน้าต่างปิด', async ({ page, be, errors }) => {
  await openWaterForm(page, 'ทดสอบ หน้าบ้าน');
  await page.locator('#btnSaveAct').click();
  await page.locator('#actModal').waitFor({ state: 'hidden', timeout: 10000 });
  expect(be.count('saveActivities') === 1, `ส่งบันทึก ${be.count('saveActivities')} ครั้ง (ต้อง 1)`);
  const p = be.calls.find((c) => c.fn === 'saveActivities').args[0];
  expect(JSON.stringify(p.plotIds) === '["P01"]', `แปลงที่ส่ง ${JSON.stringify(p.plotIds)} (ต้อง P01)`);
  expect(p.activity_group === 'ขึ้นน้ำ', `กลุ่มงาน ${p.activity_group}`);
  expect(p.operator.includes('สมชาย'), `คนทำ "${p.operator}" (ต้องมี สมชาย)`);
  expect(p.custom_date === be.state.today, `วันที่ ${p.custom_date} (ต้องเป็นวันนี้ ${be.state.today})`);
  expect(be.state.activities.length === 1, `ในชีตมี ${be.state.activities.length} แถว (ต้อง 1)`);
  const inApp = await page.evaluate(() => gData.activities.length);
  expect(inApp === 1, `แอปเห็นงาน ${inApp} รายการ (ต้อง 1)`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
});

test('กดบันทึกรัว ๆ ตอนเน็ตช้า → ลงครั้งเดียว', async ({ page, be, errors }) => {
  await openWaterForm(page, 'ทดสอบ หน้าบ้าน');
  const btn = page.locator('#btnSaveAct');
  await btn.click();
  const off = await btn.isDisabled(); // ปุ่มต้องถูกปิดทันทีระหว่างรอ
  await btn.click({ force: true, timeout: 1000 }).catch(() => {});
  await btn.click({ force: true, timeout: 1000 }).catch(() => {});
  await page.locator('#actModal').waitFor({ state: 'hidden', timeout: 10000 });
  expect(off, 'ปุ่มบันทึกไม่ถูกปิดระหว่างรอหลังบ้าน');
  expect(be.count('saveActivities') === 1, `ส่งบันทึก ${be.count('saveActivities')} ครั้ง (ต้อง 1)`);
  expect(be.state.activities.length === 1, `ในชีตมี ${be.state.activities.length} แถว (ต้อง 1)`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, { delay: { saveActivities: 1500 } });

test('เน็ตหลุดตอนบันทึก (ลงชีตแล้ว) แล้วกดบันทึกอีกครั้ง → ไม่ลงซ้ำ และบอกผู้ใช้', async ({ page, be, errors }) => {
  await openWaterForm(page, 'ทดสอบ หน้าบ้าน');
  // ครั้งแรก: หลังบ้านลงแล้ว แต่คำตอบไม่กลับ → แอปต้องเด้งแจ้ง และหน้าต่างยังเปิดให้กดใหม่
  const [dlg] = await Promise.all([page.waitForEvent('dialog', { timeout: 15000 }), page.locator('#btnSaveAct').click()]);
  expect(dlg.message().includes('เชื่อมต่อไม่ได้'), `ข้อความที่แจ้ง: "${dlg.message()}" (ต้องบอกว่าเชื่อมต่อไม่ได้)`);
  await page.waitForFunction(() => !document.getElementById('btnSaveAct').disabled, null, { timeout: 15000 });
  errors.length = 0;
  await expectVisible(page, '#actModal.show', 'หน้าต่างบันทึกปิดไปเอง ทั้งที่บันทึกไม่สำเร็จ');
  // จดทุกข้อความในแถบแจ้ง (แถบซ่อนเองใน 3 วิ เครื่องช้าอาจมองไม่ทัน)
  await page.evaluate(() => { window.__toasts = []; const t = document.getElementById('syncToast'); new MutationObserver(() => window.__toasts.push(t.innerText)).observe(t, { childList: true, characterData: true, subtree: true }); });
  await page.locator('#btnSaveAct').click(); // กดใหม่ด้วยข้อมูลเดิม
  await page.waitForFunction(() => window.__toasts.some((s) => s.includes('งานนี้บันทึกไปแล้วเมื่อสักครู่ ไม่ลงซ้ำ')), null, { timeout: 10000 })
    .catch(() => { throw new Error('ไม่ได้บอกผู้ใช้ว่า "งานนี้บันทึกไปแล้ว ไม่ลงซ้ำ"'); });
  expect(be.count('saveActivities') === 2, `ส่งบันทึก ${be.count('saveActivities')} ครั้ง (ต้อง 2)`);
  expect(be.state.activities.length === 1, `ในชีตมี ${be.state.activities.length} แถว (ต้อง 1 = ไม่ลงซ้ำ)`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, { dropFirst: 'saveActivities' });

// ===== ฉีดยา + ตัดสต็อก (รีวิวก้อน 13: กดซ้ำเคยตัดยาซ้ำ) =====
test('ฉีดยา 3 ถัง → ตัดสต็อกยาถูก (20 ml × 3 = 60 ml) ลงประวัติสต็อก 1 แถว', async ({ page, be, errors }) => {
  await openChemForm(page, 'ทดสอบ หน้าบ้าน', 3);
  await saveAndClose(page);
  const p = be.calls.find((c) => c.fn === 'saveActivities').args[0];
  expect(p.activity_group === 'ฉีดยา', `กลุ่มงาน ${p.activity_group}`);
  expect(p.quantity === '3 ถัง', `จำนวน "${p.quantity}" (ต้อง "3 ถัง")`);
  expect(JSON.stringify(p.usage) === '[{"name":"Becano","qty":60}]', `ยาที่ส่งไปตัด ${JSON.stringify(p.usage)} (ต้อง Becano 60)`);
  expect(stockOf(be, 'Becano') === 940, `สต็อก Becano เหลือ ${stockOf(be, 'Becano')} (ต้อง 940)`);
  expect(be.state.stockLogs.length === 1, `ประวัติสต็อก ${be.state.stockLogs.length} แถว (ต้อง 1)`);
  const inApp = await page.evaluate(() => Number(gData.inventory.find((i) => i.name === 'Becano').stock));
  expect(inApp === 940, `แอปแสดงสต็อก ${inApp} (ต้อง 940)`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
});

test('ฉีดยาแล้วเน็ตหลุด กดบันทึกซ้ำ → ไม่ตัดยาซ้ำ', async ({ page, be, errors }) => {
  await openChemForm(page, 'ทดสอบ หน้าบ้าน', 3);
  await Promise.all([page.waitForEvent('dialog', { timeout: 15000 }), tap(page.locator('#btnSaveAct'))]);
  await page.waitForFunction(() => !document.getElementById('btnSaveAct').disabled, null, { timeout: 15000 });
  errors.length = 0;
  await saveAndClose(page);
  expect(be.count('saveActivities') === 2, `ส่งบันทึก ${be.count('saveActivities')} ครั้ง (ต้อง 2)`);
  expect(stockOf(be, 'Becano') === 940, `สต็อก Becano เหลือ ${stockOf(be, 'Becano')} (ต้อง 940 = ตัดครั้งเดียว)`);
  expect(be.state.stockLogs.length === 1, `ประวัติสต็อก ${be.state.stockLogs.length} แถว (ต้อง 1)`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, { dropFirst: 'saveActivities' });

// ===== แก้งานเดิมจากปฏิทิน (หน้าวันนี้ → แตะงาน → แก้จำนวนถัง → ยาปรับตาม) =====
// งานเดิม: ฉีดยา Becano 3 ถัง วันนี้ ตัดไปแล้ว 60 ml (สต็อกเหลือ 940)
const withSprayJob = (s) => {
  s.activities.unshift({ log_id: 'L1000_0', timestamp: s.today, plot_id: 'P01', activity_group: 'ฉีดยา', activity_detail: 'Becano', equipment: '-', quantity: '3 ถัง', operator: 'สมชาย', remark: '[✅เสร็จสิ้น] ' });
  s.inventory.find((i) => i.name === 'Becano').stock = '940';
  s.stockLogs.unshift({ log_id: 'S1_0', timestamp: s.today, item_name: 'Becano', change_qty: '-60', unit: 'ml', ref_log_id: 'L1000_0', plot_id: 'P01', note: 'ฉีดยา' });
};

test('แก้งานฉีดยาในปฏิทิน 3 → 5 ถัง → ยาที่ตัดปรับเป็น 100 ml · ไม่เกิดแถวใหม่', async ({ page, be, errors }) => {
  await tap(page.locator('.tab-btn[data-tab="urgent"]'));
  await tap(page.locator('.rc-j[data-ids="L1000_0"]'));
  await page.locator('#ce_q').waitFor();
  expect((await page.locator('#ce_q').inputValue()) === '3 ถัง', `ช่องจำนวนขึ้น "${await page.locator('#ce_q').inputValue()}" (ต้อง "3 ถัง" ของเดิม)`);
  await page.locator('#ce_q').fill('5 ถัง');
  await tap(page.locator('.cal-ed .cal-mvb .go'));
  await page.locator('#ce_q').waitFor({ state: 'detached' });
  expect(be.count('editActivities') === 1, `ส่งแก้ ${be.count('editActivities')} ครั้ง (ต้อง 1)`);
  expect(be.count('saveActivities') === 0, 'แก้งานแต่ไปเรียกบันทึกงานใหม่');
  const job = be.state.activities.filter((a) => a.log_id === 'L1000_0');
  expect(be.state.activities.length === 1 && job.length === 1, `ในชีตมี ${be.state.activities.length} แถว (ต้อง 1 = แก้แถวเดิม)`);
  expect(job[0].quantity === '5 ถัง', `จำนวนในชีต "${job[0].quantity}" (ต้อง "5 ถัง")`);
  expect(job[0].operator === 'สมชาย', `คนทำเปลี่ยนเป็น "${job[0].operator}" ทั้งที่ไม่ได้แก้`);
  expect(stockOf(be, 'Becano') === 900, `สต็อก Becano ${stockOf(be, 'Becano')} (ต้อง 900 = ตัด 100)`);
  const inApp = await page.evaluate(() => [Number(gData.inventory.find((i) => i.name === 'Becano').stock), gData.activities.find((a) => a.log_id === 'L1000_0').quantity, (gData.expenses || []).length]);
  expect(inApp[0] === 900 && inApp[1] === '5 ถัง', `แอปแสดง สต็อก ${inApp[0]} · จำนวน ${inApp[1]} (ต้อง 900 · 5 ถัง)`);
  expect(inApp[2] === 1, 'หลังแก้ ข้อมูลส่วนอื่น (บิล) หายจากแอป — รวมข้อมูลบางส่วนผิด');
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, { setup: withSprayJob });

// ===== แชตจดงาน (รีวิวก้อน 9) · AI จำลอง: chatParse คืนการ์ดตามที่เคสตั้ง =====
const thIso = (n = 0) => new Date(Date.now() + 7 * 3600e3 - n * 86400e3).toISOString().slice(0, 10); // วันตามเวลาไทย (n วันก่อน)
const todayIso = () => thIso(0);
const chatReply = (items) => (s) => { s._chatReply = { reply: 'จดให้แล้ว', items, ask: [] }; };
const waterItem = (extra = {}) => ({ type: 'activity', group: 'ขึ้นน้ำ', plots: ['P01'], detail: 'ราดร่อง', workers: ['สมชาย'], date: todayIso(), quantity: '', equipment: [], unsure: [], ...extra });
async function chatSay(page, txt) {
  await tap(page.locator('.tab-btn[data-tab="log"]'));
  await tap(page.locator('#logSeg button[data-m="chat"]'));
  await page.locator('#chatIn').fill(txt);
  await tap(page.locator('[onclick^="chatSend"]').first());
  await page.locator('.chb-btn.is-go').waitFor({ timeout: 10000 });
}
const lastChat = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('raioy_chat')).msgs.filter((m) => m.ai).pop());

test('แชต: บันทึกการ์ดแล้วเน็ตหลุด กดซ้ำ → ลงครั้งเดียว และบอกว่าชุดนี้ลงไปแล้ว (ไม่ขึ้นบันทึกหลอก)', async ({ page, be, errors }) => {
  await chatSay(page, 'ขึ้นน้ำ ทดสอบ หน้าบ้าน สมชาย');
  await Promise.all([page.waitForEvent('dialog', { timeout: 15000 }), tap(page.locator('.chb-btn.is-go'))]);
  errors.length = 0;
  await page.waitForFunction(() => !chatBusy, null, { timeout: 15000 });
  await page.evaluate(() => { window.__toasts = []; const t0 = document.getElementById('planToast'); if (t0) t0.remove(); new MutationObserver(() => { const t = document.getElementById('planToast'); if (t) window.__toasts.push(t.textContent); }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
  await tap(page.locator('.chb-btn.is-go'));
  await page.waitForFunction(() => (window.__toasts || []).some((s) => s.includes('บันทึกไปแล้วตอนเน็ตหลุด')), null, { timeout: 10000 })
    .catch(() => { throw new Error('ไม่ได้บอกว่าชุดนี้บันทึกไปแล้ว (กดซ้ำหลังเน็ตหลุด)'); });
  const rids = be.calls.filter((c) => c.fn === 'chatApply').map((c) => c.args[1]);
  expect(rids.length === 2 && rids[0] === rids[1], `ส่ง rid ${JSON.stringify(rids)} (ต้อง 2 ครั้ง rid เดียวกัน)`);
  expect(be.state.activities.length === 1, `ในชีตมี ${be.state.activities.length} แถว (ต้อง 1)`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, { dropFirst: 'chatApply', setup: chatReply([waterItem()]) });

test('แชต: การ์ดค้าง "กำลังบันทึก…" จากครั้งก่อน (ปิดแอประหว่างรอ) → เปิดแอปใหม่ ปุ่มบันทึกต้องกดได้', async ({ page }) => {
  await tap(page.locator('.tab-btn[data-tab="log"]'));
  await tap(page.locator('#logSeg button[data-m="chat"]'));
  const btn = page.locator('.chb-btn.is-go');
  await btn.waitFor({ timeout: 10000 });
  expect(!(await btn.isDisabled()), 'ปุ่มบันทึกค้าง disabled ตลอด (saving: true ที่จำไว้ในเครื่อง)');
}, { storage: { raioy_chat: JSON.stringify({ msgs: [{ me: true, t: 'ขึ้นน้ำ ทดสอบ หน้าบ้าน' }, { ai: true, t: 'จดให้แล้ว', items: [waterItem()], ask: [], state: 'draft', day: todayIso(), diff: [], saving: true, rid: 'rTEST' }], pics: null }) } });

test('แชต: ข้อความพูดชื่อแปลงเดียว + งานเสร็จของอีกแปลง → งานเสร็จไม่ถูกย้ายไปแปลงที่พูดถึง', async ({ page }) => {
  await chatSay(page, 'ฉีดยา ทดสอบ หน้าบ้าน 3 ถัง ส่วนที่ขึ้นน้ำอยู่เสร็จแล้ว');
  const m = await lastChat(page), fin = m.items.find((it) => it.type === 'finish');
  expect(fin && fin.plots.join() === 'P02', `งานเสร็จชี้แปลง ${fin && fin.plots} (ต้อง P02 = แปลงที่ขึ้นน้ำค้างอยู่)`);
}, { setup: (s) => {
  s.activities.unshift({ log_id: 'W1_0', timestamp: s.today, plot_id: 'P02', activity_group: 'ขึ้นน้ำ', activity_detail: 'ราดร่อง', equipment: '-', quantity: '-', operator: 'สมชาย', remark: '[⏳กำลังทำ] ' });
  chatReply([{ ...waterItem({ group: 'ฉีดยา', detail: 'ฉีดยาคุมหญ้า', quantity: '3 ถัง' }) }, { type: 'finish', plots: ['P02'], date: todayIso(), unsure: [] }])(s);
} });

test('แชต: งานช่วงวันที่ลามถึงพรุ่งนี้ → ลงถึงวันนี้เท่านั้น ติดส้มให้ตรวจ', async ({ page }) => {
  await chatSay(page, 'ขึ้นน้ำ ทดสอบ หน้าบ้าน วันนี้ถึงพรุ่งนี้');
  const it = (await lastChat(page)).items[0];
  expect(it.type === 'activity' && it.date_to === todayIso(), `ช่วงวันที่ถึง ${it.date_to} (ต้องตัดที่วันนี้ ${todayIso()})`);
  expect(it.unsure.includes('date_to'), 'ไม่ได้ติดส้มให้ตรวจวันที่');
}, { setup: chatReply([waterItem({ date_to: thIso(-1) })]) });

// ===== แชต: ส่งรูปป้ายถ่ายน้ำมันเครื่อง (ย้อนหลัง) คู่รูปหน้าปัด ไม่พิมพ์อะไร (1 ธ.ค. 69 ผู้ใช้: "อุตส่าห์ใส่รูปให้หมด ยังจะให้พิมกำกับอีก") =====
// AI จำลองตอบแบบที่เคยพลาด: ใส่ state done ในงานย้อนหลัง + นัดน้ำมันเกียร์มีวันในอดีต → แอปต้องกันเอง
const ISUZU = 'Isuzu dragon';
const oilTag = (s) => {
  s.assets.push({ asset_id: 'A2', category: 'Car', name: ISUZU, status: 'อยู่ร้านช่าง', issue_detail: 'รอเปลี่ยนคลัตช์', parts_needed: '', battery_info: '', battery_date: '', updated_at: s.today, odometer: '590000' });
  s._chatReply = { reply: 'เข้าใจว่าเป็นป้ายถ่ายน้ำมันเครื่อง ตรวจก่อนนะครับ', photos: ['F1', 'F2'], ask: [], items: [
    { type: 'asset_note', asset: ISUZU, event: 'บำรุง', detail: 'ถ่ายน้ำมันเครื่อง เดโล่ สปอร์ท 15W-40 + เปลี่ยนไส้กรองน้ำมันเครื่อง', shop: 'โชคงามยนตการ', place: '', date: thIso(250), mileage: 596866, current_mileage: 601723, amount: 0, plates: [], photos: [0, 1], state: 'done', unsure: ['shop', 'asset'] },
    { type: 'reminder', text: `ถ่ายน้ำมันเครื่อง ${ISUZU} (ที่ 601866 กม.)`, due_km: 601866, date: '', time: '', repeat: '', lead_days: 0 },
    { type: 'reminder', text: `น้ำมันเกียร์ เฟืองท้าย ${ISUZU} (ที่ 611660 กม.)`, due_km: 611660, date: thIso(70), time: '', repeat: '6 เดือน', lead_days: 7 },
  ] };
};
test('แชต: ส่งรูปป้ายถ่ายน้ำมันเครื่องย้อนหลัง + หน้าปัด → แยกไมล์วันทำ/หน้าปัด · ไม่ทับสถานะรถ · นัดตามไมล์ 2 รายการ เหลือ 143 กม. · บันทึกแล้ว odometer 601723', async ({ page, be, errors }) => {
  await tap(page.locator('.tab-btn[data-tab="log"]'));
  await tap(page.locator('#logSeg button[data-m="chat"]'));
  await page.locator('#chatFile').setInputFiles([{ name: 'tag.png', mimeType: 'image/png', buffer: PNG_1PX }, { name: 'odo.png', mimeType: 'image/png', buffer: PNG_1PX }]);
  await page.waitForFunction(() => chatPics.length === 2, null, { timeout: 10000 });
  await tap(page.locator('[onclick^="chatSend"]').first()); // ส่งรูปอย่างเดียว ไม่พิมพ์
  await page.locator('.chb-btn.is-go').waitFor({ timeout: 10000 });
  const card = page.locator('.ch-card').last(), txt = await card.innerText();
  expect(txt.includes('ไมล์วันทำ') && txt.includes('596,866'), 'การ์ดไม่แสดง "ไมล์วันทำ 596,866"');
  expect(txt.includes('ไมล์ปัจจุบัน (หน้าปัด)') && txt.includes('601,723'), 'การ์ดไม่แสดง "ไมล์ปัจจุบัน (หน้าปัด) 601,723"');
  expect(!txt.includes('รับรถกลับแล้ว'), 'งานย้อนหลังยังขึ้นสถานะ "รับรถกลับแล้ว → พร้อมใช้"');
  expect(!txt.includes('ไม่เห็นทะเบียนในรูป'), 'การ์ดป้ายบำรุงยังขึ้นป้ายส้ม "ไม่เห็นทะเบียนในรูป"');
  expect(!txt.includes('วันที่นี้ผ่านไปแล้ว'), 'นัดตามไมล์ยังขึ้น "วันที่นี้ผ่านไปแล้ว"');
  expect(txt.includes('601,866 กม.') && txt.includes('611,660 กม.'), 'ไม่เห็นนัดครบกำหนด 601,866 กม. และ 611,660 กม. ครบ 2 รายการ');
  expect(txt.includes('เหลืออีก 143 กม.'), 'ไม่บอก "เหลืออีก 143 กม." ของนัดถ่ายน้ำมันเครื่อง');
  expect(txt.includes('เหลืออีก 9,937 กม.'), 'ไม่บอกระยะที่เหลือของนัดน้ำมันเกียร์ (9,937 กม.)');
  await tap(page.locator('.chb-btn.is-go'));
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('raioy_chat')).msgs.some((m) => m.state === 'saved'), null, { timeout: 10000 });
  const ops = be.calls.find((c) => c.fn === 'chatApply').args[0], aop = ops.find((o) => o.fn === 'asset');
  expect(aop && aop.state === '' && aop.mileage === 596866 && aop.current_mileage === 601723, `ส่งประวัติรถ ${JSON.stringify(aop)}`);
  const car = be.state.assets.find((a) => a.name === ISUZU);
  expect(car.odometer === '601723', `odometer ในชีต ${car.odometer} (ต้อง 601723)`);
  expect(car.status === 'อยู่ร้านช่าง', `สถานะรถถูกทับเป็น "${car.status}" ทั้งที่เป็นป้ายย้อนหลัง`);
  const rems = be.state.reminders.filter((r) => r.due_km);
  expect(rems.length === 2 && rems.map((r) => r.due_km).sort().join() === '601866,611660', `นัดตามไมล์ในชีต ${JSON.stringify(rems.map((r) => r.due_km))} (ต้อง 601866, 611660)`);
  expect(rems.every((r) => r.date === '' && r.repeat === ''), `นัดตามไมล์มีวัน/ซ้ำติดมา ${JSON.stringify(rems.map((r) => [r.date, r.repeat]))}`);
  const tile = await page.evaluate((n) => vehKm(gData.assets.find((a) => a.name === n)), ISUZU);
  expect(tile === 601723, `แอปเห็นไมล์ล่าสุด ${tile} (ต้อง 601723)`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, { setup: oilTag });

// ===== สต็อก + รถจ้าง (รีวิวก้อน 8) =====
async function openStockDialog(page, name, mode) {
  await tap(page.locator('.tab-btn[data-tab="stock"]'));
  const btn = page.getByText(mode === 'set' ? '⚖️ นับยอดจริง' : '📥 รับเข้า');
  if (!(await btn.isVisible())) await tap(page.locator('.srow-main', { hasText: name })); // แถวกางอยู่แล้ว = แตะอีกครั้งจะหุบ
  await tap(btn);
  await page.locator('#stockModal.show').waitFor();
}

test('รับเข้าสต็อก 2 ขวด เน็ตหลุดกดซ้ำ → บวก 200 ml ครั้งเดียว · นับยอดจริงติดลบ → ไม่ส่ง', async ({ page, be, errors }) => {
  await openStockDialog(page, 'Becano', 'in');
  await page.locator('#st_qty').fill('2');
  await Promise.all([page.waitForEvent('dialog', { timeout: 15000 }), tap(page.locator('#btnSt'))]);
  await page.waitForFunction(() => !document.getElementById('btnSt').disabled, null, { timeout: 15000 });
  errors.length = 0;
  await tap(page.locator('#btnSt'));
  await page.locator('#stockModal').waitFor({ state: 'hidden', timeout: 10000 });
  expect(be.count('receiveStock') === 2, `ส่งรับเข้า ${be.count('receiveStock')} ครั้ง (ต้อง 2)`);
  expect(stockOf(be, 'Becano') === 1200, `สต็อก Becano ${stockOf(be, 'Becano')} (ต้อง 1,200 = บวก 200 ครั้งเดียว)`);
  await settle(page); // แอปไม่รับแตะ 0.6 วิหลังปิดหน้าต่าง (กัน iPhone แตะทะลุ)
  await openStockDialog(page, 'Becano', 'set');
  await page.locator('#st_qty').fill('-5');
  await tap(page.locator('#btnSt'));
  await page.waitForTimeout(500);
  expect(be.count('receiveStock') === 2, 'นับยอดจริงติดลบแล้วยังส่งไปหลังบ้าน');
  expect(errors.some((e) => e.includes('ติดลบ')), `ไม่ได้เตือนเรื่องยอดติดลบ (${errors.join(' | ') || 'ไม่มีข้อความ'})`);
  expect(stockOf(be, 'Becano') === 1200, `สต็อกถูกทับเป็น ${stockOf(be, 'Becano')}`);
}, { dropFirst: 'receiveStock' });

test('รถจ้าง: เลือกหน่วยไร่ (เติม 12) แล้วสลับเป็นชม. → ช่องจำนวนว่าง · บันทึก 3 ชม. × 500 = ค่าจ้างถูก', async ({ page, be, errors }) => {
  await openForm(page, 'ทดสอบ หน้าบ้าน');
  await tap(page.locator('#btn_g_trac'));
  await tap(page.locator('#hire_yes'));
  await page.locator('#hire_by').fill('ช่างสมศักดิ์');
  await tap(page.locator('#hire_units button', { hasText: 'ไร่' }));
  expect((await page.locator('.h-q').first().inputValue()) === '12', `หน่วยไร่ไม่เติมพื้นที่แปลง (${await page.locator('.h-q').first().inputValue()})`);
  await tap(page.locator('#hire_units button', { hasText: 'ชม.' }));
  const left = await page.locator('.h-q').first().inputValue();
  expect(left === '', `สลับเป็นชม. แล้วช่องจำนวนค้าง "${left}" จากหน่วยไร่`);
  await page.locator('#hire_rate').fill('500');
  await page.locator('.h-q').first().fill('3');
  await saveAndClose(page);
  const p = be.calls.find((c) => c.fn === 'saveActivities').args[0];
  expect(JSON.stringify(p.hire) === JSON.stringify({ by: 'ช่างสมศักดิ์', u: 'ชม.', r: 500, q: [3] }), `ค่าจ้างที่ส่ง ${JSON.stringify(p.hire)}`);
  expect(p.equipment === 'รถจ้าง ช่างสมศักดิ์', `รถ/เครื่อง "${p.equipment}"`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
});

test('รถจ้างเหมา ลืมใส่ค่าเหมา → ถามก่อนบันทึก', async ({ page, be, confirms }) => {
  await openForm(page, 'ทดสอบ หน้าบ้าน');
  await tap(page.locator('#btn_g_trac'));
  await tap(page.locator('#hire_yes'));
  await page.locator('#hire_by').fill('ช่างสมศักดิ์');
  await tap(page.locator('#hire_units button', { hasText: 'เหมา' }));
  await tap(page.locator('#btnSaveAct'));
  await page.waitForTimeout(500);
  expect(confirms.some((m) => m.includes('ค่าเหมา')), `ไม่ได้ถามเรื่องค่าเหมา (กล่องที่ขึ้น: ${JSON.stringify(confirms)})`);
});

// ===== บิล (รีวิวก้อน 3): ถ่ายรูปบิล → AI อ่าน (จำลอง) → ตรวจ → บันทึก =====
const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const billRead = (items, extra = {}) => (s) => { s._billRead = { date: s.today, shop: 'ร้านทดสอบยา', items, ...extra }; };
async function openBillFromPhoto(page) {
  await tap(page.locator('.tab-btn[data-tab="stock"]'));
  await tap(page.getByText('ค่าใช้จ่าย / บิล'));
  await page.locator('#billFile').setInputFiles({ name: 'bill.png', mimeType: 'image/png', buffer: PNG_1PX });
  await page.locator('#billModal.show').waitFor({ timeout: 10000 });
}
const billsOf = (be, shop) => [...new Set(be.state.expenses.filter((e) => e.shop === shop).map((e) => e.bill_id))];

test('บิลยาค้างร้าน → เน็ตหลุดตอนบันทึก กดซ้ำ → บิลเดียว สต็อกเข้าครั้งเดียว · ขึ้นในค้างจ่ายร้าน', async ({ page, be, errors }) => {
  await openBillFromPhoto(page);
  await tap(page.locator('#billModal .bl-pay button', { hasText: 'ค้าง' }));
  const [dlg] = await Promise.all([page.waitForEvent('dialog', { timeout: 15000 }), tap(page.locator('#btnBill'))]);
  expect(dlg.message().includes('เชื่อมต่อไม่ได้'), `ข้อความที่แจ้ง: "${dlg.message()}"`);
  await page.waitForFunction(() => !document.getElementById('btnBill').disabled, null, { timeout: 15000 });
  errors.length = 0;
  await tap(page.locator('#btnBill'));
  await page.locator('#billModal').waitFor({ state: 'hidden', timeout: 10000 });
  expect(be.count('saveBill') === 2, `ส่งบันทึกบิล ${be.count('saveBill')} ครั้ง (ต้อง 2)`);
  const bills = billsOf(be, 'ร้านทดสอบยา');
  expect(bills.length === 1, `มีบิล ${bills.length} ใบ (ต้อง 1 = ไม่ลงซ้ำ)`);
  expect(stockOf(be, 'Becano') === 1200, `สต็อก Becano ${stockOf(be, 'Becano')} (ต้อง 1,200 = รับเข้า 200 ครั้งเดียว)`);
  expect(be.state.expenses.find((e) => e.bill_id === bills[0]).pay === 'ค้างจ่าย', 'บิลไม่ได้เป็นค้างจ่าย');
  await page.locator('text=ค้างจ่ายร้าน').first().waitFor();
  expect(await page.locator('.vh-cd.warn', { hasText: 'ร้านทดสอบยา' }).count() === 1, 'บิลค้างจ่ายไม่ขึ้นในการ์ด "ค้างจ่ายร้าน"');
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, { dropFirst: 'saveBill', setup: billRead([{ item: 'บีคาโน 100ml', category: 'ยา', qty: 2, unit: 'ขวด', amount: 340, stock_item: 'Becano', stock_qty: 200, asset: '' }]) });

test('บิล: แก้จำนวนขวด 2 → 3 → จำนวนรับเข้าสต็อกปรับเป็น 300 ml ตาม (ไม่ค้างยอดเก่า)', async ({ page, be, errors }) => {
  await openBillFromPhoto(page);
  const qty = page.locator('#billModal .bl-g input[type=number]').first();
  await qty.fill('3');
  expect((await page.locator('#billModal input[aria-label="จำนวนที่รับเข้าสต็อก"]').first().inputValue()) === '300', `ช่องรับเข้าสต็อก ${await page.locator('#billModal input[aria-label="จำนวนที่รับเข้าสต็อก"]').first().inputValue()} (ต้อง 300)`);
  await tap(page.locator('#btnBill'));
  await page.locator('#billModal').waitFor({ state: 'hidden', timeout: 10000 });
  expect(stockOf(be, 'Becano') === 1300, `สต็อก Becano ${stockOf(be, 'Becano')} (ต้อง 1,300)`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, { setup: billRead([{ item: 'บีคาโน 100ml', category: 'ยา', qty: 2, unit: 'ขวด', amount: 340, stock_item: 'Becano', stock_qty: 200, asset: '' }]) });

test('บิล: ของที่ชื่อมีคำว่า "ส่วนลด" กลางชื่อ → ยังเป็นยอดบวก ไม่กลายเป็นส่วนลด', async ({ page, be, errors }) => {
  await openBillFromPhoto(page);
  expect(await page.locator('#billModal .bill-row', { hasText: 'ส่วนลด' }).filter({ has: page.locator('text=−') }).count() === 0, 'แถวนี้ถูกแสดงเป็นช่องส่วนลด');
  await tap(page.locator('#btnBill'));
  await page.locator('#billModal').waitFor({ state: 'hidden', timeout: 10000 });
  const row = be.state.expenses.find((e) => e.shop === 'ร้านทดสอบยา');
  expect(row && row.amount === '500', `ยอดที่บันทึก ${row && row.amount} (ต้อง 500 บวก)`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, { setup: billRead([{ item: 'ปุ๋ย 15-15-15 (ราคาส่วนลด)', category: 'ปุ๋ย', qty: 1, unit: 'กระสอบ', amount: 500, stock_item: '', stock_qty: 0, asset: '' }]) });

// ===== ปฏิทิน (รีวิวก้อน 5) =====
const openCalCard = async (page, ids) => { await tap(page.locator('.tab-btn[data-tab="urgent"]')); await tap(page.locator('.rc-j' + ids.split(',').map((x) => `[data-ids*="${x}"]`).join(''))); await page.locator('#ce_q').waitFor(); };
const spray = (id, pid, tanks, s, date) => {
  s.activities.unshift({ log_id: id, timestamp: date || s.today, plot_id: pid, activity_group: 'ฉีดยา', activity_detail: 'Becano', equipment: '-', quantity: `${tanks} ถัง`, operator: 'สมชาย', remark: '[✅เสร็จสิ้น] ' });
  s.stockLogs.unshift({ log_id: 'S' + id, timestamp: date || s.today, item_name: 'Becano', change_qty: String(-20 * tanks), unit: 'ml', ref_log_id: id, plot_id: pid, note: 'ฉีดยา' });
  const it = s.inventory.find((i) => i.name === 'Becano'); it.stock = String(Number(it.stock) - 20 * tanks);
};

test('ปฏิทิน: งาน 2 ชุดถังไม่เท่ากัน (2 + 4) รวมแถวเดียว → ช่องจำนวนแก้ไม่ได้ ยาไม่ถูกคูณมั่ว · แก้หมายเหตุไม่เด้งถามคืนยา', async ({ page, be, errors, confirms }) => {
  await openCalCard(page, 'L1_0,L2_0');
  expect(await page.locator('#ce_q').isDisabled(), 'ช่องจำนวนแก้ได้ ทั้งที่รวม 2 ชุดถังไม่เท่ากัน (แก้แล้วยาถูกคูณผิดชุด)');
  await page.locator('#ce_rm').fill('ทดสอบ');
  await tap(page.locator('.cal-ed .cal-mvb .go'));
  await page.locator('#ce_q').waitFor({ state: 'detached' });
  const f = be.calls.find((c) => c.fn === 'editActivities').args[1];
  expect(f.quantity === undefined, `ส่งจำนวน "${f.quantity}" ไปแก้ทั้งที่ช่องปิดอยู่`);
  expect(stockOf(be, 'Becano') === 880, `สต็อก ${stockOf(be, 'Becano')} (ต้อง 880 = ไม่ขยับ)`);
  expect(!confirms.length, `แก้แค่หมายเหตุแต่เด้งถาม: ${JSON.stringify(confirms)}`); // ตรวจหลังขึ้นจริง: เคยถาม "ล้างจำนวนถัง = คืนยา" หลอก
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, { setup: (s) => { spray('L1_0', 'P01', 2, s); spray('L2_0', 'P02', 4, s); } });

test('ปฏิทิน: ล้างจำนวนถังงานฉีดยา → ถามก่อน → คืนยาที่ตัดไว้ทั้งหมด', async ({ page, be, errors, confirms }) => {
  await openCalCard(page, 'L1_0');
  await page.locator('#ce_q').fill('');
  await tap(page.locator('.cal-ed .cal-mvb .go'));
  await page.locator('#ce_q').waitFor({ state: 'detached' });
  expect(confirms.some((m) => m.includes('คืนยา')), `ไม่ได้ถามก่อนคืนยา (${JSON.stringify(confirms)})`);
  expect(stockOf(be, 'Becano') === 1000, `สต็อก ${stockOf(be, 'Becano')} (ต้อง 1,000 = คืน 60)`);
  expect(be.state.stockLogs.length === 0, `ประวัติสต็อกยังเหลือ ${be.state.stockLogs.length} แถว`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, { setup: (s) => spray('L1_0', 'P01', 3, s) });

test('ปฏิทิน: แก้หมายเหตุ + ย้ายไปเมื่อวาน → แก้และย้ายครบ ประวัติสต็อกย้ายวันตาม', async ({ page, be, errors }) => {
  await openCalCard(page, 'L1_0');
  await page.locator('#ce_rm').fill('ล็อก 2');
  await page.locator('#ce_dt').fill(isoDaysAgo(1));
  await tap(page.locator('.cal-ed .cal-mvb .go'));
  await page.locator('#ce_q').waitFor({ state: 'detached' });
  const y = beOfIso(isoDaysAgo(1)), job = be.state.activities.find((a) => a.log_id === 'L1_0');
  expect(be.count('editActivities') === 1 && be.count('moveActivities') === 1, `แก้ ${be.count('editActivities')} · ย้าย ${be.count('moveActivities')} (ต้อง 1 · 1)`);
  expect(job.timestamp === y && job.remark.includes('ล็อก 2'), `งานในชีต วันที่ ${job.timestamp} หมายเหตุ "${job.remark}"`);
  expect(be.state.stockLogs[0].timestamp === y, `ประวัติสต็อกยังเป็นวัน ${be.state.stockLogs[0].timestamp}`);
  const inApp = await page.evaluate(() => gData.activities.find((a) => a.log_id === 'L1_0').timestamp);
  expect(inApp === y, `แอปยังแสดงวันที่ ${inApp}`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, { setup: (s) => spray('L1_0', 'P01', 3, s) });

test('ปฏิทิน: งานตัดอ้อย → ช่องวันที่แก้ไม่ได้ (เดิมแก้ได้แต่กดแล้วไม่ย้ายจริง)', async ({ page }) => {
  await tap(page.locator('.tab-btn[data-tab="urgent"]'));
  await tap(page.locator('.rc-j[onclick*="C1_0"]')); // งานตัดอ้อยลากย้ายวันไม่ได้ จึงไม่มี data-ids
  await page.locator('#ce_dt').waitFor();
  expect(await page.locator('#ce_dt').isDisabled(), 'งานตัดอ้อยยังแก้ช่องวันที่ได้');
}, { setup: (s) => { s.activities.unshift({ log_id: 'C1_0', timestamp: s.today, plot_id: 'P02', activity_group: 'ตัดอ้อย', activity_detail: 'รถตัด - ไม่เผา', equipment: '-', quantity: '30 ตัน', operator: 'สมชาย', remark: '[✅เสร็จสิ้น] ' }); } });

// ===== จดงานหลายวัน (โทรถามงานแล้วลงย้อนหลัง): บันทึกแยกวันละ 1 รายการ =====
const isoDaysAgo = (n) => { const d = new Date(Date.now() + 7 * 3600e3 - n * 86400e3); return d.toISOString().slice(0, 10); }; // วันตามเวลาไทย
const beOfIso = (iso) => { const [y, m, d] = iso.split('-'); return `${d}/${m}/${+y + 543}`; };

test('ขึ้นน้ำ 3 วัน ค้างคืน → ถามยืนยันก่อน · ลง 3 รายการ วันละ 1 · วันสุดท้ายเลิกเที่ยง', async ({ page, be, errors, confirms }) => {
  await openWaterForm(page, 'ทดสอบ หน้าบ้าน');
  const d1 = isoDaysAgo(3), d3 = isoDaysAgo(1);
  await page.locator('#act_dt').fill(d1);
  await page.locator('#act_dt2').fill(d3);
  await tap(page.locator('#actModal .rtag', { hasText: 'ค้างคืน' }));
  await expectVisible(page, '#last_row', 'ทำหลายวัน + ค้างคืน แต่ไม่ถามว่าวันสุดท้ายกลับยังไง');
  await saveAndClose(page);
  expect(confirms.length === 1 && confirms[0].includes('รวม 3 วัน'), `กล่องยืนยัน: ${JSON.stringify(confirms)} (ต้องถาม 1 ครั้ง บอก "รวม 3 วัน")`);
  const ps = be.calls.filter((c) => c.fn === 'saveActivities').map((c) => c.args[0]);
  expect(ps.length === 3, `ส่งบันทึก ${ps.length} ครั้ง (ต้อง 3 = วันละครั้ง)`);
  const want = [3, 2, 1].map((n) => beOfIso(isoDaysAgo(n)));
  expect(JSON.stringify(ps.map((p) => p.custom_date)) === JSON.stringify(want), `วันที่ ${ps.map((p) => p.custom_date)} (ต้อง ${want})`);
  ps.forEach((p, i) => expect(p.remark.includes(`วันที่ ${i + 1}/3`), `วันที่ ${i + 1} หมายเหตุ "${p.remark}" ไม่มี "วันที่ ${i + 1}/3"`));
  expect(ps[0].remark.includes('ค้างคืน') && ps[1].remark.includes('ค้างคืน'), 'สองวันแรกต้องเป็น "ค้างคืน"');
  expect(!ps[2].remark.includes('ค้างคืน') && ps[2].remark.includes('เลิกเที่ยง'), `วันสุดท้าย "${ps[2].remark}" (ต้องเลิกเที่ยง ไม่ค้างคืน)`);
  expect(be.state.activities.length === 3, `ในชีตมี ${be.state.activities.length} แถว (ต้อง 3)`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
});

// ===== ปุ่มย้อนหน้าดูบิล (บั๊ก 30 พ.ย. 69: เปิดบิลจากรายการบิล แล้วกดย้อน เด้งไปหน้ารถ) =====
const openModals = (page) => page.evaluate(() => [...document.querySelectorAll('.modal.show')].map((m) => m.id));
// รอให้หน้าต่างเปิด/ปิดเสร็จ (Bootstrap เลื่อน 0.3 วิ + แอปเปิดหน้าแม่คืนหลัง 0.45 วิ)
const settle = (page) => page.waitForTimeout(1000);

test('เปิดบิลจากรายการค่าใช้จ่าย → ย้อน → กลับหน้าสต็อก ไม่เด้งไปหน้ารถ', async ({ page, errors }) => {
  await tap(page.locator('.tab-btn[data-tab="stock"]'));
  await tap(page.getByText('ค่าใช้จ่าย / บิล'));
  await tap(page.locator('.exp-bill', { hasText: 'ร้านทดสอบอะไหล่' }));
  await page.locator('#billView.show').waitFor();
  const lbl = (await page.locator('#billView .mb-back').innerText()).trim();
  expect(lbl !== 'รถ', 'ปุ่มย้อนบนหน้าบิลเขียนว่า "รถ" ทั้งที่เปิดมาจากหน้าสต็อก');
  await tap(page.locator('#billView .mb-back'));
  await settle(page);
  const open = await openModals(page);
  expect(!open.includes('assetHistModal'), 'กดย้อนจากหน้าบิลแล้วเด้งไปหน้ารถ (บั๊ก 30 พ.ย.)');
  expect(!open.length, `กดย้อนแล้วยังมีหน้าต่างค้าง: ${open.join(', ')}`);
  expect(await page.locator('.tab-btn[data-tab="stock"].active').count() === 1, 'กดย้อนแล้วไม่ได้อยู่หน้าสต็อกเดิม');
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
});

test('หน้ารถ → แตะบิลในประวัติ → ย้อน → กลับหน้ารถคันเดิม', async ({ page, errors }) => {
  await tap(page.locator('.tab-btn[data-tab="fleet"]'));
  await tap(page.locator('.srow-main', { hasText: 'รถไถ 1' }));
  await page.locator('#assetHistModal.show').waitFor();
  await tap(page.locator('#assetHistModal .linkbtn', { hasText: 'บิล' }).first());
  await page.locator('#billView.show').waitFor();
  await settle(page);
  const lbl = (await page.locator('#billView .mb-back').innerText()).trim();
  expect(lbl === 'รถ', `ปุ่มย้อนบนหน้าบิลเขียนว่า "${lbl}" (ต้อง "รถ")`);
  await tap(page.locator('#billView .mb-back'));
  await settle(page);
  const open = await openModals(page);
  expect(open.join() === 'assetHistModal', `กดย้อนแล้วอยู่ที่ [${open.join(', ') || 'ไม่มีหน้าต่าง'}] (ต้องกลับหน้ารถ)`);
  expect((await page.locator('#assetHistModal .modal-title').innerText()).includes('รถไถ 1'), 'กลับมาแล้วไม่ใช่หน้ารถไถ 1');
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
});

// ===== 2 ธ.ค. 69 รีวิว Gemini: คำถามดินจับผิด + นัดตามไมล์ไม่ขึ้นแถบบำรุง =====
test('แชต: ประโยคเรื่องรถเข้าร้าน/ทะเบียน/รถพร้อมใช้ยัง ไม่ถูกตอบเป็นเรื่องดิน · คำถามดินจริงยังจับได้', async ({ page, errors }) => {
  const r = await page.evaluate(() => ({
    yes: ['รถเข้าแปลงได้ไหม', 'หนองจิกเข้าได้ไหม', 'ดินแห้งยัง', 'รถลุยได้ไหม'].filter((t) => !isSoilQ(t)),
    no: ['รถเข้าร้านยัง', 'สิบล้อต่อทะเบียนยัง', 'Fortuner รถเข้าศูนย์ได้ไหม', 'รถพร้อมใช้ยัง', 'เงินเข้ายัง', 'เอารถหกล้อใหญ่ไป ร้านช่างนุ ให้ช่วยเช็ค...', 'เอารถเข้าเช็คเบรก'].filter((t) => isSoilQ(t)),
    soilLoadYes: ['ดินแห้งยัง', 'รถเข้าแปลงได้ไหม'].filter((t) => !isNeedSoil(t)),
    soilLoadNo: ['เอารถหกล้อใหญ่ไป ร้านช่างนุ ให้ช่วยเช็ค...', 'เอารถเข้าเช็คเบรก', 'เปลี่ยนถ่ายน้ำมันเครื่อง'].filter((t) => isNeedSoil(t)),
  }));
  expect(!r.yes.length, `คำถามดินจริงจับไม่ได้: ${r.yes.join(', ')}`);
  expect(!r.no.length, `ประโยคเรื่องอื่นโดนตอบเป็นเรื่องดิน: ${r.no.join(', ')}`);
  expect(!r.soilLoadYes.length, `needSoil คำถามดินจริงจับไม่ได้: ${r.soilLoadYes.join(', ')}`);
  expect(!r.soilLoadNo.length, `needSoil รถเข้าอู่ยังโหลดดิน: ${r.soilLoadNo.join(', ')}`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
});

test('หน้ารถ: นัดตามไมล์ (due_km / "ที่ 486,335 กม." ในข้อความ) ขึ้นแถบบำรุงตามระยะ พร้อม กม. ที่เหลือ', async ({ page, errors }) => {
  await page.evaluate(() => {
    const a = gData.assets.find((x) => x.name === 'รถไถ 1'); a.odometer = '478200';
    gData.reminders = (gData.reminders || []).concat([
      { rem_id: 'RT1', date: '', text: 'เช็กเบรค รถไถ 1', repeat: '', lead_days: '7', status: 'open', on_event: '', due_km: '486335' },
      { rem_id: 'RT2', date: '24/05/2570', text: 'เปลี่ยนถ่ายน้ำมันเครื่อง รถไถ 1 (ที่ 486,335 กม.)', repeat: '', lead_days: '7', status: 'open', on_event: '', due_km: '' },
    ]);
  });
  await tap(page.locator('.tab-btn[data-tab="fleet"]'));
  await tap(page.locator('.srow-main', { hasText: 'รถไถ 1' }));
  await page.locator('#assetHistModal.show').waitFor();
  const box = await page.locator('#assetHistModal .vh-cd', { hasText: 'บำรุงตามระยะ' }).innerText();
  expect(!box.includes('ยังไม่ได้ตั้งรอบ\n') && !/^บำรุงตามระยะ\s*ยังไม่ได้ตั้งรอบ/.test(box), `แถบบำรุงยังขึ้น "ยังไม่ได้ตั้งรอบ": ${box.slice(0, 120)}`);
  expect(box.includes('เช็กเบรค') && box.includes('น้ำมันเครื่อง'), `นัดตามไมล์ไม่ขึ้นในแถบบำรุง: ${box.slice(0, 200)}`);
  expect(box.includes('486,335 กม.') && box.includes('อีก 8,135 กม.'), `ไม่บอก กม. ที่เหลือ: ${box.slice(0, 200)}`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
});

test('สรุปงานคนงาน: เงินเบิกกรองตามช่วงวัน · เฝ้าไร่ระบุช่วงวันไม่นับคืนเกิน · งานพรเช้า/บ่ายเรียงถูกรุ่นสั้น TS6020', async ({ page, errors }) => {
  const r = await page.evaluate(() => {
    gData.plots = (gData.plots || []).concat([{ plot_id: 'PNK', plot_name: 'หนองกระทู้ (กล้วย-ใหม่)' }]);
    gData.advances = [
      { adv_id: 'AT1', date: '01/12/2569', to: 'จำปา', kind: 'ค่าแรง', job: '', amount: '10,000', status: 'open' },
      { adv_id: 'AT2', date: '01/12/2569', to: 'ร้านช่างวุท', kind: 'ซ่อม/ต่อรถ', job: 'ต่อกล่อง', amount: '50,000', status: 'open' },
      { adv_id: 'AT3', date: '20/11/2569', to: 'หำ', kind: 'ค่าแรง', job: '', amount: '3,000', status: 'settled' },
    ];
    gData.guards = [
      { guard_id: 'GT1', start: '15/11/2569', start_part: 'เย็น', end: '', status: 'open', area: 'หนองบวบหอม', plot_ids: '', workers: 'หม่อง + จิตร' },
    ];
    gData.activities = [
      { log_id: 'LP1', timestamp: '02/12/2569', plot_id: 'PNK', activity_group: 'รถไถเตรียมดิน/บำรุง', activity_detail: 'สับหญ้า', equipment: 'New Holland TS6020', operator: 'พร', remark: 'กำลังทำ' },
    ];
    gData.notes = [
      { date: '02/12/2569', workers: 'พร', text: 'รถไถใหญ่ (New Holland TS6020) (สับหญ้า) ตลาดนัดข้างขนส่งทุ่งคอก · เลิกเที่ยง' },
    ];
    let copied = ''; navigator.clipboard.writeText = (t) => { copied = t; return Promise.resolve(); }; window.alert = () => {};
    wsFrom = '2026-12-01'; wsTo = '2026-12-31';
    const hDec = workSumHtml(); copied = ''; wsCopy(); const cDec = copied;
    wsFrom = '2026-11-01'; wsTo = '2026-11-30';
    const hNov = workSumHtml(); copied = ''; wsCopy(); const cNov = copied;
    return { hDec, cDec, hNov, cNov };
  });
  // (a) เงินเบิกค่าแรง 10,000 โอน 01/12/2569 ขึ้นรอบ ธ.ค. ไม่ขึ้นซ้ำรอบ พ.ย. และไม่เอาเบิกซ่อม/settled
  expect(r.hDec.includes('เบิกค่าแรงล่วงหน้า') && r.hDec.includes('จำปา') && r.hDec.includes('10,000'), 'รอบ ธ.ค. บนจอไม่ขึ้นเงินเบิกจำปา');
  expect(!r.hDec.includes('ร้านช่างวุท') && !r.hDec.includes('3,000'), 'รอบ ธ.ค. เอาเบิกค่าซ่อม/ก้อนที่หักแล้วมาปน');
  expect(r.cDec.includes('จำปา 10,000 บ.') && !r.cDec.includes('ร้านช่างวุท'), `ข้อความ LINE ธ.ค. เงินเบิกไม่ถูก: ${r.cDec.slice(-140)}`);
  expect(!r.hNov.includes('จำปา') && !r.hNov.includes('10,000') && !r.cNov.includes('จำปา'), 'เงินเบิกโอน 1 ธ.ค. โผล่ซ้ำในสรุป พ.ย.');
  // (b) เฝ้าไร่ พ.ย. ขึ้น 16 คืน (15–30 พ.ย. 69) ไม่มี "(นับถึงคืนนี้)" และไม่นับคืนเกิน
  expect(r.hNov.includes('หม่อง + จิตร') && r.hNov.includes('16') && r.hNov.includes('(15–30 พ.ย. 69)'), `เฝ้าไร่ พ.ย. บนจอไม่ถูก: ${r.hNov.slice(0, 400)}`);
  expect(!r.hNov.includes('นับถึงคืนนี้') && !r.cNov.includes('นับถึงคืนนี้'), 'ยังมีคำว่า (นับถึงคืนนี้) หลงเหลืออยู่');
  expect(r.cNov.includes('หม่อง + จิตร เฝ้าไร่ หนองบวบหอม 16 คืน (15–30 พ.ย. 69)'), `เฝ้าไร่ พ.ย. ใน LINE ไม่ถูก: ${r.cNov}`);
  expect(!r.cNov.includes('ยังเฝ้าอยู่'), 'เดือนเก่า พ.ย. ไม่ควรขึ้น ยังเฝ้าอยู่');
  // (c) งานพร 2 ธ.ค. 69 เรียงช่วงเช้าก่อนช่วงบ่าย ทั้งสองบรรทัดมี TS6020 และไม่มี New Holland
  const lines = r.cDec.split('\n').filter((l) => l.includes('• พร :'));
  expect(lines.length === 2, `จำนวนบรรทัดงานพรไม่ถูก (${lines.length}): ${r.cDec}`);
  expect(lines[0].includes('ช่วงเช้า') && lines[0].includes('(นอกไร่)') && lines[1].includes('ช่วงบ่าย') && lines[1].includes('หนองกระทู้'), `ลำดับเช้า→บ่ายไม่ถูก: ${lines.join(' || ')}`);
  expect(lines.every((l) => l.includes('TS6020') && !l.includes('New Holland') && !l.includes('(TS6020)')), `รูปแบบรุ่นรถไม่ถูก: ${lines.join(' || ')}`);
  expect((lines[0].match(/เลิกเที่ยง/g) || []).length === 1, `คำว่า เลิกเที่ยง ซ้ำซ้อน: ${lines[0]}`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
});

// ===== เงินเบิกล่วงหน้า (2 ธ.ค. 69 รีวิว Gemini): แนบสลิปทีหลัง · หักแล้วหาย · จับคู่บิลไม่ผิดร้าน · ไม่มียอดต้องเตือน =====
const withAdv = (s) => { s.advances = [
  { adv_id: 'AV1', created: s.today, date: s.today, to: 'จำปา', kind: 'ค่าแรง', asset: '', job: '', amount: '10,000', photo_ids: '', note: '', status: 'open', settled_at: '', settled_ref: '' },
  { adv_id: 'AV2', created: s.today, date: s.today, to: 'ร้านช่างวุท', kind: 'ซ่อม/ต่อรถ', asset: 'สิบล้อคันที่ 1', job: 'ต่อกล่อง', amount: '50,000', photo_ids: '', note: '', status: 'open', settled_at: '', settled_ref: '' },
]; };
const openAdvCard = async (page) => { await tap(page.locator('.tab-btn[data-tab="stock"]')); await tap(page.getByText('ค่าใช้จ่าย / บิล')); await page.getByText('เงินเบิกล่วงหน้า').first().waitFor(); };
const PNG1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');

test('เงินเบิก: แนบสลิปเข้าก้อนที่บันทึกแล้ว → หลังบ้านได้รูป · ปุ่มเปลี่ยนเป็น "ดูสลิป (1)"', async ({ page, be, errors }) => {
  await openAdvCard(page);
  const row = page.locator('.vh-row', { hasText: 'ต่อกล่อง' });
  await row.locator('button', { hasText: 'แนบสลิป' }).waitFor();
  await page.evaluate(() => { advPicId = 'AV2'; }); // = กด "📷 แนบสลิป" (กดจริงจะเปิดหน้าเลือกรูปของเครื่อง ซึ่งเทสต์ปิดไม่ได้)
  await page.locator('#advFile').setInputFiles({ name: 'slip.png', mimeType: 'image/png', buffer: PNG1 });
  await page.locator('.vh-row', { hasText: 'ต่อกล่อง' }).locator('button', { hasText: 'ดูสลิป (1)' }).waitFor();
  const a = be.state.advances.find((x) => x.adv_id === 'AV2');
  expect(be.count('advOp') === 1 && String(a.photo_ids).split(',').filter(Boolean).length === 1, `หลังบ้านไม่ได้รูป: advOp ${be.count('advOp')} ครั้ง photo_ids="${a.photo_ids}"`);
  expect(!String(be.state.advances.find((x) => x.adv_id === 'AV1').photo_ids), 'รูปไปแนบผิดก้อน (จำปา)');
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, { setup: withAdv });

test('เงินเบิก: กด "หักแล้ว" → ก้อนนั้นหายจากจอ หลังบ้านเป็น settled · ก้อนอื่นยังอยู่', async ({ page, be, confirms, errors }) => {
  await openAdvCard(page);
  await tap(page.locator('.vh-row', { hasText: 'ค่าแรง' }).locator('button', { hasText: 'หักแล้ว' }));
  await page.waitForFunction(() => !document.body.innerText.includes('เบิกล่วงหน้า · ค่าแรง'));
  expect(be.state.advances.find((a) => a.adv_id === 'AV1').status === 'settled', 'หลังบ้านยังไม่เปลี่ยน AV1 เป็น settled');
  expect(await page.locator('.vh-row', { hasText: 'ต่อกล่อง' }).count() === 1, 'ก้อนร้านช่างวุทหายไปด้วย (ต้องเหลือ)');
  expect(confirms.length === 1, 'ไม่ถามยืนยันก่อนหัก');
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, { setup: withAdv });

test('เงินเบิก: จับคู่บิลกับก้อนเบิก — ร้าน/รถตรง = ใช่ · ร้านอื่นรถอื่น = ไม่ติ๊กผิด · ไม่มียอดกดบันทึกไม่ได้', async ({ page, be, errors }) => {
  const r = await page.evaluate(() => {
    const a = { to: 'ร้านช่างวุท', asset: 'สิบล้อคันที่ 1' };
    let msg = ''; const al = window.alert; window.alert = (m) => { msg = m; };
    chat.msgs.push({ ai: true, state: 'draft', items: [{ type: 'advance', to: 'จำปา', kind: 'ค่าแรง', amount: 0, date: todayISO() }] });
    chatCommit(chat.msgs.length - 1); window.alert = al;
    return { shop: advMatch(a, { shop: 'ช่างวุท', items: [] }), car: advMatch(a, { shop: 'ร้านอื่น', items: [{ asset: 'สิบล้อคันที่ 1' }] }),
      other: advMatch(a, { shop: 'ร้านโชคงามยนตการ', items: [{ asset: 'รถไถ 1' }] }), msg };
  });
  expect(r.shop && r.car, `บิลร้าน/รถเดียวกันจับคู่ไม่ได้: ${JSON.stringify(r)}`);
  expect(!r.other, 'บิลร้านอื่น รถอื่น ถูกจับคู่กับเงินเบิกร้านช่างวุท (ติ๊กผิดร้าน)');
  expect(r.msg.includes('ยังไม่มียอดเงิน') && be.count('chatApply') === 0, `เบิกไม่มียอดต้องเตือนและไม่บันทึก: "${r.msg}" chatApply ${be.count('chatApply')} ครั้ง`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, { setup: withAdv });

// ===== 2 ธ.ค. 69: เตือนอัปเดตไมล์ + ค้างซ่อมหน้าวันนี้ + ระบบสีความเร่งด่วน =====
test('หน้าวันนี้: นัดตามไมล์แสดงไมล์ปัจจุบัน/คงเหลือ + เตือนไมล์เก่า · แตะอัปเดตด้วยเลขไทยได้ทันที', async ({ page, be, errors }) => {
  const todoRow = page.locator('.status-row', { hasText: 'Isuzu dragon' });
  await todoRow.waitFor();
  const txt0 = await todoRow.innerText();
  expect(txt0.includes('601,000') && txt0.includes('อีก 866 กม.'), `ไม่แสดงไมล์ปัจจุบัน/คงเหลือ: ${txt0}`);
  expect(txt0.includes('อัปเดตไมล์'), `ไม่ขึ้นป้ายเตือนไมล์เก่า (เหลือ ≤1500 และไม่ได้อัปเดต >14 วัน): ${txt0}`);
  expect(await todoRow.locator('.u-pill-warn').count() >= 1, 'คงเหลือ ≤1,500 กม. / ไมล์เก่า ต้องใช้ป้าย .u-pill-warn');
  await tap(todoRow);
  await page.locator('#tdKmIn').waitFor();
  await page.locator('#tdKmIn').fill('๖๐๑๕๐๐'); // เลขไทย 601500 → เหลือ 366 กม. (วิกฤต ≤500)
  await tap(page.locator('#tdKmSv'));
  await page.waitForFunction(() => (gData.assets.find((a) => a.name === 'Isuzu dragon') || {}).odometer === '601500');
  expect(be.count('chatApply') === 1, `ต้องส่ง chatApply 1 ครั้ง (ได้ ${be.count('chatApply')})`);
  expect(be.state.assets.find((a) => a.name === 'Isuzu dragon').odometer === '601500', 'odometer หลังบ้านไม่อัปเดตเป็น 601500');
  const sheetTxt = await page.locator('#td5Sheet').innerText();
  expect(sheetTxt.includes('601,500') && sheetTxt.includes('อีก 366 กม.') && !sheetTxt.includes('⚠️ อัปเดตไมล์'), `แผ่นล่างไม่อัปเดตหลังบันทึกไมล์: ${sheetTxt.slice(0, 200)}`);
  expect(await page.locator('#td5Sheet .u-pill-crit').count() >= 1, 'คงเหลือ 366 กม. (≤500) ต้องเป็นป้ายวิกฤต .u-pill-crit');
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, {
  setup: (s) => {
    const d20 = beDate(Date.now() - 20 * 86400e3);
    s.assets.push({ asset_id: 'A_IZ', category: 'Car', name: 'Isuzu dragon', status: 'พร้อมใช้', odometer: '601000', updated_at: d20 });
    s.assetLogs.unshift({ log_id: 'AL_IZ', timestamp: d20, asset_name: 'Isuzu dragon', category: 'Car', event_type: '📝 บันทึก', detail: 'อัปเดตเลขไมล์ · ไมล์ 601,000', parts_or_battery: '-', ref_plot: '-' });
    s.reminders.push({ rem_id: 'RM_IZ', created: s.today, date: '', time: '', text: 'เปลี่ยนถ่ายน้ำมันเครื่อง Isuzu dragon (ที่ 601,866 กม.)', repeat: '', lead_days: '0', status: 'open', done_at: '', on_event: '', due_km: '601866' });
  },
});

test('หน้ารถ: การ์ดไมล์ล่าสุดแสดงวันที่อัปเดต + เตือนไมล์เก่า (>30 วัน) · แตะการ์ดอัปเดตไมล์ได้ทันที', async ({ page, be, errors }) => {
  await tap(page.locator('.tab-btn[data-tab="fleet"]'));
  await tap(page.locator('.srow-main', { hasText: 'Fortuner' }));
  await page.locator('#assetHistModal.show').waitFor();
  const tile0 = await page.locator('#vhKmTile').innerText();
  expect(tile0.includes('478,200') && tile0.includes('35 วัน') && tile0.includes('อัปเดตไมล์'), `การ์ดไมล์ไม่แสดงวันที่/ป้ายเตือนไมล์เก่า: ${tile0}`);
  await tap(page.locator('#vhKmTile'));
  await page.locator('#vhKmIn').waitFor();
  await page.locator('#vhKmIn').fill('479000');
  await tap(page.locator('#vhKmSv'));
  await page.waitForFunction(() => (gData.assets.find((a) => a.name === 'Fortuner') || {}).odometer === '479000');
  const tile1 = await page.locator('#vhKmTile').innerText();
  expect(tile1.includes('479,000') && tile1.includes('วันนี้') && !tile1.includes('⚠️ อัปเดตไมล์'), `การ์ดไมล์ไม่อัปเดตหลังบันทึก: ${tile1}`);
  const mBox = page.locator('#assetHistModal .vh-cd', { hasText: 'บำรุงตามระยะ' });
  expect((await mBox.innerText()).includes('อีก 7,335 กม.'), 'แถบบำรุงไม่คำนวณ กม. คงเหลือใหม่ (7,335 กม.)');
  expect(await mBox.locator('.u-ok', { hasText: 'อีก 7,335 กม.' }).count() === 1, 'ระยะปลอดภัย (>1,500 กม.) ต้องใช้ .u-ok ข้อความสีเขียวเรียบ');
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, {
  setup: (s) => {
    const d35 = beDate(Date.now() - 35 * 86400e3);
    s.assets.push({ asset_id: 'A_FT', category: 'Home', name: 'Fortuner', status: 'พร้อมใช้', odometer: '478200', updated_at: d35 });
    s.assetLogs.unshift({ log_id: 'AL_FT', timestamp: d35, asset_name: 'Fortuner', category: 'Home', event_type: '📝 บันทึก', detail: 'อัปเดตเลขไมล์ · ไมล์ 478,200', parts_or_battery: '-', ref_plot: '-' });
    s.reminders.push({ rem_id: 'RM_FT', created: s.today, date: '24/05/2570', time: '', text: 'เปลี่ยนถ่ายน้ำมันเครื่อง Fortuner (ที่ 486,335 กม.)', repeat: '', lead_days: '7', status: 'open', done_at: '', on_event: '', due_km: '486335' });
  },
});

test('หน้าวันนี้: รวมงาน "ค้างซ่อม" ของรถ (Jazz) ลงกล่องรอทำ นับรวมในป้าย · แตะแล้วเปิดหน้ารถทันที', async ({ page, errors }) => {
  const sec = page.locator('section', { has: page.locator('h2.sec-title', { hasText: /^รอทำ$/ }) });
  await sec.waitFor();
  const badge = await sec.locator('.sec-badge').innerText();
  expect(badge.includes('2 · ยังไม่มีวัน'), `ป้ายจำนวนรอทำต้องนับรวมค้างซ่อมเป็น 2 (ได้ "${badge}")`);
  const jRow = sec.locator('.status-row', { hasText: 'Jazz' });
  await jRow.waitFor();
  const jTxt = await jRow.innerText();
  expect(jTxt.includes('หน้าปัดเข็มไม่ขึ้น') && jTxt.includes('ค้างซ่อม'), `แถวค้างซ่อม Jazz ไม่ครบ: ${jTxt}`);
  await tap(jRow);
  await page.locator('#assetHistModal.show').waitFor();
  const title = await page.locator('#ahTitle').innerText();
  expect(title.includes('Jazz'), `แตะแถวค้างซ่อมแล้วไม่เปิดหน้ารถ Jazz (เปิด "${title}")`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, {
  setup: (s) => {
    s.assets.push({ asset_id: 'A_JZ', category: 'Home', name: 'Jazz', status: 'พร้อมใช้', updated_at: s.today });
    s.assetLogs.unshift({ log_id: 'AL_JZ', timestamp: s.today, asset_name: 'Jazz', category: 'Home', event_type: '🔧 ค้างซ่อม', detail: 'หน้าปัดเข็มไม่ขึ้น', parts_or_battery: 'รอซ่อม', ref_plot: '-' });
    s.reminders.push({ rem_id: 'RM_N1', created: s.today, date: '', time: '', text: 'เช็กหกล้อใหญ่', repeat: '', lead_days: '0', status: 'open', done_at: '', on_event: '', due_km: '' });
  },
});

test('สีตัวเลขความเร่งด่วน (WCAG กลางแดด): แยกสี วิกฤต/ระวัง/ปกติ + tabular-nums ถูกต้อง', async ({ page, errors }) => {
  const res = await page.evaluate(() => {
    const d = document.createElement('div');
    d.innerHTML = `${urgKmHtml(300)}${urgKmHtml(1200)}${urgKmHtml(8135)}${urgDayHtml(5, 'อีก 5 วัน')}${urgDayHtml(13, 'อีก 13 วัน')}${urgDayHtml(60, 'อีก 60 วัน')}<span class="u-num">478,200</span><span class="u-sub">2 ธ.ค.</span>`;
    document.body.appendChild(d);
    const cs = (el) => { const s = getComputedStyle(el); return { cls: el.className, color: s.color, bg: s.backgroundColor, tn: s.fontVariantNumeric }; };
    const out = [...d.children].map(cs);
    d.remove();
    return out;
  });
  expect(res[0].cls === 'u-pill-crit' && res[0].color === 'rgb(153, 27, 27)' && res[0].bg === 'rgb(254, 226, 226)' && res[0].tn.includes('tabular-nums'), `วิกฤตกม. สีไม่ตรง: ${JSON.stringify(res[0])}`);
  expect(res[1].cls === 'u-pill-warn' && res[1].color === 'rgb(154, 52, 18)' && res[1].bg === 'rgb(255, 237, 213)', `ระวังกม. สีไม่ตรง: ${JSON.stringify(res[1])}`);
  expect(res[2].cls === 'u-ok' && res[2].color === 'rgb(31, 94, 59)' && res[2].bg === 'rgba(0, 0, 0, 0)', `ปกติกม. ต้องเขียวเรียบไม่ใส่ pill: ${JSON.stringify(res[2])}`);
  expect(res[3].cls === 'u-pill-crit' && res[4].cls === 'u-pill-warn' && res[5].cls === 'u-ok', `เกณฑ์วันไม่ตรง: ${JSON.stringify(res.slice(3, 6))}`);
  expect(res[6].color === 'rgb(17, 24, 39)' && res[7].color === 'rgb(75, 85, 99)', `สีตัวเลขหลัก/รองไม่ตรง: ${JSON.stringify(res.slice(6))}`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
});

// ===== 2 ธ.ค. 69: หมุดจุดปัญหาบนแผนที่ไร่ (ชีตใหม่ Pins: เขียน/ปิด/ลบ) =====
// แปลง P01 มีขอบรอบพิกัด 15.300, 100.300 · หมุดในขอบ = เดาแปลงให้เอง
const PIN_BOX = '15.297,100.297;15.297,100.303;15.303,100.303;15.303,100.297';
const withPinPlot = (s) => { s.plots[0].boundary = PIN_BOX; s.plots[0].center_lat = '15.3'; s.plots[0].center_lng = '100.3'; };
async function openFarmMapT(page) {
  await page.evaluate(() => openFarmMap());
  await page.locator('#farmMapModal.show').waitFor();
  await page.waitForFunction(() => window.L && typeof fmMap !== 'undefined' && fmMap, null, { timeout: 15000 });
  await page.locator('#fmFabs').waitFor();
  await page.waitForFunction(() => !fmNeedFit, null, { timeout: 5000 }); // รอซูมพอดีแปลงรอบหลัง (600 ms) หมุดไม่ขยับตอนแตะ
  await page.evaluate(() => { fmMap.invalidateSize(); fmMap.setView([15.3008, 100.3], 17, { animate: false }); }); // ล็อกมุมมองให้หมุดอยู่กลางจอทุกครั้ง (ซูมพอดีแปลงของแอปขึ้นกับจังหวะเปิดหน้าต่าง)
}
const pinMk = (page, emoji) => page.locator('#fmMap .fm-pin-mk:not(.is-draft)', { hasText: emoji });

test('หมุดจุดปัญหา: ปักพร้อมรูป เน็ตหลุดแล้วกดซ้ำ → ชีตได้แถวเดียว รูปชุดเดียว · ปิดเลเยอร์หมุดไว้ก็เห็นหมุดที่เพิ่งปัก', async ({ page, be, errors }) => {
  await openFarmMapT(page);
  await tap(page.locator('#fmAddPinBtn'));
  await page.locator('#btnFmPinSave').waitFor();
  await page.evaluate(() => fmMap.fire('click', { latlng: L.latLng(15.3005, 100.3005) })); // = แตะจุดบนแผนที่ (ในขอบแปลง P01)
  await page.waitForFunction(() => fmPinForm && fmPinForm.plot_id === 'P01');
  expect((await page.locator('#fmPinLocTxt').innerText()).includes('ทดสอบ หน้าบ้าน'), 'ไม่เดาแปลงจากจุดที่แตะ');
  await tap(page.locator('#fmPanel .fm-pin-tag', { hasText: 'ท่อแตก/รั่ว' }));
  await page.locator('#fmPinNote').fill('ท่อเมนรั่วหัวแปลง');
  await page.locator('#fmPinFile').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: PNG1 });
  await page.locator('#fmPinPics .fm-pin-th').waitFor();
  // ครั้งแรก: ลงชีตแล้วแต่คำตอบหาย → แอปเด้งแจ้ง ฟอร์มยังอยู่
  const [dlg] = await Promise.all([page.waitForEvent('dialog', { timeout: 15000 }), page.locator('#btnFmPinSave').click()]);
  expect(dlg.message().includes('เชื่อมต่อไม่ได้'), `ข้อความที่แจ้ง: "${dlg.message()}"`);
  await page.waitForFunction(() => !document.getElementById('btnFmPinSave').disabled, null, { timeout: 15000 });
  errors.length = 0;
  await tap(page.locator('#btnFmPinSave')); // กดซ้ำด้วยฟอร์มเดิม
  await page.waitForFunction(() => !fmPinForm && fmSel && fmSel.kind === 'pin');
  expect(be.count('savePin') === 2, `ส่ง savePin ${be.count('savePin')} ครั้ง (ต้อง 2)`);
  expect(be.state.pins.length === 1, `ชีต Pins มี ${be.state.pins.length} แถว (ต้อง 1 = ไม่ลงซ้ำ)`);
  const p = be.state.pins[0];
  expect(p.plot_id === 'P01' && p.tag === 'ท่อแตก/รั่ว' && p.note === 'ท่อเมนรั่วหัวแปลง' && p.status === 'open', `ข้อมูลหมุดผิด: ${JSON.stringify(p)}`);
  expect(String(p.photo_ids).split(',').filter(Boolean).length === 1, `รูปต้องมี 1 รูป (ได้ "${p.photo_ids}")`);
  await pinMk(page, '🔧').waitFor().catch(() => { throw new Error('ปิดเลเยอร์หมุดไว้ ปักแล้วไม่เห็นหมุดบนแผนที่'); });
  expect(await page.evaluate(() => localStorage.getItem('raioy_fmpins')) === '1', 'ไม่ได้จำว่าเปิดเลเยอร์หมุดกลับแล้ว');
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, { setup: withPinPlot, dropFirst: 'savePin', storage: { raioy_fmpins: '0' } });

test('หมุดจุดปัญหา: "แก้ไขแล้ว" → ถามก่อน ชีตเป็น done หมุดหาย · "ลบ" → ถามก่อน แถวหาย หมุดอื่นไม่โดน', async ({ page, be, confirms, errors }) => {
  await openFarmMapT(page);
  await pinMk(page, '💧').waitFor();
  expect(await page.locator('#fmMap .fm-pin-mk').count() === 2, 'หมุดเปิดอยู่ต้องขึ้น 2 จุด');
  await tap(pinMk(page, '💧'));
  await tap(page.locator('#fmPanel button', { hasText: '✓ แก้ไขแล้ว' }));
  await page.waitForFunction(() => gData.pins.find((x) => x.pin_id === 'PN1').status === 'done');
  const a = be.state.pins.find((x) => x.pin_id === 'PN1');
  expect(a.status === 'done' && a.done_at === beDate(), `หลังบ้านไม่ปิดหมุด: ${JSON.stringify(a)}`);
  await pinMk(page, '💧').waitFor({ state: 'detached' });
  await tap(pinMk(page, '🌿'));
  await page.locator('#fmPinPhotos img').first().waitFor().catch(() => { throw new Error('แตะหมุดแล้วรูปไม่ขึ้น'); });
  await tap(page.locator('#fmPanel button', { hasText: /^ลบ$/ }));
  await pinMk(page, '🌿').waitFor({ state: 'detached' });
  expect(be.state.pins.length === 1 && be.state.pins[0].pin_id === 'PN1', `ลบผิดแถว: ${JSON.stringify(be.state.pins.map((x) => x.pin_id))}`);
  expect(confirms.length === 2, `ต้องถามยืนยัน 2 ครั้ง (ได้ ${confirms.length})`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, {
  setup: (s) => {
    withPinPlot(s);
    s.pins = [
      { pin_id: 'PN1', created: s.today, plot_id: 'P01', lat: '15.300500', lng: '100.299000', tag: 'น้ำขัง', note: 'แอ่งหัวแปลง', photo_ids: '', status: 'open', done_at: '' },
      { pin_id: 'PN2', created: s.today, plot_id: 'P01', lat: '15.301500', lng: '100.300500', tag: 'วัชพืช', note: '', photo_ids: 'PHX1', status: 'open', done_at: '' },
    ];
  },
});

// สร้างไฟล์ JPEG 1×1 จริงพร้อม EXIF GPS (Little-Endian) สำหรับทดสอบ exifGps + shrinkImage
const JPG1 = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
function makeExifJpg(lat, lng) {
  const tiff = Buffer.alloc(128);
  tiff.write('II', 0, 'ascii'); tiff.writeUInt16LE(42, 2); tiff.writeUInt32LE(8, 4);
  // IFD0 (offset 8): 1 entry → GPSInfoIFDPointer (0x8825) = 26
  tiff.writeUInt16LE(1, 8);
  tiff.writeUInt16LE(0x8825, 10); tiff.writeUInt16LE(4, 12); tiff.writeUInt32LE(1, 14); tiff.writeUInt32LE(26, 18);
  // GPS IFD (offset 26): 4 entries
  tiff.writeUInt16LE(4, 26);
  const ent = (i, tag, type, cnt, val) => {
    const o = 28 + i * 12;
    tiff.writeUInt16LE(tag, o); tiff.writeUInt16LE(type, o + 2); tiff.writeUInt32LE(cnt, o + 4);
    if (typeof val === 'string') tiff.write(val, o + 8, 'ascii'); else tiff.writeUInt32LE(val, o + 8);
  };
  ent(0, 1, 2, 2, lat < 0 ? 'S\0' : 'N\0');
  ent(1, 2, 5, 3, 80);
  ent(2, 3, 2, 2, lng < 0 ? 'W\0' : 'E\0');
  ent(3, 4, 5, 3, 104);
  const putDms = (off, v) => {
    const a = Math.abs(v), d = Math.floor(a), m = Math.floor((a - d) * 60), s = Math.round(((a - d) * 60 - m) * 6000);
    tiff.writeUInt32LE(d, off); tiff.writeUInt32LE(1, off + 4);
    tiff.writeUInt32LE(m, off + 8); tiff.writeUInt32LE(1, off + 12);
    tiff.writeUInt32LE(s, off + 16); tiff.writeUInt32LE(100, off + 20);
  };
  putDms(80, lat); putDms(104, lng);
  const app1 = Buffer.alloc(10 + tiff.length);
  app1.writeUInt16BE(0xFFE1, 0); app1.writeUInt16BE(8 + tiff.length, 2);
  app1.write('Exif\0\0', 4, 'ascii'); tiff.copy(app1, 10);
  return Buffer.concat([JPG1.subarray(0, 2), app1, JPG1.subarray(2)]);
}

test('หมุดจุดปัญหา: อ่าน EXIF GPS จากรูปถ่ายย้ายหมุดร่างอัตโนมัติ · ไฟล์ไม่มี EXIF ไม่ error', async ({ page, errors }) => {
  await openFarmMapT(page);
  await tap(page.locator('#fmAddPinBtn'));
  await page.locator('#btnFmPinSave').waitFor();
  // แนบไฟล์ไม่มี EXIF ก่อน → ต้องไม่ error และแนบรูปได้ปกติ
  await page.locator('#fmPinFile').setInputFiles({ name: 'noexif.png', mimeType: 'image/png', buffer: PNG1 });
  await page.locator('#fmPinPics .fm-pin-th').first().waitFor();
  // แนบ JPEG ที่มี EXIF GPS ในขอบแปลง P01 (15.301, 100.302) → หมุดร่างต้องย้ายตามและขึ้น "พิกัดจากรูปถ่าย"
  await page.locator('#fmPinFile').setInputFiles({ name: 'field.jpg', mimeType: 'image/jpeg', buffer: makeExifJpg(15.301, 100.302) });
  await page.waitForFunction(() => fmPinForm && fmPinForm.src === 'พิกัดจากรูปถ่าย');
  const locTxt = await page.locator('#fmPinLocTxt').innerText();
  expect(locTxt.includes('พิกัดจากรูปถ่าย') && locTxt.includes('ทดสอบ หน้าบ้าน'), `ข้อความพิกัดจากรูปไม่ตรง: ${locTxt}`);
  const xy = await page.evaluate(() => ({ lat: fmPinForm.lat, lng: fmPinForm.lng, pid: fmPinForm.plot_id }));
  expect(Math.abs(xy.lat - 15.301) < 0.0005 && Math.abs(xy.lng - 100.302) < 0.0005 && xy.pid === 'P01', `พิกัด EXIF ไม่ตรง: ${JSON.stringify(xy)}`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, { setup: withPinPlot });

test('หมุดจุดปัญหา: ย้ายหมุดเดิมที่บันทึกแล้ว → แตะจุดใหม่ ส่ง movePin อัปเดตพิกัดและ plot_id', async ({ page, be, errors }) => {
  await openFarmMapT(page);
  await tap(pinMk(page, '💧'));
  await tap(page.locator('#fmPanel button', { hasText: '📍 ย้ายหมุด' }));
  await page.locator('#btnFmPinMoveSave').waitFor();
  // แตะจุดใหม่ในขอบแปลง P02 (15.310, 100.310)
  await page.evaluate(() => fmMap.fire('click', { latlng: L.latLng(15.310, 100.310) }));
  await page.waitForFunction(() => fmPinMove && fmPinMove.plot_id === 'P02');
  const mvTxt = await page.locator('#fmPinMoveLocTxt').innerText();
  expect(mvTxt.includes('ทดสอบ หลังโรงเรือน'), `ไม่เดาแปลงใหม่ P02: ${mvTxt}`);
  await tap(page.locator('#btnFmPinMoveSave'));
  await page.waitForFunction(() => !fmPinMove && fmSel && fmSel.kind === 'pin');
  expect(be.count('movePin') === 1, `ต้องส่ง movePin 1 ครั้ง (ได้ ${be.count('movePin')})`);
  const p = be.state.pins.find((x) => x.pin_id === 'PN1');
  expect(p.plot_id === 'P02' && p.lat === '15.310000' && p.lng === '100.310000', `หลังบ้านไม่อัปเดตตำแหน่งหมุด: ${JSON.stringify(p)}`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, {
  setup: (s) => {
    withPinPlot(s);
    s.plots[1].boundary = '15.307,100.307;15.307,100.313;15.313,100.313;15.313,100.307';
    s.plots[1].center_lat = '15.31'; s.plots[1].center_lng = '100.31';
    s.pins = [
      { pin_id: 'PN1', created: s.today, plot_id: 'P01', lat: '15.300500', lng: '100.299000', tag: 'น้ำขัง', note: 'แอ่งหัวแปลง', photo_ids: '', status: 'open', done_at: '' },
    ];
  },
});

test('ราคาอ้อยขั้นต้น 69/70: สูตร caneByCcs ถูกต้อง · แสดง 1,100 และ ±66 ใน td5SugarCard, sugarStripHtml, sugarRender', async ({ page, errors }) => {
  const r = await page.evaluate(() => {
    const calc = [10, 12, 12.61, 9].map((c) => caneByCcs(c));
    sugar = null; sugarErr = '';
    const cardNoSugar = td5SugarCard();
    sugar = { price: 18.1, prev: 18.0, chg: 0.1, pct: 0.56, time: '09:00', series: [['2026-11', 18.0], ['2026-12', 18.1]] };
    const cardWithSugar = td5SugarCard();
    sgInline = true;
    const strip = sugarStripHtml();
    sugarRender();
    const renderHtml = $('sugar-body').innerHTML;
    $('cane-ccs-in').value = '12.61';
    caneCcsUpdate('12.61');
    const ccsOut = $('cane-ccs-out').textContent;
    return { calc, cardNoSugar, cardWithSugar, strip, renderHtml, ccsOut };
  });
  expect(JSON.stringify(r.calc) === JSON.stringify([1100, 1232, 1272.26, 1034]), `สูตร caneByCcs ผิด: ${JSON.stringify(r.calc)}`);
  expect(r.cardNoSugar.includes('1,100') && r.cardNoSugar.includes('66'), 'td5SugarCard ตอนยังไม่โหลดน้ำตาลไม่แสดง 1,100 / ±66');
  expect(r.cardWithSugar.includes('1,100') && r.cardWithSugar.includes('66'), 'td5SugarCard ตอนโหลดน้ำตาลแล้วไม่แสดง 1,100 / ±66');
  expect(r.strip.includes('1,100') && r.strip.includes('66'), 'sugarStripHtml ไม่แสดง 1,100 / ±66');
  expect(r.renderHtml.includes('1,100') && r.renderHtml.includes('66') && r.renderHtml.includes('69/70'), 'sugarRender ไม่แสดงการ์ดราคาอ้อย 69/70');
  expect(r.ccsOut.includes('1,272.26'), `ช่องคำนวณ CCS แสดงผลผิด: ${r.ccsOut}`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
});

test('แชต: ระบบสอนคำ/กติกาของไร่ (ChatRules) แสดงในตั้งค่า, เปิดแผ่นสอนคำ, และส่งเข้า chatCtx().rules', async ({ page, errors }) => {
  await page.evaluate(() => {
    gData.chatRules = [{ rule_id: 'CR1', phrase: 'เอารถใหญ่', meaning: 'หมายถึงรถหกล้อ Isuzu NPR', category: 'รถ-คนงาน' }];
    renderChatRulesList();
    openSet();
  });
  await page.locator('#setModal.show').waitFor();
  const togTxt = await page.locator('#set_chat_rules_sec .rg-tog').innerText();
  expect(togTxt.includes('กติกาที่สอนไว้ (1 ข้อ)') && togTxt.includes('▸ แตะดู'), `ปุ่มพับ ChatRules ไม่ตรง: ${togTxt}`);
  await page.locator('#set_chat_rules_sec .rg-tog').click();
  const secTxt = await page.locator('#set_chat_rules_sec').innerText();
  expect(secTxt.includes('พจนานุกรม / กติกาของไร่') && secTxt.includes('เอารถใหญ่') && secTxt.includes('Isuzu NPR'), 'หน้าตั้งค่าไม่แสดงรายการ ChatRules หลังแตะกาง');
  const rules = await page.evaluate(() => chatCtx().rules);
  expect(rules.length === 1 && rules[0].phrase === 'เอารถใหญ่' && rules[0].category === 'รถ-คนงาน', `chatCtx().rules ไม่ตรง: ${JSON.stringify(rules)}`);
  await page.evaluate(() => openChatRuleModal('', 'แปลงป๊า'));
  await page.locator('#chatRuleModal.show').waitFor();
  const phraseVal = await page.locator('#cr_phrase').inputValue();
  expect(phraseVal === 'แปลงป๊า', `ช่องคำ/วลีไม่รับค่าตั้งต้น: ${phraseVal}`);
  await page.evaluate(() => hideModal('chatRuleModal'));
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
});

function loadGasChat(seedSheets = {}) {
  const mkSheet = (rows = []) => {
    const sh = {
      rows: rows.map((r) => [...r]),
      getLastRow: () => sh.rows.length,
      getLastColumn: () => (sh.rows[0] || []).length,
      getDataRange: () => ({
        getDisplayValues: () => sh.rows.map((r) => r.map((v) => String(v ?? ''))),
        getValues: () => sh.rows.map((r) => [...r]),
      }),
      getRange: (r, c, nr = 1, nc = 1) => ({
        setNumberFormat() { return this; },
        setValue(v) { while (sh.rows.length < r) sh.rows.push([]); sh.rows[r - 1][c - 1] = v; },
        setValues(vals) {
          for (let i = 0; i < vals.length; i++) {
            while (sh.rows.length < r + i) sh.rows.push([]);
            for (let j = 0; j < vals[i].length; j++) sh.rows[r + i - 1][c + j - 1] = vals[i][j];
          }
        },
        getDisplayValue: () => String((sh.rows[r - 1] || [])[c - 1] ?? ''),
        getDisplayValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => String((sh.rows[r + i - 1] || [])[c + j - 1] ?? ''))),
      }),
    };
    return sh;
  };
  const sheets = {};
  Object.entries(seedSheets).forEach(([k, v]) => { sheets[k] = mkSheet(v); });
  const ss = {
    getSheetByName: (name) => sheets[name] || null,
    insertSheet: (name) => (sheets[name] = mkSheet([])),
  };
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    CacheService: { getScriptCache: () => ({ get: () => null, put: () => {} }) },
    Utilities: { formatDate: (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}` },
    SH: { ACT: 'Activities', ASSET: 'Assets', ALOG: 'AssetLogs', INV: 'Inventory', SLOG: 'StockLogs', PLOTS: 'Plots' },
    withLock_: (fn) => fn(),
    getTodayStr: () => '09/12/2569',
    getOrCreate_: (_, name, headers) => {
      if (!sheets[name]) sheets[name] = mkSheet(headers ? [headers] : []);
      return sheets[name];
    },
    appendRows_: (sh, rows) => { rows.forEach((r) => sh.rows.push([...r])); },
    headCol_: (sh, col) => { const h = sh.rows[0] || (sh.rows[0] = []); const i = h.indexOf(col); if (i !== -1) return i + 1; h.push(col); return h.length; },
    withHire_: (_, rows) => rows,
    syncPlots_: () => {},
    closeWatchesFor_: () => {},
    nameChatPhotos_: () => {},
    readSheet_: () => [],
    readAll_: () => ({}),
    console,
  };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(join(ROOT, 'gas', 'Rem.gs'), 'utf8'), ctx);
  vm.runInContext(readFileSync(join(ROOT, 'gas', 'Chat.gs'), 'utf8'), ctx);
  return { chatApply: ctx.chatApply, partOp: ctx.partOp, setAssetReg: ctx.setAssetReg, setPermitExpire: ctx.setPermitExpire, sheets };
}

test('GAS chatApply: แปลงวันที่ ISO YYYY-MM-DD → dd/mm/พ.ศ. ทุก op และไม่แตะค่า dd/mm/yyyy เดิม', async () => {
  const { chatApply, sheets } = loadGasChat({
    Activities: [['log_id', 'timestamp', 'plot_id', 'activity_group', 'activity_detail', 'equipment', 'quantity', 'operator', 'remark']],
    Assets: [['asset_id', 'category', 'name', 'status', 'issue_detail', 'plate', 'trailer_plate', 'odometer', 'updated_at', 'reg_expire', 'trailer_reg_expire']],
    AssetLogs: [['log_id', 'timestamp', 'asset_name', 'category', 'event_type', 'detail', 'parts_or_battery', 'ref_plot', 'photo_id']],
  });
  sheets.Assets.rows.push(['A1', 'รถไถ', 'รถไถ L5018', 'พร้อมใช้', '-', '', '', '100', '', '', '']);
  chatApply([
    { fn: 'act', p: { plotIds: ['P01'], activity_group: 'ไถ', custom_date: '2026-12-09' } },
    { fn: 'act', p: { plotIds: ['P01'], activity_group: 'ไถ', custom_date: '08/12/2569' } },
    { fn: 'rem', id: 'R_ISO', p: { text: 'จ่ายค่างวด', date: '2026-12-15' } },
    { fn: 'asset', asset: 'รถไถ L5018', date: '2026-12-09', detail: 'ถ่ายน้ำมันเครื่อง' },
    { fn: 'reg', asset: 'รถไถ L5018', plate: 'กข-1234', expire: '2027-01-05' },
  ], 'rid_iso_1');
  expect(sheets.Activities.rows[1][1] === '09/12/2569', `act ISO ต้องเป็น 09/12/2569 (ได้ ${sheets.Activities.rows[1][1]})`);
  expect(sheets.Activities.rows[2][1] === '08/12/2569', `act dd/mm/yyyy ต้องคงเดิม (ได้ ${sheets.Activities.rows[2][1]})`);
  expect(sheets.Reminders.rows[1][2] === '15/12/2569', `rem ISO ต้องเป็น 15/12/2569 (ได้ ${sheets.Reminders.rows[1][2]})`);
  expect(sheets.AssetLogs.rows[1][1] === '09/12/2569', `asset ISO ต้องเป็น 09/12/2569 (ได้ ${sheets.AssetLogs.rows[1][1]})`);
  expect(sheets.Assets.rows[1][9] === '05/01/2570', `reg expire ISO ต้องเป็น 05/01/2570 (ได้ ${sheets.Assets.rows[1][9]})`);
});

test('GAS chatApply: ประวัติรถมีชื่อร้าน/ช่าง → ปิดนัด อยู่ร้าน:<ชื่อรถ> อัตโนมัติ (รถอื่น/ไม่มีชื่อร้านไม่โดน)', async () => {
  const { chatApply, sheets } = loadGasChat({
    Assets: [
      ['asset_id', 'category', 'name', 'status', 'issue_detail', 'plate', 'trailer_plate', 'odometer', 'updated_at'],
      ['A1', 'รถบรรทุก', 'สิบล้อ Hino', 'อยู่ร้านช่าง', 'ต่อกล่อง', '', '', '50000', '01/12/2569'],
      ['A2', 'รถไถ', 'รถไถ L5018', 'อยู่ร้านช่าง', 'ซ่อมคลัตช์', '', '', '1200', '01/12/2569'],
    ],
    AssetLogs: [['log_id', 'timestamp', 'asset_name', 'category', 'event_type', 'detail', 'parts_or_battery', 'ref_plot', 'photo_id']],
    Reminders: [
      ['rem_id', 'created', 'date', 'time', 'text', 'repeat', 'lead_days', 'status', 'done_at', 'on_event', 'due_km'],
      ['R1', '01/12/2569', '10/12/2569', '', 'โทรเช็คอู่ สิบล้อ Hino', 'สัปดาห์', '0', 'open', '', 'อยู่ร้าน:สิบล้อ Hino', ''],
      ['R2', '01/12/2569', '', '', 'โทรเช็คร้าน รถไถ L5018', '', '0', 'open', '', 'อยู่ร้าน:รถไถ L5018', ''],
    ],
  });
  chatApply([
    { fn: 'asset', asset: 'สิบล้อ Hino', date: '2026-12-09', shop: 'ร้านช่างวุท', detail: 'แวะดูงานเชื่อม' },
    { fn: 'asset', asset: 'รถไถ L5018', date: '2026-12-09', detail: 'อัปเดตอาการเฉยๆ', kmOnly: true },
  ], 'rid_shop_1');
  expect(sheets.Reminders.rows[1][7] === 'done' && sheets.Reminders.rows[1][8] === '09/12/2569', `อยู่ร้าน:สิบล้อ Hino ต้องถูกปิดเป็น done (ได้ ${JSON.stringify(sheets.Reminders.rows[1])})`);
  expect(sheets.Reminders.rows[2][7] === 'open', `อยู่ร้าน:รถไถ L5018 ที่ไม่มีชื่อร้านต้องยัง open (ได้ ${sheets.Reminders.rows[2][7]})`);
});

test('GAS chatApply/partOp: จดค้างซ่อม/อะไหล่ที่มีชื่อร้านหรือช่าง → อัปเดตรถเป็น อยู่ร้านช่าง + รับรถกลับปิดค้างซ่อมยกชุด', async () => {
  const { chatApply, partOp, sheets } = loadGasChat({
    Assets: [
      ['asset_id', 'category', 'name', 'status', 'issue_detail', 'plate', 'trailer_plate', 'odometer', 'updated_at'],
      ['A1', 'รถไถ', 'รถไถ L5018', 'พร้อมใช้', '-', '', '', '1200', '01/12/2569'],
      ['A2', 'รถบรรทุก', 'สิบล้อ Hino', 'อยู่ร้านช่าง', 'งานเดิมที่อู่', '', '', '50000', '02/12/2569'],
      ['A3', 'รถกระบะ', 'Isuzu', 'พร้อมใช้', '-', '', '', '100000', '01/12/2569'],
    ],
    AssetLogs: [
      ['log_id', 'timestamp', 'asset_name', 'category', 'event_type', 'detail', 'parts_or_battery', 'ref_plot', 'photo_id'],
      ['AL_OLD1', '05/12/2569', 'รถไถ L5018', 'รถไถ', '🔧 ค้างซ่อม', 'เปลี่ยนซีลล้อ', 'รอซ่อม', '-', ''],
      ['AL_OLD2', '06/12/2569', 'สิบล้อ Hino', 'รถบรรทุก', '🔧 ค้างซ่อม', 'ซ่อมเบรค', 'รอซ่อม', '-', ''],
      ['AL_DONE', '01/12/2569', 'รถไถ L5018', 'รถไถ', '🔧 ค้างซ่อม', 'งานเก่าที่ปิดแล้ว', 'ซ่อมแล้ว 02/12/2569', '-', ''],
    ],
  });
  // 1) atodo มีชื่อร้าน/ช่าง และรถยังพร้อมใช้ → เปลี่ยนเป็น อยู่ร้านช่าง
  chatApply([{ fn: 'atodo', asset: 'รถไถ L5018', date: '2026-12-09', shop: 'ช่างฟลุ๊ก', detail: 'เช็คหน้าปัด' }], 'rid_q2_1');
  expect(sheets.Assets.rows[1][3] === 'อยู่ร้านช่าง', `atodo มีชื่อช่างต้องอัปเดตสถานะเป็น อยู่ร้านช่าง (ได้ ${sheets.Assets.rows[1][3]})`);
  expect(sheets.Assets.rows[1][4].includes('เช็คหน้าปัด') && sheets.Assets.rows[1][4].includes('ช่างฟลุ๊ก'), `รายละเอียดรถไม่ครบ: ${sheets.Assets.rows[1][4]}`);
  expect(sheets.Assets.rows[1][8] === '09/12/2569', `updated_at ต้องเป็น 09/12/2569 (ได้ ${sheets.Assets.rows[1][8]})`);
  // 2) atodo รถที่อยู่ร้านช่างอยู่แล้ว → ไม่ทับรายละเอียด/วันที่เดิม
  chatApply([{ fn: 'atodo', asset: 'สิบล้อ Hino', date: '2026-12-09', detail: 'ร้านช่างวุท ดูเพิ่มเติม' }], 'rid_q2_2');
  expect(sheets.Assets.rows[2][4] === 'งานเดิมที่อู่' && sheets.Assets.rows[2][8] === '02/12/2569', `รถที่อยู่ร้านช่างอยู่แล้วไม่ควรถูกทับ (ได้ ${JSON.stringify(sheets.Assets.rows[2])})`);
  // 3) partOp add ที่มีคำว่า ร้าน/ช่าง และไม่มีชื่อร้าน
  partOp({ fn: 'add', asset: 'Isuzu', date: '09/12/2569', items: ['กรองโซล่า (ร้านช่างวุท)'] });
  expect(sheets.Assets.rows[3][3] === 'อยู่ร้านช่าง' && sheets.Assets.rows[3][4].includes('กรองโซล่า'), `partOp ที่มีชื่อร้านต้องอัปเดตเป็น อยู่ร้านช่าง (ได้ ${JSON.stringify(sheets.Assets.rows[3])})`);
  // 4) partOp add ที่ไม่มีชื่อร้าน/ช่าง → ไม่เปลี่ยนสถานะรถ
  sheets.Assets.rows.push(['A4', 'รถไถ', 'รถไถ M6040', 'พร้อมใช้', '-', '', '', '900', '01/12/2569']);
  partOp({ fn: 'add', asset: 'รถไถ M6040', date: '09/12/2569', items: ['น้ำมันเครื่อง 6 ลิตร'] });
  expect(sheets.Assets.rows[4][3] === 'พร้อมใช้', `partOp ไม่มีชื่อร้านไม่ควรเปลี่ยนสถานะรถ (ได้ ${sheets.Assets.rows[4][3]})`);
  // 5) รับรถกลับ (state = done) → ปิด 🔧 ค้างซ่อม ของรถคันนั้นที่ รอซ่อม ยกชุด (ไม่กระทบรถอื่น / รายการที่ปิดแล้ว)
  chatApply([{ fn: 'astatus', asset: 'รถไถ L5018', date: '2026-12-10', state: 'done', detail: 'รับรถกลับเรียบร้อย' }], 'rid_q2_3');
  expect(sheets.Assets.rows[1][3] === 'พร้อมใช้' && sheets.Assets.rows[1][4] === '-', `รับรถกลับต้องกลับเป็น พร้อมใช้ (ได้ ${JSON.stringify(sheets.Assets.rows[1])})`);
  expect(sheets.AssetLogs.rows[1][6] === 'ซ่อมแล้ว 10/12/2569', `AL_OLD1 ต้องถูกปิดเป็น ซ่อมแล้ว 10/12/2569 (ได้ ${sheets.AssetLogs.rows[1][6]})`);
  expect(sheets.AssetLogs.rows[4][6] === 'ซ่อมแล้ว 10/12/2569', `ค้างซ่อมจาก atodo ต้องถูกปิดด้วย (ได้ ${sheets.AssetLogs.rows[4][6]})`);
  expect(sheets.AssetLogs.rows[2][6] === 'รอซ่อม', `ค้างซ่อมของ สิบล้อ Hino ต้องยัง รอซ่อม (ได้ ${sheets.AssetLogs.rows[2][6]})`);
  expect(sheets.AssetLogs.rows[3][6] === 'ซ่อมแล้ว 02/12/2569', `รายการที่ซ่อมแล้วเดิมต้องไม่ถูกเขียนทับ (ได้ ${sheets.AssetLogs.rows[3][6]})`);
});

test('ทะเบียน & ใบอนุญาตฯ: regDue ยุบ permit_no เหลือ 1 รายการ และข้ามรถ ไม่ได้ใช้งาน / งดต่อภาษี ใน regDue, renderFleet, td5Html', async ({ page, errors }) => {
  const r = await page.evaluate(() => {
    const plusDaysBE = (days) => {
      const d = new Date();
      d.setDate(d.getDate() + days);
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yy = d.getFullYear() + 543;
      return `${dd}/${mm}/${yy}`;
    };
    const pExp = plusDaysBE(45); // ≤60 วัน ต้องเตือนใบอนุญาตฯ
    const tExp = plusDaysBE(10); // ≤30 วัน ต้องเตือนภาษี
    gData.assets = [
      { category: 'Truck', name: 'สิบล้อ 1', status: 'พร้อมใช้', plate: '81-9629', reg_expire: plusDaysBE(120), permit_no: '2สพ.ข. 300/2564', permit_expire: pExp },
      { category: 'Truck', name: 'สิบล้อหน้ายาว', status: 'พร้อมใช้', plate: '80-3709', reg_expire: plusDaysBE(120), permit_no: '2สพ.ข. 300/2564', permit_expire: pExp },
      { category: 'Car', name: 'หกล้อใหญ่', status: 'พร้อมใช้', plate: '82-9356', reg_expire: tExp, permit_no: '2สพ.ข. 300/2564', permit_expire: pExp },
      { category: 'Truck', name: 'สิบล้อหน้ายาวคันที่ 2', status: 'ไม่ได้ใช้งาน', plate: '80-3711', reg_expire: plusDaysBE(-5), permit_no: '2สพ.ข. 300/2564', permit_expire: pExp, reg_note: 'ไม่ได้ใช้ · งดต่อภาษี' },
    ];
    gData.assetLogs = [
      { log_id: 'AL_OFF', timestamp: plusDaysBE(-3), asset_name: 'สิบล้อหน้ายาวคันที่ 2', category: 'Truck', event_type: 'จอดซ่อม', detail: 'รออะไหล่', status_after: 'รอซ่อม' },
    ];
    const due = regDue();
    const dueLabels = due.map((x) => x.label);
    const regHtml = regPaneHtml();
    fleetPane = 'mach';
    renderFleet();
    const fleetHtml = $('fleet-view').innerHTML;
    const todayHtml = td5Html([], {});
    return { dueLabels, regHtml, fleetHtml, todayHtml };
  });
  const permitCount = r.dueLabels.filter((l) => l.includes('2สพ.ข. 300/2564')).length;
  expect(permitCount === 1, `regDue ต้องยุบ permit_no เหลือ 1 รายการ (ได้ ${permitCount}: ${JSON.stringify(r.dueLabels)})`);
  expect(r.dueLabels.includes('หกล้อใหญ่'), 'regDue ต้องเตือนภาษี หกล้อใหญ่ ที่เหลือ ≤30 วัน');
  expect(!r.dueLabels.includes('สิบล้อหน้ายาวคันที่ 2'), 'regDue ต้องข้ามรถ ไม่ได้ใช้งาน / งดต่อภาษี');
  expect(r.regHtml.includes('🛡️ ใบอนุญาตประกอบการขนส่งส่วนบุคคล') && r.regHtml.includes('ไม่ได้ใช้ · งดต่อภาษี'), 'regPaneHtml ต้องแสดงการ์ดใบอนุญาตฯ และป้ายเทา ไม่ได้ใช้ · งดต่อภาษี');
  expect(r.fleetHtml.includes('ว่าง 2/2'), `renderFleet ต้องไม่นับรถ ไม่ได้ใช้งาน ในตัวส่วนพร้อมใช้ (ได้ HTML: ${r.fleetHtml.slice(0, 300)})`);
  expect(!r.todayHtml.includes('สิบล้อหน้ายาวคันที่ 2'), 'td5Html ต้องไม่แสดงรถ ไม่ได้ใช้งาน ในการ์ดรถค้างซ่อมหรือแบนเนอร์ทะเบียน');
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
});

test('GAS ทะเบียน: setAssetReg_ เติม 7 ฟิลด์ใหม่ผ่าน headCol_ และ setPermitExpire อัปเดตทุกคันที่ permit_no เดียวกัน', async () => {
  const { setAssetReg, setPermitExpire, sheets } = loadGasChat({
    Assets: [
      ['category', 'name', 'asset_name', 'status', 'plate', 'trailer_plate', 'reg_expire', 'trailer_reg_expire', 'note'],
      ['Truck', 'สิบล้อ 1', 'สิบล้อ 1', 'พร้อมใช้', '81-9629', '', '30/06/2570', '', ''],
      ['Truck', 'สิบล้อหน้ายาว', 'สิบล้อหน้ายาว', 'พร้อมใช้', '80-3709', '', '31/12/2570', '', ''],
    ],
    AssetLogs: [
      ['log_id', 'timestamp', 'asset_name', 'category', 'event_type', 'detail', 'status_after', 'note', 'photo_id'],
    ],
  });
  setAssetReg('สิบล้อ 1', { reg_date: '23/12/2520', permit_no: '2สพ.ข. 300/2564', permit_expire: '26/01/2570', vin: 'FM3MNLD-12626', engine_no: 'M10C-A15570', weight_spec: 'แม่ 12,500 กก.', reg_note: '' });
  setAssetReg('สิบล้อหน้ายาว', { permit_no: '2สพ.ข. 300/2564', permit_expire: '26/01/2570' });
  setPermitExpire('2สพ.ข. 300/2564', '26/01/2571');
  const head = sheets.Assets.rows[0];
  const idx = (k) => head.indexOf(k);
  expect(idx('reg_date') >= 9 && idx('permit_no') >= 9 && idx('permit_expire') >= 9 && idx('vin') >= 9 && idx('engine_no') >= 9 && idx('weight_spec') >= 9 && idx('reg_note') >= 9, 'คอลัมน์ใหม่ต้องต่อท้ายคอลัมน์ 1–9');
  expect(sheets.Assets.rows[1][idx('vin')] === 'FM3MNLD-12626', 'setAssetReg ต้องบันทึก vin');
  expect(sheets.Assets.rows[1][idx('permit_expire')] === '26/01/2571' && sheets.Assets.rows[2][idx('permit_expire')] === '26/01/2571', 'setPermitExpire ต้องอัปเดตทุกคันที่มี permit_no เดียวกัน');
});

test('แผนปุ๋ย: อัตราจริง 60 กก./ไร่ · ยอดซื้อหักคงเหลือไม่ติดลบ · ไม่กรอกราคาขึ้น — · บันทึกกระสอบลง remark', async ({ page, be, errors }) => {
  const { beDate } = await import('./fake-backend.mjs');
  const todayBE = beDate();
  await page.evaluate((tbe) => {
    gData.inventory.push(
      { item_id: 'FT_1', category: 'Fertilizer', name: 'ปุ๋ย 16-8-8', unit: 'กระสอบ', stock: '4', per_tank: '0' },
      { item_id: 'FT_2', category: 'Fertilizer', name: 'ปุ๋ย 21-0-0', unit: 'กระสอบ', stock: '2', per_tank: '0' },
    );
    gData.activities.unshift({
      log_id: 'F_ACT_1', timestamp: tbe, plot_id: 'P01', activity_group: 'ใส่ปุ๋ย',
      activity_detail: 'ใส่ปุ๋ยรองพื้น 16-8-8', equipment: '-', quantity: '14.4 กระสอบ', operator: 'สมชาย', remark: '[✅เสร็จสิ้น] 14.4 กระสอบ'
    });
    render();
  }, todayBE);

  // เปิดการ์ด 📋 แผนปุ๋ย-ยา ฤดูหน้า
  await tap(page.locator('#fp-card .fp-trig'));
  await page.locator('#fp-sum5').waitFor();
  const sumTxt = await page.locator('#fp-sum5').innerText();
  expect(sumTxt.includes('ปลูกใหม่ 12 ไร่') && sumTxt.includes('อ้อยตอ 8 ไร่'), `สรุปกลุ่มแปลงไม่ตรง: ${sumTxt}`);

  // อัตราจริงจาก 14.4 กระสอบ / 12 ไร่ = 60 กก./ไร่ (1.2 กระสอบ/ไร่)
  const rateHtml = await page.locator('#fp-body').innerText();
  expect(rateHtml.includes('เฉลี่ยจริง 60 กก./ไร่') && rateHtml.includes('1.2 กระสอบ/ไร่'), `ไม่ได้คำนวณอัตราจริง 60 กก./ไร่: ${rateHtml}`);

  // ยอดซื้อ 16-8-8: ปลูกใหม่ 12 ไร่ × 60 กก. = 14.4 กส. + อ้อยตอ 8 ไร่ × 50×(1/4) = 2 กส. → รวมใช้ 16.4 กส. หักคงเหลือ 4 = ซื้อ 12.4 กส.
  const calc1 = await page.locator('#fp-calc').innerText();
  expect(calc1.includes('16-8-8') && calc1.includes('16.4') && calc1.includes('12.4'), `ยอดซื้อ 16-8-8 ไม่ตรง: ${calc1}`);
  // ไม่กรอกราคา → ตารางเทียบทุนต้องขึ้น — (ห้ามเดา)
  expect(calc1.includes('—'), `ไม่กรอกราคาต้องขึ้น —: ${calc1}`);

  // ใส่คงเหลือเกินยอดใช้ (20 กส.) → ยอดต้องซื้อเป็น 0 ไม่ติดลบ
  const stock16 = page.locator('#fp-body input[oninput*="fertStock"][oninput*="16-8-8"]');
  await stock16.fill('20');
  const row16 = await page.locator('#fp-calc tr', { hasText: '16-8-8' }).first().innerText();
  expect(!/\s-\d/.test(row16) && /\b0\s*กส\./.test(row16), `ใส่คงเหลือเกินยอดใช้ต้องไม่ติดลบ: ${row16}`);

  // ตรวจ localStorage raioy_plan_v1 และปุ่มคืนค่าตั้งต้น
  const savedPlan = await page.evaluate(() => JSON.parse(localStorage.getItem('raioy_plan_v1') || '{}'));
  expect(savedPlan.fertStock && savedPlan.fertStock['16-8-8'] === '20', 'ไม่ได้บันทึกคงเหลือลง raioy_plan_v1');
  await tap(page.locator('#fp-body button', { hasText: 'คืนค่าตั้งต้น' }));
  const clearedPlan = await page.evaluate(() => localStorage.getItem('raioy_plan_v1'));
  expect(!clearedPlan, 'กดคืนค่าตั้งต้นแล้วต้องล้าง raioy_plan_v1');

  // งานใส่ปุ๋ย: กรอกช่องจำนวนกระสอบ → บันทึกลง remark "N กระสอบ"
  await openForm(page, 'ทดสอบ หน้าบ้าน');
  await tap(page.locator('#btn_g_fert'));
  await tickWorker(page, 'สมชาย');
  await page.locator('#fert_total').fill('15');
  await tap(page.locator('#btnSaveAct'));
  await page.locator('#actModal.show').waitFor({ state: 'hidden' });
  const saveArg = be.calls.find((c) => c.fn === 'saveActivities').args[0];
  expect(String(saveArg.remark || '').includes('15 กระสอบ'), `remark ต้องมี "15 กระสอบ" (ได้ "${saveArg.remark}")`);
  expect(!errors.length, `มี error ในหน้า: ${errors.join(' | ')}`);
});

const oldPendSetup = (withNote) => (s) => {
  s.activities.push({
    log_id: 'L9001_0',
    timestamp: beDate(Date.now() - 10 * 86400e3),
    plot_id: 'P01',
    activity_group: 'รถไถเตรียมดิน/บำรุง',
    activity_detail: 'ไถดะ',
    equipment: 'รถไถ 1',
    quantity: '-',
    operator: 'สมชาย',
    remark: '[⏳กำลังทำ] ทดสอบค้าง',
  });
  if (withNote) s.pendNotes.push({ batch: 'L9001', reason: 'รอรถไถ', updated: beDate(), by: '' });
};

test('ตรวจข้อมูล: กดปุ่มลัด "รอรถไถ" ในงานค้างเกิน 7 วัน → แสดง 📝 และการ์ดยังอยู่', async ({ page, be, errors }) => {
  await tap(page.locator('.grouped-card', { hasText: 'ตรวจข้อมูลอัตโนมัติ' }).locator('button', { hasText: 'ดู' }));
  await page.locator('#td5Bd.open').waitFor();
  const box = page.locator('#td5Bd .detail-box[data-dq-k="long:L9001"]');
  await box.waitFor();
  await tap(box.locator('button', { hasText: 'รอรถไถ' }));
  await box.getByText('📝 รอรถไถ').waitFor();
  expect(be.count('setPendReason') === 1, `ต้องเรียก setPendReason 1 ครั้ง (ได้ ${be.count('setPendReason')})`);
  expect(be.state.pendNotes.length === 1 && be.state.pendNotes[0].reason === 'รอรถไถ', 'หลังบ้านไม่ได้เก็บเหตุผล "รอรถไถ"');
  expect(await box.isVisible(), 'การ์ดงานค้างต้องยังอยู่หลังจดเหตุผล');
  await tap(page.locator('#td5Bd .sheet-close'));
  await page.locator('#td5Bd.open').waitFor({ state: 'hidden' });
  const cardTxt = await page.locator('.grouped-card', { hasText: 'ตรวจข้อมูลอัตโนมัติ' }).innerText();
  expect(cardTxt.includes('พบ 1 จุด') && cardTxt.includes('📝 รอรถไถ'), `การ์ดตรวจข้อมูลต้องยังแสดงเตือนและ 📝: ${cardTxt}`);
  expect(!errors.length, `มี error ในหน้า: ${errors.join(' | ')}`);
}, { setup: oldPendSetup(false) });

test('ตรวจข้อมูล: พิมพ์เหตุผลเองบันทึกได้ · ส่งเหตุผลว่างแล้วแถวถูกลบ', async ({ page, be, errors }) => {
  await tap(page.locator('.grouped-card', { hasText: 'ตรวจข้อมูลอัตโนมัติ' }).locator('button', { hasText: 'ดู' }));
  await page.locator('#td5Bd.open').waitFor();
  const box = page.locator('#td5Bd .detail-box[data-dq-k="long:L9001"]');
  await box.locator('input.pend-in').fill('อะไหล่ยังมาไม่ถึง');
  await tap(box.locator('button', { hasText: 'บันทึกเหตุผล' }));
  await box.getByText('📝 อะไหล่ยังมาไม่ถึง').waitFor();
  expect(be.state.pendNotes.length === 1 && be.state.pendNotes[0].reason === 'อะไหล่ยังมาไม่ถึง', 'บันทึกเหตุผลที่พิมพ์เองไม่สำเร็จ');

  await box.locator('input.pend-in').fill('');
  await tap(box.locator('button', { hasText: 'บันทึกเหตุผล' }));
  await page.waitForFunction(() => (gData.pendNotes || []).length === 0);
  expect(be.state.pendNotes.length === 0, `ส่งเหตุผลว่างแล้วแถวต้องถูกลบ (เหลือ ${be.state.pendNotes.length})`);
  const boxTxt = await box.innerText();
  expect(!boxTxt.includes('📝'), `ลบเหตุผลแล้วต้องไม่แสดง 📝: ${boxTxt}`);
  expect(!errors.length, `มี error ในหน้า: ${errors.join(' | ')}`);
}, { setup: oldPendSetup(false) });

test('ตรวจข้อมูล: ปิดงาน (ไม่มี [⏳กำลังทำ] แล้ว) การ์ดงานค้างหายเอง', async ({ page, be, errors }) => {
  const dqCard = page.locator('.grouped-card', { hasText: 'ตรวจข้อมูลอัตโนมัติ' });
  expect((await dqCard.innerText()).includes('พบ 1 จุด'), 'ก่อนปิดงานต้องพบ 1 จุด');
  await tap(dqCard.locator('button', { hasText: 'ดู' }));
  await page.locator('#td5Bd.open').waitFor();
  await tap(page.locator('#td5Bd .detail-box[data-dq-k="long:L9001"] button', { hasText: 'ดูในปฏิทิน' }));
  await page.locator('#ce_done').waitFor();
  await tap(page.locator('#ce_done'));
  await tap(page.locator('.cal-ed button.go', { hasText: 'บันทึก' }));
  await page.locator('.cal-ed').waitFor({ state: 'hidden' });
  expect(be.count('editActivities') === 1, `ต้องเรียก editActivities 1 ครั้ง (ได้ ${be.count('editActivities')})`);
  await dqCard.getByText('✓ ไม่พบจุดผิด').waitFor();
  expect(!errors.length, `มี error ในหน้า: ${errors.join(' | ')}`);
}, { setup: oldPendSetup(true) });

async function expectVisible(page, sel, msg) {
  expect(await page.locator(sel).isVisible(), msg);
}

test('บันทึกงาน: เปิดหน้าเจอ ⚡ จดด่วน ทันที · สลับไป 💬 แชตได้ · งานอื่น 3 ปุ่มบันทึกตรง 1 ต่อ', async ({ page, be, errors }) => {
  await tap(page.locator('.tab-btn[data-tab="log"]'));
  await expectVisible(page, '#pickWrap', 'เปิดแท็บแล้วไม่เจอโหมด ⚡ จดด่วน');
  expect(await page.locator('#logSeg button[data-m="pick"]').evaluate((b) => b.classList.contains('on')), 'ปุ่ม ⚡ จดด่วน ไม่ได้ active');
  expect(await page.locator('#log-view .task-btn').count() === 6, 'ปุ่มงานไร่เดิมต้องมี 6 ปุ่ม');
  expect(await page.locator('#log-view .pk-other-btn').count() === 3, 'ปุ่มงานอื่นต้องมี 3 ปุ่ม');
  const dims = await page.evaluate(() => [...document.querySelectorAll('#logSeg button, #log-view .pk-other-btn')].map((b) => ({ h: b.getBoundingClientRect().height, fs: parseFloat(getComputedStyle(b).fontSize) })));
  expect(dims.every((d) => d.h >= 44 && d.fs >= 13), `ขนาดปุ่ม/ฟอนต์ไม่ผ่านเกณฑ์: ${JSON.stringify(dims)}`);

  // 1) งานรถ / ซ่อมบำรุง → เลือกรถแล้วเปิด assetEditModal → บันทึกงานบำรุง 1 ต่อ
  await tap(page.locator('#log-view .pk-other-btn', { hasText: 'งานรถ / ซ่อมบำรุง' }));
  await page.locator('#qkVehModal.show').waitFor({ timeout: 5000 });
  await tap(page.locator('#qkVehBody button').first());
  await page.locator('#assetEditModal.show').waitFor({ timeout: 5000 });
  await page.locator('#ae_mt').fill('เปลี่ยนน้ำมันเครื่อง');
  await tap(page.locator('#btnMt'));
  await page.locator('#assetEditModal.show').waitFor({ state: 'hidden', timeout: 5000 });
  await page.waitForFunction(() => !document.querySelector('.modal-backdrop') && Date.now() >= ghostUntil, null, { timeout: 3000 });
  expect(be.count('saveAssetEvent') === 1, 'งานรถ/ซ่อมบำรุง ไม่ได้บันทึกตรงผ่าน saveAssetEvent');
  errors.length = 0;

  // 2) นัด / รอทำ → บันทึกตรง remOp ครั้งเดียว
  await tap(page.locator('#log-view .pk-other-btn', { hasText: 'นัด / รอทำ' }));
  await page.locator('#qkRemModal.show').waitFor({ timeout: 5000 });
  await page.locator('#qkr_text').fill('ต่อภาษีสิบล้อ');
  await tap(page.locator('#btnQkRemSave'));
  await page.locator('#qkRemModal.show').waitFor({ state: 'hidden', timeout: 5000 });
  await page.waitForFunction(() => !document.querySelector('.modal-backdrop') && Date.now() >= ghostUntil, null, { timeout: 3000 });
  expect(be.count('remOp') === 1 && be.state.reminders.some((r) => r.text === 'ต่อภาษีสิบล้อ'), 'นัด/รอทำ ไม่ได้บันทึกตรงผ่าน remOp');

  // 3) วันทำงานคน (นอกไร่) → บันทึกตรง chatApply(note) ครั้งเดียว
  await tap(page.locator('#log-view .pk-other-btn', { hasText: 'วันทำงานคน (นอกไร่)' }));
  await page.locator('#qkOffModal.show').waitFor({ timeout: 5000 });
  await tap(page.locator('#qko_workers button').first());
  await page.locator('#qko_text').fill('ตัดหญ้าบ้าน');
  await tap(page.locator('#btnQkOffSave'));
  await page.locator('#qkOffModal.show').waitFor({ state: 'hidden', timeout: 5000 });
  await page.waitForFunction(() => !document.querySelector('.modal-backdrop') && Date.now() >= ghostUntil, null, { timeout: 3000 });
  expect(be.count('chatApply') === 1 && be.state.notes.some((n) => n.text.includes('ตัดหญ้าบ้าน')), 'วันทำงานคนนอกไร่ ไม่ได้บันทึกตรง');

  // สลับไป 💬 แชตให้ AI ช่วย ได้ปกติ
  await tap(page.locator('#logSeg button[data-m="chat"]'));
  await expectVisible(page, '#chatIn', 'สลับไปโหมดแชต AI แล้วไม่เห็นช่องพิมพ์');
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
});

// ---------- รัน ----------
const filters = process.argv.slice(2);
const runCases = filters.length ? cases.filter((c) => filters.some((k) => c.name.includes(k))) : cases;
let failed = 0;
const t0 = Date.now();
for (const c of runCases) {
  const s = Date.now();
  let app;
  try {
    app = await openApp(c.opt);
    await c.fn(app);
    console.log(`✅ ${c.name} (${((Date.now() - s) / 1000).toFixed(1)} วิ)`);
  } catch (e) {
    failed++;
    const m0 = String(e.message).replace(/\x1b\[[0-9;]*m/g, ''), target = (/waiting for (.+)/.exec(m0) || [])[1];
    const why = m0.split('\n')[0].replace(/^locator\.(\w+): Timeout \d+ms exceeded\.?/, 'หาปุ่ม/หน้าที่ต้องกดไม่เจอ ($1)') + (target ? ` → ${target}` : '');
    const pageErr = app && app.errors.length ? ` · ในแอป: ${app.errors.join(' | ').slice(0, 300)}` : '';
    console.log(`::error::❌ ${c.name} → ${why}${pageErr}`);
    if (app) { mkdirSync(SHOTS, { recursive: true }); await app.page.screenshot({ path: join(SHOTS, `fail-${failed}.png`) }).catch(() => {}); }
  } finally {
    if (app) await app.ctx.close();
  }
}
await browser.close();
server.close();
const filterNote = filters.length ? ` · รันเฉพาะ ${runCases.length}/${cases.length} เคส` : '';
console.log(`${failed ? '❌' : '✅'} ผ่าน ${runCases.length - failed}/${runCases.length} เคส${filterNote} · ${((Date.now() - t0) / 1000).toFixed(1)} วิ`);
process.exit(failed ? 1 : 0);
