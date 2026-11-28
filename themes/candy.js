// Theme: Candy Town. Only names, pictures, colors and sounds live here. The rules are in js/engine.js.
(function () {
  const theme = {
    id: 'candy', name: 'Candy Town', emoji: '🍭', tagline: 'Shop for sweets!',
    colors: { bg: '#ffe3f0', panel: '#fffafc', ink: '#4a2340', accent: '#e0457b', line: '#f2a6c6' },
    pairColors: ['#ff6fa5', '#8b5a3c', '#ffb347', '#59c9c0', '#9b7be0'],
    tokens: [
      { emoji: '🍬', name: 'Sweet' }, { emoji: '🍫', name: 'Choc' }, { emoji: '🍩', name: 'Donut' },
      { emoji: '🧁', name: 'Cupcake' }, { emoji: '🍪', name: 'Cookie' }, { emoji: '🍓', name: 'Berry' },
    ],
    spaces: [
      { name: 'Sugar Gate', emoji: '🍭' },
      { name: 'Jelly Bean', emoji: '🫘' }, { name: 'Gum Drop', emoji: '🍬' },
      { name: 'Surprise', emoji: '🎁' },
      { name: 'Cocoa Shop', emoji: '☕' }, { name: 'Fudge Shop', emoji: '🍫' },
      { name: 'Sprinkles', emoji: '✨' },
      { name: 'Cake Shop', emoji: '🎂' }, { name: 'Pie Shop', emoji: '🥧' },
      { name: 'Surprise', emoji: '🎁' },
      { name: 'Candy Star', emoji: '⭐' },
      { name: 'Donut Den', emoji: '🍩' }, { name: 'Cone Cart', emoji: '🍦' },
      { name: 'Sticky Mess', emoji: '🍯' },
      { name: 'Surprise', emoji: '🎁' },
      { name: 'Mint Mill', emoji: '🌿' }, { name: 'Toffee Hut', emoji: '🧈' },
      { name: 'Cherry', emoji: '🍒' },
      { name: 'Surprise', emoji: '🎁' },
      { name: 'Dentist', emoji: '🦷' },
    ],
    cards: [
      { emoji: '🍪', text: 'You sell a big cookie.', fx: 'gain', n: 2 },
      { emoji: '🏆', text: 'Best cake in town!', fx: 'gain', n: 3 },
      { emoji: '🍬', text: 'You find a gum drop.', fx: 'gain', n: 1 },
      { emoji: '🧁', text: 'Cupcakes sell out.', fx: 'gain', n: 2 },
      { emoji: '🍓', text: 'A big berry sale!', fx: 'gain', n: 3 },
      { emoji: '🐜', text: 'Ants ate your treat.', fx: 'lose', n: 1 },
      { emoji: '☔', text: 'Rain! The icing runs.', fx: 'lose', n: 2 },
      { emoji: '🍯', text: 'You spill the honey.', fx: 'lose', n: 2 },
      { emoji: '🪰', text: 'A fly in the fudge.', fx: 'lose', n: 1 },
      { emoji: '🎂', text: 'It is your birthday!', fx: 'gainAll', n: 1 },
      { emoji: '🎈', text: 'A candy parade!', fx: 'gainAll', n: 1 },
      { emoji: '🍨', text: 'Ice cream for all!', fx: 'loseAll', n: 1 },
      { emoji: '🎁', text: 'Treats for pals!', fx: 'loseAll', n: 1 },
      { emoji: '🛷', text: 'Slide down a cake!', fx: 'move', n: 2 },
      { emoji: '🚲', text: 'Bike to the next shop!', fx: 'move', n: 3 },
      { emoji: '🎈', text: 'A balloon lifts you up!', fx: 'move', n: 4 },
      { emoji: '🏃', text: 'Run back to Sugar Gate!', fx: 'start', n: 0 },
      { emoji: '🌟', text: 'A star for your best shop!', fx: 'star', n: 0 },
    ],
    sound: { wave: 'sine', scale: [0, 4, 7, 11, 12, 14, 16, 19], root: 392, bpm: 124, echo: 0.2, motif: [0, 4, 7, 4, 2, 4, 7, 11] },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = theme;
  else (window.CT_THEMES = window.CT_THEMES || {})[theme.id] = theme;
})();
