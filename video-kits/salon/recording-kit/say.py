import re,json,asyncio,edge_tts,subprocess,os,sys
sys.stdout.reconfigure(encoding="utf8")
V=sys.argv[1]; src=open(sys.argv[2],encoding="utf8").read()
T=[(a or c, b or d) for a,b,c,d in re.findall(r'(?:await beat\("(\w+)",\w+,\w+,"([^"]+)")|(?:await slide\("(\w+)","[^"]+",C\.\w+,"([^"]+)")',src)]
os.makedirs("voice",exist_ok=True)
def spoken(t):
    for a,b in [("Vividha","Vividhaa"),("AccelSMB","Accel S M B"),("QR","Q R"),("Mehendi","Mehendee"),("mehendi","mehendee"),("Moumita","Mou-mitaa"),("Debjani","Debjaani"),("Ishita","Ishitaa"),("GST","G S T")]: t=t.replace(a,b)
    return t
async def one(sem,i,t):
    if os.path.exists(f'voice/{i}.mp3') and os.path.getsize(f'voice/{i}.mp3')>5000: return
    async with sem:
        for k in range(5):
            try: await edge_tts.Communicate(spoken(t),V,proxy=os.environ.get("HTTPS_PROXY"),rate=os.environ.get("RATE","-4%")).save(f"voice/{i}.mp3"); return
            except Exception as e:
                if k==4: raise
                await asyncio.sleep(2+2*k)
async def main():
    sem=asyncio.Semaphore(3); await asyncio.gather(*[one(sem,i,t) for i,t in T])
asyncio.run(main())
D={t:float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f"voice/{i}.mp3"],capture_output=True,text=True).stdout) for i,t in T}
json.dump(D,open("dur.json","w",encoding="utf8"),ensure_ascii=False); json.dump(T,open("texts.json","w",encoding="utf8"),ensure_ascii=False)
print(len(T),"beats",round(sum(D.values())/60,1),"min")
