// Copies the latest Diagram Studio, Data Model Studio and Mind Map Studio into vendor/, from their own folders beside this one:
//   ../my-diagram-studio/my-diagram-studio.html          (build it there first: npm run build)
//   ../my-data-model-studio/my-data-model-studio.html    (a single file, no build)
//   ../my-mind-map-studio/my-mind-map-studio.html        (a single file, no build)
// Other places: DIAGRAMER=/path/to/my-diagram-studio DATAMODELLER=/path/to/my-data-model-studio MINDMAPPER=/path/to/my-mind-map-studio npm run vendor
// The folders are listed in studios.js. Then npm run build and npm test.
const fs = require('fs');
const path = require('path');

const SOURCES = require('./studios.js');
let missing = 0;
for (const s of SOURCES) {
  const from = path.join(s.dir, s.file), to = path.join(__dirname, 'vendor', s.file);
  if (!fs.existsSync(from)) { console.error(`Not found: ${from} (the ${s.name}). Set ${s.env} to its folder.`); missing++; continue; }
  const same = fs.existsSync(to) && Buffer.compare(fs.readFileSync(from), fs.readFileSync(to)) === 0;
  if (!same) fs.copyFileSync(from, to);
  console.log(`${same ? 'Already current' : 'Copied'}: ${s.name} from ${from}`);
}
process.exit(missing ? 1 : 0);
