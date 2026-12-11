// Shared render scale for the Phaser layer.
//
// LDtk authors at a 16px grid and all sprite art is drawn at that same native
// resolution; the game renders everything at 2× (32px tiles), which is what the
// physics tuning in PlayerController/Enemy assumes.
//
// This lives in its own module so both MapScene and the actors can read it
// without importing each other.
export const SCALE = 2;
