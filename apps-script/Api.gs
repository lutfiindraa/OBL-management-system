/**
 * API WEB APP — TRACKING EMAIL MITRA (Api.gs)
 *
 * Script Properties wajib diisi sebelum digunakan:
 * - SPREADSHEET_ID : 1j6uZSVelqOMArUwj3aLXBn-oksKHI0Xx6esKdpexVY4
 * - API_TOKEN      : 5734a0049c54bb6c49fb20d8f56994f6fa64b8a63c3fc5dd909ee17e33bdadd4
 *
 * Deploy sebagai Web App:
 * - Execute as: Me (akun utama)
 * - Who has access: Anyone
 */

const SHEET_AUDIT = 'Audit_Log';
const SHEET_ARSIP = 'Arsip_Tracking';
const AUDIT_HEADER = ['Waktu', 'User', 'Aksi', 'ID_Kirim / Baris', 'Hasil'];
const ARSIP_PREFIX_HEADER = ['Waktu Arsip', 'Dihapus Oleh', 'Status Terakhir'];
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
    const role = String(body.role || 'drafter').trim().toLowerCase();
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
    const aksiTulis = ['createRow', 'editRow', 'deleteRow', 'createDraft', 'refreshRow', 'refreshAll', 'cancelRow'];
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

      if (action === 'editRow') {
        result = apiEditRow_(sh, payload);
        targetLabel = result.targetLabel;
        catatAudit_(ss, user, 'editRow', targetLabel, 'OK | ' + result.auditDetail);
        return jsonOut_(result);
      }

      if (action === 'deleteRow') {
        result = apiDeleteRow_(ss, sh, payload, user, role);
        targetLabel = result.targetLabel;
        catatAudit_(ss, user, 'deleteRow', targetLabel, 'OK | ' + result.auditDetail);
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
        let hasilBatal = '';
        try {
          hasilBatal = batalkan_(sh, row);
          hitungSeleksi_(sh);
        } catch (err) {
          set_(sh, row, C.CATATAN, err.message);
          throw err;
        }
        const updatedObj = baca_(sh, row);
        catatAudit_(ss, user, action, targetLabel, 'OK | ' + (hasilBatal || ('Status: ' + (updatedObj[C.STATUS] || 'Belum ada draft'))));
        return jsonOut_({ ok: true, row: formatBaris_(updatedObj), detail: hasilBatal });
      }
    } catch (err) {
      const msg = err.message || String(err);
      catatAudit_(ss, user, action, targetLabel, 'GAGAL: ' + msg);
      const out = { ok: false, error: msg };
      if (err.code) out.code = err.code;
      return jsonOut_(out);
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
  validasiEmailDaftar_(email, 'Email PIC Mitra', true);
  validasiEmailDaftar_(cc, 'Email CC Tim', false);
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
 * Edit baris tracking:
 * - Sinkronisasi Gmail terlebih dahulu jika status aktif (mencegah salah anggap Draft Siap belum terkirim).
 * - Belum pernah terkirim: No., Mitra, Email, CC, PIC dapat diedit; jika ada draft lama maka dihapus & direset.
 * - Sudah pernah terkirim: hanya Email, CC, PIC, dan Catatan yang dapat diedit.
 */
function apiEditRow_(sh, payload) {
  const row = cariBarisApi_(sh, payload);
  let r = baca_(sh, row);

  // Sinkronisasi dulu bila status aktif (Draft Siap bisa saja sudah dikirim manual di Gmail)
  if (AKTIF.indexOf(r[C.STATUS]) > -1) {
    try {
      sinkronBaris_(sh, r, hariLibur_());
      r = baca_(sh, row);
    } catch (syncErr) {
      set_(sh, row, C.CATATAN, 'Gagal sinkron sebelum edit: ' + syncErr.message);
      throw new Error('Gagal memeriksa status Gmail sebelum edit. Coba Refresh dulu. (' + syncErr.message + ')');
    }
  }

  const terkirim = pernahTerkirim_(r);
  const lamaNo = String(r[C.NO] === undefined ? '' : r[C.NO]).trim();
  const lamaMitra = String(r[C.MITRA] || '').trim();
  const lamaEmail = String(r[C.EMAIL] || '').trim();
  const lamaCc = String(r[C.CC] || '').trim();
  const lamaPic = String(r[C.PIC] || '').trim();
  const lamaCatatan = String(r[C.CATATAN] || '').trim();
  const lamaCustomer = String(r[C.CUSTOMER] || '').trim();
  const lamaPerihal = String(r[C.PERIHAL] || '').trim();
  const lamaId = String(r[C.ID] || '').trim();

  const baruEmail = String(payload.email !== undefined ? payload.email : lamaEmail).trim();
  const baruCc = String(payload.cc !== undefined ? payload.cc : lamaCc).trim();
  const baruPic = String(payload.pic !== undefined ? payload.pic : lamaPic).trim();
  const baruCatatan = String(payload.catatan !== undefined ? payload.catatan : lamaCatatan).trim();

  validasiEmailDaftar_(baruEmail, 'Email PIC Mitra', true);
  validasiEmailDaftar_(baruCc, 'Email CC Tim', false);
  if (!baruPic || CFG.PIC_DRAFTER.indexOf(baruPic) === -1) {
    throw new Error('PIC Drafter "' + baruPic + '" tidak valid.');
  }

  const diffs = [];
  let draftReset = false;

  if (terkirim) {
    const reqNo = payload.no !== undefined ? String(payload.no).trim() : lamaNo;
    const reqMitra = payload.mitra !== undefined ? String(payload.mitra).trim() : lamaMitra;
    if (reqNo !== lamaNo || !sama_(reqMitra, lamaMitra)) {
      throw new Error('Email sudah pernah terkirim. No. dan Nama Mitra tidak dapat diubah; hanya Email, CC, PIC, dan Catatan.');
    }

    if (baruEmail !== lamaEmail) { set_(sh, row, C.EMAIL, baruEmail); diffs.push('Email: "' + lamaEmail + '" -> "' + baruEmail + '"'); }
    if (baruCc !== lamaCc) { set_(sh, row, C.CC, baruCc); diffs.push('CC: "' + lamaCc + '" -> "' + baruCc + '"'); }
    if (baruPic !== lamaPic) { set_(sh, row, C.PIC, baruPic); diffs.push('PIC: "' + lamaPic + '" -> "' + baruPic + '"'); }
    if (baruCatatan !== lamaCatatan) { set_(sh, row, C.CATATAN, baruCatatan); diffs.push('Catatan: "' + lamaCatatan + '" -> "' + baruCatatan + '"'); }
  } else {
    const baruNo = String(payload.no !== undefined ? payload.no : lamaNo).trim();
    const baruMitra = String(payload.mitra !== undefined ? payload.mitra : lamaMitra).trim();
    if (!baruNo || !baruMitra) {
      throw new Error('No. proyek dan Nama Mitra wajib diisi.');
    }

    let targetCust = lamaCustomer;
    let targetPerihal = lamaPerihal;
    let proyekBaru = null;

    if (baruNo !== lamaNo) {
      proyekBaru = cariProyek_(baruNo);
      targetCust = proyekBaru.CUSTOMER;
      targetPerihal = proyekBaru.PERIHAL;
    }

    // Cegah duplikasi proyek + mitra (selain baris ini sendiri)
    const duplikat = semua_(sh).some(x =>
      x.row !== row &&
      sama_(x[C.CUSTOMER], targetCust) &&
      sama_(x[C.PERIHAL], targetPerihal) &&
      sama_(x[C.MITRA], baruMitra)
    );
    if (duplikat) {
      throw new Error('Proyek + mitra "' + baruMitra + '" sudah punya baris lain.');
    }

    if (proyekBaru) {
      set_(sh, row, C.NO, baruNo);
      set_(sh, row, C.CUSTOMER, proyekBaru.CUSTOMER);
      set_(sh, row, C.PERIHAL, proyekBaru.PERIHAL);
      set_(sh, row, C.WITEL, proyekBaru.WITEL);
      set_(sh, row, C.SEGMEN, proyekBaru.SEGMEN);
      set_(sh, row, C.LINK, proyekBaru.LINK);
      diffs.push('No.: "' + lamaNo + '" -> "' + baruNo + '" (Customer: "' + lamaCustomer + '" -> "' + proyekBaru.CUSTOMER + '")');
    }
    if (baruMitra !== lamaMitra) { set_(sh, row, C.MITRA, baruMitra); diffs.push('Mitra: "' + lamaMitra + '" -> "' + baruMitra + '"'); }
    if (baruEmail !== lamaEmail) { set_(sh, row, C.EMAIL, baruEmail); diffs.push('Email: "' + lamaEmail + '" -> "' + baruEmail + '"'); }
    if (baruCc !== lamaCc) { set_(sh, row, C.CC, baruCc); diffs.push('CC: "' + lamaCc + '" -> "' + baruCc + '"'); }
    if (baruPic !== lamaPic) { set_(sh, row, C.PIC, baruPic); diffs.push('PIC: "' + lamaPic + '" -> "' + baruPic + '"'); }

    const punyaDraftAtauId = Boolean(
      r[C.DRAFT] || r[C.ID] || r[C.THREAD] || r[C.T_DRAFT] || r[C.STATUS] === 'Draft Siap'
    );
    if (diffs.length > 0 && punyaDraftAtauId) {
      hapusDraft_(r[C.DRAFT]);
      [C.ID, C.TAHAP, C.REVISI, C.STATUS, C.SELEKSI, C.T_DRAFT, C.DRAFT, C.THREAD].forEach(col => set_(sh, row, col, ''));
      set_(sh, row, C.CATATAN, 'Data diubah. Draft lama dihapus, silakan buat draft ulang.');
      diffs.push('Draft lama & ID_Kirim (' + (lamaId || '-') + ') direset');
      draftReset = true;
    }
  }

  hitungSeleksi_(sh);
  const after = baca_(sh, row);
  const targetLabel = (after[C.ID] || lamaId || ('Baris ' + row + ' (' + after[C.NO] + ' - ' + after[C.MITRA] + ')'));

  return {
    ok: true,
    row: formatBaris_(after),
    draftReset: draftReset,
    targetLabel: targetLabel,
    auditDetail: diffs.length ? diffs.join('; ') : 'Tidak ada perubahan'
  };
}

/**
 * Hapus baris tracking:
 * - Sinkronisasi Gmail dulu jika status aktif.
 * - Baris yang sudah pernah terkirim HANYA boleh dihapus oleh admin.
 * - Baris disalin ke tab "Arsip_Tracking" sebelum dihapus.
 * - Draft Gmail dihapus jika masih ada.
 */
function apiDeleteRow_(ss, sh, payload, user, role) {
  const row = cariBarisApi_(sh, payload);
  let r = baca_(sh, row);

  if (AKTIF.indexOf(r[C.STATUS]) > -1) {
    try {
      sinkronBaris_(sh, r, hariLibur_());
      r = baca_(sh, row);
    } catch (syncErr) {
      set_(sh, row, C.CATATAN, 'Gagal sinkron sebelum hapus: ' + syncErr.message);
      throw new Error('Gagal memeriksa status Gmail sebelum menghapus. Coba Refresh dulu. (' + syncErr.message + ')');
    }
  }

  const terkirim = pernahTerkirim_(r);
  if (terkirim && role !== 'admin') {
    const err = new Error('Baris ini sudah pernah terkirim. Hanya admin yang boleh menghapusnya.');
    err.code = 'FORBIDDEN';
    throw err;
  }

  const snap = {
    idKirim: String(r[C.ID] || ''),
    no: String(r[C.NO] === undefined ? '' : r[C.NO]),
    customer: String(r[C.CUSTOMER] || ''),
    mitra: String(r[C.MITRA] || ''),
    status: String(r[C.STATUS] || 'Belum Ada Draft'),
    tahap: String(r[C.TAHAP] || '-'),
    pic: String(r[C.PIC] || '-')
  };

  arsipkanBaris_(ss, r, user, snap.status);
  if (r[C.DRAFT]) hapusDraft_(r[C.DRAFT]);
  sh.deleteRow(row);
  hitungSeleksi_(sh);

  const targetLabel = snap.idKirim || ('Baris ' + row + ' (' + snap.no + ' - ' + snap.mitra + ')');
  const auditDetail = 'Diarsipkan ke ' + SHEET_ARSIP +
    ' | No.: ' + snap.no +
    ' | Customer: ' + snap.customer +
    ' | Mitra: ' + snap.mitra +
    ' | Status: ' + snap.status +
    ' | Tahap: ' + snap.tahap +
    ' | PIC: ' + snap.pic;

  return {
    ok: true,
    deleted: snap,
    archivedTo: SHEET_ARSIP,
    targetLabel: targetLabel,
    auditDetail: auditDetail
  };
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
  const no = String(payload.matchNo !== undefined ? payload.matchNo : (payload.no || '')).trim();
  const mitra = String(payload.matchMitra !== undefined ? payload.matchMitra : (payload.mitra || '')).trim();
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
    pernahTerkirim: pernahTerkirim_(r),
    riwayat: riwayat
  };
}

/** True jika baris memiliki waktu kirim atau waktu terima di siklus P3/P7 mana pun. */
function pernahTerkirim_(r) {
  for (let rev = 0; rev <= CFG.MAKS_REVISI; rev++) {
    for (let i = 0; i < TAHAP.length; i++) {
      const k = kol_(TAHAP[i], rev);
      if (r[k.kirim] || r[k.balas]) return true;
    }
  }
  return false;
}

/** Validasi 1 email atau daftar email dipisah koma/titik koma. */
function validasiEmailDaftar_(nilai, label, wajib) {
  const teks = String(nilai || '').trim();
  if (!teks) {
    if (wajib) throw new Error(label + ' wajib diisi.');
    return;
  }
  const pola = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const bagian = teks.split(/[,;]+/).map(s => s.trim()).filter(Boolean);
  if (!bagian.length) {
    if (wajib) throw new Error(label + ' wajib diisi.');
    return;
  }
  if (wajib && bagian.length > 1 && label === 'Email PIC Mitra') {
    throw new Error('Email PIC Mitra cukup 1 alamat email. Gunakan kolom CC untuk tambahan email.');
  }
  const tidakValid = bagian.filter(e => !pola.test(e));
  if (tidakValid.length) {
    throw new Error('Format ' + label + ' tidak valid: ' + tidakValid.join(', '));
  }
}

/* ---------- ARSIP TRACKING ---------- */

function pastikanSheetArsip_(ss) {
  let sh = ss.getSheetByName(SHEET_ARSIP);
  const header = ARSIP_PREFIX_HEADER.concat(judul_());
  if (!sh) {
    sh = ss.insertSheet(SHEET_ARSIP);
    if (sh.getMaxColumns() < header.length) {
      sh.insertColumnsAfter(sh.getMaxColumns(), header.length - sh.getMaxColumns());
    }
    sh.getRange(1, 1, 1, header.length).setValues([header]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, header.length)
      .setFontWeight('bold')
      .setBackground('#5c080e')
      .setFontColor('#ffffff');
    sh.setColumnWidth(1, 165);
    sh.setColumnWidth(2, 120);
    sh.setColumnWidth(3, 150);
  }
  return sh;
}

function arsipkanBaris_(ss, r, user, statusTerakhir) {
  const sh = pastikanSheetArsip_(ss);
  const dataKolom = [];
  for (let col = 1; col <= LEBAR; col++) {
    dataKolom.push(r[col] === undefined ? '' : r[col]);
  }
  const barisBaru = [formatTanggal_(new Date()), user, statusTerakhir].concat(dataKolom);
  sh.appendRow(barisBaru);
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
