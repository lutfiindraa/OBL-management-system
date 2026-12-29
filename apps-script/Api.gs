/**
 * API WEB APP — TRACKING EMAIL MITRA (Api.gs)
 *
 * Script Properties wajib diisi sebelum digunakan:
 * - SPREADSHEET_ID       : ID spreadsheet salinan/produksi utama (data Tracking Email Mitra)
 * - USERS_SPREADSHEET_ID : ID spreadsheet TERPISAH khusus data user (hanya akun utama)
 * - API_TOKEN            : token rahasia acak (harus sama dengan GAS_API_TOKEN di backend/.env)
 *
 * Deploy sebagai Web App:
 * - Execute as: Me (akun utama)
 * - Who has access: Anyone
 */

const SHEET_AUDIT = 'Audit_Log';
const SHEET_ARSIP = 'Arsip_Tracking';
const SHEET_USERS = 'Users';
const SHEET_USER_AUDIT = 'Audit_Log_User';
const AUDIT_HEADER = ['Waktu', 'User', 'Aksi', 'ID_Kirim / Baris', 'Hasil'];
const USER_HEADER = ['Email', 'Nama', 'Role', 'Status', 'PIC_Drafter', 'Dibuat', 'Diperbarui', 'Diperbarui_Oleh', 'Login_Terakhir', 'Link_Gmail_Delegasi'];
const USER_AUDIT_HEADER = ['Waktu', 'Aktor', 'Aksi', 'Target_Email', 'Detail'];
const VALID_ROLES = ['owner', 'admin', 'drafter', 'viewer'];
const VALID_STATUSES = ['pending', 'active', 'disabled', 'rejected'];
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
    const role = String(body.role || 'viewer').trim().toLowerCase();
    const payload = body.payload || {};

    // 2. Aksi baca saja (tidak mengubah sheet)
    if (action === 'ping') {
      const ss = getSpreadsheet_();
      const hasUsersProp = Boolean(PropertiesService.getScriptProperties().getProperty('USERS_SPREADSHEET_ID'));
      return jsonOut_({
        ok: true,
        message: 'Koneksi Apps Script berhasil.',
        spreadsheetName: ss.getName(),
        usersSpreadsheetConfigured: hasUsersProp,
        picList: CFG.PIC_DRAFTER,
        sheets: ss.getSheets().map(s => s.getName())
      });
    }

    if (action === 'getUserByEmail') {
      const email = normalizeEmail_(payload.email);
      if (!email) return jsonOut_({ ok: false, error: 'Email wajib diisi.' });
      const userObj = findUserInSheet_(getUsersSpreadsheet_(), email);
      return jsonOut_({ ok: true, user: userObj || null, picList: CFG.PIC_DRAFTER });
    }

    if (action === 'listRows') {
      if (['viewer', 'drafter', 'admin', 'owner'].indexOf(role) === -1) {
        return jsonOut_({ ok: false, code: 'FORBIDDEN', error: 'Akses ditolak.' });
      }
      const ss = getSpreadsheet_();
      const sh = ss.getSheetByName(CFG.SHEET);
      if (!sh) throw new Error('Sheet "' + CFG.SHEET + '" tidak ditemukan.');
      return jsonOut_(buildListResponse_(sh));
    }

    if (action === 'lookupProject') {
      if (['drafter', 'admin', 'owner'].indexOf(role) === -1) {
        return jsonOut_({ ok: false, code: 'FORBIDDEN', error: 'Akses ditolak: hanya Drafter, Admin, atau Owner.' });
      }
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
      if (role !== 'admin' && role !== 'owner') {
        return jsonOut_({ ok: false, code: 'FORBIDDEN', error: 'Akses ditolak: hanya Admin atau Owner.' });
      }
      const ss = getSpreadsheet_();
      return jsonOut_({ ok: true, logs: bacaAudit_(ss, Number(payload.limit) || 100) });
    }

    if (action === 'listUsers') {
      if (role !== 'admin' && role !== 'owner') {
        return jsonOut_({ ok: false, code: 'FORBIDDEN', error: 'Akses ditolak: hanya Admin atau Owner.' });
      }
      const uss = getUsersSpreadsheet_();
      const users = readAllUsers_(uss);
      return jsonOut_({ ok: true, users: users, picList: CFG.PIC_DRAFTER });
    }

    if (action === 'listUserAudit') {
      if (role !== 'admin' && role !== 'owner') {
        return jsonOut_({ ok: false, code: 'FORBIDDEN', error: 'Akses ditolak: hanya Admin atau Owner.' });
      }
      const uss = getUsersSpreadsheet_();
      return jsonOut_({ ok: true, logs: bacaUserAudit_(uss, Number(payload.limit) || 150) });
    }

    // 3. Aksi tulis pada Spreadsheet User terpisah (dilindungi ScriptLock)
    const aksiUserTulis = ['authGoogleLogin', 'createUser', 'updateUser', 'transferOwnership', 'updateOwnGmailLink'];
    if (aksiUserTulis.indexOf(action) !== -1) {
      const lock = LockService.getScriptLock();
      if (!lock.tryLock(30000)) {
        return jsonOut_({ ok: false, error: 'Sistem sedang sibuk memproses permintaan lain. Silakan coba beberapa saat lagi.' });
      }
      try {
        const uss = getUsersSpreadsheet_();
        if (action === 'authGoogleLogin') {
          return jsonOut_(apiAuthGoogleLogin_(uss, payload));
        }
        if (action === 'createUser') {
          return jsonOut_(apiCreateUser_(uss, payload, role, user));
        }
        if (action === 'updateUser') {
          return jsonOut_(apiUpdateUser_(uss, payload, role, user));
        }
        if (action === 'transferOwnership') {
          return jsonOut_(apiTransferOwnership_(uss, payload, role, user));
        }
        if (action === 'updateOwnGmailLink') {
          return jsonOut_(apiUpdateOwnGmailLink_(uss, payload, user));
        }
      } catch (err) {
        const out = { ok: false, error: err.message || String(err) };
        if (err.code) out.code = err.code;
        return jsonOut_(out);
      } finally {
        lock.releaseLock();
      }
    }

    // 4. Semua aksi yang menulis ke sheet utama wajib memakai ScriptLock & role minimal Drafter
    const aksiTulis = ['createRow', 'editRow', 'deleteRow', 'createDraft', 'refreshRow', 'refreshAll', 'cancelRow'];
    if (aksiTulis.indexOf(action) === -1) {
      return jsonOut_({ ok: false, error: 'Aksi tidak dikenal: ' + action });
    }
    if (['drafter', 'admin', 'owner'].indexOf(role) === -1) {
      return jsonOut_({ ok: false, code: 'FORBIDDEN', error: 'Akses ditolak: Anda tidak memiliki izin untuk mengubah data.' });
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
  if (terkirim && role !== 'admin' && role !== 'owner') {
    const err = new Error('Baris ini sudah pernah terkirim. Hanya Admin atau Owner yang boleh menghapusnya.');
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
    'Diterima': 0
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
      status: ['Belum Ada Draft', 'Draft Siap', 'Menunggu Balasan', 'Dibalas Tanpa Lampiran', 'Diterima'],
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

/* ---------- MANAJEMEN USER (SPREADSHEET TERPISAH) ---------- */

function getUsersSpreadsheet_() {
  const id = String(PropertiesService.getScriptProperties().getProperty('USERS_SPREADSHEET_ID') || '').trim();
  if (!id) {
    throw new Error('USERS_SPREADSHEET_ID belum diisi di Script Properties.');
  }
  const mainId = String(PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID') || '').trim();
  if (mainId && id === mainId) {
    throw new Error('USERS_SPREADSHEET_ID tidak boleh sama dengan SPREADSHEET_ID utama.');
  }
  return SpreadsheetApp.openById(id);
}

function pastikanSheetUsers_(uss) {
  let sh = uss.getSheetByName(SHEET_USERS);
  if (!sh) {
    sh = uss.insertSheet(SHEET_USERS);
    sh.getRange(1, 1, 1, USER_HEADER.length).setValues([USER_HEADER]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, USER_HEADER.length)
      .setFontWeight('bold')
      .setBackground('#0f172a')
      .setFontColor('#ffffff');
    sh.setColumnWidth(1, 240);
    sh.setColumnWidth(2, 180);
    sh.setColumnWidth(3, 100);
    sh.setColumnWidth(4, 110);
    sh.setColumnWidth(5, 130);
    sh.setColumnWidth(6, 160);
    sh.setColumnWidth(7, 160);
    sh.setColumnWidth(8, 200);
    sh.setColumnWidth(9, 160);
    sh.setColumnWidth(10, 320);
  } else if (sh.getLastColumn() < USER_HEADER.length) {
    // Tambah kolom baru (Link_Gmail_Delegasi) pada sheet Users lama tanpa menghapus data
    sh.getRange(1, 10).setValue(USER_HEADER[9])
      .setFontWeight('bold')
      .setBackground('#0f172a')
      .setFontColor('#ffffff');
    sh.setColumnWidth(10, 320);
  }
  return sh;
}

function pastikanSheetUserAudit_(uss) {
  let sh = uss.getSheetByName(SHEET_USER_AUDIT);
  if (!sh) {
    sh = uss.insertSheet(SHEET_USER_AUDIT);
    sh.getRange(1, 1, 1, USER_AUDIT_HEADER.length).setValues([USER_AUDIT_HEADER]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, USER_AUDIT_HEADER.length)
      .setFontWeight('bold')
      .setBackground('#0f172a')
      .setFontColor('#ffffff');
    sh.setColumnWidth(1, 165);
    sh.setColumnWidth(2, 220);
    sh.setColumnWidth(3, 190);
    sh.setColumnWidth(4, 240);
    sh.setColumnWidth(5, 360);
  }
  return sh;
}

function catatUserAudit_(uss, aktor, aksi, targetEmail, detail) {
  try {
    const sh = pastikanSheetUserAudit_(uss);
    sh.appendRow([formatTanggal_(new Date()), String(aktor || 'system'), String(aksi || ''), String(targetEmail || '-'), String(detail || '')]);
  } catch (e) {
    Logger.log('Gagal catat Audit_Log_User: ' + e.message);
  }
}

function bacaUserAudit_(uss, limit) {
  const sh = uss.getSheetByName(SHEET_USER_AUDIT);
  if (!sh || sh.getLastRow() < 2) return [];
  const last = sh.getLastRow();
  const count = Math.min(Math.max(limit || 150, 1), last - 1);
  const start = last - count + 1;
  const rows = sh.getRange(start, 1, count, USER_AUDIT_HEADER.length).getValues();
  return rows.reverse().map(r => ({
    waktu: r[0] instanceof Date ? formatTanggal_(r[0]) : String(r[0] || ''),
    aktor: String(r[1] || ''),
    aksi: String(r[2] || ''),
    targetEmail: String(r[3] || ''),
    detail: String(r[4] || '')
  }));
}

function normalizeEmail_(email) {
  return String(email || '').trim().toLowerCase();
}

function rowToUserObj_(rowValues, rowNum) {
  const rawRole = String(rowValues[2] || 'viewer').trim().toLowerCase();
  const rawStatus = String(rowValues[3] || 'pending').trim().toLowerCase();
  return {
    row: rowNum,
    email: normalizeEmail_(rowValues[0]),
    name: String(rowValues[1] || '').trim(),
    role: VALID_ROLES.indexOf(rawRole) !== -1 ? rawRole : 'viewer',
    status: VALID_STATUSES.indexOf(rawStatus) !== -1 ? rawStatus : 'pending',
    picName: String(rowValues[4] || '').trim(),
    createdAt: rowValues[5] instanceof Date ? formatTanggal_(rowValues[5]) : String(rowValues[5] || ''),
    updatedAt: rowValues[6] instanceof Date ? formatTanggal_(rowValues[6]) : String(rowValues[6] || ''),
    updatedBy: String(rowValues[7] || '').trim(),
    lastLoginAt: rowValues[8] instanceof Date ? formatTanggal_(rowValues[8]) : String(rowValues[8] || ''),
    gmailDelegationUrl: String(rowValues[9] || '').trim()
  };
}

function normalisasiLinkGmailDelegasi_(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  const withoutHash = value.split('#')[0].trim();
  const match = withoutHash.match(/^https:\/\/mail\.google\.com\/mail\/u\/(\d+)\/d\/([A-Za-z0-9._=-]+)\/?$/);
  if (!match) {
    throw new Error('Format Link Gmail Delegasi tidak valid. Gunakan format: https://mail.google.com/mail/u/<angka>/d/<kode>/');
  }
  return 'https://mail.google.com/mail/u/' + match[1] + '/d/' + match[2] + '/';
}

function readAllUsers_(uss) {
  const sh = pastikanSheetUsers_(uss);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const values = sh.getRange(2, 1, last - 1, USER_HEADER.length).getValues();
  const out = [];
  for (let i = 0; i < values.length; i++) {
    const email = normalizeEmail_(values[i][0]);
    if (!email) continue;
    out.push(rowToUserObj_(values[i], i + 2));
  }
  const roleOrder = { owner: 0, admin: 1, drafter: 2, viewer: 3 };
  const statusOrder = { pending: 0, active: 1, disabled: 2, rejected: 3 };
  out.sort((a, b) => {
    const sd = (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9);
    if (sd !== 0) return sd;
    const rd = (roleOrder[a.role] ?? 9) - (roleOrder[b.role] ?? 9);
    if (rd !== 0) return rd;
    return a.email.localeCompare(b.email);
  });
  return out;
}

function findUserInSheet_(uss, email) {
  const target = normalizeEmail_(email);
  if (!target) return null;
  const users = readAllUsers_(uss);
  for (let i = 0; i < users.length; i++) {
    if (users[i].email === target) return users[i];
  }
  return null;
}

function makeForbiddenError_(msg) {
  const err = new Error(msg);
  err.code = 'FORBIDDEN';
  return err;
}

function apiAuthGoogleLogin_(uss, payload) {
  const email = normalizeEmail_(payload.email);
  const name = String(payload.name || '').trim() || email.split('@')[0];
  const ownerEmail = normalizeEmail_(payload.ownerEmail);
  if (!email) throw new Error('Email dari token Google tidak valid.');

  const sh = pastikanSheetUsers_(uss);
  const now = formatTanggal_(new Date());
  const users = readAllUsers_(uss);
  const hasOwner = users.some(u => u.role === 'owner');
  let existing = null;
  for (let i = 0; i < users.length; i++) {
    if (users[i].email === email) {
      existing = users[i];
      break;
    }
  }

  if (!existing) {
    const isBootstrapOwner = !hasOwner && ownerEmail && email === ownerEmail;
    const role = isBootstrapOwner ? 'owner' : 'viewer';
    const status = isBootstrapOwner ? 'active' : 'pending';
    const values = [[email, name, role, status, '', now, now, isBootstrapOwner ? 'system:bootstrap' : 'system:google-login', now, '']];
    sh.getRange(sh.getLastRow() + 1, 1, 1, USER_HEADER.length).setValues(values);
    catatUserAudit_(
      uss,
      email,
      isBootstrapOwner ? 'bootstrapOwner' : 'registerPending',
      email,
      isBootstrapOwner ? 'Akun Owner pertama dibuat otomatis dari OWNER_EMAIL' : 'Akun baru menunggu persetujuan admin'
    );
    return {
      ok: true,
      user: findUserInSheet_(uss, email),
      isNew: true,
      picList: CFG.PIC_DRAFTER
    };
  }

  let newName = existing.name;
  if (!newName || (name && name !== existing.name && existing.name === email.split('@')[0])) {
    newName = name;
  }
  let newRole = existing.role;
  let newStatus = existing.status;
  let updatedBy = existing.updatedBy;
  let promotedOwner = false;

  if (!hasOwner && ownerEmail && email === ownerEmail) {
    newRole = 'owner';
    newStatus = 'active';
    updatedBy = 'system:bootstrap';
    promotedOwner = true;
  }

  const r = existing.row;
  sh.getRange(r, 2).setValue(newName);
  sh.getRange(r, 3).setValue(newRole);
  sh.getRange(r, 4).setValue(newStatus);
  sh.getRange(r, 7).setValue(promotedOwner ? now : (existing.updatedAt || now));
  sh.getRange(r, 8).setValue(updatedBy);
  sh.getRange(r, 9).setValue(now);

  if (promotedOwner) {
    catatUserAudit_(uss, email, 'bootstrapOwner', email, 'Dipromosikan menjadi Owner pertama dari OWNER_EMAIL');
  }

  return {
    ok: true,
    user: findUserInSheet_(uss, email),
    isNew: false,
    picList: CFG.PIC_DRAFTER
  };
}

function apiCreateUser_(uss, payload, reqRole, reqActor) {
  const actorEmail = normalizeEmail_(payload.actorEmail || reqActor);
  const actor = findUserInSheet_(uss, actorEmail);
  if (!actor || actor.status !== 'active' || (actor.role !== 'admin' && actor.role !== 'owner')) {
    throw makeForbiddenError_('Akses ditolak: hanya Admin atau Owner aktif yang boleh mendaftarkan user.');
  }

  const email = normalizeEmail_(payload.email);
  const name = String(payload.name || '').trim();
  const role = String(payload.role || 'viewer').trim().toLowerCase();
  const picName = String(payload.picName || '').trim();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Format email tidak valid.');
  }
  if (role === 'owner') {
    throw makeForbiddenError_('Role Owner tidak bisa diberikan melalui pendaftaran user. Gunakan Pindahkan Ownership.');
  }
  if (['admin', 'drafter', 'viewer'].indexOf(role) === -1) {
    throw new Error('Role tidak valid. Pilih admin, drafter, atau viewer.');
  }
  if (role === 'drafter') {
    if (!picName || CFG.PIC_DRAFTER.indexOf(picName) === -1) {
      throw new Error('Untuk role Drafter, pilih nama PIC dari daftar CFG.PIC_DRAFTER.');
    }
  }

  const existing = findUserInSheet_(uss, email);
  if (existing) {
    throw new Error('Email "' + email + '" sudah terdaftar (status: ' + existing.status + ').');
  }

  const sh = pastikanSheetUsers_(uss);
  const now = formatTanggal_(new Date());
  const storedPic = role === 'drafter' ? picName : '';
  sh.getRange(sh.getLastRow() + 1, 1, 1, USER_HEADER.length).setValues([[
    email,
    name || email.split('@')[0],
    role,
    'active',
    storedPic,
    now,
    now,
    actor.email,
    '',
    ''
  ]]);

  catatUserAudit_(
    uss,
    actor.email,
    'createUser',
    email,
    'Role: ' + role + ' | Status: active' + (storedPic ? (' | PIC: ' + storedPic) : '')
  );

  return { ok: true, user: findUserInSheet_(uss, email), picList: CFG.PIC_DRAFTER };
}

function apiUpdateUser_(uss, payload, reqRole, reqActor) {
  const actorEmail = normalizeEmail_(payload.actorEmail || reqActor);
  const actor = findUserInSheet_(uss, actorEmail);
  if (!actor || actor.status !== 'active' || (actor.role !== 'admin' && actor.role !== 'owner')) {
    throw makeForbiddenError_('Akses ditolak: hanya Admin atau Owner aktif yang boleh mengelola user.');
  }

  const targetEmail = normalizeEmail_(payload.email);
  if (!targetEmail) throw new Error('Email user tujuan wajib diisi.');
  const target = findUserInSheet_(uss, targetEmail);
  if (!target) throw new Error('User "' + targetEmail + '" tidak ditemukan.');

  if (target.role === 'owner') {
    throw makeForbiddenError_('Akun Owner tidak dapat diubah, dinonaktifkan, ditolak, atau diturunkan rolenya.');
  }

  let newRole = target.role;
  let newStatus = target.status;
  let newPic = target.picName;
  let newName = target.name;
  const diffs = [];

  if (payload.name !== undefined) {
    const candidateName = String(payload.name || '').trim();
    if (candidateName && candidateName !== target.name) {
      newName = candidateName;
      diffs.push('Nama: "' + target.name + '" -> "' + newName + '"');
    }
  }

  if (payload.role !== undefined) {
    const candidateRole = String(payload.role || '').trim().toLowerCase();
    if (candidateRole === 'owner') {
      throw makeForbiddenError_('Tidak dapat menetapkan role Owner di sini. Gunakan Pindahkan Ownership.');
    }
    if (['admin', 'drafter', 'viewer'].indexOf(candidateRole) === -1) {
      throw new Error('Role tidak valid.');
    }
    if (candidateRole !== target.role) {
      newRole = candidateRole;
      diffs.push('Role: ' + target.role + ' -> ' + newRole);
    }
  }

  if (payload.status !== undefined) {
    const candidateStatus = String(payload.status || '').trim().toLowerCase();
    if (VALID_STATUSES.indexOf(candidateStatus) === -1) {
      throw new Error('Status tidak valid.');
    }
    if (candidateStatus !== target.status) {
      newStatus = candidateStatus;
      diffs.push('Status: ' + target.status + ' -> ' + newStatus);
    }
  }

  if (actor.email === target.email && newStatus !== 'active') {
    throw makeForbiddenError_('Anda tidak dapat menonaktifkan atau menolak akun Anda sendiri.');
  }

  if (payload.picName !== undefined) {
    newPic = String(payload.picName || '').trim();
  }
  if (newRole === 'drafter') {
    if (!newPic || CFG.PIC_DRAFTER.indexOf(newPic) === -1) {
      throw new Error('Untuk role Drafter, pilih nama PIC dari daftar CFG.PIC_DRAFTER.');
    }
  } else {
    newPic = '';
  }
  if (newPic !== target.picName) {
    diffs.push('PIC: "' + (target.picName || '-') + '" -> "' + (newPic || '-') + '"');
  }

  const sh = pastikanSheetUsers_(uss);
  const now = formatTanggal_(new Date());
  sh.getRange(target.row, 2).setValue(newName);
  sh.getRange(target.row, 3).setValue(newRole);
  sh.getRange(target.row, 4).setValue(newStatus);
  sh.getRange(target.row, 5).setValue(newPic);
  sh.getRange(target.row, 7).setValue(now);
  sh.getRange(target.row, 8).setValue(actor.email);

  catatUserAudit_(uss, actor.email, 'updateUser', target.email, diffs.length ? diffs.join('; ') : 'Tidak ada perubahan');

  return { ok: true, user: findUserInSheet_(uss, target.email), picList: CFG.PIC_DRAFTER };
}

function apiTransferOwnership_(uss, payload, reqRole, reqActor) {
  const actorEmail = normalizeEmail_(payload.actorEmail || reqActor);
  const actor = findUserInSheet_(uss, actorEmail);
  if (!actor || actor.status !== 'active' || actor.role !== 'owner') {
    throw makeForbiddenError_('Akses ditolak: hanya Owner aktif yang dapat memindahkan ownership.');
  }

  const targetEmail = normalizeEmail_(payload.targetEmail);
  if (!targetEmail) throw new Error('Email penerima ownership wajib diisi.');
  if (targetEmail === actor.email) {
    throw new Error('Anda sudah menjadi Owner.');
  }

  const target = findUserInSheet_(uss, targetEmail);
  if (!target) throw new Error('Akun tujuan "' + targetEmail + '" tidak ditemukan.');
  if (target.status !== 'active') {
    throw new Error('Ownership hanya dapat dipindahkan ke akun yang berstatus aktif.');
  }

  const sh = pastikanSheetUsers_(uss);
  const now = formatTanggal_(new Date());

  // Pastikan tepat satu Owner: target -> owner, owner lama -> admin
  sh.getRange(target.row, 3).setValue('owner');
  sh.getRange(target.row, 5).setValue('');
  sh.getRange(target.row, 7).setValue(now);
  sh.getRange(target.row, 8).setValue(actor.email);

  sh.getRange(actor.row, 3).setValue('admin');
  sh.getRange(actor.row, 7).setValue(now);
  sh.getRange(actor.row, 8).setValue(actor.email);

  catatUserAudit_(
    uss,
    actor.email,
    'transferOwnership',
    target.email,
    'Ownership dipindahkan dari ' + actor.email + ' -> ' + target.email + ' (Owner lama menjadi Admin)'
  );

  return {
    ok: true,
    oldOwner: findUserInSheet_(uss, actor.email),
    newOwner: findUserInSheet_(uss, target.email)
  };
}

function apiUpdateOwnGmailLink_(uss, payload, reqActor) {
  const actorEmail = normalizeEmail_(payload.actorEmail || reqActor);
  const actor = findUserInSheet_(uss, actorEmail);
  if (!actor || actor.status !== 'active') {
    throw makeForbiddenError_('Akses ditolak: akun Anda belum aktif.');
  }

  const normalizedUrl = normalisasiLinkGmailDelegasi_(payload.gmailDelegationUrl);
  const sh = pastikanSheetUsers_(uss);
  const now = formatTanggal_(new Date());

  sh.getRange(actor.row, 10).setValue(normalizedUrl);
  sh.getRange(actor.row, 7).setValue(now);
  sh.getRange(actor.row, 8).setValue(actor.email);

  catatUserAudit_(
    uss,
    actor.email,
    'updateGmailLink',
    actor.email,
    normalizedUrl ? ('Diperbarui: ' + normalizedUrl) : 'Dikosongkan'
  );

  return {
    ok: true,
    user: findUserInSheet_(uss, actor.email)
  };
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
