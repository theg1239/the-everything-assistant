# 0013 The campus drawings

## Decided

- Buildings are drawn from photos (`components/buildings.tsx`). All stand on y = 300 at the same scale, with light from the upper left and one fixed angle for depth.
- Colours belong to one muted family around the app's violet. No gradients. Tints say which building it is.
- Each lit window is its own shape, in the order the lights come on, so they can turn on and off.
- The stepped tower (`components/campus-tower.tsx`) is measured from its centre line. One unit is about a quarter of a photo pixel, and eye level is the ground.
- Icons (`components/icons.tsx`) sit on a 24 unit grid in the same thin line. `lit` is the faint filled part, like a window with its light on.
- The leave drawing shows real times. Both ends are campus time and are read as UTC so the hours stay. Nights run from six to six.
- `SyncBuilding` has a window for each record. It is lit when the record is here.
- One night scene stands behind sign in and its checks.
- Everything is sized in rem, and large screens get a slightly larger root size.
- The moon is left out where the drawing is short.
