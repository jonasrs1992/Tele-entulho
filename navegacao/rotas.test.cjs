const test=require('node:test');
const assert=require('node:assert/strict');
const R=require('./rotas-9.js').TERoutes;
const data=require('./vias-9.json');
const g=R.graph(data);
const start=[-29.640563,-51.005369],end=[-29.627,-51.001];
test('Sapiranga • geometria, instruções, progressão e sentidos',()=>{
  const p=g.route(start,end);
  assert.ok(p.metres>1750&&p.metres<3500&&p.seconds>180);
  assert.ok(p.steps.some(s=>s.type==='round'));
  assert.ok(p.steps.some(s=>s.type==='left'));
  let before=0;
  for(const [i,part] of p.parts.entries()){
    assert.ok(g.adj[part.e.a].includes(part.e));
    if(i){
      assert.equal(p.parts[i-1].e.b,part.e.a);
      assert.ok(g.allows(p.parts[i-1].e,part.e));
    }
    const hit=R.progress(p,part.ll,before,12);
    assert.ok(hit.offset<.1&&Math.abs(hit.along-part.at)<.1);
    before=hit.along
  }
  assert.ok(R.progress(p,[-29.645,-51],0,3)?.offset>80||!R.progress(p,[-29.645,-51],0,3));
  assert.ok(Math.abs(R.progress(p,p.arrival,before,10).along-p.metres)<1)
});
test('área sem cobertura, ponto de chegada e retorno',()=>{
  assert.throws(()=>g.route(start,[-28,-52]),/destino/);
  assert.throws(()=>g.route([-29,-51],end),/rua/);
  const p=g.route(start,start);
  assert.equal(p.metres,0);assert.equal(R.progress(p,start).along,0);
  assert.ok(g.route(end,start).metres>0)
});
const xy=(x,y=0)=>R.ll([x*.09684,y*.11085]);
function scene(flags=0,rules=[]){
  return R.graph({v:9,names:['A','B','C'],rules,nodes:[0,0,2000,0,4000,0,6000,0],
    ways:[[0,0,2,0,20,0,1],[1,1,2,flags,20,1,2],[2,2,2,0,20,2,3]]})
}
const a=xy(500),b=xy(5500);
test('mão única, direção inicial, giro de retorno e acesso bloqueado',()=>{
  const one=scene(1);
  assert.ok(one.route(a,b).metres>400);
  assert.throws(()=>one.route(b,a));
  assert.throws(()=>one.route(a,b,'',270));
  assert.throws(()=>scene(16).route(a,b));
  assert.throws(()=>scene(16).route(a,xy(3100)));
  assert.ok(!one.allows(one.adj[0][0],one.adj[1][0]))
});
test('conversão proibida, exclusiva ou com via intermediária',()=>{
  assert.throws(()=>scene(0,[[0,1,1,0,0]]).route(a,b));
  assert.throws(()=>scene(0,[[0,1,2,1,0]]).route(a,b));
  assert.throws(()=>scene(0,[[0,1,2,0,1]]).route(a,b));
  assert.ok(scene(0,[[0,1,1,1,0]]).route(a,b).metres>400)
});
test('amostra da região • sem atravessar segmentos bloqueados nem ignorar regras de conversão',()=>{
  const blocked=new Set(data.ways.filter(w=>w[3]&16).map(w=>w[0]));
  let good=0;
  for(let i=0;i<g.nodes.length;i+=173){
    let p;
    try{p=g.route(start,R.ll(g.nodes[i]))}catch(e){assert.ok(/destino|rua|vias/.test(e.message));continue}
    let from=-1;
    for(const [k,{e}] of p.parts.entries()){
      assert.ok(!blocked.has(e.road.id));
      if(k){
        const prev=p.parts[k-1].e;
        assert.ok(g.allows(prev,e,from));
        if(prev.road.id!==e.road.id)from=prev.road.id
      }
    }
    good++
  }
  assert.ok(good>100);
  console.log('Rotas conferidas',good)
});
