// Theme: Zoo. Only names, pictures, colors and sounds live here. The rules are in js/engine.js.
(function () {
  const theme = {
    id: 'zoo', name: 'Zoo', emoji: '🦁', tagline: 'Visit the animals!',
    colors: { bg: '#dff3d2', panel: '#fffdf4', ink: '#2c3a1f', accent: '#e8892b', line: '#8ab86a' },
    pairColors: ['#5ab4e5', '#4ecdc4', '#f2a33a', '#a98467', '#7bc86c', '#c77dd6', '#ef6f6c', '#e8c547'],
    tokens: [
      { emoji: '🦁', name: 'Lion' }, { emoji: '🐘', name: 'Elephant' }, { emoji: '🦒', name: 'Giraffe' },
      { emoji: '🐧', name: 'Penguin' }, { emoji: '🐼', name: 'Panda' }, { emoji: '🦊', name: 'Fox' },
    ],
    // The 32 spaces, in order around the board. Space 0 is where everyone starts.
    // 8 is the jail, 16 a rest stop, and 24 sends you to jail.
    spaces: [
      { name: 'Gate', emoji: '🚪' }, { name: 'Seals', emoji: '🦭' },
      { name: 'Otters', emoji: '🦦' }, { name: 'Surprise', emoji: '🎁' },
      { name: 'Ducks', emoji: '🦆' }, { name: 'Frogs', emoji: '🐸' },
      { name: 'Snack', emoji: '🍎' }, { name: 'Hay Bill', emoji: '🌾' },
      { name: 'Cage', emoji: '🔒' }, { name: 'Surprise', emoji: '🎁' },
      { name: 'Lions', emoji: '🦁' }, { name: 'Tigers', emoji: '🐯' },
      { name: 'Zoo Star', emoji: '⭐' }, { name: 'Bears', emoji: '🐻' },
      { name: 'Pandas', emoji: '🐼' }, { name: 'Surprise', emoji: '🎁' },
      { name: 'Picnic', emoji: '🧺' }, { name: 'Monkeys', emoji: '🐒' },
      { name: 'Apes', emoji: '🦍' }, { name: 'Tip Jar', emoji: '🫙' },
      { name: 'Zebras', emoji: '🦓' }, { name: 'Camels', emoji: '🐪' },
      { name: 'Ice Cream', emoji: '🍦' }, { name: 'Surprise', emoji: '🎁' },
      { name: 'Go to Cage', emoji: '🚨' }, { name: 'Gift Shop', emoji: '🛍️' },
      { name: 'Birds', emoji: '🦜' }, { name: 'Bats', emoji: '🦇' },
      { name: 'Surprise', emoji: '🎁' }, { name: 'Giraffes', emoji: '🦒' },
      { name: 'Elephants', emoji: '🐘' }, { name: 'Surprise', emoji: '🎁' },
    ],
    cards: [
      { emoji: '🐐', text: 'A kid pets a goat.', fx: 'gain', n: 2 },
      { emoji: '🏆', text: 'Your zoo wins a prize!', fx: 'gain', n: 3 },
      { emoji: '🐟', text: 'You sell fish snacks.', fx: 'gain', n: 1 },
      { emoji: '📸', text: 'Your photo is a hit.', fx: 'gain', n: 2 },
      { emoji: '👏', text: 'A guest loves your zoo.', fx: 'gain', n: 3 },
      { emoji: '🐒', text: 'A monkey took your hat.', fx: 'lose', n: 1 },
      { emoji: '🌧️', text: 'Rain! Fix the roof.', fx: 'lose', n: 2 },
      { emoji: '🥕', text: 'Buy new carrots.', fx: 'lose', n: 2 },
      { emoji: '🦆', text: 'Ducks ate your lunch.', fx: 'lose', n: 1 },
      { emoji: '🎂', text: 'It is your birthday!', fx: 'gainAll', n: 1 },
      { emoji: '🎤', text: 'Your show is a hit.', fx: 'gainAll', n: 1 },
      { emoji: '🍕', text: 'Pizza for all!', fx: 'loseAll', n: 1 },
      { emoji: '🎈', text: 'Balloons for pals!', fx: 'loseAll', n: 1 },
      { emoji: '🛴', text: 'Zoom on a cart!', fx: 'move', n: 3 },
      { emoji: '🐘', text: 'Ride an elephant!', fx: 'move', n: 4 },
      { emoji: '🚂', text: 'Hop on the zoo train!', fx: 'move', n: 6 },
      { emoji: '🏃', text: 'Run back to the Gate!', fx: 'start', n: 0 },
      { emoji: '🌟', text: 'A star for your best place!', fx: 'star', n: 0 },
      { emoji: '🐒', text: 'A monkey locks you in!', fx: 'jail', n: 0 },
      { emoji: '🚨', text: 'Oops! Past the rope!', fx: 'jail', n: 0 },
      // More surprises: repairs, trips, swaps, a card to keep, and more.
      { emoji: '🔧', text: 'Repairs! Fix the fences.', fx: 'starTax', n: 1 },
      { emoji: '🏗️', text: 'Big repairs for the zoo!', fx: 'starTax', n: 2 },
      { emoji: '🎟️', text: 'Crowds love your zoo!', fx: 'perPlace', n: 1 },
      { emoji: '🧺', text: 'Go to the Picnic!', fx: 'goto', n: 16 },
      { emoji: '⭐', text: 'Go to the Zoo Star!', fx: 'goto', n: 12 },
      { emoji: '🦒', text: 'Go see the Giraffes!', fx: 'goto', n: 29 },
      { emoji: '🚌', text: 'Visit a busy exhibit!', fx: 'nearestOwned', n: 0 },
      { emoji: '🦘', text: 'A kangaroo bumps you back!', fx: 'back', n: 3 },
      { emoji: '🔑', text: 'A free key! Keep it.', fx: 'jailFree', n: 0 },
      { emoji: '🔄', text: 'Swap spots with a pal!', fx: 'swap', n: 0 },
      { emoji: '🎁', text: 'Be kind to a lost pal.', fx: 'giveFewest', n: 2 },
      { emoji: '🦊', text: 'A fox takes a coin!', fx: 'takeMost', n: 1 },
      { emoji: '😴', text: 'A nap! Miss a turn.', fx: 'skip', n: 0 },
      { emoji: '🏃', text: 'Zip zip! Roll again!', fx: 'again', n: 0 },
      { emoji: '🎉', text: 'Win a place for free!', fx: 'freePlace', n: 0 },
    ],
    // Sound is made by the browser. Each theme has its own voice and tune.
    sound: { wave: 'triangle', scale: [0, 2, 4, 7, 9, 12, 14, 16], root: 262, bpm: 112, echo: 0,
      music: { bpm: 116, root: 262, lead: 'triangle', leadGain: 0.55, bass: 'triangle', arp: null, drums: 'march',
      // Four bars of eight steps. Chords I, IV, V, I. Numbers are half-steps above the root; null is a rest.
      prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]],
      bassLine: [0, -1, -1, 1, 0, -1, 1, -1],
      melody: [7, null, 9, 7, 4, null, 2, 4,   9, null, 12, 9, 7, null, 9, null,   7, 9, 7, 4, 2, null, 4, 7,   4, 2, 0, null, 0, null, null, null] } },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = theme;
  else (window.CT_THEMES = window.CT_THEMES || {})[theme.id] = theme;
})();
