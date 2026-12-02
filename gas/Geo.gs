// ===== แผนที่ไร่: ขอบแปลง (วาดบนแผนที่ในแอป) + ที่ดินที่จะเช่า =====
// ชีต Plots: เพิ่มคอลัมน์ boundary ("lat,lng;lat,lng;..."), map_rai (เนื้อที่จากแผนที่), center_lat, center_lng (ใช้กับพยากรณ์อากาศ)
// ชีต Lands: ที่ดินที่ยังไม่ใช่แปลง (เช่น จะไปเช่า) — วัดขนาด จดเจ้าของ/เบอร์ไว้

const LAND_H_ = ['land_id', 'created', 'name', 'owner', 'phone', 'note', 'boundary', 'map_rai', 'center_lat', 'center_lng'];
const RAI_M2_ = 1600;

// หา/สร้างคอลัมน์ชื่อ name ในแถวหัว คืนเลขคอลัมน์ (เริ่ม 1)
function headCol_(sh, name) {
  const lastCol = Math.max(sh.getLastColumn(), 1);
  const head = sh.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
  const i = head.indexOf(name);
  if (i !== -1) return i + 1;
  let c = head.length;
  while (c > 0 && head[c - 1] === '') c--;
  sh.getRange(1, c + 1).setValue(name).setFontWeight('bold');
  return c + 1;
}

function parsePath_(path) {
  return String(path || '').split(';').map(x => x.split(',').map(Number))
    .filter(x => x.length === 2 && isFinite(x[0]) && isFinite(x[1]) && x[0] && x[1]);
}

// เนื้อที่ (ตร.ม.) + จุดกลาง ของรูปหลายเหลี่ยมเล็ก ๆ (ฉายลงระนาบรอบจุดเฉลี่ย พอสำหรับไร่ไม่กี่ร้อยไร่)
function polyInfo_(pts) {
  if (pts.length < 3) return null;
  const lat0 = pts.reduce((t, p) => t + p[0], 0) / pts.length, lng0 = pts.reduce((t, p) => t + p[1], 0) / pts.length;
  const kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 110540;
  const xy = pts.map(p => [(p[1] - lng0) * kx, (p[0] - lat0) * ky]);
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < xy.length; i++) {
    const [x1, y1] = xy[i], [x2, y2] = xy[(i + 1) % xy.length], f = x1 * y2 - x2 * y1;
    a += f; cx += (x1 + x2) * f; cy += (y1 + y2) * f;
  }
  a /= 2;
  if (!a) return null;
  cx /= (6 * a); cy /= (6 * a);
  return { m2: Math.abs(a), lat: lat0 + cy / ky, lng: lng0 + cx / kx };
}

function cleanPath_(pts) { return pts.map(p => p[0].toFixed(6) + ',' + p[1].toFixed(6)).join(';'); }

// วาด/แก้/ลบ ขอบแปลง (path ว่าง = ลบขอบ) → คืน { plots }
function setPlotBoundary(plotId, path) {
  return withLock_(() => {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(SH.PLOTS);
    const pts = parsePath_(path);
    if (pts.length && pts.length < 3) throw new Error('ขอบแปลงต้องมีอย่างน้อย 3 มุม');
    const info = polyInfo_(pts);
    if (pts.length >= 3 && !info) throw new Error('มุมแปลงเรียงเป็นเส้นตรง คำนวณพื้นที่ไม่ได้ — ปักมุมให้กางออก'); // เดิมลบขอบเดิมทิ้งเงียบ ๆ
    const cB = headCol_(sh, 'boundary'), cR = headCol_(sh, 'map_rai'), cLa = headCol_(sh, 'center_lat'), cLn = headCol_(sh, 'center_lng');
    const ids = sh.getRange(1, 1, sh.getLastRow(), 1).getDisplayValues().map(r => r[0]);
    const r = ids.indexOf(plotId);
    if (r < 1) throw new Error('ไม่พบแปลง ' + plotId);
    const put = (c, v) => sh.getRange(r + 1, c).setNumberFormat('@').setValue(v === '' ? '' : String(v));
    put(cB, info ? cleanPath_(pts) : '');
    put(cR, info ? Math.round(info.m2 / RAI_M2_ * 100) / 100 : '');
    put(cLa, info ? info.lat.toFixed(6) : '');
    put(cLn, info ? info.lng.toFixed(6) : '');
    return { plots: readSheet_(ss, SH.PLOTS) };
  });
}

// ที่ดินที่จะเช่า/ดูไว้: เพิ่ม/แก้ (ไม่มี land_id = ใหม่) → คืน { lands, savedLand }
function saveLand(o) {
  return withLock_(() => {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = getOrCreate_(ss, 'Lands', LAND_H_);
    o = o || {};
    const d = sh.getDataRange().getDisplayValues();
    let r = o.land_id ? d.findIndex((row, i) => i > 0 && row[0] === o.land_id) : -1;
    if (o.land_id && r < 1 && !o.isNew) throw new Error('ไม่พบที่ดินนี้');
    const cur = {};
    LAND_H_.forEach((k, i) => { cur[k] = r > 0 ? d[r][i] : ''; });
    if (r < 1) { cur.land_id = o.land_id || 'D' + Date.now(); cur.created = getTodayStr(); } // id จากหน้าเว็บ (isNew) = ส่งซ้ำแล้วไม่เกิดซ้อน (รีวิว Gemini รอบ 2)
    ['name', 'owner', 'phone', 'note'].forEach(k => { if (o[k] !== undefined) cur[k] = String(o[k]).trim(); });
    if (o.boundary !== undefined) {
      const pts = parsePath_(o.boundary), info = polyInfo_(pts);
      if (!info) throw new Error('ขอบที่ดินต้องมีอย่างน้อย 3 มุม');
      cur.boundary = cleanPath_(pts); cur.map_rai = String(Math.round(info.m2 / RAI_M2_ * 100) / 100);
      cur.center_lat = info.lat.toFixed(6); cur.center_lng = info.lng.toFixed(6);
    }
    if (!cur.name) cur.name = 'ที่ดิน ' + cur.created;
    const row = [LAND_H_.map(k => String(cur[k] || ''))];
    if (r > 0) sh.getRange(r + 1, 1, 1, LAND_H_.length).setNumberFormat('@').setValues(row);
    else appendRows_(sh, row);
    return { lands: readSheet_(ss, 'Lands'), savedLand: cur.land_id };
  });
}

function deleteLand(landId) {
  return withLock_(() => {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName('Lands');
    if (!sh) throw new Error('ไม่พบที่ดินนี้');
    const d = sh.getDataRange().getDisplayValues();
    const r = d.findIndex((row, i) => i > 0 && row[0] === landId);
    if (r < 1) throw new Error('ไม่พบที่ดินนี้');
    sh.deleteRow(r + 1);
    return { lands: readSheet_(ss, 'Lands') };
  });
}

// นำเข้าขอบหลายรายการในครั้งเดียว (จากไฟล์ KML ของแอป Ling ฯลฯ)
// items: [{kind:'plot', id, path} | {kind:'land', name, note, path}] → คืน { plots, lands, done }
function importBoundaries(items) {
  return withLock_(() => {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(SH.PLOTS);
    const cB = headCol_(sh, 'boundary'), cR = headCol_(sh, 'map_rai'), cLa = headCol_(sh, 'center_lat'), cLn = headCol_(sh, 'center_lng');
    const ids = sh.getRange(1, 1, sh.getLastRow(), 1).getDisplayValues().map(r => r[0]);
    let done = 0;
    const lands = [];
    // ที่ดินชื่อซ้ำกับที่มีอยู่ = อัปเดตขอบอันเดิม (นำเข้าไฟล์ Ling ซ้ำแล้วไม่เกิดซ้อน)
    const lsh = getOrCreate_(ss, 'Lands', LAND_H_), ld = lsh.getDataRange().getDisplayValues();
    const landRow = {};
    for (let i = 1; i < ld.length; i++) landRow[String(ld[i][2]).trim()] = i + 1;
    (items || []).forEach(it => {
      const pts = parsePath_(it.path), info = polyInfo_(pts);
      if (!info) return;
      const path = cleanPath_(pts), rai = String(Math.round(info.m2 / RAI_M2_ * 100) / 100);
      if (it.kind === 'plot') {
        const r = ids.indexOf(it.id);
        if (r < 1) return;
        [[cB, path], [cR, rai], [cLa, info.lat.toFixed(6)], [cLn, info.lng.toFixed(6)]].forEach(([c, v]) => sh.getRange(r + 1, c).setNumberFormat('@').setValue(v));
        done++;
      } else if (it.kind === 'land') {
        const nm = String(it.name || 'ที่ดินนำเข้า').trim();
        if (landRow[nm] > 0) {
          lsh.getRange(landRow[nm], 7, 1, 4).setNumberFormat('@').setValues([[path, rai, info.lat.toFixed(6), info.lng.toFixed(6)]]);
          done++; return;
        }
        lands.push(['D' + Date.now() + '_' + lands.length, getTodayStr(), String(it.name || 'ที่ดินนำเข้า').trim(), '', '', String(it.note || '').trim(),
          path, rai, info.lat.toFixed(6), info.lng.toFixed(6)]);
        done++;
      }
    });
    if (lands.length) appendRows_(lsh, lands);
    return { plots: readSheet_(ss, SH.PLOTS), lands: readSheet_(ss, 'Lands'), done: done };
  });
}


// ===== พื้นที่เสียหายในแปลง (14 พ.ย. 69 ไฟไหม้หนองบวบหอม): ไฟไหม้ / น้ำท่วม / อื่น ๆ วาดบนแผนที่ (เดินปักหมุด GPS) =====
const DMG_H_ = ['dmg_id', 'created', 'plot_id', 'date', 'type', 'note', 'boundary', 'map_rai', 'center_lat', 'center_lng'];
const DMG_T_ = ['ไฟไหม้', 'น้ำท่วม', 'สัตว์/ขโมย', 'อื่น ๆ', 'อ้อยเก่าค้าง'];
function saveDamage(o) {
  return withLock_(() => {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = getOrCreate_(ss, 'Damages', DMG_H_);
    o = o || {};
    const d = sh.getDataRange().getDisplayValues();
    const r = o.dmg_id ? d.findIndex((row, i) => i > 0 && row[0] === o.dmg_id) : -1;
    if (o.dmg_id && r < 1 && !o.isNew) throw new Error('ไม่พบรายการนี้');
    const cur = {};
    DMG_H_.forEach((k, i) => { cur[k] = r > 0 ? d[r][i] : ''; });
    if (r < 1) { cur.dmg_id = o.dmg_id || 'X' + Date.now(); cur.created = getTodayStr(); }
    if (o.plot_id !== undefined) cur.plot_id = String(o.plot_id || '');
    if (o.date !== undefined) cur.date = String(o.date || '').trim() || getTodayStr();
    if (o.type !== undefined) cur.type = DMG_T_.indexOf(o.type) >= 0 ? o.type : 'อื่น ๆ';
    if (o.note !== undefined) cur.note = String(o.note || '').trim().slice(0, 300);
    if (o.boundary !== undefined) {
      const pts = parsePath_(o.boundary), info = polyInfo_(pts);
      if (!info) throw new Error('ต้องปักอย่างน้อย 3 หมุด');
      cur.boundary = cleanPath_(pts); cur.map_rai = String(Math.round(info.m2 / RAI_M2_ * 100) / 100);
      cur.center_lat = info.lat.toFixed(6); cur.center_lng = info.lng.toFixed(6);
    }
    if (!cur.date) cur.date = getTodayStr();
    if (!cur.type) cur.type = 'อื่น ๆ';
    const row = [DMG_H_.map(k => String(cur[k] || ''))];
    if (r > 0) sh.getRange(r + 1, 1, 1, DMG_H_.length).setNumberFormat('@').setValues(row);
    else appendRows_(sh, row);
    return { damages: readSheet_(ss, 'Damages'), savedDmg: cur.dmg_id };
  });
}
function deleteDamage(id) {
  return withLock_(() => {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName('Damages');
    if (!sh) return { damages: [] };
    const d = sh.getDataRange().getDisplayValues(), r = d.findIndex((row, i) => i > 0 && row[0] === id);
    if (r > 0) sh.deleteRow(r + 1);
    return { damages: readSheet_(ss, 'Damages') };
  });
}

// ===== เฝ้าไร่ (15 พ.ย. 69 หลังไฟไหม้หนองบวบหอม): คนงานไปนอนเฝ้าต่อเนื่อง ไม่ใช่ "งาน" ของแปลง (ไม่ทำให้แปลงขึ้นกำลังทำ) =====
// start/end = วันที่ พ.ศ. · start_part = เช้า/เย็น (ออกเย็น = คืนนั้นเป็นคืนแรก) · status open/done · หน้าเว็บนับคืน/วันเอง
const GUARD_H_ = ['guard_id', 'created', 'start', 'start_part', 'end', 'workers', 'plot_ids', 'area', 'note', 'status'];
function guardAdd_(ss, p, id) {
  const sh = getOrCreate_(ss, 'Guards', GUARD_H_);
  if (sh.getDataRange().getDisplayValues().some(r => r[0] === id)) return false;
  appendRows_(sh, [[id, getTodayStr(), String(p.start || getTodayStr()), p.part === 'เช้า' ? 'เช้า' : 'เย็น', '', String(p.workers || '').slice(0, 120),
    String(p.plot_ids || ''), String(p.area || '').slice(0, 80), String(p.note || '').slice(0, 200), 'open']]);
  return true;
}
function guardEnd_(ss, id, end) {
  const sh = ss.getSheetByName('Guards'); if (!sh) return false;
  const d = sh.getDataRange().getDisplayValues(), r = d.findIndex((row, i) => i > 0 && row[0] === id);
  if (r < 1) return false;
  sh.getRange(r + 1, 5).setNumberFormat('@').setValue(String(end || getTodayStr()));
  sh.getRange(r + 1, 10).setValue('done');
  return true;
}
function endGuard(id, end) {
  return withLock_(() => { const ss = SpreadsheetApp.getActiveSpreadsheet(); guardEnd_(ss, id, end); return { guards: readSheet_(ss, 'Guards') }; });
}
function deleteGuard(id) {
  return withLock_(() => {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName('Guards');
    if (sh) { const d = sh.getDataRange().getDisplayValues(), r = d.findIndex((row, i) => i > 0 && row[0] === id); if (r > 0) sh.deleteRow(r + 1); }
    return { guards: readSheet_(ss, 'Guards') };
  });
}

// ===== หมุดจุดปัญหาพร้อมแนบรูป (Scouting Pin) =====
// ชีต Pins: เก็บพิกัดจุดปัญหาบนแผนที่ไร่ + รูปใน Drive ผ่าน chatFolder_() (ดูรูปด้วย chatPhotos(ids) เดิมได้ทันที)
const PIN_H_ = ['pin_id', 'created', 'plot_id', 'lat', 'lng', 'tag', 'note', 'photo_ids', 'status', 'done_at'];
const PIN_T_ = ['น้ำขัง', 'ท่อแตก/รั่ว', 'แมลง/โรค', 'อ้อยล้ม', 'วัชพืช', 'อื่น ๆ'];

function savePin(o) {
  return withLock_(() => {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = getOrCreate_(ss, 'Pins', PIN_H_);
    o = o || {};
    const d = sh.getDataRange().getDisplayValues();
    const reqId = String(o.pin_id || '').trim();
    const r = reqId ? d.findIndex((row, i) => i > 0 && row[0] === reqId) : -1;
    // idempotency: ส่งซ้ำด้วย pin_id เดิม (เช่น เน็ตหลุดหลังบันทึกแล้ว) → คืนข้อมูลเดิม ไม่เพิ่มแถว/ไม่อัปรูปซ้ำ
    if (r > 0) {
      return { pins: readSheet_(ss, 'Pins').filter(p => p.status !== 'deleted'), savedPin: d[r][0] };
    }
    const lat = Number(o.lat), lng = Number(o.lng);
    if (!isFinite(lat) || !isFinite(lng) || (!lat && !lng)) throw new Error('พิกัดไม่ถูกต้อง');
    const pinId = reqId || ('PIN' + Date.now());
    const plotId = String(o.plot_id || '').trim();
    const tag = PIN_T_.indexOf(o.tag) >= 0 ? o.tag : 'อื่น ๆ';
    const note = String(o.note || '').trim().slice(0, 300);
    const ids = [];
    const pics = Array.isArray(o.pics) ? o.pics.filter(Boolean).slice(0, 3) : [];
    if (pics.length) {
      const folder = chatFolder_();
      pics.forEach((p, i) => {
        const b64 = String(p).replace(/^data:[^;]+;base64,/, '');
        if (!b64) return;
        const f = folder.createFile(Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg', 'pin_' + pinId + '_' + (i + 1) + '.jpg'));
        ids.push(f.getId());
      });
    }
    appendRows_(sh, [[pinId, getTodayStr(), plotId, lat.toFixed(6), lng.toFixed(6), tag, note, ids.join(','), 'open', '']]);
    return { pins: readSheet_(ss, 'Pins').filter(p => p.status !== 'deleted'), savedPin: pinId };
  });
}

function closePin(pinId) {
  return withLock_(() => {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName('Pins');
    if (!sh) return { pins: [] };
    const d = sh.getDataRange().getDisplayValues();
    const r = d.findIndex((row, i) => i > 0 && row[0] === String(pinId));
    if (r > 0) sh.getRange(r + 1, 9, 1, 2).setNumberFormat('@').setValues([['done', getTodayStr()]]);
    return { pins: readSheet_(ss, 'Pins').filter(p => p.status !== 'deleted') };
  });
}

function movePin(pinId, lat, lng, plotId) {
  return withLock_(() => {
    const la = Number(lat), ln = Number(lng);
    if (!isFinite(la) || !isFinite(ln) || (!la && !ln)) throw new Error('พิกัดไม่ถูกต้อง');
    const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName('Pins');
    if (!sh) throw new Error('ไม่พบหมุดนี้');
    const d = sh.getDataRange().getDisplayValues();
    const r = d.findIndex((row, i) => i > 0 && row[0] === String(pinId));
    if (r < 1) throw new Error('ไม่พบหมุดนี้');
    sh.getRange(r + 1, 3, 1, 3).setNumberFormat('@').setValues([[String(plotId || '').trim(), la.toFixed(6), ln.toFixed(6)]]);
    return { pins: readSheet_(ss, 'Pins').filter(p => p.status !== 'deleted') };
  });
}

function deletePin(pinId) {
  return withLock_(() => {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName('Pins');
    if (!sh) return { pins: [] };
    const d = sh.getDataRange().getDisplayValues();
    const r = d.findIndex((row, i) => i > 0 && row[0] === String(pinId));
    let gone = '';
    if (r > 0) { gone = String(d[r][7] || ''); sh.deleteRow(r + 1); }
    if (gone) {
      const left = new Set();
      sh.getDataRange().getDisplayValues().slice(1).forEach(row => String(row[7] || '').split(',').forEach(x => { if (x.trim()) left.add(x.trim()); }));
      gone.split(',').map(x => x.trim()).filter(x => x && !left.has(x)).forEach(id => {
        try { DriveApp.getFileById(id).setTrashed(true); } catch (e) {}
      });
    }
    return { pins: readSheet_(ss, 'Pins').filter(p => p.status !== 'deleted') };
  });
}
