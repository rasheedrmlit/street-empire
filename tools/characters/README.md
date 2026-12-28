# Characters

Builds the people in the game: `public/models/people.bin` (17 figures, two levels of detail) and the portraits in `public/img/people`.
Nothing here ships to players.

## Source and licence

Bodies start from the MakeHuman / MPFB2 base mesh, morph targets and rig, released under CC0 1.0. The copy used came from the `anny` 0.6.2
package on PyPI (`anny/data/mpfb2`). Clothes, hair, faces, shaders and animation are original to this project. No character depicts a real person.

## Rebuild

    export MPFB2=/path/to/anny/data/mpfb2
    mkdir -p out/por
    python3 crowd.py tee hoodie suit leather tank bomber shirt cap beanie crop dress active blazer ftee cop copf swat
    npm i --no-save meshoptimizer
    node pack.cjs ../../public/models/people.bin 11000 1800 tee hoodie suit leather tank bomber shirt cap beanie crop dress active blazer ftee cop copf swat
    python3 folk.py 0 1
    python3 cast_js.py ../../public/js/ui/cast.js

`portraits.html` renders one portrait per call to `shot(key, index)`. Serve it with `/js` and `/vendor` from the game.
Poses and walk cycles are code, in `public/js/scene/poses.js`.
