"""Final result straight away, on its own port. Read only: reveals nothing on the live test and cannot change votes."""
import os,sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import blind
from http.server import ThreadingHTTPServer
OLD="get().then(s=>{S=s;draw()});"
class F(blind.H):
    def do_GET(self):
        p=self.path.split('?')[0]
        if p in('/','/index.html'):
            h=open(blind.B+'/index.html').read(); assert h.count(OLD)==1
            b=h.replace(OLD,"get().then(s=>{S=s;mode='final';draw()});").replace('<title>Blind test</title>','<title>Final result</title>').encode()
            self.send_response(200); self.send_header('Content-Type','text/html; charset=utf-8'); self.send_header('Content-Length',str(len(b))); self.end_headers(); self.wfile.write(b); return
        if p=='/api/state':
            s=blind.load(blind.SC,{})
            return self.js({'jobs':{j:{'state':blind.state(j),'options':[e['token'] for e in blind.K[j]],'rank':s.get(j,{}).get('rank',{}),'note':s.get(j,{}).get('note','')} for j in blind.JS},
              'rounds':blind.ROUNDS,'shown':list(blind.ROUNDS),'key':{j:[{'model':e['model'],'usage':blind.use(j,e['model'])} for e in blind.K[j]] for j in blind.JS}})
        super().do_GET()
    def do_POST(self): self.js({'error':'read only'},403)
if __name__=='__main__': ThreadingHTTPServer(('127.0.0.1',8852),F).serve_forever()
