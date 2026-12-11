// ด่านตรวจก่อน deploy (รันใน GitHub Actions ก่อนขึ้นจริง · รันเองได้: node tools/check.mjs)
// เปลี่ยนกฎที่เคยเขียนไว้แค่ใน CLAUDE.md / PROJECT.md ให้เป็นการตรวจอัตโนมัติ ไม่ผ่าน = ไม่ deploy
// เพิ่มกฎใหม่: เขียนฟังก์ชันตรวจแล้วเรียก fail('ข้อความ') เมื่อผิด
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const errors = [];
const fail = (msg) => errors.push(msg);
const read = (p) => readFileSync(p, 'utf8');

// 1) JavaScript ต้องไม่พัง: <script> ในหน้าเว็บ + ไฟล์ .gs หลังบ้าน (เช็กไวยากรณ์ด้วย node --check)
const tmp = mkdtempSync(join(tmpdir(), 'raioy-check-'));
function syntax(label, code) {
  const f = join(tmp, 'x.js');
  writeFileSync(f, code);
  try {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  } catch (e) {
    const out = String(e.stderr || e.message);
    const at = (/x\.js:(\d+)/.exec(out) || [])[1];
    const why = (/^\w*Error: .*$/m.exec(out) || [out.split('\n')[0]])[0];
    const msg = (at ? `บรรทัด ${at} · ` : '') + why;
    fail(`JavaScript พัง: ${label} → ${msg}`);
  }
}
// หมายเหตุ: ถ้าวันหน้าใส่แท็ก Apps Script <? ... ?> ใน <script> ของ gas/Index.html ข้อนี้จะฟ้องผิด ต้องตัดแท็กออกก่อนตรวจ
function inlineScripts(file) {
  const html = read(file).replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' ')); // ข้าม <script> ที่ถูกคอมเมนต์ (คงเลขบรรทัด)
  const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    const attrs = m[1] || '';
    if (/\bsrc=/.test(attrs) || /type=["']?(application\/(ld\+)?json|text\/template)/i.test(attrs)) continue;
    const line = html.slice(0, m.index).split('\n').length;
    // เว้นบรรทัดให้ตรงกับไฟล์จริง เวลาพังจะบอกเลขบรรทัดถูก
    syntax(`${file} (script เริ่มบรรทัด ${line})`, '\n'.repeat(line - 1) + m[2]);
  }
}
try {
  inlineScripts('index.html');
  inlineScripts('gas/Index.html');
  if (existsSync('js')) {
    for (const f of readdirSync('js').filter((f) => f.endsWith('.js')).sort()) syntax(`js/${f}`, read(`js/${f}`));
  }
  const gsFiles = readdirSync('gas').filter((f) => f.endsWith('.gs')).sort();
  const before = errors.length;
  for (const f of gsFiles) syntax(`gas/${f}`, read(`gas/${f}`));
  // Apps Script รวมทุก .gs ไว้ใน global scope เดียว: const/let ชื่อซ้ำข้ามไฟล์ = พังตอนขึ้นจริง (ตรวจเมื่อทุกไฟล์ผ่านแล้ว จะได้ไม่ฟ้องซ้ำ)
  if (errors.length === before) syntax('gas/*.gs รวมกัน (ชื่อ const/let ซ้ำข้ามไฟล์?)', gsFiles.map((f) => read(`gas/${f}`)).join('\n;\n'));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

// ไฟล์ JSON ที่ต้องอ่านได้ (appsscript.json พัง = clasp push พัง)
for (const f of ['gas/appsscript.json', 'chems.json']) {
  try { JSON.parse(read(f)); } catch (e) { fail(`${f} อ่านไม่ได้ (JSON พัง): ${e.message}`); }
}

// 2) PROJECT.md ≤ 150 บรรทัด (CLAUDE.md)
const projLines = read('PROJECT.md').replace(/\r?\n$/, '').split('\n').length;
if (projLines > 150) fail(`PROJECT.md ยาว ${projLines} บรรทัด (เกิน 150) → ย้ายส่วนเก่าไป HISTORY.md`);

// 3) roadmap.json อ่านได้ และช่อง "เสร็จแล้ว" ≤ 10 รายการ (CLAUDE.md)
try {
  const rm = JSON.parse(read('roadmap.json'));
  const done = (rm.sections || []).find((s) => /^\s*เสร็จแล้ว/.test(s.title || ''));
  if (!done) fail('roadmap.json ไม่มีส่วน "เสร็จแล้ว"');
  else if ((done.items || []).length > 10) fail(`roadmap.json ช่องเสร็จแล้วมี ${done.items.length} รายการ (เกิน 10)`);
} catch (e) {
  fail(`roadmap.json อ่านไม่ได้ (JSON พัง): ${e.message}`);
}

// 4) กฎ iOS 26 โหมดไอคอน (PROJECT.md — ห้ามเปลี่ยนกลับ)
const idx = read('index.html');
// อ่านค่า content ของ <meta name="..."> ไม่สนเครื่องหมายคำพูด ลำดับ attribute หรือ />
const meta = (name) => {
  for (const [tag] of idx.matchAll(/<meta\b[^>]*>/gi)) {
    if (new RegExp(`\\bname\\s*=\\s*["']?${name}["'\\s/>]`, 'i').test(tag)) {
      return ((/\bcontent\s*=\s*["']?([^"'\s>]+)/i.exec(tag) || [])[1] || '').toLowerCase();
    }
  }
  return null;
};
if (meta('apple-mobile-web-app-status-bar-style') !== 'default') fail('กฎ iOS: แถบสถานะ iOS (apple-mobile-web-app-status-bar-style) ต้องเป็น default');
if (meta('theme-color') !== '#1f5e3b') fail('กฎ iOS: theme-color ต้องเป็น #1F5E3B');
const must = [
  [/html\s*\{[^}]*background:\s*#1F5E3B/i, 'พื้น html ต้องเป็น #1F5E3B'],
  [/#sbar\s*\{[^}]*background:\s*#1F5E3B/i, '#sbar ต้องเป็นแถบเขียว #1F5E3B'],
  [/^\s*button\s*\{[^}]*color:\s*inherit/m, 'ต้องมี button { color: inherit } (กัน iOS ระบายปุ่มสีน้ำเงิน)'],
];
const idxCss = idx + '\n' + (existsSync('css/style.css') ? read('css/style.css') : '');
for (const [re, msg] of must) if (!re.test(idxCss)) fail(`กฎ iOS: ${msg}`);

// 5) ที่อยู่หลังบ้านต้องตรงกัน: API_URL ในหน้าเว็บ = DEPLOYMENT_ID ใน workflow (ห้ามเปลี่ยน)
const depId = (/DEPLOYMENT_ID:\s*(\S+)/.exec(read('.github/workflows/gas-deploy.yml')) || [])[1];
const apiSrc = idx + '\n' + (existsSync('js/core.js') ? read('js/core.js') : '');
const apiId = (/const API_URL = 'https:\/\/script\.google\.com\/macros\/s\/([^/]+)\/exec'/.exec(apiSrc) || [])[1];
if (!depId || !apiId) fail('หา DEPLOYMENT_ID หรือ API_URL ไม่เจอ');
else if (depId !== apiId) fail(`API_URL ในหน้าเว็บ (${apiId}) ไม่ตรง DEPLOYMENT_ID (${depId})`);

// 6) ตัวประทับเวอร์ชันต้องยังอยู่ (static.yml แทนค่าตอน deploy · ถ้าหาย แอปเช็กเวอร์ชันใหม่ไม่ได้)
if (!apiSrc.includes("const APP_BUILD = '__BUILD__'")) fail("index.html หรือ js/core.js ต้องมี const APP_BUILD = '__BUILD__' (ให้ workflow ประทับเวอร์ชัน)");

if (errors.length) {
  console.log(`❌ ไม่ผ่าน ${errors.length} ข้อ:`);
  for (const e of errors) console.log(`::error::${e}`);
  process.exit(1);
}
console.log('✅ ผ่านทุกข้อ');
