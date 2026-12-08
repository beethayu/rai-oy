// ===== 🔔 นัด/เตือน (K2 16 พ.ย. 69) — เรื่องในไร่หรือนอกไร่ ไม่ใช่งานของแปลง (ไม่ลงผัง/สต็อก) =====
// date = dd/MM/yyyy พ.ศ. · time = "09:00" ว่างได้ · repeat = '' | 'วัน' | 'สัปดาห์' | 'เดือน' | 'ปี' (วัน/สัปดาห์ เพิ่ม 16 พ.ย. 09:00 ผู้ใช้ขอ) · lead_days = เตือนล่วงหน้ากี่วัน (0 = วันจริง+พรุ่งนี้)
// status open/done · ทำแล้ว: ซ้ำ = เลื่อนไปรอบถัดไป · ไม่ซ้ำ = done · id สร้างฝั่งเว็บ (R...) ส่งซ้ำไม่เบิ้ล
const REM_REP_ = ['วัน', 'สัปดาห์', 'เดือน', 'ปี'];
// '6 เดือน' (ตัวเลข+เดือน) = ทุก N เดือน (22 พ.ย. 69 บำรุงรถตามระยะ เช่น กรองโซล่าทุก 6 เดือน) · ทำแล้ว = นับรอบใหม่จากวันที่ทำจริง
const remRepOk_ = r => REM_REP_.indexOf(r) !== -1 || /^\d{1,2} เดือน$/.test(r);
const REM_H_ = ['rem_id', 'created', 'date', 'time', 'text', 'repeat', 'lead_days', 'status', 'done_at', 'on_event', 'due_km'];
// due_km (1 ธ.ค. 69) = นัดตามเลขไมล์รถ (ป้ายแขวน "ครั้งต่อไป เลขกิโลเมตรที่") · ไม่มีวันบนป้าย = date ว่าง (เดิมแชตเดาวัน +6 เดือนจากวันบนป้าย ได้วันในอดีต)
// on_event (23 พ.ย. 69) = "รับรถ:<ชื่อรถ>" → ยังไม่มีวัน (date ว่าง) · กดรับรถกลับ (แชต/หน้ารถ) แล้วลงวันนั้นให้เอง (remPickup_)
//   "อยู่ร้าน:<ชื่อรถ>" = เตือนโทรเช็คร้าน (ซ้ำทุกสัปดาห์) ปิดเองตอนรับรถกลับ
// ผู้ใช้: "วันรับรถกลับจากร้านช่างนุ อาจต้องเตือนให้เปลี่ยนแบตด้วย" แชตเดิมตั้งเป็นวันนี้
const remSheet_ = ss => { const sh = getOrCreate_(ss, 'Reminders', REM_H_);
  if (sh.getLastColumn() < REM_H_.length) sh.getRange(1, 1, 1, REM_H_.length).setValues([REM_H_]); return sh; };
const remBE_ = iso => { const s = String(iso || '').trim(); if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s)) return s; const p = s.split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + (Number(p[0]) + 543) : getTodayStr(); };
function remDate_(be) { const p = String(be || '').split('/'); return p.length === 3 ? new Date(Number(p[2]) - 543, Number(p[1]) - 1, Number(p[0])) : null; }
function remFind_(sh, id) { const d = sh.getDataRange().getDisplayValues(); return { d, r: d.findIndex((row, i) => i > 0 && row[0] === String(id)) }; }
function remAdd_(ss, p, id) {
  const sh = remSheet_(ss);
  const f0 = remFind_(sh, id); if (f0.r > 0) return false;
  // เรื่องเดียวกันที่ยังเปิดอยู่ (ข้อความเหมือนกันหลังตัดช่องว่าง) = ไม่ลงซ้ำ — หน้าเว็บกรองก่อนแล้ว นี่กันอีกชั้น
  const kz = t => String(t || '').toLowerCase().replace(/แบตเตอร[ี่ิ]*/g, 'แบต').replace(/[\s·\-.,()'"]/g, '');
  const ti = REM_H_.indexOf('text'), st = REM_H_.indexOf('status');
  // รีวิวก้อน 13: เรื่องเดียวกันแต่คนละวัน = นัดใหม่ (เดิมทิ้งเงียบ) · ไม่มีวันฝั่งใดฝั่งหนึ่ง = ถือว่าซ้ำเหมือนเดิม
  const di = REM_H_.indexOf('date'), dt = x => { const v = remDate_(x); return v ? v.getTime() : 0; }, nd = p.date ? dt(remBE_(p.date)) : 0;
  // ไมล์นัด: ทั้งคู่มี due_km แต่คนละระยะ = คนละนัด (ป้ายเดียวกันรอบถัดไป) ไม่ถือว่าซ้ำ
  const ki = REM_H_.indexOf('due_km'), km = Math.max(0, Math.round(Number(p.due_km) || 0)), kmOf = r => Math.round(Number(String(r[ki] || '').replace(/,/g, '')) || 0);
  if (kz(p.text) && f0.d.some((r, i) => i > 0 && r[st] === 'open' && kz(r[ti]) === kz(p.text) && (!nd || !dt(r[di]) || dt(r[di]) === nd) && (!km || !kmOf(r) || kmOf(r) === km))) return false;
  const ev = /^(รับรถ|อยู่ร้าน):.+/.test(String(p.on_event || '')) ? String(p.on_event).slice(0, 80) : '', pk = /^รับรถ:/.test(ev);
  const kmOnly = km > 0 && !p.date; // นัดตามไมล์ไม่มีวัน = ไม่ตั้งวันเอง ไม่ซ้ำตามเวลา
  const rep = !kmOnly && remRepOk_(String(p.repeat || '').trim()) ? String(p.repeat).trim() : '';
  appendRows_(sh, [[String(id), getTodayStr(), (pk || p.todo || kmOnly) && !p.date ? '' : remBE_(p.date), /* todo = งานรอทำ ยังไม่มีวัน (25 พ.ย. 69) */ String(p.time || '').slice(0, 5), String(p.text || '').slice(0, /^⚠️ แชตเข้าใจผิด/.test(String(p.text || '')) ? 1500 : 200), pk ? '' : rep, Math.max(0, Math.round(Number(p.lead_days) || 0)), 'open', '', ev, km || '']]);
  return true;
}
// จดเรื่องรถคันนี้ (แวะร้าน/ช่างบอกอะไร/เข้าร้าน) = ได้ติดต่อร้านแล้ว → เตือน "โทรเช็คร้าน" ที่ถึงวันแล้ว เลื่อนไปสัปดาห์หน้า
// atShop (เอารถเข้าร้าน) → ปิดนัด "เอารถไปเช็ค/ร้าน…" ของคันนี้ที่ถึงวันแล้ว (23 พ.ย. 69 ผู้ใช้: ขึ้นสองจุด ทั้งที่รถอยู่ร้านแล้ว / แวะร้านช่างวุทแล้วยังต้องโทร)
function remTouch_(ss, name, atShop) {
  const sh = remSheet_(ss), d = sh.getDataRange().getDisplayValues(), C = k => REM_H_.indexOf(k), t0 = new Date(); t0.setHours(0, 0, 0, 0);
  const ids = [];
  for (let i = 1; i < d.length; i++) {
    const r = d[i], due = remDate_(r[C('date')]); if (r[C('status')] !== 'open' || !due || due > t0) continue;
    if (r[C('on_event')] === 'อยู่ร้าน:' + name) ids.push(r[0]);
    else if (atShop && !r[C('on_event')] && !r[C('repeat')] && r[C('text')].indexOf(name) >= 0 && /ร้าน|อู่|ช่าง|เช็ค|ซ่อม/.test(r[C('text')])) ids.push(r[0]);
  }
  ids.forEach(id => remDone_(ss, id));
  return ids.length;
}
// รับรถกลับแล้ว → เตือนที่รอ "ตอนรับรถ" ของคันนี้ ลงวันนี้ (ขึ้นในแอปหน้าวันนี้ + LINE) · คืนรายการข้อความ
function remPickup_(ss, name) {
  const sh = remSheet_(ss), d = sh.getDataRange().getDisplayValues(), out = [];
  const ci = REM_H_.indexOf('on_event'), di = REM_H_.indexOf('date'), si = REM_H_.indexOf('status');
  for (let i = 1; i < d.length; i++) {
    if (d[i][si] !== 'open') continue;
    if (d[i][ci] === 'รับรถ:' + name && !d[i][di]) { remSet_(sh, i, 'date', getTodayStr()); out.push(d[i][REM_H_.indexOf('text')]); }
    else if (d[i][ci] === 'อยู่ร้าน:' + name) { remSet_(sh, i, 'status', 'done'); remSet_(sh, i, 'done_at', getTodayStr()); }   // รับรถแล้ว ไม่ต้องโทรเช็คต่อ
  }
  return out;
}
function remSet_(sh, r, col, v) { sh.getRange(r + 1, REM_H_.indexOf(col) + 1).setNumberFormat('@').setValue(v); }
function remDone_(ss, id) {
  const sh = remSheet_(ss), f = remFind_(sh, id); if (f.r < 1) return false;
  const row = f.d[f.r], rep = row[REM_H_.indexOf('repeat')];
  const nm = /^(\d{1,2}) เดือน$/.exec(rep);
  if (nm) {
    const now = new Date(), d = new Date(now.getFullYear(), now.getMonth() + Number(nm[1]), 1);
    d.setDate(Math.min(now.getDate(), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    remSet_(sh, f.r, 'date', Utilities.formatDate(d, 'Asia/Bangkok', 'dd/MM/') + (d.getFullYear() + 543));
  } else if (REM_REP_.indexOf(rep) !== -1) {
    const d = remDate_(row[REM_H_.indexOf('date')]) || new Date(), day = d.getDate(), now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (rep === 'วัน') { if (d < t0) d.setTime(t0.getTime()); d.setDate(d.getDate() + 1); }
    else if (rep === 'สัปดาห์') { do d.setDate(d.getDate() + 7); while (d <= t0); }
    else if (rep === 'ปี') d.setFullYear(d.getFullYear() + 1); else { d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); }
    remSet_(sh, f.r, 'date', Utilities.formatDate(d, 'Asia/Bangkok', 'dd/MM/') + (d.getFullYear() + 543));
  } else { remSet_(sh, f.r, 'status', 'done'); remSet_(sh, f.r, 'done_at', getTodayStr()); }
  return true;
}
function remDel_(ss, id) { const sh = remSheet_(ss), f = remFind_(sh, id); if (f.r < 1) return false; sh.deleteRow(f.r + 1); return true; }
function remMove_(ss, id, iso) { const sh = remSheet_(ss), f = remFind_(sh, id); if (f.r < 1) return false; remSet_(sh, f.r, 'date', remBE_(iso)); return true; }
function readRem_(ss) { return readSheet_(ss, 'Reminders').filter(r => r.status === 'open'); }
// หน้าเว็บเรียกตรง: op = {fn:'add'|'done'|'del'|'move', id, p, date}
function remOp(op) {
  return withLock_(() => {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (op.fn === 'add') remAdd_(ss, op.p || {}, op.id);
    else if (op.fn === 'done') remDone_(ss, op.id);
    else if (op.fn === 'del') remDel_(ss, op.id);
    else if (op.fn === 'move') remMove_(ss, op.id, op.date);
    else if (op.fn === 'repeat') { const sh = remSheet_(ss), f = remFind_(sh, op.id); if (f.r > 0 && (remRepOk_(op.repeat) || op.repeat === '')) remSet_(sh, f.r, 'repeat', op.repeat); }
    return { reminders: readRem_(ss) };
  });
}
// LINE เช้า: วันนี้ / พรุ่งนี้ / ใกล้ถึง (ขึ้นวันแรกที่เข้าช่วงเตือนล่วงหน้า แล้วที่ 7, 3 วัน — ไม่ขึ้นทุกวันกันรก) / เลยกำหนดยังไม่ทำ
function remBrief_(ss) {
  const now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const today = [], tmr = [], soon = [], late = [];
  readRem_(ss).forEach(r => {
    const d = remDate_(r.date); if (!d) return;
    const n = Math.round((d - t0) / 864e5), lead = Number(r.lead_days) || 0, tm = r.time ? r.time + ' ' : '';
    const dd = d.getDate() + ' ' + ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'][d.getMonth()];
    if (r.repeat === 'วัน' && n < 0) { today.push(`• ${tm}${r.text} (ทุกวัน)`); return; }
    if (n === 0) today.push(`• ${tm}${r.text}`);
    else if (n === 1) tmr.push(`• ${tm}${r.text}`);
    else if (n < 0 && n >= -30) late.push(`• ${r.text} (เลยมา ${-n} วัน · ${dd})`);
    else if (n > 1 && n <= lead && (n === lead || n === 7 || n === 3)) soon.push(`• อีก ${n} วัน (${dd}) ${r.text}`);
  });
  const sec = (t, a) => a.length ? `\n${t} (${a.length})\n${a.join('\n')}\n` : '';
  return sec('🔔 นัด/เตือนวันนี้', today) + sec('🔔 พรุ่งนี้', tmr) + sec('🔔 ใกล้ถึง', soon) + sec('🔔 เลยกำหนด ยังไม่ได้ทำ', late);
}

// ===== 🏠 บันทึกนอกไร่ (16 พ.ย. 69 ผู้ใช้: เรื่องนอกไร่ "ควรขึ้นให้แก้ไข แล้วกดบันทึก") — ไม่ลงบัญชี/สต็อก/ผังของไร่ ขึ้นแค่ในปฏิทิน =====
const NOTE_H_ = ['note_id', 'created', 'date', 'text', 'amount', 'shop', 'photo_ids', 'workers', 'cat', 'kind', 'tags']; // cat/kind/tags 17 พ.ย. (บันทึกวันนี้: หมวด · kind idea = ความคิด/สิ่งที่อ่าน) // workers เพิ่ม 17 พ.ย. (งานนอกไร่ของคนงาน → นับวันในสรุปคนงาน)
function noteSheet_(ss) { const sh = getOrCreate_(ss, 'Notes', NOTE_H_); if (sh.getLastColumn() < NOTE_H_.length) sh.getRange(1, 1, 1, NOTE_H_.length).setValues([NOTE_H_]); return sh; }
function noteAdd_(ss, p, id) {
  const sh = noteSheet_(ss);
  if (sh.getDataRange().getDisplayValues().some(r => r[0] === String(id))) return false;
  const be = remBE_(p.date);
  try { if ((p.photo_ids || []).length) nameChatPhotos_(p.photo_ids, 'นอกไร่_' + String(p.text || '').slice(0, 20), be); } catch (e) {}
  appendRows_(sh, [[String(id), getTodayStr(), be, String(p.text || '').slice(0, p.kind === 'idea' ? 1000 : 200), Number(p.amount) || '', String(p.shop || '').slice(0, 80), (p.photo_ids || []).join(','), String(p.workers || '').slice(0, 80), String(p.cat || '').slice(0, 30), p.kind === 'idea' ? 'idea' : '', (p.tags || []).join(',').slice(0, 120)]]);
  return true;
}
function noteOp(op) {
  return withLock_(() => {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = getOrCreate_(ss, 'Notes', NOTE_H_);
    if (op.fn === 'del') { const d = sh.getDataRange().getDisplayValues(), r = d.findIndex((row, i) => i > 0 && row[0] === String(op.id)); if (r > 0) sh.deleteRow(r + 1); }
    else if (op.fn === 'move') { const d = sh.getDataRange().getDisplayValues(), r = d.findIndex((row, i) => i > 0 && row[0] === String(op.id)); if (r > 0) sh.getRange(r + 1, 3).setNumberFormat('@').setValue(remBE_(op.date)); }
    return { notes: readSheet_(ss, 'Notes') };
  });
}

// ===== 🟫 ผลดูดินหน้างาน (16 พ.ย. 69 ผู้ใช้: แอปบอก "พอเข้าได้" แต่หน้างาน "ชื้นมาก เข้าไม่ได้") — ใช้เทียบ/ปรับตัวคิดน้ำในดิน + แชตเชื่อผลหน้างานก่อน =====
const SOILCHK_H_ = ['chk_id', 'created', 'date', 'area', 'plot_ids', 'state', 'model_pct', 'note', 'lat', 'lng'];
// lat/lng (23 พ.ย. 69 ปุ่ม 🚜 ตรงนี้รถเข้าได้ไหม) = ผลหน้างานรายจุด · p.replace = เขียนทับแถว id เดิม (แก้หมายเหตุ/ผล)
function soilChkAdd_(ss, p, id) {
  const sh = getOrCreate_(ss, 'SoilChecks', SOILCHK_H_);
  const hd = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getDisplayValues()[0];
  if (hd.length < SOILCHK_H_.length || hd.indexOf('lat') < 0) sh.getRange(1, 1, 1, SOILCHK_H_.length).setValues([SOILCHK_H_]);
  const ll = v => (Number(v) ? Number(v).toFixed(6) : '');
  const row = [String(id), getTodayStr(), remBE_(p.date), String(p.area || '').slice(0, 60), (p.plot_ids || []).join(','), String(p.state || '').slice(0, 40), p.model_pct === undefined ? '' : p.model_pct, String(p.note || '').slice(0, 200), ll(p.lat), ll(p.lng)];
  const at = sh.getDataRange().getDisplayValues().findIndex(r => r[0] === String(id));
  if (at > 0) { if (!p.replace) return false; row[1] = sh.getRange(at + 1, 2).getDisplayValue() || row[1]; sh.getRange(at + 1, 1, 1, row.length).setNumberFormat('@').setValues([row.map(String)]); return true; }
  appendRows_(sh, [row]);
  return true;
}

// ===== 💸 เงินเบิกล่วงหน้า (2 ธ.ค. 69 ผู้ใช้: "มีเบิกหลายงาน" เช่น จำปาเบิกค่าแรง 10,000 · ช่างต่อกล่องสิบล้อเบิก 50,000) =====
// ไม่ใช่ค่าใช้จ่าย (ไม่ลง Expenses) = เงินที่จ่ายไปก่อน รอหัก · ลงบิลจริงของรถ/ร้านนั้น → ติ๊กหักในหน้าบิล (settled_ref = bill_id) · ค่าแรง → กด "หักแล้ว"
// status open/settled · photo_ids = สลิปโอน (รูปแชต)
const ADV_H_ = ['adv_id', 'created', 'date', 'to', 'kind', 'asset', 'job', 'amount', 'photo_ids', 'note', 'status', 'settled_at', 'settled_ref'];
const advSheet_ = ss => { const sh = getOrCreate_(ss, 'Advances', ADV_H_); if (sh.getLastColumn() < ADV_H_.length) sh.getRange(1, 1, 1, ADV_H_.length).setValues([ADV_H_]); return sh; };
function advAdd_(ss, p, id) {
  const sh = advSheet_(ss);
  if (sh.getDataRange().getDisplayValues().some(r => r[0] === String(id))) return false;
  const amt = Math.round(Number(String(p.amount || '').replace(/,/g, '')) || 0); if (!(amt > 0) || !String(p.to || p.asset || '').trim()) return false;
  const be = remBE_(p.date), ids = (p.photo_ids || []).filter(Boolean);
  try { if (ids.length) nameChatPhotos_(ids, 'เบิก_' + String(p.to || p.asset).slice(0, 20), be, 'เบิก', String(p.to || p.asset)); } catch (e) {}
  const row = [String(id), getTodayStr(), be, String(p.to || '').slice(0, 60), String(p.kind || 'อื่นๆ').slice(0, 20), String(p.asset || '').slice(0, 60), String(p.job || '').slice(0, 120), amt, ids.join(','), String(p.note || '').slice(0, 200), 'open', '', ''];
  const rg = sh.getRange(sh.getLastRow() + 1, 1, 1, row.length); rg.setNumberFormat('@'); sh.getRange(rg.getRow(), 8).setNumberFormat('#,##0');
  rg.setValues([row.map((v, c) => c === 7 ? v : String(v))]);
  return true;
}
// ref = bill_id หรือ 'หักแล้ว' (ค่าแรง/จ่ายนอกบิล) · '' = เปิดใหม่ (ลบบิล)
function advSettle_(ss, ids, ref, onlyOpen) {
  if (!ids || !ids.length) return 0;
  const sh = ss.getSheetByName('Advances'); if (!sh) return 0; const d = sh.getDataRange().getDisplayValues(), C = k => ADV_H_.indexOf(k) + 1; let n = 0;
  for (let i = 1; i < d.length; i++) if (ids.indexOf(d[i][0]) !== -1 && !(onlyOpen && d[i][C('status') - 1] === 'settled')) {
    sh.getRange(i + 1, C('status'), 1, 3).setNumberFormat('@').setValues([[ref ? 'settled' : 'open', ref ? getTodayStr() : '', ref || '']]); n++;
  }
  return n;
}
function advByRef_(ss, ref) { return readSheet_(ss, 'Advances').filter(a => a.settled_ref === String(ref)).map(a => a.adv_id); }
function advOp(op) {
  // แนบสลิปทีหลัง (2 ธ.ค. 69 รีวิว Gemini): อัปรูปก่อน (นอก lock) แล้วต่อท้าย photo_ids ของก้อนเดิม (สูงสุด 8 รูป)
  const newIds = [];
  if (op.fn === 'photo' && (op.pics || []).length) {
    const folder = chatFolder_(), st = Date.now();
    op.pics.slice(0, 4).forEach((p, i) => newIds.push(folder.createFile(Utilities.newBlob(Utilities.base64Decode(p), 'image/jpeg', 'tmp_' + st + '_adv' + (i + 1) + '.jpg')).getId()));
  }
  return withLock_(() => {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (op.fn === 'photo') {
      const sh = advSheet_(ss), d = sh.getDataRange().getDisplayValues(), r = d.findIndex((x, i) => i > 0 && x[0] === String(op.id)), C = k => ADV_H_.indexOf(k) + 1;
      if (r < 1) { newIds.forEach(fid => { try { DriveApp.getFileById(fid).setTrashed(true); } catch (e) {} }); throw new Error('ไม่พบรายการเงินเบิกนี้ (อาจถูกลบจากอีกเครื่อง)'); }
      const label = String(d[r][C('to') - 1] || d[r][C('asset') - 1] || 'เบิก').slice(0, 20);
      try { if (newIds.length) nameChatPhotos_(newIds, 'เบิก_' + label, d[r][C('date') - 1] || getTodayStr(), 'เบิก', label); } catch (e) {}
      const prev = String(d[r][C('photo_ids') - 1] || '').split(',').filter(Boolean);
      sh.getRange(r + 1, C('photo_ids')).setNumberFormat('@').setValue([...new Set(prev.concat(newIds))].slice(0, 8).join(','));
    }
    else if (op.fn === 'settle') advSettle_(ss, [String(op.id)], 'หักแล้ว');
    else if (op.fn === 'reopen') advSettle_(ss, [String(op.id)], '');
    else if (op.fn === 'del') { const sh = advSheet_(ss), d = sh.getDataRange().getDisplayValues(), r = d.findIndex((x, i) => i > 0 && x[0] === String(op.id)); if (r > 0) sh.deleteRow(r + 1); }
    return { advances: readSheet_(ss, 'Advances') };
  });
}
