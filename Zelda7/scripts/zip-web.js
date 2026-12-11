// Packages dist/ into zelda7-web.zip with forward-slash paths.
// Forward slashes matter — Windows PowerShell Compress-Archive uses
// backslashes, which Linux servers (itch.io) can't resolve correctly.
const AdmZip = require('adm-zip');
const path = require('path');
const fs = require('fs');

const distDir = path.resolve(__dirname, '../dist');
const outFile = path.resolve(__dirname, '../zelda7-web.zip');

if (!fs.existsSync(distDir)) {
  console.error('dist/ not found — run npm run build first');
  process.exit(1);
}

const zip = new AdmZip();

function addDir(dirPath, zipBase) {
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    const zipPath = zipBase ? `${zipBase}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      addDir(fullPath, zipPath);
    } else {
      zip.addFile(zipPath, fs.readFileSync(fullPath));
    }
  }
}

addDir(distDir, '');
zip.writeZip(outFile);
console.log(`Created ${path.basename(outFile)}`);
