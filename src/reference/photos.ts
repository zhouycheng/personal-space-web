export interface Photo {
  w: number
  h: number
  caption: string
  alt: string
  full: string
  md: string
  sm: string
}

export const PHOTOS: Photo[] = [
  {
    w: 1600,
    h: 900,
    caption: 'Under the canopy',
    alt: 'Sunlight filters through green leaves and a tangle of overhead branches.',
    full: '0fba546097e583a218f061ef60c79a43ac3106c7fb35ac4b46f6a4d280ac22f2',
    md: 'ed160c195d9943fd84ee69c8b29a0f9026fded9babedc72a40a4d1ca2334b11a',
    sm: '430de158a5d554e88fd1723d576227b2b582052ca356e9a4a9749649a7f910ce',
  },
  {
    w: 1600,
    h: 1200,
    caption: 'At the competition desk',
    alt: 'A competitor works at a keyboard during a mobile app development event.',
    full: '58295e27abf94b334adf527a946617d74c10b1ab536897eef0bf1cb44f8e5cd8',
    md: '3b24cc1bca6c5d9bca8476ad639e91a80312a0331c14a5e3a9dcdc98b76de2ac',
    sm: '00b4b2bc38a1b960f0a4e0aaa90c17f8e034641cee03b7e63dec01593f4c1e49',
  },
  {
    w: 900,
    h: 1600,
    caption: 'Potala Palace from the window',
    alt: 'The white walls of the Potala Palace stand against bare mountain ridges beyond a window.',
    full: '9c33bcfeb3dc9e721378f755bd4659713073289e3173e8d6b1c60917a75c8a71',
    md: 'd80851f180454681be21f26482632bb646b5ddc526a18c1c7c6aaf6cbf324406',
    sm: 'd9a551841504f086b579a473a1da67ce37ca011a15bccf7719a12d03a1b87324',
  },
  {
    w: 1600,
    h: 1200,
    caption: 'On the ridge',
    alt: 'A hiker in a black cap looks out over a mountain ridge.',
    full: '32e1017e85766b0ca48c65afcbaeae2ff3b34fed4b5664b5ea8f5ae8d252be4c',
    md: '756a7db0fa279553b861e06bd51bb545ae1657fecda482ffa50fe63a9bcc1a50',
    sm: 'c6ff164c7183390618f7d2758d479caf09f231318780f9e3fc215a8dc94c59b0',
  },
  {
    w: 1600,
    h: 722,
    caption: 'Evening by the river',
    alt: 'People lean on a riverside railing beneath an orange bridge in the evening light.',
    full: '96ec0c27b1ea3fdd4142873f837c0d125166d3ca209f702235a18f6f2673256c',
    md: 'd53f0676155c055c62c2fd87994fb4a60e32da55b5e79975e22bc087cdee12b9',
    sm: '653c210d80b7287fac026189648e80a66a5d5e86a7c49832e06184c7a6a6626b',
  },
  {
    w: 900,
    h: 1600,
    caption: 'From the stands',
    alt: 'A blue glow stick lights up the foreground at a skills competition.',
    full: 'c07b6745f4087e18e4c01fd6997d8fcb23525377406e166a619f3a1231063168',
    md: 'aea523b5d74a4984222c651f12999f6e4bfdfc1b28fc00784ab276eaa2bfedde',
    sm: '7db8b8d6c65b09af7c3ceb5a11146bb39b2ca396fd3ba27fdc3ece61790ce916',
  },
  {
    w: 1600,
    h: 900,
    caption: 'Potala Palace, Lhasa',
    alt: 'A traveler sits cross-legged in front of the Potala Palace. Both are reflected in the water.',
    full: '25b2e6701cdf9b5865cee816d87de738a3066a7938a04222e9c6ed19414daaaa',
    md: 'df908815da8bb7133a0484d03884b62bb54add9c955af6d1f5b9e05949188439',
    sm: 'f9d9ed11ccb28bda3424df53dcd37dcd058839a4a66edf312fa5a51464a0afc8',
  },
]
export const photoUrl = (p: Photo, size: 'full' | 'md' | 'sm' = 'full') =>
  `/roll/${p[size]}.webp`

/* thumbnails for the pile; the lightbox loads the full size */
export const srcset = (p: Photo) =>
  `${photoUrl(p, 'sm')} 480w, ${photoUrl(p, 'md')} 800w, ${photoUrl(p)} ${p.w}w`
export const label = (p: Photo) => `Open photo: ${p.alt}`
