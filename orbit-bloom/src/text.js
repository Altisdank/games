'use strict';

// Every word the player reads. The game is in English; adding ?lang=sv to the address gives Swedish.
// Touch screens are told to tap where a desktop is told to click.
const TEXT = (() => {
  const swedish = new URLSearchParams(window.location.search).get('lang') === 'sv';
  const touch = window.matchMedia('(pointer: coarse)').matches;

  const en = {
    lang: 'en',
    tagline: 'Hop from world to world and bring each one into bloom. Stay ahead of the frost.',
    start: touch ? 'Tap to start' : 'Click or press Space to start',
    hint: touch ? 'Tap to let go' : 'Click or press Space to let go',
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
    tagline: 'Hoppa från värld till värld och få var och en att blomma. Håll dig före frosten.',
    start: touch ? 'Tryck för att börja' : 'Klicka eller tryck på mellanslag för att börja',
    hint: touch ? 'Tryck för att släppa taget' : 'Klicka eller tryck på mellanslag för att släppa taget',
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
