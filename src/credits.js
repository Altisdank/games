// Everyone whose work is in the game. The Credits panel is built from this list and nothing else.
// what: [Swedish, English], or a text
import { SOUND_CREDITS } from './soundCredits.js';
export const CREDITS = [
  { name: 'three.js', by: 'Three.js Authors', what: ['3D-grafik', '3D graphics'], licence: 'MIT' },
  { name: 'PeerJS', by: 'Michelle Bu, Eric Zhang', what: ['spela med vänner', 'playing with friends'], licence: 'MIT' },
  ...SOUND_CREDITS,
];
