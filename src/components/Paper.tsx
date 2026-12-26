import { calc, dmy, nf, qn, words, type Client, type Company, type Draft, type PaperLang } from '../lib/core'
import { art, clientOf, getData, pick } from '../lib/store'

const IDL: Record<string, string> = { rc: 'RC', nif: 'NIF', nis: 'NIS', ai: 'ART', rib: 'RIB' }

function Who({ o, l }: { o: Partial<Company & Client>; l: PaperLang }) {
  const p = (k: string) => pick(k, l)
  return (
    <>
      <h3><bdi>{o.name}</bdi></h3>
      {(o.form || o.act) && <p><bdi>{[o.form, o.act].filter(Boolean).join(', ')}</bdi></p>}
      {o.cap && <p>{p('cap')} : <bdi dir="ltr">{o.cap}</bdi></p>}
      {o.adr && <p><bdi>{o.adr}</bdi></p>}
      {(['tel', 'fax', 'mail'] as const).filter(k => o[k]).map(k => <p key={k}>{p(k)} : <bdi dir="ltr">{o[k]}</bdi></p>)}
      <div className="ids">{(['rc', 'nif', 'nis', 'ai', 'rib'] as const).filter(k => (o as Record<string, string>)[k]).map(k => <span key={k}>{IDL[k]} : <bdi dir="ltr">{(o as Record<string, string>)[k]}</bdi></span>)}</div>
    </>
  )
}

export function Paper({ d, l, num, voided, cSnap, coSnap }: { d: Draft; l: PaperLang; num?: string; voided?: boolean; cSnap?: Client | null; coSnap?: Company }) {
  const data = getData(), p = (k: string) => pick(k, l), c = calc(d, data.settings.st)
  const k = cSnap || clientOf(d.client) || ({} as Partial<Client>), co = coSnap || data.settings.co
  const m = (v: number) => <><bdi dir="ltr">{nf(v)}</bdi> {p('da')}</>
  const xs = (x: Record<string, string> | undefined, on: 'c' | 'd') => data.settings.fields.filter(f => f.on === on && x?.[f.id]).map(f => <p key={f.id}><bdi>{f.label}</bdi> : <b><bdi>{x![f.id]}</bdi></b></p>)
  const place = co.city ? (l === 'en' ? <><bdi>{co.city}</bdi>, <bdi dir="ltr">{dmy(d.date)}</bdi></> : <><bdi>{co.city}</bdi>{l === 'ar' ? ' ' : ', '}{p('le')} <bdi dir="ltr">{dmy(d.date)}</bdi></>) : <>{p('date')} : <bdi dir="ltr">{dmy(d.date)}</bdi></>
  const tot: [React.ReactNode, React.ReactNode][] = [[p('ht'), m(c.ht)]]
  if (c.rem) tot.push([p('disc'), m(-c.rem)], [p('net'), m(c.net)])
  for (const [r, v] of c.rates) tot.push([<>{p('tva')} <bdi dir="ltr">{r}{'\u202f'}%</bdi></>, m(v)])
  if (c.timbre) tot.push([p('timbre'), m(c.timbre)])
  tot.push([p('ttc'), m(c.total)])
  return (
    <article className={'a4 ' + d.type} dir={l === 'ar' ? 'rtl' : 'ltr'} lang={l}>
      <header>
        <div><Who o={co} l={l} /></div>
        <div className="ti">
          <h3>{p(d.type)}</h3>
          <p><b><bdi dir="ltr">{num || p('draft')}</bdi></b></p>
          <p>{place}</p>
          {d.of && <p>{p('ofFA')} <bdi dir="ltr">{d.of}</bdi></p>}
        </div>
      </header>
      <div className="buy">
        <div><p className="lab">{p('buyer')}</p><Who o={k} l={l} />{xs(k.x, 'c')}</div>
        <div><p>{p('payBy')} : <b>{p(d.pay)}</b></p><p>{p('due')} : <b><bdi dir="ltr">{dmy(d.due)}</bdi></b></p>{xs(d.x, 'd')}</div>
      </div>
      <table>
        <thead><tr><th className="c">{p('n')}</th><th>{p('desc')}</th><th className="n">{p('qty')}</th><th className="n">{p('pu')}</th><th className="n">{p('tva')}</th><th className="n">{p('amt')}</th></tr></thead>
        <tbody>
          {d.lines.map((x, i) => (
            <tr key={i}>
              <td className="c">{x.ref ? art(x.ref)?.n ?? '' : ''}</td>
              <td><bdi>{x.d}</bdi></td>
              <td className="n"><bdi>{qn(+x.q || 0)}</bdi></td>
              <td className="n"><bdi>{nf(+x.p || 0)}</bdi></td>
              <td className="n"><bdi dir="ltr">{x.tva}{'\u202f'}%</bdi></td>
              <td className="n"><bdi>{nf((+x.q || 0) * (+x.p || 0))}</bdi></td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="tot"><tbody>{tot.map(([a, b], i) => <tr key={i}><td>{a}</td><td className="n">{b}</td></tr>)}</tbody></table>
      <p className="words">{p('wFA')}<br /><b>{words(c.total, l)}</b></p>
      <div className="sig"><div>{p('sig')}</div></div>
      {voided && <div className="void"><span>{p('vm')}</span></div>}
    </article>
  )
}
