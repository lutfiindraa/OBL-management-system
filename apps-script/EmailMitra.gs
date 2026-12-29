/**
 * AUTOMASI EMAIL MITRA v15
 * 1 baris = 1 proyek + 1 mitra. No. diisi drafter (sesuai Monitoring OBL), ID_Kirim dibuat otomatis.
 * Zona waktu project dan spreadsheet harus Asia/Jakarta.
 */
const CFG = {
  SHEET: 'Tracking_Email_Mitra',
  SHEET_OBL: 'Monitoring OBL',
  PIC_DRAFTER: ['Maria', 'Gina', 'Dewi', 'Puput', 'Lutfi', 'Rio'],
  MAKS_REVISI: 5,
  JAM_TUTUP: 17,
  KALENDER_LIBUR: 'en.indonesian.official#holiday@group.v.calendar.google.com',
  BUKAN_LIBUR: [],     // judul acara kalender yang tetap dianggap hari kerja
  OBL: { NO: 'A', CUSTOMER: 'AV', PERIHAL: 'AT', WITEL: 'BK', SEGMEN: 'L', LINK: 'BI' }
};

const TAHAP = ['P3', 'P7'];
const LABEL_TAHAP = { P3: 'P3 (SPH)', P7: 'P7 (SKM)' };
const SIKLUS = ['Baru', 'Revisi 1', 'Revisi 2', 'Revisi 3', 'Revisi 4', 'Revisi 5'];
const C = {
  ID: 1, NO: 2, CUSTOMER: 3, PERIHAL: 4, WITEL: 5, SEGMEN: 6, LINK: 7, MITRA: 8, EMAIL: 9, CC: 10, PIC: 11,
  AKSI: 12, TAHAP: 13, REVISI: 14, STATUS: 15, SELEKSI: 16, CATATAN: 17, HK_P3: 18, HK_P7: 19, HK_TOTAL: 20,
  RIWAYAT: 21, T_DRAFT: 69, DRAFT: 70, THREAD: 71, AKSI_LANJUT: 72
};
const WAJIB = [C.NO, C.MITRA, C.EMAIL, C.PIC];
const LEBAR = C.AKSI_LANJUT;
const AKTIF = ['Draft Siap', 'Menunggu Balasan', 'Dibalas Tanpa Lampiran'];

/** Mengambil daftar ID_Kirim (huruf kapital) dari tab Arsip_Tracking agar ID baru tidak kembar. */
function idArsip_() {
  const arsip = getSpreadsheet_().getSheetByName('Arsip_Tracking');
  if (!arsip || arsip.getLastRow() < 2) return [];
  // Kolom 1-3 = Waktu Arsip, Dihapus Oleh, Status Terakhir; kolom 4 = ID_Kirim
  return arsip.getRange(2, 4, arsip.getLastRow() - 1, 1).getValues()
    .map(v => String(v[0] || '').trim().toUpperCase())
    .filter(Boolean);
}

/** Membuka spreadsheet berdasarkan SPREADSHEET_ID yang disimpan di Script Properties. */
function getSpreadsheet_() {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('SPREADSHEET_ID belum diisi di Script Properties.');
  return SpreadsheetApp.openById(id.trim());
}

/** Letak kolom sebuah siklus (rev 0 = Baru): 8 kolom, P3 dulu lalu P7. */
function kol_(tahap, rev) {
  const awal = C.RIWAYAT + rev * 8 + TAHAP.indexOf(tahap) * 4;
  return { kirim: awal, balas: awal + 1, hk: awal + 2, file: awal + 3 };
}

function judul_() {
  const h = ['ID_Kirim', 'No.', 'Nama Customer (KB)', 'Perihal Pekerjaan', 'Witel', 'Segmen', 'Link Folder SharePoint',
    'Nama Mitra', 'Email PIC Mitra', 'Email CC Tim', 'PIC Drafter', 'Aksi', 'Tahap Aktif', 'Siklus / Revisi', 'Status',
    'Hasil Seleksi', 'Catatan', 'Durasi Respons HK P3', 'Durasi Respons HK P7', 'Durasi Respons HK Total'];
  ['BARU', 'R1', 'R2', 'R3', 'R4', 'R5'].forEach(s => TAHAP.forEach(t =>
    ['Waktu Kirim ' + t, 'Waktu Terima ' + t, 'Durasi Respons HK ' + t, 'Lampiran ' + (t === 'P3' ? 'SPH ' : 'SKM ') + t]
      .forEach(j => h.push(j + ' (' + s + ')'))));
  return h.concat(['Waktu Draft', 'Draft_ID', 'Thread_ID', 'Aksi Lanjutan']);
}

/** Nama kolom di versi sebelumnya (v7, lalu v5), agar data lama ikut pindah saat susunan berubah. */
function namaLama_(h) {
  const v7 = h.replace(/Lampiran (SPH|SKM)/, 'File Lampiran');
  const v5 = v7.replace('Durasi Respons HK', 'HK').replace('File Lampiran', 'Lampiran File').replace('Waktu Terima', 'Waktu Balas');
  return [v7, v5];
}

/* ---------- SETUP (aman dijalankan ulang, login email utama) ---------- */

function setupSheet() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = getSpreadsheet_();
    const judul = judul_();
    let sh = ss.getSheetByName(CFG.SHEET);
    const kepala = sh ? sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0] : [];

    // Susunan kolom sama persis: hanya rapikan tampilan, isi tidak disentuh
    if (sh && judul.every((h, i) => kepala[i] === h)) return rapikan_(sh);

    // Susunan beda: sheet lama disimpan sebagai cadangan, tidak pernah dihapus
    let lama = [];
    if (sh) {
      if (['ID_Kirim', 'No.', 'Waktu Draft'].every(h => kepala.indexOf(h) > -1)) lama = sh.getDataRange().getValues().slice(1);
      sh.setName(CFG.SHEET + '_backup_' + Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyyMMdd_HHmmss'));
    }

    sh = ss.insertSheet(CFG.SHEET);
    if (sh.getMaxColumns() < LEBAR) sh.insertColumnsAfter(sh.getMaxColumns(), LEBAR - sh.getMaxColumns());
    sh.getRange(1, 1, 1, LEBAR).setValues([judul]);
    if (lama.length) {
      // Pindahkan data berdasarkan NAMA kolom, bukan posisinya
      const idx = h => {
        const f = [h].concat(namaLama_(h)).map(x => kepala.indexOf(x)).find(x => x > -1);
        return f === undefined ? -1 : f;
      };
      const data = lama.map(b => judul.map(h => idx(h) > -1 ? b[idx(h)] : ''));
      sh.getRange(2, 1, data.length, LEBAR).setValues(data);
    }
    rapikan_(sh);
    sh.getRange(1, C.RIWAYAT + 8, 1, CFG.MAKS_REVISI * 8).shiftColumnGroupDepth(1);
    sh.collapseAllColumnGroups();
  } finally {
    lock.releaseLock();
  }
}

/** Warna, lebar kolom, dropdown, dan format tanggal. Tidak mengubah isi sel. */
function rapikan_(sh) {
  const baris = sh.getMaxRows();
  const n = baris - 1;
  const semua = sh.getRange(1, 1, baris, LEBAR);

  sh.setFrozenRows(1);
  sh.setFrozenColumns(C.PERIHAL);
  semua.setFontFamily('Roboto').setVerticalAlignment('bottom')
    .setBorder(true, true, true, true, true, true, '#999999', SpreadsheetApp.BorderStyle.SOLID);
  sh.getBandings().forEach(b => b.remove());
  semua.applyRowBanding().setHeaderRowColor('#415e8f').setFirstRowColor('#ffffff').setSecondRowColor('#f7f9fd');
  sh.getRange(1, 1, 1, LEBAR).setFontFamily('Montserrat').setFontWeight('bold').setFontColor('#ffffff')
    .setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
  sh.setRowHeight(1, 46);

  sh.setColumnWidths(1, LEBAR, 130);
  const lebar = {};
  lebar[C.ID] = 200; lebar[C.NO] = 60; lebar[C.CUSTOMER] = 200; lebar[C.PERIHAL] = 260; lebar[C.LINK] = 220;
  lebar[C.EMAIL] = 210; lebar[C.CC] = 220; lebar[C.AKSI] = 210; lebar[C.STATUS] = 180; lebar[C.PIC] = 150; lebar[C.SELEKSI] = 150;
  lebar[C.CATATAN] = 240; lebar[C.AKSI_LANJUT] = 250;
  lebar[C.T_DRAFT] = 160; lebar[C.DRAFT] = 190; lebar[C.THREAD] = 190;
  Object.keys(lebar).forEach(k => sh.setColumnWidth(Number(k), lebar[k]));
  [C.CUSTOMER, C.PERIHAL, C.CC, C.CATATAN].forEach(k => sh.getRange(2, k, n).setWrap(true));
  sh.getRange(2, C.LINK, n).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);

  const daftar = v => SpreadsheetApp.newDataValidation().requireValueInList(v, true).build();
  // Dropdown yang sudah ada tidak ditimpa, supaya gaya chip/warna yang diatur manual tidak hilang
  const dropdown = (col, pilihan) => {
    if (!sh.getRange(2, col).getDataValidation()) sh.getRange(2, col, n).setDataValidation(daftar(pilihan));
  };
  // Daftar PIC selalu mengikuti CFG.PIC_DRAFTER
  sh.getRange(2, C.PIC, n).setDataValidation(daftar(CFG.PIC_DRAFTER));
  dropdown(C.AKSI, ['BUAT DRAFT P3 (SPH)', 'BUAT DRAFT P7 (SKM)']);
  dropdown(C.AKSI_LANJUT, ['REFRESH (BARIS INI)', 'REFRESH (SEMUA BARIS)', 'BATALKAN STATUS TAHAP AKTIF']);

  for (let rev = 0; rev <= CFG.MAKS_REVISI; rev++) {
    TAHAP.forEach(t => {
      const k = kol_(t, rev);
      sh.getRange(2, k.kirim, n, 2).setNumberFormat('dd/MM/yyyy HH:mm:ss');
      sh.getRange(2, k.file, n).setWrap(true);
    });
  }
  sh.getRange(2, C.T_DRAFT, n).setNumberFormat('dd/MM/yyyy HH:mm:ss');

  // Kolom wajib diisi drafter: kuning pastel
  WAJIB.forEach(col => sh.getRange(2, col, n).setBackground('#ffffee'));

  const warna = (kolom, teks, latar) => SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo(teks).setBackground(latar).setRanges([sh.getRange(2, kolom, n)]).build();
  sh.setConditionalFormatRules([
    warna(C.TAHAP, LABEL_TAHAP.P3, '#d3e3fd'), warna(C.TAHAP, LABEL_TAHAP.P7, '#e6d9f7'),
    warna(C.STATUS, 'Draft Siap', '#fff2b3'), warna(C.STATUS, 'Menunggu Balasan', '#cfe2ff'),
    warna(C.STATUS, 'Dibalas Tanpa Lampiran', '#ffd8a8'), warna(C.STATUS, 'Diterima', '#c6efce'),
    warna(C.SELEKSI, 'Mitra Dipilih', '#c6efce'), warna(C.SELEKSI, 'Mitra Tidak Dipilih', '#d9d9d9'),
    warna(C.SELEKSI, 'Menunggu Seleksi', '#f1f3f4')
  ]);
}

function pasangTrigger() {
  const nama = ['handleSheetEdit', 'syncGmailStatusAndDuration'];
  ScriptApp.getProjectTriggers()
    .filter(t => nama.indexOf(t.getHandlerFunction()) > -1)
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('handleSheetEdit').forSpreadsheet(getSpreadsheet_()).onEdit().create();
  ScriptApp.newTrigger('syncGmailStatusAndDuration').timeBased().everyHours(1).create();
}

/**
 * No. di Monitoring OBL = ROW()-1, jadi bisa bergeser kalau baris disisipkan/diurutkan.
 * Kolom No. disesuaikan lagi berdasarkan Customer + Perihal (hanya jika cocok tepat 1).
 */
function sesuaikanNomor_(sh) {
  const obl = getSpreadsheet_().getSheetByName(CFG.SHEET_OBL);
  const kolom = h => obl.getRange(h + '1:' + h + obl.getLastRow()).getDisplayValues();
  const no = kolom(CFG.OBL.NO), cust = kolom(CFG.OBL.CUSTOMER), perihal = kolom(CFG.OBL.PERIHAL);
  semua_(sh).filter(r => r[C.ID]).forEach(r => {
    const cocok = no.filter((v, i) => sama_(cust[i][0], r[C.CUSTOMER]) && sama_(perihal[i][0], r[C.PERIHAL]));
    if (cocok.length === 1 && !sama_(cocok[0][0], r[C.NO])) set_(sh, r.row, C.NO, cocok[0][0]);
  });
}

/* ---------- TRIGGER 1: ON EDIT ---------- */

function handleSheetEdit(e) {
  if (!e || !e.range) return;
  const sh = e.range.getSheet();
  if (sh.getName() !== CFG.SHEET) return;

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const first = Math.max(e.range.getRow(), 2);
    const last = e.range.getLastRow();
    const kena = col => e.range.getColumn() <= col && e.range.getLastColumn() >= col;

    let adaAksi = false;
    for (let row = first; row <= last; row++) {
      try {
        if (kena(C.NO) || kena(C.MITRA)) isiOtomatis_(sh, row);
        [C.AKSI, C.AKSI_LANJUT].filter(kena).forEach(col => {
          const aksi = String(sh.getRange(row, col).getValue()).trim();
          if (!aksi) return;
          adaAksi = true;
          set_(sh, row, col, '');
          if (aksi === 'BUAT DRAFT P3 (SPH)') buatDraft_(sh, row, 'P3');
          if (aksi === 'BUAT DRAFT P7 (SKM)') buatDraft_(sh, row, 'P7');
          if (aksi === 'BATALKAN STATUS TAHAP AKTIF') {
            const hasilBatal = batalkan_(sh, row);
            if (typeof catatAudit_ === 'function') {
              const rNow = baca_(sh, row);
              const oleh = (e && e.user && e.user.getEmail && e.user.getEmail()) ? e.user.getEmail() : 'Spreadsheet';
              catatAudit_(getSpreadsheet_(), oleh, 'cancelRow:sheet', rNow[C.ID] || ('Baris ' + row), 'OK | ' + hasilBatal);
            }
          }
          if (aksi === 'REFRESH (BARIS INI)') sinkronBaris_(sh, baca_(sh, row), hariLibur_());
          if (aksi === 'REFRESH (SEMUA BARIS)') sinkronSemua_();
        });
      } catch (err) {
        set_(sh, row, C.CATATAN, err.message);
      }
    }
    if (adaAksi) hitungSeleksi_(sh);
  } finally {
    lock.releaseLock();
  }
}

/** Mengisi data proyek sebagai NILAI (bukan rumus) agar riwayat tidak berubah sendiri. */
function isiOtomatis_(sh, row) {
  const r = baca_(sh, row);
  if (r[C.ID]) return; // baris yang sudah diproses tidak diubah

  if (r[C.NO] !== '') {
    const p = cariProyek_(r[C.NO]);
    set_(sh, row, C.CUSTOMER, p.CUSTOMER);
    set_(sh, row, C.PERIHAL, p.PERIHAL);
    set_(sh, row, C.WITEL, p.WITEL);
    set_(sh, row, C.SEGMEN, p.SEGMEN);
    set_(sh, row, C.LINK, p.LINK);
  }
  // Email PIC diambil dari baris terakhir mitra yang sama (CC tidak disalin, diisi manual)
  if (r[C.MITRA] && !r[C.EMAIL]) {
    const lama = semua_(sh).filter(x => x.row !== row && sama_(x[C.MITRA], r[C.MITRA]) && x[C.EMAIL]).pop();
    if (lama) set_(sh, row, C.EMAIL, lama[C.EMAIL]);
  }
}

function cariProyek_(no) {
  const kosong = Object.keys(CFG.OBL).filter(k => !CFG.OBL[k]);
  if (kosong.length) throw new Error('Isi dulu CFG.OBL untuk: ' + kosong.join(', '));

  const obl = getSpreadsheet_().getSheetByName(CFG.SHEET_OBL);
  const nomor = obl.getRange(CFG.OBL.NO + '1:' + CFG.OBL.NO + obl.getLastRow()).getValues();
  const i = nomor.findIndex(v => String(v[0]).trim() === String(no).trim());
  if (i < 0) throw new Error('No. ' + no + ' tidak ditemukan di ' + CFG.SHEET_OBL);

  const hasil = {};
  Object.keys(CFG.OBL).forEach(k => hasil[k] = obl.getRange(CFG.OBL[k] + (i + 1)).getDisplayValue().trim());
  return hasil;
}

function buatDraft_(sh, row, tahap) {
  isiOtomatis_(sh, row);
  const r = baca_(sh, row);
  if (r[C.NO] === '' || !r[C.CUSTOMER] || !r[C.MITRA] || !r[C.EMAIL] || !r[C.PIC]) {
    throw new Error('Lengkapi No., Nama Mitra, Email PIC Mitra, dan PIC Drafter.');
  }
  if (r[C.STATUS] === 'Menunggu Balasan' || r[C.STATUS] === 'Dibalas Tanpa Lampiran') {
    throw new Error('Siklus aktif belum dibalas. Tunggu balasan atau batalkan.');
  }

  const lain = semua_(sh).filter(x => x.row !== row && sama_(x[C.CUSTOMER], r[C.CUSTOMER]) &&
    sama_(x[C.PERIHAL], r[C.PERIHAL]));

  if (lain.some(x => sama_(x[C.MITRA], r[C.MITRA]))) throw new Error('Proyek + mitra ini sudah punya baris.');

  // Siklus pertama yang belum punya balasan
  let rev = 0;
  while (rev <= CFG.MAKS_REVISI && r[kol_(tahap, rev).balas]) rev++;
  if (rev > CFG.MAKS_REVISI) throw new Error('Batas ' + CFG.MAKS_REVISI + 'x revisi ' + tahap + ' sudah habis.');

  if (tahap === 'P7') {
    if (!r[kol_('P3', 0).balas]) throw new Error('P7 hanya bisa dibuat setelah SPH (P3) diterima.');
    if (lain.some(x => x[C.TAHAP] === LABEL_TAHAP.P7 || x[kol_('P7', 0).balas])) {
      throw new Error('Proyek ini sudah punya P7 untuk mitra lain.');
    }
  }

  // Kode referensi dibuat sekali per baris dan tidak boleh kembar (termasuk dengan Arsip_Tracking)
  let ref = r[C.ID];
  if (!ref) {
    const dasar = 'OBL' + r[C.NO] + 'X' + String(r[C.MITRA]).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const dipakai = semua_(sh).map(x => String(x[C.ID] || '').toUpperCase()).concat(idArsip_());
    ref = dasar;
    for (let i = 2; dipakai.indexOf(ref.toUpperCase()) > -1; i++) ref = dasar + 'V' + i;
  }

  hapusDraft_(r[C.DRAFT]);
  r[C.TAHAP] = LABEL_TAHAP[tahap];
  const mulai = new Date();
  const opsi = { htmlBody: isiEmail_(r, rev, ref) };
  if (r[C.CC]) opsi.cc = r[C.CC];

  // Sambung ke utas lama: balas email TERAKHIR DARI MITRA
  let draft = null;
  const thread = r[C.THREAD] ? GmailApp.getThreadById(r[C.THREAD]) : null;
  const dariMitra = thread ? thread.getMessages().filter(m => !m.isDraft() && balasanMitra_(m, r[C.CC])).pop() : null;
  if (dariMitra) {
    if (alamat_(dariMitra.getFrom()) !== String(r[C.EMAIL]).trim().toLowerCase()) {
      opsi.cc = [r[C.EMAIL], r[C.CC]].filter(String).join(',');
    }
    draft = dariMitra.createDraftReplyAll('', opsi);
  } else {
    draft = GmailApp.createDraft(r[C.EMAIL], subjek_(r, ref), '', opsi);
  }

  const k = kol_(tahap, rev);
  [k.kirim, k.hk, k.file, k.balas].forEach(col => set_(sh, row, col, ''));
  set_(sh, row, C.ID, ref);
  set_(sh, row, C.TAHAP, LABEL_TAHAP[tahap]);
  set_(sh, row, C.REVISI, SIKLUS[rev]);
  set_(sh, row, C.T_DRAFT, mulai);
  set_(sh, row, C.THREAD, draft.getMessage().getThread().getId());
  set_(sh, row, C.DRAFT, draft.getId());
  set_(sh, row, C.STATUS, 'Draft Siap');
  set_(sh, row, C.CATATAN, 'Lampirkan ' + dokumen_(r).join(' dan ') + ', lalu Send.');
}

/**
 * Subjek total maksimal 240 karakter.
 * Dipotong di batas kata dengan "..." dan kode [ID_Kirim] selalu utuh di akhir.
 * Perihal lengkap tetap tampil utuh di isi email.
 */
function subjek_(r, ref) {
  const MAX = 240;
  const prefix = 'Permintaan Dokumen Mitra - ';
  const suffix = ' [' + String(ref || '').trim() + ']';
  const customer = String(r[C.CUSTOMER] || '').replace(/\s+/g, ' ').trim();
  const perihal = String(r[C.PERIHAL] || '').replace(/\s+/g, ' ').trim();

  const potongKata = (teks, batas) => {
    const bersih = String(teks || '').trim();
    if (batas <= 0) return '';
    if (bersih.length <= batas) return bersih;
    if (batas <= 3) return '...'.slice(0, batas);
    const maxIsi = batas - 3;
    const potong = bersih.slice(0, maxIsi);
    if (bersih.charAt(maxIsi) === ' ') return potong.trimEnd() + '...';
    const spasi = potong.lastIndexOf(' ');
    const hasil = spasi > 0 ? potong.slice(0, spasi) : potong;
    return hasil.trimEnd() + '...';
  };

  const full = prefix + customer + ' - ' + perihal + suffix;
  if (full.length <= MAX) return full;

  const sisaTotal = MAX - prefix.length - suffix.length - 3; // 3 untuk ' - '
  if (sisaTotal <= 0) {
    return potongKata(prefix.trim(), Math.max(0, MAX - suffix.length)) + suffix;
  }

  // Prioritaskan customer utuh jika sisa ruang untuk perihal masih memadai
  const batasPerihal = sisaTotal - customer.length;
  if (batasPerihal >= 20) {
    return prefix + customer + ' - ' + potongKata(perihal, batasPerihal) + suffix;
  }

  // Jika customer juga sangat panjang, potong keduanya di batas kata
  const targetCustomer = Math.max(12, Math.min(customer.length, Math.floor(sisaTotal * 0.45)));
  const finalCustomer = potongKata(customer, targetCustomer);
  const finalPerihal = potongKata(perihal, sisaTotal - finalCustomer.length);

  if (!finalPerihal) {
    return prefix + potongKata(customer, Math.max(0, MAX - prefix.length - suffix.length)) + suffix;
  }
  return prefix + finalCustomer + ' - ' + finalPerihal + suffix;
}

function batalkan_(sh, row) {
  let r = baca_(sh, row);
  if (r[C.STATUS] !== 'Draft Siap') {
    if (r[C.STATUS] === 'Menunggu Balasan' || r[C.STATUS] === 'Dibalas Tanpa Lampiran' || r[C.STATUS] === 'Diterima') {
      throw new Error('Email sudah terkirim dan tidak bisa dibatalkan. Jika tidak jadi dipakai, hapus baris ini (khusus admin).');
    }
    throw new Error('Pembatalan hanya bisa dilakukan saat status "Draft Siap".');
  }

  // Jalankan sinkronisasi dulu: Draft Siap bisa saja sudah dikirim di Gmail
  sinkronBaris_(sh, r, hariLibur_());
  r = baca_(sh, row);
  if (r[C.STATUS] !== 'Draft Siap') {
    throw new Error('Draft ini ternyata sudah terkirim di Gmail (status: ' + (r[C.STATUS] || '-') + '). Pembatalan ditolak. Jika tidak jadi dipakai, hapus baris ini (khusus admin).');
  }

  const tahapKode = String(r[C.TAHAP] || '').slice(0, 2);
  const rev = SIKLUS.indexOf(r[C.REVISI]);
  if (TAHAP.indexOf(tahapKode) === -1 || rev < 0) {
    throw new Error('Tahap atau siklus draft tidak valid untuk dibatalkan.');
  }

  hapusDraft_(r[C.DRAFT]);

  let hasilLabel = '';
  if (tahapKode === 'P3' && rev === 0) {
    // a. Draft P3 pertama: kosongkan Status, Tahap, Siklus, Thread_ID, Draft_ID, Waktu Draft; pertahankan ID_Kirim
    set_(sh, row, C.STATUS, '');
    set_(sh, row, C.TAHAP, '');
    set_(sh, row, C.REVISI, '');
    set_(sh, row, C.THREAD, '');
    set_(sh, row, C.DRAFT, '');
    set_(sh, row, C.T_DRAFT, '');
    set_(sh, row, C.CATATAN, 'Draft P3 (Baru) dibatalkan.');
    hasilLabel = 'Draft P3 (Baru) dibatalkan -> Belum ada draft';
  } else if (tahapKode === 'P7' && rev === 0) {
    // b. Draft P7 pertama: kembali ke P3 siklus terakhir, status Diterima
    let revP3 = 0;
    for (let i = CFG.MAKS_REVISI; i >= 0; i--) {
      if (r[kol_('P3', i).balas]) { revP3 = i; break; }
    }
    set_(sh, row, C.TAHAP, LABEL_TAHAP.P3);
    set_(sh, row, C.REVISI, SIKLUS[revP3]);
    set_(sh, row, C.STATUS, 'Diterima');
    set_(sh, row, C.DRAFT, '');
    set_(sh, row, C.T_DRAFT, '');
    set_(sh, row, C.CATATAN, 'Draft P7 (Baru) dibatalkan, kembali ke P3 (' + SIKLUS[revP3] + ').');
    hasilLabel = 'Draft P7 (Baru) dibatalkan -> kembali ke P3 (' + SIKLUS[revP3] + ')';
  } else {
    // c. Draft revisi: kembali ke siklus sebelumnya pada tahap yang sama, status Diterima
    const prevRev = rev - 1;
    set_(sh, row, C.REVISI, SIKLUS[prevRev]);
    set_(sh, row, C.STATUS, 'Diterima');
    set_(sh, row, C.DRAFT, '');
    set_(sh, row, C.T_DRAFT, '');
    set_(sh, row, C.CATATAN, 'Draft ' + tahapKode + ' (' + SIKLUS[rev] + ') dibatalkan, kembali ke ' + SIKLUS[prevRev] + '.');
    hasilLabel = 'Draft ' + tahapKode + ' (' + SIKLUS[rev] + ') dibatalkan -> kembali ke ' + SIKLUS[prevRev];
  }

  return hasilLabel;
}

function hapusDraft_(draftId) {
  if (!draftId) return;
  try { GmailApp.getDraft(draftId).deleteDraft(); } catch (e) { /* sudah terkirim/terhapus */ }
}

function isiEmail_(r, revisi, ref) {
  // Lebar maksimal kartu. Isi '100%' agar mengikuti lebar jendela sepenuhnya.
  const LEBAR_MAKS = '760px';

  const MERAH = '#B3121B', MERAH_GELAP = '#8E0B14';
  const GELAP = '#1F2937', ABU = '#6B7280', GARIS = '#E5E7EB', KREM = '#F6F1EA';
  const isP7 = r[C.TAHAP] === LABEL_TAHAP.P7;
  const judulHeader = isP7 ? 'Permintaan Dokumen Mitra - SKM' : 'Permintaan Dokumen Mitra - SPH';
  const pembuka = isP7
    ? 'Sehubungan dengan proses pengadaan berikut, kami mohon dukungan saudara untuk memberikan <b>Surat Kesanggupan Mitra (SKM)</b> untuk pekerjaan berikut :'
    : 'Sehubungan dengan proses pengadaan berikut, kami mohon dukungan saudara untuk memberikan <b>Surat Penawaran Harga (SPH / Indicative Offering)</b> untuk pekerjaan berikut :';
  const minta = isP7 ? 'Surat Kesanggupan Mitra (SKM)' : 'Surat Penawaran Harga (SPH)';
  const replyMode = 'Reply All';
  const rev = revisi ? ' (Revisi ' + revisi + ')' : '';

  const detail = [['Pelanggan', r[C.CUSTOMER]], ['Perihal', r[C.PERIHAL]], ['Witel', r[C.WITEL]]]
    .map((x, i, a) => {
      const b = i < a.length - 1 ? 'border-bottom:1px solid ' + GARIS + ';' : '';
      return '<tr><td style="padding:9px 14px;width:105px;font-size:12px;color:' + ABU + ';vertical-align:top;' + b + '">' + x[0] + '</td>' +
        '<td style="padding:9px 14px;font-size:13px;color:' + GELAP + ';font-weight:bold;vertical-align:top;' + b + '">' + esc_(x[1]) + '</td></tr>';
    }).join('');

  const dokumen = dokumen_(r).map(d =>
    '<span style="display:inline-block;background:' + KREM + ';border:1px solid ' + GARIS + ';border-radius:4px;padding:2px 8px;margin:2px 4px 2px 0;font-size:12px;color:' + GELAP + '">' + esc_(d) + '</span>'
  ).join('');

  return '<div style="background:#FFFFFF;padding:8px 0;font-family:Arial,Helvetica,sans-serif">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:' + LEBAR_MAKS + ';margin:0 auto;background:#FFFFFF;border-radius:8px;overflow:hidden;border:1px solid ' + GARIS + '">' +

    // Header
    '<tr><td bgcolor="' + MERAH + '" style="background:' + MERAH + ';background-image:linear-gradient(135deg,' + MERAH_GELAP + ',' + MERAH + ');padding:18px 26px">' +
    '<div style="font-size:11px;letter-spacing:2px;color:#FFFFFF;opacity:.85">TELKOM INDONESIA</div>' +
    '<div style="font-size:18px;font-weight:bold;color:#FFFFFF;margin-top:2px">' + judulHeader + '</div>' +
    '</td></tr>' +

    // Isi
    '<tr><td style="padding:26px;color:' + GELAP + ';font-size:14px;line-height:1.65">' +
    '<p style="margin:0 0 14px">Yth. <b>Tim ' + esc_(r[C.MITRA]) + '</b>,</p>' +
    '<p style="margin:0 0 16px">' + pembuka + '</p>' +

    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFCFA;border:1px solid ' + GARIS + ';border-left:4px solid ' + MERAH + ';border-radius:4px;margin:0 0 18px">' + detail + '</table>' +

    '<p style="margin:0 0 6px">Dokumen terlampir:</p><div style="margin:0 0 16px">' + dokumen + '</div>' +

    '<p style="margin:0 0 16px">Mohon mengirimkan <b>' + minta + rev + '</b> yang telah ditandatangani sebagai lampiran dengan <b>' + replyMode + '</b> pada utas email ini dan <b>jangan mengubah subjek</b>.</p>' +

    '<p style="margin:0 0 20px">Atas perhatian dan kerja samanya, kami ucapkan terima kasih.</p>' +
    '<p style="margin:0">Salam hormat,</p>' +
    '<p style="margin:4px 0 0;font-weight:bold">' + esc_(r[C.PIC]) + '</p>' +
    '<p style="margin:2px 0 0;font-weight:bold">PIC Drafter | Tim OBL BMBS - RSO 1</p>' +
    '<p style="margin:2px 0 0;font-weight:bold">PT Telkom Indonesia Regional 3</p>' +
    '</td></tr>' +

    // Footer
    '<tr><td style="border-top:3px solid ' + MERAH + ';background:#FAFAFA;padding:12px 26px;font-size:11px;color:' + ABU + '">' +
    'Kode referensi: <b style="color:' + GELAP + '">' + esc_(ref) + '</b> &nbsp;·&nbsp; Email ini dikirim melalui proses pengadaan mitra Telkom.' +
    '</td></tr>' +
    '</table></div>';
}

/* ---------- TRIGGER 2: SINKRONISASI GMAIL ---------- */

function syncGmailStatusAndDuration() {
  // Otomatis hanya Senin-Jumat 06.00-20.00 agar kuota hemat. Waktu tetap diambil dari email.
  const now = new Date();
  if (now.getDay() === 0 || now.getDay() === 6 || now.getHours() < 6 || now.getHours() >= 20) return;

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    sinkronSemua_();
  } finally {
    lock.releaseLock();
  }
}

function sinkronSemua_() {
  const sh = getSpreadsheet_().getSheetByName(CFG.SHEET);
  if (!sh) return;
  sesuaikanNomor_(sh);
  hitungSeleksi_(sh);
  const aktif = semua_(sh).filter(r => AKTIF.indexOf(r[C.STATUS]) > -1);
  if (!aktif.length) return;
  const libur = hariLibur_();
  aktif.forEach(r => {
    try {
      sinkronBaris_(sh, r, libur);
    } catch (err) {
      set_(sh, r.row, C.CATATAN, 'Gagal sinkron: ' + err.message);
    }
  });
}

function sinkronBaris_(sh, r, libur) {
  if (AKTIF.indexOf(r[C.STATUS]) === -1) return;
  const k = kol_(String(r[C.TAHAP]).slice(0, 2), SIKLUS.indexOf(r[C.REVISI]));
  const pesan = pesanTerkait_(r);
  let kirim = r[k.kirim];
  let drafterTanpaLampiran = false;

  // A. Cari email yang benar-benar terkirim SETELAH draft siklus ini dibuat
  if (!kirim) {
    const batas = r[C.T_DRAFT].getTime() - 60000;
    const terkirim = pesan.find(m => dariKita_(m) && m.getDate().getTime() >= batas);
    if (!terkirim) return;

    kirim = terkirim.getDate();
    set_(sh, r.row, k.kirim, kirim);
    set_(sh, r.row, C.THREAD, terkirim.getThread().getId());
    set_(sh, r.row, C.DRAFT, '');
    set_(sh, r.row, C.STATUS, 'Menunggu Balasan');
  }

  // Cek apakah ada minimal 1 email dari kita (>= waktu kirim) yang membawa lampiran
  const batasKirim = new Date(kirim).getTime() - 60000;
  const adaLampiranDrafter = pesan.some(m => {
    if (!dariKita_(m) || m.getDate().getTime() < batasKirim) return false;
    const fileKirim = m.getAttachments({ includeInlineImages: false })
      .filter(a => !(a.getContentType().indexOf('image/') === 0 && a.getSize() < 30000));
    return fileKirim.length > 0;
  });
  drafterTanpaLampiran = !adaLampiranDrafter;

  // B. Cari balasan mitra pertama yang membawa lampiran
  let tanpaLampiran = false;
  for (const m of pesan) {
    if (m.getDate() <= kirim || !balasanMitra_(m, r[C.CC])) continue;

    // Abaikan gambar kecil (biasanya logo tanda tangan Outlook)
    const file = m.getAttachments({ includeInlineImages: false })
      .filter(a => !(a.getContentType().indexOf('image/') === 0 && a.getSize() < 30000));
    if (!file.length) { tanpaLampiran = true; continue; }

    const balas = m.getDate();
    set_(sh, r.row, k.balas, balas);
    set_(sh, r.row, k.hk, hariKerja_(kirim, balas, libur).length);
    set_(sh, r.row, k.file, file.map(a => a.getName()).join(', '));
    set_(sh, r.row, C.STATUS, 'Diterima');
    set_(sh, r.row, C.CATATAN, '');
    hitungTotal_(sh, r.row, libur);
    return;
  }

  if (tanpaLampiran) {
    set_(sh, r.row, C.STATUS, 'Dibalas Tanpa Lampiran');
    set_(sh, r.row, C.CATATAN, 'Mitra membalas tanpa lampiran. Harap ingatkan mitra secara manual untuk melampirkan dokumen pada utas ini.');
  } else if (drafterTanpaLampiran) {
    set_(sh, r.row, C.CATATAN, 'Peringatan: Email terkirim tanpa lampiran. Segera kirim ulang lampiran secara manual di utas ini.');
  } else if (r[C.CATATAN]) {
    set_(sh, r.row, C.CATATAN, '');
  }
}

/** P7 dianggap berjalan jika sudah pernah dibalas, atau sedang menunggu balasan (draft tidak dihitung). */
function p7Jalan_(r) {
  for (let rev = 0; rev <= CFG.MAKS_REVISI; rev++) if (r[kol_('P7', rev).balas]) return true;
  return r[C.TAHAP] === LABEL_TAHAP.P7 && (r[C.STATUS] === 'Menunggu Balasan' || r[C.STATUS] === 'Dibalas Tanpa Lampiran');
}

/**
 * Hasil Seleksi per proyek (Customer + Perihal): SKM hanya untuk 1 mitra, jadi begitu satu mitra
 * masuk P7, mitra lain di proyek yang sama otomatis "Tidak Dipilih". Dihitung ulang dari data.
 */
function hitungSeleksi_(sh) {
  const baris = semua_(sh).filter(r => r[C.ID] && r[C.CUSTOMER]);
  const kunci = r => String(r[C.CUSTOMER]).trim().toLowerCase() + '|' + String(r[C.PERIHAL]).trim().toLowerCase();
  const sudahP7 = new Set(baris.filter(p7Jalan_).map(kunci));
  baris.forEach(r => {
    const nilai = !sudahP7.has(kunci(r)) ? 'Menunggu Seleksi' : (p7Jalan_(r) ? 'Mitra Dipilih' : 'Mitra Tidak Dipilih');
    if (r[C.SELEKSI] !== nilai) set_(sh, r.row, C.SELEKSI, nilai);
  });
}

/** Total HK = jumlah TANGGAL kerja unik, jadi revisi di hari yang sama tidak dihitung dua kali. */
function hitungTotal_(sh, row, libur) {
  const r = baca_(sh, row);
  const semuaHari = new Set();
  TAHAP.forEach(t => {
    const hari = new Set();
    for (let rev = 0; rev <= CFG.MAKS_REVISI; rev++) {
      const k = kol_(t, rev);
      if (!r[k.kirim] || !r[k.balas]) continue;
      hariKerja_(r[k.kirim], r[k.balas], libur).forEach(d => { hari.add(d); semuaHari.add(d); });
    }
    set_(sh, row, t === 'P3' ? C.HK_P3 : C.HK_P7, hari.size || '');
  });
  set_(sh, row, C.HK_TOTAL, semuaHari.size);
}

/** Pesan di utas baris ini + utas lain yang subjek ATAU isinya memuat kode referensi. */
function pesanTerkait_(r) {
  const threads = GmailApp.search('"' + r[C.ID] + '"', 0, 20); // cocok di subjek maupun isi email
  if (r[C.THREAD] && !threads.some(t => t.getId() === r[C.THREAD])) {
    const t = GmailApp.getThreadById(r[C.THREAD]);
    if (t) threads.push(t);
  }
  return threads.reduce((a, t) => a.concat(t.getMessages()), [])
    .filter(m => !m.isDraft())
    .sort((a, b) => a.getDate() - b.getDate());
}

/* ---------- HARI KERJA ---------- */

/** Daftar tanggal kerja yang terpakai dari kirim s.d. balas (inklusif, minimal 1). */
function hariKerja_(kirim, balas, libur) {
  const kunci = d => Utilities.formatDate(d, 'Asia/Jakarta', 'yyyy-MM-dd');
  const kerja = d => d.getDay() !== 0 && d.getDay() !== 6 && !libur.has(kunci(d));
  const efektif = waktu => {
    const d = new Date(waktu.getTime());
    if (d.getHours() >= CFG.JAM_TUTUP) d.setDate(d.getDate() + 1);
    d.setHours(0, 0, 0, 0);
    while (!kerja(d)) d.setDate(d.getDate() + 1);
    return d;
  };

  const akhir = efektif(balas);
  const hasil = [];
  for (const d = efektif(kirim); d <= akhir; d.setDate(d.getDate() + 1)) {
    if (kerja(d)) hasil.push(kunci(d));
  }
  return hasil;
}

/** Tanggal merah diambil langsung dari Google Calendar, tanpa sheet tambahan. */
function hariLibur_() {
  const kal = CalendarApp.getCalendarById(CFG.KALENDER_LIBUR) ||
    CalendarApp.subscribeToCalendar(CFG.KALENDER_LIBUR, { hidden: true });
  const tahun = new Date().getFullYear();
  const hasil = new Set();
  kal.getEvents(new Date(tahun - 1, 0, 1), new Date(tahun + 2, 0, 1)).forEach(ev => {
    if (!ev.isAllDayEvent() || CFG.BUKAN_LIBUR.some(x => ev.getTitle().indexOf(x) > -1)) return;
    const akhir = ev.getAllDayEndDate();
    for (const d = ev.getAllDayStartDate(); d < akhir; d.setDate(d.getDate() + 1)) {
      hasil.add(Utilities.formatDate(d, 'Asia/Jakarta', 'yyyy-MM-dd'));
    }
  });
  return hasil;
}

/** Jalankan manual, lalu cocokkan log-nya dengan daftar libur resmi kantor. */
function cekLibur() {
  Logger.log(Array.from(hariLibur_()).sort().join('\n'));
}

/* ---------- UTILITAS ---------- */

/** Satu baris sebagai objek dengan kunci nomor kolom (r[C.NO], dst). */
function jadiObjek_(nilai, row) {
  const o = { row: row };
  nilai.forEach((v, i) => o[i + 1] = v);
  return o;
}
function baca_(sh, row) {
  return jadiObjek_(sh.getRange(row, 1, 1, LEBAR).getValues()[0], row);
}
function semua_(sh) {
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, LEBAR).getValues().map((v, i) => jadiObjek_(v, i + 2));
}
function set_(sh, row, col, val) { sh.getRange(row, col).setValue(val); }
function sama_(a, b) { return String(a).trim().toLowerCase() === String(b).trim().toLowerCase(); }
function dokumen_(r) {
  const n = r[C.CUSTOMER];
  return r[C.TAHAP] === LABEL_TAHAP.P7 ? [n + '_P7'] : [n + '_P3', n + '_P3A'];
}
function alamat_(from) {
  const m = from.match(/<([^>]+)>/);
  return (m ? m[1] : from).trim().toLowerCase();
}
function akunUtama_() { return Session.getEffectiveUser().getEmail().toLowerCase(); }
function dariKita_(m) { return alamat_(m.getFrom()) === akunUtama_(); }

/** Bukan dari kita, bukan dari tim di CC, dan bukan notifikasi email gagal. */
function balasanMitra_(m, cc) {
  const dari = alamat_(m.getFrom());
  const tim = String(cc).toLowerCase().split(/[,;\s]+/);
  return dari !== akunUtama_() && tim.indexOf(dari) === -1 && !/^(mailer-daemon|postmaster)@/.test(dari);
}
function esc_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
