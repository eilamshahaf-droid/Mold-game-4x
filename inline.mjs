import fs from 'fs'; import path from 'path';
const dir = 'dist-playtest';
let html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
html = html.replace(/<link rel="stylesheet"[^>]*href="\.?\/?([^"]+)"[^>]*>/g, (_, f) => `<style>${fs.readFileSync(path.join(dir, f), 'utf8')}</style>`);
html = html.replace(/<script type="module"[^>]*src="\.?\/?([^"]+)"[^>]*><\/script>/g, (_, f) => {
  const js = fs.readFileSync(path.join(dir, f), 'utf8').replace(/<\/script/gi, '<\\/script');
  return `<script type="module">${js}</script>`;
});
fs.writeFileSync(path.join(dir, 'mold-city-playtest.html'), html);
console.log('bytes', html.length, 'leftover refs:', (html.match(/(src|href)="\.?\/assets[^"]*"/g) || []).length);
