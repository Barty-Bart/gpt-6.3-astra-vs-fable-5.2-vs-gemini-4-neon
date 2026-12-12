"""Whole-test tokens, cost and working time per model, read from the run logs.
Each CLI reports running totals for a session, so the newest total covers build, review and any resumed part.
cost: Claude Code's own figure; Codex and Antigravity at API list price (per 1M: Astra 8 / 0.40 cached / 40, Neon 3 / 0.15 cached / 15)."""
import glob,json,os,re
R=os.path.expanduser('~/model-showdown-2026-12-12')
PRICE={'gpt-6.3-astra':(8,.4,40),'gemini-4-neon':(3,.15,15)}
def totals(m,f):
    r=None
    for l in open(f,errors='ignore'):
        try: d=json.loads(l)
        except ValueError: continue
        if m.startswith('gpt') and d.get('type')=='turn.completed':
            u=d['usage']; r=[u['input_tokens']-u['cached_input_tokens'],u['cached_input_tokens'],u['output_tokens'],None]
        elif m.startswith('claude') and d.get('type')=='result':
            v=(d.get('modelUsage') or {}).values(); g=lambda k:sum(x.get(k) or 0 for x in v)
            r=[g('inputTokens')+g('cacheCreationInputTokens'),g('cacheReadInputTokens'),g('outputTokens'),d.get('total_cost_usd')]
        elif m.startswith('gemini') and d.get('event')=='result':
            u=d['result'].get('usage') or {}; r=[u.get('input_tokens',0),u.get('cache_read_tokens',0),u.get('output_tokens',0),None]
    if r and r[3] is None: p=PRICE[m]; r[3]=(r[0]*p[0]+r[1]*p[1]+r[2]*p[2])/1e6
    return r
def usage(j,m):
    L=f'{R}/logs/{j}/{m}'; fs=[f for f in glob.glob(L+'/**/events.jsonl',recursive=True) if '/attempt-1/' not in f]
    fs.sort(key=os.path.getmtime); best=None; sec=0; parts=[]
    for f in fs:
        t=totals(m,f); s=os.stat(f); n=s.st_mtime-s.st_birthtime; sec+=n; parts.append((f[len(L)+1:],round(n),t))
        if t and (best is None or t[2]>=best[2]): best=t
    if not best: return None
    return dict(new=best[0],cached=best[1],output=best[2],cost=round(best[3],2),seconds=round(sec),parts=parts)
