export const BIO = "I'm Mridul Jha, a Computer Science undergraduate at VIT Bhopal who builds full-stack web apps, real-time backends and strategy games. My work ranges from server-authoritative multiplayer with Socket.io and PostgreSQL to transactional workflows and background jobs. I'm also an award-winning writer, and I use that to write clear documentation and shape how my projects feel.";

export const LINKS = [
  ['Portfolio', 'https://www.mridul-jha.me/'],
  ['GitHub', 'https://github.com/Loki-Snape'],
  ['LinkedIn', 'https://www.linkedin.com/in/mridul-jha/'],
  ['X (Twitter)', 'https://twitter.com/mridul_jha11'],
  ['LeetCode', 'https://leetcode.com/u/Loki_Jaleel/'],
  ['Codolio', 'https://codolio.com/profile/Loki-Snape'],
];

const repo = (name) => 'https://github.com/Loki-Snape/' + name;

export const MAJOR = [
  { name: 'Shadow Syndicate', status: 'Live', code: repo('Shadow-Syndicate'), live: 'https://shadow-syndicate.onrender.com/',
    line: 'Cyberpunk syndicate management game played in the browser.', tags: 'Express, EJS, PostgreSQL, node-cron' },
  { name: 'Kinetic', status: 'Coming soon', code: repo('Kinetic'),
    line: 'Kanban board with drag and drop and real-time sync.', tags: 'React, Express, Prisma, Socket.io' },
  { name: 'Auto Form Filler', status: 'Dev mode install', code: repo('Auto-Form-Filler'),
    line: 'Browser extension that fills forms from your saved details, then waits for your review. Not on extension stores: load it in developer mode.', tags: 'Chrome extension, Node.js, Playwright' },
  { name: "Jai's Arcade", status: 'Coming soon', code: repo('Jai-s-Arcade'),
    line: 'Canvas arcade planned at 20 games.', tags: 'React, Express, PostgreSQL' },
];

const minor = (name, repoName, live, line) => ({ name, status: 'Live', code: repo(repoName), live, line });

export const MINOR = [
  minor('G11.5', 'G11.5', 'https://g11-5.vercel.app/', 'Dashboard for a fictional paranormal investigation agency.'),
  minor('My Watch Log', 'My-Watch-Log', 'https://my-watch-log.onrender.com/', 'My personal movie log.'),
  minor('PokeGen PokeDex', 'PokeGen-PokeDex', 'https://pokegen-pokedex.onrender.com/', 'Nostalgic Pokedex-style app powered by PokeAPI.'),
  minor('The Mummy RPG', 'The-Mummy-RPG-JS', 'https://loki-snape.github.io/The-Mummy-RPG-JS/', 'Browser RPG inspired by The Mummy.'),
  minor('Aether Scan', 'Aether-Scan', 'https://aether-scan-alpha.vercel.app/', 'A prank app for talking with ghosts.'),
  minor('Responsive Web', 'Responsive-Web', 'https://loki-snape.github.io/Responsive-Web/', 'Front-end practice in HTML, CSS and JavaScript.'),
  minor('WebD Journey', 'WebD-Journey', 'https://loki-snape.github.io/WebD-Journey/', "Exercises from Angela Yu's web development bootcamp."),
];
