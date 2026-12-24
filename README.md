# Niche Warfare

A desktop and WebXR warehouse shooter with solo practice and four-player free-for-all rooms.

## Play

Run `npm ci` and `npm start` with Node.js 22 or newer. Open http://localhost:10000.
For WebXR on a headset, use an HTTPS address.

- Leave **Online** checked for multiplayer. Leave **Room** blank for PUBLIC, or enter the same code as your friends (1–8 letters or digits). Anyone with the code can join.
- Each player starts with 100 HP. Four hits earn a KO. Respawning grants a 1.8 second shield that drops when you fire. Scores last until you leave.
- Uncheck **Online** for solo practice. If the connection drops or the room is full, return to the menu and join again.
- Choose a character and fit before joining, or switch while playing. Switch between **Close-up** and **Full body** in the menu to preview the face or the whole outfit.
- **Over Tonight** has six fits: After Hours, Rooftop, Alley, Low Knit, Double Stripe and Blackout.
- **xaviersobased** has six fits: Cover tee, Halftone, Blue hood, Tied sweater, Grey sweats and Polka hoodie.
- **Lucy Bedroque** has four fits — Cross zip, Cassette, Platinum and Pearl.

| Action | VR | Desktop |
|---|---|---|
| Move | Left stick | WASD |
| Turn | Right stick (45° snaps) | Mouse |
| Shoot | Right trigger | Click |
| Third person | – | V |
| Change character | Left X | C |
| Change outfit | Left Y | F |
| Leave room | End VR session | Esc |

## Render

Use a **Node Web Service** with the repository root, build command `npm ci` and start command `npm start`.
HTTP and WebSocket connections share Render's assigned port. Use one instance. Rooms and scores live in memory and reset on restart or deploy.

## Development

Run `npm test` for local multiplayer tests.

- `server.cjs` serves the game and attaches the WebSocket server.
- `multiplayer.js` handles room membership, pose validation, shot checks and scoring.
- `src/arena.js` shares crate dimensions and arena settings with the server.
- `src/online.js` sends poses, smooths remote movement and updates the HUD.
- `src/avatar.js`, `src/looks.js` and `src/textures.js` build the characters and wardrobe.
- `src/body.js` unpacks the body and garment meshes in `src/assets/`, `src/outfit.js` dresses a character in them, `src/fabric.js` holds the cloth and skin materials, `src/hair.js` the haircuts, and `src/shapes.js` the shared sweeps.
- `src/guns.js` lists every weapon's numbers.
- `src/gun.js` and `src/main.js` handle the pistol, arena, movement and input.
- `vendor/` contains Three.js r188 (MIT).

## Credits

The body, hands and hand skin detail in `src/assets/` are derived from the [MakeHuman](http://www.makehumancommunity.org) base mesh, targets and skins by Data Collection AB, Joel Palmius and Jonas Hauquier, released under CC0. The clothes are original, cut and draped over that body.
