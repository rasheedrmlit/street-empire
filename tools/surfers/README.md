# Groundswell surfers

Builds the five people in `public/surf/models`. They were made for the surfing
game and share nothing with the Street Empire characters.

- `people.py` describes each person: build, face, skin, hair and surfwear.
- `build.py` shapes the body, cuts the clothes from it, paints the textures,
  adds the skeleton and writes one `.glb` per person.

The base body, face shapes, skin photos, eyes and hair come from MakeHuman,
released under CC0 1.0, as packaged in the npm module `ara3d-data` 1.4.0.
It is only needed to rebuild:

    npm pack ara3d-data@1.4.0 && tar xf ara3d-data-1.4.0.tgz
    SURF_ASSETS=$PWD/package/assets python3 build.py ../../public/surf/models

Needs Python with numpy and Pillow. Add names to rebuild only some
people. Build at most two at a time: each takes a lot of memory.
