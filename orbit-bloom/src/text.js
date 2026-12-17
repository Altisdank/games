'use strict';

// Every word the player reads. The game is in English; adding ?lang=sv to the address gives Swedish.
// Touch screens are told to tap where a desktop is told to click.
const TEXT = (() => {
  const swedish = new URLSearchParams(window.location.search).get('lang') === 'sv';
  const touch = window.matchMedia('(pointer: coarse)').matches;

  const en = {
    lang: 'en',
    tagline: 'The earth is on fire. Leap off it into the last blooms, and stay ahead of the flames.',
    start: touch ? 'Tap to start' : 'Click or press Space to start',
    hint: touch ? 'Tap to leap to the first bloom' : 'Click or press Space to leap to the first bloom',
    lost: 'Lost in space',
    burned: 'Caught by the fire',
    intro1: "You're just a seedling, and the earth is on fire.",
    intro2: 'You have to make it to the blooms on other worlds, or you will die.',
    intro3: "Hurry, before you're on fire!",
    skip: touch ? 'Tap to skip' : 'Click or press Space to skip',
    steer: touch ? 'In flight, hold the left or right side to steer' : 'In flight, hold A or D (or the arrow keys) to steer',
    worlds: (n) => (n === 1 ? '1 world in bloom' : `${n} worlds in bloom`),
    best: (n) => `Best ${n}`,
    newBest: 'New best',
    again: touch ? 'Tap to try again' : 'Click or press Space to try again',
    paused: 'Paused',
    resume: touch ? 'Tap to continue' : 'Click or press Space to continue',
    soundOn: 'Sound is on. Turn sound off',
    soundOff: 'Sound is off. Turn sound on',
    stage: 'Orbit Bloom playfield',
  };

  const sv = {
    lang: 'sv',
    tagline: 'Jorden brinner. Hoppa från den till de sista blommorna och håll dig före lågorna.',
    start: touch ? 'Tryck för att börja' : 'Klicka eller tryck på mellanslag för att börja',
    hint: touch ? 'Tryck för att hoppa till första blomman' : 'Klicka eller tryck på mellanslag för att hoppa till första blomman',
    lost: 'Vilse i rymden',
    burned: 'Elden hann ikapp',
    intro1: 'Du är bara ett frö, och jorden brinner.',
    intro2: 'Du måste ta dig till blommorna på andra världar, annars dör du.',
    intro3: 'Skynda dig, innan du fattar eld!',
    skip: touch ? 'Tryck för att hoppa över' : 'Klicka eller tryck på mellanslag för att hoppa över',
    steer: touch ? 'I luften, håll in vänster eller höger sida för att styra' : 'I luften, håll in A eller D (eller piltangenterna) för att styra',
    worlds: (n) => (n === 1 ? '1 värld i blom' : `${n} världar i blom`),
    best: (n) => `Rekord ${n}`,
    newBest: 'Nytt rekord',
    again: touch ? 'Tryck för att försöka igen' : 'Klicka eller tryck på mellanslag för att försöka igen',
    paused: 'Pausat',
    resume: touch ? 'Tryck för att fortsätta' : 'Klicka eller tryck på mellanslag för att fortsätta',
    soundOn: 'Ljudet är på. Stäng av ljudet',
    soundOff: 'Ljudet är av. Sätt på ljudet',
    stage: 'Spelplan för Orbit Bloom',
  };

  return swedish ? sv : en;
})();
