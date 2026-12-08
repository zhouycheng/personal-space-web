// GitHub created_at for each public repository, in homepage order.
export const projects = [
  {
    name: 'PhrasePerch',
    url: 'https://github.com/zhouycheng/phrase-perch',
    desc: 'Paste prompts and files with Option.',
    createdAt: '2026-10-02T18:06:06Z',
  },
  {
    name: 'FrameLean',
    url: 'https://github.com/zhouycheng/framelean/tree/feat/media-processing',
    desc: 'Shrink a video to a file size you choose.',
    createdAt: '2026-05-06T09:10:24Z',
  },
  {
    name: 'QnadAS',
    url: 'https://github.com/zhouycheng/QandAS',
    desc: 'A WeChat mini program for practicing quiz questions.',
    createdAt: '2026-08-31T15:04:14Z',
  },
  {
    name: 'This website',
    url: 'https://github.com/zhouycheng/personal-space-web',
    desc: 'It’s been a terminal, an island, and a desk.',
    createdAt: '2026-05-27T05:42:59Z',
  },
] as const

// Pick any project by name. Keep its existing position when it's already on the homepage.
export const featuredProject = 'PhrasePerch' satisfies (typeof projects)[number]['name']
export const homeProjects = projects.slice(0, 3)
const featured = projects.find(project => project.name === featuredProject)
if (featured && !homeProjects.includes(featured)) homeProjects[homeProjects.length - 1] = featured
