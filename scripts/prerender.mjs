import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distHtmlPath = path.join(rootDir, 'dist', 'index.html');
const serverDir = path.join(rootDir, 'dist-server');
const serverEntryPath = path.join(serverDir, 'entry-server.js');

const { renderLandingHtml } = await import(pathToFileURL(serverEntryPath).href);
const appHtml = renderLandingHtml();

const template = fs.readFileSync(distHtmlPath, 'utf8');
const target = '<div id="root"></div>';

if (!template.includes(target)) {
  throw new Error('Could not find <div id="root"></div> placeholder in dist/index.html');
}

const prerendered = template.replace(target, `<div id="root">${appHtml}</div>`);
fs.writeFileSync(distHtmlPath, prerendered, 'utf8');
fs.rmSync(serverDir, { recursive: true, force: true });

console.log(`Prerendered landing page into dist/index.html (${appHtml.length} bytes).`);
