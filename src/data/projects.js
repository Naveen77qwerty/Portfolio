// One entry per project, from the GitHub repos (public and private). The order in the lists is set at the bottom of
// this file: the `featured` projects first, in the order given, then the rest by `date` (the repo's creation date),
// oldest first. Each project's year comes from its date.
//   `slug`         the project's page is /projects/<slug>/. Every project gets one, made from this data by
//                  src/pages/projects/[slug].astro, unless a hand-made page with the same name exists there
//                  (particle-study.astro does).
//   `repo`         the project's GitHub repo, linked from its page.
//   `private`      a private repo: its page says so and has no repo link (visitors could not open it).
//   `about`        optional paragraphs for the project's page.   `highlights`  optional short list for it.
//   `stats`        optional big numbers for the page: [[value, label], ...].
//   `shots`        optional pictures for the page (the first is the large one at the top): { src, alt, caption }.
//   `live`         optional link to a running version, shown next to the repo link.
//   `placeholder`  an empty slot: shown in the list, not linked. Replace it with a real project when you have one.
//   `keywords`     extra words the search on /projects/ matches (besides title, tags, summary, year).
//   `image`        optional: with one, the home page's hover preview shows it.
// (example.astro is the blank project-page template and is deliberately not listed.)
const github = (repo) => `https://github.com/Naveen77qwerty/${repo}`;

const all = [
  {
    slug: 'foliage-farm',
    date: '2025-04-03',
    repo: github('Foliage-Farm'),
    title: 'Foliage Farm',
    summary: 'A cross-platform Electron desktop app with MongoDB, user authentication, secure storage and offline use.',
    tags: 'Electron · MongoDB · JavaScript',
    keywords: 'electron desktop app nodejs javascript database auth',
    stats: [["3", "desktop platforms: Windows, macOS and Linux"], ["100%", "of the web version's features, offline"]],
    about: ["The desktop version of the Foliage Farm web application, built with Electron.", "It connects to MongoDB, has a complete user authentication system and keeps sensitive data in secure storage, and every feature of the web version also works offline."],
    highlights: ["Cross-platform: Windows, macOS and Linux", "MongoDB integration", "User authentication and secure data storage", "Works offline"],
  },
  {
    slug: 'authentication-storage',
    date: '2025-05-23',
    repo: github('Authentication-Storage'),
    title: 'Authentication Storage',
    summary: 'A secure command-line password manager: hashed and encrypted storage, password generation and a master password lock, all offline.',
    tags: 'Python · bcrypt · Fernet',
    keywords: 'python password manager security encryption cli hashing',
    stats: [["bcrypt", "hashes the main password"], ["Fernet", "encrypts every stored password (AES)"]],
    about: ["A command-line password manager written in Python. A main password, hashed with bcrypt, guards everything; each stored password is encrypted with Fernet (AES) and kept in a local JSON file."],
    highlights: ["Add, update, show and delete accounts", "Password strength validation before anything is stored", "Random strong password generator", "A reset-all-data option if the main password is forgotten", "A simple CLI menu"],
  },
  {
    slug: 'store-management-system',
    date: '2025-09-01',
    repo: github('Store_management_System'),
    title: 'Store Management System',
    summary: 'A console-driven Java app for inventory, sales and customer records, built to explore object-oriented design.',
    tags: 'Java · OOP',
    keywords: 'java oop inventory sales console',
    about: ["A simple Java store management system for products, customers, staff and orders, built to practise object-oriented design: inheritance, polymorphism, interfaces and encapsulation."],
    highlights: ["Customer and Staff classes that extend a shared Person base", "Orders built from OrderItem objects", "Billing and EntityValidation interfaces for discounts and rules", "Runs in the terminal with javac and java"],
  },
  {
    slug: 'flowtype',
    date: '2025-09-01',
    repo: github('FlowType'),
    title: 'FlowType_',
    summary: 'A desktop typing tutor with 28 guided lessons, free practice and drills built from your own mistakes. Runs offline on Linux, Windows and macOS.',
    tags: 'C++20 · Qt 6',
    keywords: 'cpp c++ qt desktop app typing keyboard tutor education offline',
    stats: [["28", "guided lessons"], ["36", "keyboard layouts"], ["0", "network connections, ever"], ["3", "platforms: Linux, Windows, macOS"]],
    shots: [{"src": "/assets/Project_assets/flowtype/home.webp", "alt": "The FlowType_ home screen: two cards, Practice and Lessons, in a monochrome scheme", "caption": "The home screen: practice with live feedback, or follow the guided course."}, {"src": "/assets/Project_assets/flowtype/practice.webp", "alt": "Practice mode, with the on-screen keyboard", "caption": "Practice, with the on-screen keyboard."}, {"src": "/assets/Project_assets/flowtype/lesson.webp", "alt": "A lesson, with hand and finger guidance", "caption": "A lesson, with hand and finger guidance."}],
    about: ["A desktop typing tutor that takes you from the first key to full sentences. It is written in C++20 with Qt 6 Widgets, runs offline on Linux, Windows and macOS, and makes no network connections at all."],
    highlights: ["A guided course of 28 lessons", "Free practice with character-by-character feedback and live speed, accuracy and error counts", "Drills built from your own mistakes, using plain arithmetic on your own results", "An on-screen keyboard and hands for 36 keyboard layouts", "Full keyboard navigation, scalable text and a monochrome scheme by default"],
    image: '/assets/Project_assets/flowtype/hover.webp',
    imageAlt: 'The FlowType_ name above a keyboard spelling FLOW TYPE',
  },
  {
    slug: 'terminal-games',
    date: '2025-09-20',
    private: true,
    title: 'Terminal Arcade',
    summary: 'Six keyboard-driven games in one Rust terminal app.',
    tags: 'Rust · Ratatui · Crossterm',
    keywords: 'games terminal cli snake tetris pong minesweeper 2048 ratatui crossterm',
    stats: [["6", "games in one library"], ["2", "players in Pong"], ["9 × 9", "Minesweeper board"]],
    shots: [{ src: '/assets/Project_assets/terminal-arcade/library.webp', alt: 'Terminal Arcade’s game library in the terminal, with six bordered game choices and Snake selected.', caption: 'The game library: Snake, Tic-Tac-Toe, Pong, Tetris, 2048 and Minesweeper.' }],
    about: [
      'Terminal Arcade gathers six small games behind one keyboard-driven library: Snake, Tic-Tac-Toe, Pong, Tetris, 2048 and Minesweeper.',
      'It is written in Rust with Ratatui and Crossterm. Each game stays in the terminal, with a short control hint on screen and a quick route back to the library.',
    ],
    highlights: ['Arrow keys, WASD or HJKL move where the game needs it', 'R restarts a game; Esc returns to the library', 'Minesweeper uses a 9 × 9 board with 10 mines and a safe first reveal'],
    image: '/assets/Project_assets/terminal-arcade/hover.webp',
    imageAlt: 'The Terminal Arcade title card',
  },
  {
    slug: 'algorithm-visualizer',
    date: '2025-09-20',
    private: true,
    title: 'Algoviz',
    summary: 'Browse 79 C and C++ programs, inspect their source, and step through nine sorting algorithms.',
    tags: 'C++20 · FTXUI · CMake',
    keywords: 'algorithms visualizer terminal c c++ sorting bubble insertion selection merge quick heap counting radix bucket',
    stats: [["79", "programs in the library"], ["9", "animated sorting algorithms"], ["2", "source languages: C and C++"]],
    shots: [{ src: '/assets/Project_assets/algoviz/sorting.webp', alt: 'Algoviz running Bubble Sort in the terminal, with a list of programs, 24 bars, two highlighted values and live comparison and swap counts.', caption: 'Bubble Sort paused mid-run: the current comparison, bar values and operation counts stay in view.' }],
    about: [
      'Algoviz is a terminal app for exploring a DSA code collection. It lists all 79 programs from the C Family repository, shows their C and C++ source, and animates nine sorting algorithms one recorded step at a time.',
      'Change the input shape and number of bars, inspect the current comparison or write, and move backward or forward through the trace. The other 70 programs are available as source views.',
    ],
    highlights: [
      'Bubble, Insertion, Selection, Merge, Quick, Heap, Counting, Radix and Bucket sort animations',
      'Step, play, pause, change speed, and try random, reversed, nearly sorted or few-unique inputs',
      'Open both C and C++ source for every program',
    ],
    image: '/assets/Project_assets/algoviz/hover.webp',
    imageAlt: 'The Algoviz title card',
  },
  {
    slug: 'limit-order-book',
    date: '2025-09-28',
    repo: github('LimitOrderBook'),
    title: 'Limit Order Book',
    summary: 'A Red-Black Tree limit order book simulation for high-frequency trading, a case study for Data Structures and Algorithms (23CSE203).',
    tags: 'C++ · Red-Black Tree',
    keywords: 'cpp c++ trading finance data structures red black tree hft course',
    stats: [["1,000,000", "random orders in the benchmark"], ["128,721", "trades, identical to std::map's"], ["1.6×", "slower than std::map (215 ms against 136 ms)"]],
    about: ["A limit order book simulator in C++ that keeps bid and ask price levels in red-black trees and matches orders when the best bid reaches the best ask. It is a case study in applying a balanced binary search tree to order matching, a domain where latency matters.", "A benchmark feeds a million random orders into the hand-written tree and into the same book built on std::map. Both produce the same 128,721 trades; the hand-written tree took a median of 215 ms against 136 ms, about 1.6 times slower than std::map."],
    highlights: ["Bid and ask levels held in red-black trees", "Orders matched when the best bid meets the best ask", "Benchmarked against std::map on one million orders"],
  },
  {
    slug: 'pacman',
    date: '2025-12-26',
    repo: github('Pacman'),
    title: 'Pacman',
    summary: 'A Pacman implementation for Design and Analysis of Algorithms (23CSE211).',
    tags: 'C++ · CMake',
    keywords: 'cpp c++ game pacman algorithms course',
    image: '/assets/Project_assets/pacman/hover.webp',
    imageAlt: 'Pacman chased by six ghosts through the maze',
    stats: [["6", "ghosts, each with its own AI"], ["4", "ghost modes: chase, normal, ambush, scatter"]],
    about: ["A C++ (Qt 5) Pacman survival game powered by graph theory, AI pathfinding and computational geometry, built for Design and Analysis of Algorithms (23CSE211). You eat every pellet while six ghosts, each driven by a different algorithm, chase you."],
    highlights: ["Six ghost AIs: A* pathfinding, Manhattan heuristic, all-pairs shortest-path ambush, predictive pursuit, a cooperative pinch and a hybrid random", "A Chain Lightning ability that slows ghosts, using a closest-pair divide and conquer algorithm", "A convex hull (Quickhull) that detects when ghosts encircle you", "Power pellets, frightened ghosts, a wrap-around map and multiple rounds"],
  },
  {
    slug: 'antileach',
    date: '2026-03-22',
    private: true,
    title: 'AntiLeach',
    summary: 'A local AI knowledge OS for students, built to stop wasted time on inefficient lectures, busywork and admin overhead.',
    tags: 'AI · Local-first',
    keywords: 'ai llm students knowledge local education',
  },
  {
    slug: 'rust-360',
    date: '2026-04-03',
    private: true,
    title: 'Rust 360',
    summary: 'A lab-style Rust learning repo: writing, breaking and fixing code to build intuition for ownership, memory safety and systems programming.',
    tags: 'Rust · Systems',
    keywords: 'rust systems ownership memory safety learning',
  },
  {
    slug: 'parallax',
    date: '2026-09-02',
    repo: github('Parallax'),
    title: 'Parallax',
    summary: 'An autonomous options-trading agent built for a hackathon: a risk-bounded dispersion strategy, paper trading only.',
    tags: 'Python · Trading · AI agents',
    keywords: 'python finance options volatility agent ai llm hackathon alpaca',
    stats: [["2", "sleeves: carry and convexity"], ["30 min", "between decision cycles"], ["Paper", "trading only, enforced at every level"]],
    shots: [{"src": "/assets/Project_assets/parallax/cover.webp", "alt": "The Parallax cover: a dispersion barbell diagram and the pipeline from screen to execution", "caption": "The pipeline: screen, catalyst gate, structure agent, risk engine, execution."}],
    about: ["An autonomous options agent built for the Alpaca AI Trading Agents Hackathon. It runs a dispersion barbell strategy: selling rich single-name volatility through defined-risk spreads, with an index put position as tail insurance.", "Paper trading only: that is a hard constraint enforced at every level, so no code path can submit a live order."],
    highlights: ["Two sleeves: carry (put credit spreads and iron condors) and convexity (SPY put debit spreads)", "A fully autonomous pipeline: screen, catalyst gate, structure proposal, risk engine, execution, reconciliation", "Runs every 30 minutes during market hours", "Every decision, passes and rejections alike, written to an append-only SQLite log"],
  },
  {
    slug: 'gyrfalcon-sim',
    date: '2026-10-04',
    repo: github('gyrfalcon-sim'),
    title: 'Gyrfalcon Sim',
    summary: 'A Falcon-style reliable transport as a discrete-event simulator, with a dashboard that shows which packet was lost and what the congestion controller did next.',
    tags: 'Python · Networking',
    keywords: 'python simulator network transport congestion control dashboard falcon sigcomm',
    stats: [["109", "tests"], ["2", "transports replayed side by side"]],
    shots: [{"src": "/assets/Project_assets/gyrfalcon-sim/dashboard.webp", "alt": "The replay dashboard showing a Go-Back-N run and a Falcon-style run side by side, with a packet ladder, loss recovery grid and event stream for each", "caption": "The replay dashboard: a Go-Back-N run and a Falcon-style run, side by side."}, {"src": "/assets/Project_assets/gyrfalcon-sim/loss.webp", "alt": "Goodput against drop rate for Go-Back-N, selective repeat and a Falcon-style transport", "caption": "Goodput as the drop rate rises. Simulated numbers, not the paper's."}],
    about: ["A Falcon-style reliable transport built as a discrete-event simulator, with a dashboard that shows the inside of a transfer: which packet was lost, which timer noticed, what it cost, and what the congestion controller decided next.", "It is not the Falcon paper's code and does not reproduce its numbers. It is a teaching implementation of the same shape of design: a mechanism datapath that never chooses a policy, and a separate engine that sends it events and hands back parameters."],
    highlights: ["Inspired by Google's SIGCOMM 2025 Falcon paper", "A replay dashboard that compares a Go-Back-N run with a Falcon-style run side by side", "109 tests, plus scripted experiments and demo scenarios", "A feature matrix that says where it simplifies the paper, and why"],
  },
  {
    slug: 'git-drop',
    date: '2026-12-09',
    private: true,
    title: 'git-drop',
    summary: 'A local-first Git commit scheduler: spreads commits across days, enforces global daily limits and stops premature pushes.',
    tags: 'Git · CLI',
    keywords: 'git commits scheduler cli tool developer',
  },
  {
    slug: 'particle-study',
    date: '2026-12-12',
    title: 'Particle Study',
    summary: '524,288 grains of sand that agree to look like a picture. A WebGL 2 particle piece in a single HTML file.',
    tags: 'WebGL 2 · three.js · GLSL',
    keywords: 'graphics shader gpu particles webgl2 image effect interactive',
    image: '/assets/Project_assets/particle-study/hero.webp',
    imageAlt: 'A lit point cloud of a cratered surface',
  },
  {
    slug: 'cliplm',
    date: '2026-12-16',
    private: true,
    title: 'Cliplm',
    summary: 'A small CLI tool that reads text or a screenshot from your clipboard, asks a language model, and copies the answer back. Bind it to any key.',
    tags: 'Go · CLI · LLM',
    keywords: 'go golang cli clipboard llm ai tool',
  },
  {
    slug: "dsa-c-family",
    date: "2025-10-10",
    private: true,
    title: "DSA C Family",
    summary: "Implementations of fundamental data structures and algorithms in C, written to help beginner and intermediate programmers understand the core ideas.",
    tags: "C++ · C · DSA",
    keywords: "dsa c data structures algorithms learning beginner",
  },
];

// The order of the lists: these first (the home page shows the first six of them), then everything else by date.
const featured = ['antileach', 'pacman', 'git-drop', 'flowtype', 'cliplm', 'particle-study', 'algorithm-visualizer', 'terminal-games', 'parallax', 'rust-360', 'dsa-c-family', 'gyrfalcon-sim', 'limit-order-book'];

const rest = all.filter((p) => !featured.includes(p.slug)).sort((a, b) => a.date.localeCompare(b.date));
export const projects = [...featured.map((slug) => all.find((p) => p.slug === slug)), ...rest].map((p) => ({ ...p, year: +p.date.slice(0, 4) }));

// The home page shows the first six. Previous / Next on a project page follow this list if you came from the home
// page, and `projects` if you came from the all-projects page.
export const homeProjects = projects.slice(0, 6);
