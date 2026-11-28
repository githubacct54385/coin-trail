// Theme: Space. Only names, pictures, colors and sounds live here. The rules are in js/engine.js.
(function () {
  const theme = {
    id: 'space', name: 'Space', emoji: '🚀', tagline: 'Zoom to the stars!',
    colors: { bg: '#1c2145', panel: '#2a3166', ink: '#f4f1ff', accent: '#ffcf4a', line: '#6c78d6' },
    pairColors: ['#7da7ff', '#ff7d7d', '#ffcf4a', '#6fe0b0', '#c490ff'],
    tokens: [
      { emoji: '🚀', name: 'Rocket' }, { emoji: '🛸', name: 'Saucer' }, { emoji: '👽', name: 'Alien' },
      { emoji: '🤖', name: 'Robot' }, { emoji: '🧑‍🚀', name: 'Pilot' }, { emoji: '🛰️', name: 'Probe' },
    ],
    spaces: [
      { name: 'Launch', emoji: '🛰️' },
      { name: 'Moon', emoji: '🌙' }, { name: 'Comet', emoji: '☄️' },
      { name: 'Surprise', emoji: '🎁' },
      { name: 'Mars', emoji: '🔴' }, { name: 'Venus', emoji: '🟠' },
      { name: 'Space Gem', emoji: '💎' },
      { name: 'Saturn', emoji: '🪐' }, { name: 'Titan', emoji: '🌑' },
      { name: 'Surprise', emoji: '🎁' },
      { name: 'Big Star', emoji: '⭐' },
      { name: 'Galaxy', emoji: '🌌' }, { name: 'Nova', emoji: '💫' },
      { name: 'Fuel Fee', emoji: '⛽' },
      { name: 'Surprise', emoji: '🎁' },
      { name: 'Sun Port', emoji: '☀️' }, { name: 'Star Port', emoji: '🌠' },
      { name: 'Moon Dust', emoji: '✨' },
      { name: 'Surprise', emoji: '🎁' },
      { name: 'Dust Storm', emoji: '🌪️' },
    ],
    cards: [
      { emoji: '👾', text: 'An alien gives a gift.', fx: 'gain', n: 2 },
      { emoji: '🏆', text: 'You win a space race!', fx: 'gain', n: 3 },
      { emoji: '💎', text: 'You find a space gem.', fx: 'gain', n: 1 },
      { emoji: '📡', text: 'Your signal is a hit.', fx: 'gain', n: 2 },
      { emoji: '🌠', text: 'A lucky star helps you!', fx: 'gain', n: 3 },
      { emoji: '☄️', text: 'A rock dents your ship.', fx: 'lose', n: 1 },
      { emoji: '🔧', text: 'Fix the engine.', fx: 'lose', n: 2 },
      { emoji: '⛽', text: 'Buy more fuel.', fx: 'lose', n: 2 },
      { emoji: '🕳️', text: 'You drop a coin in a hole.', fx: 'lose', n: 1 },
      { emoji: '🎂', text: 'It is your birthday!', fx: 'gainAll', n: 1 },
      { emoji: '🎶', text: 'Your song is a hit.', fx: 'gainAll', n: 1 },
      { emoji: '🍕', text: 'Moon pizza for all!', fx: 'loseAll', n: 1 },
      { emoji: '🎁', text: 'Gifts for your crew!', fx: 'loseAll', n: 1 },
      { emoji: '💨', text: 'A boost! Zoom on!', fx: 'move', n: 2 },
      { emoji: '🚀', text: 'Rocket jump!', fx: 'move', n: 3 },
      { emoji: '🕰️', text: 'A warp gate! Fly far!', fx: 'move', n: 4 },
      { emoji: '🏃', text: 'Fly back to Launch!', fx: 'start', n: 0 },
      { emoji: '🌟', text: 'A star for your best planet!', fx: 'star', n: 0 },
    ],
    sound: { wave: 'sawtooth', scale: [0, 3, 5, 7, 10, 12, 15, 17], root: 196, bpm: 78, echo: 0.45, motif: [0, 3, 7, 10, 7, 5, 3, 0] },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = theme;
  else (window.CT_THEMES = window.CT_THEMES || {})[theme.id] = theme;
})();
