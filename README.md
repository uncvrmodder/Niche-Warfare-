# Niche Warfare

A first-person shooter for the browser: Depot 9, an underground freight depot, played against bots or online with friends, in VR, on a computer or on a phone.

## Play

Run `npm ci` and `npm start` with Node.js 22 or newer. Open http://localhost:10000.
For WebXR on a headset, use an HTTPS address.

- **Solo:** pick one to five opponents and Easy, Normal or Hard.
- **With friends:** press **New private room**, then **Copy invite link** and send it. Friends who open the link land in the same room. Four people fit in a room, and whoever opens it chooses how many bots fill in. Leave the code blank for the PUBLIC room. Anyone with the code can join.
- First to 20 kills or the most after 8 minutes wins, then the next round starts by itself. Everyone has 100 health, which comes back after five seconds without a hit. A new life starts with a short shield that drops when you fire.
- Each character carries their own gun. Change character from the pause menu, also mid-match.

| Action | VR | Desktop | Phone |
|---|---|---|---|
| Move | Left stick, click it to sprint | WASD, Shift sprints | Left thumb, push far to sprint |
| Look and turn | Your head, right stick turns | Mouse | Drag on the right side |
| Shoot | Right trigger | Left click | Fire |
| Aim | Your hand | Right click | Aim |
| Steady a long gun | Left grip near the barrel | | |
| Reload | B, or point the gun down | R | Load |
| Jump, crouch | A, or really crouch | Space, Ctrl | Jump |
| Scores | Hold left X | Hold Tab | In the menu |
| Menu | Left Y | Esc or P | Top left button |
| Third person | | V | |
| Random character, in the menu | | R | Random button |

## Characters

| Character | Gun | Fits |
|---|---|---|
| Nettspend | Goldie, pistol | Early life crisis, Grain leather, Black fur |
| xaviersobased | Pump 12, shotgun | Moth tee, Green curls, Lime jersey, Navy zip, Cover tee, Halftone, Blue hood |
| Vesper | Stitch, machine pistol | Night shift, Sundial, Oxblood |
| Lucy Bedroque | Big Wheel, revolver | Backstage braid, Burgundy metal, Tour hoodie, Studio stone, Cross zip, Cassette, Pearl |
| Over Tonight | Nightshift, smg | Front Row, After Hours, Skate Ramp, Rooftop, Alley |
| Bunii | Hopper, pdw | Backyard, Red curtain, Flannel, White waffle |
| Fakemink | Two Bit, double barrel | Wave knit, Night service, Green parka, Red fur, Blue jumper, Silk roses, Red shell |
| Bleood | Redwood, rifle | Silver sleeves, Blackout tee, Work shirt |
| Che | Deadweight, heavy pistol | Open bomber, Washed green, Black stage, Purple cowboy, Silver velvet |
| OsamaSon | Drumline, carbine | Leather puffer, Rose puffer, Patch parka |
| Cuffem | Headliner, rifle | Night crew, Moonset hoodie, Crochet shirt, Leaf camo |
| Jshock | Loudmouth, lever rifle | Race day, Hawk shirt, Blue polo, Island shirt |
| Jaydes | Heartthrob, machine pistol | Miami red, Fur coat, Patched tweed, Red scarf |
| Sematary | Night Owl, bolt rifle | White thread, Boiler night, Brown cord, Late graves |
| Phreshboyswag | Afterparty, drum smg | Plum velvet, Leopard tie, Cream leather, Interview fur |

Each one is an entry in `src/looks.js`. Taking an entry out removes that character from the game. Prints, badges and pendants are drawn in code for this game.

## Render

Use a **Node Web Service** with the repository root, build command `npm ci` and start command `npm start`.
HTTP and WebSocket connections share Render's assigned port. Use one instance. Rooms and scores live in memory and reset on restart or deploy.

## Development

Run `npm test` for the map, match and room tests.

The match
- `src/match.js` runs a match: health, hits, kills, respawns, scores. The server runs it for online rooms and the browser runs the same code for solo play.
- `multiplayer.js` handles rooms, and `server.cjs` serves the game and the WebSocket. The server decides every hit, looking back at where people were on the shooter's screen.
- `src/bots.js` plays the bots, `src/nav.js` holds their routes, and `src/weapons.js` turns the numbers in `src/guns.js` into shots.

The map
- `src/arena.js` is the plan of the depot: walls, cover, lamps, spawns and routes. `src/physics.js` handles walking and bullets.
- `src/geometry.js` turns the plan into shapes, `src/world.js` draws them with the baked light and the mirror, and `src/decals.js` places signs and graffiti.

What you see and hear
- `src/main.js` ties everything together: movement, VR, aiming, recoil and the screens. `src/reload.js` moves the free hand and the gun parts during a reload. `src/ui.js` draws every menu and the match display, and `src/stage.js` lights the character on the front screen and takes everyone's portrait. `src/net.js` joins a match.
- `src/people.js` moves other players and hands the fallen to `src/ragdoll.js`. `src/light.js` makes simple copies of characters for far away and for headsets.
- `src/vfx.js` draws flashes, tracers, sparks, dust, shells and bullet holes. `src/sfx.js` plays the sounds with distance, walls and room echo.
- `src/avatar.js`, `src/looks.js` and `src/textures.js` build the characters and wardrobe. `src/body.js` unpacks the body and garment meshes in `src/assets/`, `src/outfit.js` dresses a character in them, `src/fabric.js` holds the cloth and skin materials, and `src/shapes.js` the shared sweeps.
- `src/hair.js` grows the hair.
- `src/guns.js` lists every weapon's numbers, `src/gun.js` holds the design of each gun, and `src/gunkit.js` is the workshop they are built in: metal, wood and plastic that wear at the edges, a shape cutter, screws, engraving and ejection ports with a bolt behind them. The guns are our own designs with our own markings.
- `src/hands.js` poses the hands. Every gun has its own grip, trigger finger and support hand, fitted to the gun's shape and packed in `src/assets/hands.js`.

After changing the map in `src/arena.js`, bake again:

1. `node tools/bake-nav.mjs` for the bots' routes.
2. `node --import ./tools/three.mjs tools/bake-light.mjs <folder>`, then `python3 tools/bake-light.py <folder>` for the light (several minutes; needs numpy, numba and pillow).

`tools/bake-textures.py`, `tools/bake-decals.mjs` and `tools/bake-sounds.py` make the surfaces, signs and sounds in `src/media/`. The game itself needs none of these tools.

`vendor/` contains Three.js r188 (MIT).

## Credits

The body, hands and hand skin detail in `src/assets/` are derived from the [MakeHuman](http://www.makehumancommunity.org) base mesh, targets and skins by Data Collection AB, Joel Palmius and Jonas Hauquier, released under CC0. The clothes are original, cut and draped over that body.

The depot's surfaces, signs, light and all sounds were made in code for this game, with no recordings or stock pictures. Lettering is [Big Shoulders Stencil](https://github.com/xotypeco/big_shoulders), [Saira](https://github.com/Omnibus-Type/Saira) and, on the signs, [Barlow Condensed](https://github.com/jpt/barlow), all under the SIL Open Font License 1.1.
