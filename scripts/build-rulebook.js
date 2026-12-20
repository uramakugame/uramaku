'use strict';
// Keep the illustrated proof intact across transports with a 16 MiB request limit.
const {createHash}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const pdf=Buffer.concat(['a','b'].map(part=>fs.readFileSync(path.join(root,'rulebook','uramaku-classic.pdf.part-'+part))));
const expected='54d3d0a90192bad5c4f3afa6c0097a8151af4ea68ba2c72131274a91e0d9b76c';
if(createHash('sha256').update(pdf).digest('hex')!==expected)throw Error('Classic rulebook does not match the approved PDF');
const output=path.join(root,'public','rulebook','uramaku-classic.pdf');
fs.mkdirSync(path.dirname(output),{recursive:true});
if(!fs.existsSync(output)||!fs.readFileSync(output).equals(pdf))fs.writeFileSync(output,pdf);
console.log('Verified Classic rulebook ('+pdf.length+' bytes).');
