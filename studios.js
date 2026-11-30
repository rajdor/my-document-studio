// The three studios Document Studio carries in vendor/, and the folders beside this one they are copied from.
// Shared by vendor.js (which copies them in) and build.js (which warns when a copy is behind).
const path = require('path');
module.exports = [
  { name: 'Diagram Studio', env: 'DIAGRAMER', dir: process.env.DIAGRAMER || path.join(__dirname, '..', 'my-diagram-studio'), file: 'my-diagram-studio.html' },
  { name: 'Data Model Studio', env: 'DATAMODELLER', dir: process.env.DATAMODELLER || path.join(__dirname, '..', 'my-data-model-studio'), file: 'my-data-model-studio.html' },
  { name: 'Mind Map Studio', env: 'MINDMAPPER', dir: process.env.MINDMAPPER || path.join(__dirname, '..', 'my-mind-map-studio'), file: 'my-mind-map-studio.html' }
];
