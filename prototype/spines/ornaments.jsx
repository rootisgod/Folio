const gold = '#ecd19a',
  ivory = '#fcf6e5',
  dark = '#262320'
const repeat = (count, fn) => Array.from({ length: count }, (_, i) => fn(i))
export function Motif({ name, x, y, ink, size = 1 }) {
  return (
    <g
      transform={`translate(${x} ${y}) scale(${size})`}
      stroke={ink}
      strokeWidth=".95"
      fill="none"
      strokeLinejoin="round"
    >
      {name === 'cross' ? (
        <path d="M-1 -11H1V-5H6V-3H1V11H-1V-3H-6V-5H-1Z" fill={ink} strokeWidth=".3" />
      ) : name === 'pediment' ? (
        <path d="M-9 -1L0 -6 9 -1ZM-9 1H9M-8 2v3m4 -3v3m4 -3v3m4 -3v3m4 -3v3M-10 7H10" />
      ) : name === 'fan' ? (
        <>
          <path d="M-10 5a10 10 0 0 1 20 0Z" />
          {repeat(7, (i) => (
            <path key={i} transform={`translate(0 5) rotate(${(i - 3) * 20})`} d="M0 0V-8" />
          ))}
        </>
      ) : name === 'leaf' ? (
        <>
          <path d="M-2 11Q4 0 0-10M1 5Q-9 2-8-6Q0-4 1 5ZM1 0Q0-8 8-8Q8-1 1 0" fill={ink} />
          <path d="M-6 7h12" />
        </>
      ) : name === 'ring' ? (
        <>
          {repeat(3, (i) => (
            <circle key={i} r={2 + i * 2.7} />
          ))}
          <path d="M-10 0H10M0 -10V10" />
        </>
      ) : name === 'shield' ? (
        <>
          <path d="M-7-8Q0-10 7-8V1Q7 6 0 10Q-7 6-7 1Z" />
          <path d="M0-7V7M-5-2H5" />
        </>
      ) : name === 'scroll' ? (
        <>
          <path d="M-8-8H8V8H-8ZM-5-6H5M-5-2H5M-5 2H5M-5 6H5" />
          <path strokeWidth="2.4" d="M-8-11V11M8-11V11" />
        </>
      ) : name === 'diamond' ? (
        <path d="M0-9L9 0 0 9-9 0ZM0-5L5 0 0 5-5 0ZM-11 0H11M0-11V11" />
      ) : (
        <>
          {repeat(4, (i) => (
            <path
              key={i}
              transform={`rotate(${i * 45})`}
              d="M0-10L1.6 -2 0 10-1.6 2Z"
              strokeWidth=".45"
              fill={ink}
            />
          ))}
          <circle r="4.5" />
        </>
      )}
    </g>
  )
}
export function Column({ x, y, height: h, ink, shade }) {
  return (
    <g transform={`translate(${x} ${y})`} fill={shade} stroke={ink} strokeWidth=".9">
      <path d="M-14 1H14V4H-14ZM-11 5Q-5 9 -8 13H8Q5 9 11 5Z" />
      <path d={`M-8 15H8V${h - 6}H-8ZM-10 ${h - 5}H10v3H-10Z`} />
      {repeat(5, (i) => (
        <path key={i} d={`M${i * 3 - 6} 17V${h - 8}`} />
      ))}
      <path d="M-8 10C-16 10-13 5-10 6C-8 7-9 9-11 8M8 10C16 10 13 5 10 6C8 7 9 9 11 8" fill="none" />
    </g>
  )
}
// Offset alternate rows by half a step so the tooling stays centred on thin volumes.
export function Quatrefoils({ w, ink }) {
  const columns = Math.round((w - 3) / 6)
  const rows = repeat(5, (row) => {
    const count = columns - (row % 2)
    return repeat(count, (col) => {
      const x = w / 2 + (col - (count - 1) / 2) * 6
      return `M${x} ${9 + row * 6}m-.7-.7a.74.84 0 1 1 1.4 0a.84.74 0 1 1 0 1.4a.74.84 0 1 1-1.4 0a.84.74 0 1 1 0-1.4Z`
    }).join('')
  })
  return <path d={rows.join('')} fill="none" stroke={ink} strokeWidth=".56" opacity=".78" />
}
export function FineGrid({ w, y, h, ink }) {
  return (
    <g transform={`translate(0,${y})`} stroke={ink} strokeWidth=".58" opacity=".75">
      {repeat(15, (i) => (
        <path key={i} d={`M${i * 5 - 22} 0l${h} ${h}m0 -${h}l-${h} ${h}`} />
      ))}
    </g>
  )
}
export function Texture({ w, h, ink }) {
  return (
    <g opacity=".18" fill="none" stroke={ink} strokeWidth=".5">
      <path d={repeat(14, (i) => `M${i * 4} 0v${h}`).join(' ')} />
      <path d={repeat(Math.ceil(h / 5), (i) => `M0 ${i * 5}h${w}`).join(' ')} />
    </g>
  )
}
// Small, original woodcuts. All coordinates live in a 44 by 48 view box.
export function Scene({ w, y, height, type = 'hill', variant = 0 }) {
  const palette = {
    amber: ['#c28243', '#ffdb85', '#885022', '#5a311e', '#281c16'],
    etch: ['#e9e5d9', '#fffdfc', '#b1afac', '#817d7c', '#454441'],
    dusk: ['#733c36', '#ffcf71', '#b96238', '#793827', '#371918'],
    lake: ['#a2bdc0', '#fff3be', '#658487', '#2e4a53', '#152936'],
    olive: ['#d5b661', '#f8edbe', '#969349', '#536733', '#262d18'],
    sand: ['#c0cfd0', '#fff5dd', '#d2b594', '#985536', '#56382c'],
    hill: ['#c7c09e', '#ffebbe', '#969774', '#5c694a', '#233c34'],
  }[type]
  return (
    <g transform={`translate(0 ${y}) scale(${w / 44} ${height / 48})`}>
      <rect width="44" height="48" fill={palette[0]} />
      <circle cx={12 + (variant % 3) * 9} cy={13} r={7} fill={palette[1]} />
      <path d="M0 13L6 14L13 23L20 19L27 24L37 11L44 18V48H0Z" fill={palette[2]} />
      <path d="M0 17Q9 27 18 26Q30 27 44 37V48H0Z" fill={palette[3]} />
      <path d="M44 22Q17 27 0 46V48H44Z" fill={palette[4]} />
      <g opacity=".65" fill="none" stroke={palette[1]} strokeWidth=".55">
        {repeat(6, (i) => (
          <path key={i} d={`M0 ${30 + i * 2}q7 -6 20 -1`} />
        ))}
      </g>
      {variant % 3 === 1 ? (
        <g fill={palette[4]}>
          <path d="M33 31V10H34V31Z" />
          <path d="M31 11Q35-1 40 17Q35 14 28 18Z" />
        </g>
      ) : null}
    </g>
  )
}
function Marble({ w, h, ink }) {
  return (
    <g stroke={ink} fill="none">
      {repeat(11, (i) => (
        <g key={i} transform={`translate(0 ${i * 26})`}>
          <path
            d={`M-2 18q9 -13 14 -9t8 1q3 -13 13 3l${w - 28} -12M17 10l5 7-3 2 5 6`}
            strokeWidth=".8"
            opacity=".27"
          />
          <path d="M-3 12Q10-2 22 8T56 -3" strokeWidth="6" opacity=".09" />
        </g>
      ))}
    </g>
  )
}
function Windows({ w, y, h, accent }) {
  const ink = ['#a2262b', '#b59037', '#188b72', accent, '#194e77', '#bb3e35']
  return (
    <g transform={`translate(0 ${y}) scale(${w / 40} ${h / 42})`} stroke="#221822" strokeWidth="1.4">
      {[
        'M0 0H19L9 14L0 8Z',
        'M19 0H40L32 8L9 14Z',
        'M40 0V31L26 26Z',
        'M0 8L9 14L32 8L24 24L0 33Z',
        'M0 33L26 23L22 42H0Z',
        'M40 31V42H22L24 24Z',
      ].map((d, i) => (
        <path key={d} d={d} fill={ink[i]} />
      ))}
      <path d="M0 39L40 4M0 16L40 35" fill="none" />
    </g>
  )
}

export function Ornament({
  design,
  book,
  tools,
  variant,
  frame,
  rule,
  motif,
  badge,
  imprint,
  central,
  credit,
  caps,
  bold,
  heading,
  cut,
  light,
  serial,
  printOn,
}) {
  const {
    kind,
    bg,
    fg,
    accent: a,
    w,
    h,
    emblem: mark,
    title,
    author,
    profile: { id },
  } = design
  const { rect, word, along, letter, x, sans, upper, volume } = tools
  const is = (...ids) => ids.includes(id)
  const neutral = printOn(bg),
    inverse = printOn(a)
  const serifCaps = { caps: true, weight: 640, space: 0.42 }
  const heavy = { ...bold, caps: true }
  const sc = (y, height, type) => <Scene {...{ w, y, height, type, variant }} />
  const bottom = (color = fg) => (
    <>
      {rule(h - 26, color, 5, 0.65)}
      {imprint(color)}
    </>
  )
  const bar = (y, size, fill = a, ink = inverse) => (
    <>
      {rect(y, size, fill)}
      {badge(y + size / 2, ink)}
    </>
  )
  switch (kind) {
    case 'temple': {
      const arch = id === 'src'
      return (
        <>
          {rect(0, 4, a)}
          {badge(19, fg)}
          {sc(33, 48, is('lectionary') ? 'amber' : 'dusk')}
          <g fill="#211c1a">
            {arch ? (
              <path d={`M-1 82V47Q${x} 20 ${w + 1} 47V82H${w - 10}V51Q${x} 34 10 51V82Z`} />
            ) : (
              <path d={`M0 81V46H${x - 7}L${x - 3} 81ZM${w} 81V46H${x + 7}L${x + 3} 81Z`} />
            )}
          </g>
          {rect(81, 2, a)}
          {heading(89, author ? h - 76 : h - 34, 16, fg, serifCaps)}
          {credit(h - 70, h - 30, fg)}
          {bottom()}
        </>
      )
    }
    case 'horizon':
      if (is('jmb') && book.scriptures[0] === 'Genesis')
        return (
          <>
            {credit(8, 42, fg, { weight: 660 })}
            {rule(47, fg)}
            {heading(53, 137, 18.5, fg, { caps: true, weight: 550 })}
            {volume && word('Vol. ' + volume, 154, 11, fg)}
            {rule(164, fg)}
            {volume && along(['1–11', '12–36', '37–50'][volume - 1], x, 170, h - 29, 11.6, fg)}
            {imprint(fg)}
          </>
        )
      return (
        <>
          {badge(17, fg)}
          {sc(
            30,
            47,
            is('psalms-worship')
              ? 'olive'
              : is('psalms-lament')
                ? 'lake'
                : is('lgc')
                  ? 'sand'
                  : is('cce', 'bible-knowledge')
                    ? 'dusk'
                    : 'hill'
          )}
          {rect(77, 5, a)}
          {is('jmb') ? rect(82, h - 107, ivory) : null}
          {heading(90, author ? h - 71 : h - 35, 16, fg, { ...bold, weight: 620 })}
          {credit(h - 65, h - 30, fg)}
          {rect(h - 25, 25, is('jmb') ? a : dark)}
          {imprint(ivory)}
        </>
      )
    case 'glow':
      if (is('nacsbt'))
        return (
          <>
            {frame(6, h - 6, fg, 3, 0.7)}
            {repeat(8, (i) => (
              <ellipse key={i} cx={x} cy={48} rx={2 + i * 2} ry={4 + i * 4} fill={a} opacity=".16" />
            ))}
            {motif('cross', 48, fg)}
            {heading(86, author ? h - 70 : h - 38, 15.5, fg, caps)}
            {credit(h - 65, h - 33, fg)}
            {imprint(fg, h - 20)}
          </>
        )
      return (
        <>
          {repeat(8, (i) => (
            <rect
              key={i}
              x={i * 1.6}
              y={i * 4}
              width={w - i * 3.2}
              height={h - i * 8}
              fill={is('epsc') ? '#357bb0' : a}
              opacity=".13"
            />
          ))}
          {motif('diamond', 20, gold)}
          {is('epsc') ? rect(39, 112, '#f9f9f3') : null}
          {heading(45, 151, 16.4, is('epsc') ? a : fg, serifCaps)}
          {credit(158, h - 38, gold, caps)}
          {bottom(gold)}
        </>
      )
    case 'engraved': {
      const grey = is('lcec', 'towbc')
      return (
        <>
          {badge(18, neutral)}
          {sc(33, 53, 'etch')}
          <path
            d={repeat(17, (i) => `M0 ${34 + i * 3}l${w} 2`).join(' ')}
            stroke="#252228"
            strokeWidth=".45"
            opacity=".53"
          />
          {grey ? rect(86, h - 150, a) : null}
          {heading(94, h - 71, 16, is('transforming-series') ? neutral : fg, is('towbc') ? bold : {})}
          {credit(h - 62, h - 28, neutral)}
          {bottom(neutral)}
        </>
      )
    }
    case 'abbey':
      return (
        <>
          {rule(7, a)}
          <path
            d={`M5 58V34Q5 23 ${x} 14Q${w - 5} 23 ${w - 5} 34V58M8 59V36Q8 26 ${x} 18Q${w - 8} 26 ${w - 8} 36V59`}
            fill="none"
            stroke={a}
            strokeWidth=".95"
          />
          {motif(is('accs', 'rcs') ? 'cross' : is('itc') ? 'diamond' : 'fan', 38, a, 0.86)}
          {badge(59, fg, 9.6)}
          {rule(68, a)}
          {central(76, fg, serifCaps)}
          {bottom(fg)}
        </>
      )
    case 'baker':
      return (
        <>
          {frame(5, h - 5, a)}
          {is('bcot') ? <FineGrid w={w} y={1} h={24} ink={fg} /> : rule(9, a)}
          {badge(36, fg)}
          {rule(48, a)}
          {heading(56, h - 96, 17, fg, caps)}
          {rect(h - 90, 15, '#191815')}
          {rect(h - 75, 75, a)}
          {serial(h - 82, ivory)}
          {credit(h - 68, h - 31, inverse)}
          {imprint(inverse)}
        </>
      )
    case 'mosaic': {
      const t = is('wisdom-everyone', 'bible-guide')
      return (
        <>
          {repeat(10, (i) => (
            <rect
              key={i}
              x={i % 2 ? w * 0.37 : 0}
              y={i * 27 - 6}
              width={w * (i % 3 === 1 ? 0.73 : 0.65)}
              height={34}
              fill={[a, fg, '#455553', '#975138'][i % 4]}
              opacity={t ? 0.5 : 0.22}
            />
          ))}
          {bar(13, 25)}
          {frame(49, h - 81, fg, 3, 0.6, t ? ivory : bg)}
          {heading(56, h - 88, 15.5, t ? dark : fg, bold)}
          {rect(h - 69, 44, bg)}
          {credit(h - 66, h - 29, neutral)}
          {rect(h - 25, 25, a)}
          {imprint(inverse)}
        </>
      )
    }
    case 'seal': {
      const plain = is('ptw', 'nbbc'),
        nbc = is('new-bible-commentary')
      return (
        <>
          {!plain ? bar(0, 27, nbc ? a : is('btcb') ? dark : a, nbc ? bg : ivory) : badge(17, fg)}
          {nbc ? rect(27, 21, a) : null}
          <circle
            cx={x}
            cy={48}
            r={13.2}
            stroke={nbc ? gold : a}
            fill={nbc ? '#c78437' : 'none'}
            opacity=".86"
          />
          {motif(
            is('ptw') ? 'shield' : is('nbbc') ? 'leaf' : nbc ? 'pediment' : 'ring',
            48,
            nbc ? ivory : a,
            0.95
          )}
          {heading(70, cut, 16, fg, serifCaps)}
          {credit(h - 74, h - 31, fg)}
          {plain ? rule(h - 26, a) : rect(h - 25, 25, is('btcb') ? dark : a)}
          {imprint(plain ? fg : is('btcb') ? ivory : inverse)}
        </>
      )
    }
    case 'leather':
      if (is('whedon'))
        return (
          <>
            <Texture w={w} h={h} ink={a} />
            {frame(11, h - 11, a, 3)}
            {frame(14, h - 14, a, 5, 0.4)}
            {badge(32, fg, 9)}
            {rule(46, a, 7)}
            {heading(54, h - 79, 15.6, fg, caps)}
            {rule(h - 70, a, 7)}
            {motif('diamond', h - 52, a, 0.76)}
            {imprint(fg, h - 29)}
          </>
        )
      return (
        <>
          <Texture w={w} h={h} ink={a} />
          {[9, 35, h - 83, h - 31].map((y) => (
            <g key={y}>
              {rect(y, 4, '#0005')}
              {rect(y, 0.7, a)}
              {rect(y + 4, 0.7, gold)}
              {rect(y + 1.3, 1, '#fff2')}
            </g>
          ))}
          {badge(25, fg)}
          {frame(47, h - 90, a, 4, 0.7, '#0a080831')}
          {heading(53, h - 97, 15.6, fg, caps)}
          {author ? credit(h - 73, h - 39, fg, caps) : motif('diamond', h - 56, a)}
          {imprint(fg)}
        </>
      )
    case 'cap':
      return (
        <>
          {bar(0, is('ttb') ? 17 : 34)}
          {rect(is('ttb') ? 20 : 37, 1, a)}
          {central(is('ttb') ? 29 : 46, fg, { font: is('ttb') ? sans : undefined, weight: 650, caps: true })}
          {rect(h - 31, 1, a)}
          {is('ttb') ? rect(h - 29, 16, a) : null}
          {is('ttb') ? serial(h - 21, ivory) : motif('diamond', h - 15, fg, 0.86)}
        </>
      )
    case 'marble':
      return (
        <>
          <Marble {...{ w, h }} ink={a} />
          {frame(6, h - 6, a, 4, 0.7)}
          {badge(20, fg)}
          {rule(33, fg, 7)}
          {central(43, fg, { caps: true, space: 0.8, weight: 560 })}
          {imprint(fg)}
        </>
      )
    case 'folio':
      return (
        <>
          {rule(15, a)}
          {badge(29, a)}
          {rule(40, a)}
          {central(51, fg, { caps: true, space: 0.72, weight: 530 })}
          {rule(h - 27, a)}
          {imprint(a)}
        </>
      )
    case 'frame':
      return (
        <>
          {frame(6, h - 6, a, 3, 0.9)}
          {frame(9, h - 9, a, 5, 0.5)}
          {badge(24, fg, 9.5)}
          {rule(38, a)}
          {is('icc', 'lrc', 'jfb') ? (
            <>
              {frame(49, h - 87, a, 7, 0.65, '#0002')}
              {heading(56, h - 96, 15.6, fg, serifCaps)}
              {credit(h - 76, h - 36, fg)}
            </>
          ) : (
            central(48, fg, is('dsb') ? heavy : serifCaps)
          )}
          {imprint(fg, h - 21)}
        </>
      )
    case 'quill':
      return (
        <>
          {bar(4, 36)}
          {heading(51, cut, 16.5, fg, serifCaps)}
          {credit(h - 73, h - 41, fg)}
          <path
            d={`M${x - 7} ${h - 13}q2 -19 16 -25q-2 14 -12 19l-4 8M${x - 6} ${h - 16}l12-16`}
            fill={fg}
            stroke={bg}
            strokeWidth=".6"
          />
          {rect(h - 7, 4, a)}
        </>
      )
    case 'gallery':
      if (id === 'interpretation')
        return (
          <>
            {rect(0, 75, ivory)}
            {rect(48, 29, a)}
            <rect x={x - 7} y={2} height={75} width="14" fill={bg} rx={5} />
            {along('INTERPRETATION', x, 7, 73, 10.5, fg, { weight: 600 })}
            {rect(77, 13, design.profile.band)}
            {rect(90, h - 90, a)}
            {repeat(36, (i) => (
              <ellipse
                key={i}
                cx={(i * 17 + variant) % w}
                cy={95 + ((i * 19) % (h - 96))}
                rx={4 + (i % 4)}
                ry={6 + (i % 5) * 1.5}
                fill={['#964641', '#d59937', '#282330', '#629251', '#123041', '#a0a989'][i % 6]}
                opacity=".63"
              />
            ))}
            {rect(90, h - 90, '#0b0a105c')}
            {heading(96, author ? h - 69 : h - 30, 15.4, fg)}
            {credit(h - 63, h - 23, fg, caps)}
            {imprint(fg, h - 10)}
          </>
        )
      return (
        <>
          {badge(17, fg)}
          {rule(31, a)}
          {heading(39, 141, 17.5, fg, { font: sans, weight: 510 })}
          {credit(146, h - 57, fg)}
          {repeat(6, (i) => (
            <rect
              key={i}
              y={h - 57 + (i % 2) * 3}
              x={(i * w) / 6}
              width={w / 6 + 1}
              height={35}
              fill={[a, '#784d32', '#2b5163', '#b88746', '#6b404a', '#ab7147'][(variant + i) % 6]}
            />
          ))}
          <path d={`M0 ${h - 36}l12 -17 10 15 17 -21 14 26v8H0Z`} fill={a} opacity=".68" />
          {imprint(fg, h - 10)}
        </>
      )
    case 'parchment':
      return (
        <>
          <Marble w={w} h={h} ink={a} />
          {badge(22, fg)}
          {frame(39, h - 65, '#73522b', 3, 1, a)}
          {heading(48, h - 74, 15.7, fg, serifCaps)}
          {credit(h - 60, h - 28, fg)}
          {imprint(fg)}
        </>
      )
    case 'badge':
      return (
        <>
          {rect(0, 6, a)}
          {badge(22, fg)}
          {rule(35, gold)}
          {heading(44, h - 94, 16.8, fg, caps)}
          {rect(h - 82, 82, a)}
          {rect(h - 84, 2, gold)}
          {frame(h - 93, h - 73, gold, x - 9, 0.75, '#c6a260')}
          {serial(h - 83, a)}
          {credit(h - 63, h - 30, fg)}
          {imprint(gold)}
        </>
      )
    case 'slant':
      return (
        <>
          <path d={`M0 0L${w} 0L0 ${h * 0.74}Z`} fill={a} opacity=".5" />
          <path d={`M${w} 0L4 ${h}`} stroke={fg} opacity=".24" strokeWidth=".5" />
          {bar(9, 18)}
          {central(43, fg, bold)}
          {bottom(fg)}
        </>
      )
    case 'type': {
      const greek = is('nigtc')
      const ribbon = greek ? a : bg
      const ink = greek ? ivory : fg
      return (
        <>
          {greek ? rect(53, h - 115, ribbon) : null}
          <g opacity={greek ? 0.42 : 0.12} fill={dark}>
            {repeat(11, (i) => (
              <text
                key={i}
                x={(-i % 4) * 3}
                y={56 + i * 13}
                fontSize="12"
                fontFamily="Georgia"
                fontWeight="bold"
              >
                {greek ? 'ΑΒΓΔΕΖΗ' : mark + ' ' + mark}
              </text>
            ))}
          </g>
          {word(mark, 24, 15, greek ? a : fg, { ...heavy, space: 0.4 })}
          {rule(37, fg)}
          {heading(57, h - 66, 18, ink, { ...heavy, weight: 860 })}
          {credit(h - 57, h - 26, fg, { font: sans })}
          {imprint(fg)}
        </>
      )
    }
    case 'stripe':
      return (
        <>
          {word('Hermeneia', 16, 10, fg, { weight: 680 })}
          {heading(39, cut, 16, fg, { weight: 660 })}
          {credit(h - 78, h - 36, fg)}
          {rect(h - 28, 1.1, a)}
          <rect x={4} width="2" height="30" y={h - 37} fill={a} />
          {imprint(fg)}
        </>
      )
    case 'portrait': {
      const pale = is('sp', 'paul-letters')
      return (
        <>
          {badge(15, pale ? a : fg)}
          {frame(28, 80, pale ? a : '#180f08', 5, 0.8, pale ? '#7e2424' : '#482217')}
          <g transform={`translate(${x} 53)`}>
            {pale ? (
              <>
                <path d="M0-23Q18-14 8 8L0 22Q-18 9-8-9Z" fill="#254061" stroke={gold} />
                {letter(title[0], 0, 0, 18, w - 15, gold)}
              </>
            ) : (
              <>
                <circle cx="0" cy="-8" r="10" fill="#e4ae61" opacity=".68" />
                <path
                  d="M0-12C8-14 6-3 4-2L4 1Q12 3 11 18H-12Q-11 4-4 1V-4Q-8-12 0-12"
                  fill="#241816"
                  stroke={gold}
                  strokeWidth=".65"
                />
                <path d="M-10 3L0 7 10 3 9 13 0 16-9 13Z" fill={gold} />
              </>
            )}
          </g>
          {heading(89, author ? h - 73 : h - 33, 15.5, fg, { weight: 610 })}
          {credit(h - 66, h - 26, fg)}
          {imprint(fg)}
        </>
      )
    }
    case 'initial':
      return (
        <>
          {badge(16, fg)}
          {rule(28, a)}
          {heading(37, 133, 15.2, fg, serifCaps)}
          <path d={`M0 144H${w}v15H${x + 7}q1 17-10 24l-4-6q5 -4 3-18H0Z`} fill={a} opacity=".88" />
          {credit(186, h - 29, fg)}
          {imprint(fg)}
        </>
      )
    case 'stone':
      return (
        <>
          <Marble w={w} h={h} ink={fg} />
          <rect width={w * 0.3} height={h} fill="#0002" />
          {bar(10, 24)}
          {heading(45, h - 93, 17, fg, caps)}
          {rect(h - 83, 53, a)}
          {credit(h - 79, h - 34, inverse, { font: sans })}
          {imprint(fg)}
        </>
      )
    case 'lace':
      return (
        <>
          {is('ellicott') ? <FineGrid w={w} y={7} h={33} ink={a} /> : badge(21, fg)}
          {rule(46, a)}
          {heading(53, h - 93, 16, fg, serifCaps)}
          {rule(h - 85, a)}
          {serial(h - 75, fg)}
          {credit(h - 64, h - 38, fg)}
          <g transform={`translate(0 ${h - 26})`} fill="none" stroke={a} strokeWidth=".85">
            {repeat(7, (i) => (
              <circle key={i} cx={i * 9 - 5} r="6.3" />
            ))}
            <path d={`M0-7h${w}M0 7h${w}`} />
          </g>
          {imprint(fg, h - 10)}
        </>
      )
    case 'glass':
      return (
        <>
          {badge(16, fg)}
          <Windows {...{ w, y: 30, h: is('wbs') ? 24 : 52, accent: a }} />
          {heading(is('wbs') ? 70 : 90, author ? h - 79 : h - 38, 16, fg, caps)}
          {rect(h - 70, 70, is('wbs') ? bg : '#19181a')}
          {credit(h - 63, h - 27, ivory, { font: sans })}
          {imprint(ivory)}
        </>
      )
    case 'sprig':
      return (
        <>
          {motif('leaf', 25, a, 1.38)}
          {heading(53, author ? h - 83 : h - 65, 16, is('feasting') ? a : fg, { weight: 620 })}
          {credit(h - 76, h - 35, fg)}
          {rule(h - 31, fg)}
          {imprint(fg, h - 20)}
          {rect(h - 8, 8, fg)}
        </>
      )
    case 'triptych':
      return (
        <>
          {badge(16, fg)}
          {rule(30, a)}
          {heading(38, 132, 16, fg, serifCaps)}
          {rect(142, 6, a)}
          {repeat(3, (i) => (
            <g key={i} transform={`translate(${(w * i) / 3},150)`}>
              <Scene
                w={w / 3 - 0.5}
                y={0}
                height={24}
                type={['lake', 'sand', 'olive'][i]}
                variant={variant + i}
              />
            </g>
          ))}
          {is('ttc') ? rect(175, h - 175, a) : null}
          {credit(181, h - 26, is('ttc') ? ivory : fg)}
          {imprint(is('ttc') ? ivory : fg)}
        </>
      )
    case 'screen':
      return (
        <>
          {rect(0, 63, a)}
          <path
            d={repeat(7, (i) => `M-3 ${i * 5 + 3}Q${x} ${i * 4 + 42} ${w + 3} ${i * 3 + 30}`).join(' ')}
            stroke={bg}
            fill="none"
            strokeDasharray="1.2 2"
            strokeWidth="1.4"
          />
          {badge(78, fg)}
          {heading(94, author ? h - 73 : h - 29, 15.9, fg, bold)}
          {credit(h - 69, h - 29, fg)}
          {imprint(fg)}
        </>
      )
    case 'vista': {
      const top = is('living', 'henry-complete', 'holman-concise')
      const scene = ['lake', 'dusk', 'sand', 'olive'][variant % 4]
      return (
        <>
          {top
            ? sc(0, 37, scene)
            : is('be')
              ? word('BE', 21, 24, a, { weight: 560 })
              : bar(7, 23, is('reading') ? fg : a, printOn(is('reading') ? fg : a))}
          {rule(40, a, 0, 1)}
          {heading(52, author ? h - 93 : h - 54, 16.9, fg, top ? serifCaps : bold)}
          {credit(h - 87, h - 51, fg)}
          {rect(h - 45, 2, a)}
          {sc(h - 43, 43, is('preacher') ? 'amber' : is('be') ? 'hill' : scene)}
        </>
      )
    }
    case 'chevron':
      return (
        <>
          {rule(9, fg)}
          {badge(21, fg)}
          {rule(33, fg)}
          {heading(41, 118, 15.2, fg, caps)}
          {['#f4d510', '#bace34', '#4a9e39', '#137853', a, '#151938'].map((color, i) => (
            <path
              key={i}
              d={`M0 ${125 + i * 6}L${x} ${137 + i * 6}L${w} ${125 + i * 6}`}
              fill="none"
              strokeWidth="7"
              stroke={color}
            />
          ))}
          {credit(178, h - 22, fg)}
          {imprint(fg)}
        </>
      )
    case 'lava':
      return (
        <>
          {heading(13, 104, 20, fg, { ...heavy, weight: 850 })}
          {rect(116, h - 116, a)}
          {repeat(22, (i) => (
            <circle
              key={i}
              cx={(i * 13) % w}
              cy={122 + ((i * 19) % (h - 124))}
              r={(i % 5) + 2}
              fill={i % 2 ? '#6c110f' : '#f8aa43'}
              opacity=".27"
            />
          ))}
          {credit(137, h - 40, ivory, bold)}
          {badge(h - 19, ivory)}
        </>
      )
    case 'spectrum':
      return (
        <>
          {badge(18, fg)}
          {heading(41, 125, 16, fg, { ...caps, weight: 700 })}
          {is('wesley', 'lenski') ? (
            <>
              {rect(135, 28, '#268456')}
              {rect(165, 29, a)}
              <path
                d={`M0 160Q${x} 174 ${w} 147M${x} 131L${x + 6} 188`}
                stroke={ivory}
                strokeWidth="7"
                fill="none"
              />
            </>
          ) : (
            <>
              {['#c54647', '#d99236', '#773d64', '#295580', '#599543'].map((c, i) => (
                <path key={c} d={`M0 ${129 + i * 9}h${w}v11H0Z`} fill={c} />
              ))}
              {motif('cross', 151, ivory, 1.5)}
            </>
          )}
          {credit(is('wesley', 'lenski') ? 196 : 183, h - 24, fg)}
          {imprint(fg)}
        </>
      )
    case 'cameo': {
      const spur = id === 'spurgeon'
      return (
        <>
          {rect(40, h - 83, spur ? '#3e3e41' : '#ffffff0a')}
          <g opacity=".32" transform={`translate(${x} 120)`}>
            <ellipse cy="7" rx={x - 3} ry="66" fill="none" stroke={spur ? fg : a} />
            <path
              d="M-2-45Q10-50 13-39L14-24 10-9 5-1Q18 9 23 41Q0 80-20 50L-11 4Q-2 0-10-10L-12-28Q-12-43-2-45"
              fill={spur ? fg : a}
            />
            <path d="M-13-27L0-37 10-40M-5 1L6 8 0 45" fill="none" stroke={bg} strokeWidth="2" />
          </g>
          {badge(21, spur ? '#ed7b70' : fg)}
          {rule(38, a, 0, 1)}
          {heading(48, author ? h - 94 : h - 56, 16, fg, { caps: true, weight: 700 })}
          {credit(h - 88, h - 47, fg, caps)}
          {rect(h - 43, 1.2, a)}
          {imprint(fg, h - 23)}
          {rect(h - 5, 5, a)}
        </>
      )
    }
    case 'ribbon':
      return (
        <>
          {badge(19, fg)}
          {rule(31, a)}
          {heading(42, 137, 16.6, fg, is('walvoord') ? heavy : serifCaps)}
          <path d={`M0 145h${w - 9}l8 14-8 14H0Z`} fill={a} />
          <path d={`M${w - 7} 145h7v27Z`} fill={a} opacity=".45" />
          {word(is('everett') ? 'NOTES' : mark, 158, 8.5, inverse, upper)}
          {credit(179, h - 25, fg)}
          {imprint(fg)}
        </>
      )
    case 'scroll':
      return (
        <>
          {rect(4, 5, '#c36b58')}
          {badge(25, fg)}
          {rule(38, a)}
          {heading(50, 138, 17, fg, caps)}
          {rect(147, 34, a)}
          {repeat(8, (i) => (
            <rect
              key={i}
              x={(i * w) / 8}
              y={165 + ((i * 7) % 10)}
              height={15}
              width={w / 8 + 0.2}
              fill={bg}
            />
          ))}
          {motif('scroll', 175, fg, 1.15)}
          {credit(194, h - 25, fg)}
          {imprint(fg)}
        </>
      )
    case 'silhouette':
      return (
        <>
          <Texture w={w} h={h} ink={a} />
          <rect x="4" y="0" width="9" height="32" fill={a} />
          {along(mark, 8.6, 3, 30, 6.5, ivory, upper)}
          <g opacity=".38" transform={`rotate(-9,${x},108)`}>
            {motif(book.scriptures[0] === 'James' ? 'cross' : variant % 2 ? 'leaf' : 'ring', 110, a, 3)}
          </g>
          {heading(51, author ? h - 65 : h - 40, 18, fg, heavy)}
          {credit(h - 61, h - 28, fg, caps)}
          {imprint(fg)}
        </>
      )
    case 'rings':
      return (
        <>
          <g fill="none" stroke={a} strokeWidth=".68" opacity=".65">
            {repeat(12, (i) => (
              <circle key={i} cx="1" cy={h / 2} r={i * 8 + 22} />
            ))}
          </g>
          {badge(19, '#efb281')}
          {rect(57, h - 109, ivory)}
          {heading(65, h - 59, 16, bg, heavy)}
          {credit(h - 46, h - 22, fg)}
          {imprint(fg, h - 11)}
        </>
      )
    default:
      throw Error('Unknown reference layout ' + kind)
  }
}
