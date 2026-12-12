"""Shared clock for speech, picture, packet travel and foley. Times are seconds."""
import json
from pathlib import Path
import soundfile as sf
lines=Path('script.txt').read_text().strip().splitlines()
lengths=[sf.info(f'assets/voice/{i}.wav').duration for i in range(len(lines))]
gaps=[.42,.36,.38,.39,.43,1.24,1.02,1.51]
speed=(30-.24-.93-sum(gaps))/sum(lengths)
starts=[.24]
for length,pause in zip(lengths,gaps):
    starts.append(starts[-1]+length*speed+pause)
hook,dns,edge,pick,check,read,queue,reply,close=starts
cue=dict(zip('hook dns edge pick check read queue reply close'.split(),starts))
def point(i,frac):
    return starts[i]+lengths[i]*speed*frac
cue.update(click=point(0,.115),cdn=point(1,.71),lb=point(2,.64),
           miss=point(4,.65),found=point(5,.83),
           split=queue+.02,drop=queue+1.17,fly=reply-1.55,price=point(7,.36),
           worker=point(7,.87),merge=close-.77)
cue['hops']={
    'lookup':[dns-.78,dns+.35],
    'address':[dns+1.13,dns+1.98],
    'request':[dns+2.02,cue['cdn']+.55],
    'forward':[edge+.14,cue['lb']+.04],
    'choose':[pick-.37,pick+.77],
    'cache':[check-.69,check+.44],
    'miss':[cue['miss']-.10,cue['miss']+.57],
    'database':[cue['miss']+.60,read+.76]
}
cue['logLater']=point(8,.584)
cue['feed']=[cue['drop']+.183,cue['drop']+1.364,cue['worker']-1.003]
cue['readback']=[cue['found']+.53,queue+.06]
Path('build').mkdir(exist_ok=True)
Path('build/cues.json').write_text(json.dumps(cue,indent=2))
if __name__=='__main__':print(speed,cue)
