// Who made the recorded sounds, for the credits panel. All CC0 (no credit required), but for the instruments in the music of the ending. Proof per file: assets/audio/README.md.
// `what` follows the chosen language: read it when the panel is drawn.
import { tr } from './i18n.js';
const by = (name, sv, en, url = '', licence = 'CC0 1.0') => ({ name, get what() { return tr(sv, en); }, licence, url });
export const SOUND_CREDITS = [
  by('rubberduck', 'varelser, lera, slem, sten, metall, trä och våta steg', 'creatures, mud, slime, rock, metal, wood and wet steps', 'https://opengameart.org/content/80-cc0-creature-sfx'),
  by('Kenney', 'steg på sten och knarr', 'steps on stone, and creaks', 'https://kenney.nl/assets/impact-sounds'),
  by('Ben Burnes', 'andning, tungklick, stön, cello och såg', 'breathing, tongue clicks, a moan, cello and saw'),
  by('garsipal', 'grottans luft, vind och droppar', 'the air of the cave, wind and drips'),
  by('Karoryfer Samples', 'ben som skramlar', 'rattling bones'),
  by('Frank Wen, FluidR3', 'instrumenten i slutmusiken', 'the instruments in the ending music', 'https://musescore.org', 'MIT'),
];
