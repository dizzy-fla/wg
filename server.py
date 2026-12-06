"""Wuzzleburg Roleplay server: walk around Wuzzleburg with friends, talk (Google TTS voices),
emote and roleplay.

    start.bat                      -> runs it on this PC at http://127.0.0.1:5070 (for testing)
    Render (render.yaml)           -> runs it online with gunicorn, using $PORT

The same folder is also the GitHub Pages site: Pages serves index.html and static/, and the
page connects to this server for movement, chat and voices.
"""
import argparse, collections, hashlib, json, os, re, threading, time, uuid
from concurrent.futures import ThreadPoolExecutor

from flask import Flask, Response, abort, jsonify, send_from_directory
from flask_sock import Sock

ROOT = os.path.dirname(os.path.abspath(__file__))
STATIC = os.path.join(ROOT, "static")
TTS_DIR = os.path.join(ROOT, "output", "tts")
os.makedirs(TTS_DIR, exist_ok=True)

CAST = ["wubbzy", "widget", "walden", "daizy"]
ACCENT = {"wubbzy": "com", "widget": "com.au", "walden": "co.uk", "daizy": "ie"}   # Google TTS accent per character
COLORS = ["#ff6fb5", "#ff8a3d", "#f5c518", "#5cc95c", "#2fb7a6", "#3d9bff", "#7b6cff", "#b45fe0", "#e0465b", "#2b2140"]
EMOTES = {"wave", "dance", "sit", "spin", "laugh", "love", "sleep", "cheer"}
MAPS = json.load(open(os.path.join(STATIC, "map.json"), encoding="utf-8"))["maps"]
TICK_HZ = 10            # movement updates sent to each player per second
HISTORY = 60            # chat lines a new player sees when they join

app = Flask(__name__, static_folder=None)
sock = Sock(app)
pool = ThreadPoolExecutor(4)
players, lock = {}, threading.Lock()                 # id -> {"ws", "send_lock", "info"}
history = collections.deque(maxlen=HISTORY)          # recent chat, actions, joins and leaves
dirty = set()                                        # players who moved since the last tick


# ---------------------------------------------------------------- web pages and files
@app.after_request
def allow_pages(resp):
    # the GitHub Pages copy of the game is a different site: let it load voice clips from here
    resp.headers["Access-Control-Allow-Origin"] = "*"
    return resp


@app.get("/")
def index():
    return send_from_directory(ROOT, "index.html")


@app.get("/config.js")
def config_js():
    # served from here, the page talks to this same server (the GitHub Pages copy has its own config.js)
    return Response('window.WR = { server: "" };\n', mimetype="text/javascript")


@app.get("/static/<path:p>")
def static_files(p):
    if ".." in p or p.startswith("/"):
        abort(404)
    return send_from_directory(STATIC, p)


@app.get("/healthz")
def healthz():
    with lock:
        n = len(players)
    return jsonify({"ok": True, "players": n})


@app.get("/tts/<name>")
def tts_file(name):
    if not re.fullmatch(r"[0-9a-f]{20}\.mp3", name):
        abort(404)
    return send_from_directory(TTS_DIR, name, max_age=86400)


# ---------------------------------------------------------------- voices
# Google TTS spells ALL-CAPS words letter by letter ("HELLO" -> "H-E-L-L-O"), so shouted words are
# lowercased before speaking (the bubble keeps the caps). Real abbreviations stay spelled out.
KEEP_CAPS = {"HTML", "HTTP", "NASA", "ASAP", "IIRC", "IMHO", "SMH", "TBH", "IDK", "OMG", "LOL", "BRB", "AFK", "GTG"}
SHORT_WORDS = {
    "A", "I", "AM", "AN", "AND", "ARE", "AS", "AT", "BE", "BIG", "BUT", "BY", "BYE", "CAN", "DID", "DO", "DOG", "EAT",
    "FOR", "FUN", "GET", "GO", "GOT", "HAD", "HAS", "HE", "HER", "HEY", "HI", "HIM", "HIS", "HOW", "IF", "IN", "IS",
    "IT", "ITS", "LET", "ME", "MY", "NO", "NOT", "NOW", "OF", "OH", "OK", "ON", "OR", "OUT", "SAY", "SEE", "SHE",
    "SO", "THE", "TO", "TOO", "UP", "US", "WAS", "WAY", "WE", "WHO", "WHY", "WOW", "YAY", "YES", "YO", "YOU", "YUM",
    "BAD", "MAD", "SAD", "RUN", "CAT", "AHH", "UHH", "HMM", "OOH", "AWW", "EWW", "YEAH", "OOF",
}


def fix_caps(text):
    def one(m):
        w = m.group(0)
        core = w.replace("'", "")
        if core in KEEP_CAPS or (len(core) <= 3 and w not in SHORT_WORDS):
            return w
        return w.lower()
    return re.sub(r"\b[A-Z]{2,}(?:'[A-Z]+)?\b|\b[A-Z]'[A-Z]+\b", one, text)


def make_tts(char, text):
    text = fix_caps(text)
    key = hashlib.sha1(f"{char}|{text}".encode()).hexdigest()[:20] + ".mp3"
    path = os.path.join(TTS_DIR, key)
    if not os.path.exists(path):
        from gtts import gTTS
        gTTS(text, lang="en", tld=ACCENT.get(char, "com")).save(path + ".tmp")
        os.replace(path + ".tmp", path)
    return "/tts/" + key


# ---------------------------------------------------------------- messaging
def send(p, msg):
    try:
        with p["send_lock"]:
            p["ws"].send(msg)
    except Exception:
        pass


def broadcast(obj, skip=None):
    msg = json.dumps(obj)
    with lock:
        targets = [p for pid, p in players.items() if pid != skip]
    for p in targets:
        send(p, msg)


def log(entry):
    entry["ts"] = int(time.time())
    with lock:
        history.append(entry)
    return entry


def state_of(pid, info):
    return {"id": pid, **{k: info[k] for k in ("map", "x", "y", "dir", "mode")}}


def public(info):
    return {k: info[k] for k in ("id", "name", "char", "color", "bio", "map", "x", "y", "dir", "mode")}


def ticker():
    """Movement is batched: each player gets ONE message per tick with everyone else who moved."""
    while True:
        time.sleep(1 / TICK_HZ)
        with lock:
            if not dirty:
                continue
            batch = [state_of(pid, players[pid]["info"]) for pid in dirty if pid in players]
            dirty.clear()
            targets = list(players.items())
        for rid, p in targets:
            mine = [s for s in batch if s["id"] != rid]
            if mine:
                send(p, json.dumps({"t": "states", "s": mine}))


threading.Thread(target=ticker, daemon=True).start()


def clean(s, n):
    s = re.sub(r"[\x00-\x1f\x7f<>]", "", str(s or "")).strip()
    s = re.sub(r"(.)\1{3,}", r"\1\1\1", s)         # squash spam: "SSSSSSSS" -> "SSS"
    return s[:n]


def pick_color(c):
    return c if c in COLORS else COLORS[0]


def pick_map(m):
    return m if m in MAPS else "main_street"


# ---------------------------------------------------------------- the game connection
@sock.route("/ws")
def ws_handler(ws):
    pid = uuid.uuid4().hex[:8]
    me = None
    last = collections.defaultdict(float)          # rate limits per message type

    def too_soon(kind, gap):
        now = time.time()
        if now - last[kind] < gap:
            return True
        last[kind] = now
        return False

    try:
        while True:
            raw = ws.receive()
            if raw is None:
                break
            if len(raw) > 2000:
                continue
            try:
                m = json.loads(raw)
            except ValueError:
                continue
            if not isinstance(m, dict):
                continue
            t = m.get("t")

            if t == "join" and me is None:
                info = {"id": pid, "name": clean(m.get("name"), 24) or "Player",
                        "char": m.get("char") if m.get("char") in CAST else "wubbzy",
                        "color": pick_color(m.get("color")), "bio": clean(m.get("bio"), 80),
                        "map": pick_map(m.get("map")), "x": float(m.get("x") or 1000) if isinstance(m.get("x"), (int, float)) else 1000.0,
                        "y": 0.0, "dir": 1, "mode": "stand"}
                me = {"ws": ws, "send_lock": threading.Lock(), "info": info}
                with lock:
                    others = [public(p["info"]) for p in players.values()]
                    players[pid] = me
                    past = list(history)
                send(me, json.dumps({"t": "welcome", "id": pid, "players": others, "history": past}))
                broadcast({"t": "join", "p": public(info)}, skip=pid)
                broadcast({"t": "log", "e": log({"kind": "join", "name": info["name"], "color": info["color"], "map": info["map"]})})

            elif me is None:
                continue

            elif t == "state":
                i = me["info"]
                for k in ("x", "y"):
                    if isinstance(m.get(k), (int, float)):
                        i[k] = float(m[k])
                if m.get("dir") in (1, -1):
                    i["dir"] = m["dir"]
                if m.get("mode") in ("stand", "walk", "run"):
                    i["mode"] = m["mode"]
                if isinstance(m.get("map"), str) and m["map"] in MAPS:
                    i["map"] = m["map"]
                with lock:
                    dirty.add(pid)

            elif t == "say":
                text = clean(m.get("text"), 150)
                if not text or too_soon("say", 1.0):
                    continue
                i = me["info"]
                log_entry = log({"kind": "say", "name": i["name"], "color": i["color"], "map": i["map"], "text": text})

                def speak(text=text, char=i["char"], entry=log_entry):
                    try:
                        url = make_tts(char, text)
                    except Exception as e:
                        print("[tts]", e, flush=True)
                        url = None
                    broadcast({"t": "say", "id": pid, "text": text, "audio": url, "e": entry})
                pool.submit(speak)

            elif t == "act":                       # /me roleplay action: shown, not spoken
                text = clean(m.get("text"), 150)
                if not text or too_soon("say", 1.0):
                    continue
                i = me["info"]
                entry = log({"kind": "act", "name": i["name"], "color": i["color"], "map": i["map"], "text": text})
                broadcast({"t": "act", "id": pid, "text": text, "e": entry})

            elif t == "emote":
                if m.get("e") in EMOTES and not too_soon("emote", 0.4):
                    broadcast({"t": "emote", "id": pid, "e": m["e"]})

            elif t == "profile":
                if too_soon("profile", 1.5):
                    continue
                i = me["info"]
                i["color"] = pick_color(m.get("color"))
                i["bio"] = clean(m.get("bio"), 80)
                broadcast({"t": "profile", "id": pid, "color": i["color"], "bio": i["bio"]})

            elif t == "travel":                    # moved to another location (for the chat log)
                if isinstance(m.get("map"), str) and m["map"] in MAPS and not too_soon("travel", 0.5):
                    i = me["info"]
                    i["map"] = m["map"]
                    broadcast({"t": "log", "e": log({"kind": "travel", "name": i["name"], "color": i["color"], "map": i["map"]})})

            # "ping" needs no answer: it just keeps the connection (and a sleeping Render server) awake
    finally:
        with lock:
            players.pop(pid, None)
            dirty.discard(pid)
        if me:
            i = me["info"]
            broadcast({"t": "leave", "id": pid})
            broadcast({"t": "log", "e": log({"kind": "leave", "name": i["name"], "color": i["color"], "map": i["map"]})})


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=int(os.environ.get("PORT", 5070)))
    ap.add_argument("--host", default="0.0.0.0" if os.environ.get("PORT") else "127.0.0.1")
    a = ap.parse_args()
    print(f"Wuzzleburg Roleplay server on http://127.0.0.1:{a.port}", flush=True)
    app.run(host=a.host, port=a.port, threaded=True)
