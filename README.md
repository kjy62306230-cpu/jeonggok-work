# JEONGGOK — Interactive 3D Work

AI로 만드는 3D 인터랙티브 웹사이트 포트폴리오.
Three.js × Higgsfield × Blender, designed & built by **JEONGGOK**.

| # | Project | Concept | Live |
|---|---|---|---|
| 01 | [HAEWOL](./haewol) | 바다 위의 달 — oceanfront residence | jeonggok.com/work/haewol |

## HAEWOL — how it's built
- **Hero** — the photo, a giant word, then the tower cut out on top, so the word sits *behind* the building. Mirrored word on the water (scaleY(-1), blur, 32%).
- **Journey** — five Higgsfield clips chained end-frame → start-frame, scrubbed by scroll on a canvas. Each scene: 70% travel, 30% hold with its title.
- **Residences** — tower modelled in Blender with Python (`haewol/blender/tower.py`, one object per floor), exported to GLB and lit live in Three.js. Mouse Y picks a floor, click to zoom.

## Run
```bash
npm install
npm run build      # → dist/work/<project>/
npm run dev -w haewol
```

All brands here are fictional concepts. Data shown on the sites is illustrative.

© JEONGGOK. All rights reserved. Code is public to view, not licensed for reuse.
