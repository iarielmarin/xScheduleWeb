// Lee un fseq v2 (zstd o sin comprimir) y devuelve el brillo medio de un rango de canales por frame
const fs = require('fs'), zlib = require('zlib');
function abrir(path) {
  const b = fs.readFileSync(path);
  const dataOff = b.readUInt16LE(4), chans = b.readUInt32LE(10), frames = b.readUInt32LE(14), step = b[18];
  const comp = b[20] & 0x0f, nBlocks = ((b[20] & 0xf0) << 4) | b[21];
  const blocks = []; let off = dataOff;
  for (let i = 0; i < nBlocks; i++) { const fr = b.readUInt32LE(32 + i * 8), len = b.readUInt32LE(36 + i * 8); if (len) { blocks.push({ fr, off, len }); off += len; } }
  const cache = new Map();
  function frame(f) {
    if (comp === 0) return b.subarray(dataOff + f * chans, dataOff + (f + 1) * chans);
    let bi = blocks.length - 1; while (bi > 0 && blocks[bi].fr > f) bi--;
    if (!cache.has(bi)) { cache.clear(); const blk = blocks[bi]; cache.set(bi, comp === 1 ? zlib.zstdDecompressSync(b.subarray(blk.off, blk.off + blk.len)) : zlib.inflateSync(b.subarray(blk.off, blk.off + blk.len))); }
    const raw = cache.get(bi), rel = f - blocks[bi].fr;
    return raw.subarray(rel * chans, (rel + 1) * chans);
  }
  return { chans, frames, step, frame };
}
module.exports = abrir;
if (require.main === module) {
  const [, , path, start, count, t0, t1, every] = process.argv;
  const F = abrir(path), s = +start - 1, n = +count;
  const out = [];
  for (let t = +t0; t <= +t1; t += +every) { const fr = F.frame(Math.floor(t / F.step)); let sum = 0; for (let i = s; i < s + n; i++) sum += fr[i]; out.push(`${(t / 1000).toFixed(2)}s:${(sum / n).toFixed(0)}`); }
  console.log(`canales ${F.chans}, frames ${F.frames}, paso ${F.step}ms`); console.log(out.join(' '));
}
