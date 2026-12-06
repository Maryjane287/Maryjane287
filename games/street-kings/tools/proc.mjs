import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import fs from 'fs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const clean = n => n.replace(/^mixamorig\d*:/, '');
const [mode, inp, out, extra] = process.argv.slice(2);
const doc = await io.read(inp); const r = doc.getRoot();
for (const n of r.listNodes()) n.setName(clean(n.getName()));
function clipJSON(a) {
  const tracks = [];
  for (const ch of a.listChannels()) {
    const node = ch.getTargetNode().getName(), path = ch.getTargetPath();
    if (path === 'scale') continue;
    if (path === 'translation' && node !== 'Hips') continue;
    const s = ch.getSampler(), t = Array.from(s.getInput().getArray()), v = Array.from(s.getOutput().getArray());
    const k = path === 'rotation' ? 4 : 3;
    if (path === 'translation') { const x0 = v[0], z0 = v[2]; for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; } }
    // drop keys that a straight line between neighbours already explains
    const keepT = [t[0]], keepV = v.slice(0, k); let last = 0;
    for (let i = 1; i < t.length - 1; i++) {
      const f = (t[i] - t[last]) / (t[i + 1] - t[last]); let err = 0;
      for (let c = 0; c < k; c++) { const lin = v[last * k + c] + (v[(i + 1) * k + c] - v[last * k + c]) * f; err = Math.max(err, Math.abs(lin - v[i * k + c])); }
      if (err > (path === 'rotation' ? .004 : .3)) { keepT.push(t[i]); keepV.push(...v.slice(i * k, i * k + k)); last = i; }
    }
    keepT.push(t[t.length - 1]); keepV.push(...v.slice((t.length - 1) * k));
    tracks.push({ name: `${node}.${path === 'rotation' ? 'quaternion' : 'position'}`, type: path === 'rotation' ? 'quaternion' : 'vector', times: keepT.map(x => +x.toFixed(3)), values: keepV.map(x => +x.toFixed(4)) });
  }
  const dur = Math.max(...tracks.map(t => t.times[t.times.length - 1]));
  return { name: 'clip', duration: dur, tracks, blendMode: 2500 };
}
if (mode === 'anim') {
  const a = r.listAnimations().find(a => a.listChannels().length);
  fs.writeFileSync(out, JSON.stringify(clipJSON(a)));
} else {
  if (extra) { const a = r.listAnimations().find(a => a.listChannels().length); fs.writeFileSync(extra, JSON.stringify(clipJSON(a))); }
  for (const a of r.listAnimations()) a.dispose();
  for (const m of r.listMaterials()) {
    m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null); m.setEmissiveTexture(null);
    m.setMetallicFactor(0); m.setRoughnessFactor(.65);
  }
  await doc.transform(dedup(), prune());
  for (const t of r.listTextures()) {
    const img = sharp(Buffer.from(t.getImage())); const meta = await img.metadata(); const st = await img.stats();
    const alpha = meta.hasAlpha && !st.isOpaque;
    const s = Math.min(512, meta.width);
    const buf = alpha ? await img.resize(s, s).png({ palette: true, quality: 85 }).toBuffer() : await img.resize(s, s).jpeg({ quality: 78 }).toBuffer();
    t.setImage(new Uint8Array(buf)).setMimeType(alpha ? 'image/png' : 'image/jpeg');
  }
  await io.write(out, doc);
}
console.log('ok', out, fs.statSync(out).size);
