import asyncio,json
from pathlib import Path
import edge_tts
async def record():
    words=[]
    voice=edge_tts.Communicate(Path('script.txt').read_text(),voice="en-US-AndrewMultilingualNeural",boundary="WordBoundary",rate="+0%")
    with open("assets/voice.mp3","wb") as mp3:
        async for part in voice.stream():
            if part['type']=='audio':
                mp3.write(part['data'])
            if part['type']=='WordBoundary':
                words.append([part['text'],part['offset']/1e7,part['duration']/1e7])
    Path('assets/words.json').write_text(json.dumps(words).replace('], ','],\n')+'\n')
asyncio.run(record())
