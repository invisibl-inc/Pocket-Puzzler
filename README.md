# Pocket Puzzler

A solo first-person puzzle game for phones, played in the browser. Six levels of impossible
architecture, inspired by ideas in the work of M. C. Escher. The levels are original; none
reproduces an Escher print.

Collect every bird, then find the door. Each run goes on two leaderboards: fastest time and most points.

| Level | Idea |
| --- | --- |
| Four Floors | Walk into a coloured wall and it becomes the floor |
| The Endless Stair | Four flights that climb back to where they began |
| Day for Night | Swap figure and ground; only one is solid |
| Lattice | A cube that repeats for ever in all directions |
| Vantage Point | Wreckage that is a bridge from exactly one place |
| The Whole Print | All of the above |

## Controls (touch only)

- Left thumb, anywhere on the left: walk. Push further to run.
- Right thumb, anywhere on the right: look.
- Jump and Swap: tap, and keep dragging to look.
- Hint: circles the nearest bird, or the open door.

Portrait and landscape both work.

## Points

Birds pay 500, rising by 500 for each one taken within 12 seconds of the last, up to 2,500.
Hidden pale birds pay 1,500. Finishing before twice par pays 25 a second. A fall costs 200, a hint 250.

## Run it

    npm start        # http://localhost:8080, Node 20 or later, nothing to install
    npm test

`PORT` sets the port. `DATA_DIR` (default `data/`) holds `scores.json`; put it on a disk that lasts.
The rate limit counts by socket address. Behind a proxy, set `CLIENT_IP_HEADER` to a header the proxy always
overwrites; never use one that visitors can set themselves.

## Put it online with Render

[Deploy to Render](https://render.com/deploy?repo=https://github.com/invisibl-inc/Pocket-Puzzler) reads `render.yaml`
from `main` and sets up one always-on service with a 1 GB disk for scores. It needs a paid instance: free ones cannot
have a disk, so the leaderboard would be wiped at every restart. Run only one instance, because scores live in one file.

To remove a name from the board, open the service's Shell, edit `/var/data/scores.json`, then restart the service at once.

## How it fits together

- `public/js/core.js`: the simulation. Fixed 60 Hz steps and no DOM, so it runs the same in the browser and in Node.
- `public/js/levels.js`: the levels, as boxes.
- `public/js/render.js`: Three.js and the engraving shader.
- `public/js/main.js`: touch input, screens, frame loop.
- `public/js/boards.js`: leaderboards. Uses `server.js` if present, a Claude artifact's database if published there, else this browser.
- `server.js`: serves the game and the leaderboard. It replays each run's recorded inputs and stores the time and
  points it gets itself, so a made-up score is refused. A bot that plays well would still be accepted.
- `test/`: bots that finish every level and reach every hidden bird through the real physics.

Changing physics or a level changes what old recordings do, but stored scores stay. Clear `scores.json` if a level gets easier.

Three.js r170 is included under its MIT licence (`public/vendor/three.LICENSE.txt`).
