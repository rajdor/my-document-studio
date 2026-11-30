// Copies contract/ (the embed protocol, EMBED-PROTOCOL.md, and its checks, contract.mjs) from here into the three studios
// beside this folder, the other way from vendor.js. Edit the protocol here only, then npm run contract and run every test.
// The folders are listed in studios.js.
const fs = require('fs');
const path = require('path');
const FILES = ['EMBED-PROTOCOL.md', 'contract.mjs'];
let missing = 0;
for (const s of require('./studios.js')) {
  if (!fs.existsSync(s.dir)) { console.error(`Not found: ${s.dir} (the ${s.name}). Set ${s.env} to its folder.`); missing++; continue; }
  fs.mkdirSync(path.join(s.dir, 'contract'), { recursive: true });
  for (const f of FILES) {
    const from = path.join(__dirname, 'contract', f), to = path.join(s.dir, 'contract', f);
    const same = fs.existsSync(to) && fs.readFileSync(from).equals(fs.readFileSync(to));
    if (!same) fs.copyFileSync(from, to);
    console.log(`${same ? 'Already current' : 'Copied'}: contract/${f} to the ${s.name}`);
  }
}
process.exit(missing ? 1 : 0);
