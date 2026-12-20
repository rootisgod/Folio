import { Motif, Column, Ornament, Scene, FineGrid, Quatrefoils, Texture } from './ornaments.jsx'
import { romanVolumes, volumeOf } from './registry.js'

const gold = '#ecd19a',
  ivory = '#fcf6e5',
  charcoal = '#252220'
// Use the lighter or darker ink on a label according to the label itself.
// Details can use the reference palette even where gold alone would be hard to read.
export function printOn(colour) {
  const [r, g, b] = colour
    .slice(1)
    .match(/../g)
    .map((n) => parseInt(n, 16) / 255)
  const light = [r, g, b].map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4))
  return light[0] * 0.2126 + light[1] * 0.7152 + light[2] * 0.0722 > 0.178 ? '#171b1c' : '#fffcf1'
}
export function ReferenceArt({ design, book, tools }) {
  const {
    kind,
    bg,
    fg,
    accent: a,
    w,
    h,
    emblem: mark,
    press,
    title,
    author,
    profile: { id, band },
  } = design
  const { rect, word, letter, along, x, sans, upper, volume } = tools
  const is = (...ids) => ids.includes(id)
  const light = printOn(bg) === '#171b1c'
  const frame = (y, end, ink = a, inset = 4, stroke = 0.85, fill = 'none') => (
    <rect
      x={inset}
      y={y}
      width={w - 2 * inset}
      height={end - y}
      fill={fill}
      stroke={ink}
      strokeWidth={stroke}
    />
  )
  const rule = (y, ink = a, inset = 5, weight = 0.85) => (
    <rect x={inset} y={y} width={w - inset * 2} height={weight} fill={ink} />
  )
  const motif = (name, y, color = a, size = 1) => <Motif name={name} x={x} y={y} ink={color} size={size} />
  const badge = (y = 18, ink = fg, size = 10.5) => word(mark, y, size, ink, { ...upper, space: 0.45 })
  const imprint = (ink = fg, y = h - 14) =>
    word(press, y, press.length > 1 ? 9.5 : 14, ink, { weight: 760, space: 0.25 })
  const heading = (start, end, size = 16, ink = fg, options = {}) =>
    along(title, x, start, end, size, ink, { weight: 660, ...options })
  const credit = (top, end, ink = fg, options = {}) =>
    along(author, x, top, end, 10.6, ink, { weight: 550, ...options })
  const caps = { caps: true, space: 0.55, weight: 580 }
  const bold = { font: sans, weight: 790 }
  const cut = author ? h - 82 : h - 46
  const central = (start = 37, ink = fg, options = caps) => (
    <>
      {heading(start, cut, 16.4, ink, options)}
      {credit(h - 75, h - 32, ink, { font: sans })}
    </>
  )
  const serial = (pos, ink = fg) =>
    volume > 0 ? word(String(volume), pos, 12, ink, { weight: 700 }) : motif('star', pos, ink, 0.74)
  const variant = book.previewIndex ?? book.hash
  switch (kind) {
    case 'wiersbe': {
      const range = book.previewStyle ? title.split(/\s*–\s*/) : book.scriptures
      const first = range[0],
        last = range.at(-1)
      return (
        <>
          {word('THE BIBLE', 9, 7.2, fg, caps)}
          {along('EXPOSITION', x + 6, 18, 91, 12.5, fg, caps)}
          {along('COMMENTARY', x - 7, 18, 91, 12, fg, caps)}
          {first && word(book.rank < 39 ? 'OLD TESTAMENT' : 'NEW TESTAMENT', 101, 6.8, fg, upper)}
          {rect(109, 33, a)}
          {first && last !== first ? (
            <>
              {word(first + ' –', 121, 9, printOn(a), caps)}
              {word(last, 131, 9, printOn(a), caps)}
            </>
          ) : (
            word(first || mark, 126, 10, printOn(a), upper)
          )}
          {rect(142, h - 142, fg)}
          {along('Wiersbe', x, 150, h - 29, 16, bg, { caps: true, space: 1.7 })}
          {rule(h - 24, bg)}
          {imprint(bg)}
        </>
      )
    }
    case 'tyndale': {
      // The coloured IVP set places the title and author on two common baselines.
      const number = volume ? String(volume) : design.profile.testament
      const tall = title.length > 20 && title.includes(' ')
      return (
        <>
          <rect x={x - 5.4} y="11" width="10.8" height="27.5" rx=".6" fill={a} />
          {letter(mark, x, 24.8, 7.7, 24.5, bg, { vertical: true, space: 0.7, weight: 760 })}
          {word(number, 48, 11.2, fg, { weight: 650 })}
          {rule(55, a, Math.max(5, w * 0.21), 0.85)}
          {tall
            ? heading(61, author ? 155 : h - 49, 13.5, fg, { ...caps, weight: 620 })
            : letter(title, x, 61, 13.4, author ? 95 : h - 108, fg, {
                vertical: true,
                start: true,
                caps: true,
                weight: 590,
                space: 0.25,
              })}
          {letter(author, x, h - 78, 10, 37, fg, {
            vertical: true,
            caps: true,
            weight: 610,
            space: 0.15,
            start: true,
          })}
          {rule(h - 36, a, Math.max(5, w * 0.21), 0.75)}
          {book.textVolume ? (
            <>
              {frame(h - 31, h - 16, a, 5, 0.6, a)}
              {word('TEXT', h - 23, 9, bg, upper)}
            </>
          ) : (
            <>
              <path d={`M${x - 5} ${h - 29}q5 -8 11 2q-8 -5 -11 -2`} fill="#df6150" />
              {word('IVP', h - 23, 9.5, fg, { weight: 760 })}
              {rule(h - 18, a, x - 6, 0.65)}
            </>
          )}
          <ellipse cx={x} cy={h - 9} rx={5.5} ry={3.5} fill="none" stroke={a} strokeWidth=".6" />
          <path d={`M${x - 3} ${h - 10}l3 1 3-1v2l-3 1-3-1Z`} fill={a} />
        </>
      )
    }
    case 'column':
      return (
        <>
          {id === 'pntc' ? (
            <>
              {rect(0, 76, a)}
              <Column x={x} y={6} height={46} ink="#a7cbe4" shade="#42698f" />
              {badge(63, '#dfecf4', 10)}
              {rect(75, 1, '#bda466')}
            </>
          ) : (
            <Column x={x} y={27} height={h - 60} ink={a} shade="#efe2ce" />
          )}
          {heading(id === 'pntc' ? 81 : 36, author ? h - 79 : h - 45, 16.5, fg, {
            caps: id === 'pntc',
            weight: 610,
          })}
          {credit(h - 72, h - 34, fg, { ...caps, space: 0.32 })}
          {rule(h - 30, a)}
          {motif('pediment', h - 19, fg, 0.68)}
          {word(id === 'pntc' ? 'Eerdmans' : press, h - 8, 6.8, fg, { weight: 660 })}
        </>
      )
    case 'everyone':
      return (
        <>
          {credit(9, 51, a, { font: sans, weight: 710 })}
          {title.length > 12 ? (
            <>
              {heading(57, h - 52, 14.7, fg, { ...bold, caps: true })}
              {word('for everyone', h - 37, 8, a, { font: sans, weight: 600 })}
            </>
          ) : (
            along(title + ' for Everyone', x, 58, h - 31, 15.4, fg, { ...bold, caps: true })
          )}
          {imprint(a)}
        </>
      )
    case 'ivp':
      return (
        <>
          {rect(0, 17, a)}
          {word('IVP', 5.5, 7.4, bg, upper)}
          {word('NTC', 12.5, 7.4, bg, upper)}
          {credit(21, 78, fg, { ...upper, weight: 550 })}
          {rect(82, 13, band)}
          {word(volume || mark, 88.6, 10, bg, upper)}
          {rect(95, h - 144, fg)}
          {heading(102, h - 56, 13.2, bg, { ...upper, weight: 530, space: 1.15 })}
          {rule(h - 48, fg, 0, 0.6)}
          {word('IVP', h - 18, 11, fg)}
          {rule(h - 24, band, x - 6, 0.85)}
          {word('ACADEMIC', h - 10, 5, fg, upper)}
        </>
      )
    case 'holman':
      return (
        <>
          <Texture w={w} h={h} ink={a} />
          {word('NIV', 15, 12, a)}
          {word('BASED', 25, 7, a, caps)}
          {rect(35, 34, band)}
          {rect(35, 0.8, a)}
          {rect(68, 0.8, a)}
          {word('HOLMAN', 42, 8.8, a, caps)}
          {word(id === 'hntc' ? 'New Testament' : 'Old Testament', 53, 10, fg, { italic: true })}
          {word('COMMENTARY', 63, 7, a, caps)}
          {heading(78, h - 75, 19, fg, { italic: true, weight: 540 })}
          {rect(h - 67, 15, band)}
          {rect(h - 67, 0.7, a)}
          {rect(h - 52, 0.7, a)}
          {word('Anders', h - 59, 10, a)}
          {volume && word('VOL. ' + volume, h - 42, 8.6, fg, caps)}
          {imprint(a, h - 20)}
        </>
      )
    case 'anchor':
      return (
        <>
          {word('THE', 11, 7.5, fg, caps)}
          {word('ANCHOR', 20, 9, fg, caps)}
          {word('BIBLE', 29, 8.5, fg, caps)}
          {heading(45, h - 106, 16.7, fg, caps)}
          {credit(h - 99, h - 56, fg, caps)}
          <g transform={`translate(${x},${h - 26})`} stroke={fg} strokeWidth="1.4" fill="none">
            <circle cy="-10" r="2.7" />
            <path d="M0 -7V10M-8 -3H8M-10 1Q0 19 10 1M-10 6V1L-6 3M10 6V1L6 3" />
          </g>
        </>
      )
    case 'library':
      if (id === 'ntl' || id === 'otl')
        return (
          <>
            {rect(0, 110, a)}
            {heading(9, 101, 16.5, ivory, { weight: 535 })}
            {rect(110, 48, '#faf9f4')}
            {motif('leaf', 130, fg, 1.05)}
            {badge(148, a, 8.6)}
            {credit(164, h - 29, printOn(bg), { weight: 610 })}
            {imprint(printOn(bg))}
          </>
        )
      return (
        <>
          <Texture w={w} h={h} ink={ivory} />
          {badge(24, ivory)}
          {rect(47, 118, a)}
          {rect(51, 110, ivory)}
          {heading(59, 154, 17, fg, { weight: 640 })}
          {credit(170, h - 28, ivory)}
          {imprint(ivory)}
        </>
      )
    case 'crossbar':
      return (
        <>
          {heading(11, 118, 15.5, fg, caps)}
          {rect(129, 22, gold)}
          {rect(130.5, 19, a)}
          {badge(140, gold, 11.3)}
          {credit(159, h - 50, fg, { italic: true, weight: 540 })}
          {volume && (
            <>
              {frame(h - 40, h - 25, a, x - 10, 0.65, a)}
              {word(String(volume), h - 32, 11, ivory)}
            </>
          )}
          {imprint(fg, h - 12)}
        </>
      )
    case 'cornerstone':
      return (
        <>
          {rect(0, 48, fg)}
          {word('CORNERSTONE', 13, 8.5, a, { weight: 720 })}
          {word('BIBLICAL', 24, 9, a, caps)}
          {word('COMMENTARY', 34, 8, a, caps)}
          {rect(46, 2, gold)}
          {heading(56, h - 87, 16.5, fg, { weight: 570 })}
          {rect(h - 80, 80, a)}
          {rect(h - 81, 2, gold)}
          {credit(h - 74, h - 30, fg, { caps: true, space: 0.6 })}
          {imprint(fg)}
        </>
      )
    case 'steps':
      return (
        <>
          {word('WORD', 13, 10.3, fg, upper)}
          {word('BIBLICAL', 24, 8.5, fg, upper)}
          {word('COMMENTARY', 34, 7.5, fg, upper)}
          {rule(43, fg)}
          {heading(49, 139, 15.5, fg, { font: sans, weight: 550 })}
          {Array.from({ length: 12 }, (_, i) => (
            <rect key={i} x="0" width={w} y={144 + 6.1 * i} height={0.9 + i * 0.45} fill={a} />
          ))}
          {rect(217, h - 217, a)}
          {rect(178, 19, bg)}
          {word(author, 187, 9, fg, upper)}
          {imprint(ivory)}
        </>
      )
    case 'horizons':
      return (
        <>
          {rect(0, 71, '#472615')}
          <Scene type="amber" w={w} y={0} height={70} variant={variant} />
          <g opacity=".42">{along('TWO', x, 3, 66, 27, '#f7eee3', { ...bold, space: 0.4 })}</g>
          <rect x={0} y={70} width={w * 0.3} height={h - 70} fill={a} />
          {along(mark, w * 0.165, 79, 124, 8.5, ivory, upper)}
          {along(title, w * 0.635, 79, author ? h - 82 : h - 28, 15, fg, { weight: 610 })}
          {along(author, w * 0.635, h - 74, h - 30, 10, fg, { weight: 600 })}
          {word(press, h - 14, 12, fg)}
        </>
      )
    case 'expository': {
      const numeral = romanVolumes[volume || volumeOf(book)]
      const range = title.split(/\s*[–—-]\s*/)
      const size = Math.min(14.3, w * 0.355)
      const italic = { font: 'Newsreader Italic, Georgia, serif', weight: 480, italic: true }
      const smallCaps = { ...caps, weight: 430, space: 0.5 }
      const start = 140,
        end = h - 48,
        middle = (start + end) / 2
      const line = (str, y, fontSize, span, ink, options) =>
        letter(str, x, y, fontSize, Math.min(w - 8, span), ink, options)
      return (
        <>
          <Quatrefoils w={w} ink={a} />
          <g fill="none" stroke={a} strokeWidth=".65" opacity=".86">
            {[42, 101, 131, h - 42].map((y) => (
              <path key={y} d={`M0 ${y}h${w}M0 ${y + 3.5}h${w}`} />
            ))}
          </g>
          {line(mark, 62, 14, 23, fg, { ...italic, weight: 410, space: -0.9 })}
          {line('Expository', 76, 7, 39, a, smallCaps)}
          {line('Commentary', 86.5, 7.8, 34, fg, italic)}
          {numeral ? line('Vol. ' + numeral, 118, 9.6, 36, fg, smallCaps) : motif('star', 118, a, 0.7)}
          {range.length === 2 ? (
            <>
              {along(range[0], x + size * 0.62, start, end, size, fg, italic)}
              {along(range[1], x - size * 0.62, start, end, size, fg, italic)}
              <path d={`M${x} ${middle - 2.25}v4.5`} stroke={a} strokeWidth=".7" />
            </>
          ) : (
            heading(start, end, size, fg, italic)
          )}
          <path
            transform={`translate(${x} ${h - 25})`}
            d="M0-5 2-2.5 0 0-2-2.5ZM0 0 2 2.5 0 5-2 2.5ZM-5 0-2.5-2 0 0-2.5 2ZM0 0 2.5-2 5 0 2.5 2Z"
            fill={a}
          />
          {line(press, h - 13, 6.3, 30, a, smallCaps)}
        </>
      )
    }
    case 'grid': {
      return (
        <>
          <FineGrid w={w} y={h - 23} h={18} ink={a} />
          {motif('star', 20, a, 0.84)}
          {badge(38, fg)}
          {rule(51, a)}
          {heading(64, cut, 15.5, fg, { ...caps, weight: 550 })}
          {credit(h - 75, h - 40, fg)}
          {rule(h - 35, a)}
        </>
      )
    }
    case 'cloth':
      return (
        <>
          <Texture w={w} h={h} ink={fg} />
          {frame(12, 88, '#f2cf84', 2, 0.6, a)}
          {rule(16, gold, 4, 0.55)}
          {badge(32, gold, is('barnes') ? 11 : 9)}
          {word(is('barnes') ? 'BARNES’' : 'POOLE', 48, 10, ivory, caps)}
          {word(is('barnes') ? 'NOTES' : 'COMMENTARY', 60, 8, ivory, caps)}
          {rule(82, gold, 4, 0.55)}
          {heading(96, h - 51, 16.5, fg, { caps: true, weight: 720 })}
          {frame(h - 36, h - 13, gold, 2, 0.55, a)}
          {imprint(gold, h - 24)}
        </>
      )
    case 'label': {
      const dark = is('nib', 'wec'),
        it = dark ? fg : printOn(a)
      return (
        <>
          {is('nib') ? motif('fan', 19, '#d39956') : badge(20, printOn(bg))}
          {frame(37, h - 79, dark ? gold : '#0003', 4, 0.75, a)}
          {is('wec') ? frame(40, h - 82, ivory, 6, 0.55) : null}
          {heading(45, h - 88, 15.2, is('godliness') ? fg : it, {
            weight: 610,
            font: is('godliness', 'applied-ot', 'applied-nt') ? sans : undefined,
          })}
          {is('macnt') ? (
            <>
              <rect x="4" y={h - 84} width={w - 8} height={17} rx="4" fill="#200f0d" />
              {word(author, h - 75, 8.8, ivory, upper)}
            </>
          ) : (
            credit(h - 70, h - 29, printOn(bg))
          )}
          {imprint(printOn(bg))}
        </>
      )
    }
    case 'split': {
      const band = is('rec', 'jfb-short') ? 120 : 147,
        base = printOn(a)
      return (
        <>
          {rect(band, h - band, a)}
          {is('mentor') ? <rect x="4" y="7" width="8" height="27" fill="#252324" /> : null}
          {badge(20, fg)}
          {heading(39, band - 10, 17, fg, { weight: 675 })}
          {rect(band - 2, 2, is('paideia') ? '#447575' : '#ecdcaa')}
          {is('rec') ? <Scene w={w} y={band} height={19} type="etch" variant={variant} /> : null}
          {is('sgbc') ? rect(band, 13, '#29211b') : null}
          {is('paideia') ? rect(band + 10, h - band - 10, fg) : null}
          {credit(band + 23, h - 34, is('paideia') ? bg : base, { caps: true })}
          {imprint(is('paideia') ? bg : base)}
        </>
      )
    }
    case 'rail':
      return (
        <>
          {is('exploring') ? <Texture w={w} h={h} ink={a} /> : null}
          <rect x="0" width={w * 0.24} height={h} fill={a} />
          {along(mark, w * 0.14, 12, 77, 8.6, printOn(a), upper)}
          {rule(19, a, 3)}
          {along(title, w * 0.607, 30, cut, 16.7, fg, { ...bold, weight: 650 })}
          {along(author, w * 0.607, h - 74, h - 36, 10, fg, { font: sans })}
          {rule(h - 28, a, 3)}
          {letter(press, w * 0.61, h - 15, 10, w * 0.6, fg, { weight: 710 })}
        </>
      )
    case 'pocket':
      return (
        <>
          {rect(0, 14, fg)}
          {badge(30, printOn(bg))}
          {heading(47, cut, 18, printOn(bg), { ...bold, caps: true })}
          {credit(h - 74, h - 41, printOn(bg), { font: sans })}
          {rect(h - 35, 35, a)}
          {word('for everyone', h - 23, 8, fg)}
          {imprint(fg, h - 10)}
        </>
      )
    default:
      return (
        <Ornament
          {...{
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
          }}
        />
      )
  }
}
