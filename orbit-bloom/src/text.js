'use strict';

// Every word the player reads. The game is in English; adding ?lang=sv to the address gives Swedish.
// Touch screens are told to tap where a desktop is told to click.
const TEXT = (() => {
  const swedish = new URLSearchParams(window.location.search).get('lang') === 'sv';
  const touch = window.matchMedia('(pointer: coarse)').matches;

  const en = {
    lang: 'en',
    tagline: 'The earth is dying. Leap off it into the last blooms, and stay ahead of the frost.',
    start: touch ? 'Tap to start' : 'Click or press Space to start',
    hint: touch ? 'Tap to leap to the first bloom' : 'Click or press Space to leap to the first bloom',
    lost: 'Lost in space',
    frozen: 'Caught by the frost',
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
    tagline: 'Jorden dör. Hoppa från den till de sista blommorna och håll dig före frosten.',
    start: touch ? 'Tryck för att börja' : 'Klicka eller tryck på mellanslag för att börja',
    hint: touch ? 'Tryck för att hoppa till första blomman' : 'Klicka eller tryck på mellanslag för att hoppa till första blomman',
    lost: 'Vilse i rymden',
    frozen: 'Frosten hann ikapp',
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
