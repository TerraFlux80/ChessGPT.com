const $=s=>document.querySelector(s);
const G={K:'♚',Q:'♛',R:'♜',B:'♝',N:'♞',P:'♟'};
const NM={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
const START='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
let board=fenToBoard(START),sel='P',lastFen=null,eng=null,handler=null,busy=false;

function fenToBoard(f){const b=[];for(const c of f.split(' ')[0].replace(/\//g,''))isNaN(c)?b.push(c):b.push(...Array(+c).fill(''));return b}
function boardToFen(b,t){let s='';for(let r=0;r<8;r++){let e=0;for(let c=0;c<8;c++){const p=b[r*8+c];if(!p)e++;else{s+=(e||'')+p;e=0}}s+=(e||'')+(r<7?'/':'')}
  let ca='';if(b[60]=='K'&&b[63]=='R')ca+='K';if(b[60]=='K'&&b[56]=='R')ca+='Q';if(b[4]=='k'&&b[7]=='r')ca+='k';if(b[4]=='k'&&b[0]=='r')ca+='q';
  return `${s} ${t} ${ca||'-'} - 0 1`}
let ext=0;const EXTS=['png','svg','webp','jpg'];
function pimg(p){const i=document.createElement('img'),n=(p===p.toUpperCase()?'w':'b')+p.toLowerCase();let k=ext;
  i.src='image/'+n+'.'+EXTS[k];i.draggable=false;i.onload=()=>{ext=k};
  i.onerror=()=>{if(k<EXTS.length-1){k++;i.src='image/'+n+'.'+EXTS[k]}};return i}
function draw(el,b,click){el.innerHTML='';b.forEach((p,i)=>{const d=document.createElement('div');
  d.className='sq '+(((i%8)+(i>>3))%2?'d':'l');
  if(p)d.appendChild(pimg(p));if(click)d.onclick=()=>click(i);el.appendChild(d)})}

/* ---------- editor ---------- */
function redraw(){draw($('#board'),board,i=>{board[i]=(sel==='x'||board[i]===sel)?'':sel;redraw()})}
$('#board').className='b';
for(const p of ['K','Q','R','B','N','P','k','q','r','b','n','p','x']){const b=document.createElement('button');
  if(p==='x')b.textContent='✕';else b.appendChild(pimg(p));b.onclick=()=>{sel=p;
  document.querySelectorAll('#palette button').forEach(x=>x.classList.remove('sel'));b.classList.add('sel')};$('#palette').appendChild(b)}
$('#palette button').classList.add('sel');
const show=v=>{$('#chatView').hidden=v!=='chat';$('#editView').hidden=v!=='edit'};
$('#plus').onclick=()=>{redraw();show('edit')};$('#back').onclick=()=>show('chat');
$('#start').onclick=()=>{board=fenToBoard(START);redraw()};$('#clear').onclick=()=>{board=Array(64).fill('');redraw()};
$('#import').onclick=()=>{
  if(board.filter(p=>p==='K').length!==1||board.filter(p=>p==='k').length!==1)return alert('Each side needs exactly one king.');
  lastFen=boardToFen(board,$('#turn').value);
  const m=add('u','Position imported ('+($('#turn').value==='w'?'White':'Black')+' to move):');
  const d=document.createElement('div');d.className='b mini';m.appendChild(d);draw(d,fenToBoard(lastFen));show('chat');$('#msg').focus()};

/* ---------- chat ---------- */
function add(who,html){const d=document.createElement('div');d.className='m '+who;d.innerHTML=html;$('#chat').appendChild(d);d.scrollIntoView();return d}
add('a','Hi, I\'m ChessGPT, powered by Stockfish. Ask me anything about chess, or press <b>+</b> to set up a position and ask about it (e.g. “What\'s the best move and why?”, “Solve this puzzle”).');
const CHESS=/chess|move|position|puzzle|best|fen|mate|check|opening|endgame|pawn|knight|bishop|rook|queen|king|castl|stockfish|eval|solve|tactic|sacrifice|fork|pin|gambit|draw|why/i;
const FENRE=/([rnbqkpRNBQKP1-8]+\/){7}[rnbqkpRNBQKP1-8]+(\s+[wb]\b[^\n]*)?/;
async function send(){
  const t=$('#msg').value.trim();if(!t||busy)return;$('#msg').value='';
  add('u',t.replace(/</g,'&lt;'));
  if(!CHESS.test(t)&&!FENRE.test(t))return add('a','I only talk about chess. Ask me about a position, a puzzle, openings or endgames!');
  const f=t.match(FENRE);if(f){const x=f[0].trim().split(/\s+/);lastFen=x[0]+' '+(x[1]||'w')+' '+(x[2]||'-')+' '+(x[3]||'-')+' 0 1'}
  if(!lastFen)return add('a','I need a position to analyse. Press <b>+</b> to build one (or paste a FEN), then ask again.');
  busy=true;const w=add('a','<i>Analysing with Stockfish…</i>');
  try{const lines=await analyse(lastFen);w.innerHTML=explain(lastFen,lines,t)}
  catch(e){w.innerHTML='Stockfish could not start. Check that <code>stockfish/stockfish.js</code> is in the folder. If it still fails, run the site through a local server (see instructions) instead of double-clicking <code>index.html</code>.'}
  busy=false;w.scrollIntoView()}
$('#send').onclick=send;$('#msg').onkeydown=e=>{if(e.key==='Enter')send()};

/* ---------- engine ---------- */
function getEngine(){return eng||(eng=new Promise(async(ok,bad)=>{
  const tryWorker=()=>new Promise(r=>{let w;try{w=new Worker('stockfish/stockfish.js')}catch(e){return r(null)}
    const t=setTimeout(()=>r(null),4000);w.onerror=()=>{clearTimeout(t);r(null)};
    w.onmessage=e=>{if(String(e.data).includes('uciok')){clearTimeout(t);w.onmessage=e=>handler&&handler(String(e.data));r({post:m=>w.postMessage(m)})}};
    w.postMessage('uci')});
  const e=await tryWorker();if(e)return ok(e);
  /* Fallback for file:// (workers are blocked there): load the engine as a normal script */
  await new Promise(r=>{const s=document.createElement('script');s.src='stockfish/stockfish.js';s.onload=r;s.onerror=r;document.head.appendChild(s)});
  try{
    if(typeof STOCKFISH==='function'){const x=STOCKFISH();x.onmessage=v=>handler&&handler(String(v&&v.data!==undefined?v.data:v));return ok({post:m=>x.postMessage(m)})}
    if(typeof Stockfish==='function'){const x=await Stockfish();
      if(x.addMessageListener)x.addMessageListener(l=>handler&&handler(String(l)));else x.onmessage=v=>handler&&handler(String(v&&v.data!==undefined?v.data:v));
      return ok({post:m=>x.postMessage(m)})}
  }catch(err){}
  bad('no engine')}))}
function analyse(fen){return new Promise(async(res,rej)=>{
  let E;try{E=await getEngine()}catch(e){eng=null;return rej(e)}
  const L={},to=setTimeout(()=>{eng=null;rej('timeout')},20000);
  handler=l=>{if(l.startsWith('info')&&l.includes(' pv ')){const m=l.match(/multipv (\d+)/),d=l.match(/depth (\d+)/),c=l.match(/score (cp|mate) (-?\d+)/);
      if(c)L[m?m[1]:1]={d:+d[1],t:c[1],v:+c[2],pv:l.split(' pv ')[1].trim().split(' ')}}
    if(l.startsWith('bestmove')){clearTimeout(to);handler=null;res(Object.keys(L).sort().map(k=>L[k]))}};
  E.post('setoption name MultiPV value 3');E.post('position fen '+fen);E.post('go movetime 3000')})}

/* ---------- explanation ---------- */
const sqn=s=>(8-s[1])*8+s.charCodeAt(0)-97;
function walk(b,pv,side,max){const out=[];b=b.slice();
  for(const mv of pv.slice(0,max)){const f=sqn(mv.slice(0,2)),t=sqn(mv.slice(2,4)),p=b[f],pl=p.toLowerCase(),cap=b[t];let why=[],name=pl==='p'?'':pl.toUpperCase(),txt;
    const color=side==='w'?'White':'Black',ep=pl==='p'&&!cap&&f%8!==t%8;
    if(pl==='k'&&Math.abs(f-t)===2){txt=t>f?'O-O':'O-O-O';why.push('castles, tucking the king away and activating a rook');const r=t>f?[t+1,t-1]:[t-2,t+1];b[r[1]]=b[r[0]];b[r[0]]=''}
    else{txt=name+mv.slice(0,2)+(cap||ep?'x':'-')+mv.slice(2,4)+(mv[4]?'='+mv[4].toUpperCase():'');
      if(cap)why.push('captures the '+NM[cap.toLowerCase()]+(cap.toLowerCase()==='p'?'':' (material gain)'));
      if(ep){why.push('captures en passant');b[t+(side==='w'?8:-8)]=''}
      if(mv[4])why.push('promotes the pawn to a '+NM[mv[4]]);
      const c=[27,28,35,36].includes(t),sr=side==='w'?7:0;
      if(!cap&&pl==='p'&&c)why.push('claims the centre with a pawn');
      else if(!cap&&'nb'.includes(pl)&&Math.floor(f/8)===sr)why.push('develops the '+NM[pl]+' toward the action');
      else if(!cap&&c)why.push('puts the '+NM[pl]+' on a strong central square');
      else if(!cap&&pl==='r')why.push('improves the rook\'s activity');
      else if(!cap&&pl==='q')why.push('repositions the queen to a more active square');
      else if(!cap&&pl==='k')why.push('adjusts king safety');
      if(!why.length)why.push('improves the piece\'s placement / creates threats Stockfish found concrete');
      b[t]=mv[4]?(side==='w'?mv[4].toUpperCase():mv[4]):p;b[f]=''}
    out.push({txt,why:why.join('; '),color});side=side==='w'?'b':'w'}
  return out}
function score(l,side){let v=side==='w'?l.v:-l.v;
  if(l.t==='mate')return `<b>mate in ${Math.abs(l.v)} for ${l.v>0?(side==='w'?'White':'Black'):(side==='w'?'Black':'White')}</b>`;
  return `<b>${v>0?'+':''}${(v/100).toFixed(2)}</b> ${Math.abs(v)<30?'(equal)':v>0?'(White is better)':'(Black is better)'}`}
function explain(fen,lines,q){
  if(!lines.length)return 'This position has no legal moves: it is checkmate or stalemate.';
  const side=fen.split(' ')[1],b=fenToBoard(fen),puz=/puzzle|solve|mate|win/i.test(q),top=lines[0];let h='';
  const w0=walk(b,top.pv,side,puz?10:6);
  h+=`<p>${top.t==='mate'?'🎯 <b>Forced win found.</b>':'<b>Best move: '+w0[0].txt+'</b>'} Evaluation: ${score(top,side)} (depth ${top.d}).</p>`;
  h+='<p><b>Main line:</b></p><ol>'+w0.map(m=>`<li><b>${m.txt}</b> (${m.color}): ${m.why}.</li>`).join('')+'</ol>';
  if(lines[1]){h+='<p><b>Alternatives:</b></p><ul>';lines.slice(1).forEach(l=>{const w=walk(b,l.pv,side,3);
    const diff=l.t==='cp'&&top.t==='cp'?Math.abs(top.v-l.v)/100:null;
    h+=`<li><b>${w.map(m=>m.txt).join(' ')}</b> → ${score(l,side)}${diff!==null?`, about ${diff.toFixed(2)} pawns worse than the best move`:''}.</li>`});h+='</ul>'}
  h+='<p><small>Moves are in long notation (piece, from-square, to-square). Stockfish computes the moves and evaluation; the “why” comments are generated from what each move does on the board.</small></p>';
  return h}
