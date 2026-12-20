'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const output = path.join(root, 'public');
fs.mkdirSync(output, { recursive: true });

for (const file of ['index.html', 'indux.html', 'admin.html', 'style.css', 'script.js', 'menu-data.js']) {
  fs.copyFileSync(path.join(root, file), path.join(output, file));
}

fs.cpSync(path.join(root, 'assets'), path.join(output, 'assets'), { recursive: true, force: true });
