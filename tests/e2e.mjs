// ชุดทดสอบกดจริง (Playwright): เปิดแอปในเบราว์เซอร์ขนาด iPhone แล้วกดแบบคนใช้
// หลังบ้านเป็นของจำลอง (tests/fake-backend.mjs) ไม่แตะ Google Sheet จริง
// รันเอง: npm i --no-save playwright && npx playwright install chromium && node tests/e2e.mjs
// เพิ่มเคส: แก้บั๊กอะไร ให้เขียนเคสที่กดซ้ำบั๊กนั้นไว้ด้านล่าง บั๊กเดิมจะไม่กลับมา
import { chromium, devices } from 'playwright';
import http from 'node:http';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBackend } from './fake-backend.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = join(ROOT, 'tests', 'shots'); // ภาพหน้าจอตอนเคสพัง (Action แนบให้ดาวน์โหลด)

// ---------- เปิดเว็บจากไฟล์ใน repo ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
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
  const be = createBackend();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'th-TH', timezoneId: 'Asia/Bangkok' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000); // หาปุ่มไม่เจอภายใน 8 วิ = พัง (ไม่ต้องรอ 30 วิ)
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => { errors.push(`แอปเด้งข้อความ: ${d.message()}`); d.accept(); });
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
    return route.abort(); // เว็บภายนอกอื่น (ฟอนต์ อากาศ แผนที่ ราคา) ไม่ใช้ในเทสต์ · ตัดทิ้งให้เร็วและไม่พังเพราะเว็บอื่นล่ม
  });
  await page.goto(APP);
  await page.waitForFunction(() => typeof gData !== 'undefined' && gData.plots && gData.plots.length === 2, null, { timeout: 15000 }); // โหลดข้อมูลจำลองเสร็จ
  return { be, ctx, page, errors };
}

// แตะแบบคน: เลื่อนให้อยู่กลางจอก่อน (Playwright เลื่อนชิดขอบบน → ไปอยู่ใต้แถบหัวที่ค้างอยู่ → กดไม่โดน = เทสต์พังมั่ว)
async function tap(loc) {
  await loc.waitFor({ state: 'visible' });
  await loc.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await loc.click();
}

// เส้นทางหลัก: แท็บแปลง → แตะแปลง → "+ จดงานแปลงนี้" → ฟอร์ม (ขึ้นน้ำเป็นค่าเริ่ม) → ติ๊กคน
async function openWaterForm(page, plotName) {
  await tap(page.locator('.tab-btn[data-tab="all"]'));
  await tap(page.locator('.plot-row', { hasText: plotName }));
  await tap(page.getByText('+ จดงานแปลงนี้'));
  await page.locator('#actModal.show').waitFor();
  expect(await page.locator('#btn_g_water.active').count() === 1, 'ฟอร์มไม่ได้เลือก "ขึ้นน้ำ" เป็นค่าเริ่ม');
  await tap(page.locator('#actModal label', { hasText: 'สมชาย' }));
}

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

async function expectVisible(page, sel, msg) {
  expect(await page.locator(sel).isVisible(), msg);
}

// ---------- รัน ----------
let failed = 0;
const t0 = Date.now();
for (const c of cases) {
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
console.log(`${failed ? '❌' : '✅'} ผ่าน ${cases.length - failed}/${cases.length} เคส · ${((Date.now() - t0) / 1000).toFixed(1)} วิ`);
process.exit(failed ? 1 : 0);
