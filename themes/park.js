// Theme: Fun Park. Only names, pictures, colors and sounds live here. The rules are in js/engine.js.
(function () {
  const theme = {
    id: 'park', name: 'Fun Park', emoji: '🎡', tagline: 'Ride the rides!',
    colors: { bg: '#d9ecff', panel: '#fffefb', ink: '#1f2f4d', accent: '#e8453c', line: '#7fb2e5' },
    pairColors: ['#ff8a3d', '#3fa7d6', '#e84a6f', '#59b947', '#9370db'],
    tokens: [
      { emoji: '🚗', name: 'Red car' }, { emoji: '🚕', name: 'Cab' }, { emoji: '🚙', name: 'Jeep' },
      { emoji: '🏎️', name: 'Racer' }, { emoji: '🛵', name: 'Scooter' }, { emoji: '🚂', name: 'Train' },
    ],
    spaces: [
      { name: 'Main Gate', emoji: '🎪' },
      { name: 'Swings', emoji: '🪁' }, { name: 'Slide', emoji: '🛝' },
      { name: 'Surprise', emoji: '🎁' },
      { name: 'Big Wheel', emoji: '🎡' }, { name: 'Merry-go', emoji: '🎠' },
      { name: 'Prize', emoji: '🧸' },
      { name: 'Bumpers', emoji: '🚗' }, { name: 'Go-Karts', emoji: '🏁' },
      { name: 'Surprise', emoji: '🎁' },
      { name: 'Big Star', emoji: '⭐' },
      { name: 'Coaster', emoji: '🎢' }, { name: 'Log Ride', emoji: '🪵' },
      { name: 'Tickets', emoji: '🎟️' },
      { name: 'Surprise', emoji: '🎁' },
      { name: 'Pony Ride', emoji: '🐴' }, { name: 'Splash', emoji: '💦' },
      { name: 'Popcorn', emoji: '🍿' },
      { name: 'Surprise', emoji: '🎁' },
      { name: 'Face Paint', emoji: '🎨' },
    ],
    cards: [
      { emoji: '🎯', text: 'You win a game!', fx: 'gain', n: 2 },
      { emoji: '🏆', text: 'You win the big prize!', fx: 'gain', n: 3 },
      { emoji: '🪙', text: 'You find a coin.', fx: 'gain', n: 1 },
      { emoji: '🎈', text: 'You sell balloons.', fx: 'gain', n: 2 },
      { emoji: '🤹', text: 'The crowd loves you!', fx: 'gain', n: 3 },
      { emoji: '🎡', text: 'You lose a ticket.', fx: 'lose', n: 1 },
      { emoji: '🌧️', text: 'Rain! Buy a coat.', fx: 'lose', n: 2 },
      { emoji: '🍔', text: 'You buy a big lunch.', fx: 'lose', n: 2 },
      { emoji: '🕊️', text: 'A bird took your fries.', fx: 'lose', n: 1 },
      { emoji: '🎂', text: 'It is your birthday!', fx: 'gainAll', n: 1 },
      { emoji: '🎤', text: 'Your song is a hit.', fx: 'gainAll', n: 1 },
      { emoji: '🍕', text: 'Pizza for all!', fx: 'loseAll', n: 1 },
      { emoji: '🎟️', text: 'Tickets for pals!', fx: 'loseAll', n: 1 },
      { emoji: '🛴', text: 'Zoom on a scooter!', fx: 'move', n: 2 },
      { emoji: '🚂', text: 'Hop on the park train!', fx: 'move', n: 3 },
      { emoji: '🎢', text: 'Whee! A fast ride!', fx: 'move', n: 4 },
      { emoji: '🏃', text: 'Run back to the Gate!', fx: 'start', n: 0 },
      { emoji: '🌟', text: 'A star for your best ride!', fx: 'star', n: 0 },
    ],
    sound: { wave: 'square', scale: [0, 2, 4, 5, 7, 9, 11, 12], root: 330, bpm: 138, echo: 0.1, motif: [0, 4, 7, 4, 0, 5, 9, 5] },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = theme;
  else (window.CT_THEMES = window.CT_THEMES || {})[theme.id] = theme;
})();
