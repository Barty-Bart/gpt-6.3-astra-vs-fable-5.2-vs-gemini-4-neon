"""Recreate a video, all four at once, on its own port. Read only: it cannot change votes or reveal names."""
import os,re,sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import blind
from http.server import ThreadingHTTPServer
J='reverse-engineer'; OPT=[e['token'] for e in blind.K[J]]   # same A, B, C order as the live test
class C(blind.H):
    def translate_path(self,path):
        p=path.split('?')[0]
        if p in('/','/index.html'): return blind.B+'/compare.html'
        if p=='/original/out.mp4' or p in['/x/'+t+'/out.mp4' for t in OPT]: return super().translate_path(path)
        return blind.B+'/__none__'
    def do_GET(self):
        if self.path.split('?')[0]=='/api/state': return self.js({'jobs':{J:{'options':OPT}}})
        super().do_GET()
    def do_POST(self): self.js({'error':'read only'},403)
if __name__=='__main__': ThreadingHTTPServer(('127.0.0.1',8851),C).serve_forever()
