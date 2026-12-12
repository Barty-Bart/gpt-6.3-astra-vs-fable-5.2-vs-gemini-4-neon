"""Blind test server. Serves the three results per test as A/B/C in a scrambled order.
Names, times and costs of a round are refused until that round is ranked and revealed."""
import json,os,random,re,secrets,subprocess,sys,time,threading
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from urllib.parse import unquote
from itertools import permutations
R=os.path.realpath(os.path.expanduser('~/model-showdown-2026-12-12')); B=R+'/blind'; KEY=R+'/blind-key.json'; SC=R+'/blind-scores.json'
MS=['gpt-6.3-astra','claude-fable-5.2','gemini-4-neon']
JS=['unslop-website','unslop-deck','unslop-dashboard','destruction-game','blender-truck','motion-graphics','backend-explainer','cables-documentary','stick-figure-short','reverse-engineer']
REVIEW={'destruction-game','blender-truck','motion-graphics','backend-explainer','cables-documentary','stick-figure-short','reverse-engineer'}
VIDEO={'blender-truck','motion-graphics','backend-explainer','cables-documentary','stick-figure-short','reverse-engineer'}   # shown in the shared player, file is always out.mp4
ROUNDS={'1':JS[:3],'2':['destruction-game'],'3':['blender-truck'],'4':['motion-graphics','backend-explainer','cables-documentary','stick-figure-short'],'5':['reverse-engineer']}
lock=threading.Lock(); USE={}
def load(p,d):
    try: return json.load(open(p))
    except FileNotFoundError: return d
def save(p,o):
    t=p+'.tmp'; json.dump(o,open(t,'w'),indent=1); os.chmod(t,0o600); os.replace(t,p)
if not os.path.exists(KEY):
    r=random.SystemRandom(); ps=r.sample(list(permutations(MS)),len(JS))   # a different order for every test
    save(KEY,{j:[{'model':m,'token':secrets.token_hex(6)} for m in p] for j,p in zip(JS,ps)})
K=load(KEY,{}); TOK={e['token']:(j,e['model']) for j in JS for e in K[j]}
def folder(j,m):
    return f'{R}/renders/blender-truck/{m}' if j=='blender-truck' else f'{R}/runs/{m}/{j}'
def state(j):
    """ready only when all three are final, so nobody can tell who finished first"""
    for m in MS:
        p=f'{R}/logs/{j}/{m}'+('/review' if j in REVIEW else '')+'/result'
        try: ok=re.search(r'exit=0\b',open(p).read())
        except OSError: ok=None
        if not ok or not os.path.exists(folder(j,m)+('/out.mp4' if j in VIDEO else '/index.html')): return 'building'
    return 'ready'
def ranked(r,s): return all(len(s.get(j,{}).get('rank',{}))==3 for j in ROUNDS[r])
def shown(s): return [r for r in ROUNDS if r in s.get('_rounds',[]) and ranked(r,s)]
def use(j,m):
    if (j,m) not in USE:
        sys.path.insert(0,R+'/tools'); from usage import usage
        USE[j,m]=usage(j,m)
    return USE[j,m]
class H(SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def js(self,o,c=200):
        b=json.dumps(o).encode(); self.send_response(c); self.send_header('Content-Type','application/json'); self.send_header('Content-Length',str(len(b))); self.end_headers(); self.wfile.write(b)
    def end_headers(self):
        self.send_header('Cache-Control','no-store'); super().end_headers()
    def translate_path(self,path):
        p=unquote(path.split('?')[0].split('#')[0]); bad=B+'/__none__'
        m=re.match(r'^/x/([0-9a-f]{12})/(.*)$',p)
        if m and m[1] in TOK:
            j,mod=TOK[m[1]]; root=os.path.realpath(folder(j,mod)); rel=m[2]
            if state(j)!='ready': return bad
            if j in VIDEO: return B+'/video.html' if rel=='index.html' else root+'/out.mp4' if rel=='out.mp4' else bad
        elif p in('/','/index.html'): return B+'/index.html'
        elif p=='/original/index.html': return B+'/video.html'
        elif (b:=re.match(r'^/before/(unslop-(?:website|deck|dashboard))/index\.html$',p)): return R+'/refs/before-'+b[1]+'.html'
        elif p=='/original/out.mp4': return R+'/refs/reference-short.mp4'
        else: return bad
        f=os.path.normpath(os.path.join(root,rel))
        if f!=root and not f.startswith(root+'/'): return bad
        q=os.path.realpath(f)
        if q!=root and not q.startswith(root+'/'): return bad
        return f+('/' if p.endswith('/') and not f.endswith('/') else '')
    def list_directory(self,path): self.send_error(404)
    def do_GET(self):
        if self.path.split('?')[0]=='/api/state':
            s=load(SC,{}); sh=shown(s)
            o={'jobs':{j:{'state':state(j),'options':[e['token'] for e in K[j]],'rank':s.get(j,{}).get('rank',{}),'note':s.get(j,{}).get('note','')} for j in JS},'rounds':ROUNDS,'shown':sh,
               'key':{j:[{'model':e['model'],'usage':use(j,e['model'])} for e in K[j]] for r in sh for j in ROUNDS[r]}}
            return self.js(o)
        super().do_GET()
    def do_POST(self):
        if self.headers.get('Origin') not in(None,'http://localhost:8850','http://127.0.0.1:8850'): return self.js({'error':'origin'},403)
        try: d=json.loads(self.rfile.read(min(int(self.headers.get('Content-Length',0)),20000)))
        except ValueError: return self.js({'error':'bad json'},400)
        with lock:
            s=load(SC,{})
            if self.path=='/api/reveal':
                r=str(d.get('round'))
                if r not in ROUNDS or not ranked(r,s): return self.js({'error':'rank every test in the round first'},403)
                s['_rounds']=sorted(set(s.get('_rounds',[]))|{r}); save(SC,s); return self.js({'ok':True})
            if self.path=='/api/score':
                j=d.get('job')
                if j not in JS or state(j)!='ready': return self.js({'error':'not ready'},400)
                if any(j in ROUNDS[r] for r in shown(s)): return self.js({'error':'scores are locked after the reveal'},403)
                rk=d.get('rank',{})
                if not(set(rk)<={'0','1','2'} and all(v in(1,2,3) for v in rk.values()) and len(set(rk.values()))==len(rk)): return self.js({'error':'bad rank'},400)
                s[j]={'rank':rk,'note':str(d.get('note',''))[:4000],'saved':time.strftime('%F %T')}; save(SC,s); return self.js({'ok':True})
        self.js({'error':'unknown'},404)
if __name__=='__main__': ThreadingHTTPServer(('127.0.0.1',8850),H).serve_forever()
