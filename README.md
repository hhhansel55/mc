# 3D Minecraft Web Edition (WebGL & Three.js)

A fully responsive, browser-playable 3D Minecraft clone built using **pure JavaScript** and **Three.js (WebGL)**. 

## Features

- **Procedural Infinite Terrain**: Randomly generates landscapes with grass, dirt, stone, and trees based on sine wave algorithms.
- **Physics Engine & Collisions**: Features a custom Axis-Aligned Bounding Box (AABB) physics system supporting smooth movement, gravity, jumping, and solid block collision.
- **Raycast Block Interaction**:
  - **Left-Click** to mine/break blocks.
  - **Right-Click** to place blocks in the world.
- **Dynamic Face Culling**: Optimized WebGL rendering by hiding interior blocks to guarantee high FPS performance.
- **HUD & Hotbar System**: Select block types (Grass, Dirt, Stone, Wood, Leaves) via keys `1` to `5`.
- **E - Inventory Screen**: Open a complete catalog overlay of elements to swap active building materials (includes Glass, Water, Brick, Sand, Gold).
- **Responsive Web Design**: Fits any browser view size dynamically with soft atmospheric fog and shadow effects.

## How to Play

1. Open `index.html` in a web browser.
2. Click **START PLAYING** to capture your cursor (Pointer Lock API).
3. Use **W, A, S, D** to walk and **Spacebar** to jump.
4. Aim with your mouse:
   - **Left-Click** to break a block.
   - **Right-Click** to place the selected block.
5. Use keys **1 - 5** to swap active blocks on the hotbar.
6. Press **E** to view the full inventory selection.
7. Press **R** to respawn if you get stuck or fall.
8. Press **Esc** to return to the pause menu.

## Technologies Used

- [Three.js (r128)](https://threejs.org/) for WebGL render engine
- HTML5 Pointer Lock API
- CSS3 responsive styling and overlay system
- Native standard browser Javascript
