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
// opt.delay = หน่วงคำตอบหลังบ้าน (ms) · opt.dropFirst = ชื่อคำสั่งที่ "ลงชีตแล้วแต่คำตอบหาย" ครั้งแรก (จำลองเน็ตหลุด)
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
      if (opt.delay) await new Promise((ok) => setTimeout(ok, opt.delay));
      if (opt.dropFirst === body.fn && !dropped.has(body.fn)) { dropped.add(body.fn); return route.abort('internetdisconnected'); }
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(res) });
    }
    if (/(^|\.)(jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|googleapis\.com|gstatic\.com)$/.test(u.hostname)) return route.continue();
    return route.abort(); // เว็บภายนอกอื่น (อากาศ แผนที่ ราคา) ไม่ใช้ในเทสต์
  });
  await page.goto(APP);
  await page.waitForFunction(() => typeof gData !== 'undefined' && gData.plots && gData.plots.length === 2, null, { timeout: 15000 }); // โหลดข้อมูลจำลองเสร็จ
  return { be, ctx, page, errors };
}

// เส้นทางหลัก: แท็บแปลง → แตะแปลง → "+ จดงานแปลงนี้" → ฟอร์ม (ขึ้นน้ำเป็นค่าเริ่ม) → ติ๊กคน
async function openWaterForm(page, plotName) {
  await page.locator('.tab-btn[data-tab="all"]').click();
  await page.locator('.plot-row', { hasText: plotName }).click();
  await page.getByText('+ จดงานแปลงนี้').click();
  await page.locator('#actModal.show').waitFor();
  expect(await page.locator('#btn_g_water.active').count() === 1, 'ฟอร์มไม่ได้เลือก "ขึ้นน้ำ" เป็นค่าเริ่ม');
  await page.locator('#actModal label', { hasText: 'สมชาย' }).click();
}

// ---------- เคส ----------
const cases = [];
const test = (name, fn, opt) => cases.push({ name, fn, opt });
const expect = (ok, msg) => { if (!ok) throw new Error(msg); };

test('เปิดแอปได้ ไม่มี error · เห็นแปลงครบ', async ({ page, errors }) => {
  await page.locator('.tab-btn[data-tab="all"]').click();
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
  await btn.click({ force: true, timeout: 1000 }).catch(() => {}); // ปุ่มควรถูกปิดไว้แล้ว
  await btn.click({ force: true, timeout: 1000 }).catch(() => {});
  await page.locator('#actModal').waitFor({ state: 'hidden', timeout: 10000 });
  expect(be.count('saveActivities') === 1, `ส่งบันทึก ${be.count('saveActivities')} ครั้ง (ต้อง 1)`);
  expect(be.state.activities.length === 1, `ในชีตมี ${be.state.activities.length} แถว (ต้อง 1)`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, { delay: 1500 });

test('เน็ตหลุดตอนบันทึก (ลงชีตแล้ว) แล้วกดบันทึกอีกครั้ง → ไม่ลงซ้ำ และบอกผู้ใช้', async ({ page, be, errors }) => {
  await openWaterForm(page, 'ทดสอบ หน้าบ้าน');
  await page.locator('#btnSaveAct').click();
  // ครั้งแรก: หลังบ้านลงแล้ว แต่คำตอบไม่กลับ → แอปต้องแจ้งพัง และหน้าต่างยังเปิดให้กดใหม่
  await page.waitForFunction(() => !document.getElementById('btnSaveAct').disabled, null, { timeout: 15000 });
  expect(errors.some((e) => e.includes('เชื่อมต่อไม่ได้')), `ไม่ได้แจ้งว่าเชื่อมต่อไม่ได้ (${errors.join(' | ') || 'ไม่มีข้อความ'})`);
  errors.length = 0;
  await expectVisible(page, '#actModal.show', 'หน้าต่างบันทึกปิดไปเอง ทั้งที่บันทึกไม่สำเร็จ');
  await page.locator('#btnSaveAct').click(); // กดใหม่ด้วยข้อมูลเดิม
  await page.getByText('งานนี้บันทึกไปแล้วเมื่อสักครู่ ไม่ลงซ้ำ').waitFor({ timeout: 10000 });
  expect(be.count('saveActivities') === 2, `ส่งบันทึก ${be.count('saveActivities')} ครั้ง (ต้อง 2)`);
  expect(be.state.activities.length === 1, `ในชีตมี ${be.state.activities.length} แถว (ต้อง 1 = ไม่ลงซ้ำ)`);
  expect(!errors.length, `มี error: ${errors.join(' | ')}`);
}, { dropFirst: 'saveActivities' });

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
    const why = String(e.message).split('\n')[0].replace(/^locator\.(\w+): Timeout \d+ms exceeded\.?/, 'หาปุ่ม/หน้าที่ต้องกดไม่เจอ ($1)');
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
