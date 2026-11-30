// ด่านตรวจก่อน deploy (รันใน GitHub Actions ก่อนขึ้นจริง · รันเองได้: node tools/check.mjs)
// เปลี่ยนกฎที่เคยเขียนไว้แค่ใน CLAUDE.md / PROJECT.md ให้เป็นการตรวจอัตโนมัติ ไม่ผ่าน = ไม่ deploy
// เพิ่มกฎใหม่: เขียนฟังก์ชันตรวจแล้วเรียก fail('ข้อความ') เมื่อผิด
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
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
function inlineScripts(file) {
  const html = read(file);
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
inlineScripts('index.html');
inlineScripts('gas/Index.html');
for (const f of readdirSync('gas').filter((f) => f.endsWith('.gs'))) syntax(`gas/${f}`, read(`gas/${f}`));
rmSync(tmp, { recursive: true, force: true });

// 2) PROJECT.md ≤ 150 บรรทัด (CLAUDE.md)
const projLines = read('PROJECT.md').split('\n').length;
if (projLines > 150) fail(`PROJECT.md ยาว ${projLines} บรรทัด (เกิน 150) → ย้ายส่วนเก่าไป HISTORY.md`);

// 3) roadmap.json อ่านได้ และช่อง "เสร็จแล้ว" ≤ 10 รายการ (CLAUDE.md)
try {
  const rm = JSON.parse(read('roadmap.json'));
  const done = (rm.sections || []).find((s) => /เสร็จ/.test(s.title || ''));
  if (!done) fail('roadmap.json ไม่มีส่วน "เสร็จแล้ว"');
  else if ((done.items || []).length > 10) fail(`roadmap.json ช่องเสร็จแล้วมี ${done.items.length} รายการ (เกิน 10)`);
} catch (e) {
  fail(`roadmap.json อ่านไม่ได้ (JSON พัง): ${e.message}`);
}

// 4) กฎ iOS 26 โหมดไอคอน (PROJECT.md — ห้ามเปลี่ยนกลับ)
const idx = read('index.html');
const must = [
  [/<meta name="apple-mobile-web-app-status-bar-style" content="default">/, 'แถบสถานะ iOS ต้องเป็น content="default"'],
  [/<meta name="theme-color" content="#1F5E3B">/i, 'theme-color ต้องเป็น #1F5E3B'],
  [/html\s*\{[^}]*background:\s*#1F5E3B/i, 'พื้น html ต้องเป็น #1F5E3B'],
  [/#sbar\s*\{[^}]*background:\s*#1F5E3B/i, '#sbar ต้องเป็นแถบเขียว #1F5E3B'],
  [/^\s*button\s*\{[^}]*color:\s*inherit/m, 'ต้องมี button { color: inherit } (กัน iOS ระบายปุ่มสีน้ำเงิน)'],
];
for (const [re, msg] of must) if (!re.test(idx)) fail(`กฎ iOS: ${msg}`);

// 5) ที่อยู่หลังบ้านต้องตรงกัน: API_URL ในหน้าเว็บ = DEPLOYMENT_ID ใน workflow (ห้ามเปลี่ยน)
const depId = (/DEPLOYMENT_ID:\s*(\S+)/.exec(read('.github/workflows/gas-deploy.yml')) || [])[1];
const apiId = (/const API_URL = 'https:\/\/script\.google\.com\/macros\/s\/([^/]+)\/exec'/.exec(idx) || [])[1];
if (!depId || !apiId) fail('หา DEPLOYMENT_ID หรือ API_URL ไม่เจอ');
else if (depId !== apiId) fail(`API_URL ในหน้าเว็บ (${apiId}) ไม่ตรง DEPLOYMENT_ID (${depId})`);

// 6) ตัวประทับเวอร์ชันต้องยังอยู่ (static.yml แทนค่าตอน deploy · ถ้าหาย แอปเช็กเวอร์ชันใหม่ไม่ได้)
if (!idx.includes("const APP_BUILD = '__BUILD__'")) fail("index.html ต้องมี const APP_BUILD = '__BUILD__' (ให้ workflow ประทับเวอร์ชัน)");

if (errors.length) {
  console.log(`❌ ไม่ผ่าน ${errors.length} ข้อ:`);
  for (const e of errors) console.log(`::error::${e}`);
  process.exit(1);
}
console.log('✅ ผ่านทุกข้อ');
