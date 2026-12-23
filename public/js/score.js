/* Uramaku — Behind the Silk. Original score, 72 bpm, 4/4.
 * Render one cue off the UI thread. All loops share a downbeat and a D/A
 * tonal center, so an empty treasury can bring in drums at any point.
 * No sampled assets, game state, or timers are needed in this worker. */
'use strict';

const rate=22050, beat=60/72;
const bars={lobby:24,classic:24,spring:16,summer:16,fall:16,winter:16,riot:8,victory:3,defeat:3};
const pitches={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
function frequency(note){
  const semitone=pitches[note[0]]+(note.includes('b')?-1:note.includes('#')?1:0);
  return 440*2**((12*Number(note.at(-1))+semitone-57)/12);
}
const wave=Float32Array.from({length:16384},(_,i)=>Math.sin(i*2*Math.PI/16384));
const sin=phase=>wave[(phase*16384)&16383];
const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x);

// A short noisy pick excites a set of very slightly stretched string
// partials. A high bridge position and faster damping give the lute its bite.
function pluck(out,f,lute,random){
  const decay=lute ? .38 : 1.13;
  const position=(lute ? .063 : .129)+random()*.044;
  for(let h=1;h<=16&&h*f<8800;h++){
    const step=f*h*Math.sqrt(1+.000046*h*h)/rate;
    const release=Math.exp(-(1+.29*(h-1)+.00077*f)/(decay*rate));
    let amp=(lute ? .73 : .57)*sin(h*position/2)/h**1.08,phase=.04*random();
    for(let i=0;i<out.length&&Math.abs(amp)>.00004;i++){
      phase+=step;
      out[i]+=amp*sin(phase);
      amp*=release;
    }
  }
  const scoop=.007+random()*.009;
  let pick=0,phase=0,bridge=0;
  for(let i=0;i<out.length;i++){
    const t=i/rate;
    phase+=f*(1.0015+scoop*Math.exp(-t*17)+.0018*sin(t*3.6))/rate;
    bridge+=f*(1.998-.0016*sin(t*.45))/rate;
    if(t<.06)pick=.48*pick+(random()-.5)*.205;
    out[i]=(out[i]+.079*sin(phase)*Math.exp(-t*1.45/decay)
      +.046*sin(bridge)*Math.exp(-t*1.72/decay)*ease(t/.025)
      +(t<.06?pick*Math.exp(-t*114):0))*ease(t/.002);
  }
}

// Reed-like unison behind the plucks. Each player has independent bow speed.
function strings(out,f,random){
  const speed=.135+.1*random(),offset=random();
  let p=0,q=0,r=0;
  for(let i=0;i<out.length;i++){
    const t=i/rate;
    p+=f*(.997+.0016*sin(t*.52+offset))/rate;
    q+=f*(1.002+.002*sin(t*.39))/rate;
    r+=f*(1+.0013*sin(t*4.6+offset))/rate;
    out[i]=(.24*sin(p)+.23*sin(q)+.28*sin(r)+.1*sin(2*p)+.052*sin(3*q)
      +.048*sin(2*r)+.025*sin(4*q)+.025*sin(5*r))*(.78+.14*sin(t*speed+offset)+.08*sin(.63*t));
  }
}

// The air column starts a little flat. Breath and vibrato grow independently
// on long notes, while grace notes are played almost straight.
function flute(out,f,random){
  let p=0,air=0,low=0,drift=0;
  const speed=4.35+random()*.65,phase=random(),scoop=.018+random()*.024;
  const end=out.length/rate;
  for(let i=0;i<out.length;i++){
    const t=i/rate;
    const v=sin(t*speed+.12*sin(.7*t)+phase)*ease(t/.62);
    air+=.46*(random()-.5-air);
    low+=.18*(air-low);
    drift+=.002*(air-drift);
    p+=f*(1-scoop*Math.exp(-t*22)+.0063*v+.0018*sin(t*1.07)+.096*drift-.012*ease((t-end+.14)/.14))/rate;
    const breath=.095+.28*Math.exp(-t*15)+.037*v;
    out[i]=(.54*sin(p)+(.098+.033*sin(t*.66))*sin(2*p+.09)+.057*sin(3*p)
      +.023*sin(4*p)+.009*sin(5*p)+(air-low)*breath*(1+.4*sin(p)))
      *(.91+.067*v+.06*sin(.83*t));
  }
}

function bell(out,f){
  for(const [partial,weight,decay] of [[1,.38,1.7],[1.003,.27,2.1],[2.67,.22,.53],[4.06,.115,.33],[6.39,.06,.12]]){
    if(partial*f>9000)continue;
    const step=f*partial/rate,release=Math.exp(-1/(rate*decay));
    let amp=weight;
    for(let i=0;i<out.length;i++){out[i]+=amp*sin(step*i);amp*=release;}
  }
}

function drum(out,f,wood,random){
  let p=0,head=0;
  for(let i=0;i<out.length;i++){
    const t=i/rate;
    head+=(wood ? .72 : .29)*(random()-.5-head);
    p+=f*(1+.52*Math.exp(-t*44))/rate;
    out[i]=(.57*sin(p)+.27*sin(1.57*p)+.13*sin(2.11*p)+.088*sin(2.94*p))*Math.exp(-t*(wood?43:5.7))
      +(.18*sin(3.7*p)+.098*sin(5.27*p)+.94*head)*Math.exp(-t*(wood?116:30));
  }
}

// Six damped room reflections on each side, with different delay lengths.
// Warm the delay lines from the end of the piece before writing sample zero.
function hall(dry,other,loop,side){
  const wet=new Float32Array(dry.length);
  for(const n of [853,1093,1307,1553,1801,1979]){
    const delay=n+side*74,tail=new Float32Array(delay);
    const feedback=Math.exp(-delay*2.55/rate);
    let pos=0,filter=0;
    for(let i=loop?-3*rate:0;i<dry.length;i++){
      const j=i<0?dry.length+i:i;
      const echo=tail[pos];
      filter+=.53*(echo-filter);
      tail[pos]=dry[j]+.46*other[j]+filter*feedback;
      if(++pos===delay)pos=0;
      if(i>=0)wet[i]+=filter;
    }
  }
  // All-pass diffusion keeps individual wall reflections out of the melody.
  for(const delay of [241+side*16,379,541+side*32]){
    const tail=new Float32Array(delay);
    let pos=0;
    for(let i=loop?-rate:0;i<wet.length;i++){
      const j=i<0?wet.length+i:i;
      const input=wet[j],output=tail[pos]-.56*input;
      tail[pos]=input+.56*output;
      if(++pos===delay)pos=0;
      if(i>=0)wet[i]=output;
    }
  }
  return wet;
}

function render(track){
  if(!Object.hasOwn(bars,track))throw Error('Unknown score');
  const loop=track!=='victory'&&track!=='defeat';
  const length=Math.round(bars[track]*4*beat*rate);
  const left=new Float32Array(length),right=new Float32Array(length);
  // Never consume the random stream used by the game or its bots.
  let seed=7403;
  function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
  const samples=new Map();
  function play(voice,note,when,beats,level,pan=0,bend=0){
    const f=frequency(note);
    const held=voice==='strings'||voice==='flute';
    const duration=held?beats*beat:({koto:4,lute:2,bell:6,drum:1.2,wood:.21})[voice];
    const key=voice+note;
    let sound=held?null:samples.get(key);
    if(!sound){
      sound=new Float32Array(Math.ceil(duration*rate));
      if(voice==='strings')strings(sound,f,random);
      else if(voice==='flute')flute(sound,f,random);
      else if(voice==='bell')bell(sound,f);
      else if(voice==='drum'||voice==='wood')drum(sound,f,voice==='wood',random);
      else pluck(sound,f,voice==='lute',random);
      if(!held)samples.set(key,sound);
    }
    let dest=Math.round((when*beat+random()*.013)*rate);
    if(dest<0)dest+=length;
    const gain=level*(.92+.13*random());
    const l=gain*Math.sqrt(1-pan),r=gain*Math.sqrt(1+pan);
    const swell=voice==='strings';
    const attack=Math.min(duration*.29,swell?1.18:held ? .074 : .002)*rate;
    const release=Math.min(duration*.42,swell?1.52:held ? .19 : .044)*rate;
    let read=0;
    for(let i=0;read<sound.length-1;i++){
      if(dest>=length){if(!loop)break;dest=0;}
      const j=read|0;
      const s=sound[j]+(sound[j+1]-sound[j])*(read-j);
      const value=s*ease(i/attack)*ease((sound.length-1-read)/release);
      left[dest]+=value*l;right[dest]+=value*r;
      dest++;
      // Pressure behind the koto bridge bends the ringing note, then releases it.
      read+=bend?1+bend*ease((i/rate-.105)*8)*ease((.67-i/rate)*4):1;
    }
  }
  arrange(track,play);
  const wetL=hall(left,right,loop,0),wetR=hall(right,left,loop,1);
  const amount=track==='riot' ? .061 : track==='winter' ? .144 : .114;
  let energy=0;
  for(let i=0;i<length;i++){
    const fade=loop?1:ease((length-i)/(rate*1.6));
    left[i]=(left[i]+amount*wetL[i])*fade;
    right[i]=(right[i]+amount*wetR[i])*fade;
    energy+=left[i]**2+right[i]**2;
  }
  const gain=({riot:.076,victory:.097,defeat:.087}[track]||.1)/Math.sqrt(energy/(2*length));
  for(let i=0;i<length;i++){
    left[i]=Math.tanh(left[i]*gain);
    right[i]=Math.tanh(right[i]*gain);
  }
  return {left,right,rate,loop};
}

// Each line is one bar. Numbers pick strings from the current tuning,
// periods leave space, and parenthesized pairs are quick double strokes.
// The lowest string also gives the bowed part its changing bass line.
const tuning={
  d:'D2 A2 D3 A3 D4 E4 F4 A4 C5',
  a:'A2 E3 A3 C4 E4 G4 A4 C5 D5',
  b:'Bb2 F3 A3 Bb3 D4 F4 A4 C5 D5',
  g:'G2 D3 G3 A3 Bb3 D4 F4 A4 C5',
  c:'C3 G3 C4 D4 E4 G4 A4 C5 D5',
  f:'F2 C3 F3 A3 C4 E4 G4 A4 C5',
  h:'A2 E3 A3 Bb3 D4 E4 G4 A4 Bb4',
  n:'D2 A2 D3 G3 A3 D4 E4 G4 A4',
  s:'G2 D3 G3 A3 B3 D4 E4 G4 A4',
  e:'E2 B2 E3 G3 B3 D4 E4 G4 A4',
  x:'Eb2 Bb2 Eb3 G3 Bb3 D4 Eb4 G4 Bb4'
};
const harmony={
  lobby:  'd d b g n c g a  f c b g d b a h  n g d b g a n n',
  classic:'d n b h d x g h  d a b g x d h h  g b d x g h d n',
  spring: 'n s a n c s e a  n c s a e s n n',
  summer: 'd f c g b c a d  f c g b d c g a',
  fall:   'd b g a x d g h  d f b g x h d d',
  winter: 'n n x x g g h h  d d b b g h n n'
};
const strokes={
  lobby:  ['2..3.5.4','...2..(34).','1.3.5..4','..2.3.5.','2..4.6.5','..3.4..2','1..(24).5..','2...(34).5.'],
  classic:['2..3.2..','..(23)..4.3','1.3..(24)..','2....3.1','2..3.4.2','1..(23)...4','2.1..3..','...2.(34).3'],
  spring: ['2.4.(56).5.','..3.5.(43).','2..(45).6.3','1.4.....','2.(34).5.6.','...3.(54).2','1.3.4.(56).','..4.3...'],
  summer: ['2..4.2.3','.3.5..(43).','2.3..5.3','..(23).4..3','1..(24).3.5','.2.4.(34)..','2..3.5.6','2...(43).2.'],
  fall:   ['2..3..2.','1.3.4..5','2..3.(21)..','..(23).4.3.','2..4.3.1','2.3..4.5','1.2..(34)..','2....1.2'],
  winter: ['2.....5.','...4....','1....3..','......5.','2..4....','..3....1','....3.4.','........']
};

// Melodic lines are written in eighth notes. A dash sustains the breath,
// a slash ornaments the attack, and ~ marks a pressure bend.
const melodies={
  lobby:[
    [0,'koto','D5 - . A4 C5/D5 - E5 . | ~A4 - - . F4 . E4 D4'],
    [2,'flute','. . A4 - - - G4 F4 | D4 - - - - . . . | . D4 G4 A4 - - D5 - | C5 - - G4 - . . .'],
    [6,'koto','D4 . A4 . Bb4/A4 . G4 . | E4 . . . . . A3 C4'],
    [8,'flute','F4 - - A4 C5 - - . | G4 - E4 - - . . . | . F4 G4/A4 - D5 - C5 - | Bb4 - A4 - G4 - - .'],
    [12,'koto','A4 . . D5 E5/F5 . ~E5 . | D5 . A4 C5 . F4 . D4 | E4 . . . A4 . G4 E4 | D4 . . . . . . .'],
    [16,'flute','. . D4 - A4 - - . | Bb4 - A4 G4 - - . . | F4 - - E4 D4 - - - | . . . . F4 A4 C5 - | D5 - - - - A4 Bb4 - | A4 - E4 - - . . . | D4 - - - - - . .'],
    [22,'koto','. . . . A4 . D5 . | . E5 . . A4 . . .']
  ],
  classic:[
    [0,'lute','D4 . . A3 . Eb4/D4 . . | . . . . G3 . A3 .'],
    [2,'flute','. . F4 - - - D4 . | E4 - - - . . . .'],
    [4,'koto','. A4 . . F4 . ~E4 . | Eb4 . . . . D4 . Bb3 | D4 . . . G4 . A4 . | Bb4/A4 . . . . . E4 .'],
    [8,'flute','D4 - - - F4 - . . | . E4 G4 - A4 - C5 - | Bb4 - - - A4 - . . | G4 - D4 - - . . .'],
    [12,'lute','Eb4 . Bb3 . . G4 . Eb4 | D4 . . . A3 . C4 D4 | . Bb3 . E4 . . . . | A3 . . . . . . .'],
    [16,'flute','. . . D4 G4 - Bb4 - | A4 - F4 - . D4 . . | . . D4 - E4/F4 - A4 - | Bb4 - - G4 Eb4 - - . | D4 - - . . . . .'],
    [21,'koto','E4 . . . Bb4/A4 . E4 . | ~D4 . . . F4 . E4 . | A3 . . . . . . .']
  ],
  spring:[
    [0,'flute','. D5 E5 - G5 - E5 D5 | B4 - A4 - - . . . | . A4 C5 D5 E5 - - . | D5 - - - . . . .'],
    [4,'koto','G4 . C5 . D5/E5 . G5 . | ~B4 . A4 . G4 . D4 . | E4 . G4 A4 B4 . G4 . | . E4 . . A4 . . .'],
    [8,'flute','A4 - - D5 E5 - . . | . G5 - E5 D5 - C5 - | B4 - G4 - A4 - D5 - | C5 - - A4 - . . .'],
    [12,'koto','E5 . G5 . B4 . D5 . | . A4/B4 . G4 . . A4 . | D5 . . A4 ~E5 . D5 . | . . . . A4 . . .']
  ],
  summer:[
    [0,'koto','A4 . D5 . . C5 A4/G4 . | A4 . . F4 . G4 A4 . | C5 . . G4 E4 . G4 . | D4 . . . G4/A4 . Bb4 .'],
    [4,'flute','F4 - - . A4 - C5 - | E5 - D5 C5 - G4 . . | A4 - C5 - B4 - A4 G4 | F4 - E4 - D4 - - .'],
    [8,'koto','C5 . A4 C5 . A4 . F4 | G4 . C5 D5/E5 . C5 . G4 | Bb4 . . D5 . A4 G4 . | F4 . ~A4 . . C5 D5 .'],
    [12,'flute','D5 - - . A4 - F4 G4 | E4 - G4 - C5 - . . | Bb4 - A4 G4 - D4 F4 - | E4 - - . . . . .']
  ],
  fall:[
    [0,'flute','A4 - - F4 D4 - - . | . Bb3 D4 - F4 - . . | G4 - Bb4/A4 - G4 - D4 . | E4 - - . . . . .'],
    [4,'lute','Bb3 . Eb4 . G4 . . Eb4 | D4 . . A3 . D4 F4 . | G4 . D4 . . Bb3 A3 . | E4 . . . . . . .'],
    [8,'koto','D5 . A4 . C5/D5 . ~E5 . | F5 . C5 . . A4 G4 . | F4 . ~D4 . Bb3 . . D4 | G4 . . . D4 . A3 .'],
    [12,'flute','Eb4 - - G4 Bb4 - G4 . | E4 - . A4 - G4 E4 - | D4 - - - . . . .']
  ],
  winter:[
    [0,'bell','D5 . . . . . . . | . . A4 . . . . .'],
    [2,'flute','. . . G4 - - - . | Eb4 - - - - . . . | D4 - - - - - . .'],
    [5,'koto','. . . . . D5 . A4 | Bb4 . . . E4 . . . | . . . . . . . .'],
    [8,'flute','D5 - - - - . . . | . . A4 - C5/D5 - - . | F4 - - - - . . . | . . D4 - - - . .'],
    [12,'bell','. . G4 . . . . . | . . . . E5 . . . | D5 . . . . . . .'],
    [14,'koto','. . . . . A4 . . | E4 . . . D4 . . .']
  ]
};

function phrase(start,voice,line,play){
  const tokens=line.split(/\s+/).filter(x=>x!=='|');
  const level={koto:.48,lute:.53,flute:.29,bell:.207}[voice];
  const pan=voice==='flute' ? .13 : voice==='bell'?-.33:.21;
  for(let i=0;i<tokens.length;i++){
    if(tokens[i]==='-'||tokens[i]==='.')continue;
    let span=1;
    while(tokens[i+span]==='-')span++;
    const at=start*4+i/2;
    const [first,second]=tokens[i].replace('~','').split('/');
    if(second)play(voice,first,at-.12,.15,level*.62,pan);
    play(voice,second||first,at,span/2+.045,level,pan,tokens[i][0]==='~' ? .055 : 0);
  }
}

function arrange(track,play){
  if(track==='riot'){
    // A separate percussion part, never a replacement for the current season.
    const drums=['D.....a.D..D..a.','D..a..D.....a.a.','D....aD.D...D..a','D..a..a...D.D...',
                 'D...D.a.D..D..a.','D..a..D....aD..a','D.....a.D..a..D.','D..D..a..aD.aa..'];
    drums.forEach((bar,b)=>{
      for(let i=0;i<16;i++){
        const t=b*4+i/4;
        if(bar[i]==='D')play('drum','D2',t,1,i===0 ? .68 : .42,-.1);
        if(bar[i]==='a')play('drum','A2',t+.012,1,.414,.33);
        if([3,6,10,14].includes(i)&&(b+i)%3!==1)play('wood','D4',t,1,.15,-.43);
      }
      play('lute','D3',b*4,1,.29,-.2);
      play('lute',b%2?'D4':'A3',b*4+1.5,1,.192,-.16);
      play('lute','A2',b*4+2.75,1,.17,-.28);
    });
    play('bell','A2',0,1,.31);
    play('bell','D3',16,1,.29);
    return;
  }
  if(track==='victory'||track==='defeat'){
    const win=track==='victory';
    play('strings','D2',0,8,.31,-.15);
    play('strings','A3',.02,8,.14,.3);
    play('strings',win?'F#4':'F3',2,6,.135,-.28);
    play('drum','D2',.1,1,.35);
    if(win){
      phrase(0,'koto','. D4 A4 D5 . E5 F#5 A5 | . . E5 . D5 . . .',play);
      phrase(0,'flute','. . . . A4 - D5 - | F#5 - E5 - D5 - - -',play);
      play('bell','D5',6,1,.18,-.3);
      for(const [i,note] of ['D3','A3','D4','F#4','A4'].entries())play('koto',note,5.85+i*.049,1,.29,-.37);
    }else{
      phrase(0,'koto','. . A4 . F4 . E4 . | D4 . . . . . . .',play);
      play('bell','D3',4,1,.21,.3);
    }
    return;
  }

  const sequence=harmony[track].split(/\s+/);
  const low=track==='classic'||track==='fall',quiet=track==='winter';
  const level={lobby:.32,classic:.32,spring:.33,summer:.41,fall:.34,winter:.32}[track];
  sequence.forEach((chord,b)=>{
    const notes=tuning[chord].split(' '),t=4*b;
    const swell=.88+.13*Math.cos(b*1.7);
    // Keep the fifth sounding across the bar. Change the upper pair more slowly.
    play('strings',notes[0],t-.58,5.28,(low ? .29 : .216)*swell,-.08);
    play('strings',notes[1],t-.24,4.88,.103,.34);
    if(b%4!==3)play('strings',notes[b%2?4:3],t+.14,4.13,quiet ? .088 : .066,-.48);
    if(!quiet&&b%4!==1)play('koto',notes[1],t,1,.38,-.08);
    const pattern=strokes[track][b%8].match(/\(\d\d\)|[.\d]/g);
    pattern.forEach((pick,k)=>{
      if(pick==='.'||(b%8===7&&k>4)||(b===sequence.length-1&&k>2))return;
      const pair=pick.length>1;
      const at=t+k/2+(k%2 ? .033 : 0);
      if(pair)play('koto',notes[pick[1]],at-.105,1,level*.61,-.33);
      play(low||track==='summer'?'lute':'koto',notes[pair?pick[2]:pick],at,1,level*(k%2 ? .69 : .94),-.27);
    });
    if(track==='classic'||track==='summer'||track==='fall'){
      if(b%4!==3)play('drum','D2',t,1,low ? .291 : .25);
      if(b%2===0)play('drum','A2',t+(low?2.75:1.5),1,.144,.24);
      if(track==='summer'||b%4===2)play('wood',b%2?'A4':'D4',t+2.02,1,.086,.44);
      if(track==='summer'||track==='fall'){
        play('lute',notes[1],t+2.5,1,.355,.27);
        if(b%2)play('drum','D3',t+3.5,1,.117,-.36);
      }
    }
    if(track==='spring'&&b%4===0)play('bell',notes[7],t+.52,1,.076,-.25);
    if((track==='lobby'||low)&&b%8===0)play('bell',low?'D3':'A4',t,1,low ? .116 : .099,.38);
    if(track==='winter'&&b%4===0)play('strings','A3',t-.6,8,.055,-.37);
  });
  for(const [bar,voice,line] of melodies[track])phrase(bar,voice,line,play);
}

// Share the exact renderer between the game, listening copies and tests.
if(typeof module==='object'&&module.exports)module.exports={render,bars};
else self.onmessage=({data})=>{
  const score=render(data);
  self.postMessage(score,[score.left.buffer,score.right.buffer]);
};
