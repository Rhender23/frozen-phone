# Frozen Phone

A low-poly, pixel-crisp 3D real-time strategy game for iPhone Safari and desktop browsers, in one self-contained HTML file. It works offline and has no dependencies: vanilla JavaScript, raw WebGL 2, Canvas 2D and Web Audio, with every model, icon and sound generated in code.

## Play

**[Play it in your browser](https://rhender23.github.io/frozen-phone/)**, or download `FrozenPhone.html` and open it. Lead Humans, Orcs, Undead or Elves against one or three computer rivals.

- **Touch:** tap to select or send units, drag to pan, pinch to zoom, twist to turn, hold and drag to box-select. Hold a button, or tap ? first, to read what it does.
- **Mouse and keys:** left click selects, right click orders, WASD pans, Q and E turn, the wheel zooms, B builds, T attacks, Space finds your hero.

## Versions

The title screen shows the version. Every version is kept in `versions/`, stays playable on the [versions page](https://rhender23.github.io/frozen-phone/versions/), and is described in [CHANGELOG.md](CHANGELOG.md).

To release a new one: raise `VERSION` in `src/1data.js`, run the build, add it to `CHANGELOG.md` and `versions/index.html`, then commit. The build refuses to change a version that is already committed.

## Build and test

The source parts are in `src/`.

```sh
./src/build.sh      # joins the parts into FrozenPhone.html
node src/test.js    # rule tests, no browser needed
```
