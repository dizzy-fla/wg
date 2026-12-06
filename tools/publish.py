"""Publish Wuzzleburg Roleplay: stamp file versions into index.html, then commit and push.

Pushing updates both places at once: GitHub Pages serves the new page, and Render redeploys
the server from the same repo. publish.bat runs this.
"""
import glob, hashlib, os, re, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSIONED = ["static/play.css", "static/play.js", "config.js"]


def stamp():
    """Add ?v=<hash> to each file in index.html, so browsers load new code right after an update."""
    p = os.path.join(ROOT, "index.html")
    html = open(p, encoding="utf-8").read()
    for f in VERSIONED:
        v = hashlib.sha1(open(os.path.join(ROOT, f), "rb").read()).hexdigest()[:8]
        html = re.sub(r'(["\'])' + re.escape(f) + r'(\?v=[0-9a-f]*)?\1', lambda m: f'{m.group(1)}{f}?v={v}{m.group(1)}', html)
    open(p, "w", encoding="utf-8", newline="\n").write(html)


def find_git():
    g = shutil.which("git")
    if g:
        return g
    local = os.environ.get("LOCALAPPDATA", "")
    for c in sorted(glob.glob(os.path.join(local, "GitHubDesktop", "app-*", "resources", "app", "git", "cmd", "git.exe")), reverse=True) + \
            [r"C:\Program Files\Git\cmd\git.exe", r"C:\Program Files (x86)\Git\cmd\git.exe"]:
        if os.path.exists(c):
            return c
    return None


def push(message):
    git = find_git()
    if not git:
        return False, "Git wasn't found. Open GitHub Desktop, commit, and press 'Push origin'."
    run = lambda *a: subprocess.run([git, "-C", ROOT, *a], capture_output=True, text=True, encoding="utf-8", errors="ignore")
    run("add", "-A")
    if run("diff", "--cached", "--quiet").returncode == 0:
        return True, "Nothing new to publish."
    c = run("commit", "-m", message)
    if c.returncode != 0:
        return False, "Couldn't commit: " + (c.stderr or c.stdout).strip()[-300:]
    p = run("push")
    if p.returncode != 0:
        return False, "Committed, but pushing failed. Open GitHub Desktop and press 'Push origin'.\n" + (p.stderr or p.stdout).strip()[-300:]
    return True, "Published! GitHub Pages updates in about a minute, and Render redeploys the server in a few minutes."


if __name__ == "__main__":
    stamp()
    print("Stamped file versions into index.html")
    if "--no-push" not in sys.argv:
        ok, msg = push(" ".join(a for a in sys.argv[1:] if not a.startswith("--")) or "Update Wuzzleburg Roleplay")
        print(msg)
        sys.exit(0 if ok else 1)
