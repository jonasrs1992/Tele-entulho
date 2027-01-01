// Guia local do motorista. Usa somente a ordem e o sinal da sessão de GPS ativa.
(function(){
'use strict';
const R=window.TERoutes;
if(!R)return;
let routing=null,loadTask=null,session=null;
const glyphs={
 right:'M7 21V11a3 3 0 0 1 3-3h11m-6-6 6 6-6 6',
 left:'M17 21V11a3 3 0 0 0-3-3H3m6-6L3 8l6 6',
 round:'M11 22v-4a7 7 0 1 1 7-10h4m-4-4 4 4-4 4M6 5 3 5V2',
 ahead:'M12 22V3M4 11l8-8 8 8',
 pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 route:'M4 12 21 3l-8 18-2-8z',
 sound:'M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
 mute:'M3 9h4l5-4v14l-5-4H3zM16 10l5 5m-5 0 5-5',
 problem:'M12 3 2 21h20zM12 10v4m0 3v.2'
};
const shell=document.createElement('section');
shell.id='drive';shell.hidden=true;shell.setAttribute('aria-label','Navegação do motorista');
shell.setAttribute('role','dialog');shell.setAttribute('aria-modal','true');
shell.innerHTML=`
<div class="guideTop"><div class="guideRow">
  <button id="guideSay" aria-label="Repetir orientação">
    <svg class="icon" id="guideArrow" viewBox="0 0 24 24" aria-hidden="true"><path/></svg>
    <span aria-live="polite"><b id="guideHeading"></b><span id="guideTurn"></span><span id="guideRoad"></span></span>
  </button>
  <button id="guideClose" aria-label="Voltar ao serviço com GPS ativo" class="guideRound">${icon('close')}</button>
</div></div>
<div class="guideStage">
  <div id="guideMap" aria-label="Trajeto no mapa de Sapiranga"></div>
  <div id="guideCross" hidden>${icon('pin')}</div>
  <div id="guideSignal"></div>
  <div class="guideTools">
    <button id="guideVoice" class="guideRound"><svg viewBox="0 0 24 24" class="icon" aria-hidden="true"><path/></svg></button>
    <button id="guideFit" class="guideRound" aria-label="Ver rota completa">${icon('fit')}</button>
    <button id="guideFollow" class="guideRound" aria-label="Centralizar no veículo">${icon('crosshair')}</button>
  </div>
  <div class="guideSource"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a> · IBGE · <a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet</a></div>
</div>
<div class="guideSheet"><div class="guideBody">
  <div class="guideData" id="guideData">
    <span><b id="guideTime"></b><small>Tempo est.</small></span>
    <span><b id="guideDistance"></b><small>Restante</small></span>
    <span><b id="guideEta"></b><small>Chegada est.</small></span>
  </div>
  <div class="guideRow guideJob">
    ${icon('flag')}<div><span id="guideWho"></span><b id="guideDestination"></b></div>
    <button id="guideEdit">Ajustar</button>
  </div>
  <div id="guideNote"></div>
  <div id="guideSoundError" role="status" hidden>Voz indisponível. Verifique a voz em português do Brasil no celular.</div>
  <button id="guideGo"></button>
  <button id="guideCancel" hidden>Cancelar ajuste</button>
</div></div>`;
document.body.append(shell);
const frame=$('guideMap');
const set=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value};
const km=m=>m<995?Math.round(m/10)*10+' m':(m/1000).toFixed(1).replace('.',',')+' km';
const dist=m=>m<15?'Agora':m<80?'Em '+Math.round(m/5)*5+' m':'Em '+km(m);
const near=(a,b)=>R.length(R.xy(a),R.xy(b));
const job=s=>s&&s===session&&s.t===tracker&&loggedIn()&&!leaving&&!admin()&&myJob(s.t);
const key=j=>[j.id,j.mapPin,j.street,j.number,j.bairro,j.address].join('|');
const paused=()=>document.hidden||!!document.querySelector('dialog[open]');
function panel(g,h,m='',r=''){
  const el=$('guideArrow').firstElementChild;
  if(el.getAttribute('d')!==glyphs[g])el.setAttribute('d',glyphs[g]);
  set('guideHeading',h);set('guideTurn',m);set('guideRoad',r)
}
function signal(text,warn=false){
  set('guideSignal',text);$('guideSignal').classList.toggle('warn',warn)
}
function button(label,symbol='route',disabled=false){
  const b=$('guideGo');
  if(b.textContent!==label)b.innerHTML=icon(symbol)+esc(label);
  b.disabled=disabled
}
function notice(strong='',body=''){
  const el=$('guideNote');
  if(el.dataset.last!==strong+'|'+body){
    el.dataset.last=strong+'|'+body;
    el.innerHTML=(strong?'<strong>'+esc(strong)+'</strong> ':'')+esc(body);
    el.hidden=!strong&&!body
  }
}
async function load(){
  if(routing)return;
  if(!loadTask)loadTask=(async()=>{
    const resp=await fetch('./navegacao/vias-9.json',{credentials:'omit'});
    if(!resp.ok)throw Error('base');
    const data=await resp.json(),graph=R.graph(data);
    const guide=baseLayers.roads.map((items,k)=>k>6?items:[]);
    for(const road of data.ways){
      const coords=[];
      for(let i=5;i<road.length;i++){
        const n=road[i]*2;coords.push(data.nodes[n]/10,data.nodes[n+1]/10)
      }
      guide[road[2]].push(pathRecord(coords,roadShort(data.names[road[1]])))
    }
    baseLayers.guide=guide;routing=graph
  })().finally(()=>{loadTask=null});
  await loadTask
}
function drawLater(s){
  if(!s||s!==session||s.frame)return;
  s.frame=requestAnimationFrame(()=>{s.frame=0;if(s===session)draw(s)})
}
function draw(s){
  const m=s.map,c=s.ctx,w=frame.clientWidth,h=frame.clientHeight;
  if(!w||!h||!m)return;
  const z=m.getZoom(),center=m.getCenter(),p0=m.project(center,z);
  drawBaseMap(c,frame,center,z,'guide');
  const screen=p=>{
    const pt=m.project(p,z);
    return [pt.x-p0.x+w/2,pt.y-p0.y+h/2]
  };
  function circle(pt,r,fill,line='',width=1){
    c.beginPath();c.arc(...pt,r,0,Math.PI*2);c.fillStyle=fill;c.fill();
    if(line){c.lineWidth=width;c.strokeStyle=line;c.stroke()}
  }
  function line(seq,width,color){
    if(seq.length<2)return;
    c.beginPath();c.moveTo(...seq[0]);
    for(let i=1;i<seq.length;i++)c.lineTo(...seq[i]);
    c.lineWidth=width;c.strokeStyle=color;c.stroke()
  }
  c.save();c.lineJoin='round';c.lineCap='round';
  if(s.path&&!s.edit){
    const path=s.path,pts=path.parts.map(p=>screen(p.ll)),now=s.progress;
    pts.push(screen(path.arrival));
    const at=now?screen(now.projected):pts[0],i=now?now.i:0;
    line(pts.slice(0,i+1).concat([at]),6,'#798b99');
    const later=[at,...pts.slice(i+1)];
    line(later,12,'#04193899');line(later,9,'#e3f6ff');line(later,6,s.lost||s.off?'#697785':'#087dfa');
    if(path.approach>7){
      c.setLineDash([2,5]);line([pts[pts.length-1],screen(s.target)],3,'#e39e20');c.setLineDash([])
    }
    for(let k=1;k<later.length;k++){
      const a=later[k-1],b=later[k],len=R.length(a,b);
      if(len<52)continue;
      c.save();c.translate(...a);c.rotate(Math.atan2(b[1]-a[1],b[0]-a[0]));
      for(let d=37;d<len-10;d+=85)line([[d-4,-3],[d,0],[d-4,3]],2,'#fff');
      c.restore()
    }
    if(s.live&&s.turn&&!s.off&&!s.lost)circle(pts[s.turn.i],6,'#ffffff','#087dfa',3)
  }
  if(s.target&&!s.edit){
    c.save();c.translate(...screen(s.target));
    circle([0,0],4,'#ffce50','#132338',2);
    c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-6,-10,-15,-14,-15,-24);
    c.arc(0,-24,15,Math.PI,2*Math.PI);c.bezierCurveTo(15,-14,6,-10,0,0);
    c.fillStyle='#ffca57';c.fill();c.strokeStyle='#152337';c.lineWidth=2.5;c.stroke();
    circle([0,-24],6,'#152337');c.restore()
  }
  if(s.pos){
    const pt=screen(s.pos);
    c.save();c.translate(...pt);
    circle([0,0],24,'#208aff3a');
    circle([0,0],16,s.lost?'#647689':'#006ae0','#fff',3);
    if(Number.isFinite(s.course)&&!s.lost){
      c.rotate(s.course*Math.PI/180);c.beginPath();
      c.moveTo(0,-11);c.lineTo(8,9);c.lineTo(0,5);c.lineTo(-8,9);
      c.closePath();c.fillStyle='white';c.fill()
    }else circle([0,0],5,'white');
    c.restore()
  }
  c.restore()
}
function follow(s,active){
  s.following=active;$('guideFollow').setAttribute('aria-pressed',String(active))
}
function center(s,reset=false){
  if(!s.pos)return;
  follow(s,true);
  s.map.setView(s.pos,reset?17.2:s.map.getZoom(),{animate:false});drawLater(s)
}
function fit(s){
  follow(s,false);
  const points=[s.pos,s.target,...(s.path?.parts.map(p=>p.ll)||[])].filter(Boolean);
  if(points.length)s.map.fitBounds(points,{paddingTopLeft:[42,56],paddingBottomRight:[64,38],maxZoom:17,animate:false});
  drawLater(s)
}
function mount(s){
  initGeo();
  s.map=L.map(frame,{attributionControl:false,zoomControl:false,zoomSnap:.125,minZoom:10,maxZoom:19,
    zoomAnimation:false,markerZoomAnimation:false,fadeAnimation:false,maxBoundsViscosity:1});
  s.map.setView(s.target||origin,14,{animate:false});
  const canvas=document.createElement('canvas');
  frame.prepend(canvas);s.ctx=canvas.getContext('2d',{alpha:false});
  s.map.on('move zoom resize viewreset',()=>drawLater(s));
  s.map.on('dragstart boxzoomstart',()=>follow(s,false));
  s.resize=new ResizeObserver(()=>{
    if(s!==session)return;
    s.map.invalidateSize({pan:false,animate:false});
    if(!s.edit&&!s.live&&!s.following)fit(s);
    else if(s.following)center(s);
    drawLater(s)
  });
  s.resize.observe(frame);drawLater(s)
}
function voiceState(s){
  $('guideVoice').querySelector('path').setAttribute('d',s.muted?glyphs.mute:glyphs.sound);
  $('guideVoice').setAttribute('aria-pressed',String(!s.muted));
  $('guideVoice').setAttribute('aria-label',s.muted?'Ativar voz':'Silenciar voz');
  $('guideSoundError').hidden=s.muted||!s.voiceError
}
function silence(){
  try{
    if(backgroundGps)backgroundGps.voice('');
    else window.speechSynthesis?.cancel()
  }catch{}
}
function speak(s,msg){
  if(!job(s)||s.muted||!msg||paused())return;
  silence();
  try{
    if(backgroundGps)backgroundGps.voice(msg.slice(0,290));
    else{
      const u=new SpeechSynthesisUtterance(msg);
      u.lang='pt-BR';u.rate=1;
      const voice=speechSynthesis.getVoices().find(v=>v.localService&&/^pt[-_]BR$/i.test(v.lang));
      if(voice)u.voice=voice;
      u.onerror=e=>{
        if(session!==s||['canceled','interrupted'].includes(e.error))return;
        s.voiceError=true;voiceState(s)
      };
      speechSynthesis.speak(u)
    }
  }catch{s.voiceError=true;voiceState(s)}
}
function screen(active){
  try{backgroundGps?.guiding(active)}catch{}
}
function read(t){
  let p;
  if(backgroundGps){
    try{
      if(!backgroundGps.ready(true))return;
      if(typeof backgroundGps.position==='function'){
        const value=backgroundGps.position(t.link);
        if(value)p=JSON.parse(value)
      }
      if(!p&&tripStatus().link!==t.link&&Date.now()>(t.beginUntil||0))return
    }catch{return}
  }else if(t.location&&!t.paused){
    const {coords:c,timestamp}=t.location;
    p=[c.latitude,c.longitude,c.accuracy,timestamp]
  }
  if(!p&&!t.location)p=t.initial;
  if(p?.length===4&&p.every(Number.isFinite)&&Math.abs(Date.now()-p[3])<15000&&
    Math.abs(p[0])<85&&Math.abs(p[1])<180&&p[2]>0&&p[2]<=40)return p
}
function data(s){
  const {path,progress:p}=s;
  const left=Math.max(0,path.metres-(p?.along||0));
  const secs=Math.max(0,path.seconds-(p?.elapsed||0));
  const date=new Date(Date.now()+secs*1000);
  const eta=[date.getHours(),date.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':');
  set('guideDistance',km(left));set('guideTime',left<5?'0 min':secs<60?'< 1 min':Math.ceil(secs/60)+' min');
  set('guideEta',eta);
  return left
}
function prompt(s,left){
  const p=s.progress,path=s.path,along=p?.along||0;
  const step=path.steps.find(v=>v.type==='round'?v.exit>along:v.at+3>along);
  s.turn=step;
  let text,id;
  const gap=near(s.pos,s.target);
  if(left<=25&&gap<=36&&s.accuracy<=28){
    const label=s.approx?'Perto do ponto':'Destino próximo';
    panel('pin',label,'Confira o endereço e estacione com segurança.');
    text=label+'. Confira o endereço.';id='end'
  }else if(left<=25){
    panel('pin','Fim da rota','Confira o acesso ao destino.',path.access);
    text='Fim da rota mapeada. Confira o acesso ao destino.';id='access'
  }else{
    const d=step?step.at-along:left;
    const distance=dist(d),road=path.parts[p?.i||0]?.e.road.name||'';
    if(!s.course&&along<12&&d>195&&road){
      panel('ahead','Siga o trajeto',road,step?dist(d)+' · '+step.say:'Destino em '+km(left));
      text='Siga pela '+road+'. '+(step?dist(d)+', '+step.say:'Destino em '+km(left));
      id='start'
    }else if(step&&d<=600){
      panel(step.type,distance,step.say,step.name);
      text=distance+', '+step.say+(step.type==='round'?', ':step.name==='Via sem nome'?'':' na ')+(step.name==='Via sem nome'?'':step.name);
      id=step.i+':'+(d<=40?2:d<=155?1:0)
    }else{
      const caption=step?'Siga por '+km(d):'Destino em '+km(d);
      panel('ahead',caption,road||'Siga o trajeto indicado',!step&&s.approx?'Ponto aproximado':'');
      text=(road?'Siga pela '+road+'. ':'')+caption;
      id=step?'straight'+step.i:'last'+(left<=120?1:0)
    }
  }
  s.say=text.replace(/ km\b/g,' quilômetros').replace(/ m\b/g,' metros');
  if(s.lastPrompt==='start'&&id!=='start'&&left>195&&(!step||step.at-along>155))s.lastPrompt=id;
  if(id!==s.lastPrompt){
    s.lastPrompt=id;
    speak(s,(s.rerouted?'Rota recalculada. ':'')+s.say);
    s.rerouted=false
  }
}
function compute(s,j){
  if(!j)return;
  s.path=null;s.progress=null;s.turn=null;s.lastPrompt='';s.off=0;s.say='';
  s.attempt=s.pos;
  try{
    const street=s.adjusted||j.mapPin?'':j.street;
    s.path=routing.route(s.pos,s.target,street,s.course);
    s.error='';
    if(!s.live)fit(s)
  }catch(e){
    s.error=e.message;
    if(s.live)speak(s,'Trajeto indisponível. Confira o mapa quando estiver parado.');
    s.live=false;s.rerouted=false;screen(false);fit(s)
  }
  drawLater(s)
}
function travel(s,seconds){
  const p=R.progress(s.path,s.pos,s.progress?.along||0,seconds);
  const straight=p&&s.path.parts[p.i]?.e;
  // Um motorista pode estar no pátio da empresa ou já ao lado do imóvel.
  const atStart=p&&p.along<10&&near(s.pos,s.attempt)<22;
  const atEnd=p&&s.path.metres-p.along<25&&near(s.target,s.pos)<Math.max(26,s.path.approach+4);
  const backwards=straight&&Number.isFinite(s.course)&&Math.abs(R.delta(straight.angle,s.course))>128;
  if(!p||!atStart&&!atEnd&&p.offset>Math.max(28,s.accuracy*1.35)||backwards&&p.along+12<(s.progress?.along||0)){
    s.off++;
    if(s.off===1){silence();s.lastPrompt='';s.say=''}
    if(s.off>=2){
      s.rerouted=true;compute(s,job(s))
    }
  }else{
    s.progress=p;s.off=0
  }
  if(s.following)center(s)
}
function bind(s,j){
  const loc=locate(j);
  s.key=key(j);
  s.target=['unknown','district'].includes(loc.kind)?null:loc.ll;
  s.hint=loc.ll||origin;
  s.approx=needsReview(j);s.adjusted=false;
  s.error='';s.edit=false;s.live=false;s.path=null;s.say='';s.off=0;
  s.attempt=null;s.turn=null;s.rerouted=false;s.progress=null;
  set('guideWho',badge(j.seq)+' · '+tripKind(j)+' · '+j.client);
  set('guideDestination',addressOf(j)||'Ponto no mapa');
  silence();screen(false)
}
function controls(s){
  $('guideEdit').hidden=!!(s.edit||s.live||!routing||!s.target);
  $('guideCancel').hidden=!s.edit;
  $('guideCross').hidden=!s.edit;
  $('guideData').hidden=!s.path||s.edit||s.lost||!!s.off;
  $('guideFit').hidden=$('guideVoice').hidden=s.edit;
  $('guideFollow').disabled=!s.pos||s.lost
}
function display(s,j){
  controls(s);
  if(!routing){
    panel('route',s.failed?'Mapa indisponível':'Preparando mapa',s.failed?'Confira a conexão.':'Abrindo as ruas da região…');
    signal('Sapiranga, RS',s.failed);notice();
    button(s.failed?'Tentar novamente':'Carregando…','sync',!s.failed);return
  }
  const offline=!navigator.onLine||linkLost;
  signal(s.lost?'Aguardando GPS preciso':s.off?'Conferindo o trajeto':s.recent>Date.now()?'Rota recalculada':
    'GPS · ±'+Math.ceil(s.accuracy)+' m'+(offline?' · Sem conexão':''),s.lost||!!s.off||offline);
  if(s.edit){
    panel('pin','Ajuste o destino','Arraste o mapa até o local correto.');
    notice('Só para esta viagem.','O endereço da ordem permanece igual.');
    button('Usar este ponto','pin');return
  }
  if(!s.target){
    panel('pin','Marque o destino','O endereço não tem um ponto preciso.');
    notice('Local incompleto.','Confira o endereço da ordem e marque o local no mapa antes de navegar.');
    button('Marcar destino','pin');return
  }
  if(s.lost){
    panel('problem','Aguardando GPS','Precisamos de um sinal recente de até 40 m.');
    notice('Orientação pausada.','Confira a localização precisa do celular. A navegação retoma com o sinal.');
    button('Aguardando sinal…','crosshair',true);return
  }
  if(!s.path){
    panel('problem','Rota indisponível','Confira o ponto de partida e o destino.');
    notice('Mapa local de Sapiranga.',s.error||'Aguarde a leitura do GPS.');
    button('Calcular novamente','sync');return
  }
  if(s.off){
    panel('route','Conferindo rota','Aguardando outra posição do GPS.');
    notice();button('Recalcular rota','sync');return
  }
  const left=data(s);
  if(!s.live){
    panel('route','Confira a rota',s.adjusted?'Destino ajustado para esta viagem':s.approx?'Confira o ponto aproximado.':'Até o destino da ordem',
          'Sapiranga · Sem trânsito ao vivo');
    const extra=[];
    if(s.path.approach>28)extra.push('A via termina a '+s.path.approach+' m do ponto.');
    if(s.path.rough)extra.push('Há trecho sem pavimentação.');
    notice('Rota sem garantia para caminhões.',[...extra,'Confira a sinalização e os limites de altura e peso.'].join(' '));
    button(s.approx?'Confirmar ponto e navegar':'Iniciar navegação');return
  }
  prompt(s,left);
  if(s.approx)notice('Ponto aproximado.','Confira a numeração no local.');
  else if(s.path.approach>28&&left<200)notice('Confira o acesso.', 'A via termina a '+s.path.approach+' m do ponto.');
  else if(s.path.rough)notice('Trecho sem pavimentação.','Confira as condições da via.');
  else notice();
  button(j.type==='pickup'?'Confirmar retirada':j.type==='swap'?'Confirmar troca':'Registrar entrega','truck')
}
function tick(){
  const s=session;if(!s)return;
  const j=job(s);
  if(!j)return close();
  if(paused()){
    if(!s.idle){silence();screen(false);s.idle=true}
    return
  }
  if(s.idle){s.idle=false;screen(s.live);s.lastPrompt=''}
  if(key(j)!==s.key){bind(s,j);fit(s)}
  if(backgroundGps?.voiceError?.()&&!s.voiceError){s.voiceError=true;voiceState(s)}
  const fix=read(s.t),wasLost=s.lost;
  s.lost=!fix;
  if(s.lost&&!wasLost){silence();s.say='';s.lastPrompt='';s.course=null;s.anchor=null;drawLater(s)}
  const fresh=fix&&(!s.pos||wasLost||fix[3]-s.at>120);
  if(fresh){
    const pos=fix.slice(0,2),seconds=(fix[3]-s.at)/1000;
    if(!s.anchor||seconds>=18){s.anchor=pos;s.course=null}
    if(near(s.anchor,pos)>Math.max(10,fix[2]*1.2)){
      s.course=R.bearing(R.xy(s.anchor),R.xy(pos));s.anchor=pos;s.courseAt=fix[3]
    }else if(fix[3]-s.courseAt>22000)s.course=null;
    s.at=fix[3];s.pos=pos;s.accuracy=fix[2];
    if(!s.edit&&s.path&&s.live){
      travel(s,Math.min(20,seconds));
      if(s.rerouted&&s.live)s.recent=Date.now()+6500
    }
    drawLater(s)
  }
  if(fix&&routing&&s.target&&!s.edit&&!s.live&&(!s.attempt||near(s.pos,s.attempt)>35))compute(s,j);
  display(s,j)
}
function editPoint(){
  const s=session;
  if(!s||s.live||!routing)return;
  follow(s,false);s.edit=true;tick();
  s.map.setView(s.target||s.hint,s.target?17:14,{animate:false});drawLater(s)
}
function endEdit(save){
  const s=session;
  if(!s)return;
  if(save){
    const p=s.map.getCenter(),ll=[p.lat,p.lng];
    if(!validPin(ll)){
      panel('problem','Fora da área','Marque um ponto na região de Sapiranga.');return
    }
    s.target=ll;s.adjusted=true;s.approx=false;s.attempt=null;s.path=null;s.progress=null
  }
  s.edit=false;tick();fit(s)
}
async function prepare(s){
  if(s.loading)return;
  s.loading=true;s.failed=false;tick();
  try{await load()}catch{s.failed=true}
  s.loading=false;
  if(s===session){tick();drawLater(s)}
}
function open(id){
  if(session||!loggedIn()||admin()||!tracker||tracker.order!==id||!myJob(tracker))return;
  if(getComputedStyle(shell).position!=='fixed')return toast('A tela de navegação não carregou. Atualize o app.');
  const s=session={t:tracker,previous:document.activeElement,lost:true,at:0,muted:false};
  bind(s,myJob(tracker));
  document.body.classList.add('driving');shell.hidden=false;shell.scrollTop=0;
  try{
    mount(s);voiceState(s);follow(s,false);
    $('guideClose').focus({preventScroll:true});
    s.timer=setInterval(tick,900);
    prepare(s)
  }catch{close();toast('Não foi possível abrir o mapa. Atualize o aplicativo.')}
}
function close(){
  const s=session;if(!s)return;
  session=null;clearInterval(s.timer);cancelAnimationFrame(s.frame);
  silence();screen(false);s.resize?.disconnect();s.map?.remove();
  frame.replaceChildren();shell.hidden=true;document.body.classList.remove('driving');
  if(s.previous?.isConnected)s.previous.focus({preventScroll:true})
}
function back(){
  if(!session)return false;
  if(session.edit)endEdit(false);else close();
  return true
}
$('guideGo').onclick=()=>{
  const s=session,j=job(s);
  if(!j)return close();
  if(!routing)return prepare(s);
  if(key(j)!==s.key)return tick();
  if(s.edit)return endEdit(true);
  if(!s.target)return editPoint();
  if(!read(s.t)||s.lost)return tick();
  if(!s.path||s.off){
    s.rerouted=s.live;compute(s,j);tick();return
  }
  if(!s.live){
    const before=s.path;
    tick();
    if(!s.path||!job(s)||s.lost||s.path!==before)return;
    s.live=true;s.lastPrompt='';screen(true);
    center(s,true);tick();return
  }
  silence();fulfill(j);tick()
};
$('guideEdit').onclick=editPoint;
$('guideCancel').onclick=()=>endEdit(false);
$('guideClose').onclick=close;
$('guideFollow').onclick=()=>center(session,true);
$('guideFit').onclick=()=>fit(session);
$('guideSay').onclick=()=>{
  const s=session;
  if(s.live&&read(s.t)&&!s.off&&!s.lost)speak(s,s.say)
};
$('guideVoice').onclick=()=>{
  const s=session;s.muted=!s.muted;voiceState(s);
  if(s.muted)silence();
  else if(s.live&&read(s.t))speak(s,s.say)
};
window.addEventListener('tele-position',tick);
document.addEventListener('visibilitychange',tick);
window.addEventListener('pagehide',()=>{if(session){silence();screen(false);session.idle=true}});
document.addEventListener('keydown',e=>{
  if(!session||paused())return;
  if(e.key==='Escape'){e.preventDefault();back()}
  if(e.key==='Tab'){
    const tabs=[...shell.querySelectorAll('button:not(:disabled),a[href]')].filter(t=>t.offsetHeight>0);
    const index=tabs.indexOf(document.activeElement);
    if(index<0||e.shiftKey&&index===0||!e.shiftKey&&index===tabs.length-1){
      e.preventDefault();tabs[e.shiftKey?tabs.length-1:0].focus()
    }
  }
});
window.TeleGuide={open,close,back}
})();
