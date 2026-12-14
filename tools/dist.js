// 설치 파일 만들기 (npm run dist).
// 자동 업데이트용 서명 열쇠가 필요하다: 기본 위치는 ~/.tauri/life-rpg.key (저장소에 넣지 않는다).
// 끝나면 dist 폴더에 설치 파일, 서명(.sig), latest.json이 생긴다. 이 셋을 GitHub 릴리스에 올리면 된다.
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..');
const { version } = require(path.join(root, 'package.json'));
const REPO = 'euchxn/life-rpg';
const env = { ...process.env };
if (!env.TAURI_SIGNING_PRIVATE_KEY) {
  const keyFile = path.join(os.homedir(), '.tauri', 'life-rpg.key');
  if (!fs.existsSync(keyFile)) { console.error(`서명 열쇠가 없어요: ${keyFile}`); process.exit(1); }
  env.TAURI_SIGNING_PRIVATE_KEY = fs.readFileSync(keyFile, 'utf8');
}
if (env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD === undefined) env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD = '';

const cargo = fs.readFileSync(path.join(root, 'src-tauri', 'Cargo.toml'), 'utf8');
if (!cargo.includes(`\nversion = "${version}"`)) { console.error('package.json과 src-tauri/Cargo.toml의 버전이 달라요'); process.exit(1); }

const built = spawnSync('npx tauri build', { cwd: root, env, stdio: 'inherit', shell: true });
if (built.status !== 0) process.exit(built.status || 1);

const from = path.join(root, 'src-tauri', 'target', 'release', 'bundle', 'nsis');
const made = fs.readdirSync(from).filter((f) => f.endsWith('-setup.exe') && f.includes(`_${version}_`));
if (made.length !== 1 || !fs.existsSync(path.join(from, made[0] + '.sig'))) { console.error('설치 파일이나 서명을 찾지 못했어요:', made); process.exit(1); }
const out = path.join(root, 'dist');
fs.mkdirSync(out, { recursive: true });
const name = `Life-RPG-Setup-${version}.exe`;
fs.copyFileSync(path.join(from, made[0]), path.join(out, name));
const signature = fs.readFileSync(path.join(from, made[0] + '.sig'), 'utf8');
fs.writeFileSync(path.join(out, name + '.sig'), signature);
// 설치된 프로그램이 읽는 파일: 가장 새 버전과 받을 곳
fs.writeFileSync(path.join(out, 'latest.json'), JSON.stringify({
  version,
  pub_date: new Date().toISOString(),
  platforms: { 'windows-x86_64': { signature, url: `https://github.com/${REPO}/releases/download/v${version}/${name}` } },
}, null, 2) + '\n');
console.log(`${path.join(out, name)} (${(fs.statSync(path.join(out, name)).size / 1048576).toFixed(1)} MB) + .sig + latest.json`);
