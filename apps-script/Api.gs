/**
 * API WEB APP — TRACKING EMAIL MITRA (Api.gs)
 *
 * Script Properties wajib diisi sebelum digunakan:
 * - SPREADSHEET_ID : 19jzA9Jh5P1GQ3wBYcz-eOTXlzBkMDkX1v2RW7ZScY0k
 * - API_TOKEN      : 574548e7f5c7a983d3a6a7e6d3f2a4a7d6d4e5c7a6d3f2a4d7e6a7c6b5a4d7e6
 *
 * Deploy sebagai Web App:
 * - Execute as: Me (akun utama)
 * - Who has access: Anyone
 */

const SHEET_AUDIT = 'Audit_Log';
const AUDIT_HEADER = ['Waktu', 'User', 'Aksi', 'ID_Kirim / Baris', 'Hasil'];
const GMAIL_DRAFTS_FALLBACK = 'https://mail.google.com/mail/u/0/#drafts';

/* ---------- ENTRY POINT WEB APP ---------- */

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonOut_({ ok: false, error: 'Request kosong atau bukan JSON.' });
    }

    let body;
    try {
      body = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      return jsonOut_({ ok: false, error: 'Format JSON tidak valid.' });
    }

    // 1. Verifikasi token rahasia dari Script Properties
    const tokenServer = PropertiesService.getScriptProperties().getProperty('API_TOKEN');
    if (!tokenServer) {
      return jsonOut_({ ok: false, error: 'API_TOKEN belum diisi di Script Properties.' });
    }
    if (!tokenCocok_(String(body.token || ''), String(tokenServer))) {
      return jsonOut_({ ok: false, error: 'Akses ditolak: token tidak valid.' });
    }

    const action = String(body.action || '').trim();
    const user = String(body.user || 'unknown').trim();
    const payload = body.payload || {};

    // 2. Aksi baca saja (tidak mengubah sheet)
    if (action === 'ping') {
      const ss = getSpreadsheet_();
      return jsonOut_({
        ok: true,
        message: 'Koneksi Apps Script berhasil.',
        spreadsheetName: ss.getName(),
        picList: CFG.PIC_DRAFTER,
        sheets: ss.getSheets().map(s => s.getName())
      });
    }

    if (action === 'listRows') {
      const ss = getSpreadsheet_();
      const sh = ss.getSheetByName(CFG.SHEET);
      if (!sh) throw new Error('Sheet "' + CFG.SHEET + '" tidak ditemukan.');
      return jsonOut_(buildListResponse_(sh));
    }

    if (action === 'lookupProject') {
      const no = String(payload.no || '').trim();
      if (!no) throw new Error('Parameter "no" wajib diisi.');
      const p = cariProyek_(no);
      return jsonOut_({
        ok: true,
        proyek: {
          no: no,
          customer: p.CUSTOMER,
          perihal: p.PERIHAL,
          witel: p.WITEL,
          segmen: p.SEGMEN,
          link: p.LINK
        }
      });
    }

    if (action === 'listAudit') {
      const ss = getSpreadsheet_();
      return jsonOut_({ ok: true, logs: bacaAudit_(ss, Number(payload.limit) || 100) });
    }

    // 3. Semua aksi yang menulis ke sheet wajib memakai ScriptLock
    const aksiTulis = ['createRow', 'createDraft', 'refreshRow', 'refreshAll', 'cancelRow'];
    if (aksiTulis.indexOf(action) === -1) {
      return jsonOut_({ ok: false, error: 'Aksi tidak dikenal: ' + action });
    }

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(30000)) {
      return jsonOut_({ ok: false, error: 'Sistem sedang sibuk memproses permintaan lain. Silakan coba beberapa saat lagi.' });
    }

    const ss = getSpreadsheet_();
    const sh = ss.getSheetByName(CFG.SHEET);
    if (!sh) {
      lock.releaseLock();
      return jsonOut_({ ok: false, error: 'Sheet "' + CFG.SHEET + '" tidak ditemukan.' });
    }

    let targetLabel = String(payload.idKirim || (payload.row ? 'Baris ' + payload.row : '-'));
    try {
      let result = null;

      if (action === 'createRow') {
        result = apiCreateRow_(sh, payload);
        targetLabel = 'Baris ' + result.row.row + ' (' + result.row.no + ' - ' + result.row.mitra + ')';
        catatAudit_(ss, user, action, targetLabel, 'OK');
        return jsonOut_(result);
      }

      if (action === 'createDraft') {
        const tahap = String(payload.tahap || '').trim().toUpperCase();
        if (tahap !== 'P3' && tahap !== 'P7') {
          throw new Error('Tahap harus P3 atau P7.');
        }
        const row = cariBarisApi_(sh, payload);
        targetLabel = labelTarget_(sh, row, payload);
        try {
          buatDraft_(sh, row, tahap);
          hitungSeleksi_(sh);
        } catch (err) {
          set_(sh, row, C.CATATAN, err.message);
          throw err;
        }
        const updatedObj = baca_(sh, row);
        const draftInfo = infoDraftGmail_(updatedObj[C.DRAFT], updatedObj[C.THREAD]);
        targetLabel = updatedObj[C.ID] || ('Baris ' + row);
        catatAudit_(ss, user, 'createDraft:' + tahap, targetLabel, 'OK (' + updatedObj[C.STATUS] + ')');
        return jsonOut_({
          ok: true,
          row: formatBaris_(updatedObj),
          draftInfo: draftInfo
        });
      }

      if (action === 'refreshRow') {
        const row = cariBarisApi_(sh, payload);
        targetLabel = labelTarget_(sh, row, payload);
        try {
          sinkronBaris_(sh, baca_(sh, row), hariLibur_());
          hitungSeleksi_(sh);
        } catch (err) {
          set_(sh, row, C.CATATAN, 'Gagal sinkron: ' + err.message);
          throw err;
        }
        const updatedObj = baca_(sh, row);
        catatAudit_(ss, user, action, targetLabel, 'OK (' + (updatedObj[C.STATUS] || '-') + ')');
        return jsonOut_({ ok: true, row: formatBaris_(updatedObj) });
      }

      if (action === 'refreshAll') {
        targetLabel = 'SEMUA BARIS';
        sinkronSemua_();
        hitungSeleksi_(sh);
        catatAudit_(ss, user, action, targetLabel, 'OK');
        return jsonOut_(buildListResponse_(sh));
      }

      if (action === 'cancelRow') {
        const row = cariBarisApi_(sh, payload);
        targetLabel = labelTarget_(sh, row, payload);
        try {
          batalkan_(sh, row);
          hitungSeleksi_(sh);
        } catch (err) {
          set_(sh, row, C.CATATAN, err.message);
          throw err;
        }
        const updatedObj = baca_(sh, row);
        catatAudit_(ss, user, action, targetLabel, 'OK (Batal)');
        return jsonOut_({ ok: true, row: formatBaris_(updatedObj) });
      }
    } catch (err) {
      catatAudit_(ss, user, action, targetLabel, 'GAGAL: ' + err.message);
      return jsonOut_({ ok: false, error: err.message });
    } finally {
      lock.releaseLock();
    }
  } catch (fatal) {
    return jsonOut_({ ok: false, error: fatal.message || String(fatal) });
  }
}

/* ---------- IMPLEMENTASI AKSI ---------- */

function apiCreateRow_(sh, payload) {
  const no = String(payload.no || '').trim();
  const mitra = String(payload.mitra || '').trim();
  const email = String(payload.email || '').trim();
  const cc = String(payload.cc || '').trim();
  const pic = String(payload.pic || '').trim();

  if (!no || !mitra || !email || !pic) {
    throw new Error('Lengkapi No., Nama Mitra, Email PIC Mitra, dan PIC Drafter.');
  }
  if (CFG.PIC_DRAFTER.indexOf(pic) === -1) {
    throw new Error('PIC Drafter "' + pic + '" tidak ada di daftar CFG.PIC_DRAFTER.');
  }

  const p = cariProyek_(no);
  const existing = semua_(sh).some(x =>
    sama_(x[C.CUSTOMER], p.CUSTOMER) &&
    sama_(x[C.PERIHAL], p.PERIHAL) &&
    sama_(x[C.MITRA], mitra)
  );
  if (existing) {
    throw new Error('Proyek + mitra ini sudah punya baris.');
  }

  // Cari baris kosong pertama di bawah header (berdasarkan kolom ID, No, Mitra)
  const lastRow = Math.max(sh.getLastRow(), 1);
  const newRow = lastRow + 1;
  if (sh.getMaxRows() < newRow) {
    sh.insertRowsAfter(sh.getMaxRows(), 10);
  }

  set_(sh, newRow, C.NO, no);
  set_(sh, newRow, C.CUSTOMER, p.CUSTOMER);
  set_(sh, newRow, C.PERIHAL, p.PERIHAL);
  set_(sh, newRow, C.WITEL, p.WITEL);
  set_(sh, newRow, C.SEGMEN, p.SEGMEN);
  set_(sh, newRow, C.LINK, p.LINK);
  set_(sh, newRow, C.MITRA, mitra);
  set_(sh, newRow, C.EMAIL, email);
  set_(sh, newRow, C.CC, cc);
  set_(sh, newRow, C.PIC, pic);

  return { ok: true, row: formatBaris_(baca_(sh, newRow)) };
}

/**
 * Pencarian baris aman:
 * 1. Jika idKirim tersedia: wajib cari berdasarkan kolom ID_Kirim.
 * 2. Jika belum punya idKirim: gunakan row lalu verifikasi No. dan Nama Mitra
 *    agar tetap aman meskipun sheet diurutkan di Google Sheets.
 */
function cariBarisApi_(sh, payload) {
  const idKirim = String(payload.idKirim || '').trim();
  const rows = semua_(sh);

  if (idKirim) {
    const found = rows.find(r => sama_(r[C.ID], idKirim));
    if (!found) {
      throw new Error('Baris dengan ID_Kirim "' + idKirim + '" tidak ditemukan. Muat ulang data.');
    }
    return found.row;
  }

  const rowNum = Number(payload.row);
  const no = String(payload.no || '').trim();
  const mitra = String(payload.mitra || '').trim();
  if (!rowNum || rowNum < 2 || rowNum > sh.getLastRow()) {
    throw new Error('Nomor baris tidak valid. Muat ulang data.');
  }
  if (!no || !mitra) {
    throw new Error('Untuk baris tanpa ID_Kirim, wajib kirim No. dan Nama Mitra sebagai verifikasi.');
  }

  const r = baca_(sh, rowNum);
  if (String(r[C.ID] || '').trim() !== '') {
    throw new Error('Baris ' + rowNum + ' sudah berubah (memiliki ID_Kirim ' + r[C.ID] + '). Muat ulang data.');
  }
  if (!sama_(r[C.NO], no) || !sama_(r[C.MITRA], mitra)) {
    throw new Error(
      'Data di baris ' + rowNum + ' tidak cocok (kemungkinan sheet baru diurutkan). ' +
      'Muat ulang data lalu coba lagi.'
    );
  }
  return rowNum;
}

/* ---------- FORMAT DATA & LINK GMAIL ---------- */

function buildListResponse_(sh) {
  const rawRows = semua_(sh).filter(r =>
    r[C.ID] !== '' || r[C.NO] !== '' || r[C.MITRA] !== ''
  );
  const rows = rawRows.map(formatBaris_);

  const statusCount = {
    total: rows.length,
    'Belum Ada Draft': 0,
    'Draft Siap': 0,
    'Menunggu Balasan': 0,
    'Dibalas Tanpa Lampiran': 0,
    'Diterima': 0,
    'Batal': 0
  };
  const witelSet = {};
  const picSet = {};
  const tahapSet = {};
  const seleksiSet = {};

  rows.forEach(item => {
    const st = item.status || 'Belum Ada Draft';
    if (statusCount[st] === undefined) statusCount[st] = 0;
    statusCount[st]++;
    if (item.witel) witelSet[item.witel] = true;
    if (item.pic) picSet[item.pic] = true;
    if (item.tahap) tahapSet[item.tahap] = true;
    if (item.seleksi) seleksiSet[item.seleksi] = true;
  });

  CFG.PIC_DRAFTER.forEach(p => picSet[p] = true);

  return {
    ok: true,
    updatedAt: formatTanggal_(new Date()),
    rows: rows,
    summary: statusCount,
    options: {
      pic: Object.keys(picSet).sort(),
      witel: Object.keys(witelSet).sort(),
      status: ['Belum Ada Draft', 'Draft Siap', 'Menunggu Balasan', 'Dibalas Tanpa Lampiran', 'Diterima', 'Batal'],
      tahap: Object.keys(tahapSet).sort(),
      seleksi: Object.keys(seleksiSet).sort()
    },
    picList: CFG.PIC_DRAFTER,
    fallbackDraftUrl: GMAIL_DRAFTS_FALLBACK
  };
}

function formatBaris_(r) {
  const riwayat = { P3: [], P7: [] };
  for (let rev = 0; rev <= CFG.MAKS_REVISI; rev++) {
    TAHAP.forEach(t => {
      const k = kol_(t, rev);
      riwayat[t].push({
        siklus: SIKLUS[rev],
        rev: rev,
        waktuKirim: formatTanggal_(r[k.kirim]),
        waktuTerima: formatTanggal_(r[k.balas]),
        hk: r[k.hk] === '' ? '' : r[k.hk],
        lampiran: String(r[k.file] || '')
      });
    });
  }

  const draftId = String(r[C.DRAFT] || '');
  const threadId = String(r[C.THREAD] || '');

  return {
    row: r.row,
    idKirim: String(r[C.ID] || ''),
    no: String(r[C.NO] === undefined ? '' : r[C.NO]),
    customer: String(r[C.CUSTOMER] || ''),
    perihal: String(r[C.PERIHAL] || ''),
    witel: String(r[C.WITEL] || ''),
    segmen: String(r[C.SEGMEN] || ''),
    link: String(r[C.LINK] || ''),
    mitra: String(r[C.MITRA] || ''),
    email: String(r[C.EMAIL] || ''),
    cc: String(r[C.CC] || ''),
    pic: String(r[C.PIC] || ''),
    tahap: String(r[C.TAHAP] || ''),
    revisi: String(r[C.REVISI] || ''),
    status: String(r[C.STATUS] || ''),
    seleksi: String(r[C.SELEKSI] || ''),
    catatan: String(r[C.CATATAN] || ''),
    hkP3: r[C.HK_P3] === '' ? '' : r[C.HK_P3],
    hkP7: r[C.HK_P7] === '' ? '' : r[C.HK_P7],
    hkTotal: r[C.HK_TOTAL] === '' ? '' : r[C.HK_TOTAL],
    waktuDraft: formatTanggal_(r[C.T_DRAFT]),
    draftId: draftId,
    threadId: threadId,
    draftUrlCandidates: draftId ? buildDraftCandidates_(draftId, '', threadId) : [],
    fallbackDraftUrl: GMAIL_DRAFTS_FALLBACK,
    riwayat: riwayat
  };
}

/**
 * Mengembalikan beberapa kandidat URL draft untuk diuji pada akun utama (/u/0/),
 * karena format URL draft Gmail bisa berbeda antar jenis ID (draftId vs messageId vs threadId).
 */
function infoDraftGmail_(draftId, threadId) {
  let messageId = '';
  try {
    if (draftId) {
      const d = GmailApp.getDraft(draftId);
      if (d) messageId = d.getMessage().getId();
    }
  } catch (e) { /* abaikan jika tidak terbaca */ }

  return {
    draftId: String(draftId || ''),
    messageId: String(messageId || ''),
    threadId: String(threadId || ''),
    draftUrlCandidates: buildDraftCandidates_(draftId, messageId, threadId),
    fallbackDraftUrl: GMAIL_DRAFTS_FALLBACK
  };
}

function buildDraftCandidates_(draftId, messageId, threadId) {
  const list = [];
  if (messageId) {
    list.push({ label: 'By messageId (#drafts?compose)', url: 'https://mail.google.com/mail/u/0/#drafts?compose=' + encodeURIComponent(messageId) });
  }
  if (draftId) {
    list.push({ label: 'By draftId (#drafts?compose)', url: 'https://mail.google.com/mail/u/0/#drafts?compose=' + encodeURIComponent(draftId) });
  }
  if (threadId) {
    list.push({ label: 'By threadId (#all)', url: 'https://mail.google.com/mail/u/0/#all/' + encodeURIComponent(threadId) });
  }
  return list;
}

/* ---------- AUDIT LOG ---------- */

function pastikanSheetAudit_(ss) {
  let sh = ss.getSheetByName(SHEET_AUDIT);
  if (!sh) {
    sh = ss.insertSheet(SHEET_AUDIT);
    sh.getRange(1, 1, 1, AUDIT_HEADER.length).setValues([AUDIT_HEADER]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, AUDIT_HEADER.length)
      .setFontWeight('bold')
      .setBackground('#415e8f')
      .setFontColor('#ffffff');
    sh.setColumnWidth(1, 170);
    sh.setColumnWidth(2, 130);
    sh.setColumnWidth(3, 180);
    sh.setColumnWidth(4, 240);
    sh.setColumnWidth(5, 320);
  }
  return sh;
}

function catatAudit_(ss, user, aksi, target, hasil) {
  try {
    const sh = pastikanSheetAudit_(ss);
    const waktu = formatTanggal_(new Date());
    sh.appendRow([waktu, user, aksi, target, hasil]);
  } catch (e) {
    // Jangan ganggu respons API utama hanya karena gagal menulis audit log
    Logger.log('Gagal catat Audit_Log: ' + e.message);
  }
}

function bacaAudit_(ss, limit) {
  const sh = ss.getSheetByName(SHEET_AUDIT);
  if (!sh || sh.getLastRow() < 2) return [];
  const last = sh.getLastRow();
  const count = Math.min(Math.max(limit || 100, 1), last - 1);
  const start = last - count + 1;
  const rows = sh.getRange(start, 1, count, AUDIT_HEADER.length).getValues();
  return rows.reverse().map(r => ({
    waktu: r[0] instanceof Date ? formatTanggal_(r[0]) : String(r[0] || ''),
    user: String(r[1] || ''),
    aksi: String(r[2] || ''),
    target: String(r[3] || ''),
    hasil: String(r[4] || '')
  }));
}

/* ---------- HELPER ---------- */

function formatTanggal_(v) {
  if (!v) return '';
  if (v instanceof Date) {
    return Utilities.formatDate(v, 'Asia/Jakarta', 'dd/MM/yyyy HH:mm:ss');
  }
  return String(v);
}

function labelTarget_(sh, row, payload) {
  try {
    const r = baca_(sh, row);
    if (r[C.ID]) return r[C.ID];
    return 'Baris ' + row + ' (' + r[C.NO] + ' - ' + r[C.MITRA] + ')';
  } catch (e) {
    return String(payload.idKirim || ('Baris ' + row));
  }
}

function tokenCocok_(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ---------- FUNGSI BANTU UJI MANUAL DI EDITOR APPS SCRIPT ---------- */

/**
 * Jalankan manual dari editor untuk memastikan SPREADSHEET_ID sudah benar
 * dan tidak mengarah ke spreadsheet produksi.
 */
function ujiKoneksiSalinan() {
  const ss = getSpreadsheet_();
  Logger.log('Terhubung ke: ' + ss.getName());
  Logger.log('ID: ' + ss.getId());
  Logger.log('Daftar sheet: ' + ss.getSheets().map(s => s.getName()).join(', '));
  Logger.log('PIC_DRAFTER: ' + CFG.PIC_DRAFTER.join(', '));
}

/**
 * Jalankan manual untuk melihat kandidat URL draft dari draft terakhir di sheet.
 * Gunakan untuk menguji link mana yang berhasil membuka draft langsung di akun utama.
 */
function ujiLinkDraftTerakhir() {
  const sh = getSpreadsheet_().getSheetByName(CFG.SHEET);
  if (!sh) throw new Error('Sheet ' + CFG.SHEET + ' tidak ditemukan.');
  const baris = semua_(sh).filter(r => r[C.DRAFT]);
  if (!baris.length) {
    Logger.log('Belum ada baris dengan Draft_ID.');
    return;
  }
  const terakhir = baris[baris.length - 1];
  const info = infoDraftGmail_(terakhir[C.DRAFT], terakhir[C.THREAD]);
  Logger.log('Baris: ' + terakhir.row + ' | ID_Kirim: ' + terakhir[C.ID]);
  Logger.log(JSON.stringify(info, null, 2));
}
