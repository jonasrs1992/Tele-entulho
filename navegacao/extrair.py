"""Conversor do recorte OSM de Sapiranga. Uso em DADOS.md."""
import sys, json
from pathlib import Path
import osmium

bounds = -51.095, -29.730, -50.901, -29.520
classes = {'motorway':6,'trunk':6,'primary':5,'secondary':4,'tertiary':3,
           'residential':2,'unclassified':2,'living_street':1,'service':1}
limits=('maxheight','maxweight','maxwidth','maxaxleload','maxlength','maxweightrating','maxbogieweight')
def blocked(t):
    # Não presumir altura, largura ou peso do veículo.
    for key,v in t.items():
        k=key.split(':',1)[0]
        if k in limits and not key.endswith(':signed') and v not in ('default','none','unsigned','no'):return True
        if k in ('access','motor_vehicle','vehicle','motorcar','hgv','goods','hgv_articulated') and v not in ('yes','designated','permissive','official','public','default'):return True
        if k in ('impassable','flood_prone','ford','construction','proposed') and v!='no':return True
        if k=='oneway' and any(a in key for a in ('motor_vehicle','hgv','conditional')):return True
    return False

class Extract(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.coords={};self.ways=[];self.rules=[]
    def node(self,n):
        x,y=n.location.lon,n.location.lat
        if not (bounds[0]<=x<=bounds[2] and bounds[1]<=y<=bounds[3]):return
        t=dict(n.tags)
        if t.get('barrier','no') not in ('no','toll_booth','entrance','cattle_grid','border_control') or blocked(t):return
        self.coords[n.id]=[round((x+51)*1e6),round((y+29.64)*1e6)]
    def way(self,w):
        if 'highway' not in w.tags:return
        t=dict(w.tags)
        h=t['highway'];road=h.removesuffix('_link')
        if road not in classes or t.get('area')=='yes':return
        if h=='service' and (t.get('service') in ('parking_aisle','emergency_access','driveway','drive-through','alley') or not t.get('name')):return
        if t.get('smoothness') in ('very_bad','horrible','very_horrible','impassable'):return
        if t.get('surface') in ('ground','sand','grass','mud','wood'):return
        ring=t.get('junction')=='roundabout'
        one=t.get('oneway','yes' if ring or h=='motorway' else 'no')
        if one not in ('yes','no','1','0','true','false','-1'):return
        seq=[n.ref for n in w.nodes]
        if one=='-1':seq.reverse()
        rough=t.get('surface') in ('unpaved','gravel','compacted','dirt','fine_gravel','pebblestone')
        link=h.endswith('_link')
        flags=int(one in ('yes','1','true','-1'))+2*ring+4*rough+8*link+16*blocked(t)
        kind=classes[road]
        speed=[0,12,22,27,32,38,48][kind]
        limit=t.get('maxspeed','')
        if limit.isdigit():speed=min(speed,max(5,int(limit)*.78))
        if ring or link:speed=min(speed,18)
        if rough:speed=min(speed,14)
        self.ways.append((w.id,t.get('name') or t.get('ref') or '',kind,flags,round(speed),seq))
    def relation(self,r):
        t=dict(r.tags)
        if not t.get('type','').startswith('restriction'):return
        typ=t.get('restriction:hgv',t.get('restriction:motor_vehicle',t.get('restriction','')))
        if not typ.startswith(('only_','no_')):return
        src=[x.ref for x in r.members if x.role=='from' and x.type=='w']
        dst=[x.ref for x in r.members if x.role=='to' and x.type=='w']
        via=[m for m in r.members if m.role=='via']
        if len(via)!=1:raise ValueError('Conferir restrição '+str(r.id))
        for a in src:
            for b in dst:self.rules.append((a,via[0].type,via[0].ref,b,int(typ.startswith('only_'))))
    def save(self,out):
        ns={};ws={};lines=[];points=[];names={};rules=[]
        for way,name,kind,mode,speed,seq in self.ways:
            path=[]
            def finish():
                if len(path)<2:return
                lines.append([ws.setdefault(way,len(ws)),names.setdefault(name,len(names)),kind,mode,speed]+path)
            for n in seq:
                if n not in self.coords:
                    finish();path=[];continue
                if n not in ns:
                    ns[n]=len(ns);points.extend(self.coords[n])
                if not path or path[-1]!=ns[n]:path.append(ns[n])
            finish()
        for a,typ,mid,b,only in self.rules:
            if a not in ws:continue
            index=ns if typ=='n' else ws
            if mid not in index:continue
            if b not in ws and not only:continue
            rules.append([ws[a],index[mid],ws.get(b,-1),only,int(typ=='w')])
        data={'v':9,'license':'© OpenStreetMap contributors · ODbL 1.0 · https://www.openstreetmap.org/copyright',
              'date':sys.argv[3],'bounds':bounds,'nodes':points,'names':list(names),'ways':lines,'rules':rules}
        out.write_text(json.dumps(data,separators=(',',':'),ensure_ascii=False)+'\n',encoding='utf-8')
        print(len(ns),'nós',len(ws),'vias',len(names),'nomes',len(rules),'restrições',sum(bool(l[3]&16) for l in lines),'trechos evitados',out.stat().st_size,'bytes')
if __name__=='__main__':
    obj=Extract()
    obj.apply_file(sys.argv[1])
    obj.save(Path(sys.argv[2]))
