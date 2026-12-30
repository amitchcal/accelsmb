import {createRequire} from "node:module"; const sharp=createRequire(import.meta.dirname+"/site/package.json")("sharp");
// node sheet.mjs out cols width height files...
const [out,cols,w,h,...f]=process.argv.slice(2),C=+cols,W=+w,H=+h; const t=await Promise.all(f.map(async(x,i)=>({input:await sharp(x).resize(W,null).toBuffer().then(async b=>{const m=await sharp(b).metadata();return m.height>H?sharp(b).extract({left:0,top:0,width:W,height:H}).toBuffer():b}),left:(i%C)*(W+8),top:Math.floor(i/C)*(H+8)})));
await sharp({create:{width:C*(W+8),height:Math.ceil(f.length/C)*(H+8),channels:3,background:"#f0f"}}).composite(t).jpeg({quality:80}).toFile(out);
