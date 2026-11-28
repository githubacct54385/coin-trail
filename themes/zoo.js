// Theme: Zoo. Only names, pictures, colors and sounds live here. The rules are in js/engine.js.
(function () {
  const theme = {
    id: 'zoo', name: 'Zoo', emoji: '🦁', tagline: 'Visit the animals!',
    colors: { bg: '#dff3d2', panel: '#fffdf4', ink: '#2c3a1f', accent: '#e8892b', line: '#8ab86a' },
    pairColors: ['#5ab4e5', '#f2a33a', '#a98467', '#7bc86c', '#c77dd6'],
    tokens: [
      { emoji: '🦁', name: 'Lion' }, { emoji: '🐘', name: 'Elephant' }, { emoji: '🦒', name: 'Giraffe' },
      { emoji: '🐧', name: 'Penguin' }, { emoji: '🐼', name: 'Panda' }, { emoji: '🦊', name: 'Fox' },
    ],
    // The 20 spaces, in order around the board. Space 0 is where everyone starts.
    spaces: [
      { name: 'Gate', emoji: '🚪' },
      { name: 'Seals', emoji: '🦭' }, { name: 'Otters', emoji: '🦦' },
      { name: 'Surprise', emoji: '🎁' },
      { name: 'Lions', emoji: '🦁' }, { name: 'Tigers', emoji: '🐯' },
      { name: 'Snack', emoji: '🍎' },
      { name: 'Bears', emoji: '🐻' }, { name: 'Pandas', emoji: '🐼' },
      { name: 'Surprise', emoji: '🎁' },
      { name: 'Zoo Star', emoji: '⭐' },
      { name: 'Monkeys', emoji: '🐒' }, { name: 'Apes', emoji: '🦍' },
      { name: 'Hay Bill', emoji: '🌾' },
      { name: 'Surprise', emoji: '🎁' },
      { name: 'Birds', emoji: '🦜' }, { name: 'Bats', emoji: '🦇' },
      { name: 'Tip Jar', emoji: '🫙' },
      { name: 'Surprise', emoji: '🎁' },
      { name: 'Ice Cream', emoji: '🍦' },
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
      { emoji: '🛴', text: 'Zoom on a cart!', fx: 'move', n: 2 },
      { emoji: '🐘', text: 'Ride an elephant!', fx: 'move', n: 3 },
      { emoji: '🚂', text: 'Hop on the zoo train!', fx: 'move', n: 4 },
      { emoji: '🏃', text: 'Run back to the Gate!', fx: 'start', n: 0 },
      { emoji: '🌟', text: 'A star for your best place!', fx: 'star', n: 0 },
    ],
    // Sound is made by the browser. Each theme has its own voice and tune.
    sound: { wave: 'triangle', scale: [0, 2, 4, 7, 9, 12, 14, 16], root: 262, bpm: 112, echo: 0, motif: [0, 2, 4, 2, 5, 4, 2, 1] },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = theme;
  else (window.CT_THEMES = window.CT_THEMES || {})[theme.id] = theme;
})();
