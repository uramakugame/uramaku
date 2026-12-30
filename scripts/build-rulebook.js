'use strict';
// Keep both approved PDFs intact across transports with a 16 MiB request limit.
const {createHash}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const editions={
  classic:'37ff0272ebf747d58ecbf136a459ca8acff9a69286da73b156f20c7e1302100a',
  shiki:'0fd867e5adc94354263702a864d157d08b9fa1e4d940d2ac7a4e916b9436c3d7'
};
const output=path.join(root,'public','rulebook');
fs.mkdirSync(output,{recursive:true});
for(const [edition,expected] of Object.entries(editions)){
  const name='uramaku-'+edition+'.pdf';
  const pdf=Buffer.concat(['a','b'].map(part=>fs.readFileSync(path.join(root,'rulebook',name+'.part-'+part))));
  if(createHash('sha256').update(pdf).digest('hex')!==expected)throw Error(name+' does not match the approved PDF');
  const file=path.join(output,name);
  if(!fs.existsSync(file)||!fs.readFileSync(file).equals(pdf))fs.writeFileSync(file,pdf);
  console.log('Verified '+name+' ('+pdf.length+' bytes).');
}
