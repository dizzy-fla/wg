# Wuzzleburg Roleplay

Hang out in Wuzzleburg with friends: walk around, talk (with character voices), emote and roleplay.

This one folder is both the website (GitHub Pages) and the game server (Render).

## Putting it online (one time)

1. **GitHub Pages:** in the repo on github.com, go to **Settings > Pages**, choose **Deploy from a branch**,
   pick `main` and `/ (root)`, and save.
2. **Render:** sign in at https://render.com with GitHub, then choose **New > Blueprint**, pick this repo,
   and press **Apply**. It reads `render.yaml` and creates a free web service called `wuzzleburg-roleplay`.
3. When it's live, Render shows its address, e.g. `https://wuzzleburg-roleplay.onrender.com`.
   If yours is different, put it in `config.js` and run **publish.bat**.

Players open your GitHub Pages site (or the Render address directly) and press Play.

The free Render server goes to sleep after 15 minutes with nobody playing. The next visitor wakes it up;
the join screen says "Waking up the server" and connects by itself, which can take up to a minute.

## Changing the game

* Edit the files, test with **start.bat** (opens http://127.0.0.1:5070 on this PC).
* Double-click **publish.bat**. It stamps new file versions (so browsers load the new code right away),
  commits and pushes. GitHub Pages updates in about a minute and Render redeploys the server by itself.

## Where things are

* `static/map.json`: locations, which map edge leads where, and the doors (x position, where you arrive).
* `static/play.js`, `static/play.css`, `index.html`: the game page.
* `server.py`: the server (chat, voices, emotes, profiles). `render.yaml`: how Render runs it.
* In game: `/me <action>`, `/wave /dance /cheer /laugh /love /spin /sleep /sit`, `/help`.
