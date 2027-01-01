// 法定代理受領通知（#dairi-juryo）の純JSロジック。画面（dairi_juryo.js）とテスト（tools/dairi_juryo_test.js）が共用。
// ※公開リポジトリのため、実在の利用者名・保護者名・受給者証番号・実金額は一切書かないこと。
(function (root) {
  'use strict';

  function z2h(s) {
    return String(s == null ? '' : s)
      .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
      .replace(/，/g, ',')
      .replace(/￥/g, '¥');
  }

  function comma(n) {
    if (n == null || n === '' || !Number.isFinite(Number(n))) return '—';
    const v = Math.trunc(Number(n));
    return (v < 0 ? '-' : '') + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function yen(n) {
    if (n == null || n === '' || !Number.isFinite(Number(n))) return '未入力';
    return '¥' + comma(n);
  }

  function parseYenInt(v) {
    if (v == null) return null;
    const s = z2h(v).replace(/[¥円,\s]/g, '').trim();
    if (!s) return null;
    if (!/^\d+$/.test(s)) return NaN;
    return Number(s);
  }

  function toReiwaYm(ym) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(ym || '').trim());
    if (!m) return String(ym || '');
    const y = +m[1], mo = +m[2];
    if (y >= 2019) {
      const ry = y - 2018;
      return '令和' + (ry === 1 ? '元' : ry) + '年' + mo + '月分';
    }
    return y + '年' + mo + '月分';
  }

  function toReiwaDate(ymd) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || '').trim());
    if (!m) return '';
    const y = +m[1], mo = +m[2], d = +m[3];
    if (y >= 2019) {
      const ry = y - 2018;
      return '令和' + (ry === 1 ? '元' : ry) + '年' + mo + '月' + d + '日';
    }
    return y + '年' + mo + '月' + d + '日';
  }

  // 提供月の翌々月1日（国保連の支払月）
  function minIssueDate(ym) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(ym || '').trim());
    if (!m) return '';
    let y = +m[1], mo = +m[2] + 2;
    while (mo > 12) { mo -= 12; y += 1; }
    return y + '-' + String(mo).padStart(2, '0') + '-01';
  }

  // 発行日の検証：国保連の支払日以降（かつ提供月の翌々月1日以降）
  function validateIssueDate(ym, issueDate, paymentDate) {
    const iss = String(issueDate || '').trim();
    const pay = String(paymentDate || '').trim();
    if (!iss) return { ok: false, reason: '発行日を入力してください（国保連の支払日以降）' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iss)) return { ok: false, reason: '発行日の形式が正しくありません' };
    const minD = minIssueDate(ym);
    if (minD && iss < minD) {
      return { ok: false, reason: '発行日は提供月の翌々月（' + minD + ' 以降・国保連の支払日以降）にしてください' };
    }
    if (pay && /^\d{4}-\d{2}-\d{2}$/.test(pay) && iss < pay) {
      return { ok: false, reason: '発行日は国保連の支払日（' + pay + '）以降にしてください' };
    }
    return { ok: true, reason: '' };
  }

  function validateItemAmounts(item) {
    if (!item) return { ok: false, reason: 'データがありません' };
    if (item.status === 'henrei' || item.status === 'horyu') {
      return { ok: false, reason: item.status === 'henrei' ? '返戻のため通知対象外' : '保留のため通知対象外' };
    }
    if (item.status !== 'ok') {
      return { ok: false, reason: item.status_reason || '金額未確定のため通知できません' };
    }
    const t = item.total_yen, b = item.benefit_yen, u = item.burden_yen;
    if (!Number.isInteger(t) || !Number.isInteger(b) || !Number.isInteger(u)) {
      return { ok: false, reason: '金額が揃っていません（推測で埋めずに入力してください）' };
    }
    if (t < 0 || b < 0 || u < 0) {
      return { ok: false, reason: '金額に負の値があります' };
    }
    if (b + u !== t) {
      return { ok: false, reason: '内訳が一致しません（給付費 ' + comma(b) + ' + 負担額 ' + comma(u) + ' ≠ 総費用額 ' + comma(t) + '）' };
    }
    return { ok: true, reason: '' };
  }

  function canIssueNotice(item) {
    return validateItemAmounts(item).ok;
  }

  const NOTE_TEXT = '※本通知書は、自治体から支払われる給付費を事業所が代理で受け取ったことをお知らせするものです。本通知により、利用者様へ追加の請求が発生することはございません。';

  function recipientOf(office, item) {
    if (office && office.recipient_kind === 'guardian') {
      return String((item && item.recipient_name) || '').trim();
    }
    return String((item && (item.recipient_name || item.target_name)) || '').trim();
  }

  function buildNoticeData(office, ym, item, issueDate) {
    const rec = recipientOf(office, item);
    const body = office.law_name + 'に基づき、貴殿が受領すべき' + office.benefit_name
      + 'について、当事業所が貴殿に代わり下記のとおり受領いたしました（法定代理受領）ので、通知申し上げます。';
    return {
      title: '法定代理受領通知書',
      recipientLine: (rec || '（宛名未入力）') + ' 様',
      recipientMissing: !rec,
      ymLabel: toReiwaYm(ym),
      body,
      targetLabel: office.target_label || (office.recipient_kind === 'guardian' ? '対象児童名' : '対象者名'),
      targetLine: String(item.target_name || '') + ' 様',
      totalYen: item.total_yen,
      benefitYen: item.benefit_yen,
      burdenYen: item.burden_yen,
      issueDateLabel: toReiwaDate(issueDate) || '（発行日未入力）',
      officeName: office.office_name,
      officeNo: office.office_no || '（未設定）',
      address: office.address,
      phone: office.phone,
      managerName: office.manager_name,
      note: NOTE_TEXT,
    };
  }

  function buildLineText(office, ym, item, issueDate) {
    const n = buildNoticeData(office, ym, item, issueDate);
    return [
      n.recipientLine,
      '',
      'いつもお世話になっております。' + n.officeName + 'です。',
      n.ymLabel + 'の法定代理受領通知書をお送りいたします。',
      '',
      '【法定代理受領通知】',
      '・対象月：' + n.ymLabel,
      '・' + n.targetLabel + '：' + n.targetLine,
      '・総費用額（10割）：' + yen(n.totalYen),
      '・法定代理受領額（給付費等）：' + yen(n.benefitYen),
      '・利用者負担額（決定額）：' + yen(n.burdenYen),
      '・発行日：' + n.issueDateLabel,
      '',
      n.note,
      '',
      n.officeName + '（事業所番号：' + n.officeNo + '）',
      '管理者：' + n.managerName + '／TEL：' + n.phone,
    ].join('\n');
  }

  // 承認スナップショットの決定論的ハッシュ（金額・対象・発行日が変われば承認を無効化）
  function computeApprovalHash(batch, items) {
    const parts = [
      String((batch && batch.office_key) || ''),
      String((batch && batch.ym) || ''),
      String((batch && batch.payment_date) || ''),
      String((batch && batch.issue_date) || ''),
    ];
    const sorted = (items || []).slice().sort((a, b) => String(a.user_key || '').localeCompare(String(b.user_key || '')));
    for (const it of sorted) {
      parts.push([
        it.user_key || '',
        it.target_name || '',
        it.recipient_name || '',
        it.status || '',
        it.status_reason || '',
        it.total_yen == null ? '' : it.total_yen,
        it.benefit_yen == null ? '' : it.benefit_yen,
        it.burden_yen == null ? '' : it.burden_yen,
      ].join('|'));
    }
    const raw = parts.join('\n');
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < raw.length; i++) {
      const c = raw.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    }
    return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  }

  function isApprovalValid(batch, items) {
    if (!batch || !batch.approved_at) return false;
    if (!batch.approved_snapshot_hash) return false;
    return batch.approved_snapshot_hash === computeApprovalHash(batch, items);
  }

  // 国保連「障害者（児）通所給付費・入所給付費等明細書（確認リスト）」PDFテキストの解析
  // 10桁の受給者証番号ごとにブロックを切り、返戻・保留・総費用額・給付費・利用者負担額を抽出（読めない項目は null のままにし、推測で埋めない）
  function parseKokuhoPdfText(rawText, selfOfficeNo) {
    const text = z2h(rawText || '').replace(/\r\n?/g, '\n');
    if (!text.trim()) return { rows: [], warnings: ['PDFから文字を読み取れませんでした（画像PDFの可能性があります）。手入力またはテキスト付きPDFをご利用ください。'] };

    // 受給者証番号（10桁数字、事業所番号 24xxxxxxxx は除外候補）
    const officeNos = new Set(selfOfficeNo ? [String(selfOfficeNo).trim()] : []);
    const reNo = /(?:^|[^\d])(\d{10})(?=[^\d]|$)/g;
    const hits = [];
    let m;
    while ((m = reNo.exec(text)) !== null) {
      const no = m[1];
      if (officeNos.has(no)) continue;
      // 電話番号らしき 070/080/090/059 始まりの10桁を除外
      if (/^(?:070|080|090|059|0120)/.test(no)) continue;
      hits.push({ no, idx: m.index });
    }
    if (!hits.length) {
      return { rows: [], warnings: ['受給者証番号（10桁）が見つかりませんでした。確認リストの形式か確認し、必要に応じて手入力してください。'] };
    }

    const byNo = new Map();
    for (let i = 0; i < hits.length; i++) {
      const start = hits[i].idx;
      const end = i + 1 < hits.length ? hits[i + 1].idx : Math.min(text.length, start + 1200);
      const block = text.slice(start, end);
      const no = hits[i].no;

      // 返戻・保留判定
      let status = 'ok';
      let reason = '';
      const henreiM = block.match(/返戻[\s:：]*([A-Z]{1,3}\d{2,4}[^\n]{0,30})?/);
      const horyuM = block.match(/保留[\s:：]*([A-Z]{1,3}\d{2,4}[^\n]{0,30})?/);
      if (henreiM) {
        status = 'henrei';
        reason = ('返戻' + (henreiM[1] ? ' ' + henreiM[1].trim() : '')).trim();
      } else if (horyuM) {
        status = 'horyu';
        reason = ('保留' + (horyuM[1] ? ' ' + horyuM[1].trim() : '')).trim();
      }

      const pickNum = (patterns) => {
        for (const p of patterns) {
          const r = block.match(p);
          if (r && r[1] != null) {
            const v = parseYenInt(r[1]);
            if (Number.isInteger(v)) return v;
          }
        }
        return null;
      };

      const total = pickNum([
        /総費用額[^\d\n]{0,16}([\d,]+)/,
        /費用合計[^\d\n]{0,16}([\d,]+)/,
        /合計費用[^\d\n]{0,16}([\d,]+)/,
      ]);
      const benefit = pickNum([
        /法定代理受領額[^\d\n]{0,16}([\d,]+)/,
        /給付費(?:請求額|決定額|等)?[^\d\n]{0,16}([\d,]+)/,
        /請求額[^\d\n]{0,16}([\d,]+)/,
      ]);
      const burden = pickNum([
        /利用者負担額[^\d\n]{0,16}([\d,]+)/,
        /決定利用者負担額[^\d\n]{0,16}([\d,]+)/,
        /負担上限月額適用後[^\d\n]{0,16}([\d,]+)/,
      ]);

      // 合計の整合（3つ揃うか、2つから検算できるときだけ補完はせず、3つすべて明示されたものだけ採用）
      const prev = byNo.get(no);
      const row = {
        jukyusha_no: no,
        status,
        status_reason: reason,
        total_yen: total,
        benefit_yen: benefit,
        burden_yen: burden,
      };
      if (!prev || (row.total_yen != null && prev.total_yen == null) || row.status !== 'ok') {
        byNo.set(no, row);
      }
    }

    const rows = Array.from(byNo.values());
    const warnings = [];
    const incomplete = rows.filter(r => r.status === 'ok' && (r.total_yen == null || r.benefit_yen == null || r.burden_yen == null));
    if (incomplete.length) {
      warnings.push(incomplete.length + '件は金額の一部が読み取れませんでした。空欄のまま取り込みますので、確認リストを見ながら手で入力してください。');
    }
    return { rows, warnings };
  }

  function reconcilePdfRows(existingItems, pdfRows) {
    const byNo = new Map();
    for (const r of pdfRows || []) {
      if (r && r.jukyusha_no) byNo.set(String(r.jukyusha_no).trim(), r);
    }
    const matchedNos = new Set();
    let matched = 0;
    const updated = (existingItems || []).map(it => {
      const no = String(it.jukyusha_no || '').trim();
      const pr = no ? byNo.get(no) : null;
      if (!pr) return it;
      matchedNos.add(no);
      matched++;
      const next = Object.assign({}, it, { amount_source: 'kokuho_pdf' });
      if (pr.status === 'henrei' || pr.status === 'horyu') {
        next.status = pr.status;
        next.status_reason = pr.status_reason || (pr.status === 'henrei' ? '国保連PDFで返戻' : '国保連PDFで保留');
        next.total_yen = pr.total_yen;
        next.benefit_yen = pr.benefit_yen;
        next.burden_yen = pr.burden_yen;
      } else {
        next.total_yen = pr.total_yen != null ? pr.total_yen : null;
        next.benefit_yen = pr.benefit_yen != null ? pr.benefit_yen : null;
        next.burden_yen = pr.burden_yen != null ? pr.burden_yen : null;
        const okAll = next.total_yen != null && next.benefit_yen != null && next.burden_yen != null
          && (next.benefit_yen + next.burden_yen === next.total_yen);
        next.status = okAll ? 'ok' : 'missing';
        next.status_reason = okAll ? '' : 'PDFから一部の金額を読み取れませんでした（要手入力）';
      }
      return next;
    });
    const unmatchedPdf = (pdfRows || []).filter(r => r && r.jukyusha_no && !matchedNos.has(String(r.jukyusha_no).trim()));
    return { items: updated, matched, unmatchedPdf };
  }

  function defaultTargetYm(nowDate) {
    const d = nowDate || new Date();
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'numeric' }).formatToParts(d);
    let y = +parts.find(p => p.type === 'year').value;
    let m = +parts.find(p => p.type === 'month').value - 2; // 国保連入金は提供月の翌々月
    while (m <= 0) { m += 12; y -= 1; }
    return y + '-' + String(m).padStart(2, '0');
  }

  function demoSeed() {
    const offices = [
      {
        office_key: 'leo', sort_order: 1, office_name: 'レオ', service_label: '児童発達支援・放課後等デイサービス',
        office_no: '0000000001', address: '三重県四日市市あさけが丘2-1-42', phone: '070-6967-0011',
        manager_name: '齊藤 連', law_name: '児童福祉法', benefit_name: '障害児通所給付費',
        recipient_kind: 'guardian', target_label: '対象児童名', line_chat_url: 'https://chat.line.biz/U09e93081492c29e963d2bba78499043f',
      },
      {
        office_key: 'chamu', sort_order: 2, office_name: '茶夢', service_label: '生活介護',
        office_no: '0000000002', address: '三重県四日市市あさけが丘2-1-42', phone: '059-315-0697',
        manager_name: '齊藤 連', law_name: '障害者総合支援法', benefit_name: '介護給付費',
        recipient_kind: 'self', target_label: '対象者名', line_chat_url: null,
      },
      {
        office_key: 'kintoun', sort_order: 3, office_name: '金斗雲', service_label: '居宅介護',
        office_no: '0000000003', address: '三重県四日市市あさけが丘2-1-42', phone: '059-315-0697',
        manager_name: '大坪シズカ', law_name: '障害者総合支援法', benefit_name: '介護給付費',
        recipient_kind: 'self', target_label: '対象者名', line_chat_url: null,
      },
    ];
    const batch = {
      id: 1, office_key: 'leo', ym: '2026-11',
      payment_date: '2027-01-15', issue_date: '2027-01-15',
      source_kind: 'kokuho_pdf', source_file_name: '見本_確認リスト_202611.pdf',
      approved_at: null, approved_by: null, approved_snapshot_hash: null,
    };
    const items = [
      { id: 1, office_key: 'leo', ym: '2026-11', user_key: 'sample-1', target_name: '見本 太郎', recipient_name: '見本 花子', jukyusha_no: '1000000001', status: 'ok', status_reason: '', total_yen: 54200, benefit_yen: 49600, burden_yen: 4600, amount_source: 'kokuho_pdf', line_linked: true, sent: false, sent_at: null },
      { id: 2, office_key: 'leo', ym: '2026-11', user_key: 'sample-2', target_name: '見本 次郎', recipient_name: '見本 美咲', jukyusha_no: '1000000002', status: 'ok', status_reason: '', total_yen: 31800, benefit_yen: 31800, burden_yen: 0, amount_source: 'kokuho_pdf', line_linked: true, sent: false, sent_at: null },
      { id: 3, office_key: 'leo', ym: '2026-11', user_key: 'sample-3', target_name: '見本 三郎', recipient_name: '見本 健一', jukyusha_no: '1000000003', status: 'henrei', status_reason: '返戻 PU43（受給者証確認中）', total_yen: null, benefit_yen: null, burden_yen: null, amount_source: 'kokuho_pdf', line_linked: true, sent: false, sent_at: null },
    ];
    return { offices, batch, items };
  }

  const api = {
    NOTE_TEXT,
    z2h,
    comma,
    yen,
    parseYenInt,
    toReiwaYm,
    toReiwaDate,
    minIssueDate,
    validateIssueDate,
    validateItemAmounts,
    canIssueNotice,
    recipientOf,
    buildNoticeData,
    buildLineText,
    computeApprovalHash,
    isApprovalValid,
    parseKokuhoPdfText,
    reconcilePdfRows,
    defaultTargetYm,
    demoSeed,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DairiJuryoLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
