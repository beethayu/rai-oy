    // ===== บิล / ค่าใช้จ่าย (ถ่ายรูป → Gemini อ่าน → ตรวจ → บันทึก) =====
    const BILL_CATS = ['อะไหล่', 'น้ำมัน', 'ปุ๋ย', 'ยา', 'ค่าแรง', 'อื่นๆ'];
    const STOCK_CAT = { 'น้ำมัน': 'Fuel', 'ปุ๋ย': 'Fertilizer', 'ยา': 'Chemical' };
    let billDraft = null, billAddMode = false;

    function pickBill(add) { billAddMode = !!add; if (add) billKeep(); const f = $('billFile'); f.value = ''; f.click(); }

    function shrinkImage(file) {
      return new Promise((ok, bad) => {
        const img = new Image(), url = URL.createObjectURL(file);
        img.onload = () => {
          const max = 1600, sc = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(url);
          ok(c.toDataURL('image/jpeg', 0.82).split(',')[1]);
        };
        img.onerror = () => { URL.revokeObjectURL(url); bad(new Error('เปิดรูปไม่ได้')); };
        img.src = url;
      });
    }

    // เลือกได้หลายรูป = บิลเดียวกันหลายหน้า / ในหน้าตรวจกด "เพิ่มหน้าบิล" ได้ (อ่านใหม่ทั้งบิล)
    function onBillFile(inp) {
      const files = [...(inp.files || [])]; if (!files.length) return;
      const prev = billAddMode && billDraft ? billDraft : null;
      Promise.all(files.map(shrinkImage)).then(newPages => {
        const pages = (prev ? prev.pages : []).concat(newPages);
        const ids = prev && prev.photo_id ? prev.photo_id.split(',') : [];
        // เพิ่มหน้าบิล: ปิดปุ่มบันทึกบิลระหว่าง AI อ่าน (รีวิวก้อน 3: เคยกดบันทึกบิลครึ่งเดียวได้)
        call('readBill', [pages, 'image/jpeg', { photo_ids: ids }], d => billOpenFrom(d, pages, prev), prev ? $('btnBill') : null, `🤖 AI กำลังอ่านบิล ${pages.length > 1 ? pages.length + ' หน้า ' : ''}รอสักครู่...`);
      }).catch(e => alert(e.message));
    }
    // ผลอ่านบิล → หน้าตรวจบิล (ใช้ร่วมกับบิลที่ส่งมาจากแชต)
    function billOpenFrom(d, pages, prev) {
      const items = (d.items && d.items.length) ? d.items : [{ item: '', category: 'อื่นๆ', qty: 1, unit: '', amount: 0, stock_item: '', stock_qty: 0, asset: '' }];
      const age = calcDays(d.date);
      const old = age !== null && age > 30 && items.some(it => it.stock_item);
      if (old) items.forEach(it => { it.stock_item = ''; it.stock_qty = 0; });
      billDraft = { pages, date: d.date || '', shop: d.shop || (prev ? prev.shop : ''), photo_id: d.photo_id || '', note: prev ? prev.note : '',
        total: num(d.total), err: d.error || '', oldNoStock: old ? age : 0, items, unsure: (d.unsure || []).filter(x => !/^items\./.test(x)) };
      (d.unsure || []).forEach(x => { const m = String(x).match(/^items\.(\d+)\.(item|qty|amount)$/); if (m && items[+m[1]]) (items[+m[1]]._un = items[+m[1]]._un || []).push(m[2]); });
      if (billFor) { billDraft.forAsset = billFor; items.forEach(it => { if (!isDisc(it) && (it.category === 'อะไหล่' || it.category === 'อื่นๆ')) { it.category = 'อะไหล่'; it.asset = it.asset || billFor; } }); billMatch(); }
      renderBill(); showM('billModal');
    }
    // 🛒 จับคู่บรรทัดในบิล ↔ "อะไหล่ที่ต้องซื้อ" (22 พ.ย. 69) — เทียบตัวอักษรคู่ (ภาษาไทยไม่มีเว้นวรรค) ตัดตัวเลข/หน่วยออก · ผู้ใช้แก้ได้ในหน้าตรวจบิล
    let billFor = '';
    const ptNorm = x => String(x || '').toLowerCase().replace(/\d+(\.\d+)?/g, '').replace(/ตัว|ชุด|ขวด|อัน|ลูก|เส้น|ใบ|คู่|ลิตร|ชิ้น|กล่อง|แกลลอน|ข้าง/g, '').replace(/[\s.,()\-\/×x*#:]/g, '');
    function ptSim(a, b) {
      a = ptNorm(a); b = ptNorm(b); if (!a || !b) return 0; if (a.includes(b) || b.includes(a)) return 1;
      const bg = t => { const m = {}; for (let i = 0; i < t.length - 1; i++) { const k = t.substr(i, 2); m[k] = (m[k] || 0) + 1; } return m; };
      const A = bg(a), B = bg(b); let n = 0, ta = 0, tb = 0;
      Object.keys(A).forEach(k => { ta += A[k]; if (B[k]) n += Math.min(A[k], B[k]); }); Object.values(B).forEach(v => { tb += v; });
      return ta + tb ? 2 * n / (ta + tb) : 0;
    }
    function billMatch() {
      const used = {}, pairs = [];
      billDraft.items.forEach((it, i) => { if (isDisc(it) || !it.asset) return; vehParts(it.asset).forEach(p => pairs.push([ptSim(it.item, p.detail), i, p.log_id])); });
      pairs.sort((x, y) => y[0] - x[0]).forEach(([sc, i, id]) => { const it = billDraft.items[i]; if (sc < 0.4 || it.part_id || used[id]) return; it.part_id = id; used[id] = 1; });
    }

    // ส่วนลด = ติดธง / ยอดติดลบ / ชื่อขึ้นต้นด้วย "ส่วนลด" (รีวิวก้อน 3: ของที่ชื่อมีคำว่าส่วนลดกลางชื่อ เช่น "ปุ๋ย (ราคาส่วนลด)" เคยกลายเป็นยอดติดลบ)
    const isDisc = it => it.discount || num(it.amount) < 0 || /^\s*ส่วนลด/.test(String(it.item || ''));
    function discRowHtml(it, i) {
      return `<div class="bill-row" style="background:#FFF6EE;border-color:#F3C9A3;">
        <div class="d-flex align-items-center gap-2">
          <div class="fw-bold" style="color:#B23B1E;white-space:nowrap;">ส่วนลด</div>
          <div class="input-group input-group-sm flex-fill">
            <span class="input-group-text fw-bold" style="color:#B23B1E;">−</span>
            <input type="number" inputmode="decimal" class="form-control fw-bold" style="color:#B23B1E;" value="${Math.abs(num(it.amount)) || ''}" placeholder="0" oninput="billSet(${i},'amount',-Math.abs(num(this.value)))">
            <span class="input-group-text">บาท</span>
          </div>
          <button type="button" class="btn btn-sm btn-outline-danger" onclick="billDel(${i})">ลบ</button>
        </div>
        <input class="form-control form-control-sm mt-2" value="${esc(String(it.item || '').replace(/^ส่วนลด\s*/, ''))}" placeholder="รายละเอียด เช่น ลดตันละ 100 (ไม่ใส่ก็ได้)" oninput="billSet(${i},'item',('ส่วนลด ' + this.value).trim())">
      </div>`;
    }

    // สรุปขนาดบรรจุ + ราคาต่อหน่วยบรรจุ (เช่น กล่องละ 100 g · กล่องละ 170 บาท) คำนวณสดจากจำนวนเงิน/จำนวนที่รับเข้าสต็อก
    function billInfoHtml(it) {
      const sIt = invItem(it.stock_item), amt = num(it.amount), q = num(it.qty), sq = num(it.stock_qty);
      const f = n => (Math.round(n * 100) / 100).toLocaleString('th-TH');
      if (sIt && sq > 0) {
        const pack = num(sIt.pack_size) || 1, pn = pack > 1 ? (sIt.pack_name || sIt.unit) : sIt.unit, parts = [];
        if (pack > 1) parts.push(`📦 ${esc(pn)}ละ <b>${f(pack)} ${esc(sIt.unit)}</b>`);
        if (amt > 0) parts.push(`💰 ${esc(pn)}ละ <b>${f(amt / (sq / pack))} บาท</b>`);
        if (pack > 1 && amt > 0) parts.push(`${f(amt / sq)}/${esc(sIt.unit)}`);
        return parts.join(' · ');
      }
      return q > 0 && amt > 0 ? `💰 ${esc(it.unit || 'หน่วย')}ละ <b>${f(amt / q)} บาท</b>` : '';
    }
    function billInfo(i) { const el = $('bl_inf_' + i); if (el) el.innerHTML = billInfoHtml(billDraft.items[i]); }

    function billRowHtml(it, i) {
      if (isDisc(it)) return discRowHtml(it, i);
      const inv = (gData.inventory || []).filter(x => x.category === STOCK_CAT[it.category]);
      const assets = (gData.assets || []).filter(a => a.category !== 'Worker');
      const sIt = invItem(it.stock_item);
      const opt = (v, t, sel) => `<option value="${esc(v)}" ${sel ? 'selected' : ''}>${esc(t)}</option>`;
      return `<div class="bill-row bl-c">
        <div class="d-flex gap-2 align-items-center mb-2">
          <input class="form-control form-control-sm fw-bold${(it._un || []).includes('item') ? ' b6-un' : ''}" aria-label="ชื่อรายการ" placeholder="ชื่อรายการ" value="${esc(it.item)}" oninput="billSet(${i},'item',this.value);this.classList.remove('b6-un')">
          <button type="button" class="bl-x" aria-label="ลบรายการนี้" onclick="billDel(${i})">✕</button>
        </div>
        <div class="bl-g">
          <label><span>หมวด</span><select class="form-select form-select-sm" onchange="billSet(${i},'category',this.value,true)">${BILL_CATS.map(c => opt(c, c, c === it.category)).join('')}</select></label>
          <label><span>จำนวน</span><input type="number" inputmode="decimal" class="form-control form-control-sm${(it._un || []).includes('qty') ? ' b6-un' : ''}" value="${it.qty || ''}" oninput="billSet(${i},'qty',this.value);this.classList.remove('b6-un')"></label>
          <label><span>หน่วย</span><input class="form-control form-control-sm" value="${esc(it.unit)}" oninput="billSet(${i},'unit',this.value)"></label>
          <label><span>รวม (บาท)</span><input type="number" inputmode="decimal" class="form-control form-control-sm${(it._un || []).includes('amount') ? ' b6-un' : ''}" value="${it.amount || ''}" oninput="billSet(${i},'amount',this.value);this.classList.remove('b6-un')"></label>
        </div>
        ${STOCK_CAT[it.category] ? `
        <div class="bl-s"><span title="รับเข้าสต็อก">📥</span>
          <select class="form-select form-select-sm" aria-label="รับเข้าสต็อก" onchange="this.value === '__new__' ? billNewOpen(${i}) : billSet(${i},'stock_item',this.value,true)">${opt('', 'ไม่รับเข้าสต็อก', !it.stock_item)}${inv.map(x => opt(x.name, x.name, x.name === it.stock_item)).join('')}${opt('__new__', '+ สร้างรายการใหม่…', false)}</select>
          <input type="number" inputmode="decimal" class="form-control form-control-sm" id="bl_sq_${i}" aria-label="จำนวนที่รับเข้าสต็อก" placeholder="จำนวน" value="${it.stock_qty || ''}" ${it.stock_item ? '' : 'disabled'} oninput="billSet(${i},'stock_qty',this.value)">
          <small>${sIt ? esc(sIt.unit) : ''}</small></div>
        ${it._new ? billNewHtml(it, i) : !it.stock_item ? `<button type="button" class="bl-new" onclick="billNewOpen(${i})">📥 + สร้างเป็นรายการสต็อกใหม่ แล้วรับเข้า</button>` : ''}` : ''}
        ${it.category === 'อะไหล่' ? `
        <div class="bl-s bl-a"><span title="ของรถ/เครื่อง">🚜</span><select class="form-select form-select-sm" aria-label="ของรถหรือเครื่องคันไหน" onchange="billSet(${i},'asset',this.value)">${opt('', 'ของรถ/เครื่องคันไหน (ไม่ระบุ)', !it.asset)}${assets.map(a => opt(a.name, eqS(a.name), a.name === it.asset)).join('')}</select></div>` : ''}
        ${it.asset && vehParts(it.asset).length ? `<div class="bl-s bl-pt${it.part_id ? ' on' : ''}"><span title="ตรงกับรายการอะไหล่ที่ต้องซื้อ">🛒</span><select class="form-select form-select-sm" aria-label="ตรงกับรายการอะไหล่ที่ต้องซื้อ" onchange="billSet(${i},'part_id',this.value,true)">${opt('', '— ไม่ตรงกับรายการที่รอซื้อ —', !it.part_id)}${vehParts(it.asset).map(p => opt(p.log_id, '✓ ตรงกับ: ' + p.detail, it.part_id === p.log_id)).join('')}</select></div>` : ''}
        <div class="bl-inf" id="bl_inf_${i}">${billInfoHtml(it)}</div></div>`;
    }

    function billChk(b, sum) {
      if (!b.total) return '';
      return Math.abs(b.total - sum) > 0.5
        ? `<div class="alert py-2 small mb-2" style="background:#FDE7D2;color:#8A4100;border:0;"><b>ยอดไม่ตรง:</b> ท้ายบิล ${baht(b.total)} แต่รวมรายการได้ ${baht(sum)} (ต่างกัน ${baht(Math.abs(b.total - sum))} บาท) เช็กบรรทัดที่ลายมืออ่านยาก</div>`
        : `<div class="small mb-2" style="color:#1F5E3B;">✓ ยอดรวมตรงกับท้ายบิล ${baht(b.total)} บาท</div>`;
    }

    function renderBill() {
      const b = billDraft, sum = b.items.reduce((t, it) => t + num(it.amount), 0);
      $('billModal').querySelector('.modal-title').innerText = b.edit ? 'แก้รายการในบิล' : 'ตรวจบิลก่อนบันทึก';
      $('btnBill').innerText = b.edit ? 'บันทึกที่แก้' : 'บันทึกบิล';
      $('bill-body').innerHTML = `
        ${b.edit ? '<div class="small text-muted mb-2">แก้แล้วกดบันทึก ยอดสต็อก/ประวัติรถจะปรับตามให้เอง (รูปบิลไม่หาย)</div>'
          : b.err ? `<div class="alert alert-warning py-2 small">AI อ่านบิลไม่สำเร็จ กรอกเองได้ (${esc(b.err).slice(0, 120)})</div>` : '<div class="small text-muted mb-2">AI อ่านให้แล้ว ลายมืออาจอ่านผิด ตรวจตัวเลขให้ตรงบิลก่อนกดบันทึก</div>'}
        ${!b.edit && ((b.unsure || []).length || b.items.some(x => (x._un || []).length)) ? '<div class="b6-note">ช่องสีส้ม = AI อ่านไม่ชัด เดาไว้ ตรวจกับบิลก่อนบันทึก</div>' : ''}
        <div id="bl_chk">${billChk(b, sum)}</div>
        ${b.oldNoStock ? `<div class="alert alert-secondary py-2 small mb-2">บิลนี้ผ่านมา ${b.oldNoStock} วันแล้ว ของน่าจะใช้ไปแล้ว จึง<b>ไม่รับเข้าสต็อก</b> ถ้ายังมีของเหลือ เลือก "รับเข้าสต็อก" เองได้ในแต่ละรายการ</div>` : ''}
        ${b.edit ? '' : `<button type="button" class="btn btn-sm btn-outline-success w-100 mb-3" onclick="pickBill(true)">📷 เพิ่มหน้าบิล (บิลมีหลายใบ) · ตอนนี้ ${(b.pages || []).length || 1} หน้า</button>`}
        <div class="row g-2 mb-2">
          <div class="col-6"><div class="bill-lbl">วันที่ในบิล</div><input type="date" class="form-control form-control-sm${(b.unsure || []).includes('date') ? ' b6-un' : ''}" id="bl_date" value="${beToISO(b.date) || todayISO()}" onchange="this.classList.remove('b6-un')"></div>
          <div class="col-6"><div class="bill-lbl">ร้าน</div><input class="form-control form-control-sm${(b.unsure || []).includes('shop') ? ' b6-un' : ''}" id="bl_shop" list="bl_shops" value="${esc(b.shop)}" placeholder="ชื่อร้าน" oninput="this.classList.remove('b6-un')">
            <datalist id="bl_shops">${[...new Set((gData.expenses || []).map(e => e.shop).filter(x => x && x !== '-'))].map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
        </div>
        <div class="bl-pay"><button type="button" class="${b.pay !== 'ค้างจ่าย' ? 'on' : ''}" onclick="billKeep();billDraft.pay=${"''"};renderBill()">💵 จ่ายแล้ว</button><button type="button" class="${b.pay === 'ค้างจ่าย' ? 'on o' : ''}" onclick="billKeep();billDraft.pay='ค้างจ่าย';renderBill()">📒 ค้างร้าน (จ่ายทีหลัง)</button></div>
        ${(() => { const pend = [...new Set(b.items.filter(x => x.asset).map(x => x.asset))].reduce((t, n) => t + vehParts(n).length, 0), mt = b.items.filter(x => x.part_id).length; return pend ? `<div class="bl-ptsum">🛒 ตรงกับรายการอะไหล่ที่รอซื้อ <b>${mt}/${pend}</b> รายการ · ตรวจ/แก้ที่ช่อง 🛒 ใต้แต่ละบรรทัด</div>` : ''; })()}
        ${b.items.map(billRowHtml).join('')}
        <div class="d-flex gap-2 mb-3">
          <button type="button" class="btn btn-sm btn-outline-success flex-fill" onclick="billAdd()">+ เพิ่มรายการ</button>
          <button type="button" class="btn btn-sm btn-outline-danger" onclick="billAdd(true)">+ ส่วนลด</button>
        </div>
        <div class="d-flex justify-content-between align-items-center mb-2"><span class="fw-bold">รวม</span><span class="bill-total" id="bl_sum">${baht(sum)} บาท</span></div>
        ${b.edit ? '' : billAdvHtml(b, sum)}
        <div class="bill-lbl mt-2">หมายเหตุ</div><input class="form-control form-control-sm" id="bl_note" value="${esc(b.note)}">`;
    }

    function billKeep() { if (!billDraft || !$('bl_date')) return; billDraft.date = isoToBE($('bl_date').value); billDraft.shop = $('bl_shop').value; billDraft.note = $('bl_note').value; }
    // ===== สร้างรายการสต็อกใหม่จากบรรทัดในบิล (เดาหน่วย/ขนาดจากชื่อ เช่น "(0.5ล.)" 1 ขวด → ml ขวดละ 500) =====
    function billGuessNew(it) {
      const name = String(it.item || '').replace(/\s*\((?:[^)]*\d[^)]*)\)\s*$/, '').trim() || 'รายการใหม่';
      const bu = String(it.unit || '').trim(), m = String(it.item || '').match(/(\d+(?:\.\d+)?)\s*(ml|มล\.?|ซีซี|cc|ลิตร|ล\.|ล\b|l\b|kg|กก\.?|กิโล(?:กรัม)?|g\b|กรัม)/i);
      let unit = bu || 'หน่วย', pack = 1, pn = bu || 'หน่วย';
      if (m) {
        const n = num(m[1]), u = m[2].toLowerCase();
        const vol = /^(ลิตร|ล|l)/.test(u), ml = /^(ml|มล|ซีซี|cc)/.test(u), kg = /^(kg|กก|กิโล)/.test(u), g = /^(g|กรัม)$/.test(u);
        if ((vol || ml) && !/ลิตร/.test(bu)) { unit = 'ml'; pack = vol ? n * 1000 : n; pn = bu || 'ขวด'; }
        else if (vol) { unit = 'ลิตร'; pack = 1; pn = 'ลิตร'; }
        else if ((kg || g) && !/กระสอบ/.test(bu)) { unit = 'g'; pack = kg ? n * 1000 : n; pn = bu || 'ถุง'; }
      }
      return { name, unit, pack: r3(pack), pn };
    }
    function billNewOpen(i) { billKeep(); billDraft.items[i]._new = billGuessNew(billDraft.items[i]); renderBill(); }
    function billNewClose(i) { billKeep(); delete billDraft.items[i]._new; renderBill(); }
    function billNewHtml(it, i) {
      const g = it._new, q = num(it.qty) || 1;
      return `<div class="bl-newbox">
        <div class="fw-bold mb-1">สร้างรายการสต็อกใหม่</div>
        <label class="d-block mb-1"><span>ชื่อ (ใช้ตอนบันทึกงาน)</span><input class="form-control form-control-sm" id="bn_name_${i}" value="${esc(g.name)}"></label>
        <div class="d-flex gap-2">
          <label class="flex-fill"><span>หน่วยย่อย</span><input class="form-control form-control-sm" id="bn_unit_${i}" value="${esc(g.unit)}" oninput="billNewHint(${i})"></label>
          <label class="flex-fill"><span>ขนาดบรรจุ</span><input type="number" inputmode="decimal" class="form-control form-control-sm" id="bn_pack_${i}" value="${g.pack}" oninput="billNewHint(${i})"></label>
          <label class="flex-fill"><span>เรียกว่า</span><input class="form-control form-control-sm" id="bn_pn_${i}" value="${esc(g.pn)}" oninput="billNewHint(${i})"></label>
        </div>
        <div class="small text-muted mt-1" id="bn_hint_${i}">${billNewHintTxt(g.unit, g.pack, g.pn, q)}</div>
        <div class="d-flex gap-2 mt-2"><button type="button" class="btn btn-sm btn-success fw-bold flex-fill" id="bn_go_${i}" onclick="billNewSave(${i})">สร้าง + รับเข้าสต็อก</button><button type="button" class="btn btn-sm btn-outline-secondary" onclick="billNewClose(${i})">ยกเลิก</button></div>
      </div>`;
    }
    const billNewHintTxt = (unit, pack, pn, q) => `รับเข้า ${fmtNum(q)} ${esc(pn || unit)} = <b>${fmtNum(r3(q * (num(pack) || 1)))} ${esc(unit)}</b>`;
    const fmtNum = n => (Math.round(num(n) * 1000) / 1000).toLocaleString('th-TH');
    function billNewHint(i) { const el = $('bn_hint_' + i); if (el) el.innerHTML = billNewHintTxt($('bn_unit_' + i).value.trim(), $('bn_pack_' + i).value, $('bn_pn_' + i).value.trim(), num(billDraft.items[i].qty) || 1); }
    function billNewSave(i) {
      const it = billDraft.items[i], name = $('bn_name_' + i).value.trim(), unit = $('bn_unit_' + i).value.trim();
      const pack = num($('bn_pack_' + i).value) || 1, pn = $('bn_pn_' + i).value.trim() || unit;
      if (!name || !unit) return alert('ใส่ชื่อและหน่วยย่อยก่อนครับ');
      if (invItem(name)) { billKeep(); delete it._new; it.stock_item = name; it.stock_qty = r3((num(it.qty) || 1) * (num(invItem(name).pack_size) || 1)); return renderBill(); }
      billKeep();
      call('saveStockItem', [{ item_id: '', category: STOCK_CAT[it.category], name, note: 'สร้างจากบิล: ' + (it.item || ''), unit, pack_size: pack, pack_name: pn, per_tank: '', reorder_point: 0 }], d => {
        gData.inventory = d.inventory || gData.inventory;   // อัปเดตแค่รายการสต็อก ไม่รีเฟรชทั้งแอป (บิลยังเปิดอยู่)
        delete it._new; it.stock_item = name; it.stock_qty = r3((num(it.qty) || 1) * pack);
        renderBill();
      }, $('bn_go_' + i), '⏳ กำลังสร้างรายการ...');
    }
    // จำนวนรับเข้าสต็อกที่คิดจากจำนวนในบิล × ขนาดบรรจุ (เช่น 2 ขวด × 500 = 1,000 ml)
    const billSqAuto = it => { const s = invItem(it.stock_item); return s ? r3((num(it.qty) || 1) * (num(s.pack_size) || 1)) : 0; };
    function billSet(i, k, v, rerender) {
      const it = billDraft.items[i];
      // รีวิวก้อน 3: แก้จำนวนในบิลหลัง AI อ่าน → จำนวนรับเข้าสต็อกเดิมค้าง = สต็อกเข้าผิดเงียบ ๆ · ถ้าช่องสต็อกยังเป็นค่าที่คิดให้ (ผู้ใช้ไม่ได้แก้เอง) ให้คิดใหม่ตาม
      const wasAuto = k === 'qty' && it.stock_item && num(it.stock_qty) === billSqAuto(it);
      it[k] = v;
      if (wasAuto) { it.stock_qty = billSqAuto(it); const sq = $('bl_sq_' + i); if (sq) sq.value = it.stock_qty || ''; }
      if (k === 'category') { it.stock_item = ''; it.stock_qty = 0; if (v !== 'อะไหล่') it.asset = ''; }
      if (k === 'stock_item') it.stock_qty = v ? billSqAuto(it) : 0; // เลือกรายการสต็อก = เติมจำนวนให้เลย
      if (k === 'asset') it.part_id = '';
      if (k === 'part_id' && v) billDraft.items.forEach((x, j) => { if (j !== i && x.part_id === v) x.part_id = ''; });
      if (rerender) { billKeep(); renderBill(); }
      else if (k === 'amount' || k === 'qty' || k === 'stock_qty' || k === 'unit') billInfo(i);
      if (!rerender && k === 'amount') { const sm = billDraft.items.reduce((t, x) => t + num(x.amount), 0); $('bl_sum').innerText = baht(sm) + ' บาท'; $('bl_chk').innerHTML = billChk(billDraft, sm); if ($('bl_adv')) $('bl_adv').innerHTML = billAdvLine(billDraft, sm); }
    }
    function billAdd(disc) {
      billKeep();
      billDraft.items.push(disc ? { item: 'ส่วนลด', category: 'อื่นๆ', qty: 0, unit: '', amount: 0, stock_item: '', stock_qty: 0, asset: '', discount: true }
        : { item: '', category: 'อื่นๆ', qty: 1, unit: '', amount: 0, stock_item: '', stock_qty: 0, asset: '' });
      renderBill();
    }
    function billDel(i) { billKeep(); billDraft.items.splice(i, 1); renderBill(); }

    function submitBill() {
      billKeep();
      const b = billDraft;
      if (!b.date) return alert('ใส่วันที่ในบิลก่อนครับ');
      if (!checkDate($('bl_date').value)) return;
      const items = b.items.filter(it => String(it.item).trim() || num(it.amount));
      if (!items.length) return alert('ยังไม่มีรายการ');
      const noStock = items.filter(it => it.stock_item && !(num(it.stock_qty) > 0));
      if (noStock.length) return alert('ใส่จำนวนที่รับเข้าสต็อกของ ' + noStock.map(x => x.item).join(', '));
      const byCat = {};
      items.filter(it => !isDisc(it)).forEach(it => { byCat[it.category] = (byCat[it.category] || 0) + num(it.amount); });
      const mainCat = Object.keys(byCat).sort((a, c) => byCat[c] - byCat[a])[0] || 'อื่นๆ';
      const clean = items.map(it => isDisc(it)
        ? { item: /^\s*ส่วนลด/.test(it.item) ? it.item : ('ส่วนลด ' + (it.item || '')).trim(), category: mainCat, qty: num(it.qty) || 0, unit: it.unit || '', amount: -Math.abs(num(it.amount)), stock_item: '', stock_qty: 0, asset: '' }
        : { ...it, qty: num(it.qty), amount: num(it.amount), stock_qty: num(it.stock_qty) });
      const body = { date: b.date, shop: b.shop, note: b.note, photo_id: b.photo_id, items: clean, pay: b.pay || '' };
      if (!b.edit && b.advSel) { const ids = Object.keys(b.advSel).filter(k => b.advSel[k] && advOpenList().some(a => a.adv_id === k)); if (ids.length) body.adv_ids = ids; }
      if (b.edit) {
        const id = b.edit;
        return call('updateBill', [id, body], d => { billDraft = null; hideModal('billModal'); init(d); setTimeout(() => openBillView(id), 300); }, $('btnBill'));
      }
      call('saveBill', [body],
        d => { const back = b.forAsset; billDraft = null; billFor = ''; hideModal('billModal'); init(d); if (back) vehOpen(back); else { stockPane = 'money'; if (!d || !d.saDup) planToast('✅ บันทึกบิลแล้ว'); } }, $('btnBill'));
    }

    function cancelBill() {
      if (billDraft && billDraft.edit) { const id = billDraft.edit; billDraft = null; hideModal('billModal'); setTimeout(() => openBillView(id), 300); return; }
      if (billDraft && !confirm('ยกเลิกบิลนี้? (รูปจะถูกลบ)')) return;
      const pid = billDraft && billDraft.photo_id;
      const back = billDraft && billDraft.forAsset; billDraft = null; billFor = ''; hideModal('billModal'); if (back) vehOpen(back);
      if (pid) google.script.run.withSuccessHandler(() => {}).withFailureHandler(() => {}).discardBillPhoto(pid);
    }

    function billsGrouped() {
      const m = {};
      (gData.expenses || []).forEach(e => {
        const b = m[e.bill_id] || (m[e.bill_id] = { id: e.bill_id, date: e.timestamp, shop: e.shop, photo: e.photo_id, note: e.note, pay: e.pay || '', items: [], total: 0 });
        b.items.push(e); b.total += num(e.amount);
      });
      return Object.values(m);
    }

    // ===== 📒 ค้างจ่ายร้าน (22 พ.ย. 69 ผู้ใช้: บางร้านเอาของมาก่อน จ่ายปลายปี) — บิลที่ pay = ค้างจ่าย + อะไหล่ที่ติ๊กซื้อแบบ "ค้างร้าน" =====
    function debtItems() {
      const out = [];
      billsGrouped().filter(b => b.pay === 'ค้างจ่าย').forEach(b => out.push({ kind: 'bill', id: b.id, shop: b.shop && b.shop !== '-' ? b.shop : 'ไม่ระบุร้าน', date: b.date, txt: b.items.filter(i => !isDisc(i)).map(i => i.item).slice(0, 3).join(', ') + (b.items.length > 3 ? ` +${b.items.length - 3}` : ''), amt: b.total }));
      (gData.assetLogs || []).filter(l => /🛒/.test(l.event_type || '') && / · ค้าง /.test(l.parts_or_battery || '')).forEach(l => {
        const m = String(l.parts_or_battery).match(/^ซื้อแล้ว (\S+) · ค้าง (.+)$/) || [];
        out.push({ kind: 'part', id: l.log_id, shop: m[2] || 'ไม่ระบุร้าน', date: m[1] || l.timestamp, txt: vehClean(l.detail) + ' (' + eqS(l.asset_name) + ')', amt: vehAmt(l.detail) });
      });
      return out;
    }
    function debtPay(kind, id, btn) {
      if (!confirm('จ่ายเงินรายการนี้แล้ว?')) return;
      if (kind === 'bill') call('setBillPay', [id, true], init, btn); else call('partOp', [{ fn: 'paid', id }], init, btn);
    }
    function debtHtml() {
      const ds = debtItems(); if (!ds.length) return '';
      const by = {}; ds.forEach(x => (by[x.shop] = by[x.shop] || []).push(x));
      const tot = ds.reduce((t, x) => t + x.amt, 0);
      return `<div class="vh-cd warn" style="margin-bottom:14px"><div class="vh-k">📒 ค้างจ่ายร้าน <span class="u-pill-warn">⚠️ ค้างจ่าย</span> · เอาของมาก่อน</div><div class="vh-ti">รวม <span class="u-num">${baht(tot)}</span> บาท · <span class="u-sub">${Object.keys(by).length} ร้าน</span></div>
        ${Object.keys(by).map(sh => `<div class="db-sh"><b>${esc(sh)}</b><span class="u-num">${baht(by[sh].reduce((t, x) => t + x.amt, 0))} บ.</span></div><div class="vh-rows" style="margin-top:0">${by[sh].map(x => `<div class="vh-row"><div class="vh-dt"><b class="tabular">${dShort(beToISO(x.date))}</b><small class="u-sub">${vehYY(beToISO(x.date))}</small></div><div class="vh-tx"><div class="vh-main">${esc(x.txt)}</div><div class="vh-sub">${x.amt ? `<span class="u-num">${baht(x.amt)} บ.</span>` : '<span class="u-sub">ยังไม่ใส่ราคา</span>'}${x.kind === 'bill' ? ` · <button type="button" class="linkbtn" style="min-height:44px" onclick="openBillView('${qa(x.id)}')">ดูบิล</button>` : ''}</div></div><button type="button" class="vh-pay" style="min-height:44px" onclick="debtPay('${x.kind}','${qa(x.id)}',this)">จ่ายแล้ว</button></div>`).join('')}</div>`).join('')}
      </div>`;
    }
    // ===== 💸 เงินเบิกล่วงหน้า (2 ธ.ค. 69 ผู้ใช้: จำปาเบิกค่าแรง 10,000 · สิบล้อต่อกล่องเบิก 50,000) — ไม่ใช่ค่าใช้จ่าย (กันนับซ้ำ) รอหักตอนลงบิล/จ่ายจริง =====
    const advOpenList = () => (gData.advances || []).filter(a => a.status !== 'settled' && num(a.amount) > 0);
    const advWho = a => [a.to, a.asset ? eqS(a.asset) : ''].filter(Boolean).join(' · ') || 'ไม่ระบุ';
    function advMatch(a, b) { // บิลนี้น่าจะเป็นของเบิกก้อนนี้: รถในบิล/บิลที่เปิดจากหน้ารถ ตรงกัน หรือชื่อร้านตรงกับคนรับเงิน
      const cut = s => String(s || '').replace(/\s/g, '').replace(/^(ร้าน|อู่|ช่าง)+/, '');
      const as = new Set([b.forAsset, ...(b.items || []).map(x => x.asset)].filter(Boolean)), sh = cut(b.shop), to = cut(a.to);
      return (a.asset && as.has(a.asset)) || (to.length >= 2 && sh.length >= 2 && (sh.includes(to) || to.includes(sh)));
    }
    function billAdvLine(b, sum) {
      const s = advOpenList().filter(a => (b.advSel || {})[a.adv_id]).reduce((t, a) => t + num(a.amount), 0);
      return s ? `<div class="d-flex justify-content-between"><span>หักเงินเบิกไปแล้ว</span><b>−${baht(s)} บาท</b></div><div class="d-flex justify-content-between"><span class="fw-bold">เหลือจ่าย</span><b style="color:${sum - s < 0 ? '#B42318' : '#1F5E3B'}">${baht(sum - s)} บาท</b></div>${sum - s < 0 ? '<div class="small" style="color:#B42318">เบิกไปเกินยอดบิล — ยังบันทึกได้</div>' : ''}` : '';
    }
    function billAdvHtml(b, sum) {
      const L = advOpenList(); if (!L.length) return '';
      if (!b.advSel) { b.advSel = {}; L.forEach(a => { if (advMatch(a, b)) b.advSel[a.adv_id] = true; }); }
      const sorted = [...L].sort((x, y) => (advMatch(y, b) ? 1 : 0) - (advMatch(x, b) ? 1 : 0));
      return `<div class="vh-cd" style="margin-bottom:10px;padding:10px"><div class="vh-k">💸 หักเงินเบิกล่วงหน้า (ติ๊กก้อนที่เป็นของบิลนี้)</div>
        ${sorted.map(a => `<label class="ch-area" style="min-height:44px"><input type="checkbox" ${b.advSel[a.adv_id] ? 'checked' : ''} onchange="billKeep();billDraft.advSel['${qa(a.adv_id)}']=this.checked;$('bl_adv').innerHTML=billAdvLine(billDraft,billDraft.items.reduce((t,x)=>t+num(x.amount),0))">
          <span class="nm">${esc(advWho(a))}<small>${esc([a.job, dShort(beToISO(a.date))].filter(Boolean).join(' · '))}</small></span><span class="mm">${baht(num(a.amount))} บ.</span></label>`).join('')}
        <div id="bl_adv" style="margin-top:6px">${billAdvLine(b, sum)}</div></div>`;
    }
    function advDo(fn, id, btn) {
      const a = (gData.advances || []).find(x => x.adv_id === id) || {};
      if (!confirm(fn === 'del' ? `ลบเงินเบิก ${advWho(a)} ${baht(num(a.amount))} บาท? (ลงผิด)` : `หักเงินเบิก ${advWho(a)} ${baht(num(a.amount))} บาท แล้ว? (จ่ายค่าแรง/ค่าจ้างครบแล้ว)`)) return;
      if (btn) btn.disabled = true;
      callApi('advOp', [{ fn, id }]).then(d => { gData.advances = d.advances || []; saveCache(gData); renderStock(); }).catch(e => { alert('❌ ' + e.message); renderStock(); });
    }
    // แนบสลิปเข้าเงินเบิกที่บันทึกแล้ว (2 ธ.ค. 69 รีวิว Gemini · เดิมแนบได้แค่ตอนบันทึกในแชต)
    let advPicId = '';
    function advAddPic(id) { advPicId = String(id || ''); const f = $('advFile'); if (!f) return; f.value = ''; f.click(); }
    function advPick(inp) {
      const files = [...(inp.files || [])].slice(0, 4), id = advPicId;
      if (!files.length || !id) return;
      planToast('⏳ กำลังแนบสลิป…');
      Promise.all(files.map(f => shrinkImage(f)))
        .then(pics => callApi('advOp', [{ fn: 'photo', id, pics }]))
        .then(d => { gData.advances = d.advances || []; saveCache(gData); renderStock(); planToast('✅ แนบสลิปแล้ว'); })
        .catch(e => { alert('❌ แนบสลิปไม่สำเร็จ: ' + e.message); renderStock(); });
    }
    function advHtml() {
      const L = advOpenList(); if (!L.length) return '';
      const by = {}; L.forEach(a => (by[advWho(a)] = by[advWho(a)] || []).push(a));
      const tot = L.reduce((t, a) => t + num(a.amount), 0);
      return `<div class="vh-cd" style="margin-bottom:14px"><div class="vh-k">💸 เงินเบิกล่วงหน้า <span class="u-pill-warn">⚠️ ยังไม่หัก</span> · ไม่นับเป็นค่าใช้จ่าย</div><div class="vh-ti">รวม <span class="u-num">${baht(tot)}</span> บาท · <span class="u-sub">${L.length} ก้อน</span></div>
        ${Object.keys(by).map(w => `<div class="db-sh"><b>${esc(w)}</b><span class="u-num">${baht(by[w].reduce((t, a) => t + num(a.amount), 0))} บ.</span></div><div class="vh-rows" style="margin-top:0">${by[w].map(a => { const ph = String(a.photo_ids || '').split(',').filter(Boolean);
          return `<div class="vh-row"><div class="vh-dt"><b class="tabular">${dShort(beToISO(a.date))}</b><small class="u-sub">${vehYY(beToISO(a.date))}</small></div><div class="vh-tx"><div class="vh-main">${esc(['เบิกล่วงหน้า', a.kind, a.job].filter(Boolean).join(' · '))} <span class="u-num">${baht(num(a.amount))} บ.</span></div><div class="vh-sub">${ph.length ? `<button type="button" class="linkbtn" style="min-height:44px;margin-right:10px" onclick="viewPhotos('สลิป ${qa(advWho(a))}','${qa(ph.join(','))}')">ดูสลิป (${ph.length})</button><button type="button" class="linkbtn" style="min-height:44px;margin-right:10px" onclick="advAddPic('${qa(a.adv_id)}')">+ เพิ่มรูป</button>` : `<button type="button" class="linkbtn" style="min-height:44px;margin-right:10px" onclick="advAddPic('${qa(a.adv_id)}')">📷 แนบสลิป</button>`} · <button type="button" class="linkbtn" style="color:#991B1B;min-height:44px;min-width:56px;padding:0 12px;margin-left:8px" onclick="advDo('del','${qa(a.adv_id)}',this)">ลบ</button></div></div><button type="button" class="vh-pay" style="min-height:44px;padding:4px 10px" onclick="advDo('settle','${qa(a.adv_id)}',this)">หักแล้ว</button></div>`; }).join('')}</div>`).join('')}
        <div class="small u-sub mt-1">ลงบิลจริงของรถ/ร้านนั้น → ติ๊กหักในหน้าตรวจบิล · ค่าแรง → กด "หักแล้ว" ตอนจ่ายค่าแรง</div></div>`;
    }
    function expenseHtml() {
      const bills = billsGrouped();
      if (!bills.length) return `<div class="small text-muted mb-3">ยังไม่มีบิล ถ่ายรูปบิลอะไหล่ น้ำมัน ปุ๋ย ยา แล้ว AI จะแยกรายการและรับเข้าสต็อกให้</div>`;
      const n = new Date(), ym = (m, y) => `${y}-${pad(m)}`; // รีวิวก้อน 3: เทียบเดือนผ่าน beToISO (เดิม endsWith พลาดวันที่ไม่มี 0 นำหน้า)
      const thisM = ym(n.getMonth() + 1, n.getFullYear()), pm = new Date(n.getFullYear(), n.getMonth() - 1, 1), lastM = ym(pm.getMonth() + 1, pm.getFullYear());
      const sumBy = suf => { const o = {}; (gData.expenses || []).filter(e => beToISO(String(e.timestamp || '').trim()).slice(0, 7) === suf).forEach(e => { o[e.category] = (o[e.category] || 0) + num(e.amount); }); return o; };
      const block = (title, o, prev) => { const tot = Object.values(o).reduce((a, b) => a + b, 0);
        return `<div class="s6-mc${prev ? ' is-prev' : ''}"><i>${title}</i><b class="s6-big u-num">${baht(tot)}</b><small class="u-sub">${BILL_CATS.filter(c => o[c]).map(c => `${c} <b class="u-num">${baht(o[c])}</b>`).join(' · ') || '—'}</small></div>`; };
      return `<div class="sec-head"><h2>ค่าใช้จ่าย (บาท)</h2></div><div class="s6-m">${block('เดือนนี้', sumBy(thisM))}${block('เดือนก่อน', sumBy(lastM), 1)}</div>
        <div class="sec-head"><h2>บิลล่าสุด <span class="sec-badge tabular">${Math.min(15, bills.length)} บิล</span></h2></div>
        <div class="srow-box">${bills.slice(0, 15).map(b => `<div class="exp-bill" onclick="openBillView('${qa(b.id)}')"><div style="min-width:0"><div class="s6-bd u-sub">${esc(b.date)}</div><div class="s6-bs">${esc(b.shop)}${b.pay === 'ค้างจ่าย' ? ' <span class="u-pill-warn">⚠️ ค้างจ่าย</span>' : ''}</div><div class="s6-bi u-sub">${esc(b.items.map(i => i.item).join(', ')).slice(0, 70)}</div></div><b class="u-num">${baht(b.total)} บ.</b></div>`).join('')}</div>`;
    }

    function openBillView(id, hlAsset) { // เปิดซ้อนบนหน้ารถ (ไม่ปิดหน้ารถ = ไม่กระพริบ)
      const b = billsGrouped().find(x => x.id === id); if (!b) return;
      const hl = hlAsset || ($('assetHistModal') && $('assetHistModal').classList.contains('show') ? vehCur : '');
      const ph = String(b.photo || '').split(',').map(x => x.trim()).filter(Boolean);
      const mono = (i) => { const inf = billInfoHtml(i); const sn = i.stock_item && i.stock_item !== i.item ? ' → สต็อก ' + esc(i.stock_item) : ''; return [inf, (i.asset ? '🔧 ' + esc(i.asset) : '')].filter(Boolean).join(' · ') + (sn ? `<span class="text-muted">${sn}</span>` : ''); };
      $('billview-body').innerHTML = `<div class="d-flex justify-content-between align-items-baseline"><div class="fw-bold fs-6">${esc(b.shop)}</div><div class="text-muted small">${esc(b.date)}</div></div>${b.note ? `<div class="text-muted small">${esc(b.note)}</div>` : ''}
        <div class="mt-2">${b.items.map(i => `<div class="bv-row${hl && i.asset === hl ? ' bv-hl' : ''}"><div class="d-flex justify-content-between gap-2"><span class="fw-semibold">${esc(i.item)} <span class="small text-muted fw-normal">${i.qty ? esc(i.qty) + ' ' + esc(i.unit) : ''}</span></span><b class="text-nowrap">${baht(i.amount)}</b></div>
          <div class="bv-sub"><span class="bv-cat">${esc(i.category)}</span> ${mono(i)}</div></div>`).join('')}</div>
        <div class="d-flex justify-content-between mt-2 mb-2"><b>รวม</b><span class="bill-total">${baht(b.total)} บาท</span></div>
        ${(s => s ? `<div class="d-flex justify-content-between small"><span>หักเงินเบิกล่วงหน้า</span><b>−${baht(s)} บาท</b></div><div class="d-flex justify-content-between mb-2"><b>เหลือจ่าย</b><b>${baht(b.total - s)} บาท</b></div>` : '')((gData.advances || []).filter(a => a.settled_ref === b.id).reduce((t, a) => t + num(a.amount), 0))}
        <div class="bv-pay${b.pay === 'ค้างจ่าย' ? ' o' : ''}">${b.pay === 'ค้างจ่าย' ? `📒 ค้างร้าน ยังไม่จ่าย <button type="button" class="btn btn-sm btn-success fw-bold" onclick="if(confirm('จ่ายเงินบิลนี้แล้ว?'))call('setBillPay',['${qa(b.id)}',true],d=>{init(d);openBillView('${qa(b.id)}')},this)">จ่ายแล้ว</button>` : `💵 ${esc(b.pay || 'จ่ายแล้ว')} <button type="button" class="btn btn-sm btn-outline-secondary" onclick="if(confirm('เปลี่ยนบิลนี้เป็นค้างจ่ายร้าน?'))call('setBillPay',['${qa(b.id)}',false],d=>{init(d);openBillView('${qa(b.id)}')},this)">เปลี่ยนเป็นค้างร้าน</button>`}</div>
        <div class="d-flex gap-2">
          <button type="button" class="btn btn-success flex-fill fw-bold" onclick="editBill('${qa(b.id)}')">✏️ แก้ไข</button>
          ${ph.length ? `<button type="button" class="btn btn-outline-success flex-fill" onclick="viewPhotos('${qa(b.shop)} ${qa(b.date)}','${qa(ph.join(','))}')">📷 ดูรูป${ph.length > 1 ? ' (' + ph.length + ')' : ''}</button>` : ''}
          <button type="button" class="btn btn-outline-danger flex-fill" id="btnBillDel" onclick="delBill('${qa(b.id)}')">ลบ</button>
        </div>
        <details class="mt-3 bv-more"><summary>เครื่องมือเพิ่มเติม</summary>
        <div class="small text-muted mt-2">ลบบิล = ลบค่าใช้จ่าย คืนยอดสต็อกที่รับเข้า และลบรูป</div>
        ${b.items.some(i => i.stock_item) ? `<div class="border-top mt-3 pt-3">
          <div class="bill-lbl">ของในบิลนี้ใช้หมดแล้ว (เช่น บิลเก่า)? เอาออกจากสต็อก ค่าใช้จ่ายยังอยู่</div>
          <button type="button" class="btn btn-sm btn-outline-secondary w-100" id="btnBillUnstock" onclick="billUnstock('${qa(b.id)}')">ใช้หมดแล้ว · เอาออกจากสต็อก</button>
        </div>` : ''}
        <div class="border-top mt-3 pt-3">
          <div class="bill-lbl">บิลซ่อมรถ: ทุกรายการเป็นของรถ/เครื่องคันนี้ (ไม่เข้าสต็อก)</div>
          <div class="d-flex gap-2"><select class="form-select form-select-sm" id="bv_asset"><option value="">เลือกรถ/เครื่อง</option>${(gData.assets || []).filter(a => a.category !== 'Worker' && a.category !== 'Home' && a.category !== 'Moto').map(a => `<option value="${esc(a.name)}">${esc(eqS(a.name))}</option>`).join('')}</select>
          <button type="button" class="btn btn-sm btn-outline-success text-nowrap" id="btnBillAsset" onclick="billAsset('${qa(b.id)}')">ใช้ทั้งบิล</button></div>
        </div>
        ${billsGrouped().length > 1 ? `<div class="border-top mt-3 pt-3">
          <div class="bill-lbl">บิลนี้เป็นหน้าเดียวกับบิลอื่นที่บันทึกแยกไว้? รวมเข้าด้วยกัน</div>
          <select class="form-select form-select-sm mb-2" id="bv_merge">${billsGrouped().filter(x => x.id !== b.id).slice(0, 20).map(x => `<option value="${esc(x.id)}">${esc(x.date)} · ${esc(x.shop)} · ${baht(x.total)} บาท</option>`).join('')}</select>
          <button type="button" class="btn btn-sm btn-outline-success w-100" id="btnBillMerge" onclick="mergeBill('${qa(b.id)}')">รวมเข้ากับบิลนี้ (ใช้วันที่/ร้านของบิลนี้)</button>
        </div>` : ''}</details>`;
      showM('billView');
    }

    // เปิดฟอร์มตรวจบิลเดิมกับบิลที่บันทึกแล้ว (แก้หมวด/จำนวน/ราคา/รายการ) → updateBill
    function editBill(id) {
      const b = billsGrouped().find(x => x.id === id); if (!b) return;
      billDraft = { edit: id, pay: b.pay || '', pages: [], date: b.date, shop: b.shop === '-' ? '' : b.shop, photo_id: b.photo, note: b.note || '', total: 0, err: '', oldNoStock: 0,
        items: b.items.slice().sort((x, y) => num(String(x.exp_id).split('_').pop()) - num(String(y.exp_id).split('_').pop())).map(e => ({
          item: e.item === '-' ? '' : e.item, category: BILL_CATS.includes(e.category) ? e.category : 'อื่นๆ', qty: num(e.qty), unit: e.unit || '',
          amount: num(e.amount), stock_item: e.stock_item || '', stock_qty: num(e.stock_qty), asset: e.asset || '' })) };
      hideModal('billView');
      setTimeout(() => { renderBill(); showM('billModal'); }, 300);
    }

    function billUnstock(id) {
      if (!confirm('เอาของในบิลนี้ออกจากสต็อก (คืนยอดที่รับเข้า)?')) return;
      call('billUnstock', [id], d => { init(d); hideModal('billView'); setTimeout(() => openBillView(id), 300); }, $('btnBillUnstock'));
    }

    function billAsset(id) {
      const a = $('bv_asset').value; if (!a) return alert('เลือกรถ/เครื่องก่อนครับ');
      if (!confirm(`ทุกรายการในบิลนี้เป็นของ ${a} และไม่เข้าสต็อก (คืนยอดที่เคยรับเข้า)?`)) return;
      call('setBillAsset', [id, a, true], d => { init(d); hideModal('billView'); setTimeout(() => openBillView(id), 300); }, $('btnBillAsset'));
    }

    function mergeBill(id) {
      const src = $('bv_merge').value; if (!src) return;
      const o = billsGrouped().find(x => x.id === src);
      if (!confirm(`รวมบิล ${o ? o.date + ' ' + baht(o.total) + ' บาท' : ''} เข้ากับบิลนี้?`)) return;
      call('mergeBills', [id, src], d => { init(d); hideModal('billView'); setTimeout(() => openBillView(id), 300); }, $('btnBillMerge'));
    }

    function delBill(id) {
      if (!confirm('ลบบิลนี้ทั้งใบ?')) return;
      call('deleteBill', [id], d => { hideModal('billView'); init(d); }, $('btnBillDel'));
    }

    // วันที่นับยอดจริงล่าสุดของรายการสต็อก (จาก StockLogs ที่ ref = ⚖️ ปรับยอด)
    function lastCount(name) {
      const l = (gData.stockLogs || []).find(s => s.item_name === name && String(s.ref_log_id || '').indexOf('⚖') === 0);
      if (!l) return '<div class="small fw-bold" style="color:#8A4100;">ยังไม่เคยนับยอดจริง</div>';
      const d = calcDays(l.timestamp);
      return `<div class="small text-muted">นับยอดจริงล่าสุด ${esc(l.timestamp)}${d !== null ? ` (${d === 0 ? 'วันนี้' : d + ' วันก่อน'})` : ''}</div>`;
    }

    // ================= 📦 สต็อก =================
    // แท็บสต็อก: แยก 2 หน้า (สต็อก / ค่าใช้จ่าย) + รายการบรรทัดเดียว แตะแล้วค่อยมีปุ่ม
    let stockPane = 'stock', stockOpenId = '', stockLogOpen = false;
    function setStockPane(p) { stockPane = p; renderStock(); uiSave(); }
    function tglStockRow(id) { stockOpenId = stockOpenId === id ? '' : id; renderStock(); }
    function tglStockLog() { stockLogOpen = !stockLogOpen; renderStock(); }

    // ===== 🧪 คลังยา + สูตรของไร่ (14 พ.ย. 69): ข้อมูลคัดแล้วใน chems.json (จากฉลาก/ผู้ใช้) + อัตราที่ไร่ผสมจริงจากสต็อก (per_tank) =====
    let chemLib = null; try { chemLib = JSON.parse(lsGet('raioy_chems') || 'null'); } catch (e) {}
    let chemLibAt = 0;
    function chemLoad(cb) {
      if (chemLibAt && Date.now() - chemLibAt < 6e5) { if (cb) cb(); return; }
      fetch('chems.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.json()).then(j => { chemLib = j; chemLibAt = Date.now(); lsSet('raioy_chems', JSON.stringify(j)); if (cb) cb(); }).catch(() => {});
    }
    function openChemLib(fid) {
      showM('chemModal'); chemRender(); if (fid) setTimeout(() => chemGo(fid, 'chemf_'), 350);
      chemLoad(chemRender);
    }
    const chemInv = c => (gData.inventory || []).find(i => i.category === 'Chemical' && c.match.some(m => String(i.name).toLowerCase().includes(m.toLowerCase())));
    const CHEM_K = { 'คุม': ['#E4EEF8', '#24508A'], 'ฆ่า': ['#FBE3E0', '#9A2B1E'], 'คุม + ฆ่า': ['#F1E6F6', '#6B2E86'] };
    function chemRender() {
      const B = $('chem-body'); if (!B) return;
      if (!chemLib) { B.innerHTML = '<div class="text-muted p-3">กำลังโหลด…</div>'; return; }
      const L = chemLib, byId = {}; L.items.forEach(c => { byId[c.id] = c; });
      const amt = (c, k) => { const it = chemInv(c), pt = it ? num(it.per_tank) : 0; return pt ? `${baht(pt * k)} ${esc(it.unit)}` : '<span class="chem-miss">ยังไม่ได้ใส่</span>'; };
      const kind = k => { const s = CHEM_K[k] || CHEM_K['คุม']; return `<span class="chem-k" style="background:${s[0]};color:${s[1]}">${esc(k)}</span>`; };
      const cs = (k, t) => `<button type="button" class="seg-btn${chemPane === k ? ' active' : ''}" onclick="chemPane='${k}';chemRender();$('chem-body').scrollTop=0">${t}</button>`;
      let h = `<div class="seg-bar">${cs('f', `สูตรของไร่ (${L.formulas.length})`)}${cs('c', `คลังยาแต่ละตัว (${L.items.length})`)}</div>`;
      if (chemPane === 'f') h += `<div class="c6-strip">ต่อถัง <b>${L.tankL} ลิตร</b> · ต่อไร่ คิดที่ <b>${L.perRai} ถัง/ไร่</b></div>`;
      if (chemPane === 'f') L.formulas.forEach(f => {
        h += `<div class="chem-f" id="chemf_${f.id}"><div class="chem-fw">${esc(f.when)}</div><div class="chem-ft">${esc(f.t)}</div>
          <div class="chem-tb"><div class="chem-tr chem-th"><span>ยา</span><span>ต่อถัง</span><span>ต่อไร่</span></div>
          ${f.items.map(id => { const c = byId[id]; return c ? `<button type="button" class="chem-tr" onclick="chemGo('${id}')"><span><b>${esc(c.name)}</b> ${kind(c.kind)}<small class="chem-ta">${esc(c.active)}</small></span><span>${amt(c, 1)}</span><span>${f.noRai ? '–' : amt(c, L.perRai)}</span></button>` : ''; }).join('')}</div></div>`;
      });
      if (chemPane === 'f') h += `<div class="chem-note">${esc(L.perRaiNote)} · อัตราต่อถังมาจากรายการสต็อก (แก้ได้ที่ แท็บสต็อก → แตะยา → แก้ไข)</div>`;
      if (chemPane === 'c') L.items.forEach(c => {
        const it = chemInv(c), pt = it ? num(it.per_tank) : 0, q = it ? num(it.stock) : 0;
        const used = it ? (gData.stockLogs || []).filter(s => s.item_name === it.name && num(s.change_qty) < 0) : [];
        const tot = used.reduce((a, s) => a + -num(s.change_qty), 0);
        const inF = L.formulas.filter(f => f.items.includes(c.id)).map(f => f.t);
        h += `<div class="chem-c" id="chem_${c.id}">
          <div class="chem-ct"><span>${esc(c.name)}</span>${kind(c.kind)}${chemRateBadge(c, it, pt, L)}</div>
          <div class="chem-ca">${esc(c.active)}</div>
          <div class="chem-row"><span>ทำอะไร</span><b>${esc(c.does)}</b></div>
          <div class="chem-row"><span>หญ้า</span><b>${esc(c.weeds)}</b></div>
          <div class="chem-row"><span>ใช้ในสูตร</span><b>${esc(inF.join(' · ') || '-')}</b></div>
          <div class="chem-row"><span>ไร่ผสม</span><b>${pt ? `${baht(pt)} ${esc(it.unit)} / ถัง ${L.tankL} ลิตร` : '<span class="chem-miss">ยังไม่ได้ใส่ (ใส่ที่แท็บสต็อก → แก้ไข)</span>'}</b></div>
          ${c.rate ? (() => { const r = c.rate;
            if (r.conc && pt && it.unit === r.unit) { const k = pt / L.tankL, d2 = k < r.conc[0] * 0.95 ? `<span class="o">ไร่ผสม ${(k).toFixed(2)} ${esc(r.unit)}/ลิตร จางกว่าฉลาก (${r.conc[0]}–${r.conc[1]})</span>` : k > r.conc[1] * 1.05 ? `<span class="o">ไร่ผสม ${(k).toFixed(2)} ${esc(r.unit)}/ลิตร เข้มกว่าฉลาก (${r.conc[0]}–${r.conc[1]})</span>` : `<span class="g">ไร่ผสม ${(k).toFixed(2)} ${esc(r.unit)}/ลิตร อยู่ในช่วงฉลาก (${r.conc[0]}–${r.conc[1]})</span>`;
              return `<div class="chem-row"><span>ผู้ผลิตแนะนำ</span><b>${esc(r.txt)} · ${d2}</b></div>`; }
            const pr = pt && it.unit === r.unit ? pt * L.perRai : 0, d = !pr ? '' : pr < r.lo * 0.95 ? ` · <span class="o">ไร่ใช้ ~${baht(Math.round(pr))} ${esc(r.unit)}/ไร่ น้อยกว่าที่แนะนำ</span>` : pr > r.hi * 1.05 ? ` · <span class="o">ไร่ใช้ ~${baht(Math.round(pr))} ${esc(r.unit)}/ไร่ มากกว่าที่แนะนำ</span>` : ` · <span class="g">ไร่ใช้ ~${baht(Math.round(pr))} ${esc(r.unit)}/ไร่ อยู่ในช่วง</span>`;
            return `<div class="chem-row"><span>ผู้ผลิตแนะนำ</span><b>${esc(r.txt)}${d}</b></div>`; })() : ''}
          <div class="chem-row"><span>คงเหลือ</span><b>${it ? `${fmtQty(it, q)}${pt && q > 0 ? ` ≈ ${Math.floor(q / pt)} ถัง` : ''}` : 'ไม่มีในสต็อก'}</b></div>
          ${used.length ? `<div class="chem-row"><span>ใช้ไปแล้ว</span><b>${baht(tot)} ${esc(it.unit)} (${used.length} ครั้ง)</b></div>` : ''}
          <div class="chem-care">⚠️ ${esc(c.care)}</div>
          <div class="chem-src">ที่มา: ${esc(c.src)}</div></div>`;
      });
      h += `<div class="chem-note">อัตราตามฉลากจะเพิ่มเมื่อส่งรูปฉลากด้านที่มีวิธีใช้ · ข้อมูลยาแก้ได้ บอกในแชตกับ Claude</div>`;
      B.innerHTML = h;
    }
    // ก้อน 12: ป้ายเทียบอัตราที่ไร่ผสมกับฉลาก (คิดแบบเดียวกับแถว "ผู้ผลิตแนะนำ")
    function chemRateBadge(c, it, pt, L) {
      const r = c.rate; if (!r || !pt || !it || it.unit !== r.unit) return '';
      let st;
      if (r.conc) { const k = pt / L.tankL; st = k < r.conc[0] * 0.95 ? -1 : k > r.conc[1] * 1.05 ? 1 : 0; }
      else { const pr = pt * L.perRai; st = pr < r.lo * 0.95 ? -1 : pr > r.hi * 1.05 ? 1 : 0; }
      return ` <span class="c6-rb ${st ? 'is-o' : ''}">${st < 0 ? 'น้อยกว่าที่แนะนำ' : st > 0 ? 'มากกว่าที่แนะนำ' : 'อยู่ในช่วงฉลาก'}</span>`;
    }
    var chemPane = 'f';
    function chemGo(id, pre) { const p = (pre || 'chem_') === 'chemf_' ? 'f' : 'c'; if (chemPane !== p) { chemPane = p; chemRender(); return requestAnimationFrame(() => requestAnimationFrame(() => chemGo(id, pre))); } const el = $((pre || 'chem_') + id); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.classList.add('hl'); setTimeout(() => el.classList.remove('hl'), 1500); } }
    var stockFold = (() => { try { return JSON.parse(localStorage.getItem('raioy_stockFold') || '[]'); } catch (e) { return []; } })();
    function stockFoldT(t) { stockFold = stockFold.includes(t) ? stockFold.filter(x => x !== t) : stockFold.concat(t); try { localStorage.setItem('raioy_stockFold', JSON.stringify(stockFold)); } catch (e) {} renderStock(); }
    function renderStock() {
      const inv = gData.inventory || [];
      const bad = inv.filter(it => ['neg', 'low'].includes(stockState(it)));
      const sb = $('s-cnt'); sb.style.display = bad.length ? 'inline-block' : 'none'; sb.innerText = bad.length;

      let html = `<div class="seg-bar">
          <button type="button" class="seg-btn${stockPane === 'stock' ? ' active' : ''}" onclick="setStockPane('stock')">สต็อก${bad.length ? ` <span class="seg-badge">${bad.length}</span>` : ''}</button>
          <button type="button" class="seg-btn${stockPane === 'money' ? ' active' : ''}" onclick="setStockPane('money')">ค่าใช้จ่าย / บิล</button>
        </div>`;

      if (stockPane === 'money') {
        html += `<button type="button" class="s6-bill" onclick="billFor='';pickBill()"><span class="s6-ic">📷</span><span><b>ถ่ายรูปบิล ให้ AI ลงให้</b><small>อ่านชื่อร้าน รายการ และยอดเงินให้อัตโนมัติ</small></span><i>›</i></button>${debtHtml()}${advHtml()}${expenseHtml()}`;
        $('stock-view').innerHTML = html;
        return;
      }

      if (bad.length) html += `<div class="alert alert-danger py-2 small mb-2"><b>ต้องเช็ก ${bad.length} รายการ:</b> ${bad.map(it => `${esc(it.name)} (${fmtQty(it, num(it.stock))})`).join(', ')}</div>`;

      const row = it => {
        const st = stockState(it), q = num(it.stock), pt = num(it.per_tank), open = stockOpenId === it.item_id;
        const flag = st === 'neg' ? '<span class="u-pill-crit">🔴 ติดลบ</span>' : q === 0 ? '<span class="u-pill-crit">🔴 หมด</span>' : st === 'low' ? '<span class="u-pill-warn">⚠️ ใกล้หมด</span>' : '';
        const l = (gData.stockLogs || []).find(x => x.item_name === it.name && String(x.ref_log_id || '').indexOf('⚖') === 0);
        const sub = l ? `<span class="u-sub">นับล่าสุด ${esc(l.timestamp)}</span>` : q <= 0 ? '<span class="u-sub">ยังไม่เคยนับ</span>' : '<span class="u-warn">⚠️ ยังไม่เคยนับ</span>';
        const qCls = q <= 0 ? 'u-crit' : 'u-num';
        return `<div class="srow ${st === 'neg' || st === 'low' ? 'srow-bad' : q === 0 ? 's6-zero' : ''} ${open ? 'open' : ''}">
          <button type="button" class="srow-main" onclick="tglStockRow('${qa(it.item_id)}')">
            <span class="srow-l"><span class="srow-n">${esc(it.name)} ${flag}</span><span class="srow-s">${sub}</span></span>
            <span class="srow-q ${qCls}">${fmtQty(it, q)}${pt > 0 && q > 0 ? `<span class="srow-s u-sub d-block text-end">≈ ${Math.floor(q / pt)} ถัง</span>` : ''}</span>
          </button>
          ${open ? `<div class="srow-act">
            ${it.note ? `<div class="small text-muted mb-2">${esc(it.note)}${pt > 0 ? ` · ใช้ ${pt} ${esc(it.unit)}/ถัง` : ''}</div>` : ''}
            <div class="d-flex gap-2">
              <button class="btn btn-sm btn-success fw-bold flex-fill" onclick="openStock('${qa(it.name)}','in')">📥 รับเข้า</button>
              <button class="btn btn-sm btn-outline-dark fw-bold flex-fill" onclick="openStock('${qa(it.name)}','set')">⚖️ นับยอดจริง</button>
              <button class="btn btn-sm btn-outline-secondary" onclick="openItem('${qa(it.item_id)}')">แก้ไข</button>
            </div></div>` : ''}
        </div>`;
      };
      [['Chemical', 'ยาฉีด'], ['Fertilizer', 'ปุ๋ย'], ['Fuel', 'น้ำมัน'], ['Other', 'อื่นๆ']].forEach(([c, t]) => {
        const list = inv.filter(it => c === 'Other' ? !['Chemical', 'Fertilizer', 'Fuel'].includes(it.category) : it.category === c);
        if (c === 'Chemical') html += `<button type="button" class="chem-open" onclick="openChemLib()"><span>🧪</span><span><b>คลังยา + สูตรของไร่</b><small>ยาแต่ละตัวทำอะไร · ผสมเท่าไร · ใช้ตอนไหน</small></span><span>›</span></button>`;
        if (list.length) { const z = list.filter(it => num(it.stock) <= 0).length, fold = stockFold.includes(t); list.sort((x, y) => (num(x.stock) > 0 ? 0 : 1) - (num(y.stock) > 0 ? 0 : 1));
          html += `<div class="f6-h"><b>${t} <span class="f6-free${z ? ' is-0' : ''}">${z ? `หมด/0 · ${z}` : list.length + ' รายการ'}</span></b><button type="button" class="f6-fold" onclick="stockFoldT('${t}')">${fold ? '▴ ขยาย' : '▾ ย่อ'}</button></div>${fold ? '' : `<div class="srow-box">${list.map(row).join('')}</div>`}`; }
      });
      html += `<div class="d-flex gap-2 mt-3">
          <button class="btn btn-sm btn-outline-success flex-fill" onclick="openItem('')">+ เพิ่มรายการของ</button>
          <button class="btn btn-sm btn-outline-secondary flex-fill" onclick="tglStockLog()">${stockLogOpen ? 'ซ่อน' : 'ดู'}ความเคลื่อนไหว</button>
        </div>
        <div class="small text-muted mt-2">แตะรายการเพื่อ รับเข้า / นับยอดจริง · ระบบตัดยอดเองเมื่อบันทึกฉีดยา/ใส่ปุ๋ย แต่จะคลาดจากของจริง นับหน้างานเป็นระยะ</div>`;

      if (stockLogOpen) html += `<div class="bg-white p-2 rounded border mt-2">
          <table class="table table-sm small mb-0">
            <tbody>${(gData.stockLogs || []).slice(0, 100).map(s => {
              const ch = num(s.change_qty), it = invItem(s.item_name) || { unit: s.unit };
              const src = s.ref_log_id && !/^[📥⚖B]/.test(s.ref_log_id) ? `${s.plot_id} • ${s.note}` : (/^B\d/.test(s.ref_log_id) ? s.note : `${s.ref_log_id}${s.note ? ' • ' + s.note : ''}`);
              return `<tr><td class="text-nowrap">${esc(s.timestamp)}</td><td>${esc(s.item_name)}<div class="text-muted">${esc(src)}</div></td><td class="fw-bold text-end text-nowrap ${ch < 0 ? 'text-danger' : 'text-success'}">${ch > 0 ? '+' : ''}${fmtQty(it, ch)}</td></tr>`;
            }).join('') || '<tr><td class="text-center text-muted">ยังไม่มีความเคลื่อนไหว</td></tr>'}</tbody>
          </table></div>`;
      $('stock-view').innerHTML = html;
    }

    function openStock(name, mode) {
      const it = invItem(name); if (!it) return;
      const pack = num(it.pack_size) || 1;
      $('st_name').value = name; $('st_mode').value = mode;
      $('stTitle').innerText = (mode === 'in' ? '📥 รับของเข้า: ' : '⚖️ นับยอดจริง: ') + name;
      $('st_lbl').innerText = mode === 'in' ? 'จำนวนที่ซื้อเข้ามา:' : 'ยอดที่นับได้จริงตอนนี้:';
      $('st_cur').innerHTML = `ยอดในระบบตอนนี้: <b>${fmtQty(it, num(it.stock))}</b>`;
      $('st_unit').innerHTML = (pack > 1 ? `<option value="pack">${it.pack_name || 'แพ็ก'} (${pack} ${it.unit})</option>` : '') + `<option value="base">${it.unit}</option>`;
      $('st_qty').value = ''; $('st_dt').value = todayISO(); $('st_note').value = '';
      bootstrap.Modal.getOrCreateInstance($('stockModal')).show();
    }

    function submitStock() {
      const it = invItem($('st_name').value), mode = $('st_mode').value;
      const raw = $('st_qty').value;
      if (raw === '' || (mode === 'in' && num(raw) <= 0)) return alert('กรุณาใส่จำนวนครับ');
      if (mode === 'set' && num(raw) < 0) return alert('ยอดที่นับได้ติดลบไม่ได้ (ของหมด = 0)'); // รีวิวก้อน 8
      if (!checkDate($('st_dt').value)) return;
      const qty = $('st_unit').value === 'pack' ? num(raw) * (num(it.pack_size) || 1) : num(raw);
      call('receiveStock', [{ name: it.name, mode, qty: r3(qty), date: isoToBE($('st_dt').value), note: $('st_note').value.trim() }],
        d => { hideModal('stockModal'); init(d); }, $('btnSt'));
    }

    function openItem(id) {
      const it = (gData.inventory || []).find(i => i.item_id === id) || { category: 'Fertilizer', unit: 'กระสอบ', pack_size: 1, pack_name: 'กระสอบ' };
      const pack = num(it.pack_size) || 1;
      $('it_id').value = id || ''; $('itTitle').innerText = id ? `✏️ แก้ไข: ${it.name}` : '📦 เพิ่มรายการใหม่';
      $('it_cat').value = it.category || 'Other'; $('it_name').value = it.name || ''; $('it_note').value = it.note || '';
      $('it_unit').value = it.unit || ''; $('it_pack').value = it.pack_size || ''; $('it_packname').value = it.pack_name || '';
      $('it_pertank').value = it.per_tank || ''; $('it_reorder').value = num(it.reorder_point) ? r1(num(it.reorder_point) / pack) : '';
      $('btnItDel').style.display = id ? 'block' : 'none';
      tglItemCat();
      bootstrap.Modal.getOrCreateInstance($('itemModal')).show();
    }
    function tglItemCat() { $('it_pt_box').style.display = $('it_cat').value === 'Chemical' ? 'block' : 'none'; }

    function saveItem() {
      const name = $('it_name').value.trim(), unit = $('it_unit').value.trim();
      if (!name || !unit) return alert('กรุณาใส่ชื่อและหน่วยครับ');
      const pack = num($('it_pack').value) || 1;
      const oldIt = (gData.inventory || []).find(i => i.item_id === $('it_id').value);
      if (oldIt && oldIt.name !== name && !confirm(`เปลี่ยนชื่อจาก "${oldIt.name}" เป็น "${name}"?\nประวัติสต็อก บิล และชื่อที่จำจากบิล จะเปลี่ยนเป็นชื่อใหม่ให้ด้วย และถ้าชื่อนี้อยู่ในสูตรลัด ต้องแก้ในหน้าตั้งค่าด้วย`)) return;
      call('saveStockItem', [{
        item_id: $('it_id').value, category: $('it_cat').value, name, note: $('it_note').value.trim(), unit,
        pack_size: pack, pack_name: $('it_packname').value.trim() || unit,
        per_tank: $('it_cat').value === 'Chemical' ? num($('it_pertank').value) : '',
        reorder_point: r3(num($('it_reorder').value) * pack)
      }], d => { hideModal('itemModal'); init(d); }, $('btnItSave'));
    }
    function delItem() {
      if (!confirm('ลบรายการนี้ออกจากสต็อก? (ประวัติเดิมยังอยู่)')) return;
      call('deleteStockItem', [$('it_id').value], d => { hideModal('itemModal'); init(d); }, $('btnItDel'));
    }
