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

## Put it online free with Cloudflare

`wrangler.jsonc` describes a Cloudflare Worker that serves the game and keeps scores in a SQLite-backed Durable Object.
Both are on the Workers Free plan.

- From the dashboard: Workers & Pages, create an application, import this repository. Leave the build command empty and
  the deploy command as `npx wrangler deploy`. Every push to `main` then redeploys.
- Or from a computer: `npm install`, `npx wrangler login`, `npm run deploy`.

`npm run dev:worker` runs it locally, `npm run test:worker` tests it.

To remove a name, open the Durable Object's data in the dashboard and run
`DELETE FROM runs WHERE player IN (SELECT id FROM players WHERE name = '...')`. The board catches up the next time the
object restarts, usually within a minute of nobody playing.

## How it fits together

- `public/js/core.js`: the simulation. Fixed 60 Hz steps and no DOM, so it runs the same in the browser and in Node.
- `public/js/levels.js`: the levels, as boxes.
- `public/js/render.js`: Three.js and the engraving shader.
- `public/js/main.js`: touch input, screens, frame loop.
- `public/js/boards.js`: leaderboards. Uses `server.js` if present, a Claude artifact's database if published there, else this browser.
- `server.js`: serves the game and the leaderboard. It replays each run's recorded inputs and stores the time and
  points it gets itself, so a made-up score is refused. A bot that plays well would still be accepted.
- `worker/index.js`: the same leaderboard for Cloudflare. It replays runs in short slices, each its own request, to stay
  inside the free plan's processing limits.
- `lib/scores.js`: rules shared by both servers.
- `lib/names.js`: the player name filter. Add words to its lists; names already on the board that match show as Anonymous.
- `test/`: bots that finish every level and reach every hidden bird through the real physics.

Changing physics or a level changes what old recordings do, but stored scores stay. Clear `scores.json` if a level gets easier.

Three.js r170 is included under its MIT licence (`public/vendor/three.LICENSE.txt`).
