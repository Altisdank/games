'use strict';

// Every word the player reads. The game is in English; adding ?lang=sv to the address gives Swedish.
// Touch screens are told to tap where a desktop is told to click.
const TEXT = (() => {
  const swedish = new URLSearchParams(window.location.search).get('lang') === 'sv';
  const touch = window.matchMedia('(pointer: coarse)').matches;

  const en = {
    lang: 'en',
    tagline: 'Leap from world to world, and bring the last blooms back to life.',
    start: touch ? 'Tap to start' : 'Click or press Space to start',
    hint: touch ? 'Tap to leap to the first bloom' : 'Click or press Space to leap to the first bloom',
    hintStation: touch ? 'Tap to leap off the station' : 'Click or press Space to leap off the station',
    lost: 'Lost in space',
    burned: 'Caught by the fire',
    wisp: 'Burned by a fire wisp',
    station: 'International Space Station',
    stationSub: 'The fire waits while you are docked. Choose one upgrade for this run.',
    level: (n) => `Level ${n}`,
    keeper: {
      name: 'Grumbo Vex, keeper of the bar',
      greet: ["What do you want?", "Don't touch the counter. What do you want?", "Make it quick, I'm on my break."],
      again: ["You again. Buy something or float off.", "What now?", "Back so soon? What do you want?"],
      buy: ["Fine. Don't break it.", "Sold. No refunds.", "Take it and shut the hatch on your way out."],
    },
    keyHint: (n) => (touch ? '' : n === 2 ? 'Press 1 or 2' : 'Press 1, 2 or 3'),
    upgrades: {
      steer: ['Steering jets', touch ? 'Steer harder in flight when you hold a side.' : 'Steer harder in flight with A and D.'],
      thrust: ['Thrusters', 'Your flight can bend further, in the end far enough to turn.'],
      brake: ['Brake', touch ? 'Hold both sides in flight to stop for a moment. Fuel refills on every world.' : 'Hold S, or A and D together, in flight to stop for a moment. Fuel refills on every world.'],
      ring: ['Energy ring', 'A ring of energy bursts out by itself and blasts fire wisps near you.'],
    },
    intro1: "You're just a little astronaut, and the earth is on fire.",
    intro2: 'You have to make it to the blooms on other worlds, or you will die.',
    intro3: "Hurry, before you're on fire!",
    skip: touch ? 'Tap to skip' : 'Click or press Space to skip',
    steer: touch ? 'In flight, hold the left or right side to steer' : 'In flight, hold A or D (or the arrow keys) to steer',
    worlds: (n) => (n === 1 ? '1 world in bloom' : `${n} worlds in bloom`),
    best: (n) => `Best ${n}`,
    newBest: 'New best',
    again: touch ? 'Tap to try again' : 'Click or press Space to try again',
    againHint: touch ? '' : 'Space: from the station. E: from Earth',
    continueFrom: (n) => `Continue from station ${n}`,
    againFrom: (n) => `Try again from station ${n}`,
    stationNo: (n) => `International Space Station, station ${n}`,
    fromEarth: 'Start from Earth',
    paused: 'Paused',
    resume: touch ? 'Tap to continue' : 'Click or press Space to continue',
    soundOn: 'Sound is on. Turn sound off',
    soundOff: 'Sound is off. Turn sound on',
    stage: 'Orbit Bloom playfield',
  };

  const sv = {
    lang: 'sv',
    tagline: 'Hoppa från värld till värld och väck de sista blommorna till liv.',
    start: touch ? 'Tryck för att börja' : 'Klicka eller tryck på mellanslag för att börja',
    hint: touch ? 'Tryck för att hoppa till första blomman' : 'Klicka eller tryck på mellanslag för att hoppa till första blomman',
    hintStation: touch ? 'Tryck för att hoppa från stationen' : 'Klicka eller tryck på mellanslag för att hoppa från stationen',
    lost: 'Vilse i rymden',
    burned: 'Elden hann ikapp',
    wisp: 'Ett irrbloss brände dig',
    station: 'Internationella rymdstationen',
    stationSub: 'Elden väntar medan du är dockad. Välj en uppgradering för resten av rundan.',
    level: (n) => `Nivå ${n}`,
    keeper: {
      name: 'Grumbo Vex, som sköter baren',
      greet: ['Vad vill du?', 'Rör inte disken. Vad vill du?', 'Gör det snabbt, jag har rast.'],
      again: ['Du igen. Köp nåt eller sväva vidare.', 'Vad nu då?', 'Redan tillbaka? Vad vill du?'],
      buy: ['Visst. Ha inte sönder den.', 'Sålt. Inga returer.', 'Ta den och stäng luckan efter dig.'],
    },
    keyHint: (n) => (touch ? '' : n === 2 ? 'Tryck 1 eller 2' : 'Tryck 1, 2 eller 3'),
    upgrades: {
      steer: ['Styrdysor', touch ? 'Styr kraftigare i luften när du håller in en sida.' : 'Styr kraftigare i luften med A och D.'],
      thrust: ['Manöverraketer', 'Flygningen kan böjas mer, till slut så mycket att du kan vända.'],
      brake: ['Broms', touch ? 'Håll in båda sidorna i luften för att stanna en stund. Bränslet fylls på vid varje värld.' : 'Håll in S, eller A och D samtidigt, i luften för att stanna en stund. Bränslet fylls på vid varje värld.'],
      ring: ['Energiring', 'En energiring slår ut av sig själv och spränger irrbloss nära dig.'],
    },
    intro1: 'Du är bara en liten astronaut, och jorden brinner.',
    intro2: 'Du måste ta dig till blommorna på andra världar, annars dör du.',
    intro3: 'Skynda dig, innan du fattar eld!',
    skip: touch ? 'Tryck för att hoppa över' : 'Klicka eller tryck på mellanslag för att hoppa över',
    steer: touch ? 'I luften, håll in vänster eller höger sida för att styra' : 'I luften, håll in A eller D (eller piltangenterna) för att styra',
    worlds: (n) => (n === 1 ? '1 värld i blom' : `${n} världar i blom`),
    best: (n) => `Rekord ${n}`,
    newBest: 'Nytt rekord',
    again: touch ? 'Tryck för att försöka igen' : 'Klicka eller tryck på mellanslag för att försöka igen',
    againHint: touch ? '' : 'Mellanslag: från stationen. E: från jorden',
    continueFrom: (n) => `Fortsätt från station ${n}`,
    againFrom: (n) => `Försök igen från station ${n}`,
    stationNo: (n) => `Internationella rymdstationen, station ${n}`,
    fromEarth: 'Börja från jorden',
    paused: 'Pausat',
    resume: touch ? 'Tryck för att fortsätta' : 'Klicka eller tryck på mellanslag för att fortsätta',
    soundOn: 'Ljudet är på. Stäng av ljudet',
    soundOff: 'Ljudet är av. Sätt på ljudet',
    stage: 'Spelplan för Orbit Bloom',
  };

  return swedish ? sv : en;
})();
