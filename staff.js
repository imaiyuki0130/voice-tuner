// Tiny staff renderer (SVG, no fonts needed). Notes are given as written MIDI numbers.
const NS='http://www.w3.org/2000/svg';
const LETTER={C:0,D:1,E:2,F:3,G:4,A:5,B:6};
const BOTTOM={treble:30,bass:18};          // diatonic number (octave*7+letter) of the bottom line: E4 / G2
const Y0=60,STEP=4;                         // bottom line y, half a line gap
export function createStaff(svg){
  let sig='';
  const add=(n,a,text)=>{const e=document.createElementNS(NS,n);for(const k in a)e.setAttribute(k,a[k]);if(text)e.textContent=text;svg.append(e);return e;};
  function clefShape(kind){
    if(kind==='bass'){
      add('path',{class:'staff-clef',d:'M8 36C8 29 21 29 21 40C21 50 13 56 4 61'});
      add('circle',{class:'staff-dot',cx:8,cy:36,r:3.3});add('circle',{class:'staff-dot',cx:25,cy:32,r:1.7});add('circle',{class:'staff-dot',cx:25,cy:40,r:1.7});
    }else{
      add('path',{class:'staff-clef',d:'M16 72V16C16 8 22 8 22 15C22 24 11 32 10 45C9 57 16 62 21 58C25 53 20 45 14 46C9 48 10 56 15 55'});
      add('path',{class:'staff-clef',d:'M16 72C16 80 8 82 8 77C8 73 14 73 16 76'});
    }
    if(kind==='treble8')add('text',{class:'staff-8',x:10,y:86},'8');
  }
  function render({notes,clef,flats,spell}){
    const key=notes.join(',')+'|'+clef+'|'+flats;if(key===sig)return;sig=key;
    svg.replaceChildren();
    for(let i=0;i<5;i++)add('line',{class:'staff-line',x1:2,x2:118,y1:Y0-i*8,y2:Y0-i*8});
    clefShape(clef);
    const base=BOTTOM[clef==='bass'?'bass':'treble'];
    const heads=[...notes].sort((a,b)=>a-b).map(m=>{const s=spell(m),step=s.octave*7+LETTER[s.letter]-base;return {s,step};});
    let prev=null,lastAcc=-99,accShift=0;
    const X=76;
    for(const h of heads){
      const y=Y0-h.step*STEP;let x=X;if(prev&&h.step-prev.step===1&&!prev.shifted)h.shifted=x+=10;
      for(let e=-2;e>=h.step;e-=2)add('line',{class:'staff-line',x1:x-9,x2:x+9,y1:Y0-e*STEP,y2:Y0-e*STEP});
      for(let e=10;e<=h.step;e+=2)add('line',{class:'staff-line',x1:x-9,x2:x+9,y1:Y0-e*STEP,y2:Y0-e*STEP});
      if(h.s.acc){accShift=Math.abs(h.step-lastAcc)<=5?accShift+11:0;lastAcc=h.step;add('text',{class:'staff-acc',x:X-15-accShift,y:y+5},h.s.acc);}
      add('ellipse',{class:'staff-note',cx:x,cy:y,rx:5.4,ry:3.9,transform:`rotate(-20 ${x} ${y})`});
      prev=h;
    }
    if(heads.length===1){const h=heads[0],y=Y0-h.step*STEP;if(h.step<4)add('line',{class:'staff-stem',x1:X+5,x2:X+5,y1:y,y2:y-26});else add('line',{class:'staff-stem',x1:X-5,x2:X-5,y1:y,y2:y+26});}
  }
  return {render,clear(){sig='';svg.replaceChildren();}};
}
