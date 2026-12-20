// Everything the site says about you, in one place. Taken from your public GitHub
// profile (README, bio, public repos and linked accounts). Private repos are left out.
export const profile = {
  name: 'Naveen',
  role: 'CSE student · Developer',
  greeting: 'Hey, I am Naveen.',
  tagline: 'I explore software, systems and everything in between.',
  about: [
    'A CSE student who enjoys working with different system languages, experimenting with unconventional ideas and learning new technologies as I build.',
    'I am interested in system design, open-source software, backend architecture, developer tools, graphics programming and AI applications.',
  ],
  // All of it sits behind the "Technologies" button. Built from the languages and
  // tools used in your public repos; delete or add whatever is wrong or missing.
  skills: [
    { group: 'Languages', items: ['C', 'C++', 'Java', 'Python', 'Go', 'Rust', 'Haskell', 'JavaScript', 'TypeScript', 'Lua', 'SQL', 'Shell', 'GLSL', 'HTML', 'CSS'] },
    { group: 'Frameworks & libraries', items: ['Qt 6', 'Astro', 'React', 'Tailwind CSS', 'GSAP', 'three.js', 'Electron'] },
    { group: 'Graphics', items: ['WebGL 2', 'Canvas 2D'] },
    { group: 'Data & systems', items: ['SQLite', 'MongoDB', 'Discrete-event simulation', 'Data structures & algorithms'] },
    { group: 'Tools & platforms', items: ['Node.js', 'Vite', 'Git & GitHub', 'GitHub Pages', 'Linux (CachyOS, Hyprland)'] },
  ],
  // The resume the About button downloads. Put your PDF at public/resume.pdf.
  resume: '/resume.pdf',
  // One row per issuer. Each item shows its `score` (or `year`) after the name; `url` (optional) links to a credential.
  certifications: [
    {
      issuer: 'KV Sulur',
      items: [
        { name: 'Higher Secondary School, CBSE', score: '94%' },
        { name: 'Senior Secondary School, CBSE', score: '87%' },
      ],
    },
  ],
  github: 'https://github.com/Naveen77qwerty',
  linkedin: 'https://www.linkedin.com/in/s-s-naveen-709970330',
  instagram: 'https://www.instagram.com/_.nvn77',
  // Shown publicly in Contact. Set to null to hide it.
  email: 'naveenss.dev@gmail.com',
};
