// Lista los grupos y modelos de un show de xLights para rellenar layout.json.
// Uso: node listar_layout.js <carpeta_show>   (lee xlights_rgbeffects.xml)
const fs = require('fs'), path = require('path');
const dir = process.argv[2]; if (!dir) { console.error('Uso: node listar_layout.js <carpeta_show>'); process.exit(2); }
const x = fs.readFileSync(path.join(dir, 'xlights_rgbeffects.xml'), 'utf8');
const attr = (tag, a) => { const m = tag.match(new RegExp('\\s' + a + '="([^"]*)"')); return m ? m[1] : ''; };
console.log('== GRUPOS (nombre: modelos) ==');
for (const m of x.matchAll(/<modelGroup\s[^>]*>/g)) console.log(`${attr(m[0], 'name')}: ${attr(m[0], 'models')}`);
console.log('\n== MODELOS, de izquierda a derecha (nombre | tipo | posicion X) ==');
const mods = [];
for (const m of x.matchAll(/<model\s[^>]*>/g)) {
  const t = m[0]; if (attr(t, 'DisplayAs') === 'ModelGroup') continue;
  mods.push([attr(t, 'name'), attr(t, 'DisplayAs'), +attr(t, 'WorldPosX') || 0]);
}
mods.sort((a, b) => a[2] - b[2]).forEach(([n, d, px]) => console.log(`${n} | ${d} | ${px.toFixed(0)}`));
