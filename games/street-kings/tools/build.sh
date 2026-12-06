#!/bin/bash
# usage: build.sh  (reads /mnt/user-data/uploads/Downloads/*.fbx)
set -e
OUT=/home/claude/maryjane287/games/street-kings/models; mkdir -p $OUT /tmp/mx/raw /tmp/mx/anim
FB=/tmp/conv/node_modules/fbx2gltf/bin/Linux/FBX2glTF
cd /tmp/conv
for f in /mnt/user-data/uploads/Downloads/*.fbx; do
  b=$(basename $f .fbx)
  case $b in
    remy_idle) id=remy;; char_the) id=boss;; char_*) id=${b#char_};; anim_*) id=$b;; *) continue;;
  esac
  [ -f /tmp/mx/raw/$id.glb ] || $FB --binary --input $f --output /tmp/mx/raw/$id >/dev/null 2>&1 || { echo "FAIL $b"; continue; }
  if [[ $id == anim_* ]]; then node proc.mjs anim /tmp/mx/raw/$id.glb /tmp/mx/anim/${id#anim_}.json >/dev/null
  else
    if [ $id == remy ]; then node proc.mjs char /tmp/mx/raw/$id.glb /tmp/mx/raw/${id}_c.glb /tmp/mx/anim/idle.json >/dev/null; else node proc.mjs char /tmp/mx/raw/$id.glb /tmp/mx/raw/${id}_c.glb >/dev/null; fi
    node squeeze.mjs /tmp/mx/raw/${id}_c.glb $OUT/$id.glb >/dev/null; echo "char $id $(stat -c%s $OUT/$id.glb)"
  fi
done
node -e "
const fs=require('fs');const d='/tmp/mx/anim/';const o={};for(const f of fs.readdirSync(d))o[f.replace('.json','')]=JSON.parse(fs.readFileSync(d+f));
fs.writeFileSync('$OUT/anims.js','export default '+JSON.stringify(o)+';');console.log('anims',Object.keys(o).join(','),fs.statSync('$OUT/anims.js').size)"
