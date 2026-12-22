import asyncio, json, os, subprocess, sys
import edge_tts

VOICE = {
    "N": "en-US-JennyNeural",
    "CALLER": "en-GB-HollieNeural",
    "STAFF": "en-GB-OliverNeural",
    "RUTH": "en-GB-HollieNeural",
    "PRIYA": "en-IN-NeerjaNeural",
    "TOM": "en-US-GuyNeural",
    "TUTOR": "en-GB-OliverNeural",
    "LECTURER": "en-GB-OliverNeural",
}
OUT = "/tmp/ielts/public/audio/listening"
os.makedirs(OUT, exist_ok=True)
subprocess.run(["ffmpeg","-y","-loglevel","error","-f","lavfi","-i","anullsrc=r=24000:cl=mono","-t","5","/tmp/clips/silence5.mp3"],check=True)
subprocess.run(["ffmpeg","-y","-loglevel","error","-f","lavfi","-i","anullsrc=r=24000:cl=mono","-t","0.45","/tmp/clips/silence05.mp3"],check=True)
parts = json.load(open("/tmp/scripts.json"))
sem = asyncio.Semaphore(6)

async def clip(text, voice, path):
    async with sem:
        for attempt in range(3):
            try:
                await edge_tts.Communicate(text, voice).save(path)
                return
            except Exception as e:
                if attempt == 2: raise
                await asyncio.sleep(1.5)

async def main():
    jobs = []
    PREFIX = {"academic-1": "", "academic-2": "e2-"}
    for p in parts:
        d = f"/tmp/clips/{p['exam']}-p{p['part']}"
        os.makedirs(d, exist_ok=True)
        for i, line in enumerate(p["lines"]):
            v = VOICE.get(line["speaker"], "en-GB-OliverNeural")
            jobs.append(clip(line["text"], v, f"{d}/{i:03d}.mp3"))
    await asyncio.gather(*jobs)
    PREFIX = {"academic-1": "", "academic-2": "e2-"}
    for p in parts:
        d = f"/tmp/clips/{p['exam']}-p{p['part']}"
        files = sorted(os.listdir(d))
        listfile = f"{d}/list.txt"
        with open(listfile, "w") as f:
            for i, name in enumerate(files):
                f.write(f"file '{d}/{name}'\n")
                # reading time after the narrator's "look at questions" line
                if i == 0:
                    f.write("file '/tmp/clips/silence5.mp3'\n")
                elif i < len(files) - 1:
                    f.write("file '/tmp/clips/silence05.mp3'\n")
        target = f"{OUT}/{PREFIX.get(p['exam'], '')}part{p['part']}.mp3"
        subprocess.run(["ffmpeg","-y","-loglevel","error","-f","concat","-safe","0","-i",listfile,
                        "-ar","24000","-ac","1","-b:a","48k",target], check=True)
        print("built", target, round(os.path.getsize(target)/1e6,2), "MB")

asyncio.run(main())
