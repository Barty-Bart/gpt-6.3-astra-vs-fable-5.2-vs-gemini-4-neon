import json,os,re,time
R=os.path.expanduser('~/model-showdown-2026-12-12')
MS=['gpt-6.3-astra','claude-fable-5.2','gemini-4-neon']; JS=['unslop-website','unslop-deck','unslop-dashboard','destruction-game','blender-truck','motion-graphics','backend-explainer','cables-documentary','stick-figure-short','reverse-engineer']
def res(p):
    try: m=re.search(r'exit=(\d+) seconds=(\d+)',open(p).read()); return (int(m[1]),int(m[2]))
    except Exception: return None
def cost(m,p):
    c=None
    try: lines=open(p).read().splitlines()
    except OSError: return None
    for l in lines:
        try:d=json.loads(l)
        except ValueError:continue
        if m.startswith('claude') and d.get('type')=='result': c=d.get('total_cost_usd')
        if m.startswith('gpt') and d.get('type')=='turn.completed':
            u=d['usage']; c=((u['input_tokens']-u['cached_input_tokens'])*8+u['cached_input_tokens']*.4+u['output_tokens']*40)/1e6
        if m.startswith('gemini') and d.get('event')=='result':
            u=d['result'].get('usage',{}); c=(u.get('input_tokens',0)*3+u.get('cache_read_tokens',0)*.15+u.get('output_tokens',0)*15)/1e6
    return c
out={}
for j in JS:
    out[j]={}
    for m in MS:
        L=f'{R}/logs/{j}/{m}'; a=res(L+'/result'); v=res(L+'/review/result'); rev=j in('destruction-game','blender-truck','motion-graphics','backend-explainer','cables-documentary','stick-figure-short','reverse-engineer')
        st='waiting' if not os.path.exists(L+'/started') else 'running' if not a else 'failed' if a[0] else 'reviewing' if rev and not v else 'failed' if rev and v[0] else 'done'
        if os.path.isdir(L+'/attempt-1'):
            os.makedirs(f'{R}/site/attempts/{j}',exist_ok=True); t=f'{R}/site/attempts/{j}/{m}'
            if not os.path.lexists(t): os.symlink(L+'/attempt-1',t)
        out[j][m]=dict(status=st,seconds=a and a[1],cost=cost(m,L+'/events.jsonl') if a else None,review=v and v[1],first=os.path.isdir(L+'/attempt-1'),page=os.path.exists(f'{R}/runs/{m}/{j}/index.html'),
          files=sorted(f for f in os.listdir(f'{R}/runs/{m}/{j}') if not f.startswith('.')))
tmp=R+'/site/data.tmp'; json.dump(dict(updated=time.strftime('%H:%M'),jobs=out),open(tmp,'w')); os.replace(tmp,R+'/site/data.json')
