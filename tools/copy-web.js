// 화면 파일만 dist-web 폴더로 모은다 (Tauri가 이 폴더를 프로그램 안에 넣는다).
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'dist-web');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(path.join(root, 'index.html'), path.join(out, 'index.html'));
for (const dir of ['css', 'js', 'fonts']) fs.cpSync(path.join(root, dir), path.join(out, dir), { recursive: true });
console.log('dist-web ready');
