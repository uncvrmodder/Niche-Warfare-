# Niche Warfare

A WebXR shooter prototype: one player character, one pistol, stick movement.

| | VR | Desktop |
|---|---|---|
| Move | Left stick | WASD |
| Turn | Right stick (45° snaps) | Mouse |
| Shoot | Right trigger | Click |
| Third person | – | V |

## Run it

There is no build step. Serve the folder and open it:

    python3 -m http.server 8000

VR needs `https://` (or `localhost`), so put the folder on any static host to play on a headset.

## Code

- `src/avatar.js` – the character model and how it follows the head and hands
- `src/gun.js` – the pistol and laser sight mount
- `src/textures.js` – clothing, face, hair and arena textures, painted in code
- `src/main.js` – arena, movement, shooting, VR and desktop input
- `vendor/` – Three.js r188 (MIT)
