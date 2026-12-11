    // จดงานจากปฏิทิน: เปิดแชตพร้อมชิป "ลงวันที่ …" · ข้อความไม่บอกวัน → ทุกรายการใช้วันนั้น (เว็บบังคับเอง ไม่เชื่อ AI อย่างเดียว)
    let chatDate = '';
    function calLog(iso) { chatDate = iso === todayISO() ? '' : iso; chatRemId = ''; switchTab('log'); setLogMode('chat'); chatPvRender(); }
    const CH_DATE_WORD = /วันนี้|เมื่อวาน|เมื่อวันซืน|วันซืน|พรุ่งนี้|มะรืน|วันที่\s*\d|\d{1,2}\s*(ม\.?ค|ก\.?พ|มี\.?ค|เม\.?ย|พ\.?ค|มิ\.?ย|ก\.?ค|ส\.?ค|ก\.?ย|ต\.?ค|พ\.?ย|ธ\.?ค|มกรา|กุมภา|มีนา|เมษา|พฤษภา|มิถุนา|กรกฎา|สิงหา|กันยา|ตุลา|พฤศจิกา|ธันวา)|วัน(จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์|เสาร์|อาทิตย์)|(อาทิตย์|สัปดาห์|อาทิตย)ที่แล้ว|(อาทิตย์|สัปดาห์)ก่อน|\d+\s*วัน(ก่อน|ที่แล้ว)/;
    function chatDateFix(items, txt) {
      if (!chatDate || CH_DATE_WORD.test(txt)) return;
      items.forEach(it => { if (it.type === 'add' || it.type === 'new_chem' || it.type === 'bill' || it.type === 'asset_reg' || (it.type === 'reminder' && it.due_km > 0 && !it.date)) return; // นัดตามไมล์ไม่มีวัน ไม่ใส่วันจากปฏิทิน
        const d0 = it.date; it.date = chatDate; if (it.date_to && d0 && it.date_to > d0) it.date_to = isoAdd(chatDate, dayDiff(d0, it.date_to)); else if (it.date_to) it.date_to = ''; });
    }

    // ===== ปุ่ม + บันทึกงาน: เลือก "ทำอะไร" ก่อน → ติ๊กแปลง (หลายแปลงได้) → ฟอร์มที่เลือกหมวดไว้แล้ว =====
    // (บันทึกแปลงเดียวทำจากหน้าแปลง/วันนี้ได้เหมือนเดิม)
    const TASKS = [
      { k: 'water', t: 'ขึ้นน้ำ', i: '💧', s: 'ราดร่อง / ขึ้นน้ำ', g: 'ขึ้นน้ำ', watch: 'ขึ้นน้ำ' },
      { k: 'chem', t: 'ฉีดยา', i: '🧪', s: 'ยาคุม / ยาฆ่าหญ้า', g: 'ฉีดยา', watch: 'ฉีดยา' },
      { k: 'fert', t: 'ปุ๋ย / บำรุง', i: '🌱', s: 'ใส่ปุ๋ย ถากหญ้า ซ่อมอ้อย', g: 'ใส่ปุ๋ย', watch: 'หว่านปุ๋ย' },
      { k: 'trac', t: 'รถไถ', i: '🚜', s: 'ริปเปอร์ อุ้มร่อง ฝังปุ๋ย', g: 'รถไถเตรียมดิน/บำรุง' },
      { k: 'pump', t: 'สูบน้ำขัง', i: '🌊', s: 'น้ำท่วมขัง สูบออก', g: 'ขึ้นน้ำ', det: 'สูบน้ำขังออก', watch: 'น้ำขัง สูบออก' },
      { k: 'harv', t: 'ตัดอ้อย', i: '🌾', s: 'ตัด / ขนส่ง', g: 'ตัดอ้อย' }
    ];
    let pkTask = null, pkSel = new Set();
    function openPick() { pkTask = null; pkSel = new Set(); switchTab('log'); }
    function renderTasks() {
      $('pickTasks').innerHTML = `<div class="task-grid">${TASKS.map(t => `<button type="button" class="task-btn k-${t.k}" onclick="pickTask('${t.k}')"><span class="ti">${t.i}</span><span class="tt">${t.t}</span><span class="ts">${t.s}</span></button>`).join('')}</div>
        <div class="pk-other-h">งานอื่น (จดด่วน 1 ต่อ)</div>
        <div class="pk-other-grid">
          <button type="button" class="pk-other-btn" onclick="openQkVeh()"><span class="oi">🔧</span><span><span class="ot">งานรถ / ซ่อมบำรุง</span><span class="os">เปลี่ยนน้ำมันเครื่อง · ซ่อม · แจ้งเสีย</span></span></button>
          <button type="button" class="pk-other-btn" onclick="openQkRem()"><span class="oi">📌</span><span><span class="ot">นัด / รอทำ</span><span class="os">ลงนัดเตือนล่วงหน้า · ขึ้นปฏิทิน + LINE</span></span></button>
          <button type="button" class="pk-other-btn" onclick="openQkOff()"><span class="oi">👷</span><span><span class="ot">วันทำงานคน (นอกไร่)</span><span class="os">จดงานนอกไร่ · นับวันทำงานคนงาน</span></span></button>
        </div>
        <div class="pk-note">ฝนตก ใช้ปุ่ม "ฝนตก" ด้านบนของแอป · บันทึกแปลงเดียว แตะแปลงในหน้าแปลงก็ได้</div>`;
    }
    function pickStage(st) {
      const plots = st === 'plots' && pkTask;
      if (!plots) { pkTask = null; pkSel = new Set(); renderTasks(); }
      $('pickTasks').style.display = plots ? 'none' : 'block';
      $('pickPlots').style.display = plots ? 'block' : 'none';
      $('pickHead').style.display = plots ? 'flex' : 'none';
      $('sec-sub').innerText = plots ? '' : 'ทำอะไร';
      if (plots) { $('pickTitle').innerText = `${pkTask.i} ${pkTask.t}: ติ๊กแปลง`; renderPick(); pkFoot(); $('app').scrollTo(0, 0); }
    }
    function pickTask(k) { pkTask = TASKS.find(t => t.k === k); pkSel = new Set(); $('pickQ').value = ''; pickStage('plots'); }
    function pkToggle(id, on) {
      on ? pkSel.add(id) : pkSel.delete(id);
      document.querySelectorAll(`.pk-row[data-id="${id}"]`).forEach(r => { r.classList.toggle('on', on); r.querySelector('input').checked = on; });
      pkFoot();
    }
    function pkArea(l) {
      const ids = gData.plots.filter(p => plotLoc(p.plot_name) === l).map(p => p.plot_id), on = !ids.every(id => pkSel.has(id));
      ids.forEach(id => on ? pkSel.add(id) : pkSel.delete(id)); renderPick(); pkFoot();
    }
    function pkFoot() {
      const n = pkSel.size, b = $('pickGo');
      b.disabled = !n; b.innerText = n ? `ถัดไป: บันทึก${pkTask.t} ${n} แปลง` : 'ติ๊กแปลงก่อน (เลือกได้หลายแปลง)';
    }
    function renderPick() {
      if (!pkTask) return;
      const q = $('pickQ').value.trim().toLowerCase();
      const rows = gData.plots.map(p => ({ p, st: analyze(p) }))
        .filter(({ p }) => !q || (p.plot_id + ' ' + p.plot_name).toLowerCase().includes(q));
      const why = ({ p, st }) => {
        const w = watchesOf(p.plot_id).find(x => x.reason === pkTask.watch);
        if (w) return `<span class="pill pill-watch">ฝากดู</span>`;
        const og = st.isOngoing && (gData.activities || []).find(a => a.plot_id === p.plot_id && (a.remark || '').includes('[⏳กำลังทำ]'));
        if (og && og.activity_group === pkTask.g) return `<span class="st-pill doing">⏳ กำลังทำ</span>`;
        if (st.isUrg && !st.isOngoing && (pkTask.k === 'water' || pkTask.k === 'chem')) return `<span class="pill pill-urgent">ถึงคิว</span>`;
        return '';
      };
      const item = r => {
        const { p } = r, on = pkSel.has(p.plot_id);
        return `<label class="pk-row ${on ? 'on' : ''}" data-id="${p.plot_id}"><input type="checkbox" ${on ? 'checked' : ''} onchange="pkToggle('${p.plot_id}', this.checked)">
          <span class="srow-l" style="flex:1"><span class="srow-n">${esc(p.plot_name)}</span>
          <span class="srow-s">${esc(p.area_rai)} ไร่ · ${esc(p.cane_type)}</span></span>${why(r)}</label>`;
      };
      let h = '';
      const hot = q ? [] : rows.filter(r => why(r));
      if (hot.length) h += `<div class="srow-h">แนะนำ (ฝากดู / ถึงคิว)</div><div class="srow-box">${hot.map(item).join('')}</div>`;
      const groups = [], idx = {};
      rows.forEach(r => { const l = plotLoc(r.p.plot_name); if (!(l in idx)) { idx[l] = groups.length; groups.push({ l, rows: [] }); } groups[idx[l]].rows.push(r); });
      // E4 (16 พ.ย. 69): ปุ่ม "ทั้งพื้นที่" = ติ๊กทุกแปลงในพื้นที่ (ฉีดรอบไร่ไม่ผูกแปลง) · ลงชุดเดียว ถัง/ยานับครั้งเดียว
      h += groups.map(g => `<div class="srow-h d-flex justify-content-between align-items-baseline"><span>${esc(g.l)}</span>${g.rows.length > 1 && !q
        ? `<button type="button" class="grp-all" onclick="pkArea('${qa(g.l)}')">${g.rows.every(r => pkSel.has(r.p.plot_id)) ? 'เอาออกทั้งพื้นที่' : 'ทั้งพื้นที่'}</button>` : ''}</div><div class="srow-box">${g.rows.map(item).join('')}</div>`).join('');
      $('pickList').innerHTML = h || '<div class="text-muted p-2">ไม่พบแปลงที่ค้นหา</div>';
    }
    function pickGo() {
      if (!pkSel.size) return;
      const ids = gData.plots.map(p => p.plot_id).filter(id => pkSel.has(id)), t = pkTask;
      const names = ids.map(id => gData.plots.find(p => p.plot_id === id).plot_name);
      $('actModal').dataset.back = 'เลือกงาน';
      openAct(ids.join(','), ids.length > 1 ? `${ids.length} แปลง (${names.join(', ')})` : names[0], 'new');
      selGrp(t.g);
      if (t.det) $('water_det').value = t.det;
      pkSavedReset = true; // บันทึกสำเร็จแล้วกลับไปหน้าเลือกงาน
    }
    let pkSavedReset = false;
    document.addEventListener('hidden.bs.modal', e => { if (e.target.id === 'actModal') e.target.dataset.back = 'ย้อน'; });
    function pkAfterSave() { if (pkSavedReset) { pkSavedReset = false; pkTask = null; pkSel = new Set(); } }
    function pickPlot(pid) { const p = gData.plots.find(x => x.plot_id === pid); if (p) openAct(pid, p.plot_name, 'new'); }
    function openQkVeh() {
      mProg = { id: '', t: 0 };
      const list = (gData.assets || []).filter(a => a.category && a.category !== 'Worker');
      if (!list.length) return alert('ยังไม่มีรายการรถในระบบ');
      $('qkVehBody').innerHTML = `<div class="d-flex flex-column gap-2">${list.map(a => {
        const st = a.status || 'พร้อมใช้';
        return `<button type="button" class="qk-chip w-100 justify-content-between" onclick="pickQkVeh('${qa(a.name)}')"><span><b>${esc(eqS(a.name))}</b> <span class="text-muted small">(${esc(CH_CAT[a.category] || a.category)})</span></span><span class="small text-muted">${esc(st)}</span></button>`;
      }).join('')}</div>`;
      bootstrap.Modal.getOrCreateInstance($('qkVehModal')).show();
    }
    function pickQkVeh(name) {
      const el = $('qkVehModal');
      el.addEventListener('hidden.bs.modal', () => { mProg = { id: '', t: 0 }; openAssetEdit(name); }, { once: true });
      hideModal('qkVehModal');
    }
    function openQkRem() {
      mProg = { id: '', t: 0 };
      $('qkr_text').value = '';
      $('qkr_date').min = todayISO();
      $('qkr_date').value = tmrISO();
      $('qkr_lead').value = '1';
      bootstrap.Modal.getOrCreateInstance($('qkRemModal')).show();
    }
    function submitQkRem() {
      const text = $('qkr_text').value.trim(), date = $('qkr_date').value, lead = Number($('qkr_lead').value) || 0;
      if (!text) return alert('กรุณาพิมพ์เรื่องที่นัดหรือรอทำ');
      if (!date) return alert('กรุณาเลือกวันที่');
      call('remOp', [{ fn: 'add', id: 'R' + Date.now(), p: { text, date, time: '', repeat: '', lead_days: lead } }], d => {
        gData.reminders = d.reminders || []; saveCache(gData); hideModal('qkRemModal'); render();
        planToast(`🔔 ลงนัดวันที่ ${isoToBE(date)} แล้ว · ขึ้นในปฏิทิน + LINE เช้า`);
      }, $('btnQkRemSave'));
    }
    let qkOffWks = new Set(), qkOffHalf = false;
    function setQkOffHalf(h) {
      qkOffHalf = !!h;
      $('qko_full').classList.toggle('on', !qkOffHalf);
      $('qko_half').classList.toggle('on', qkOffHalf);
    }
    function tglQkOffW(name, el) {
      if (qkOffWks.has(name)) qkOffWks.delete(name); else qkOffWks.add(name);
      el.classList.toggle('on', qkOffWks.has(name));
    }
    function openQkOff() {
      mProg = { id: '', t: 0 };
      const wks = (gData.assets || []).filter(a => a.category === 'Worker').map(a => a.name);
      const list = wks.length ? wks : ((gData.options && gData.options.Worker) || []);
      qkOffWks = new Set();
      $('qko_workers').innerHTML = list.map(w => `<button type="button" class="qk-chip" onclick="tglQkOffW('${qa(w)}', this)">${esc(w)}</button>`).join('') || '<span class="text-muted small">ไม่มีรายชื่อคนงาน</span>';
      $('qko_text').value = '';
      $('qko_date').max = todayISO();
      $('qko_date').value = todayISO();
      setQkOffHalf(false);
      bootstrap.Modal.getOrCreateInstance($('qkOffModal')).show();
    }
    function submitQkOff() {
      const wks = [...qkOffWks], text = $('qko_text').value.trim(), date = $('qko_date').value;
      if (!wks.length) return alert('กรุณาเลือกคนงานอย่างน้อย 1 คน');
      if (!text) return alert('กรุณาพิมพ์งานที่ทำ');
      if (!checkDate(date)) return;
      const fullText = qkOffHalf && !/เลิกเที่ยง|ครึ่งวัน/.test(text) ? `${text} · เลิกเที่ยง` : text;
      call('chatApply', [[{ fn: 'note', id: 'N' + Date.now(), p: { text: fullText, amount: 0, shop: '', date, photo_ids: [], workers: wks.join(' + '), cat: 'งานนอกไร่' } }], 'qkn' + Date.now()], d => {
        hideModal('qkOffModal'); init(d);
        planToast(`👷 บันทึกวันทำงานนอกไร่ (${wks.join(' + ')}) แล้ว`);
      }, $('btnQkOffSave'));
    }

    let chatRuleCat = 'all', chatRuleOpenSet = false, chatRuleOpenModal = false;
    const CHAT_RULE_CATS = ['ทั่วไป', 'แปลง', 'รถ-คนงาน', 'งานไร่', 'นอกไร่'];
    function buildChatRulesHtml(list) {
      const catOf = r => r.category || 'ทั่วไป';
      const tabs = [{ k: 'all', lb: 'ทั้งหมด', n: list.length }, ...CHAT_RULE_CATS.map(k => ({ k, lb: k, n: list.filter(r => catOf(r) === k).length }))];
      const activeCat = tabs.some(t => t.k === chatRuleCat && t.n > 0) ? chatRuleCat : 'all';
      const tabBar = `<div class="seg-bar cr-seg" role="tablist">${tabs.map(t => `<button type="button" role="tab" aria-selected="${activeCat === t.k}" class="seg-btn${activeCat === t.k ? ' active' : ''}"${t.n === 0 ? ' disabled' : ''} onclick="chatRuleCat='${t.k}';renderChatRulesList()">${esc(t.lb)} <span class="seg-cnt tabular">${t.n}</span></button>`).join('')}</div>`;
      const shown = activeCat === 'all' ? list : list.filter(r => catOf(r) === activeCat);
      const rows = shown.map(r => `<div class="d-flex align-items-start gap-2 py-2" style="border-top:1px solid #EEF2EE">
        <div class="flex-fill" style="min-width:0">
          <div style="font-size:14.5px;font-weight:700;color:#16241B"><span class="badge bg-light text-success border me-1" style="font-size:13px">${esc(catOf(r))}</span>${esc(r.phrase)}</div>
          <div style="font-size:13.5px;color:#4B524E;word-break:break-word">→ ${esc(r.meaning)}</div>
        </div>
        <button type="button" class="btn btn-sm btn-outline-secondary" style="min-height:44px;min-width:44px;font-size:13.5px" onclick="openChatRuleModal('${qa(r.rule_id)}')">แก้</button>
        <button type="button" class="btn btn-sm btn-outline-danger" style="min-height:44px;min-width:44px;font-size:13.5px" onclick="delChatRule('${qa(r.rule_id)}')">ลบ</button>
      </div>`).join('');
      return tabBar + rows;
    }
    function renderChatRulesList() {
      const list = gData.chatRules || [];
      const html = list.length ? buildChatRulesHtml(list) : '';
      const togHtml = (open, varName) => `<button type="button" class="rg-tog" aria-expanded="${open}" onclick="${varName}=!${varName};renderChatRulesList()"><span>🧠 กติกาที่สอนไว้ (${list.length} ข้อ)</span><span class="rg-tog-s">${open ? '▾ ย่อ' : '▸ แตะดู'}</span></button>${open ? `<div class="mt-2">${html}</div>` : ''}`;
      const box = $('list_chat_rules');
      if (box) box.innerHTML = list.length ? togHtml(chatRuleOpenSet, 'chatRuleOpenSet') : '<div class="small text-muted" style="font-size:13.5px">ยังไม่มีคำที่สอนไว้ (กด "+ สอนคำใหม่" หรือปุ่ม "🧠 สอนคำ" ในแชต)</div>';
      const mbox = $('cr_rules_list');
      if (mbox) {
        mbox.innerHTML = list.length ? togHtml(chatRuleOpenModal, 'chatRuleOpenModal') : '<div class="fw-bold mb-2" style="font-size:14px;color:#16241B">คำที่สอนไว้แล้ว</div><div class="small text-muted" style="font-size:13.5px">ยังไม่มีคำที่สอนไว้</div>';
      }
    }
    function openChatRuleFromMsg(mi) {
      const pre = (chat.msgs.slice(0, mi).reverse().find(x => x.me) || {}).t || '';
      openChatRuleModal('', pre);
    }
    function openChatRuleModal(id, prePhrase) {
      const r = id ? (gData.chatRules || []).find(x => x.rule_id === id) : null;
      $('cr_id').value = r ? r.rule_id : '';
      $('cr_title').innerText = r ? '🧠 แก้คำที่สอนไว้' : '🧠 สอนคำ / กติกาของไร่';
      $('cr_phrase').value = r ? (r.phrase || '') : String(prePhrase || '').trim();
      $('cr_meaning').value = r ? (r.meaning || '') : '';
      $('cr_cat').value = r ? (r.category || 'ทั่วไป') : 'ทั่วไป';
      chatRuleOpenModal = false;
      renderChatRulesList();
      showM('chatRuleModal');
      const mb = $('chatRuleModal')?.querySelector('.modal-body');
      if (mb) mb.scrollTop = 0;
    }
    function saveChatRuleUI() {
      const phrase = $('cr_phrase').value.trim(), meaning = $('cr_meaning').value.trim(), category = $('cr_cat').value || 'ทั่วไป', rule_id = $('cr_id').value.trim();
      if (!phrase || !meaning) return alert('กรุณากรอกคำ/วลี และความหมายให้ครบ');
      const btn = $('cr_save'); btn.disabled = true;
      callApi('saveChatRule', [{ rule_id, phrase, meaning, category }])
        .then(d => { init(d); renderChatRulesList(); hideModal('chatRuleModal'); planToast('✅ บันทึกกติกาแล้ว'); })
        .catch(e => alert('❌ บันทึกไม่ได้: ' + e.message))
        .finally(() => { btn.disabled = false; });
    }
    function delChatRule(id) {
      if (!confirm('ลบคำที่สอนไว้นี้?')) return;
      callApi('deleteChatRule', [id]).then(d => { init(d); renderChatRulesList(); planToast('🗑️ ลบกติกาแล้ว'); }).catch(e => alert('❌ ลบไม่ได้: ' + e.message));
    }

    // ================= แชตจดงาน (5 พ.ย. 69): พิมพ์เล่า → สรุปให้ตรวจ → กดบันทึก =================
    // GAS chatParse (Gemini) แยกรายการ ยังไม่บันทึก · chatApply(ops) ลงชีตครั้งเดียว · ประวัติแชตจำใน localStorage raioy_chat
    const CHAT_STORE = 'raioy_chat';
    let logMode = 'pick', chatBusy = false;
    let chat = (() => { try { const c = JSON.parse(lsGet(CHAT_STORE) || 'null'); return c && Array.isArray(c.msgs) ? c : { msgs: [] }; } catch (e) { return { msgs: [] }; } })();
    chat.msgs.forEach(m => { if (m.saving) m.saving = false; }); // รีวิวก้อน 9: เปิดแอปใหม่ = ไม่มีคำขอค้าง ปุ่มบันทึกต้องกดได้ (rid เดิมยังกันลงซ้ำ)
    // AI เคยจับ "ซ่อมลำโพง 2420 บาท" เป็น Kubota B2420 (16 พ.ย. 69): รถที่ AI เลือก ต้องมีชื่อ/ยี่ห้อ/ชนิดในข้อความ · ไม่มีเลย แต่มีแค่ตัวเลขรุ่นปนในข้อความ = ทิ้งรายการนั้น
    const AS_WORDS = { Tractor: /รถไถ|แทรกเตอร์|ไถ/, Truck: /รถ|สิบล้อ|หกล้อ|กระบะ|พ่วง|ดั๊ม|ดัมพ์/, Pump: /พญานาค|ปั๊ม|ปั้ม|เครื่องสูบ/, Car: /รถ/ };
    const AS_BRAND = { kubota: /คูโบ|kubota/i, 'new holland': /นิวฮอล|ฮอลแลนด์|new holland/i, 'john deere': /จอห์น|deere/i, yanmar: /ยันม่าร์|yanmar/i, isuzu: /อีซูซุ|isuzu/i, hino: /ฮีโน่|hino/i,
      // ชื่อรถที่ผู้ใช้พิมพ์เป็นไทย (23 พ.ย. 69 "ไปเอาแจสกลับแล้ว" โดนตัดทิ้งว่าไม่ได้พูดถึง Jazz)
      jazz: /แจ[๊็]?[สซ]|jazz/i, dragon: /ดรา[ก็]?[กอ]?อน|ดราก้อน|dragon/i, honda: /ฮอนด้า|honda/i, toyota: /โตโยต้า|toyota/i, vigo: /วีโก้|vigo/i, revo: /รีโว่|revo/i, 'd-max': /ดีแม็?กซ์|d-?max/i, ford: /ฟอร์ด|ford/i, fortuner: /ฟอร์จ[ูุ]นเนอร์|ฟอจูนเนอร์|fortuner/i, camry: /แคมรี่|camry/i, yaris: /ยาริส|yaris/i, altis: /อัลติส|altis/i, everest: /เอเวอเรสต์|everest/i, ranger: /แรนเจอร์|ranger/i, pajero: /ปาเจโร่|pajero/i, triton: /ไทรทัน|triton/i, navara: /นาวาร่า|navara/i, civic: /ซีวิค|civic/i, city: /ซิตี้|\bcity\b/i, mitsubishi: /มิตซู|mitsubishi/i, nissan: /นิสสัน|nissan/i, mazda: /มาสด้า|mazda/i };
    // 19 พ.ย. 69: "รถหกล้อ…อีแอ๋ว" + รูปป้ายภาษี → AI ใส่ "เพิ่มสิบล้อ" (Truck = หมวดสิบล้อ ทั้งคันที่ใช้ในไร่และขนหิน · หกล้อ/กระบะ = Car รถใช้ในไร่) ซ้ำกับรายการต่อทะเบียนที่เพิ่มรถใหม่ให้อยู่แล้ว
    function chAddGuard(items, txt) {
      // ปิดเตือนบำรุงรถได้เฉพาะเรื่องเดียวกับที่จด (AI เคยปิด "กรองโซล่า" ตอนจดเปลี่ยนน้ำมันเครื่อง)
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i]; if (it.type !== 'rem_done') continue;
        const r = (gData.reminders || []).find(x => x.rem_id === it.id), va = r && chNoteVeh(r.text); if (!va) continue;
        const key = String(r.text).replace(new RegExp(va.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '').replace(/เปลี่ยน|ถ่าย|เช็ค/g, '').trim();
        if (key && !items.some(x => x.type === 'asset_note' && String(x.detail || '').includes(key)) && !String(txt || '').includes(key)) items.splice(i, 1);
      }
      const t = String(txt || ''), six = /หกล้อ|6\s*ล้อ|กระบะ|ปิกอัพ|ปิคอัพ/.test(t) && !/สิบล้อ|10\s*ล้อ/.test(t);
      for (let i = items.length - 1; i >= 0; i--) { const it = items[i]; if (!it || it.type !== 'add' || !['Truck', 'Car', 'Home', 'Moto', 'Tractor'].includes(it.category)) continue;
        if (items.some(o => o && o.type === 'asset_reg' && String(o.asset || '').trim() === String(it.name || '').trim())) { items.splice(i, 1); continue; } // ต่อทะเบียนเพิ่มรถใหม่ให้เอง (เลือกรถส่วนตัว/รถใช้ในไร่)
        if (it.category === 'Truck' && six) it.category = 'Car';
      }
      const moto = /มอไซ|มอเตอร์ไซ|มอ'ไซ|จักรยานยนต์|เวฟ|คลิก|สกู๊ตเตอร์/.test(t);
      if (moto) { items.forEach(o => { if (o && o.type === 'add' && ['Home', 'Car', 'Truck'].includes(o.category)) o.category = 'Moto'; if (o && o.type === 'asset_reg' && o.new_cat !== 'Car') { o.new_cat = 'Moto'; if (o.newCat) o.newCat = 'Moto'; } }); return; }
      items.forEach(o => { if (o && o.type === 'asset_reg' && six && o.new_cat !== 'Home') { o.new_cat = 'Car'; if (o.newCat) o.newCat = 'Car'; } });
    }
    function chAssetGuard(items, txt, r, hasPic) {
      const t = String(txt || '');
      // AI ส่ง asset_note + asset_status รถคันเดียวกัน = ลงประวัติ 2 แถว → รวมสถานะเข้า asset_note แล้วทิ้ง asset_status (23 พ.ย. 69)
      for (let i = items.length - 1; i >= 0; i--) { const st = items[i]; if (!st || st.type !== 'asset_status') continue;
        const nt = items.find(o => o && o.type === 'asset_note' && String(o.asset || '').trim() === String(st.asset || '').trim());
        if (nt) { if (!nt.state) nt.state = st.state; if (!nt.shop && st.shop) nt.shop = st.shop; items.splice(i, 1); } }
      // 24 พ.ย. 69 "Fortuner วันนี้ถ่ายน้ำมันเครื่อง" + รูป → AI ลง Ford สีส้ม แล้วจะเปลี่ยนทะเบียน Ford เป็นของ Fortuner: มีรูปก็ห้ามข้ามชื่อรถที่ผู้ใช้พิมพ์
      // ข้อความเอ่ยยี่ห้อ/รุ่น แต่รถที่ AI เลือกไม่ตรง → ย้ายไปคันที่ตรง (มีคันเดียว) · ไม่มีในแอป = ทิ้งพร้อมบอก
      const named = Object.keys(AS_BRAND).filter(b => AS_BRAND[b].test(t));
      if (named.length) for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i]; if (!['asset_note', 'asset_status', 'asset_reg', 'asset_todo'].includes(it.type) || !it.asset) continue;
        const nm = String((chAsset(it.asset) || { name: it.asset }).name), low = nm.toLowerCase(), sh = eqS(nm);
        if (named.some(b => low.includes(b)) || t.includes(nm) || (sh && sh.length > 2 && t.toLowerCase().includes(sh.toLowerCase()))) continue;
        const alt = (gData.assets || []).filter(a => a.category !== 'Worker' && named.some(b => String(a.name).toLowerCase().includes(b)));
        if (alt.length === 1) { it.asset = alt[0].name; continue; }
        items.splice(i, 1); const w = `(ไม่ได้จดเข้า ${sh || nm} — ข้อความพูดถึง ${named.join('/')} ซึ่ง${alt.length ? 'มีหลายคัน พิมพ์ชื่อเต็ม' : 'ยังไม่มีในแอป · พิมพ์ "เพิ่มรถส่วนตัว ' + named[0] + '" ก่อน แล้วส่งใหม่'})`;
        if (!String(r.reply || '').includes(w)) r.reply = (r.reply ? r.reply + '\n' : '') + w;
      }
      // เตือน/นัดที่ AI ใส่ชื่อรถคันอื่นในข้อความ (24 พ.ย. 69 "เปลี่ยนถ่ายน้ำมันเครื่อง Ford สีส้ม" ทั้งที่คุยเรื่อง Fortuner) → เปลี่ยนเป็นคันที่ผู้ใช้เอ่ย
      if (named.length) {
        const mine = (gData.assets || []).filter(a => a.category !== 'Worker' && named.some(b => String(a.name).toLowerCase().includes(b))).map(a => a.name)
          .concat(items.filter(o => o && (o.type === 'add' || o.type === 'asset_reg')).map(o => String(o.name || o.asset || '')).filter(n => named.some(b => n.toLowerCase().includes(b))));
        const to = [...new Set(mine)];
        if (to.length === 1) items.forEach(o => { if (!o || o.type !== 'reminder' || !o.text) return;
          (gData.assets || []).forEach(a => { if (a.category === 'Worker' || a.name === to[0] || named.some(b => String(a.name).toLowerCase().includes(b))) return;
            if (String(o.text).includes(a.name)) o.text = String(o.text).split(a.name).join(to[0]); }); });
      }
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i]; if (!['asset_note', 'asset_status', 'asset_reg', 'asset_todo'].includes(it.type) || !it.asset) continue;
        const a = chAsset(it.asset) || { name: it.asset }, nm = String(a.name), sh = eqS(nm);
        const said = t.includes(nm) || (sh && t.toLowerCase().includes(sh.toLowerCase())) || Object.keys(AS_BRAND).some(b => nm.toLowerCase().includes(b) && AS_BRAND[b].test(t)) || (AS_WORDS[a.category] || /^$/).test(t);
        const digits = (sh.match(/\d{3,}/) || [])[0];
        if (!said && (!hasPic || (digits && t.includes(digits)))) { items.splice(i, 1); const w = `(ไม่ได้จดเข้า ${sh || nm} — ข้อความไม่ได้พูดถึงรถคันนี้ ถ้าเป็นเรื่องนอกไร่ไม่ต้องจด)`; if (!String(r.reply || '').includes(w)) r.reply = (r.reply ? r.reply + '\n' : '') + w; }
      }
    }
    const leadTxt = n => n % 30 === 0 ? `${n / 30} เดือน` : n % 7 === 0 ? `${n / 7} สัปดาห์` : `${n} วัน`;
    const CH_ICON = { 'ขึ้นน้ำ': '💧', 'ฉีดยา': '🧪', 'ใส่ปุ๋ย': '🌱', 'รถไถเตรียมดิน/บำรุง': '🚜', 'ตัดอ้อย': '🌾', 'ฝนตก': '🌧️' };
    const CH_CAT = { Worker: 'คนงาน', Tractor: 'รถไถ', Truck: 'สิบล้อ', Pump: 'พญานาค', Car: 'รถอื่นในไร่', Home: 'รถส่วนตัว', Moto: 'มอเตอร์ไซค์' };
    const REG_CATS = ['Truck', 'Tractor', 'Car', 'Home', 'Moto']; // Moto = มอเตอร์ไซค์ที่บ้าน (19 พ.ย. 69) จดภาษีเหมือนรถส่วนตัว ไม่ปนงานไร่
    function chatSave() {
      chat.msgs = chat.msgs.slice(-30);
      let keep = 4; // รูปย่อเก็บเฉพาะ 4 ข้อความล่าสุด (กัน localStorage เต็ม)
      for (let i = chat.msgs.length - 1; i >= 0; i--) { const m = chat.msgs[i]; if (!m.th) continue; if (keep-- <= 0) delete m.th; }
      lsSet(CHAT_STORE, JSON.stringify(chat));
    }
    function setLogMode(m) { logMode = m; lsSet('raioy_logmode', m); logModeApply(); if (m === 'pick' && $('app')) $('app').scrollTop = 0; }
    function logModeApply() {
      document.querySelectorAll('#logSeg button').forEach(b => b.classList.toggle('on', b.dataset.m === logMode));
      $('pickWrap').style.display = logMode === 'pick' ? 'block' : 'none';
      $('chatPane').style.display = logMode === 'chat' ? 'block' : 'none';
      if (curTab === 'log') document.querySelector('.sec-hd').style.display = logMode === 'chat' ? 'none' : '';
      document.body.classList.toggle('logChat', curTab === 'log' && logMode === 'chat');
      if (logMode === 'chat') chatRender(true); // เปิดแท็บ/สลับโหมดแล้วเลื่อนไปข้อความล่าสุด
    }
    const chPlot = id => (gData.plots || []).find(p => p.plot_id === id);
    const chOg = pid => (gData.activities || []).find(a => a.plot_id === pid && (a.remark || '').includes('[⏳กำลังทำ]'));
    // รายการที่ "ยกเลิก" จะลบ: ongoing = งานที่กำลังทำทั้งหมดของแปลง · last = งานล่าสุดของแปลง (ไม่นับฝนตก)
    const chCancelWatch = (pid, reason) => (gData.watches || []).filter(w => w.plot_id === pid && (!reason || w.reason === reason));
    // it (ไม่บังคับ) = {group, detail, date} จากแชต → เลือกเฉพาะงานที่ตรง (15 พ.ย. 69: "ยกเลิกฉีดรอบไร่กระถินแดงวันนี้" เคยไม่เจอเพราะ AI ใส่ ongoing)
    const chCancelLogs = (pid, which, it) => which === 'last'
      ? (gData.activities || []).filter(a => a.plot_id === pid && a.activity_group !== 'ฝนตก' && (!it || ((!it.group || a.activity_group === it.group)
          && (!it.detail || String(a.activity_detail || '').includes(it.detail)) && (!it.date || beToISO(String(a.timestamp || '').split(' ')[0]) === it.date)))).slice(0, 1)
      : (gData.activities || []).filter(a => a.plot_id === pid && (a.remark || '').includes('[⏳กำลังทำ]'));
    // ขั้นตอน 📋 แบบย่อให้แชต: ชื่อ + ช่วงวัน และงานถึงคิว/ทำแล้วรายแปลง (คำนวณในเครื่อง ไม่อ่านชีตใหม่)
    function chatFlow() {
      try {
        const win = s => s.sq ? 'เตรียมดินทำต่อกันตามลำดับ ไม่ผูกวัน' : s.af ? `ทำต่อจากขั้น ${s.af} อีก ${(s.ad || [0, 7]).join('–')} วัน` : s.k === 'note' ? 'ข้อควรจำ' : s.f === s.t ? `วันที่ ${s.f}` : `วันที่ ${s.f} ถึง ${s.t}`;
        const kd = s => s.k === 'repeat' ? ` · ทำซ้ำได้ ${s.max} ครั้ง ซ้ำเมื่อ${s.cond || 'จำเป็น'}` : s.k === 'branch' && s.b ? ` · กิ่ง: ถ้า${s.b.c} → ${s.b.n} ภายใน ${s.b.w} วัน`
          : s.k === 'ask' ? ` · ถามรายแปลง: ${s.q} (${s.o.map(o => o.l + ' → ' + (FL_GO[o.go] || o.go)).join(', ')})` : '';
        const steps = {}; ['อ้อยใหม่', 'อ้อยตอ'].forEach(k => {
          const all = flGet(k);
          steps[k] = all.map(s => { const q = s.w && all.find(x => x.id === s.w.a), o = q && q.o.find(x => x.v === s.w.v);
            return `${s.n} (${win(s)}${kd(s)}${o ? ` · เฉพาะแปลงที่ตอบ "${o.l}"` : ''}${s.tool ? ' · ' + s.tool : ''}${s.note ? ' · ' + s.note : ''})`; });
        });
        const plots = {};
        gData.plots.forEach(p => {
          const i = flInfo(p); if (!i) return;
          const c = flCtx(p); if (!c) return;
          const R = c.steps.filter(s => s.k !== 'note').map(s => ({ s, r: flStat(s, p) })), ph = flPhaseOf(p);
          plots[p.plot_id] = { type: i.pre ? 'รื้อตอแล้ว กำลังเตรียมดินปลูกใหม่ (ยังไม่ปลูก)' : i.type, from: i.pre ? null : i.start, phase: ph && ph.t, due: flDue(p).map(x => x.n), ask: flAsks(p).map(x => x.n),
            done: R.filter(x => x.r.st === 'done').map(x => x.s.n + ' ' + x.r.txt.replace('✓ ', '')), skip: R.filter(x => x.r.st === 'skip').map(x => x.s.n),
            ans: R.filter(x => x.s.k === 'ask' && x.r.a).map(x => `${x.s.q}: ${(x.s.o.find(o => o.v === x.r.a.v) || {}).l || x.r.a.v}`),
            next: R.filter(x => x.r.st === 'wait').slice(0, 2).map(x => x.s.n + ' ' + x.r.txt) };
        });
        return { note: 'วันที่นับจากวันปลูก (อ้อยใหม่) หรือวันตัด (อ้อยตอ) ติดลบ = ก่อนปลูก · ask = คำถามรายแปลงที่รอผู้ใช้ตอบในหน้าแรก', steps, plots };
      } catch (e) { return null; }
    }
    // การ์ดที่ยังไม่บันทึกของวันก่อน ไม่ใช่ "ฉบับที่กำลังแก้" (29 พ.ย. 69: 27 พ.ย. พิมพ์ "เมื่อวาน…ขวาใน เสร็จ" แชตเอาไปแก้การ์ดค้างของ 26 → ได้นัด/รอทำเก่าติดมา)
    const chLive = m => (m.day || '') === todayISO();
    function chatCtx() {
      const O = gData.options || {};
      const last = chat.msgs.slice().reverse().find(m => m.ai && m.state === 'draft' && chLive(m));
      return {
        today: todayISO(),
        plots: (gData.plots || []).map(p => { const og = chOg(p.plot_id); return { id: p.plot_id, name: p.plot_name, loc: plotLoc(p.plot_name), type: p.cane_type, rai: p.area_rai, plant: p.plant_date, water: p.last_water_date || '', tags: p.tags || '', ongoing: og ? og.activity_group + ' · ' + og.activity_detail + ' · เริ่ม ' + String(og.timestamp).split(' ')[0] + ' · คน ' + (og.operator || '-') : '', watch: (gData.watches || []).filter(w => w.plot_id === p.plot_id).map(w => w.reason + (w.note ? ' (' + w.note + ')' : '')).join(', '), last: (l => l ? l.activity_group + ' · ' + l.activity_detail + ' · ' + l.timestamp : '')(chCancelLogs(p.plot_id, 'last')[0]) }; }),
        workers: O.Worker || [], tractors: O.Tractor || [], trucks: O.Truck || [], pumps: O.Pump || [],
        chems: (gData.inventory || []).filter(i => i.category === 'Chemical').map(i => ({ name: i.name, unit: i.unit, pack: (num(i.pack_size) > 1 ? i.pack_size + ' ' + i.unit + '/' + (i.pack_name || '') : ''), stock_packs: Math.round(num(i.stock) / (num(i.pack_size) || 1) * 10) / 10, per_tank: num(i.per_tank) || 0, note: String(i.note || '').slice(0, 80) })),
        vehicles: (gData.assets || []).filter(a => a.category && a.category !== 'Worker').map(a => ({ name: a.name, cat: a.category, status: a.status && !/ปกติ|พร้อมใช้/.test(a.status) ? a.status : undefined, plate: a.plate || '', trailer: a.trailer_plate || '', reg: beToISO(a.reg_expire), regTrailer: beToISO(a.trailer_reg_expire), km: vehKm(a) || undefined })),
        flow: chatFlow(),
        fuel: fuelTeams().map(t => fuelBal(t)).filter(Boolean).map(b => ({ team: b.team.join(' + '), text: fuelLine(b), per_day_l: r1(b.perDay), warn: b.st })),
        soil_checks: (gData.soilChecks || []).slice(-10).map(c => ({ date: beToISO(c.date), area: c.area, state: c.state, model_pct: c.model_pct, note: c.note || undefined })),
        areas: (() => { const A = {}; (gData.plots || []).forEach(p => { const l = plotLoc(p.plot_name); (A[l] = A[l] || []).push(p.plot_name); }); Object.keys(A).forEach(l => { A[l] = `${A[l].length} แปลง: ${A[l].join(', ')}`; }); return A; })(),
        recent: (() => { const d5 = isoAdd(todayISO(), -5), pn = id => ((gData.plots || []).find(p => p.plot_id === id) || {}).plot_name || id; return (gData.activities || []).filter(a => a.activity_group !== 'ฝนตก' && beToISO(a.timestamp) >= d5).slice(0, 25).map(a => ({ date: beToISO(a.timestamp), plot: pn(a.plot_id), job: a.activity_group + ' · ' + a.activity_detail, qty: a.quantity !== '-' ? a.quantity : undefined, workers: a.operator || undefined, equipment: a.equipment && a.equipment !== '-' ? a.equipment : undefined })); })(), // งาน 5 วันหลัง: ไล่ฉีด/ทำต่อเนื่องในพื้นที่เดียวกัน (25 พ.ย. 69)
        advances: advOpenList().map(a => ({ to: a.to, asset: a.asset || undefined, job: a.job || undefined, amount: num(a.amount), date: beToISO(a.date) })), // เบิกที่ยังไม่หัก — กันลงซ้ำ
        reminders: (gData.reminders || []).map(r => ({ id: r.rem_id, text: r.text, date: beToISO(r.date), repeat: r.repeat || undefined, on_pickup: r.on_event ? r.on_event.replace(/^รับรถ:/, '') : undefined, due_km: num(r.due_km) || undefined })),
        guards: (gData.guards || []).slice(-12).map(g => { const st = guardStat(g); return { area: g.area, plots: guardPlots(g), workers: g.workers, start: st.s, part: g.start_part, end: st.open ? '' : st.e, nights: st.nights, days: st.days, open: st.open }; }),
        rules: (gData.chatRules || []).map(r => ({ phrase: r.phrase, meaning: r.meaning, category: r.category || 'ทั่วไป' })),
        draft: last ? last.items.map(it => { const c = { ...it }; delete c.areas; delete c.sel; delete c.photo_ids; delete c.known; delete c.exists; return c; }) : null,
        history: chat.msgs.slice(-8).map(m => ({ me: !!m.me, t: m.t || '' }))
      };
    }

    // ---- รูปหน้างานในแชต (รอบ 2): 📷 → ย่อ 1600 → chatParse ส่งให้ Gemini อ่านด้วย ----
    let chatPics = []; // {b64, th} ที่เลือกไว้ รอส่ง
    function chatCam() {
      if (chatBusy) return;
      if (chatPics.length >= 4) return alert('ส่งได้ครั้งละ 4 รูป');
      const f = $('chatFile'); f.value = ''; f.click();
    }
    function chatPick(inp) {
      const files = [...(inp.files || [])].slice(0, 4 - chatPics.length); if (!files.length) return;
      Promise.all(files.map(f => Promise.all([shrinkImage(f), rockThumb(f)]).then(([b64, th]) => ({ b64, th }))))
        .then(a => { chatPics = chatPics.concat(a); chatPvRender(); })
        .catch(e => alert('❌ ' + e.message));
    }
    function chatPvRender() {
      $('chatPv').innerHTML = (chatDate ? `<button type="button" class="ch-dt" aria-label="เลิกใช้วันที่นี้" onclick="chatDate='';chatPvRender()">ลงวันที่ ${+chatDate.slice(8)} ${TH_MON[+chatDate.slice(5, 7) - 1]}${/^[ก-๙]+$/.test(calLbl(chatDate)) ? ` (${calLbl(chatDate)})` : ''} ✕</button>` : '') + chatPics.map((p, i) => `<div class="pv"><img src="data:image/jpeg;base64,${p.th}" alt="รูปที่ ${i + 1}"><button type="button" aria-label="เอารูปออก" onclick="chatPicDrop(${i})">✕</button></div>`).join('');
      $('chatList').style.paddingBottom = chatPics.length ? '150px' : chatDate ? '110px' : '';
    }
    function chatPicDrop(i) { chatPics.splice(i, 1); chatPvRender(); }
    function chatOpenBill(mi, i, btn) {
      const m = chat.msgs[mi], it = m.items[i];
      const go = b => call('chatBillRead', [it.photo_ids], d => billOpenFrom(d, d.pages_b64 || [], null), b, '🤖 AI กำลังอ่านใบเสร็จ รอสักครู่...');
      // ยังไม่ได้บันทึกรายการอื่น (เช่น ยาใหม่) → บันทึกก่อน เพื่อให้ตัวอ่านบิลเห็นยาใหม่ในสต็อก แล้วค่อยอ่านบิล
      if (m.state === 'draft' && m.items.some(x => x.type !== 'bill')) return chatCommit(mi, () => go(null));
      go(btn);
    }
    const thImgs = th => (th || []).length ? `<div class="ch-th">${th.map(t => `<img src="data:image/jpeg;base64,${t}" alt="รูปหน้างาน">`).join('')}</div>` : '';

    // ดูรูปเต็มที่เก็บใน Drive (โหลดตอนแตะ ไม่ฝังในข้อมูลหลัก)
    const photoCache = {}, photoThumbCache = {};
    let phZoom = 1, phCurIds = [], phCurOpts = null;
    function phSetZoom(z) {
      phZoom = Math.max(1, Math.min(4, Math.round(z * 10) / 10));
      const lbl = $('phZoomLbl'); if (lbl) lbl.textContent = Math.round(phZoom * 100) + '%';
      document.querySelectorAll('#phBody .ph-stage img').forEach(img => { img.style.width = Math.round(phZoom * 100) + '%'; });
    }
    function phMoveCat(logId) {
      const sel = $('phCatSel'); if (!sel) return;
      const newCat = sel.value;
      const l = (gData.assetLogs || []).find(x => x.log_id === logId); if (!l) return;
      const clean = String(l.detail || '').replace(/\[หมวด:[^\]]+\]\s*/g, '').trim();
      const nextDetail = '[หมวด:' + newCat + '] ' + (clean || newCat);
      call('editAssetLog', [logId, nextDetail, ''], d => {
        vehAlbumCat = newCat;
        init(d);
        hideModal('photoModal');
        if ($('assetHistModal') && $('assetHistModal').classList.contains('show')) vehRender();
      }, null, '⏳ กำลังย้ายหมวด...');
    }
    function phDeleteLog(logId) {
      if (!confirm('ลบรูป/รายการนี้? รูปที่ไม่มีรายการอื่นใช้จะถูกลบด้วย')) return;
      call('deleteAssetLog', [logId], d => {
        init(d);
        hideModal('photoModal');
        if ($('assetHistModal') && $('assetHistModal').classList.contains('show')) vehRender();
      }, null, '⏳ กำลังลบ...');
    }
    function viewPhotos(title, ids, opts) {
      ids = String(ids || '').split(',').map(x => x.trim()).filter(Boolean); if (!ids.length) return;
      phZoom = 1; phCurIds = ids; phCurOpts = opts || null;
      $('phTitle').innerText = '📷 ' + title;
      const draw = () => {
        const zoomBar = `<div class="ph-bar"><button type="button" class="ph-btn" aria-label="ซูมออก" onclick="phSetZoom(phZoom-0.5)">−</button><button type="button" class="ph-btn" aria-label="ระดับซูม แตะเพื่อกลับ 100%" onclick="phSetZoom(1)"><span id="phZoomLbl">${Math.round(phZoom * 100)}%</span></button><button type="button" class="ph-btn" aria-label="ซูมเข้า" onclick="phSetZoom(phZoom+0.5)">+</button>${phCurOpts && phCurOpts.logId ? `<button type="button" class="ph-btn ph-del" onclick="phDeleteLog('${qa(phCurOpts.logId)}')">🗑 ลบ</button>` : ''}</div>`;
        const catBar = phCurOpts && phCurOpts.logId
          ? `<div class="ph-bar"><select id="phCatSel" class="ph-sel" aria-label="เลือกหมวดรูป">${VEH_ALBUM_CATS.map(c => `<option value="${esc(c)}"${c === phCurOpts.cat ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select><button type="button" class="ph-btn" onclick="phMoveCat('${qa(phCurOpts.logId)}')">ย้ายหมวด</button></div>`
          : '';
        const imgs = ids.map(id => {
          const full = photoCache[id], th = photoThumbCache[id];
          if (full) return `<div class="ph-stage mb-2"><img src="data:image/jpeg;base64,${full}" style="width:${Math.round(phZoom * 100)}%" alt="รูปหน้างาน"></div>`;
          if (th) return `<div class="ph-stage mb-2"><img src="data:image/jpeg;base64,${th}" style="width:${Math.round(phZoom * 100)}%" alt="รูปหน้างาน"></div>`;
          if (id in photoCache) return '<div class="text-muted p-3">ไม่พบรูป (อาจถูกลบจาก Drive)</div>';
          return '<div class="text-muted p-3">⏳ กำลังโหลดรูป…</div>';
        }).join('');
        $('phBody').innerHTML = zoomBar + catBar + imgs;
      };
      draw(); const pm = $('photoModal'); if (!$('vhShop')) pm.style.zIndex = ''; bootstrap.Modal.getOrCreateInstance(pm).show();
      setTimeout(() => { const bd = document.querySelectorAll('.modal-backdrop'); if (bd.length) bd[bd.length - 1].style.zIndex = 1070; }, 60); // เปิดซ้อนบนหน้าประวัติรถ ต้องอยู่เหนือหน้านั้น
      const need = ids.filter(id => !(id in photoCache));
      if (need.length) {
        Promise.all(need.map(id => Promise.all([idbGet('ph_full_' + id), !(id in photoThumbCache) ? idbGet('ph_th_' + id) : Promise.resolve(null)]).then(([f, t]) => ({ id, f, t })))).then(res => {
          if (phCurIds !== ids) return;
          const miss = [];
          let hit = false;
          res.forEach(({ id, f, t }) => {
            if (f) { photoCache[id] = f; hit = true; }
            else { if (t) { photoThumbCache[id] = t; hit = true; } miss.push(id); }
          });
          if (hit) draw();
          if (miss.length) {
            callApi('chatPhotos', [miss]).then(r => {
              if (phCurIds !== ids) return;
              miss.forEach(id => {
                const b64 = (r || {})[id] || '';
                photoCache[id] = b64;
                if (b64) idbSet('ph_full_' + id, b64);
              });
              draw();
            }).catch(e => { if (phCurIds === ids && !ids.some(id => photoCache[id] || photoThumbCache[id])) $('phBody').innerHTML = `<div class="text-danger p-3">❌ ${esc(e.message)}</div>`; });
          }
        });
      }
    }

    // ---- ถามจากประวัติงาน (รอบ 2): สรุปทั้งไร่ในเครื่อง ส่งไปใน ctx.stats (ไม่ส่งทุกแถว) ----
    const CH_ASK_RE = /[?？]|ไหม|หรือเปล่า|หรือยัง|กี่|เท่าไร|เท่าไหร่|อะไร|ยังไง|อย่างไร|ทำไม|เมื่อไร|เมื่อไหร่|ที่ไหน|ใคร|ที่ผ่านมา|ทั้งหมด|รวม|เฉลี่ย|เปรียบเทียบ|ต่างกัน|สรุป|ประวัติ|สถิติ|ผลผลิต|ตันต่อไร่|ตัน\/ไร่/;
    const looksAsk = t => CH_ASK_RE.test(String(t || ''));
    function chatStats() {
      const ymOf = ts => { const s = String(ts || ''); if (/^\d{4}-\d{2}/.test(s)) return s.slice(0, 7); const iso = beToISO(s); return iso ? iso.slice(0, 7) : ''; };
      const r1 = n => Math.round(n * 10) / 10, r2 = n => Math.round(n * 100) / 100;
      const plots = gData.plots || [], byId = {}; plots.forEach(p => byId[p.plot_id] = p);
      const typeOf = p => p.cane_type === 'อ้อยใหม่' ? 'อ้อยใหม่' : 'อ้อยตอ';
      const acts = (gData.activities || []).map(a => ({ ...a, iso: beToISO(a.timestamp) })).filter(a => a.iso);
      const key = a => (a.activity_group === 'รถไถเตรียมดิน/บำรุง' || a.activity_group === 'ใส่ปุ๋ย') && a.activity_detail && a.activity_detail !== '-' ? a.activity_group + ' · ' + a.activity_detail : a.activity_group;

      // งานตามชนิดอ้อย × ชนิดงาน × เดือน (นับ แปลง-วัน ไม่ซ้ำ)
      const seen = new Set(), byType = {}, perPlot = {};
      plots.forEach(p => { const t = typeOf(p), T = byType[t] = byType[t] || { plots: 0, rai: 0, groups: {} }; T.plots++; T.rai += num(p.area_rai); });
      acts.forEach(a => {
        const p = byId[a.plot_id]; if (!p) return;
        const k = key(a), sk = a.plot_id + '|' + a.iso + '|' + k; if (seen.has(sk)) return; seen.add(sk);
        const T = byType[typeOf(p)], g = T.groups[k] = T.groups[k] || { plotDays: 0, months: {} };
        g.plotDays++; const ym = a.iso.slice(0, 7); g.months[ym] = (g.months[ym] || 0) + 1;
        const pp = perPlot[p.plot_name] = perPlot[p.plot_name] || {}, q = pp[a.activity_group] = pp[a.activity_group] || [0, ''];
        q[0]++; if (a.iso > q[1]) q[1] = a.iso;
      });
      Object.keys(byType).forEach(t => {
        const T = byType[t]; T.rai = r1(T.rai);
        const ds = plots.filter(p => typeOf(p) === t).map(p => beToISO(p.plant_date)).filter(Boolean).sort();
        if (ds.length) T.plantDates = [ds[0], ds[ds.length - 1]];
        const top = Object.entries(T.groups).sort((a, b) => b[1].plotDays - a[1].plotDays).slice(0, 14);
        T.groups = {}; top.forEach(([k, g]) => { g.perPlot = r2(g.plotDays / Math.max(1, T.plots)); T.groups[k] = g; });
      });
      const perPlotTxt = {};
      Object.keys(perPlot).forEach(n => { perPlotTxt[n] = Object.entries(perPlot[n]).map(([g, [c, l]]) => `${g} ${c} (ล่าสุด ${l})`).join(' · '); });

      // งานต่อคน (วันทำงาน ค้างคืน ครึ่งวัน) ตามเดือน — นับแบบเดียวกับ "สรุปงานคนงาน"
      const wk = {}, ourW = new Set((gData.assets || []).filter(a => a.category === 'Worker').map(a => a.name));
      const addDay = (w, iso, rm) => { ((wk[w] = wk[w] || {})[iso] = wk[w][iso] || []).push(rm || ''); };
      acts.forEach(a => {
        if (/^ฝนตก/.test(a.activity_group)) return;
        String(a.operator || '').split(/\s*[+,]\s*/).map(x => x.trim()).filter(x => x && x !== '-' && x !== 'ไม่ระบุ' && x !== 'ธรรมชาติ').forEach(w => addDay(w, a.iso, a.remark));
      });
      (gData.rockLogs || []).filter(l => l.type === 'trip' && ourW.has(l.driver)).forEach(l => { const iso = beToISO(l.timestamp); if (iso) addDay(l.driver, iso, ''); });
      const workers = {};
      Object.keys(wk).forEach(w => {
        const W = workers[w] = { total: { days: 0, nights: 0, half: 0 }, months: {} };
        Object.keys(wk[w]).sort().forEach(iso => {
          const ls = wk[w][iso], ym = iso.slice(0, 7), M = W.months[ym] = W.months[ym] || { days: 0, nights: 0, half: 0 };
          const night = ls.some(r => r.includes('ค้างคืน')) ? 1 : 0, half = ls.every(r => r.includes('เลิกเที่ยง')) ? 1 : 0;
          M.days++; M.nights += night; M.half += half; W.total.days++; W.total.nights += night; W.total.half += half;
        });
      });

      // ค่าใช้จ่าย / รถ / สต็อก / หินคลุก / ฝน
      const cost = { byCategory: {}, byMonth: {}, byAsset: {} };
      (gData.expenses || []).forEach(e => {
        const amt = num(e.amount), c = e.category || 'อื่นๆ', ym = ymOf(e.timestamp);
        cost.byCategory[c] = r1((cost.byCategory[c] || 0) + amt);
        if (ym) cost.byMonth[ym] = r1((cost.byMonth[ym] || 0) + amt);
        if (e.asset && e.asset !== '-') cost.byAsset[e.asset] = r1((cost.byAsset[e.asset] || 0) + amt);
      });
      const assets = {};
      (gData.assetLogs || []).forEach(l => {
        const A = assets[l.asset_name] = assets[l.asset_name] || { n: 0, byEvent: {}, recent: [] };
        const ev = String(l.event_type || '').replace(/^[^A-Za-z0-9ก-๙]+/, ''); A.n++; A.byEvent[ev] = (A.byEvent[ev] || 0) + 1;
        if (A.recent.length < 4) A.recent.push(`${l.timestamp} ${ev} ${String(l.detail || '').slice(0, 60)}`);
      });
      const rock = { points: (gData.rockPoints || []).length, tripsByMonth: {}, tripsByDriver: {} };
      (gData.rockLogs || []).filter(l => l.type === 'trip').forEach(l => {
        const ym = ymOf(l.timestamp), n = num(l.trips) || 1; if (ym) rock.tripsByMonth[ym] = (rock.tripsByMonth[ym] || 0) + n;
        if (l.driver) rock.tripsByDriver[l.driver] = (rock.tripsByDriver[l.driver] || 0) + n;
      });
      const rain = {};
      (gData.rainLog || []).forEach(r => { const ym = ymOf(r.timestamp); if (!ym) return; const L = rain[r.loc] = rain[r.loc] || {}; L[ym] = r1((L[ym] || 0) + num(r.rain_mm)); });

      const isos = acts.map(a => a.iso).sort();
      const s = {
        range: isos.length ? `${isos[0]} ถึง ${isos[isos.length - 1]} (${isos.length} รายการ)` : 'ยังไม่มีบันทึกงาน',
        note: 'นับเป็น "แปลง-วัน" (1 แปลง 1 วัน 1 ชนิดงาน = 1) · งานช่วงวันลงวันละรายการ · ประวัติ ก.พ.–พ.ค. 69 ลงย้อนหลังจากไฟล์จดมือ (วันที่เป็นช่วงลงวันแรกวันเดียว) · มิ.ย.–ต.ค. แทบไม่มีบันทึก (ก่อนเริ่มใช้แอป) เดือนว่างจึงไม่ได้แปลว่าไม่มีงาน · rain = ฝนจากโมเดล RainLog เริ่ม 2 พ.ย. 69 (ย้อนหลัง 30 วัน)',
        today: todayISO(), byType, perPlot: perPlotTxt, workers, cost, assets, rock, rain,
        // ผลผลิตส่งโรงงาน (ชีต Yields) ให้แชตตอบ "อ้อยใหม่กับตอให้ผลต่างกันแค่ไหน" ได้
        yields: (gData.yields || []).map(y => { const r = ylRai(y); return `${y.plot_id} ${y.stage} ${y.season || ''}: ${num(y.tons)} ตัน${r ? ' = ' + (num(y.tons) / r).toFixed(2) + ' ตัน/ไร่' : ''}${num(y.ccs) ? ' CCS ' + num(y.ccs) : ''}`; }),
        stock: (gData.inventory || []).slice(0, 50).map(i => `${i.name}: ${i.stock} ${i.unit || ''}`.trim())
      };
      if (JSON.stringify(s).length > 26000) delete s.perPlot;
      return s;
    }
    // ดินแห้งหรือยัง/รถเข้าได้ไหม (16 พ.ย. 69): สรุปจากตัวคิดน้ำในดิน (soilCalc) รายแปลง ให้แชตตอบด้วยตัวเลขจริง ไม่เดา
    // ===== รถเข้าแปลงได้ไหม (16 พ.ย. 69) — แอปตอบเอง ไม่ผ่าน AI (AI นับแปลงผิด/จำคำตอบเก่า) =====
    // เกณฑ์ตั้งจากผลหน้างาน 16 พ.ย. (หนองทิ้งสุ่ม น้ำในดิน 64% ฝนล่าสุด 7 วัน อ้อยคลุมร่อง = แฉะ เข้าไม่ได้) — ปรับเมื่อมี SoilChecks มากขึ้น
    function plotAgeD(p) { try { const i = flInfo(p); if (i && i.start && !i.pre) return flDd(i.start, todayISO()); } catch (e) {} return calcDays(p.plant_date); }
    function soilVerdict(p, r) {
      const t0 = todayISO(), age = plotAgeD(p), cov = (age || 0) >= 120, wl = r.prone.length > 0, past = r.rows.filter(x => !x.fut);
      const big = [...past].reverse().find(x => x.rain >= 5), dr = big ? dayDiff(big.t, t0) : 99, needD = (cov ? 10 : 5) + (wl ? 3 : 0), lim = cov || wl ? 40 : 50, pct = Math.round(r.pct * 100);
      const ck = (gData.soilChecks || []).filter(c => (String(c.plot_ids || '').split(',').includes(p.plot_id) || c.area === plotLoc(p.plot_name)) && dayDiff(beToISO(c.date), t0) <= 3).pop();
      const rainAfter = ck ? past.some(x => x.t > beToISO(ck.date) && x.rain >= 5) : true;
      const why = [];
      why.push(cov ? `อ้อยคลุมร่องแล้ว (อายุเกิน 4 เดือน) แดดไม่ถึงดิน หน้าดินแห้งช้า ต้องเว้นฝน ${needD} วัน` : age !== null ? `อ้อยยังไม่คลุมร่อง (อายุไม่ถึง 4 เดือน) แห้งเร็วกว่า ต้องเว้นฝน ${needD} วัน` : 'ยังไม่รู้อายุอ้อย');
      if (wl) why.push('น้ำขังง่าย (+3 วัน)'); if (r.sand) why.push('ดินทราย ระบายเร็ว');
      why.push(big ? `ฝน ≥5 มม. ล่าสุด ${dr} วันก่อน (~${r1(big.rain)} มม.)` : 'ไม่มีฝน ≥5 มม. ใน 21 วัน');
      why.push(`น้ำในดิน ~${pct}% (ต้องต่ำกว่า ${lim}%)`);
      let v = r.over3 > 0 || pct >= lim || dr < needD ? 'ยังไม่ควรเข้า' : pct >= lim - 10 ? 'ก้ำกึ่ง ลองเดินดู' : 'น่าจะเข้าได้';
      if (ck && !rainAfter) { v = /เข้าไม่ได้|แฉะ|ขัง/.test(ck.state) ? 'ยังไม่ควรเข้า' : /เข้าได้|แห้ง|หมาด/.test(ck.state) ? 'น่าจะเข้าได้' : v; why.unshift(`หน้างาน ${dShort(beToISO(ck.date))}: ${ck.state}`); }
      return { v, why, age, cov, wait: Math.max(0, needD - dr) };
    }
    // 2 ธ.ค. 69 (รีวิว Gemini): เดิม "รถ…ยัง/ไหม" ทุกประโยค (เช่น ถามเรื่องรถเข้าร้าน/ทะเบียน) โดนตอบเป็นเรื่องดิน → ต้องมี เข้า/ลง/ลุย หลังรถ หรือ ไถ/เข้าแปลง และไม่ใช่เรื่องร้าน/ซ่อม/ทะเบียน
    const SOIL_Q = /(รถ|ไถ).{0,15}(เข้า|ลง|ลุย).{0,20}(แปลง|ไร่|ดิน|ได้|ยัง|ไหม|มั้ย)|ไถ.{0,12}(ได้|ยัง|ไหม|มั้ย)|เข้า(แปลง|ไร่|ไป|ได้).{0,15}(ได้|ยัง|ไหม|มั้ย)|แห้ง(แล้ว)?(หรือ)?(ยัง|ไหม|มั้ย)|แฉะ(ไหม|มั้ย|อยู่ไหม)|ดิน.*(ยัง|ไหม|มั้ย|\?)/;
    const NOT_SOIL = /ร้าน|อู่|ช่าง|ซ่อม|ทะเบียน|ภาษี|ศูนย์|ไมล์|เบิก|โอน|บิล|เช็ค|เช็ก|เปลี่ยนถ่าย|น้ำมันเครื่อง|อะไหล่|เบรก|ยาง|คลัตช์|แอร์|ไดชาร์จ|แบต/;
    const isNeedSoil = t => !NOT_SOIL.test(t) && /แห้ง|เปียก|แฉะ|หมาด|ชื้น|ดิน|เข้าได้|เข้าไม่ได้|เข้าไป.*ได้|รถ.*เข้า|น้ำขัง|ฝน/.test(t);
    const isSoilQ = t => SOIL_Q.test(t) && /ยัง|ไหม|มั้ย|\?|หรือเปล่า|ได้หรือ/.test(t) && !/^(หน้างาน|ดูแล้ว)/.test(t.trim()) && !NOT_SOIL.test(t) && !t.includes(' → '); // คำตอบชิป ("เอารถสับ … ทำวันไหน? → ยังไม่กำหนด") ไม่ใช่คำถามดิน (26 พ.ย. 69)
    function soilAnswer(txt) {
      if (!soilWx) return 'ยังโหลดข้อมูลฝนไม่ได้ ลองถามใหม่อีกครั้งครับ (หรือเดินดูหน้างาน)';
      const P = gData.plots || [], areas = [...new Set(P.map(p => plotLoc(p.plot_name)))];
      let pick = P.filter(p => txt.includes(p.plot_name)); if (!pick.length) { const A = areas.filter(a => txt.includes(a)); pick = P.filter(p => A.includes(plotLoc(p.plot_name))); }
      const all = !pick.length; if (all) pick = P;
      const R = pick.map(p => { let r = null; try { r = soilCalc(p); } catch (e) {} return r ? { p, ...soilVerdict(p, r) } : null; }).filter(Boolean);
      if (!R.length) return 'ยังคำนวณไม่ได้ (แปลงยังไม่มีพิกัด) ครับ';
      const by = {}; R.forEach(x => (by[x.v] = by[x.v] || []).push(x));
      const icon = { 'ยังไม่ควรเข้า': '🔴', 'ก้ำกึ่ง ลองเดินดู': '🟠', 'น่าจะเข้าได้': '🟢' };
      const head = all ? `รถเข้าแปลง ทุกพื้นที่ (${R.length} แปลง)` : `${[...new Set(R.map(x => plotLoc(x.p.plot_name)))].join(', ')} ${R.length} แปลง`;
      let t = head + '\nสรุป: ' + Object.keys(icon).filter(k => by[k]).map(k => `${icon[k]} ${k} ${by[k].length} แปลง`).join(' · ') + '\n';
      const G = {}; R.forEach(x => { const k = x.v + '|' + x.why.join('|'); (G[k] = G[k] || []).push(x); }); // แปลงเหตุผลเดียวกันรวมกลุ่ม
      Object.values(G).forEach(g => { t += `\n${icon[g[0].v]} ${g[0].v} ${g.length} แปลง\n` + g.map(x => `• ${x.p.plot_name} — ${x.p.cane_type || ''} อายุ ${x.age !== null ? ageTxt(x.age) : '?'}`).join('\n') + `\nเหตุผล:\n` + g[0].why.map(w => `  – ${w}`).join('\n') + '\n'; });
      const f3 = Math.max(...R.map(x => { try { return r1(soilCalc(x.p).rows.filter(y => y.fut).slice(0, 3).reduce((a, y) => a + y.rain, 0)); } catch (e) { return 0; } }));
      t += `\nฝนพยากรณ์ 3 วันข้างหน้า สูงสุด ~${f3} มม.${f3 >= 5 ? ' (ถ้าตกจริง ต้องนับวันใหม่)' : ''}\nค่าประมาณจากฝน Open-Meteo + งานน้ำที่จด ลองเดินดูหน้างานก่อนเอารถเข้า · เดินดูแล้วพิมพ์บอกได้ เช่น "หน้างานหนองทิ้งสุ่มหมาดแล้ว เข้าได้"`;
      return t;
    }
    function chatSoil() {
      if (!soilWx) return undefined;
      const t0 = todayISO();
      return (gData.plots || []).map(p => { let r = null; try { r = soilCalc(p); } catch (e) {} if (!r) return null;
        const past = r.rows.filter(x => !x.fut), big = [...past].reverse().find(x => x.rain >= 5);
        return { plot: p.plot_name, area: plotLoc(p.plot_name), est: r.over3 >= 10 ? 'ดินอิ่มน้ำ/แฉะ (ฝนเกินที่ดินรับใน 3 วัน)' : r.pct >= 0.75 ? 'ชื้นมาก' : r.pct >= 0.5 ? 'ชื้น' : r.pct >= 0.25 ? 'หมาด ค่อนข้างแห้ง' : 'แห้ง', water_pct: Math.round(r.pct * 100), rain7_mm: r1(r.rain7),
          canopy: soilVerdict(p, r).cov ? 'อ้อยคลุมร่องแล้ว หน้าดินแห้งช้า' : undefined, tractor: soilVerdict(p, r).v,
          last_rain: big ? `${dayDiff(big.t, t0)} วันก่อน ~${r1(big.rain)} มม.` : 'ไม่มีฝน ≥5 มม. ใน 21 วัน', rain_next3_mm: r1(r.rows.filter(x => x.fut).slice(0, 3).reduce((a, x) => a + x.rain, 0)),
          sand: r.sand || undefined, waterlog: r.prone.length ? 'น้ำขังง่าย' : undefined, last_irrigation: r.lastIrr ? dayDiff(r.lastIrr.t, t0) + ' วันก่อน' : undefined }; }).filter(Boolean);
    }
    function chatFill(b) { const el = $('chatIn'); el.value = b.dataset.t; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }
    function chatSend(txt) {
      const box = $('chatIn');
      const typed = txt == null || String(txt).trim() === box.value.trim(); // พิมพ์ในช่อง (แนบรูปที่เลือกไว้ได้) ไม่ใช่แตะชิป/ส่งใหม่
      txt = String(txt != null ? txt : box.value).trim().replace(/[๐-๙]/g, d => d.charCodeAt(0) - 0x0E50); // เลขไทย → อารบิก (23 พ.ย. 69 ทั้งตัวจดและด่านตรวจเห็นเลขเดียวกัน)
      const pics = typed ? chatPics : [];
      if ((!txt && !pics.length) || chatBusy) return;
      if (!txt) txt = 'ส่งรูป';
      // ไม่มีรูปใหม่ แต่ข้อความก่อนหน้ายังรอตอบเรื่องรูปอยู่ (ถามแปลง/พิมพ์แก้) = ใช้รูปชุดเดิม ไม่อัปโหลดซ้ำ
      const lastAi = chat.msgs.slice().reverse().find(m => m.ai);
      const reuse = !pics.length && chat.pics && lastAi && (lastAi.state === 'draft' || (lastAi.ask || []).length) ? chat.pics : null;
      const ctx = chatCtx(), withStats = looksAsk(txt);
      const needSoil = isNeedSoil(txt);
      if (chatDate) ctx.date_default = chatDate;
      if (typed) { box.value = ''; box.style.height = 'auto'; chatPics = []; chatPvRender(); }
      const mine = { me: true, t: txt }; if (pics.length) mine.th = pics.map(p => p.th);
      chat.msgs.push(mine); chatBusy = true; chatSave(); chatRender(true);
      if (!pics.length && chTodoAnswer(txt)) { chatBusy = false; chatSave(); chatRender(true); return; } // ตอบชิป "ทำวันไหน?" ในเครื่อง ไม่ต้องถาม AI
      if (!pics.length && chLocalEdit(txt)) { chatBusy = false; chatSave(); chatRender(true); return; } // แก้การ์ดแบบง่ายในเครื่องเลย ไม่ผ่าน AI (24 พ.ย. 69)
      if (isSoilQ(txt) && !pics.length) { // รถเข้าแปลงได้ไหม = แอปคำนวณตอบเอง ครบทุกแปลง
        new Promise(res => { if (soilWx) return res(); let done = false; const tm = setTimeout(() => { done = true; res(); }, 8000); soilLoad(() => { if (!done) { clearTimeout(tm); res(); } }); })
          .then(() => { chat.msgs.push({ ai: true, t: soilAnswer(txt), items: [], ask: [], state: 'info' }); })
          .finally(() => { chatBusy = false; chatSave(); chatRender(true); });
        return;
      }
      const imgs = pics.map(p => p.b64);
      (needSoil ? new Promise(res => { if (soilBusy) { const w0 = Date.now(), f = () => !soilBusy || Date.now() - w0 > 8000 ? res() : setTimeout(f, 300); return f(); } /* กำลังโหลดอยู่ = รอ (เดิมไปเลย แชตตอบว่าไม่มีข้อมูลฝน) */ let done = false; const t = setTimeout(() => { done = true; res(); }, 8000); soilLoad(() => { if (!done) { clearTimeout(t); res(); } }); }) : Promise.resolve())
        .then(() => { if (needSoil) ctx.soil = chatSoil(); return callApi('chatParse', [txt, withStats ? { ...ctx, stats: chatStats() } : ctx, imgs, reuse ? reuse.ids : null]); })
        // ถามเรื่องประวัติแต่ยังไม่ได้ส่งสรุปไป → ส่งซ้ำพร้อมสรุป (รูปที่อัปโหลดแล้วใช้ id เดิม)
        .then(r => r.need_history && !withStats
          ? callApi('chatParse', [txt, { ...ctx, stats: chatStats() }, [], pics.length ? r.photos : (reuse ? reuse.ids : null)]) : r)
        .then(r => {
          const prevDraft = (chat.msgs.slice().reverse().find(m => m.ai && m.state === 'draft' && chLive(m)) || {}).items || [];
          chat.msgs.forEach(m => { if (m.ai && m.state === 'draft' && chLive(m)) m.state = 'old'; }); // การ์ดวันก่อนที่ยังไม่บันทึก คงไว้ให้กดบันทึกได้ ไม่เอามารวมกับเรื่องใหม่
          const ph = r.photos || [], th = pics.length ? pics.map(p => p.th) : (reuse ? reuse.th : []);
          const items = (r.items || []).map(it => chatNorm(it, ph)).filter(Boolean);
          chatDateFix(items, txt); chAssetGuard(items, txt, r, pics.length || (reuse ? 1 : 0)); chAddGuard(items, txt); chFixPlots(items, txt); chRemPlot(items, txt, r); chFinMerge(items); chPlotGuard(items, prevDraft.length ? chat.msgs.filter(m => m.me).slice(-4).map(m => String(m.t || '').split('→').pop()).join(' ') : txt, r); /* แก้การ์ดต่อ/ตอบชิป: ชื่อแปลงอยู่ในข้อความก่อน ๆ (เดิมถาม "ฉีดแปลงไหน" ซ้ำ) */ chJobGuard(items, txt, r); if (!prevDraft.length) chCarry(items, txt); chRoadNote(items, txt, r); chOngoingDup(items, r); chArea(items, txt); items.forEach(chSpray); chSprayMerge(items); chChemTanks(items, chat.msgs.filter(m => m.me).slice(-3).map(m => m.t || '').reverse()); chKeepDraft(items, prevDraft, txt); chOngoing(items, txt); chFutAct(items); chRemClose(items); chTodoAsk(items, txt, r);
          items.sort((a, b) => chGrp(a) - chGrp(b)); // งานที่ทำ → นัด → รอทำ
          const ask = (r.ask || []).filter(q => !(/ถัง/.test(q.q || '') && items.some(it => it.group === 'ฉีดยา') && items.every(it => it.group !== 'ฉีดยา' || chTanks(it.quantity)))); // รู้ถังแล้ว (เช่น คิดจากลิตร) ไม่ถามซ้ำ
          if (items.some(it => it.type === 'activity' && it.group === 'ฉีดยา' && !chTanks(it.quantity)) && !ask.some(q => /ถัง/.test(q.q || '')))
            ask.push({ q: 'ฉีดกี่ถัง?', options: ['2 ถัง', '3 ถัง', '4 ถัง', '6 ถัง', '8 ถัง'] }); // ไม่เดาถัง
          if (!chForxa() && items.some(it => it.chemSrc === 'user' && (it.chemList || []).includes(EDGE_MIX[0]) && !(it.chemList || []).includes(EDGE_MIX[1])) && !ask.some(q => /ฟอร์ซาซิน/.test(q.q || '')))
            ask.push({ q: 'ผสมฟอร์ซาซินด้วยไหม?', options: ['ผสมฟอร์ซาซินด้วย', 'กลูโฟอย่างเดียว'] }); // ไม่เติมเอง
          const m = { ai: true, t: r.reply || '', items, ask: chAskEnrich(ask, items), state: items.length ? 'draft' : 'info', day: todayISO(), diff: chDiff(prevDraft, items) };
          // เก็บรูปชุดนี้ไว้ใช้ต่อเมื่อยังรอตอบ/แก้ (มีรายการที่แนบรูป หรือมีคำถามค้าง) ไม่งั้นปล่อย
          if (ph.length && (items.some(it => (it.photo_ids || []).length) || (m.ask.length && !items.length))) { chat.pics = { ids: ph, th }; m.th = th; } else chat.pics = null;
          chat.msgs.push(m);
        }).catch(e => {
          if (pics.length) { chatPics = pics; if (txt !== 'ส่งรูป') box.value = txt; chatPvRender(); } // คืนรูปในช่องพิมพ์ ส่งใหม่ได้
          chat.msgs.push({ ai: true, t: '❌ ' + String(e.message).slice(0, 140) + (pics.length ? '\nรูปยังอยู่ในช่องพิมพ์ กดส่งใหม่ได้' : ''), retry: pics.length ? undefined : txt, items: [], state: 'info' });
        }).finally(() => { chatBusy = false; chatSave(); chatRender(true); });
    }
    // 24 พ.ย. 69: ส่งเรื่องใหม่ตอนการ์ดเดิมยังไม่บันทึก แล้ว AI ทิ้งรายการเดิม (หน้าปัด Jazz หาย) → เอารายการเดิมที่ชนิดไม่ซ้ำกลับมา เว้นผู้ใช้สั่งเอาออก
    function chKeepDraft(items, prev, txt) {
      if (!prev.length || /ไม่เอา|ยกเลิก|ลบ|เอาออก|ตัดออก|ไม่ใช่|ไม่ต้อง/.test(txt)) return;
      const key = it => it.type + '|' + (it.asset || '') + '|' + (it.group || '');
      prev.forEach(p => { if (!items.some(it => it.type === p.type && (key(it) === key(p) || !['asset_todo', 'asset_note', 'asset_status', 'reminder', 'note', 'thought'].includes(p.type)))) items.push({ ...p, kept: true }); });
    }
    // "ให้หำ ผัน ไปฉีด… เสร็จไหมเดี๋ยวอัพเดท" = เพิ่งสั่ง/ยังไม่เสร็จ → กำลังทำ
    function chOngoing(items, txt) {
      if (!/เดี๋ยว\s*(อัพ|อัป)เดท|เสร็จไหม|เสร็จหรือยัง|ยังไม่เสร็จ|ยังไม่จบ|ทำต่อ|ให้.{0,20}ไป(ฉีด|ใส่|ทำ|ตัด|ชัก|ไถ)/.test(txt) || /เสร็จแล้ว|เสร็จหมด|ฉีดหมดแล้ว/.test(txt)) return;
      items.forEach(it => { if (it.type === 'activity' && it.group !== 'ฝนตก' && !it.date_to) it.ongoing = true; });
    }
    // จดงานแล้วปิดนัดที่ถึงวันซึ่งพูดถึงงานเดียวกันเอง (นัด "ให้คนงานไปฉีดยารอบไร่" + จดงานฉีดยา)
    function chRemMatch(items) {
      const t0 = todayISO(), acts = items.filter(it => it.type === 'activity' && it.group !== 'ฝนตก');
      if (!acts.length) return [];
      return (gData.reminders || []).filter(r => r.status !== 'done' && !r.repeat && !r.on_event && beToISO(r.date) && beToISO(r.date) <= t0
        && acts.some(a => { const t = String(r.text || ''), st = String(a.group || '').replace(/ยา$|ปุ๋ย$/, '').slice(0, 6);
          const named = (gData.plots || []).filter(p => t.includes(p.plot_name)).map(p => p.plot_id); // นัดระบุแปลง = ต้องเป็นแปลงเดียวกัน (29 พ.ย. 69)
          if (named.length && !(a.plots || []).some(id => named.includes(id))) return false;
          return (st.length >= 2 && t.includes(st)) || (a.detail && a.detail.length >= 4 && t.includes(a.detail)); })).map(r => r.rem_id);
    }
    // งานที่จดตรงกับนัดที่ถึงวันแล้ว → การ์ดขึ้น "ปิดนัด (ทำแล้ว)" ให้เห็น แทนนัดซ้ำ "มีเตือนนี้อยู่แล้ว" (29 พ.ย. 69: "เมื่อวาน…ขวาใน เสร็จ" แต่การ์ดขึ้นนัดซ้ำ ปฏิทินยังค้าง)
    function chRemClose(items) {
      chRemMatch(items).forEach(id => { const r = (gData.reminders || []).find(x => x.rem_id === id); if (!r) return;
        for (let i = items.length - 1; i >= 0; i--) if (items[i].type === 'reminder' && String(items[i].text || '').trim() === String(r.text).trim()) items.splice(i, 1);
        if (!items.some(it => it.type === 'rem_done' && it.id === id)) items.push({ type: 'rem_done', id, text: r.text, unsure: [] }); });
    }
    const chAsset = n => (gData.assets || []).find(a => a.category !== 'Worker' && a.name === String(n || '').trim());
    // กันแชตจับแปลงผิด (14 พ.ย. 69: ตอบ "หนองบวบหอม 1" แต่การ์ดเป็น หนองบวบหอม 3 (แรก)): ข้อความ/คำตอบชิปมีชื่อแปลงเต็มชื่อเดียว
    // แต่รายการ (แปลงเดียว) เป็นแปลงอื่น → ใช้แปลงที่พิมพ์ แล้วทำช่องแปลงเป็นสีส้มให้ตรวจ
    // "ฉีด 2 ถัง ยายดำ เสร็จ" แล้ว AI แยกเป็น งานฉีด (แปลงที่ค้างเดิม) + งานเสร็จ (ยายดำ ไม่มีงานค้าง) → รวมเป็นงานฉีดที่ยายดำ เสร็จวันนี้ (18 พ.ย.)
    function chFinMerge(items) {
      const act = items.find(it => it.type === 'activity' && it.group !== 'ฝนตก'), fin = items.find(it => it.type === 'finish');
      if (!act || !fin) return;
      const lone = (fin.plots || []).filter(pid => !chOg(pid) && !(act.plots || []).includes(pid));
      if (!lone.length) return;
      act.plots = lone; act.ongoing = false; act.unsure = [...new Set([...(act.unsure || []), 'plots'])];
      fin.plots = fin.plots.filter(pid => !lone.includes(pid));
      if (!fin.plots.length) items.splice(items.indexOf(fin), 1);
    }
    // แปลงในงานต้องมาจากที่ผู้ใช้พูด (18 พ.ย.: "นายดำ เสร็จ" → AI ใส่ 90 วา/สะเดา/ข้างสระ ที่เสร็จไปเมื่อวาน)
    // ชื่อแปลงที่พูด: ชื่อเต็ม / ชื่อในวงเล็บ / ชื่อพื้นที่ / สะกดผิด 1 ตัว (นายดำ ≈ ยายดำ) · พูดแต่ AI ใส่แปลงอื่น = แทน · ไม่พูดเลยและไม่ใช่งานค้าง = ถาม
    // พื้นที่ถูกเอ่ยถึงไหม: ชื่อเต็ม หรือคำย่อที่ผู้ใช้พิมพ์ ("กระทู้" = หนองกระทู้ · "แจง" = สำนักแจง) — 25 พ.ย. 69
    const locSaid = (t, loc) => { const l = String(loc || '').replace(/\s+/g, ''); if (!l) return false; if (t.includes(l)) return true; const sh = l.replace(/^(หนอง|สำนัก|บ้าน)/, ''); return sh !== l && sh.length >= 3 && t.includes(sh); };
    // พื้นที่ที่ไล่ทำงานอยู่ (ไม่นับฝน) ใน k วันหลัง → ใช้ตัดสิน "ขวาใน/ขวาถนน" ที่ไม่บอกพื้นที่
    const recentLocs = (k) => { const d0 = isoAdd(todayISO(), -k); return new Set((gData.activities || []).filter(a => a.activity_group !== 'ฝนตก' && beToISO(a.timestamp) >= d0).map(a => plotLoc(((gData.plots || []).find(p => p.plot_id === a.plot_id) || {}).plot_name || ''))); };
    function chSaidPlots(txt) {
      const t = String(txt || '').split('→').pop().replace(/\s+/g, ''), near = (a) => { if (a.length < 4) return false; for (let i = 0; i + a.length <= t.length; i++) { let d = 0; for (let j = 0; j < a.length && d < 2; j++) if (t[i + j] !== a[j]) d++; if (d <= 1) return true; } return false; };
      const out = { exact: [], fuzzy: [] };
      (gData.plots || []).forEach(p => { const n0 = String(p.plot_name || ''), m = /^(.*?)\s*\((.+)\)\s*$/.exec(n0), n = n0.replace(/\s+/g, ''), al = (m ? m[2] : n0).replace(/\s+/g, ''), area = m ? m[1].replace(/\s+/g, '') : '';
        if (t.includes(n) || t.includes(al)) out.exact.push(p.plot_id); else if (near(al)) out.fuzzy.push(p.plot_id); else if (area && t.includes(area) ) out.area = (out.area || []).concat(p.plot_id); });
      // 25 พ.ย. 69: "หนองกระทู้ … ฝั่งขวาใน" เดิมได้ทั้งสำนักแจง (ขวาใน) และหนองกระทู้ (ขวาใน) → บอกพื้นที่แล้ว ตัดแปลงชื่อซ้ำของพื้นที่อื่นออก
      const said = new Set((gData.plots || []).map(p => plotLoc(p.plot_name)).filter(l => locSaid(t, l)));
      if (said.size) ['exact', 'fuzzy'].forEach(k => { out[k] = out[k].filter(id => { const p = gData.plots.find(q => q.plot_id === id); return said.has(plotLoc(p.plot_name)) || t.includes(String(p.plot_name).replace(/\s+/g, '')); }); });
      return out;
    }
    // 23 พ.ย. 69 ทดสอบแชตด้วยข้อความจริง 15 ข้อ AI พลาด 3 แบบ → ด่านนี้แก้ให้แน่นอน (ไม่พึ่งกฎ prompt อย่างเดียว)
    // กฎกลาง "ใช้ต่อเนื่อง" (29 พ.ย. 69): งานเดียวกัน (กลุ่ม+รายละเอียด) ที่จดใน 3 วันก่อน แล้วข้อความนี้ไม่บอกคน/รถ = ใช้ของงานล่าสุดนั้น (พื้นที่เดียวกันก่อน) ใส่ unsure ให้ตรวจ
    // ทำฝั่งเว็บ เพราะ Gemini ไม่ทำตามกฎนี้ (ทดสอบจริง "ฉีดรอบไร่ต่อ กระทู้ ขวาถนน" ได้ workers ว่าง) · พูดว่า "คนงาน" ไม่บอกชื่อ = ไม่เติม
    // 3 ธ.ค. 69: "พรไปดันหินคลุกแถวหนองกระทู้" AI ลงเป็นงานรถไถของ 4 แปลง → งานถนน/หินคลุกไม่ใช่งานของแปลง ("แถว…" = บอกที่) ลงเป็นบันทึกงานของคนงาน (นับวันทำงาน ไม่ลงผังแปลง)
    function chRoadNote(items, txt, r) {
      const pn = id => (gData.plots.find(p => p.plot_id === id) || {}).plot_name || id;
      items.forEach((it, i) => {
        if (it.type !== 'activity' || !/หินคลุก|ลงหิน|ดันหิน|เกลี่ยหิน|ซ่อมถนน|ถมถนน|ทำถนน|ปรับถนน/.test(String(it.detail || '') + ' ' + String(it.remark || ''))) return;
        const veh = (it.equipment || []).map(e => String(e).replace(/^(New Holland|Kubota)\s+/i, '').replace(/\s+\d+\s*แรงม้า$/, '')).join(' + ');
        const loc = [...new Set((it.plots || []).map(id => plotLoc(pn(id))))].join(', ');
        const text = (veh ? `รถไถ ${veh} (${it.detail})` : it.detail) + (loc ? ` ถนนแถว${loc}` : '') + (it.remark ? ' · ' + it.remark : '');
        items[i] = { type: 'note', cat: 'งานถนน', text, amount: 0, date: it.date, date_to: it.date_to || '', workers: (it.workers || []).slice(), photos: [], photo_ids: [], unsure: [], nid: 'N' + Date.now() + i };
        if (r && Array.isArray(r.ask)) r.ask = r.ask.filter(q => !/แปลง/.test(String(q.k || '') + String(q.q || '')));
      });
    }
    // 3 ธ.ค. 69: "สับหญ้า กล้วยใหม่ ค้างไว้ก่อน ยังไม่เสร็จ" แต่แปลงมีงานเดียวกัน "กำลังทำ" อยู่แล้ว (2 ธ.ค.) → AI จดงานใหม่ซ้อน (รถผิดคันด้วย) → ตัดออก บอกว่ายังค้างอยู่
    function chOngoingDup(items, r) {
      const pn = id => (gData.plots.find(p => p.plot_id === id) || {}).plot_name || id;
      const said = [];
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i]; if (it.type !== 'activity' || !it.ongoing || !(it.plots || []).length) continue;
        const on = (it.plots || []).map(id => (gData.activities || []).find(a => a.plot_id === id && /^\[⏳/.test(a.remark || '') && a.activity_group === it.group && dash(a.activity_detail) === String(it.detail || '').trim()));
        if (on.some(a => !a)) continue;
        items.splice(i, 1);
        said.push(`${it.detail} ${it.plots.map(pn).join(', ')} ยังค้างอยู่แล้ว (เริ่ม ${thDate(beToISO(String(on[0].timestamp).split(' ')[0]))}${on[0].operator && on[0].operator !== '-' ? ' · ' + on[0].operator : ''}) ไม่ต้องจดใหม่ · ทำเสร็จเมื่อไรพิมพ์ "เสร็จแล้ว"`);
      }
      if (said.length && r) r.reply = said.join('\n') + (items.length ? '\n' + (r.reply || '') : '');
    }
    function chCarry(items, txt) {
      if (/คนงาน/.test(String(txt || ''))) return;
      const pn = id => (gData.plots.find(p => p.plot_id === id) || {}).plot_name || id;
      const acts = (gData.activities || []).filter(a => a.activity_group !== 'ฝนตก');
      items.forEach(it => {
        if (it.type !== 'activity' || ((it.workers || []).length && (it.equipment || []).length)) return;
        const d = it.date || todayISO(), d3 = isoAdd(d, -3), loc = new Set((it.plots || []).map(id => plotLoc(pn(id))));
        const same = acts.filter(a => { const ad = beToISO(String(a.timestamp || '').split(' ')[0]); return ad >= d3 && ad <= d && a.activity_group === it.group && dash(a.activity_detail) === String(it.detail || '').trim(); });
        const best = same.find(a => loc.has(plotLoc(pn(a.plot_id)))) || same[0]; if (!best) return;
        const un = new Set(it.unsure || []);
        if (!(it.workers || []).length) { const w = logWho(best); if (w.length) { it.workers = w; un.add('workers'); } }
        if (!(it.equipment || []).length && dash(best.equipment)) { it.equipment = dash(best.equipment).split(/\s*[+,]\s*/).filter(Boolean); un.add('equipment'); }
        it.unsure = [...un];
      });
    }
    function chJobGuard(items, txt, r) {
      const t = String(txt || ''), hist = chat.msgs.slice(-3).map(m => m.t || '').join(' '); // เฉพาะที่เพิ่งคุย (เดิม 6 ข้อความ เรื่องเก่าที่เอ่ยชื่อพื้นที่ทำให้ไม่ถาม)
      const pn = id => (gData.plots.find(p => p.plot_id === id) || {}).plot_name || id;
      // 1) "ขวาใน/ขวาถนน" มีทั้งสำนักแจงและหนองกระทู้ ไม่บอกพื้นที่ (ในข้อความหรือที่เพิ่งคุย) = ถาม ไม่เดา
      // 0) พิมพ์ฝั่งไหน เอาแค่ฝั่งนั้น — AI แถม "ขวาถนน" ทั้งที่พิมพ์แค่ "ขวาใน" (25 พ.ย. 69)
      const SIDES = ['ขวาใน', 'ขวาถนน', 'ซ้ายใน', 'ซ้ายถนน'], tS = t.replace(/\s+/g, ''), saidS = SIDES.filter(w => tS.includes(w));
      if (saidS.length) items.forEach(it => { if (!Array.isArray(it.plots) || it.plots.length < 2) return; const k = it.plots.filter(id => { const al = (/\((.+)\)\s*$/.exec(pn(id)) || [])[1]; return !SIDES.includes(al) || saidS.includes(al); }); if (k.length) it.plots = k; });
      ['ขวาใน', 'ขวาถนน'].forEach(w => {
        if (!t.includes(w) || /แจง|กระทู้/.test(t + ' ' + hist)) return;
        const ids = gData.plots.filter(p => String(p.plot_name).includes('(' + w + ')')).map(p => p.plot_id);
        if (ids.length < 2) return;
        const rl = recentLocs(3), cont = ids.filter(id => rl.has(plotLoc(pn(id)))); // ไล่ทำอยู่พื้นที่เดียว (เช่น ฉีดรอบไร่หนองกระทู้ 2 วันติด) = ใช้พื้นที่นั้น ติด ? ให้ดู
        if (cont.length === 1) { r.ask = (r.ask || []).filter(q => !String(q.q || '').includes(w)); ids.filter(id => id !== cont[0]).forEach(id => { r.reply = String(r.reply || '').split(pn(id)).join(pn(cont[0])).split(plotLoc(pn(id))).join(plotLoc(pn(cont[0]))); }); // คำตอบต้องตรงการ์ด
          items.forEach(it => { if (Array.isArray(it.plots) && it.plots.some(id => ids.includes(id))) { it.plots = [...new Set(it.plots.map(id => ids.includes(id) ? cont[0] : id))]; if (!(it.unsure || []).includes('plots')) it.unsure = (it.unsure || []).concat('plots'); } }); return; }
        let hit = false;
        for (let i = items.length - 1; i >= 0; i--) { const it = items[i]; if (Array.isArray(it.plots) && it.plots.some(id => ids.includes(id))) { items.splice(i, 1); hit = true; } }
        if (!hit) return;
        if (!(r.ask || []).some(q => String(q.q || '').includes(w))) r.ask = (r.ask || []).concat({ q: `"${w}" ที่ไหนครับ?`, options: ids.map(pn) });
        if (!items.length) r.reply = `"${w}" มีทั้งสำนักแจงและหนองกระทู้ ที่ไหนครับ?`;
      });
      // 2) "ล้มหลังร่องฝังปุ๋ย" = 2 งานเสมอ (ล้มหลังร่อง + พูนโคน / ฝังปุ๋ย)
      if (/ล้ม(หลัง)?ร่อง/.test(t) && /ฝังปุ๋ย/.test(t) && !items.some(it => it.type === 'activity' && /ฝังปุ๋ย/.test(it.detail || '') && !/ล้ม/.test(it.detail || '')))
        items.slice().forEach(it => {
          if (it.type !== 'activity' || !/ล้ม/.test(it.detail || '')) return;
          it.detail = 'ล้มหลังร่อง + พูนโคน';
          items.splice(items.indexOf(it) + 1, 0, Object.assign({}, it, { detail: 'ฝังปุ๋ย', plots: (it.plots || []).slice(), workers: (it.workers || []).slice(), equipment: (it.equipment || []).slice(), unsure: (it.unsure || []).slice() }));
        });
      // 3) "คนงาน" ไม่บอกชื่อ = ไม่ใส่ชื่อคนเอง (AI เคยใส่ทั้ง 7 คน) · "อ้อย" "นะ" เป็นชื่อคนแต่ก็เป็นคำทั่วไป ไม่นับว่าพูดถึง
      if (/คนงาน/.test(t)) items.forEach(it => {
        if (it.type !== 'activity' || !(it.workers || []).length) return;
        const keep = it.workers.filter(n => n && t.includes(n) && !['อ้อย', 'นะ'].includes(n));
        if (keep.length === it.workers.length) return;
        it.workers = keep; if (!(it.unsure || []).includes('workers')) it.unsure = (it.unsure || []).concat('workers');
      });
      // 4) "ตัดพันธุ์ ... เอาไปปลูก X" = จดแค่ตัดพันธุ์ (แปลงปลายทางอยู่ใน remark) · ไม่แต่งงานปลูกที่ X เอง เว้นแต่บอกว่าปลูก/ทอยแล้ว
      if (/เอาไป(ปลูก|ซ่อม)/.test(t) && !/(ทอย|ปลูก)(แล้ว|เสร็จ)/.test(t) && items.some(it => it.type === 'activity' && /ตัดพันธุ์/.test(it.detail || '')))
        for (let i = items.length - 1; i >= 0; i--) { const it = items[i]; if (it.type === 'activity' && /ทอย|ปลูกอ้อย/.test(it.detail || '') && !/ตัดพันธุ์/.test(it.detail || '')) items.splice(i, 1); }
    }
    function chPlotGuard(items, txt, r) {
      const said = chSaidPlots(txt), named = said.exact.length ? said.exact : said.fuzzy, areaIds = said.area || [];
      items.filter(it => it.type === 'activity' && it.group !== 'ฝนตก' && Array.isArray(it.plots) && it.plots.length).forEach(it => {
        if (it.plots.some(pid => named.includes(pid) || areaIds.includes(pid))) return;
        const mark = () => { if (!(it.unsure || []).includes('plots')) it.unsure = (it.unsure || []).concat('plots'); };
        if (named.length) { it.plots = named.slice(); mark(); return; }
        if (it.plots.every(pid => { const og = chOg(pid); return og && og.activity_group === it.group; })) return; // ทำงานค้างต่อ ไม่ต้องบอกชื่อแปลง
        mark(); r.ask = (r.ask || []).concat({ q: `${it.group === 'ฉีดยา' ? 'ฉีด' : 'ทำ'}แปลงไหนครับ? (ยังไม่เห็นชื่อแปลงในข้อความ)` });
      });
    }
    // 25 พ.ย. 69 ผู้ใช้: "พรุ่งนี้ ฉีด ฝั่งขวาใน" ลงนัดเป็นคำย่อ ไม่รู้แปลงไหน (มีทั้งสำนักแจง/หนองกระทู้) → นัดต้องมีชื่อแปลงเต็ม
    // หาพื้นที่จาก: ข้อความนี้/ที่เพิ่งคุย → แปลงของงานอื่นในข้อความเดียวกัน → งานที่ทำในพื้นที่นั้น 3 วันหลัง (ไล่ฉีดต่อเนื่อง) · ยังกำกวม = ถาม
    // งานที่ลงวันข้างหน้า ("พรุ่งนี้ ฉีด ขวาใน") = แผน ไม่ใช่งานที่ทำแล้ว → เปลี่ยนเป็นนัด ชื่อแปลงเต็ม (25 พ.ย. 69 AI ลงเป็นงานฉีดวันพรุ่งนี้)
    function chFutAct(items) {
      const t0 = todayISO(), pn = id => ((gData.plots || []).find(p => p.plot_id === id) || {}).plot_name || id;
      items.forEach(it => { if (it.type === 'activity' && it.date_to && it.date_to > t0 && !(it.date > t0)) { it.date_to = t0; if (!(it.unsure || []).includes('date_to')) (it.unsure = it.unsure || []).push('date_to'); } }); // รีวิวก้อน 9: ช่วงวันลามไปอนาคต = ลงถึงวันนี้ (ที่เหลือยังไม่เกิด)
      items.forEach((it, i) => { if (it.type !== 'activity' || !(it.date > t0) || it.group === 'ฝนตก') return;
        const what = (it.unsure || []).includes('chems') || !it.detail ? it.group : it.detail, q = chTanks(it.quantity) ? ' ' + it.quantity : '';
        items[i] = chatNorm({ type: 'reminder', text: `${what} ${(it.plots || []).map(pn).join(', ')}${q}${(it.workers || []).length ? ' (' + it.workers.join(', ') + ')' : ''}`.trim(), date: it.date, time: '', repeat: '', lead_days: 0 }) || it; });
    }
    // รอทำที่ยังไม่มีวัน ถามข้อเดียว (ตอบ "ยังไม่กำหนด" = จดเป็นรอทำ ไม่ถามซ้ำ)
    // ตอบชิป "… — ทำวันไหน? → X" แก้การ์ดเดิมในเครื่อง (26 พ.ย. 69: ส่งไป AI แล้วโดนตีเป็นคำถามดิน "รถ…ยัง")
    function chTodoAnswer(txt) {
      const m = /^(.+?) — ทำวันไหน\? → (.+)$/.exec(String(txt).trim()); if (!m) return false;
      const ai = [...chat.msgs].reverse().find(x => x.ai && x.state === 'draft' && chLive(x)); if (!ai) return false; // รีวิวก้อน 9: ไม่ดึงการ์ดค้างของวันก่อน
      const it = (ai.items || []).find(x => x.type === 'reminder' && x.todo && String(x.text).startsWith(m[1].trim())); if (!it) return false;
      const t0 = todayISO(), d = { 'พรุ่งนี้': isoAdd(t0, 1), 'มะรืน': isoAdd(t0, 2), 'สัปดาห์หน้า': isoAdd(t0, 7) }[m[2].trim()];
      if (d) { it.date = d; delete it.todo; } // ยังไม่กำหนด = คงเป็นรอทำ
      ai.ask = (ai.ask || []).filter(q => !String(q.q).startsWith(m[1].trim()));
      ai.items.sort((a, b) => chGrp(a) - chGrp(b));
      chat.msgs.push({ ai: true, t: d ? `ลงนัด ${calLbl(d)} ให้แล้ว (${m[1].trim()}) · ตรวจแล้วกดบันทึกในการ์ดเดิม` : 'จดเป็นรอทำไว้ ได้วันแล้วค่อยแตะเลือกวันในหน้าวันนี้ · ตรวจแล้วกดบันทึกในการ์ดเดิม', items: [], ask: [], state: 'info' });
      return true;
    }
    function chTodoAsk(items, txt, r) {
      const T = items.filter(it => it.type === 'reminder' && it.todo); if (!T.length) return;
      const said = chat.msgs.filter(m => m.me).slice(-3).map(m => m.t || '').join(' ') + ' ' + txt;
      if (/ยังไม่กำหนด|ยังไม่รู้วัน|ไว้ก่อน/.test(said)) return;
      r.ask = (r.ask || []).filter(q => !/วันไหน/.test(q.q || ''));
      const it = T[0], w = String(it.text).replace(/\s+—.*$/, '').slice(0, 48);
      r.ask.push({ q: `${w} — ทำวันไหน?`, options: ['พรุ่งนี้', 'มะรืน', 'สัปดาห์หน้า', 'ยังไม่กำหนด'] });
    }
    function chRemPlot(items, txt, r) {
      const hist = chat.msgs.slice(-3).map(m => m.t || '').join(' '), t = (String(txt || '') + ' ' + hist).replace(/\s+/g, '');
      const P = gData.plots || [], alias = p => (/\((.+)\)\s*$/.exec(p.plot_name) || [])[1];
      items.filter(it => it.type === 'reminder' && it.text).forEach(it => {
        const tx = it.text.replace(/\s+/g, '');
        const full = P.find(p => tx.includes(String(p.plot_name).replace(/\s+/g, '')));
        if (full) { // มีชื่อเต็มแล้ว — แต่ AI เลือกผิดพื้นที่ได้ (26 พ.ย. 69: ข้อความบอกหนองกระทู้ ได้ "สำนักแจง (ขวาใน)") → ข้อความเอ่ยแค่อีกพื้นที่ที่มีแปลงชื่อย่อยเดียวกัน = สลับ
          const al0 = alias(full), loc0 = plotLoc(full.plot_name), tt = String(txt || '').replace(/\s+/g, '');
          if (al0 && !locSaid(tt, loc0)) { const k = P.filter(p => p !== full && alias(p) === al0 && locSaid(tt, plotLoc(p.plot_name))); if (k.length === 1) it.text = it.text.replace(full.plot_name, k[0].plot_name); }
          return;
        }
        const al = [...new Set(P.map(alias).filter(a => a && tx.includes(a.replace(/\s+/g, ''))))].sort((a, b) => b.length - a.length)[0];
        if (!al) return;
        let c = P.filter(p => alias(p) === al);
        if (c.length > 1) { const k = c.filter(p => locSaid(t, plotLoc(p.plot_name))); if (k.length) c = k; }
        if (c.length > 1) { const near = new Set(items.flatMap(x => Array.isArray(x.plots) ? x.plots : []).map(id => plotLoc((P.find(p => p.plot_id === id) || {}).plot_name || ''))); const k = c.filter(p => near.has(plotLoc(p.plot_name))); if (k.length) c = k; }
        if (c.length > 1) { const near = recentLocs(3); const k = c.filter(p => near.has(plotLoc(p.plot_name))); if (k.length) c = k; }
        if (c.length === 1) { it.text = it.text.replace(new RegExp('(ฝั่ง\\s*)?' + al.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), c[0].plot_name); return; }
        if (!(r.ask || []).some(q => String(q.q || '').includes(al))) r.ask = (r.ask || []).concat({ q: `นัด "${it.text}" — ${al} ที่ไหนครับ?`, options: c.map(p => p.plot_name) });
      });
    }
    function chFixPlots(items, txt) {
      const t = String(txt || '').split('→').pop();
      let hit = (gData.plots || []).filter(p => p.plot_name && t.includes(p.plot_name));
      hit = hit.filter(p => !hit.some(q => q !== p && q.plot_name.includes(p.plot_name)));
      if (hit.length !== 1) return;
      // รีวิวก้อน 9: ไม่ทับงานเสร็จ/ยกเลิก (ชี้งานค้างที่มีอยู่จริง) · รายการแปลงเดียวที่ AI ชี้คนละแปลงกันเอง = ข้อความพูดหลายแปลง ไม่เดาทับ
      const one = items.filter(it => Array.isArray(it.plots) && it.plots.length === 1 && it.type !== 'finish' && it.type !== 'cancel');
      if (new Set(one.map(it => it.plots[0])).size > 1) return;
      one.forEach(it => {
        if (it.plots[0] === hit[0].plot_id) return;
        it.plots = [hit[0].plot_id]; if (!it.unsure.includes('plots')) it.unsure.push('plots');
      });
    }
    // ===== E1 (15 พ.ย. 69): แชตฉีดยา → ยา + ตัดสต็อก · ลำดับ (ก) ยาที่ผู้ใช้บอก (ข) ฉีดรอบไร่ = EDGE_MIX (ค) สูตรของไร่ตามชนิดอ้อยแปลงแรก (สีส้ม)
    // qty = per_tank × ถังของรายการ · ไม่มีถัง/ไม่มีอัตรา = ไม่ตัด (ไม่เดา)
    // ===== พิมพ์แก้การ์ดน้อยรอบลง (24 พ.ย. 69 ผู้ใช้: "ต้องพิมพ์แก้หลายรอบ") =====
    // ทดสอบจริง: "…ขวาในกับขวาถนน ใช้กลูโฟ 4 ลิตร" → AI ถาม "กี่ถัง" ทั้งที่บอกลิตรแล้ว · "ขวาถนนยังไม่ได้ฉีด เอาออก" → AI กลับเอาขวาในออก + เติมสำนักแจง (ขวาถนน)
    // 1) ยาที่บอกเป็นลิตร/ซีซี/กก. → คิดเป็นถังจาก per_tank ของสต็อก (กลูโฟ 2 ลิตร/ถัง: 4 ลิตร = 2 ถัง) ไม่ถามถังซ้ำ
    const chemShort = n => String(n || '').split(/\s+/)[0];
    const chPer = c => c.unit === 'ml' && num(c.per_tank) >= 1000 ? r1(num(c.per_tank) / 1000) + ' ลิตร' : c.unit === 'g' && num(c.per_tank) >= 1000 ? r1(num(c.per_tank) / 1000) + ' กก.' : num(c.per_tank) + ' ' + (c.unit === 'ml' ? 'ซีซี' : c.unit === 'g' ? 'กรัม' : c.unit);
    const CH_AMT_RE = /([\d.]+)\s*(ลิตร|ล\.|ซีซี|ซี\.ซี\.|cc|มล\.?|ml|กิโลกรัม|กิโล|กก\.?|kg|กรัม|g\b)/i;
    function chAmtIn(t, unit) {
      const m = CH_AMT_RE.exec(String(t || '')); if (!m) return null; const v = num(m[1]), u = m[2].toLowerCase(); if (!(v > 0)) return null;
      const ml = /ลิตร|ล\./.test(u) ? v * 1000 : /ซี|cc|มล|ml/.test(u) ? v : null, g = /กิโล|กก|kg/.test(u) ? v * 1000 : /กรัม|^g$/.test(u) ? v : null;
      const q = unit === 'ml' ? ml : unit === 'g' ? g : null; return q ? { q, raw: m[0].trim() } : null;
    }
    function chChemTanks(items, texts, force) {
      items.forEach(it => {
        if (it.type !== 'activity' || it.group !== 'ฉีดยา') return;
        // AI อ่าน "4 ลิตร" เป็น "4 ถัง" ได้ → ข้อความล่าสุดบอกยาเป็นลิตร/ซีซี และไม่ได้พูดคำว่าถัง = คิดใหม่จากลิตร
        const f = force || (texts[0] && CH_AMT_RE.test(texts[0]) && !/[\d.]+\s*ถัง/.test(texts[0]));
        if (!f && chTanks(it.quantity)) return;
        for (const t of texts) {
          const c = (it.chemList || []).map(n => invItem(n)).find(x => x && num(x.per_tank) > 0 && (force || String(t).includes(String(x.name).slice(0, 4))) && chAmtIn(t, x.unit));
          if (!c && /[\d.]+\s*ถัง/.test(t)) return; // ข้อความที่ใหม่กว่าบอกถังเอง = ใช้ถัง
          if (!c) continue;
          const a = chAmtIn(t, c.unit), tk = Math.max(0.5, Math.round(a.q / num(c.per_tank) * 2) / 2);
          it.quantity = tk + ' ถัง'; it.qtyFrom = `${chemShort(c.name)} ${a.raw} ÷ ${chPer(c)}/ถัง`; chSpray(it); return;
        }
      });
    }
    // 2) AI แยกฉีดยาชุดเดียวกันเป็นหลายรายการ (รายการละแปลง) → รวมเป็นรายการเดียวหลายแปลง (ถัง/ยาคิดรวม ไม่เบิ้ล)
    function chSprayMerge(items) {
      const key = it => [it.date, it.detail, (it.workers || []).slice().sort().join(','), (it.chemList || []).join(','), !!it.ongoing, it.date_to || ''].join('|');
      for (let i = 0; i < items.length; i++) { const a = items[i]; if (a.type !== 'activity' || a.group !== 'ฉีดยา' || chTanks(a.quantity)) continue;
        for (let j = items.length - 1; j > i; j--) { const b = items[j]; if (b.type === 'activity' && b.group === 'ฉีดยา' && !chTanks(b.quantity) && key(a) === key(b)) {
          a.plots = [...new Set([...(a.plots || []), ...(b.plots || [])])]; a.unsure = [...new Set([...(a.unsure || []), ...(b.unsure || [])])]; items.splice(j, 1); } } }
    }
    // 3) แก้ง่าย ๆ ทำในเครื่องเลย ไม่ส่ง AI (AI สร้างชุดใหม่ทั้งชุดแล้วพลาดจุดอื่น): "X ยังไม่ได้ฉีด/เอา X ออก" · "ใช้ไป 3 ลิตร" · "3 ถัง"
    function chLocalEdit(txt) {
      const last = chat.msgs.slice(0, -1).reverse().find(m => m.ai);
      if (!last || last.state !== 'draft' || !chLive(last) || !(last.items || []).length) return false; // รีวิวก้อน 9: การ์ดของวันก่อน ไม่แก้ในเครื่อง
      const T = String(txt || '').trim(), pn = id => (gData.plots.find(p => p.plot_id === id) || {}).plot_name || id;
      const inDraft = [...new Set(last.items.flatMap(it => it.plots || []))];
      const done = (items, say) => { last.state = 'old'; chat.msgs.push({ ai: true, day: todayISO(), t: say + ' · ตรวจอีกรอบนะครับ', items, ask: (last.ask || []).filter(q => !(/ถัง/.test(q.q || '') && items.every(it => it.group !== 'ฉีดยา' || chTanks(it.quantity)))), state: 'draft', local: true }); return true; };
      const copy = () => JSON.parse(JSON.stringify(last.items));
      if (T.length <= 60 && /ออก|ยังไม่ได้|ไม่ได้\s*(ฉีด|ทำ|ใส่|ไป|ลง)|ไม่รวม|ไม่ใช่แปลง/.test(T) && !/เพิ่ม|ด้วย/.test(T)) {
        const s = chSaidPlots(T), ex = s.exact.filter(id => inDraft.includes(id)), ids = ex.length ? ex : s.fuzzy.filter(id => inDraft.includes(id)); // ชื่อตรงก่อน (สะกดใกล้ "ขวาใน"≈"ขวาถนน" เคยลบทั้งคู่)
        if (ids.length && ids.length < inDraft.length) {
          const items = copy().map(it => { if (Array.isArray(it.plots)) it.plots = it.plots.filter(p => !ids.includes(p)); return it; }).filter(it => !Array.isArray(it.plots) || it.plots.length || !['activity', 'finish', 'cancel'].includes(it.type));
          return done(items, `เอา ${ids.map(pn).join(', ')} ออกแล้ว เหลือ ${[...new Set(items.flatMap(it => it.plots || []))].map(pn).join(', ')}`);
        }
      }
      const sp = last.items.filter(it => it.type === 'activity' && it.group === 'ฉีดยา');
      if (sp.length !== 1) return false;
      const tk = /^(?:ใช้|ฉีด|ไป|แค่|ได้|เป็น|แก้|รวม|ทั้งหมด|\s)*([\d.]+)\s*ถัง\s*(?:พอ|ครับ|ค่ะ|นะ|เอง|\s)*$/.exec(T);
      const cw = (sp[0].chemList || []).flatMap(n => { const w = chemShort(n); return [w, w.slice(0, 5), w.slice(0, 4)]; }).filter(Boolean).sort((a, b) => b.length - a.length);
      let rest = T.replace(CH_AMT_RE, ''); cw.forEach(w => { rest = rest.split(w).join(''); });
      const am = !tk && CH_AMT_RE.test(T) && rest.replace(/ใช้|ไป|แค่|พอ|ครับ|ค่ะ|นะ|เอง|จริง|ได้|เป็น|แก้|ยา|รวม|ทั้งหมด|\s/g, '') === '';
      if (!tk && !am) return false;
      const items = copy(), it = items.find(x => x.type === 'activity' && x.group === 'ฉีดยา');
      if (tk) { it.quantity = num(tk[1]) + ' ถัง'; delete it.qtyFrom; chSpray(it); return done(items, `แก้เป็น ${it.quantity}`); }
      const q0 = it.quantity; chChemTanks([it], [T], true); if (it.quantity === q0 && !it.qtyFrom) return false;
      return done(items, `แก้เป็น ${it.quantity} (${it.qtyFrom})`);
    }
    const chTanks = q => { const m = /([\d.]+)\s*ถัง/.exec(String(q || '')); return m ? num(m[1]) : 0; };
    function chSpray(it) {
      if (!it || it.type !== 'activity' || it.group !== 'ฉีดยา') return;
      const t = chTanks(it.quantity), byName = n => invItem(n) || chemInv({ match: [String(n).replace(/\s*\d+\s*เอสแอล.*$/, '').trim() || n] });
      let src = '', ft = '', list = [];
      it.unsure = (it.unsure || []).filter(k => k !== 'chems');
      const said = (Array.isArray(it.chems) ? it.chems : []).map(n => String(n || '').trim()).filter(Boolean);
      if (said.length) { src = 'user'; list = said.map(n => byName(n) || { name: n });
        // กลูโฟ = ยาฆ่าไม่เลือกพืช ใช้รอบไร่เท่านั้น → ลงเป็นฉีดหญ้ารอบไร่ · ตอบชิปว่าผสมฟอร์ซาซิน → เติมให้
        if (list.some(x => x.name === EDGE_MIX[0]) && !/รอบไร่|ขอบแปลง/.test(String(it.detail || ''))) it.detail = 'ฉีดหญ้ารอบไร่';
        if (list.some(x => x.name === EDGE_MIX[0]) && !list.some(x => x.name === EDGE_MIX[1]) && chForxa() === 'yes') list.push(invItem(EDGE_MIX[1]) || { name: EDGE_MIX[1] });
      }
      else if (/รอบไร่|ขอบแปลง/.test(String(it.detail || '') + String(it.remark || ''))) { src = 'edge'; ft = 'หญ้ารอบไร่'; list = EDGE_MIX.map(n => invItem(n) || { name: n }); }
      else {
        const p = chPlot((it.plots || [])[0]) || {}, d = String(it.detail || '') + ' ' + String(it.remark || '');
        const id = /ตอ/.test(p.cane_type || '') ? 'ratoon' : /รอบ\s*2|คุม\s*\+?\s*ฆ่า/.test(d) ? 'new2' : 'new1';
        const f = chemFmList().find(x => x.id === id);
        if (f) { src = 'formula'; ft = f.t; list = chemFmItems(f).map(c => chemInv(c) || { name: c.name }); it.unsure.push('chems'); }
      }
      if (it.dropChem) list = list.filter(x => !it.dropChem.includes(x.name));
      it.chemSrc = src; it.chemFt = ft; it.chemList = list.map(x => x.name);
      it.chemMiss = list.filter(x => !(num(x.per_tank) > 0)).map(x => x.name);
      it.usage = t ? list.filter(x => num(x.per_tank) > 0).map(x => ({ name: x.name, qty: r3(num(x.per_tank) * t) })) : [];
    }
    // คำตอบชิป "ผสมฟอร์ซาซินด้วยไหม?" ในข้อความล่าสุด 6 ข้อความ: 'yes' / 'no' / ''
    function chForxa() {
      for (const m of chat.msgs.slice(-6).filter(m => m.me).reverse()) { const t = m.t || ''; // คำตอบล่าสุดชนะ (เดิมเจอ "กลูโฟอย่างเดียว" ที่ไหนก็ได้ = no เสมอ)
        if (/→\s*กลูโฟอย่างเดียว/.test(t)) return 'no'; if (/→\s*ผสมฟอร์ซาซินด้วย/.test(t)) return 'yes'; }
      return '';
    }
    // E4: ฉีดรอบไร่ + พิมพ์ชื่อพื้นที่ (เช่น "ยายเวียน") โดยไม่ระบุแปลงย่อย = ทุกแปลงในพื้นที่ (ลงชุดเดียว ถัง/ยานับครั้งเดียว)
    function chArea(items, txt) {
      const T = String(txt || ''), locs = {};
      (gData.plots || []).forEach(p => { const l = plotLoc(p.plot_name); (locs[l] = locs[l] || []).push(p); });
      items.forEach(it => {
        if (it.type !== 'activity' || it.group !== 'ฉีดยา' || !/รอบไร่|ขอบแปลง/.test(String(it.detail || '') + T)) return;
        Object.keys(locs).forEach(l => {
          const ps = locs[l]; if (ps.length < 2 || !T.includes(l)) return;
          const sub = ps.map(p => p.plot_name.slice(l.length).replace(/[()]/g, '').trim()).filter(Boolean);
          if (sub.some(x => T.includes(x))) return; // ระบุแปลงย่อย = ตามที่พิมพ์
          it.plots = [...new Set((it.plots || []).concat(ps.map(p => p.plot_id)))];
          it.areaAll = (it.areaAll || []).concat(l);
          if (!(it.unsure || []).includes('plots')) it.unsure = (it.unsure || []).concat('plots'); // ผู้ใช้ 16 พ.ย.: 4 ถังอาจไม่ครบทุกแปลง → ส้ม + ✕ รายแปลง
        });
      });
    }
    function chatDropPlot(mi, i, k) { const it = chat.msgs[mi].items[i]; if ((it.plots || []).length < 2) return; it.plots.splice(k, 1); chSpray(it); chatSave(); chatRender(); }
    function chatDropChem(mi, i, k) { const it = chat.msgs[mi].items[i], u = { name: (it.chemList || [])[k] }; if (!u.name) return; it.dropChem = (it.dropChem || []).concat(u.name); chSpray(it); chatSave(); chatRender(); }
    function chatNorm(it, ph) {
      if (!it || !it.type) return null;
      ph = ph || [];
      if (Array.isArray(it.plots)) it.plots = it.plots.filter(chPlot);
      it.unsure = Array.isArray(it.unsure) ? it.unsure : [];
      if (it.type === 'note' && !(it.workers || []).length) { const va = chNoteVeh(it.text); if (va) Object.assign(it, { type: 'asset_note', asset: va.name, event: /เปลี่ยน(น้ำมัน|ถ่ายน้ำมัน)|กรอง|เช็คระยะ|ถ่ายน้ำมัน/.test(it.text) ? 'บำรุง' : 'ซ่อม', detail: it.text, place: '', plates: [], amount: it.amount, state: /ทิ้งรถ|ฝากรถ|จอดไว้|รอซ่อม|ทิ้งไว้/.test(it.text) ? 'at_shop' : '' }); }
      if (it.type === 'asset_todo') { const ta = chAsset(it.asset); it.known = !!ta; if (ta) it.asset = ta.name; it.date = it.date || todayISO(); return it.asset && it.detail ? it : null; }
      if (it.type === 'asset_status') { it.known = !!chAsset(it.asset); it.date = it.date || todayISO(); return it.asset && ['at_shop', 'done'].includes(it.state) ? it : null; }
      if (it.type === 'asset_reg') {
        const ra = chAsset(it.asset); it.known = !!ra && REG_CATS.includes(ra.category);
        if (!it.known && !ra) it.newCat = it.newCat || (it.new_cat === 'Car' || it.new_cat === 'Moto' ? it.new_cat : 'Home');
        return it.asset && (it.plate || it.trailer_plate || it.expire || it.trailer_expire || it.reg_date || it.permit_no || it.permit_expire || it.vin || it.engine_no || it.model || it.weight_spec) ? it : null;
      }
      if (it.type === 'new_chem' || it.type === 'bill') {
        let idx = (Array.isArray(it.photos) ? it.photos : []).filter(k => ph[k]);
        if (!idx.length && it.type === 'new_chem') idx = ph.map((_, k) => k);
        it.photos = idx; it.photo_ids = idx.map(k => ph[k]);
        if (it.type === 'bill') return it.photo_ids.length ? it : null;
        it.name = String(it.name || '').trim(); if (!it.name) return null;
        it.unit = it.unit === 'ml' ? 'ml' : 'g'; it.pack_size = num(it.pack_size) || 1; it.qty = num(it.qty); it.per_tank = num(it.per_tank);
        it.exists = !!invItem(it.name); return it;
      }
      if (it.type === 'asset_note' || it.type === 'plot_photo') {
        let idx = (Array.isArray(it.photos) ? it.photos : []).filter(k => ph[k]);
        if (!idx.length) idx = ph.map((_, k) => k); // AI ไม่ได้ระบุเลขรูป = ใช้ทุกรูปของข้อความนั้น
        it.photos = idx; it.photo_ids = idx.map(k => ph[k]);
        if (it.type === 'plot_photo') return (it.plots || []).length && it.photo_ids.length ? it : null;
        if (!it.photo_ids.length && it.type !== 'asset_note') return null; // asset_note พิมพ์อย่างเดียวไม่มีรูปก็จดได้ (เคยถูกทิ้งเงียบ ๆ เช่น "เปลี่ยนหัวเทียน Jazz")
        if (!String(it.asset || '').trim()) return null;
        it.plates = (Array.isArray(it.plates) ? it.plates : []).filter(x => x && String(x.plate || '').trim());
        it.date = it.date || todayISO(); it.known = !!chAsset(it.asset); it.state = ['at_shop', 'done'].includes(it.state) ? it.state : '';
        it.mileage = Math.round(num(it.mileage)); it.current_mileage = Math.round(num(it.current_mileage)); // ไมล์วันทำ (ป้าย) / ไมล์ปัจจุบัน (รูปหน้าปัด) — 1 ธ.ค. 69
        if (it.date < todayISO()) it.state = ''; // งานย้อนหลัง (ป้ายเก่า) ไม่ใช่สถานะรถวันนี้ — กัน AI ใส่ "รับรถกลับแล้ว" ทับสถานะปัจจุบัน
        return it;
      }
      if (it.type === 'rain_pick') { it.date = /^\d{4}-\d{2}-\d{2}$/.test(it.date || '') ? it.date : todayISO(); it.areas = chatRainAreas(it.date); it.sel = it.areas.filter(a => a.mm >= 10).map(a => a.loc); return it; }
      if (it.type === 'add') return it.name && CH_CAT[it.category] ? it : null;
      if (it.type === 'guard') {
        it.action = it.action === 'stop' ? 'stop' : 'start'; it.date = it.date || todayISO(); it.part = it.part === 'เช้า' ? 'เช้า' : 'เย็น';
        it.workers = (Array.isArray(it.workers) ? it.workers : []).map(x => String(x).trim()).filter(Boolean); it.area = String(it.area || '').trim();
        if (it.area && it.action === 'start' && !(it.plots || []).length) { const all = (gData.plots || []).filter(p => plotLoc(p.plot_name) === it.area).map(p => p.plot_id); if (all.length) it.plots = all; } // บอกชื่อพื้นที่ = ทุกแปลงของพื้นที่ (ไม่เชื่อ AI อย่างเดียว)
        it.gid = it.gid || 'G' + Date.now();
        if (it.action === 'stop') return (it.plots || []).length || it.area ? (it.plots = it.plots || [], it) : null;
      }
      if (it.type === 'stock_in' || it.type === 'stock_count') { // ซื้อยาที่มีอยู่แล้ว / ยอดเหลือจริง (23 พ.ย. 69)
        const iv = invItem(String(it.name || '').trim()); if (!iv) return null;
        it.name = iv.name; it.packs = num(it.packs); it.ps = num(iv.pack_size) || 1; it.unit = iv.unit; it.pack_name = iv.pack_name || 'หน่วย';
        it.date = it.date || todayISO(); it.cur = num(iv.stock);
        return it.packs > 0 || (it.type === 'stock_count' && it.packs === 0) ? it : null;
      }
      if (it.type === 'soil_check') {
        it.plots = (it.plots || []).filter(chPlot); if (!it.plots.length && it.area) it.plots = (gData.plots || []).filter(p => plotLoc(p.plot_name) === it.area).map(p => p.plot_id);
        it.date = it.date || todayISO(); it.cid = it.cid || 'C' + Date.now() + Math.random().toString(36).slice(2, 5);
        try { const r = soilWx && it.plots[0] ? soilCalc(chPlot(it.plots[0])) : null; it.model_pct = r ? Math.round(r.pct * 100) : undefined; } catch (e) {}
        return it.state && (it.area || it.plots.length) ? it : null;
      }
      // 💭 ไอเดีย/สิ่งที่อ่าน/บทเรียน (Chat.gs กฎ 19) — เดิมหน้าเว็บไม่รู้จัก ถูกทิ้งเงียบตั้งแต่ 17 พ.ย. (24 พ.ย. 69) → Notes kind idea
      if (it.type === 'thought') { it.text = String(it.text || '').trim(); it.cat = String(it.cat || '').trim() || 'ไอเดีย/อ่าน';
        it.tags = (Array.isArray(it.tags) ? it.tags : []).map(x => String(x).replace(/^#/, '').trim()).filter(Boolean).slice(0, 3);
        it.date = /^\d{4}-\d{2}-\d{2}$/.test(it.date || '') && it.date <= todayISO() ? it.date : todayISO(); it.nid = it.nid || 'I' + Date.now() + Math.random().toString(36).slice(2, 5);
        return it.text ? it : null; }
      if (it.type === 'advance') { // เงินเบิกล่วงหน้า (2 ธ.ค. 69) — ไม่ใช่ค่าใช้จ่าย รอหักตอนลงบิล/จ่ายจริง
        let idx = (Array.isArray(it.photos) ? it.photos : []).filter(k => ph[k]); if (!idx.length) idx = ph.map((_, k) => k);
        it.photos = idx; it.photo_ids = idx.map(k => ph[k]); it.amount = Math.round(num(it.amount));
        it.to = String(it.to || '').trim(); it.job = String(it.job || '').trim(); it.kind = String(it.kind || '').trim() || 'อื่นๆ';
        const va = chAsset(it.asset); it.asset = va ? va.name : String(it.asset || '').trim();
        it.date = /^\d{4}-\d{2}-\d{2}$/.test(it.date || '') && it.date <= todayISO() ? it.date : todayISO();
        it.aid = it.aid || 'A' + Date.now() + Math.random().toString(36).slice(2, 5);
        return it.to || it.asset ? it : null;
      }
      if (it.type === 'note') {
        let idx = (Array.isArray(it.photos) ? it.photos : []).filter(k => ph[k]); if (!idx.length) idx = ph.map((_, k) => k);
        it.photos = idx; it.photo_ids = idx.map(k => ph[k]); it.text = String(it.text || '').trim(); it.amount = num(it.amount); it.date = it.date || todayISO();
        it.workers = (Array.isArray(it.workers) ? it.workers : [it.workers]).map(x => String(x || '').trim()).filter(Boolean); it.date_to = it.date_to && it.date_to > it.date && it.date_to <= todayISO() ? it.date_to : '';
        it.nid = it.nid || 'N' + Date.now() + Math.random().toString(36).slice(2, 5);
        // คนเดียวกัน วันเดียวกัน มีบันทึกนอกไร่อยู่แล้ว (มักจดล่วงหน้า) → การ์ดนี้แทนอันเดิม ไม่ลงซ้ำ (18 พ.ย.)
        if (!it.date_to && it.workers.length && it.keep_old !== true) { const o = (gData.notes || []).find(n => beToISO(n.date) === it.date && String(n.workers || '').split(/\s*[+,]\s*/).some(w => it.workers.includes(w)));
          if (o) { it.replace = o.note_id; it.replace_text = o.text; if (!it.shop && o.shop) it.shop = o.shop; } else delete it.replace; }
        return it.text ? it : null;
      }
      if (it.type === 'rem_done') { const r = (gData.reminders || []).find(x => x.rem_id === it.id); if (!r) return null; it.text = r.text; return it; }
      if (it.type === 'reminder') {
        it.text = String(it.text || '').trim(); it.time = /^\d{1,2}:\d{2}$/.test(it.time || '') ? it.time.padStart(5, '0') : ''; it.repeat = String(it.repeat || '').trim().replace(/^(\d{1,2})\s*เดือน$/, '$1 เดือน'); if (it.repeat === '1 เดือน') it.repeat = 'เดือน'; it.repeat = ['วัน', 'สัปดาห์', 'เดือน', 'ปี'].includes(it.repeat) || /^\d{1,2} เดือน$/.test(it.repeat) ? it.repeat : '';
        it.lead_days = Math.max(0, Math.round(num(it.lead_days))); it.rid = it.rid || 'R' + Date.now() + Math.random().toString(36).slice(2, 5);
        // เตือนตอนรับรถกลับ (23 พ.ย. 69) — ไม่มีวัน รอกด "รับรถกลับแล้ว"
        const pk = String(it.on_pickup || '').trim(), pa = pk && (gData.assets || []).find(a => a.category !== 'Worker' && (a.name === pk || eqS(a.name) === pk));
        if (pa) { it.on_pickup = pa.name; it.date = ''; it.repeat = ''; it.lead_days = 0; return it.text ? it : null; } else delete it.on_pickup;
        // นัดตามเลขไมล์ (ป้ายแขวน "ครั้งต่อไป เลขกิโลเมตรที่" · 1 ธ.ค. 69) — ไม่มีวันก็เก็บการ์ด · วันในอดีต = เดาผิด ตัดทิ้ง ไม่ตั้งซ้ำจากวันเก่า
        it.due_km = Math.max(0, Math.round(num(it.due_km)));
        if (it.due_km > 0) { if (!/^\d{4}-\d{2}-\d{2}$/.test(it.date || '') || it.date < todayISO()) { it.date = ''; it.repeat = ''; } delete it.todo; return it.text ? it : null; }
        // งานรอทำ ยังไม่มีวัน ("ค่อยเอารถสับ") — 25 พ.ย. 69 เดิมหายเพราะนัดต้องมีวัน
        if (it.todo && !/^\d{4}-\d{2}-\d{2}$/.test(it.date || '')) { it.todo = true; it.date = ''; it.repeat = ''; it.lead_days = 0; return it.text ? it : null; }
        if (/^\d{4}-\d{2}-\d{2}$/.test(it.date || '')) delete it.todo;
        return it.text && /^\d{4}-\d{2}-\d{2}$/.test(it.date || '') ? it : null;
      }
      if (it.type === 'fuel_give') {
        const to = (Array.isArray(it.to) ? it.to : [it.to]).map(x => String(x || '').trim()).filter(Boolean), r = to.some(x => x === PUMP || /สูบ|ปั๊ม|ปั้ม/.test(x)) ? { team: [PUMP], auto: false } : fuelTeamOf(to);
        it.team = r.team; it.teamAuto = r.auto; it.item = FUEL_ITEM; it.qty = num(it.qty); it.date = it.date || todayISO(); it.fid = it.fid || 'F' + Date.now() + Math.random().toString(36).slice(2, 5);
        return it.team.length && it.qty > 0 ? it : null;
      }
      if (it.type === 'cancel') {
        it.which = ['last', 'watch'].includes(it.which) ? it.which : 'ongoing';
        if (it.which === 'ongoing' && !(it.plots || []).some(pid => chCancelLogs(pid, 'ongoing').length)) it.which = 'last'; // ไม่มีงานกำลังทำ = ลบงานล่าสุดที่ตรง
      }
      if (!(it.plots || []).length) return null;
      return it;
    }
    function chatRainAreas(iso) {
      const locs = wxLocs();
      if (!wxData || wxData.key !== wxKey(locs)) { wxLoad(); return []; }
      return locs.map((l, i) => {
        const r = wxData.res[i], k = r ? r.daily.time.indexOf(iso) : -1;
        return { loc: l.loc, plots: l.plots, mm: k >= 0 ? Math.round(num(r.daily.precipitation_sum[k]) * 10) / 10 : null };
      }).filter(a => a.plots.length).sort((a, b) => (b.mm || 0) - (a.mm || 0));
    }
    function chatRainTgl(mi, i, loc, on) {
      const it = chat.msgs[mi].items[i];
      it.sel = it.sel.filter(x => x !== loc); if (on) it.sel.push(loc);
      chatSave(); chatRender();
    }
    function chatRainPlots(it) { return it.areas.filter(a => it.sel.includes(a.loc)).reduce((t, a) => t.concat(a.plots), []); }
    function chatRegSet(mi, i, k, v) { const it = chat.msgs[mi].items[i]; it[k] = String(v || '').trim(); it.unsure = (it.unsure || []).filter(x => x !== k); chatSave(); chatRender(); }
    function chatRegCat(mi, i, c) { const it = chat.msgs[mi].items[i]; it.newCat = c; chatSave(); chatRender(); }
    function chatDrop(mi, i) { const m = chat.msgs[mi]; m.items.splice(i, 1); if (!m.items.length) m.state = 'cancel'; chatSave(); chatRender(); }
    // 📝 จดเป็นบันทึกธรรมดาไว้ก่อน (23 พ.ย. 69) — แชตเข้าใจผิดแต่ผู้ใช้รีบ: เก็บข้อความเดิมคำต่อคำ + รูป ไม่ผ่าน AI
    // พูดถึงรถคันเดียว → ประวัติรถ "📝 บันทึก" · พูดถึงแปลง → บันทึกแปลง (PlotPhotos) · ไม่รู้ = บันทึกนอกไร่ · ติดป้ายให้ Claude หาเจอตอนแก้แชต
    const CHP_TAG = '⚠️ แชตเข้าใจผิด — จดธรรมดาไว้';
    function chPlainSrc(mi) {
      const txts = [];
      for (let j = mi - 1; j >= 0 && txts.length < 6; j--) {
        const x = chat.msgs[j];
        if (x.me) { txts.unshift(x.t); continue; }
        if (['plain', 'saved', 'cancel'].includes(x.state)) break;
        // คำถามกลับ = เรื่องเดียวกัน · ฉบับก่อนแก้ นับเฉพาะเมื่อข้อความถัดมาสั้น (ตอบ/แก้) — 24 พ.ย. 69 เรื่องใหม่ยาว ๆ เคยดึงเรื่อง Jazz มารวม
        if ((x.ask || []).length || (x.state === 'old' && String((chat.msgs[j + 1] || {}).t || '').length <= 30)) continue;
        break;
      }
      const m = chat.msgs[mi], items = m.items || [];
      const text = txts.filter(t => t && t !== 'ส่งรูป').join('\n');
      const photos = [...new Set([...((chat.pics && chat.pics.ids) || []), ...items.flatMap(it => it.photo_ids || [])])].filter(Boolean);
      const all = text + ' ' + items.map(it => it.asset || '').join(' ');
      const vs = (gData.assets || []).filter(a => a.category && a.category !== 'Worker').filter(a => { const nm = String(a.name), sh = eqS(nm);
        return all.includes(nm) || (sh && sh.length > 2 && all.toLowerCase().includes(sh.toLowerCase())) || Object.keys(AS_BRAND).some(b => nm.toLowerCase().includes(b) && AS_BRAND[b].test(all)); });
      const said = chSaidPlots(text), pl = [...new Set([...(said.exact.length ? said.exact : said.fuzzy), ...items.flatMap(it => Array.isArray(it.plots) ? it.plots : [])])].filter(id => chPlot(id));
      const date = chatDate || todayISO();
      if (vs.length === 1) return { kind: 'veh', name: vs[0].name, where: 'ประวัติรถ ' + eqS(vs[0].name), text, photos, date };
      if (pl.length && pl.length <= 6) return { kind: 'plot', plots: pl, where: 'บันทึกแปลง ' + pl.map(id => (chPlot(id) || {}).plot_name || id).join(', '), text, photos, date };
      return { kind: 'note', where: 'บันทึกทั่วไป (นอกไร่)' + (vs.length > 1 ? ' — พูดถึงรถหลายคัน' : ''), text, photos, date };
    }
    function chatPlainAsk(mi, on) { const m = chat.msgs[mi]; if (!m || chatBusy) return; m.plainAsk = on; chatRender(); }
    function chatPlain(mi) {
      const m = chat.msgs[mi]; if (!m || chatBusy || m.state === 'plain') return;
      const s = chPlainSrc(mi); if (!s.text && !s.photos.length) return alert('ไม่มีข้อความให้จด');
      const body = CHP_TAG + ' · ' + (s.text || 'ส่งรูป');
      m.prid = m.prid || 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const op = s.kind === 'veh' ? { fn: 'asset', asset: s.name, event: 'บันทึก', detail: body, date: isoToBE(s.date), photo_ids: s.photos, plates: [], state: '' }
        : s.kind === 'plot' ? { fn: 'plotphoto', plotIds: s.plots, photo_ids: s.photos, date: isoToBE(s.date), diagnosis: '📝 บันทึก', note: body }
        : { fn: 'note', id: 'N' + m.prid, p: { text: body, amount: 0, shop: '', date: s.date, photo_ids: s.photos, workers: '' } };
      chatBusy = true; m.saving = true; chatSave(); chatRender();
      callApi('chatApply', [[op], m.prid]).then(d => { m.state = 'plain'; m.plainAsk = false; m.plain = { where: s.where, text: s.text, at: hhmm(Date.now()) }; chat.pics = null; if (chatDate) { chatDate = ''; chatPvRender(); } init(d); })
        .catch(e => alert('❌ จดไม่ได้: ' + e.message + '\nกดอีกครั้งได้ ระบบกันไม่ให้ลงซ้ำ'))
        .finally(() => { chatBusy = false; m.saving = false; chatSave(); chatRender(); });
    }
    function chPlainHtml(mi, live) {
      const m = chat.msgs[mi];
      if (!m.plainAsk) {
        return `<div class="d-flex gap-2 px-3 pb-2"><button type="button" class="chp-btn flex-fill m-0" style="min-height:44px;font-size:14px" onclick="chatPlainAsk(${mi},true)" ${live ? '' : 'disabled'}>📝 จดธรรมดาไว้ก่อน</button><button type="button" class="chp-btn m-0" style="width:auto;min-height:44px;font-size:14px;padding:8px 14px;border-style:solid;border-color:#C9DDD0;color:#1F5E3B;background:#F4FAF6" onclick="openChatRuleFromMsg(${mi})" ${live ? '' : 'disabled'}>🧠 สอนคำ</button></div>`;
      }
      const s = chPlainSrc(mi);
      return `<div class="chp-box">จะลงที่ <b>${esc(s.where)}</b>${s.photos.length ? ` · รูป ${s.photos.length}` : ''} — ข้อความเดิมคำต่อคำ ไม่ลงงาน/สต็อก (การ์ดข้างบนไม่บันทึก)<div class="chp-txt">${esc(s.text || 'ส่งรูป')}</div></div>
        <div class="ch-acts" style="padding-top:0"><button type="button" class="btn btn-light flex-fill" onclick="chatPlainAsk(${mi},false)" ${live ? '' : 'disabled'}>ไม่ใช่</button>
        <button type="button" class="btn btn-warning fw-bold" style="flex:2" onclick="chatPlain(${mi})" ${live ? '' : 'disabled'}>${m.saving ? '⏳ กำลังจด…' : '📝 จดธรรมดาเลย'}</button>
        <button type="button" class="chp-btn m-0" style="width:auto;min-height:44px;font-size:14px;padding:8px 14px;border-style:solid;border-color:#C9DDD0;color:#1F5E3B;background:#F4FAF6" onclick="openChatRuleFromMsg(${mi})" ${live ? '' : 'disabled'}>🧠 สอนคำ</button></div>`;
    }
    function chatCancel(mi) { delete chat.msgs[mi].cfm; chat.msgs[mi].state = 'cancel'; chat.pics = null; chatSave(); chatRender(); }
    function chatCancelAsk(mi) { chat.msgs[mi].cfm = 1; chatRender(); }
    function chatCancelNo(mi) { delete chat.msgs[mi].cfm; chatRender(); }
    function chatClear() { if (!confirm('ล้างข้อความในแชต? (งานที่บันทึกแล้วไม่หาย)')) return; chat = { msgs: [] }; chatSave(); chatRender(); }
    function chatDays(d1, d2) {
      const days = [];
      for (let t = new Date(d1 + 'T00:00:00'); days.length < 32; t.setDate(t.getDate() + 1)) {
        const iso = `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; if (iso > d2) break; days.push(iso);
      }
      return days;
    }
    // รถจ้างจากแชต {by, unit, rate, qty: {plot_id: n}} → payload.hire (จำนวนเรียงตามแปลง)
    function chHire(a) {
      const x = a && a.hire; if (!x || typeof x !== 'object') return null;
      const u = HIRE_U.includes(x.unit) ? x.unit : 'ชม.', qm = x.qty && typeof x.qty === 'object' ? x.qty : {};
      const q = (a.plots || []).map((id, i) => num(qm[id] != null ? qm[id] : (i === 0 && typeof x.qty !== 'object' ? x.qty : 0)));
      return { by: String(x.by || '').trim(), u, r: u === 'เหมา' ? 0 : num(x.rate), q };
    }
    function chatOps(items) {
      const ops = [];
      items.forEach(it => {
        let a = it;
        if (it.type === 'rain_pick') {
          const ids = chatRainPlots(it); if (!ids.length) return;
          a = { type: 'activity', group: 'ฝนตก', plots: ids, date: it.date };
        }
        if (a.type === 'activity') {
          const rain = a.group === 'ฝนตก';
          const base = { plotIds: a.plots, activity_group: a.group, activity_detail: a.detail || (rain ? 'น้ำฝนธรรมชาติ' : '-'),
            equipment: (a.equipment || []).join(', ') || '-', quantity: a.quantity || '-',
            operator: rain ? 'ธรรมชาติ' : ((a.workers || []).join(' + ') || 'ไม่ระบุ'), remark: a.remark || '', is_ongoing: !!a.ongoing };
          if ((a.usage || []).length) base.usage = a.usage.map(u => ({ name: u.name, qty: u.qty }));
          const hr = chHire(a); if (hr) { base.hire = hr; if (a.group === 'รถไถเตรียมดิน/บำรุง' && base.equipment === '-') base.equipment = 'รถจ้าง' + (hr.by ? ' ' + hr.by : ''); }
          const d1 = a.date || todayISO(), d2 = a.date_to && a.date_to > d1 ? a.date_to : '';
          // ทำต่อจากงานที่ "กำลังทำ" กลุ่มเดียวกัน แล้วบอกว่าเสร็จ (17 พ.ย. 69 "หำผันฉีดรอบไร่ 3 ถัง 90 วา สะเดา เสร็จ") → ปิดงานเก่าให้ด้วย ไม่ย้ายวันงานเก่า
          if (!a.ongoing) a.plots.forEach(pid => { const og = chOg(pid); if (og && og.activity_group === a.group) ops.push({ fn: 'finish', log_id: og.log_id, keep: true, date: isoToBE(a.date || todayISO()) }); });
          if (!d2) return ops.push({ fn: 'act', p: { ...base, custom_date: isoToBE(d1) } });
          const days = chatDays(d1, d2), rng = `${thDate(d1)}–${thDate(d2)}`;
          days.forEach((d, k) => {
            const last = k === days.length - 1;
            ops.push({ fn: 'act', p: { ...base, custom_date: isoToBE(d), is_ongoing: last ? base.is_ongoing : false, quantity: k ? '-' : base.quantity, hire: k ? undefined : base.hire, usage: k ? undefined : base.usage,
              remark: (r => `${r ? r + ' ' : ''}(ช่วง ${rng} วันที่ ${k + 1}/${days.length})`)(dayRmk(base.remark, last)) } });
          });
        } else if (a.type === 'finish') {
          a.plots.forEach(pid => { const og = chOg(pid); if (og) ops.push({ fn: 'finish', log_id: og.log_id, date: isoToBE(a.date || todayISO()), keep: og.activity_group === 'ฉีดยา' || items.some(x => x.type === 'activity' && x.group === og.activity_group && (x.plots || []).includes(pid)) }); });
        } else if (a.type === 'cancel') {
          if (a.which === 'watch') a.plots.forEach(pid => chCancelWatch(pid, a.reason).forEach(w => ops.push({ fn: 'unwatch', watch_id: w.watch_id })));
          else a.plots.forEach(pid => chCancelLogs(pid, a.which, a).forEach(l => ops.push({ fn: 'cancel', log_id: l.log_id })));
        } else if (a.type === 'damage') (a.plots || []).forEach(pid => ops.push({ fn: 'dmg', p: { plot_id: pid, type: dmgT(a.kind)[0], date: isoToBE(a.date || todayISO()), rai: num(a.rai), note: a.note || '' } }));
        else if (a.type === 'guard') {
          if (a.action === 'stop') chGuards(a).forEach(g => ops.push({ fn: 'guardend', guard_id: g.guard_id, end: isoToBE(a.date || todayISO()) }));
          else ops.push({ fn: 'guard', id: a.gid, p: { start: isoToBE(a.date || todayISO()), part: a.part, workers: (a.workers || []).join(', '), plot_ids: a.plots.join(','), area: a.area || '', note: a.note || '' } });
        }
        else if (a.type === 'stock_count' || a.type === 'stock_in') ops[a.type === 'stock_count' ? 'unshift' : 'push']({ fn: 'stock', mode: a.type === 'stock_count' ? 'set' : 'in', name: a.name, qty: Math.round(a.packs * a.ps * 100) / 100, date: a.date, note: a.type === 'stock_count' ? 'ยอดเหลือจริง (แชต)' : 'ซื้อเพิ่ม (แชต)' });
        else if (a.type === 'soil_check') ops.push({ fn: 'soilchk', id: a.cid, p: { area: a.area || plotLoc((chPlot(a.plots[0]) || {}).plot_name || ''), plot_ids: a.plots, state: a.state, date: a.date, model_pct: a.model_pct, note: a.note || '' } });
        else if (a.type === 'thought') ops.push({ fn: 'note', id: a.nid, p: { text: a.text, cat: a.cat, kind: 'idea', tags: a.tags, date: a.date } });
        else if (a.type === 'note' && (a.replace && ops.push({ fn: 'notedel', id: a.replace }), true)) for (let d = a.date, k = 0; d <= (a.date_to || a.date) && k < 31; d = isoAdd(d, 1), k++) ops.push({ fn: 'note', id: a.nid + (k ? '-' + k : ''), p: { text: a.text, amount: k ? 0 : a.amount, shop: a.shop || '', date: d, photo_ids: k ? [] : (a.photo_ids || []), workers: a.workers.join(' + ') } }); // หลายวัน = วันละแถว (นับวันคนงาน)
        else if (a.type === 'rem_done') ops.push({ fn: 'remdone', id: a.id });
        else if (a.type === 'advance') { if (a.amount > 0) ops.push({ fn: 'adv', id: a.aid, p: { to: a.to, kind: a.kind, asset: a.asset, job: a.job, amount: a.amount, date: a.date, photo_ids: a.photo_ids || [], note: a.note || '' } }); }
        else if (a.type === 'reminder') { if (!remDupOf(a)) ops.push({ fn: 'rem', id: a.rid, p: { text: a.text, date: a.date, time: a.time, repeat: a.repeat, lead_days: a.lead_days, todo: a.todo || undefined, on_event: a.on_pickup ? 'รับรถ:' + a.on_pickup : undefined, due_km: a.due_km || undefined } }); }
        else if (a.type === 'fuel_give') ops.push({ fn: 'fuel', id: a.fid, p: { item: a.item, qty: a.qty, team: a.team.join(' + '), date: isoToBE(a.date || todayISO()) } });
        else if (a.type === 'watch') ops.push({ fn: 'watch', plotIds: a.plots, reason: a.reason || 'ไปดูอาการ', note: a.note || '' });
        else if (a.type === 'add') ops.push({ fn: 'opt', category: a.category, name: a.name });
        else if (a.type === 'asset_todo') { if (a.known) ops.push({ fn: 'atodo', asset: a.asset, detail: a.detail || '', note: a.note || '', date: isoToBE(a.date || todayISO()) }); }
        else if (a.type === 'asset_note') { if (a.known) ops.push({ fn: 'asset', asset: a.asset.trim(), event: a.event || 'ถ่ายรูป', detail: a.detail || '', note: a.note || '', shop: a.shop || '', place: a.place || '',
          date: isoToBE(a.date || todayISO()), plates: a.plates || [], photo_ids: a.photo_ids || [], state: (a.date || todayISO()) < todayISO() ? '' : a.state || '', mileage: Number(a.mileage) || 0, current_mileage: Number(a.current_mileage) || 0, amount: Number(a.amount) || 0 }); }
        else if (a.type === 'asset_status') { if (a.known) ops.push({ fn: 'astatus', asset: a.asset.trim(), state: a.state, detail: a.detail || '', shop: a.shop || '', date: isoToBE(a.date || todayISO()) }); }
        else if (a.type === 'asset_reg') { const nw = !a.known && a.newCat; if (nw) ops.push({ fn: 'opt', category: a.newCat, name: a.asset.trim() }); if (a.known || nw) ops.push({ fn: 'reg', asset: a.asset.trim(), plate: a.plate || undefined, trailer_plate: a.trailer_plate || undefined,
          expire: a.expire ? isoToBE(a.expire) : undefined, trailer_expire: a.trailer_expire ? isoToBE(a.trailer_expire) : undefined,
          reg_date: a.reg_date ? isoToBE(a.reg_date) : undefined, permit_no: a.permit_no || undefined, permit_expire: a.permit_expire ? isoToBE(a.permit_expire) : undefined,
          vin: a.vin || undefined, engine_no: a.engine_no || undefined, model: a.model || undefined, weight_spec: a.weight_spec || undefined }); }
        else if (a.type === 'new_chem') ops.push({ fn: 'chem', name: a.name, unit: a.unit, pack_size: a.pack_size, pack_name: a.pack_name || (a.unit === 'ml' ? 'ขวด' : 'ถุง'), per_tank: a.per_tank || 0,
          note: [a.use, a.active && 'สารออกฤทธิ์ ' + a.active, a.label_dose && 'ฉลาก: ' + a.label_dose].filter(Boolean).join(' · '),
          stock_in: items.some(x => x.type === 'bill') ? 0 : r3(num(a.qty) * a.pack_size), date: isoToBE(todayISO()), photo_ids: a.photo_ids || [] });
        else if (a.type === 'plot_photo') ops.push({ fn: 'plotphoto', plotIds: a.plots, diagnosis: a.diagnosis || '', note: a.note || '', date: isoToBE(a.date || todayISO()), photo_ids: a.photo_ids || [] });
      });
      return ops;
    }
    function chatCommit(mi, after) {
      const m = chat.msgs[mi]; if (!m || m.state !== 'draft' || chatBusy) return;
      if (m.items.some(it => it.type === 'advance' && !(it.amount > 0))) return alert('เงินเบิกล่วงหน้ายังไม่มียอดเงิน — พิมพ์บอกยอด หรือกด ✕ เอาการ์ดนั้นออกก่อน');
      for (const it of m.items) { if (it.type === 'reminder') continue; if (it.date && !checkDate(it.date)) return; if (it.date_to && !checkDate(it.date_to)) return; }
      const ops = chatOps(m.items);
      if (!ops.length) return alert('ยังไม่มีรายการที่บันทึกได้');
      chRemMatch(m.items).filter(id => id !== chatRemId && !m.items.some(it => it.type === 'rem_done' && it.id === id)).forEach(id => ops.push({ fn: 'remdone', id }));
      const remId = chatRemId; if (remId && !ops.some(o => o.fn === 'remdone' && o.id === remId)) ops.push({ fn: 'remdone', id: remId }); // รีวิวก้อน 9: ปิดนัดในคำขอเดียวกัน
      m.rid = m.rid || 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); // รหัสครั้งนี้ — กดซ้ำตอนเน็ตหลุด เซิร์ฟเวอร์ไม่ลงซ้ำ
      chatBusy = true; m.saving = true; chatSave(); chatRender();
      const pkB = ops.filter(o => (o.fn === 'astatus' || o.fn === 'asset') && o.state === 'done').flatMap(o => remPick(o.asset));
      callApi('chatApply', [ops, m.rid]).then(d => { pickAlert(pkB); m.state = 'saved'; m.savedAt = hhmm(Date.now()); m.savedDay = todayISO(); m.nOps = ops.length; chat.pics = null; if (chatDate) { chatDate = ''; chatPvRender(); } if (chatRemId === remId) chatRemId = ''; if (d && d.chatDup) { m.dupNote = 'ชุดนี้บันทึกไปแล้วตอนเน็ตหลุด — ค่าที่แก้หลังจากนั้นไม่ได้บันทึก ถ้าต้องแก้ แก้ในปฏิทิน'; planToast('ℹ️ ' + m.dupNote); } init(d); if (m.items.some(it => isEdgeSpray({ activity_group: it.group, activity_detail: it.detail || '', remark: it.remark || '' }))) { const R = edgeRound(); m.after = R ? (R.left.length ? `ฉีดรอบไร่ ${R.loc} · ${edgeLine(R)}` : `ฉีดรอบไร่ ${R.loc} · ครบทุกแปลงแล้ว${R.skipped.length ? ` (ข้าม ${R.skipped.map(p => edgeSub(p.plot_name, R.loc)).join(', ')})` : ''}`) : ''; chatSave(); chatRender(); } if (after) setTimeout(after, 250); })
        .catch(e => alert('❌ บันทึกไม่ได้: ' + e.message + '\nถ้าเน็ตหลุดระหว่างรอ อาจบันทึกไปแล้ว — กดบันทึกอีกครั้งได้เลย ระบบกันไม่ให้ลงซ้ำ'))
        .finally(() => { chatBusy = false; m.saving = false; chatSave(); chatRender(); });
    }
    function chChemHtml(it, i, mi, live) {
      if (it.group !== 'ฉีดยา' || !it.chemSrc) return '';
      const t = chTanks(it.quantity), g = it.unsure.includes('chems'), sum = {};
      const low = [];
      const rows = (it.chemList || []).map((n, k) => { const iv = invItem(n) || {}, u = (it.usage || []).find(x => x.name === n);
        if (u && iv.name && num(iv.stock) - u.qty < 0) low.push(`${esc(n)} เหลือ ${esc(qtyPk(Math.max(0, num(iv.stock)), n))}`);
        return `<div class="ch-chem"><span class="${g ? 'ch-guess' : ''}">${esc(n)}</span><b>${u ? esc(qtyPk(u.qty, n)) : ''}</b>${live ? `<button type="button" class="ch-cx" aria-label="เอาออก" onclick="chatDropChem(${mi},${i},${k})">✕</button>` : ''}</div>`; }).join('')
        + (low.length ? `<div class="ch-warn">สต็อกไม่พอ: ${low.join(' · ')} — บันทึกแล้วจะติดลบ (ยังบันทึกได้)</div>` : '');
      const area = (it.areaAll || []).length && (it.plots || []).length > 1 ? `<div class="ch-cn" style="color:#8A5A0B">ใส่ทุกแปลงใน${esc(it.areaAll.join(', '))}ไว้ก่อน — แปลงไหนไม่ได้ฉีดรอบ แตะ ✕ ออก · ถังและยานับครั้งเดียว</div>` : '';
      const pl = (it.areaAll || []).length && live ? `<div class="ch-row"><span>แปลงที่ฉีดรอบ</span><b></b></div><div class="ch-chems">${area}${(it.plots || []).map((id, k) =>
        `<div class="ch-chem"><span class="ch-guess">${esc((chPlot(id) || {}).plot_name || id)}</span>${it.plots.length > 1 ? `<button type="button" class="ch-cx" aria-label="เอาออก" onclick="chatDropPlot(${mi},${i},${k})">✕</button>` : ''}</div>`).join('')}</div>` : '';
      const note = !t ? 'ใส่จำนวนถังก่อน แล้วจะคิดยาให้' : it.chemSrc === 'user' ? '' : `ตามสูตร${esc(it.chemFt)} · ${r1(t)} ถัง${g ? ' · เดาจากชนิดอ้อย ตรวจก่อนบันทึก' : ''}`;
      const miss = (it.chemMiss || []).length ? `<div class="ch-warn">ยังไม่รู้อัตราต่อถังของ ${it.chemMiss.map(esc).join(', ')} — ไม่ตัดสต็อกตัวนี้</div>` : '';
      return pl + `<div class="ch-row"><span>ยา</span><b style="font-weight:400;color:#5D6B62;font-size:13px">${t && (it.usage || []).length ? 'ตัดสต็อกเมื่อบันทึก' : ''}</b></div><div class="ch-chems">${live ? '' : area}${rows}${note ? `<div class="ch-cn">${note}</div>` : ''}${miss}</div>`;
    }
    // ก้อน 7: แก้ค่าในการ์ดตรวจทีละช่อง (แตะช่องแล้วพิมพ์/เลือก) ไม่ต้องพิมพ์สั่งแชตใหม่ · ช่องที่ AI เดา = สีส้ม แก้แล้วหายส้ม
    function chEd(l, v, k, mi, i, guess, date) {
      return `<label class="ch-row ch-erow"><span>${l}</span><input class="${guess ? 'ch-guess' : ''}" ${date ? `type="date" max="${todayISO()}"` : 'type="text" placeholder="แตะใส่"'} value="${esc(v)}" onchange="chatItSet(${mi},${i},'${k}',this.value)"></label>`;
    }
    function chatItSet(mi, i, k, v) { const it = chat.msgs[mi].items[i]; v = String(v || '').trim(); if (k === 'date' && (!v || v > todayISO())) v = todayISO(); it[k] = k === 'quantity' && !v ? '-' : v; it.unsure = (it.unsure || []).filter(x => x !== k); chatSave(); chatRender(); }
    var chWkOpen = '', chPickOpen = '';
    function chPickRow(label, val, key, guess, chipsHtml, open) {
      return `<div class="ch-row ch-wk"><span>${label}</span><b class="${guess ? 'ch-guess' : ''}" onclick="chPickOpen=chPickOpen==='${key}'?'':'${key}';chatRender()" style="cursor:pointer;min-height:44px;display:inline-flex;align-items:center;gap:4px">${esc(val || 'แตะเลือก')} <u style="font-weight:500;color:#1F5E3B">${open ? 'เสร็จ' : 'แก้'}</u></b></div>`
        + (open ? `<div class="ch-chips" style="margin:4px 0 6px">${chipsHtml}</div>` : '');
    }
    function chWkHtml(it, i, mi, guess) {
      const key = mi + '_' + i, cur = it.workers || [], open = chWkOpen === key;
      const all = [...new Set(['ตัวเอง/แฟน', ...(gData.assets || []).filter(a => a.category === 'Worker').map(a => a.name), ...cur])];
      return `<div class="ch-row ch-wk"><span>คน</span><b class="${guess ? 'ch-guess' : ''}" onclick="chWkOpen=chWkOpen==='${key}'?'':'${key}';chatRender()" style="cursor:pointer;min-height:44px;display:inline-flex;align-items:center;gap:4px">${esc(cur.join(', ') || 'แตะเลือก')} <u style="font-weight:500;color:#1F5E3B">${open ? 'เสร็จ' : 'แก้'}</u></b></div>`
        + (open ? `<div class="ch-chips" style="margin:4px 0 6px">${all.map(w => `<button type="button" class="ch-chip${cur.includes(w) ? ' on' : ''}" style="min-height:44px;font-size:14px" onclick="chatWk(${mi},${i},'${qa(w)}')">${cur.includes(w) ? '✓ ' : ''}${esc(w)}</button>`).join('')}</div>` : '');
    }
    function chPlotHtml(it, i, mi, guess) {
      const key = 'plot_' + mi + '_' + i, cur = it.plots || [], open = chPickOpen === key;
      const all = gData.plots || [], lbl = cur.map(id => (chPlot(id) || { plot_name: id }).plot_name).join(', ');
      const chips = all.map(p => `<button type="button" class="ch-chip${cur.includes(p.plot_id) ? ' on' : ''}" style="min-height:44px;font-size:14px" onclick="chatArrToggle(${mi},${i},'plots','${qa(p.plot_id)}')">${cur.includes(p.plot_id) ? '✓ ' : ''}${esc(p.plot_name)}</button>`).join('');
      return chPickRow('แปลง', lbl, key, guess, chips, open);
    }
    function chEqHtml(it, i, mi, guess) {
      const key = 'eq_' + mi + '_' + i, cur = it.equipment || [], open = chPickOpen === key;
      const all = [...new Set([...(gData.assets || []).filter(a => a.category !== 'Worker').map(a => a.name), ...cur])];
      const chips = all.map(eq => `<button type="button" class="ch-chip${cur.includes(eq) ? ' on' : ''}" style="min-height:44px;font-size:14px" onclick="chatArrToggle(${mi},${i},'equipment','${qa(eq)}')">${cur.includes(eq) ? '✓ ' : ''}${esc(eqS(eq))}</button>`).join('');
      return chPickRow('รถ/เครื่อง', eqS(cur.join(', ')), key, guess, chips, open);
    }
    function chAssetPickHtml(it, i, mi, guess) {
      const key = 'asset_' + mi + '_' + i, cur = it.asset || '', open = chPickOpen === key;
      const all = [...new Set([...(gData.assets || []).filter(a => a.category !== 'Worker').map(a => a.name), cur].filter(Boolean))];
      const chips = all.map(a => `<button type="button" class="ch-chip${cur === a ? ' on' : ''}" style="min-height:44px;font-size:14px" onclick="chatAssetPick(${mi},${i},'${qa(a)}')">${cur === a ? '✓ ' : ''}${esc(a)}</button>`).join('');
      return chPickRow('รถ', cur, key, guess, chips, open);
    }
    function chatWk(mi, i, w) { const it = chat.msgs[mi].items[i], a = it.workers || []; it.workers = a.includes(w) ? a.filter(x => x !== w) : a.concat(w); it.unsure = (it.unsure || []).filter(x => x !== 'workers'); chatSave(); chatRender(); }
    function chatArrToggle(mi, i, k, v) { const it = chat.msgs[mi].items[i], a = it[k] || []; it[k] = a.includes(v) ? a.filter(x => x !== v) : a.concat(v); it.unsure = (it.unsure || []).filter(x => x !== k); chatSave(); chatRender(); }
    function chatAssetPick(mi, i, v) { const it = chat.msgs[mi].items[i]; it.asset = v; it.known = !!chAsset(v); it.unsure = (it.unsure || []).filter(x => x !== 'asset'); chPickOpen = ''; chatSave(); chatRender(); }
    // การ์ดเรียงเป็นกลุ่ม งานที่ทำ → นัด → รอทำ (25 พ.ย. 69: ข้อความจดงาน = วันนี้ทำอะไร ที่ไหน เสร็จไหม + นัดต่อ + รอทำ) · มีกลุ่มเดียวไม่ขึ้นหัว
    const chGrp = it => it.type === 'reminder' ? (it.todo ? 2 : 1) : 0;
    function chGroupHtml(m, mi, live) {
      const G = [...new Set(m.items.map(chGrp))], hd = ['งานที่ทำ', 'นัด', 'รอทำ · ยังไม่มีวัน'];
      return m.items.map((it, i) => (G.length > 1 && (i === 0 || chGrp(m.items[i - 1]) !== chGrp(it)) ? `<div class="ch-grp">${hd[chGrp(it)]}</div>` : '') + chItemHtml(it, i, mi, live)).join('');
    }
    // ฉีดรอบไร่ในการ์ด: รอบนี้เหลือแปลงไหน ยาพอไหม (นับงานในการ์ดที่ยังไม่บันทึกเป็นฉีดแล้ว + ตัดยา · ซื้อยาสูตรรอบไร่ก็บอกว่าพอกี่ถัง)
    function chEdgeHtml(items) {
      const sp = items.filter(it => it.type === 'activity' && it.group === 'ฉีดยา' && /รอบไร่|ขอบแปลง/.test((it.detail || '') + (it.note || '')) && !(it.date > todayISO()));
      const add = {}; items.filter(it => (it.type === 'stock_in' || it.type === 'stock_count') && EDGE_MIX.includes(it.name)).forEach(it => { add[it.name] = it.type === 'stock_in' ? (add[it.name] || 0) + it.packs * it.ps : it.packs * it.ps - it.cur; }); // ซื้อเข้า = บวก · บอกยอดเหลือ = ส่วนต่าง
      const rem = items.some(it => it.type === 'reminder' && /ฉีด/.test(it.text || '') && /รอบไร่|ขวา|ซ้าย|กล้วย/.test(it.text || ''));
      if (!sp.length && !Object.keys(add).length && !rem) return '';
      const R = edgeRound({ rems: items.filter(it => it.type === 'reminder').map(it => it.text), done: sp.flatMap(it => it.plots || []), used: sp.reduce((a, it) => a + (chTanks(it.quantity) || 0), 0), add });
      const L = edgeLine(R); if (!L) return '';
      return `<div class="ch-edge${R.short > 0 ? ' is-short' : ''}"><b>ฉีดรอบไร่ ${esc(R.loc)}</b> · ${esc(L)}${R.short > 0 && R.buy.length ? `<br>ควรซื้อเพิ่ม: ${esc(R.buy.join(' · '))}` : ''}</div>`;
    }
    // ไมล์ตอนนี้ของรถในนัดตามไมล์: รูปหน้าปัดในการ์ดชุดเดียวกันก่อน → ไมล์ล่าสุดของรถในแอป · รถ = ชื่อรถที่อยู่ในข้อความนัด (ชุดนี้มีรถคันเดียว = คันนั้น)
    function chCurKm(it, mi) {
      const tx = String(it.text || '').toLowerCase(), hit = n => n && (tx.includes(String(n).toLowerCase()) || (eqS(n) && tx.includes(eqS(n).toLowerCase())));
      const notes = (((chat.msgs[mi] || {}).items) || []).filter(x => x.type === 'asset_note' && x.current_mileage > 0);
      const n = notes.find(x => hit(x.asset)) || (notes.length === 1 ? notes[0] : null);
      if (n) return { km: n.current_mileage, src: 'หน้าปัด' };
      const a = (gData.assets || []).filter(x => x.category !== 'Worker' && hit(x.name)).sort((x, y) => y.name.length - x.name.length)[0], km = vehKm(a);
      return km > 0 ? { km, src: 'ล่าสุดในแอป' } : null;
    }
    // เตือนก่อนบันทึก (ไม่บล็อก): ลงซ้ำ หมวด+แปลง+วันเดียวกัน · วันที่ย้อนหลัง >30 วัน หรือล่วงหน้า >1 วัน (ไม่ใช้กับนัด)
    function chLintHtml(it) {
      if (it.type !== 'activity' && it.type !== 'finish') return '';
      const w = [], d = it.date || todayISO(), diff = Math.round((Date.parse(d) - Date.parse(todayISO())) / 864e5);
      if (diff < -30) w.push(`วันที่ย้อนหลัง ${-diff} วัน ตรวจวันอีกครั้ง`);
      else if (diff > 1) w.push(`วันที่ล่วงหน้า ${diff} วัน (ยังไม่ถึง) ตรวจวันอีกครั้ง`);
      if (it.type === 'activity' && it.group !== 'ฝนตก') {
        const be = isoToBE(d), dup = (it.plots || []).filter(pid => (gData.activities || []).some(a => a.plot_id === pid && a.activity_group === it.group && String(a.timestamp).split(' ')[0] === be));
        if (dup.length) w.push(`อาจลงซ้ำ: ${dup.map(pid => (chPlot(pid) || { plot_name: pid }).plot_name).join(', ')} มีงาน${it.group === 'รถไถเตรียมดิน/บำรุง' ? 'รถไถ' : it.group}วันนี้อยู่แล้ว`);
      }
      return w.map(x => `<div class="ch-warn">⚠️ ${esc(x)}</div>`).join('');
    }
    function chItemHtml(it, i, mi, live) {
      const pn = ids => (ids || []).map(id => (chPlot(id) || { plot_name: id }).plot_name).join(', ');
      const un = k => it.unsure.includes(k);
      const row = (l, v, k) => v ? `<div class="ch-row"><span>${l}</span><b class="${un(k) ? 'ch-guess' : ''}">${esc(v)}${un(k) ? ' ?' : ''}</b></div>` : '';
      const dt = d => !d || d === todayISO() ? 'วันนี้' : thDate(d);
      let h = '';
      if (it.type === 'activity') {
        const g = it.group === 'รถไถเตรียมดิน/บำรุง' ? 'รถไถ' : it.group;
        h = `<div class="ch-t">${CH_ICON[it.group] || '📝'} ${esc(g)}${it.detail && it.detail !== '-' && it.group !== 'ฝนตก' ? ' · ' + esc(it.detail) : ''}${it.ongoing ? ' <span class="st-pill doing">⏳ กำลังทำ</span>' : ''}</div>`
          + (live && it.group !== 'ฝนตก' ? chPlotHtml(it, i, mi, un('plots')) : row('แปลง', pn(it.plots), 'plots'))
          + (live && it.group !== 'ฝนตก' ? chWkHtml(it, i, mi, un('workers')) : row('คน', (it.workers || []).join(', '), 'workers'))
          + (live && it.group !== 'ฝนตก' ? chEqHtml(it, i, mi, un('equipment')) : row('รถ/เครื่อง', eqS((it.equipment || []).join(', ')), 'equipment'))
          + (it.group === 'ฉีดยา' && !chTanks(it.quantity) ? `<div class="ch-row"><span>จำนวน</span><b class="ch-miss">ยังไม่รู้</b></div>` : '') // ช่องที่ขาด = ส้ม "ยังไม่รู้" (29 พ.ย. 69)
          + (live && it.group !== 'ฝนตก' && it.group !== 'ฉีดยา' ? chEd('จำนวน', it.quantity && it.quantity !== '-' ? it.quantity : '', 'quantity', mi, i, un('quantity')) : row('จำนวน', it.quantity && it.quantity !== '-' ? it.quantity : '', 'quantity')) + (it.qtyFrom ? `<div class="ch-cn">คิดจาก ${esc(it.qtyFrom)}</div>` : '') + chChemHtml(it, i, mi, live)
          + (h2 => h2 ? row('รถจ้าง', `${h2.by || '?'} · ${h2.u === 'เหมา' ? 'เหมา' : (h2.r ? baht(h2.r) : '?') + ' บาท/' + h2.u} · รวม ${baht(h2.q.reduce((s, q) => s + (h2.u === 'เหมา' ? q : q * h2.r), 0))} บาท`, 'hire') : '')(chHire(it))
          + (live && !it.date_to ? chEd('วันที่', it.date || todayISO(), 'date', mi, i, un('date'), 1) : row('วันที่', dt(it.date) + (it.date_to && it.date_to > (it.date || '') ? '–' + thDate(it.date_to) : ''), 'date'))
          + (live ? chEd('หมายเหตุ', it.remark || '', 'remark', mi, i, un('remark')) : row('หมายเหตุ', it.remark, 'remark'));
      } else if (it.type === 'stock_in' || it.type === 'stock_count') {
        const f = n => (Math.round(n * 10) / 10).toLocaleString('th-TH'), cnt = it.type === 'stock_count';
        const pre = cnt ? 0 : ((chat.msgs[mi] || {}).items || []).filter(x => x.type === 'stock_count' && x.name === it.name).reduce((a, x) => a + x.packs * x.ps, 0);
        const before = cnt ? it.cur : (pre || it.cur), after = cnt ? it.packs * it.ps : before + it.packs * it.ps;
        h = `<div class="ch-t">${cnt ? '⚖️ ยอดที่เหลือจริง' : '📥 ซื้อเข้าสต็อก'} · ${esc(it.name)}</div>` + row(cnt ? 'เหลือ' : 'ซื้อมา', `${f(it.packs)} ${it.pack_name}`, 'name')
          + row('ยอดหลังบันทึก', `${f(after / it.ps)} ${it.pack_name} (${f(after)} ${it.unit})`)
          + (cnt && Math.abs(it.cur - after) >= it.ps * 0.5 ? `<div class="ch-cn">ในแอปมี ${f(it.cur / it.ps)} ${it.pack_name} → ปรับเป็น ${f(it.packs)}</div>` : '');
      } else if (it.type === 'soil_check') {
        h = `<div class="ch-t">🟫 ผลดูดินหน้างาน</div>` + row('พื้นที่', it.area || pn(it.plots)) + row('สภาพ', it.state) + row('วันที่', dt(it.date))
          + (it.model_pct !== undefined ? `<div class="ch-cn">แอปคำนวณไว้ ~${it.model_pct}% · จดไว้ใช้ปรับตัวคิด และแชตจะเชื่อผลหน้างานนี้ 3 วัน (ถ้าไม่มีฝนเพิ่ม)</div>` : '');
      } else if (it.type === 'thought') {
        h = `<div class="ch-t">💭 จดความคิด / สิ่งที่อ่าน</div>` + row('ข้อความ', it.text) + row('แท็ก', it.tags.map(x => '#' + x).join(' ')) + row('วันที่', dt(it.date))
          + '<div class="ch-cn">ลงปฏิทินวันนั้น (💭) ไม่ลงบัญชีไร่</div>';
      } else if (it.type === 'note') {
        h = `<div class="ch-t">🏠 นอกไร่ (ไม่ลงบัญชีไร่)</div>` + row('เรื่อง', it.text) + row('คน', it.workers.join(' + ')) + row('เงิน', it.amount ? baht(it.amount) + ' บาท' : '') + row('ร้าน/ที่', it.shop)
          + row('วันที่', it.date_to ? `${dt(it.date)} – ${dt(it.date_to)} (${dayDiff(it.date, it.date_to) + 1} วัน)` : dt(it.date)) + (it.replace ? `<div class="ch-cn" style="color:#B26A00">แทนบันทึกเดิมวันเดียวกัน: "${esc(it.replace_text)}" (ไม่ลงซ้ำ)</div>` : '') + (it.workers.length ? '<div class="ch-cn">นับวันทำงานในสรุปคนงาน (ก๊อปส่ง LINE)</div>' : '');
      } else if (it.type === 'advance') {
        const th = ((chat.msgs[mi] || {}).th || []), shown = (it.photos || []).map(k => th[k]).filter(Boolean);
        h = `<div class="ch-t">💸 เงินเบิกล่วงหน้า</div>` + thImgs(shown) + row('เบิกให้', it.to, 'to') + row('รถ', it.asset ? eqS(it.asset) : '', 'asset') + row('ประเภท', ['เบิกล่วงหน้า', it.kind].filter(Boolean).join(' · '), 'kind') + row('งาน', it.job, 'job')
          + (it.amount > 0 ? row('จำนวน', baht(it.amount) + ' บาท', 'amount') : `<div class="ch-row"><span>จำนวน</span><b class="ch-miss">ยังไม่รู้</b></div>`) + row('วันที่โอน', dt(it.date), 'date')
          + `<div class="ch-cn">${shown.length ? 'แนบสลิปแล้ว' : 'ยังไม่มีสลิป — แนบรูปสลิปมาตอนนี้ได้เลย (บันทึกแล้วแนบเพิ่มทีหลังยังไม่ได้)'} · ยังไม่ลงค่าใช้จ่าย (กันนับซ้ำ) · ลงบิลจริงแล้วติ๊กหัก หรือกด "หักแล้ว" ในแท็บเงิน</div>`;
      } else if (it.type === 'rem_done') {
        h = `<div class="ch-t">🔔 ปิดนัด (ทำแล้ว)</div>` + row('เรื่อง', it.text);
      } else if (it.type === 'reminder' && remDupOf(it)) {
        const d0 = remDupOf(it), w = d0.on_event && /^รับรถ:/.test(d0.on_event) ? 'ตอนรับรถกลับ' : d0.date ? calLbl(beToISO(d0.date)) : '';
        h = `<div class="ch-t" style="color:#6B736E">🔔 มีเตือนนี้อยู่แล้ว — ไม่ลงซ้ำ</div>` + row('เรื่อง', d0.text) + row('เตือนเมื่อ', w);
      } else if (it.type === 'reminder') {
        if (it.todo) h = `<div class="ch-t">📝 จดไว้ทำทีหลัง</div>` + row('เรื่อง', it.text) + `<div class="ch-cn">ขึ้นใน "รอทำ" หน้าวันนี้ · ได้วันแล้วแตะเลือกวันได้</div>`;
        else if (it.on_pickup) h = `<div class="ch-t">🔔 เตือนตอนรับรถกลับ</div>` + row('เรื่อง', it.text) + row('เตือนเมื่อ', `กด "รับรถกลับแล้ว" ${eqS(it.on_pickup)}`) + `<div class="ch-cn">ยังไม่รู้วัน — ขึ้นในหน้ารถคันนี้ และเด้งเตือนตอนรับรถกลับ</div>`;
        else if (it.due_km > 0) { // นัดตามเลขไมล์ (1 ธ.ค. 69) — ไม่ขึ้น "วันที่ผ่านไปแล้ว" เพราะไม่ได้นัดเป็นวัน
          const cur = chCurKm(it, mi), left = cur ? it.due_km - cur.km : null, f = n => Math.round(n).toLocaleString('en-US');
          h = `<div class="ch-t">🔔 นัดตามเลขไมล์</div>` + row('เรื่อง', it.text) + row('ครบกำหนด', `${f(it.due_km)} กม.`)
            + (it.date ? row('วันที่', calLbl(it.date) + (/^[ก-๙]+$/.test(calLbl(it.date)) ? ` (${thDate(it.date)})` : '')) : '')
            + (cur ? row('ไมล์ตอนนี้', `${f(cur.km)} กม.${cur.src ? ' (' + cur.src + ')' : ''}`) : '')
            + (left === null ? `<div class="ch-cn">ยังไม่รู้ไมล์ตอนนี้ — ส่งรูปหน้าปัดมาได้ แอปจะคิดระยะที่เหลือให้</div>`
              : left <= 0 ? `<div class="ch-warn" style="background:#FDECEC;color:#8A1C1C">เลยระยะมาแล้ว ${f(-left)} กม. — ควรทำเร็ว ๆ นี้</div>`
              : left <= 500 ? `<div class="ch-warn">เหลืออีก ${f(left)} กม. — ใกล้ถึงรอบแล้ว</div>`
              : `<div class="ch-cn">เหลืออีก ${f(left)} กม.</div>`);
        }
        else h = `<div class="ch-t">🔔 นัด/เตือน</div>` + row('เรื่อง', it.text) + row('วันที่', calLbl(it.date) + (/^[ก-๙]+$/.test(calLbl(it.date)) ? ` (${thDate(it.date)})` : ''))
          + row('เวลา', it.time ? it.time + ' น.' : '') + row('ซ้ำ', it.repeat ? repTxt(it.repeat) : '') + row('เตือนล่วงหน้า', it.lead_days ? leadTxt(it.lead_days) : '')
          + (it.date && it.date < todayISO() ? `<div class="ch-warn">วันที่นี้ผ่านไปแล้ว — ถ้าทำไปแล้วให้จดเป็นงานแทน</div>` : '');
      } else if (it.type === 'fuel_give') {
        const iv = invItem(it.item) || {}, after = num(iv.stock) - it.qty;
        h = `<div class="ch-t">⛽ ให้น้ำมันเครื่องพ่นยา</div>` + row('ให้ใคร', it.team.join(' + ') + (it.teamAuto ? ' (ทีมที่ฉีดด้วยกันล่าสุด)' : ''))
          + row('เบนซิน', `${r1(it.qty)} ลิตร`) + row('2T', `${r1(it.qty * fuelCap())} ฝา (ผสมไปแล้ว ไม่ตัดสต็อก)`)
          + (iv.name ? row('สต็อกเบนซินหลังให้', `${r1(Math.max(0, after))} ลิตร`) + (after < 0 ? `<div class="ch-warn">สต็อกเบนซินเหลือ ${r1(num(iv.stock))} ลิตร จะติดลบ (ยังบันทึกได้)</div>` : '') : '')
          + row('วันที่', dt(it.date)) + `<div class="ch-cn" style="margin-top:4px">ใช้ ${r1(fuelL())} ลิตร/ถัง → พอฉีด ≈ ${r1(it.qty / fuelL())} ถัง (ค่าประมาณ)</div>`;
      } else if (it.type === 'finish') {
        h = `<div class="ch-t">✅ งานเสร็จ</div>` + it.plots.map(pid => { const og = chOg(pid);
          return og ? row(esc((chPlot(pid) || {}).plot_name || pid), `${og.activity_group} · ${og.activity_detail} (เริ่ม ${String(og.timestamp).split(' ')[0]}${og.operator && og.operator !== '-' ? ' · ' + og.operator : ''})`) : `<div class="ch-warn">${esc((chPlot(pid) || {}).plot_name || pid)} ไม่มีงานที่กำลังทำ</div>`; }).join('')
          + row('วันที่เสร็จ', dt(it.date));
      } else if (it.type === 'cancel') {
        if (it.which === 'watch') h = `<div class="ch-t">🗑️ ยกเลิกฝากดู</div>` + it.plots.map(pid => { const ws = chCancelWatch(pid, it.reason);
          return ws.length ? ws.map(w => row(esc((chPlot(pid) || {}).plot_name || pid), w.reason + (w.note ? ' · ' + w.note : ''))).join('') : `<div class="ch-warn">${esc((chPlot(pid) || {}).plot_name || pid)} ไม่มีฝากดู${it.reason ? 'เรื่อง' + esc(it.reason) : ''}</div>`; }).join('');
        else h = `<div class="ch-t">🗑️ ยกเลิก (ลบออกจากประวัติ)</div>` + it.plots.map(pid => { const ls = chCancelLogs(pid, it.which, it);
          return ls.length ? ls.map(l => row(esc((chPlot(pid) || {}).plot_name || pid), `${l.activity_group} · ${l.activity_detail} (${l.timestamp})`)).join('')
            : `<div class="ch-warn">${esc((chPlot(pid) || {}).plot_name || pid)} ไม่มี${it.which === 'last' ? 'รายการ' : 'งานที่กำลังทำ'}ให้ยกเลิก</div>`; }).join('')
          + `<div class="ch-warn" style="background:#FDECEC;color:#8A1C1C">ลบแล้วกู้คืนไม่ได้ · ยาที่ตัดสต็อกไปจะคืนให้</div>`;
      } else if (it.type === 'damage') {
        const t = dmgT(it.kind);
        h = `<div class="ch-t">${t[1]} พื้นที่เสียหาย · ${esc(t[0])}</div>` + row('แปลง', pn(it.plots), 'plots') + row('วันที่เกิด', dt(it.date), 'date')
          + row('ประมาณ', num(it.rai) ? baht(it.rai) + ' ไร่' : 'ยังไม่รู้', 'rai') + row('หมายเหตุ', it.note)
          + `<div class="ch-warn" style="background:#EEF5EF;color:#1F5E3B">บันทึกแล้ววาดแนวจริงได้ที่ หน้าดูแปลง → 📍 วาดแนวบนแผนที่</div>`;
      } else if (it.type === 'guard') {
        if (it.action === 'stop') { const G = chGuards(it);
          h = `<div class="ch-t">🛡️ เลิกเฝ้าไร่</div>` + (G.length ? G.map(g => { const st = guardStat({ ...g, status: 'done', end: isoToBE(it.date || todayISO()) });
            return row(esc(guardWhere(g)), `${g.workers || ''} · เริ่ม ${thDate(st.s)} ${st.am ? 'เช้า' : 'เย็น'} · รวมค้าง ${st.nights} คืน (${st.days} วัน)`); }).join('') : `<div class="ch-warn">ไม่มีรายการเฝ้าไร่ที่ยังเฝ้าอยู่ตรงนี้</div>`) + row('วันที่เลิก', dt(it.date));
        } else { const g = { start: isoToBE(it.date || todayISO()), start_part: it.part, status: 'open' }, dup = chGuards(it);
          h = `<div class="ch-t">🛡️ เฝ้าไร่</div>` + row('คนเฝ้า', (it.workers || []).join(', ') || 'ไม่ระบุ', 'workers') + row('ที่', (it.area ? it.area + ' · ' : '') + it.plots.length + ' แปลง', 'plots')
            + `<div class="srow-s" style="padding:0 0 4px">${esc(pn(it.plots))}</div>`
            + row('เริ่ม', `${dt(it.date)} · ออก${it.part}`, 'part') + row('ถึง', 'จนกว่าจะตัด หรือสั่งเลิกเฝ้า') + row('หมายเหตุ', it.note)
            + `<div class="ch-warn" style="background:#EEF5EF;color:#1F5E3B">${esc(guardLine(g))} · หน้าวันนี้จะนับคืนให้ทุกวัน</div>`
            + (dup.length ? `<div class="ch-warn">มีคนเฝ้าที่นี่อยู่แล้ว: ${esc(dup.map(x => x.workers).join(' / '))} — บันทึกแล้วจะเป็น 2 รายการ</div>` : '');
        }
      } else if (it.type === 'watch') {
        h = `<div class="ch-t">📌 ฝากดู · ${esc(it.reason || 'ไปดูอาการ')}</div>` + row('แปลง', pn(it.plots), 'plots') + row('หมายเหตุ', it.note);
      } else if (it.type === 'add') {
        h = `<div class="ch-t">➕ เพิ่ม${CH_CAT[it.category]}</div>` + row('ชื่อ', it.name);
      } else if (it.type === 'asset_note') {
        const th = ((chat.msgs[mi] || {}).th || []), a = chAsset(it.asset);
        const shown = (it.photos || []).map(k => th[k]).filter(Boolean);
        const oldP = a ? [[(a.plate || ''), it.plates.filter(x => x.role !== 'พ่วง')[0]], [(a.trailer_plate || ''), it.plates.filter(x => x.role === 'พ่วง')[0]]]
          .filter(([o, n]) => o && n && o.replace(/\s/g, '') !== String(n.plate).replace(/\s/g, '')) : [];
        h = `<div class="ch-t">🚛 ${esc(it.event || 'ลงประวัติรถ')} · ${esc(it.asset)}${un('asset') ? ' <span class="ch-guess">?</span>' : ''}</div>` + thImgs(shown)
          + (live ? chAssetPickHtml(it, i, mi, un('asset')) : '')
          + (live ? chEd('ทำอะไร', it.detail || '', 'detail', mi, i, un('detail')) : row('ทำอะไร', it.detail, 'detail'))
          + (live ? chEd('ร้าน/ที่', it.shop || '', 'shop', mi, i, un('shop')) + (it.place ? row('สถานที่', it.place, 'place') : '') : row('ร้าน/ที่', [it.shop, it.place].filter(Boolean).join(' · '), 'shop'))
          + (live ? chEd('วันที่', it.date || todayISO(), 'date', mi, i, un('date'), 1) : row('วันที่', dt(it.date), 'date'))
          + (live ? chEd('หมายเหตุ', it.note || '', 'note', mi, i, un('note')) : row('หมายเหตุ', it.note, 'note'))
          + (it.current_mileage > 0 && it.current_mileage !== Number(it.mileage) // ไมล์วันทำ (ป้าย) กับไมล์ปัจจุบัน (หน้าปัด) แยกแถว — 1 ธ.ค. 69
            ? (Number(it.mileage) > 0 ? row('ไมล์วันทำ', Number(it.mileage).toLocaleString('en-US'), 'mileage') : '') + row('ไมล์ปัจจุบัน (หน้าปัด)', it.current_mileage.toLocaleString('en-US'), 'current_mileage')
            : Number(it.mileage) > 0 ? row('เลขไมล์', Number(it.mileage).toLocaleString('en-US'), 'mileage') : '') + (Number(it.amount) > 0 ? row('ค่าใช้จ่าย', baht(it.amount) + ' บ.') : '')
          + (it.state ? row('สถานะรถ', it.state === 'at_shop' ? 'อยู่ร้านช่าง (แท็บรถจะขึ้นไม่ว่าง)' : 'รับรถกลับแล้ว → พร้อมใช้') : '')
          + it.plates.map(x => row('ทะเบียน' + (x.role ? ' ' + x.role : ''), x.plate, 'plates')).join('')
          + (!it.plates.length && shown.length && (un('plates') || !(it.event === 'บำรุง' || Number(it.mileage) > 0 || it.current_mileage > 0)) ? `<div class="ch-warn">${un('plates') ? 'อ่านทะเบียนจากรูปไม่ชัด — พิมพ์บอกทะเบียนได้เลย' : 'ไม่เห็นทะเบียนในรูป'} (ไม่ใส่ก็บันทึกประวัติได้)</div>` : '')
          + oldP.map(([o, n]) => `<div class="ch-warn">ทะเบียนเดิมในข้อมูลรถ ${esc(o)} → จะเปลี่ยนเป็น ${esc(n.plate)} ถ้าไม่ใช่ ให้พิมพ์แก้</div>`).join('')
          + (!it.known ? `<div class="ch-warn">ไม่พบรถชื่อ "${esc(it.asset)}" ในรายการ — รายการนี้จะไม่ถูกบันทึก (พิมพ์แก้ชื่อรถ หรือเพิ่มรถก่อน)</div>` : '');
      } else if (it.type === 'asset_todo') {
        h = `<div class="ch-t">🔧 งานซ่อมค้าง · ${esc(eqS(it.asset))}</div>` + row('ต้องซ่อม', it.detail) + row('หมายเหตุ', it.note)
          + `<div class="ch-cn">ยังไม่ได้ซ่อม — ขึ้นในหน้ารถคันนี้ ติ๊ก ✓ เมื่อซ่อมแล้ว</div>` + (!it.known ? `<div class="ch-warn">ไม่พบรถชื่อ "${esc(it.asset)}" — จะไม่ถูกบันทึก</div>` : '');
      } else if (it.type === 'asset_status') {
        h = `<div class="ch-t">🚛 สถานะรถ · ${esc(it.asset)}</div>` + row('สถานะ', it.state === 'at_shop' ? 'อยู่ร้านช่าง (แท็บรถจะขึ้นไม่ว่าง)' : 'รับรถกลับแล้ว → พร้อมใช้')
          + row('ทำอะไร', it.detail) + row('ร้าน/ที่', it.shop) + row('วันที่', dt(it.date))
          + (!it.known ? `<div class="ch-warn">ไม่พบรถชื่อ "${esc(it.asset)}" ในรายการ — จะไม่ถูกบันทึก</div>` : '');
      } else if (it.type === 'asset_reg') {
        const ra = chAsset(it.asset), tr = it.trailer_plate || it.trailer_expire || (ra && ['Truck', 'Car'].includes(ra.category));
        const er = (l, k, date) => !live ? row(l, date ? (it[k] ? thDate(it[k]) : '') : it[k], k)
          : `<label class="ch-row ch-erow"><span>${l}</span><input class="${un(k) ? 'ch-guess' : ''}" ${date ? 'type="date"' : 'type="text" placeholder="แตะใส่"'} value="${esc(it[k] || '')}" onchange="chatRegSet(${mi},${i},'${k}',this.value)"></label>`;
        h = `<div class="ch-t">🪪 ต่อทะเบียน/ภาษี · ${esc(it.asset)}</div>` + er('ทะเบียน', 'plate') + er('ครบกำหนด', 'expire', 1)
          + (tr ? er('ทะเบียนพ่วง', 'trailer_plate') + er('พ่วงครบกำหนด', 'trailer_expire', 1) : '')
          + (it.reg_date ? er('วันจดทะเบียน', 'reg_date', 1) : '')
          + (it.model ? er('รุ่นรถ', 'model') : '')
          + (it.vin ? er('เลขตัวรถ', 'vin') : '')
          + (it.engine_no ? er('เลขเครื่อง', 'engine_no') : '')
          + (it.weight_spec ? er('น้ำหนัก', 'weight_spec') : '')
          + (it.permit_no ? er('ใบอนุญาตฯ', 'permit_no') : '')
          + (it.permit_expire ? er('ใบอนุญาตฯ สิ้นอายุ', 'permit_expire', 1) : '')
          + (live ? '<div class="ch-note" style="font-size:12.5px;color:#6B736E">แตะช่องเพื่อแก้ได้เลย</div>' : '')
          + (!it.known && it.newCat ? `<div class="ch-warn" style="background:#F2F7F3;color:inherit">รถใหม่ "${esc(it.asset)}" · เพิ่มเป็น<div class="ch-chips mt-1">${['Home', 'Moto', 'Car'].map(c => `<button type="button" class="ch-chip${it.newCat === c ? ' on' : ''}" ${live ? '' : 'disabled'} onclick="chatRegCat(${mi},${i},'${c}')">${c === 'Home' ? '🚗 รถส่วนตัว' : c === 'Moto' ? '🛵 มอไซค์' : '🚙 รถใช้ในไร่'}</button>`).join('')}</div></div>`
            : !it.known ? `<div class="ch-warn">"${esc(it.asset)}" ไม่ใช่รถ — เลือกชื่อรถใหม่</div>` : '');
      } else if (it.type === 'new_chem') {
        const m = chat.msgs[mi] || {}, th = m.th || [], shown = (it.photos || []).map(k => th[k]).filter(Boolean), hasBill = (m.items || []).some(x => x.type === 'bill');
        const f = n => (Math.round(n * 10) / 10).toLocaleString('th-TH');
        h = `<div class="ch-t">🧪 ยาใหม่ · ${esc(it.name)}</div>` + thImgs(shown)
          + row('ใช้ทำอะไร', it.use, 'use') + row('สารออกฤทธิ์', it.active) + row('อัตราตามฉลาก', it.label_dose)
          + row('ขนาดบรรจุ', `${it.pack_name || 'หน่วย'} ละ ${f(it.pack_size)} ${it.unit}`, 'pack_size')
          + row('ซื้อมา', hasBill ? 'ตามใบเสร็จ' : (it.qty > 0 ? `${f(it.qty)} ${it.pack_name || ''}` : ''), 'qty')
          + row('ผสมต่อถัง', it.per_tank > 0 ? `${f(it.per_tank)} ${it.unit}` : '', 'per_tank')
          + (it.per_tank > 0 ? '' : `<div class="ch-warn">ยังไม่รู้ว่าผสมกี่ ${it.unit} ต่อถัง — พิมพ์ตอบได้เลย หรือบันทึกก่อนแล้วไปแก้ที่แท็บสต็อกทีหลัง (ตัดสต็อกตามถังจะยังไม่ทำงานจนกว่าจะใส่)</div>`)
          + (it.exists ? `<div class="ch-warn">มียาชื่อนี้ในสต็อกแล้ว — จะไม่สร้างซ้ำ${!hasBill && it.qty > 0 ? ' (รับเข้าจำนวนที่ซื้อให้)' : ''}</div>` : '');
      } else if (it.type === 'bill') {
        const m = chat.msgs[mi] || {}, th = m.th || [], shown = (it.photos || []).map(k => th[k]).filter(Boolean);
        const wait = m.state === 'draft' && (m.items || []).some(x => x.type !== 'bill');
        h = `<div class="ch-t">🧾 ใบเสร็จ ${it.photo_ids.length} รูป</div>` + thImgs(shown)
          + `<div class="srow-s">${wait ? 'กดปุ่มนี้ได้เลย — ระบบจะบันทึกรายการอื่นในข้อความนี้ (เช่น ยาใหม่) ก่อน แล้วเปิดหน้าตรวจบิลให้ ยอดที่ซื้อจะเข้าสต็อกตามใบเสร็จ' : 'ส่งให้ตัวอ่านบิลเดิม ได้หน้าตรวจบิลก่อนบันทึก (ลงค่าใช้จ่าย + รับเข้าสต็อก)'}</div>`
          + `<button type="button" class="btn btn-sm btn-success mt-1" ${chatBusy ? 'disabled' : ''} onclick="chatOpenBill(${mi},${i},this)">${wait ? '💾 บันทึกยาใหม่ แล้ว ' : ''}🧾 อ่านใบเสร็จ → หน้าตรวจบิล</button>`;
      } else if (it.type === 'plot_photo') {
        const th = ((chat.msgs[mi] || {}).th || []), shown = (it.photos || []).map(k => th[k]).filter(Boolean);
        h = `<div class="ch-t">📷 รูปสภาพแปลง</div>` + thImgs(shown) + row('แปลง', pn(it.plots), 'plots')
          + row('น่าจะเป็น', it.diagnosis, 'diagnosis') + row('หมายเหตุ', it.note) + row('วันที่', dt(it.date))
          + (it.diagnosis ? `<div class="srow-s">เดาจากรูป ไม่ใช่ผลวินิจฉัยแน่นอน — ไปดูหน้างานอีกที</div>` : '');
      } else if (it.type === 'rain_pick') {
        if (!it.areas.length && live) { it.areas = chatRainAreas(it.date); it.sel = it.areas.filter(a => a.mm >= 10).map(a => a.loc); }
        const n = chatRainPlots(it).length;
        h = `<div class="ch-t">🌧️ ฝนตก · ${dt(it.date)}</div>`;
        h += it.areas.length ? `<div class="srow-s">ฝนรายพื้นที่จากพยากรณ์ (ค่าประมาณ ตกเป็นหย่อมอาจคลาด) ติ๊กให้เฉพาะ ≥ 10 มม.</div>` + it.areas.map(a =>
          `<label class="ch-area"><input type="checkbox" ${it.sel.includes(a.loc) ? 'checked' : ''} ${live ? '' : 'disabled'} onchange="chatRainTgl(${mi},${i},'${esc(a.loc).replace(/'/g, '')}',this.checked)">
            <span class="nm">${esc(a.loc)}<small>${a.plots.length} แปลง</small></span><span class="mm">${a.mm == null ? '–' : a.mm + ' มม.'}</span></label>`).join('')
          : `<div class="ch-warn">ยังโหลดพยากรณ์ฝนไม่ได้ กด "เลือกรายแปลง" แทน</div>`;
        h += `<div class="ch-row"><span>ลงฝนตก</span><b>${n} แปลง</b></div>`;
        if (live) h += `<button type="button" class="btn btn-sm btn-outline-success mt-1" onclick="openRain(chatRainPlots(chat.msgs[${mi}].items[${i}]),'${esc(it.date)}')">เลือกรายแปลง…</button>`;
      }
      h += chLintHtml(it);
      return `<div class="ch-it">${live ? `<button type="button" class="ch-x" aria-label="เอาออก" onclick="chatDrop(${mi},${i})">✕</button>` : ''}${h}</div>`;
    }
    // ===== แชตถามยืนยันให้อ่านง่าย (29 พ.ย. 69: "อ่านแล้วตอบไม่ถูกเลย") =====
    // หัวข้อความทำจากการ์ดเอง: จะจดอะไร · แก้อะไรจากอะไรเป็นอะไร · ยังขาดกี่ข้อ (ไม่ใช้ "เข้าใจว่า…" ลอย ๆ ของ AI)
    const chPN = ids => (ids || []).map(id => (chPlot(id) || { plot_name: id }).plot_name).join(', ');
    const chDayLbl = d => { const t = todayISO(); if (!d || d === t) return 'วันนี้'; if (d === isoAdd(t, -1)) return `เมื่อวาน (${thDate(d)})`; if (d === isoAdd(t, 1)) return `พรุ่งนี้ (${thDate(d)})`; return thDate(d); };
    function chLbl(it) {
      if (it.type === 'activity') return `${it.group === 'รถไถเตรียมดิน/บำรุง' ? 'รถไถ' : it.group}${it.detail && it.detail !== '-' && it.group !== 'ฝนตก' ? ' · ' + it.detail : ''}`;
      if (it.type === 'reminder') return it.todo ? `รอทำ · ${it.text}` : it.due_km > 0 && !it.date ? `นัดที่ ${it.due_km.toLocaleString('en-US')} กม. · ${it.text}` : `นัด ${chDayLbl(it.date)} · ${it.text}`;
      if (it.type === 'rem_done') return `ปิดนัด "${it.text}"`;
      if (it.type === 'advance') return `เบิกล่วงหน้า ${it.to || it.asset} ${it.amount ? baht(it.amount) + ' บ.' : ''}`;
      return it.text || it.detail || it.name || it.asset || it.type;
    }
    function chDiff(prev, cur) {
      if (!prev || !prev.length) return [];
      const key = it => it.type + '|' + (it.group || '') + '|' + (it.todo ? 't' : '') + '|' + (it.asset || it.name || ''), out = [], used = new Set();
      cur.forEach(c => { const pi = prev.findIndex((p, k) => !used.has(k) && key(p) === key(c)); if (pi < 0) { out.push('+ ' + chLbl(c)); return; } used.add(pi); const p = prev[pi];
        const f = [['แปลง', x => chPN(x.plots)], ['วันที่', x => x.type === 'reminder' && x.todo ? 'ยังไม่มีวัน' : x.date ? chDayLbl(x.date) : ''], ['จำนวน', x => x.quantity && x.quantity !== '-' ? x.quantity : ''], ['คน', x => (x.workers || []).join(', ')], ['เรื่อง', x => x.type === 'reminder' ? x.text : '']];
        f.forEach(([n, g]) => { const a = g(p), b = g(c); if (a !== b && (a || b)) out.push(`${n}: ${a || '–'} → ${b || '–'}`); }); });
      prev.forEach((p, k) => { if (!used.has(k)) out.push('− เอาออก ' + chLbl(p)); });
      return out.slice(0, 4);
    }
    function chHeadHtml(m, isLast) {
      const n = m.items.filter(it => it.type !== 'rem_done').length, asks = isLast ? (m.ask || []).length : 0, d = m.diff || [];
      const head = d.length ? `<div class="chh-t">${asks ? 'แก้แล้ว' : '<span class="chh-ok">ครบแล้ว</span> · แก้แล้ว'}</div>${d.map(x => `<div class="chh-d">${esc(x)}</div>`).join('')}`
        : `<div class="chh-t">จะจด ${n} รายการ${asks ? ` · <span class="chh-miss">ยังขาด ${asks} ข้อ</span>` : ''}</div>`;
      const rem = m.items.find(it => it.type === 'rem_done');
      const extra = String(m.t || '').trim() && !/^เข้าใจว่า/.test(String(m.t).trim()) ? `<div class="chh-n">${esc(m.t)}</div>` : '';
      return `<div class="ch-ai chh">${head}${rem && !d.length ? `<div class="chh-g">ปิดนัด "${esc(rem.text)}" ให้ด้วย</div>` : ''}${extra}</div>`;
    }
    // กล่องคำถาม: แยกจากการ์ด · ปุ่มใหญ่ · บอกตัวที่น่าจะใช่ + ที่มา · "พิมพ์เอง"
    function chAskEnrich(ask, items) {
      (ask || []).forEach(q => {
        if (/ถัง/.test(q.q || '') && !q.sug) {
          const it = items.find(x => x.type === 'activity' && x.group === 'ฉีดยา' && !chTanks(x.quantity)); if (!it) return;
          const pid = (it.plots || [])[0], edge = /รอบไร่|ขอบแปลง/.test((it.detail || '') + (it.remark || ''));
          let est = 0, why = '';
          if (pid && edge) { const B = edgeBatches(), e = edgeTanksFor(pid, B, (() => { const ex = B.filter(b => b.t && b.sum), seen = new Set(); const m = ex.reduce((a, b) => a + b.pids.reduce((s2, id, i) => seen.has(id) ? s2 : (seen.add(id), s2 + b.per[i]), 0), 0); return ex.length ? m / ex.reduce((a, b) => a + b.t, 0) : 224; })()); est = e.t; why = e.own ? 'ครั้งก่อนแปลงนี้ใช้' : `รอบแปลง ${e.m} ม. น่าจะราว`; }
          if (!est && pid) { const l = (gData.activities || []).find(a => a.plot_id === pid && a.activity_group === 'ฉีดยา' && chTanks(a.quantity)); if (l) { est = chTanks(l.quantity); why = 'ครั้งก่อนแปลงนี้ใช้'; } }
          q.k = 'จำนวนถัง';
          if (est) { q.hint = `${why} ${r1(est)} ถัง`; q.sug = `${r1(est)} ถัง`; const base = [1, 1.5, 2, 2.5, 3, 4, 5, 6].filter(v => Math.abs(v - est) <= 2); if (!base.includes(est)) base.push(est); q.options = base.sort((a, b) => a - b).slice(0, 6).map(v => `${r1(v)} ถัง`); }
        } else if (/แปลงไหน|ที่ไหน/.test(q.q || '')) q.k = q.k || 'แปลง';
        else if (/วันไหน|วันอะไร|เมื่อไร/.test(q.q || '')) q.k = q.k || 'วัน';
        else if (/ใคร/.test(q.q || '')) q.k = q.k || 'คนทำ';
        else if (/ยา|สูตร/.test(q.q || '')) q.k = q.k || 'ยา';
      });
      return ask;
    }
    function chAskHtml(m) {
      const A = m.ask || []; if (!A.length) return '';
      return A.map((q, k) => { const big = (q.options || []).every(o => String(o).length <= 10);
        return `<div class="ch-q"><div class="chq-t">${A.length === 1 ? 'ขาดอย่างเดียว: ' : `ข้อ ${k + 1}/${A.length}: `}${esc(q.q)}</div>${q.hint ? `<div class="chq-h">${esc(q.hint)}</div>` : ''}
          <div class="chq-o${big ? ' is-big' : ''}">${(q.options || []).map(o => `<button type="button" class="ch-chip${q.sug === o ? ' sg' : ''}" data-t="${esc(q.q + ' → ' + o)}" onclick="chatSend(this.dataset.t)">${esc(big ? String(o).replace(/\s*ถัง$/, '') : o)}</button>`).join('')}
          <button type="button" class="ch-chip chq-own" data-t="${esc(q.q + ' → ')}" onclick="chOwn(this.dataset.t)">พิมพ์เอง</button></div></div>`; }).join('');
    }
    function chOwn(t) { const b = $('chatIn'); if (!b) return; b.value = t; b.focus(); b.setSelectionRange(t.length, t.length); }
    // ใบสรุปหลังบันทึก (แทนการ์ดยาว) · แตะ "รายละเอียด" กางการ์ดเต็ม
    function chReceiptHtml(m, mi) {
      const L = m.items.filter(it => it.type !== 'rem_done').map(it => { const sub = it.type === 'activity' ? [chPN(it.plots), chDayLbl(it.date), (it.workers || []).join(', '), it.quantity && it.quantity !== '-' ? it.quantity : ''].filter(Boolean).join(' · ') : '';
        return `<div class="chr-i"><div>${esc(chLbl(it))}</div>${sub ? `<div class="chr-s">${esc(sub)}</div>` : ''}</div>`; }).join('');
      const fx = [...m.items.filter(it => it.type === 'rem_done').map(it => `ปิดนัด "${esc(it.text)}" แล้ว`), m.items.some(it => it.group === 'ฉีดยา' && (it.usage || []).length) ? 'ตัดสต็อกยาแล้ว' : ''].filter(Boolean);
      const d0 = (m.items.find(it => it.date) || {}).date || todayISO();
      return `<div class="ch-rc"><div class="chr-h"><span>✓ บันทึกแล้ว</span><span>${esc(m.savedDay ? thDate(m.savedDay) + ' ' : '')}${esc(m.savedAt || '')}</span></div>${L}
        ${fx.length ? `<div class="chr-s" style="margin-top:4px">${fx.join(' · ')}</div>` : ''}${m.after ? `<div class="chr-a">${esc(m.after)}</div>` : ''}
        <div class="chr-l"><button type="button" class="linkbtn" onclick="chGoCal('${d0}')">ดูในปฏิทิน</button><button type="button" class="linkbtn" onclick="chat.msgs[${mi}].open=1;chatRender()">รายละเอียด</button></div></div>`;
    }
    function chGoCal(iso) { calSel = iso; calYM = iso.slice(0, 7); switchTab('urgent'); setTimeout(() => { const c = document.querySelector('.cal-nav'); if (c) c.scrollIntoView({ block: 'start' }); }, 300); }
    // แถบบันทึกเหนือช่องพิมพ์: ยังขาด / พร้อมบันทึก / บันทึกแล้ว / การ์ดวันก่อนค้าง
    function chBarRender() {
      const B = $('chSaveBar'); if (!B) return;
      let mi = -1; for (let i = chat.msgs.length - 1; i >= 0; i--) { const m = chat.msgs[i]; if (m.me) continue; if (m.state === 'draft' && m.items && m.items.some(it => it.type !== 'bill')) { mi = i; break; } }
      const go = i => `<button type="button" class="linkbtn" onclick="chSeeCard(${i})">ดูการ์ด</button>`;
      let h = '';
      if (mi >= 0) { const m = chat.msgs[mi], n = m.items.filter(it => it.type !== 'rem_done').length, A = m.ask || [];
        if (!chLive(m)) h = `<div class="chb-t">การ์ด${m.day ? 'วันที่ ' + esc(thDate(m.day)) : 'วันก่อน'} ยังไม่ได้บันทึก<br>${go(mi)}</div><button type="button" class="chb-btn" onclick="chatCommit(${mi})" ${chatBusy ? 'disabled' : ''}>บันทึก ${n} รายการ</button>`;
        else if (m.saving) h = `<div class="chb-t">⏳ กำลังบันทึก…</div>`;
        else if (A.length) h = `<div class="chb-t">ยังขาด ${A.length} ข้อ: <b class="chb-miss">${A.map(q => esc(q.k || String(q.q).replace(/[?？]\s*$/, ''))).join(', ')}</b><br>${go(mi)}</div><button type="button" class="chb-btn" disabled>บันทึก</button>`;
        else h = `<div class="chb-t">${n} รายการ${m.items.some(it => it.type === 'rem_done') ? ' · ปิดนัด ' + m.items.filter(it => it.type === 'rem_done').length : ''}<br>${go(mi)}</div><button type="button" class="chb-btn is-go" onclick="chatCommit(${mi})" ${chatBusy ? 'disabled' : ''}>บันทึก ${n} รายการ</button>`;
      } else { const last = chat.msgs[chat.msgs.length - 1] || {};
        if (last.state === 'saved') h = `<div class="chb-t chb-ok">✓ บันทึก ${last.items.filter(it => it.type !== 'rem_done').length} รายการแล้ว</div><button type="button" class="linkbtn" onclick="chGoCal('${(last.items.find(it => it.date) || {}).date || todayISO()}')">ดูในปฏิทิน</button>`; }
      B.innerHTML = h; B.className = 'ch-sb' + (h ? '' : ' is-off') + (/chb-ok/.test(h) ? ' is-ok' : '');
      const L = $('chatList'); if (L) L.style.paddingBottom = h ? '128px' : '';
    }
    function chSeeCard(mi) { const c = document.querySelector(`[data-mi="${mi}"]`); if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
    function chatRender(scroll) {
      const box = $('chatList'); if (!box || !gData) return;
      let h = '';
      if (!chat.msgs.length) {
        const ex = ['หำ ผัน ขึ้นน้ำหนองเฝ้า 1 ค้างคืน ยังไม่เสร็จ', 'พร ขับคูโบต้า สับหญ้าสำนักแจง 3', 'วันนี้ฝนตกหลายแปลง ไม่รู้แปลงไหนบ้าง', 'หนองบวบหอม 1 ขึ้นน้ำเสร็จแล้ว', 'ฝากดู หนองเฝ้า 2 อ้อยเหลือง', 'มีคนงานใหม่ชื่อแดง',
          'ที่ผ่านมา อ้อยใหม่กับอ้อยตอที่ไร่ มีงานต่างกันยังไง', 'เดือนนี้หำทำกี่วัน', 'ขึ้นน้ำกี่รอบแล้ว แปลงไหนนานสุด'];
        h = `<div class="ch-ai">เล่ามาได้เลยครับ วันนี้ใครทำอะไร แปลงไหน รถคันไหน — ผมจะ<b>สรุปให้ตรวจก่อน</b> กดบันทึกแล้วค่อยลง
          <small>📷 ส่งรูปหน้างานได้ (รถ ทะเบียน แปลงอ้อย) ผมอ่านให้ แล้วจดลงประวัติรถ/แปลง · ถามย้อนหลังได้ เช่น "เดือนนี้ใครทำกี่วัน"</small>
          <small>ไมค์บนคีย์บอร์ด iPhone พูดแทนพิมพ์ได้ · ฉีดยาจากแชตตัดสต็อกยาให้เลย (ไม่ต้องลงซ้ำในฟอร์ม) · บอกซื้อยา/ยอดเหลือจริงได้</small></div>
          <div class="ch-card"><div class="ch-hd"><span>ตัวอย่าง · แตะเพื่อเติมในช่องพิมพ์</span></div>${ex.map(t => `<button type="button" class="ch-ex" data-t="${esc(t)}" onclick="chatFill(this)">${esc(t)}</button>`).join('')}</div>`;
      } else h += `<div class="text-end mb-2"><button type="button" class="linkbtn" onclick="chatClear()">ล้างแชต</button></div>`;
      const lastI = chat.msgs.length - 1;
      chat.msgs.forEach((m, mi) => {
        if (m.me) { h += `<div class="ch-me">${thImgs(m.th)}${esc(m.t)}</div>`; return; }
        const lastDraft = chat.msgs.reduce((k, x, j) => x.ai && x.state === 'draft' ? j : k, -1);
        if (m.items && m.items.length && ['draft', 'saved', 'old'].includes(m.state)) h += chHeadHtml(m, mi === lastDraft);
        else if (m.t && !((m.ask || []).length && /^เข้าใจว่า/.test(String(m.t).trim()))) h += `<div class="ch-ai">${esc(m.t)}</div>`; // มีกล่องคำถามแล้ว ไม่ต้อง "เข้าใจว่า…" ลอย ๆ
        if (m.retry && mi === lastI) h += `<button type="button" class="btn btn-sm btn-outline-success mb-3" onclick="chatSend(chat.msgs[${mi}].retry)">ส่งใหม่</button>`;
        if (m.state === 'plain') { h += `<div class="ch-card ch-saved"><div class="ch-hd"><span>📝 จดธรรมดาแล้ว · ${m.plain.at}</span></div><div class="chp-box" style="margin-top:10px;background:#fff;border-color:#DDE5DF">ลงที่ <b style="color:#2E7D4F">${esc(m.plain.where)}</b><div class="chp-txt">${esc(m.plain.text || 'ส่งรูป')}</div></div></div>`; return; }
        const live = m.state === 'draft' && !m.saving;
        if (m.items && m.items.length) {
          if (m.state === 'old') h += `<div class="ch-old">ฉบับก่อนแก้ · ${m.items.length} รายการ</div>`;
          else if (m.state === 'cancel') h += `<div class="ch-old">ยกเลิกแล้ว · ไม่ได้บันทึก</div>`;
          else if (m.state === 'saved' && !m.open) h += chReceiptHtml(m, mi);
          else {
            h += `<div class="ch-card${m.state === 'saved' ? ' ch-saved' : ''}" data-mi="${mi}"><div class="ch-hd"><span>${m.state === 'saved' ? `✅ บันทึกแล้ว · ${m.savedAt}` : m.state === 'draft' && !chLive(m) ? `ยังไม่ได้บันทึก${m.day ? ' · การ์ดวันที่ ' + esc(thDate(m.day)) : ' · การ์ดวันก่อน'}` : 'ตรวจก่อนบันทึก'}</span><span>${m.items.length} รายการ</span></div>`
              + chGroupHtml(m, mi, live) + (m.state === 'draft' ? chEdgeHtml(m.items) : '');
            if (m.state === 'draft' && !m.items.some(it => it.type !== 'bill')) {
              h += `<div class="ch-acts"><button type="button" class="btn btn-light flex-fill" onclick="chatCancel(${mi})">ปิดรายการนี้</button></div>`;
            } else if (m.state === 'draft' && m.cfm) { // ยืนยันทิ้งในการ์ด (รีวิว Gemini รอบ 2 · กดยกเลิกพลาดแล้วการ์ดหาย)
              h += `<div class="ch-acts ch-cfm"><div class="ch-cfm-t">ทิ้งการ์ดนี้ ${m.items.length} รายการ? (ยังไม่ได้บันทึก)</div><button type="button" class="btn btn-light flex-fill" onclick="chatCancelNo(${mi})">ไม่ทิ้ง</button>
                <button type="button" class="btn btn-danger flex-fill" onclick="chatCancel(${mi})">ทิ้งการ์ด</button></div>`;
            } else if (m.state === 'draft') {
              h += `<div class="ch-acts"><button type="button" class="btn btn-light flex-fill" onclick="chatCancelAsk(${mi})" ${live ? '' : 'disabled'}>ยกเลิก</button>
                <button type="button" class="btn btn-success" style="flex:2" onclick="chatCommit(${mi})" ${live ? '' : 'disabled'}>${m.saving ? '⏳ กำลังบันทึก…' : 'บันทึก ' + m.items.filter(it => it.type !== 'rem_done').length + ' รายการ'}</button></div>
                <div class="srow-s px-3 pb-2">ผิดตรงไหน พิมพ์แก้ต่อได้เลย เช่น "ขวาถนนยังไม่ได้ฉีด" "ใช้ไป 3 ลิตร" "พรทำทั้งวัน" · ช่องสีส้ม = เดา ไม่แน่ใจ</div>`
                + chPlainHtml(mi, live);
            }
            h += `</div>`;
            if (m.state === 'draft' && chLive(m)) h += chAskHtml(m); // คำถามอยู่ใต้การ์ด ใกล้นิ้ว
          }
        } else if (m.ask && m.ask.length && mi === lastI) {
          h += chAskHtml(m) + `<div class="ch-card">` + chPlainHtml(mi, !m.saving && !chatBusy) + `</div>`;
        }
      });
      if (chatBusy && !chat.msgs.some(m => m.saving)) h += `<div class="ch-think"><span class="ch-dots"><i></i><i></i><i></i></span>กำลังอ่าน…</div>`;
      box.innerHTML = h; chBarRender();
      if (scroll) { const down = () => $('app').scrollTo(0, $('app').scrollHeight); setTimeout(down, 30); setTimeout(down, 300); } // รอบสองกันรูปย่อโหลดช้าทำให้ความสูงเปลี่ยน
    }


