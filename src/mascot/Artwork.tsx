import { useId } from 'react'

export type Model = 'xp' | 'aqua' | 'mobile'
type Point = readonly [number, number]
type Polygon = readonly Point[]

// Draw a stair-stepped edge along the short axis. This leaves the artwork
// crisp at the small header size while retaining the metallic gradients.
function edge(points: Polygon, close = true) {
  let [x, y] = points[0]
  let d = `M${x} ${y}`
  for (const [a, b] of [...points.slice(1), ...(close ? [points[0]] : [])]) {
    const dx = a - x,
      dy = b - y
    const horizontal = Math.abs(dx) > Math.abs(dy)
    const n = Math.round(Math.min(Math.abs(dx), Math.abs(dy)) / 1.55)
    for (let i = 1; i <= n; i++) {
      const h = 'H' + Math.round(x + ((horizontal ? i - 0.5 : i) * dx) / n)
      const v = 'V' + Math.round(y + ((horizontal ? i : i - 0.5) * dy) / n)
      d += horizontal ? h + v : v + h
    }
    d += horizontal ? 'H' + a : 'V' + b
    x = a
    y = b
  }
  return d + (close ? 'Z' : '')
}

const forms = {
  xp: {
    view: '2 1 103 99',
    body: [
      [5, 32],
      [11, 26],
      [50, 10],
      [56, 10],
      [93, 23],
      [98, 31],
      [98, 76],
      [39, 97],
      [29, 92],
      [5, 78],
    ],
    front: [
      [31, 44],
      [39, 40],
      [91, 23],
      [97, 31],
      [97, 77],
      [39, 96],
      [31, 90],
    ],
    side: [
      [7, 33],
      [27, 40],
      [26, 88],
      [7, 77],
    ],
    top: [
      [9, 31],
      [51, 11],
      [56, 11],
      [84, 22],
      [29, 39],
    ],
    trim: [
      [9, 31],
      [29, 40],
      [35, 40],
      [87, 23],
    ],
    strip: [
      [35, 42],
      [31, 45],
      [31, 89],
      [36, 93],
    ],
    eyes: [
      [50, 53],
      [76, 46],
    ],
    mouth: [
      [59, 57],
      [65, 58],
      [70, 56],
      [73, 52],
    ],
    blush: [
      [45, 61],
      [83, 52],
    ],
    flag: [
      [85, 40],
      [85, 5],
      [88, 5],
      [102, 9],
      [102, 20],
      [91, 18],
      [91, 40],
    ],
    post: [
      [87, 38],
      [87, 7],
      [100, 10],
    ],
    highlight: [
      [88, 7],
      [100, 10],
    ],
    slot: [
      [41, 71],
      [90, 58],
      [94, 78],
      [45, 92],
      [41, 89],
    ],
    letter: [
      [47, 72],
      [87, 62],
      [93, 84],
      [47, 95],
    ],
    fold: [
      [48, 73],
      [70, 81],
      [87, 63],
    ],
    seams: [
      [48, 93],
      [60, 80],
      [70, 81],
      [75, 76],
      [91, 83],
    ],
    colors: ['#978f95', '#6f7075', '#5d5961', '#36373c', '#47434a', '#24242a', '#a59faa', '#d0c8d3'],
  },
  aqua: {
    view: '2 2 135 110',
    body: [
      [17, 34],
      [22, 29],
      [63, 13],
      [70, 13],
      [122, 26],
      [126, 32],
      [126, 81],
      [87, 109],
      [81, 109],
      [17, 94],
    ],
    front: [
      [19, 34],
      [80, 44],
      [83, 48],
      [83, 106],
      [19, 92],
    ],
    side: [
      [84, 44],
      [121, 28],
      [125, 32],
      [125, 81],
      [85, 106],
    ],
    top: [
      [22, 32],
      [64, 15],
      [70, 15],
      [119, 25],
      [82, 43],
    ],
    trim: [
      [21, 33],
      [82, 44],
      [119, 26],
    ],
    strip: [
      [23, 33],
      [81, 44],
      [83, 47],
      [83, 105],
    ],
    eyes: [
      [36, 53],
      [60, 58],
    ],
    mouth: [
      [40, 64],
      [44, 69],
      [49, 70],
      [52, 66],
    ],
    blush: [
      [29, 62],
      [64, 71],
    ],
    flag: [
      [110, 54],
      [110, 5],
      [116, 5],
      [134, 10],
      [134, 27],
      [118, 25],
      [118, 52],
    ],
    post: [
      [113, 50],
      [113, 7],
      [131, 12],
    ],
    highlight: [
      [112, 7],
      [128, 11],
    ],
    slot: [
      [18, 67],
      [65, 79],
      [67, 99],
      [18, 89],
    ],
    letter: [
      [21, 70],
      [63, 80],
      [53, 108],
      [4, 91],
    ],
    fold: [
      [21, 71],
      [34, 88],
      [62, 81],
    ],
    seams: [
      [6, 90],
      [29, 84],
      [34, 88],
      [41, 86],
      [51, 102],
    ],
    colors: ['#798ca1', '#526072', '#313948', '#191f2b', '#353b48', '#151820', '#879cb9', '#cfebff'],
  },
  mobile: {
    view: '3 3 91 81',
    body: [
      [5, 26],
      [43, 8],
      [84, 25],
      [86, 27],
      [86, 63],
      [39, 81],
      [5, 67],
    ],
    front: [
      [7, 28],
      [39, 40],
      [39, 79],
      [7, 66],
    ],
    side: [
      [41, 41],
      [83, 26],
      [85, 29],
      [85, 61],
      [41, 78],
    ],
    top: [
      [8, 26],
      [43, 9],
      [81, 25],
      [39, 40],
    ],
    trim: [
      [8, 26],
      [39, 40],
      [78, 25],
    ],
    strip: [
      [39, 40],
      [39, 78],
    ],
    eyes: [
      [15, 45],
      [29, 50],
    ],
    mouth: [
      [17, 56],
      [20, 60],
      [25, 61],
      [28, 59],
    ],
    blush: [
      [11, 53],
      [32, 60],
    ],
    flag: [
      [69, 35],
      [69, 5],
      [91, 5],
      [91, 18],
      [76, 18],
      [76, 35],
    ],
    post: [
      [71, 33],
      [71, 8],
      [88, 8],
    ],
    highlight: [
      [72, 8],
      [89, 8],
    ],
    slot: [
      [44, 51],
      [79, 38],
      [84, 48],
      [48, 64],
    ],
    letter: [
      [44, 53],
      [79, 40],
      [91, 61],
      [55, 78],
    ],
    fold: [
      [45, 56],
      [69, 60],
      [79, 42],
    ],
    seams: [
      [56, 75],
      [62, 59],
      [69, 60],
      [73, 55],
      [89, 60],
    ],
    colors: ['#9994a0', '#67636f', '#47424d', '#211f28', '#565061', '#2a2634', '#90899d', '#dad4e5'],
  },
} as const

export function Artwork({ model }: { model: Model }) {
  const g = forms[model]
  const id = useId().replace(/[^a-z0-9_-]/gi, '')
  const paint = (name: string) => `url(#${id}-${name})`
  const black = '#080713'
  const aqua = model === 'aqua',
    mobile = model === 'mobile'
  const eyes = aqua ? 5.5 : mobile ? 3.6 : 4.3
  const [a, b, c, d, e, f, h, i] = g.colors
  const gradients = {
    top: [a, b],
    side: [c, d],
    face: [e, f],
    trim: [i, h],
    post: ['#ff464c', '#eb0104', '#ba0003'],
    paper: ['#ffdda0', '#fffef2', '#fff6d3', '#dfbf85'],
    metal: [h, f, c],
  }
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox={g.view}
      xmlns="http://www.w3.org/2000/svg"
      width="100%"
      height="100%"
      className={`bb-art bb-${model}`}
    >
      <defs>
        {Object.entries(gradients).map(([name, stops]) => (
          <linearGradient key={name} id={`${id}-${name}`} x2="38%" y2="100%">
            {stops.map((color, n) => (
              <stop key={color} offset={n / (stops.length - 1)} stopColor={color} />
            ))}
          </linearGradient>
        ))}
      </defs>
      <g strokeLinejoin="round">
        <path d={edge(g.body)} fill={black} stroke={black} strokeWidth="2.4" />
        <path d={edge(g.side)} fill={paint('side')} />
        <path d={edge(g.front)} fill={paint('face')} />
        <path d={edge(g.strip, false)} stroke={h} strokeWidth="2" fill="none" />
        <g className="bb-head">
          <path d={edge(g.top)} fill={paint('top')} stroke={black} strokeWidth="1.7" />
          <path d={edge(g.trim, false)} stroke={paint('trim')} strokeWidth="2" fill="none" />
          {mobile && <path d="M34 22h5v-2h5v2h2v3h-5v1h-7z" fill="#fff0e6" />}
          <g className="bb-lids">
            {g.eyes.map(([x, y], n) => (
              <g key={x} transform={`translate(${x},${y})`}>
                <g className="bb-eye">
                  <path
                    d={edge([
                      [-eyes, -eyes + 1],
                      [-eyes + 2, -eyes - 1],
                      [eyes - 1, -eyes - 1],
                      [eyes, -eyes + 1],
                      [eyes, eyes - 1],
                      [eyes - 2, eyes + 1],
                      [-eyes + 1, eyes + 1],
                      [-eyes, eyes - 1],
                    ])}
                    fill="#fff"
                    stroke="#17141f"
                    strokeWidth="1.1"
                  />
                  <path d={`M${1 - eyes} ${eyes - 1}h${eyes + 1}`} stroke="#e4e5f2" strokeWidth="2" />
                </g>
                <path
                  className="bb-brow"
                  d={n === 0 ? 'M-6 -7h4v-3h8' : 'M-5 -10h7v2h5'}
                  fill="none"
                  opacity="0"
                  stroke="#fff7da"
                  strokeWidth="2.5"
                />
              </g>
            ))}
          </g>
          <g className="bb-mouth">
            <path d={edge(g.mouth, false)} fill="none" stroke="#fff" strokeWidth={mobile ? 2.6 : 2.3} />
          </g>
          {!mobile &&
            g.blush.map(([x, y]) => (
              <g key={x}>
                <rect x={x - 3} y={y - 1.6} width="6" height="3.2" fill="#e14b5a" />
                <rect x={x - 3} y={y - 1.6} width="3" height="1.5" fill="#ff919a" />
              </g>
            ))}
        </g>
        <g className="bb-slot">
          <path d={edge(g.slot)} fill="#05030a" stroke={black} strokeWidth="2" />
        </g>
        <g className="bb-letter">
          <path d={edge(g.letter)} fill={paint('paper')} stroke={black} strokeWidth="1.95" />
          <path
            d={edge(g.seams, false)}
            fill="none"
            stroke="#bd884d"
            strokeOpacity={aqua ? 0.57 : 0.22}
            strokeWidth="1.5"
          />
          <path
            d={edge(g.fold, false)}
            fill="none"
            stroke={aqua ? '#ad8549' : '#93502c'}
            strokeWidth="1.65"
          />
        </g>
        <g className="bb-door" opacity="0">
          <path d={edge(g.slot)} fill={paint('metal')} stroke={black} strokeWidth="2" />
          <path d={edge(g.slot.slice(0, 2), false)} stroke={h} strokeWidth="1.5" fill="none" />
        </g>
        <g className="bb-flag">
          <path d={edge(g.flag)} fill={paint('post')} stroke={black} strokeWidth="2.4" />
          <path d={edge(g.post, false)} stroke="#ff7976" strokeWidth="1.5" fill="none" />
          <path d={edge(g.highlight, false)} stroke="#ffded2" strokeWidth="1.8" fill="none" />
        </g>
      </g>
    </svg>
  )
}
