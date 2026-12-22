# Third-party material of the 3D style

The MIT licence of Tesla Dashboard covers its own code. The material below was made by
other people and keeps its own licence.

## 3D car models (`models/*.glb`)

The models come from [Garage for Tesla](https://github.com/diogopires21-alt/garage-for-tesla)
by Diogo Pires, who prepared them for the web (compressed with meshopt, rotated, materials
renamed or split, some meshes fixed). They are used here unchanged; Tesla Dashboard paints
them at runtime.

- `models/model3-highland.glb`: "2024 Tesla Model 3" by RBLXSupercars
  (https://sketchfab.com/3d-models/2024-tesla-model-3-fd22be415215453693d67e33aa7812d0),
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- `models/model3-classic.glb`: "Tesla M3 model" by wintrez
  (https://sketchfab.com/3d-models/tesla-m3-model-3a602469d7874d1397efa67182198705),
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modified in Garage for Tesla:
  number plate removed, front grille and fog lights recoloured.
- `models/modely-classic.glb`: "Tesla Model Y 2021" by 763468712
  (https://sketchfab.com/3d-models/tesla-model-y-2021-c0a86cac582d4b33aba0fb1b1912d970),
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modified in Garage for Tesla:
  holes in the paint filled, inward-facing panels flipped, glass made see-through, a centre
  screen added and the mesh simplified.

The outline of the open trunk in `tesla-dashboard-3d.js` follows the one of Garage for Tesla
(MIT licence, Copyright (c) 2026 Diogo Pires).

## three.js (inside `tesla-dashboard-3d.js`)

[three.js](https://threejs.org), MIT licence:

```
The MIT License

Copyright © 2010-2024 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```
