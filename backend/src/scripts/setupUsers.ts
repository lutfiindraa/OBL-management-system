import readline from 'readline';
import { config } from '../config';
import { hashPassword } from '../utils/password';
import { DEFAULT_ACCOUNTS, loadUsers, saveUsers, StoredUser } from '../services/userStore';

function askQuestion(query: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
  return new Promise((resolve) => {
    rl.question(query, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

function askHiddenPassword(query: string): Promise<string> {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    const stdout = process.stdout;

    if (!stdin.isTTY) {
      void askQuestion(query).then(resolve);
      return;
    }

    stdout.write(query);
    let password = '';
    const wasRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    const onData = (ch: string) => {
      if (ch === '\n' || ch === '\r' || ch === '\u0004') {
        stdin.setRawMode(Boolean(wasRaw));
        stdin.pause();
        stdin.removeListener('data', onData);
        stdout.write('\n');
        resolve(password);
      } else if (ch === '\u0003') {
        // Ctrl+C
        stdout.write('\nDibatalkan.\n');
        process.exit(1);
      } else if (ch === '\u007f' || ch === '\b') {
        if (password.length > 0) {
          password = password.slice(0, -1);
          stdout.write('\b \b');
        }
      } else {
        password += ch;
        stdout.write('*');
      }
    };

    stdin.on('data', onData);
  });
}

async function main() {
  const args = process.argv.slice(2);
  const userFlagIdx = args.indexOf('--user');
  const onlyUser = userFlagIdx >= 0 ? (args[userFlagIdx + 1] || '').trim().toLowerCase() : '';

  console.log('====================================================');
  console.log('  SETUP PASSWORD PENGGUNA - OBL MANAGEMENT SYSTEM');
  console.log('====================================================');
  console.log(`File tujuan (tidak masuk Git): ${config.usersFile}`);
  console.log('Daftar akun: admin, Maria, Gina, Dewi, Puput, Lutfi, Rio\n');

  const existing = loadUsers();
  const byUsername = new Map<string, StoredUser>(
    existing.map((u) => [u.username.toLowerCase(), u])
  );

  const targets = onlyUser
    ? DEFAULT_ACCOUNTS.filter((a) => a.username.toLowerCase() === onlyUser)
    : DEFAULT_ACCOUNTS;

  if (targets.length === 0) {
    console.error(`Akun "${onlyUser}" tidak ditemukan di daftar akun.`);
    process.exit(1);
  }

  for (const acc of targets) {
    const alreadyExists = byUsername.has(acc.username);
    const label = alreadyExists ? ' (kosongkan untuk lewati/pertahankan)' : ' (wajib)';
    const pwd = (await askHiddenPassword(`Password untuk ${acc.displayName} [${acc.role}]${label}: `)).trim();

    if (!pwd) {
      if (alreadyExists) {
        console.log(`  -> Dilewati (${acc.displayName} tetap memakai password lama).`);
        continue;
      }
      console.log(`  -> Dilewati (akun ${acc.displayName} belum dibuat).`);
      continue;
    }

    if (pwd.length < 6) {
      console.log(`  -> Password minimal 6 karakter! Silakan ulangi untuk ${acc.displayName}.`);
      const retry = (await askHiddenPassword(`Ulangi password untuk ${acc.displayName}: `)).trim();
      if (retry.length < 6) {
        console.log(`  -> Dilewati (${acc.displayName} gagal validasi).`);
        continue;
      }
      const confirm = (await askHiddenPassword(`Konfirmasi password ${acc.displayName}: `)).trim();
      if (retry !== confirm) {
        console.log(`  -> Tidak cocok! Dilewati untuk ${acc.displayName}.`);
        continue;
      }
      byUsername.set(acc.username, {
        username: acc.username,
        displayName: acc.displayName,
        role: acc.role,
        passwordHash: hashPassword(retry)
      });
      console.log(`  -> Tersimpan (hash scrypt) untuk ${acc.displayName}.`);
      continue;
    }

    const confirm = (await askHiddenPassword(`Konfirmasi password ${acc.displayName}: `)).trim();
    if (pwd !== confirm) {
      console.log(`  -> Password tidak cocok! Dilewati untuk ${acc.displayName}.`);
      continue;
    }

    byUsername.set(acc.username, {
      username: acc.username,
      displayName: acc.displayName,
      role: acc.role,
      passwordHash: hashPassword(pwd)
    });
    console.log(`  -> Tersimpan (hash scrypt) untuk ${acc.displayName}.`);
  }

  const ordered: StoredUser[] = [];
  for (const acc of DEFAULT_ACCOUNTS) {
    const found = byUsername.get(acc.username);
    if (found) ordered.push(found);
  }
  saveUsers(ordered);

  console.log(`\nSelesai! ${ordered.length} akun tersimpan di ${config.usersFile}.`);
  console.log('Catatan: File tersebut diabaikan oleh .gitignore sehingga aman dari Git.');
}

main().catch((err) => {
  console.error('Gagal menjalankan setup-users:', err.message);
  process.exit(1);
});
