import type { CSSProperties, ReactNode } from 'react'

/** Six music cards with fictional listening data for layout and rendering benchmarks. */

type Theme = CSSProperties & Record<`--${string}`, string>

interface Cover {
  name: string
  art: string | null
}

interface ProfileData {
  theme: Theme
  username: string
  name: string
  avatar: string | null
  plays: number
  artists: number
  onAir: { track: string; artist: string; playing: boolean } | null
  covers: Cover[]
}

interface CatalogData {
  theme: Theme
  kind: 'track' | 'album' | 'artist'
  title: string
  artist: string | null
  cover: string | null
  plays: number
  listeners: number
}

interface MoodData {
  theme: Theme
  username: string
  label: string
  mood: string
  patterns: string[]
  energy: number | null
  valence: number | null
  artists: Cover[]
}

interface NowData {
  theme: Theme
  username: string
  profile: string
  play: { track: string; artist: string; art: string | null; playing: boolean; ago: string; href: string } | null
}

interface ListData {
  theme: Theme
  username: string
  profile: string
  title: string
  ranked: boolean
  rows: { name: string; sub: string | null; art: string | null; end: string; href: string }[]
}

export const CARD_CSS = `
.cd{position:relative;display:flex;box-sizing:border-box;width:100%;height:100%;overflow:hidden;background:var(--pf-ground);color:var(--pf-ground-fg);font-family:Inter,sans-serif;font-size:16px;line-height:1.3}
.cd *{box-sizing:border-box}
.cd a{color:inherit;text-decoration:none}
.cd-display{font-family:Anybody,Inter,sans-serif;font-weight:800;letter-spacing:-0.01em;line-height:1.02}
.cd-mute{color:var(--pf-ground-mute)}
.cd-accent{color:var(--pf-accent-ground)}
.cd-kicker{font-size:13px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:var(--pf-ground-mute)}
.cd-kicker .cd-at{text-transform:none;letter-spacing:0}
.cd-one{display:block;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cd-two{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;overflow:hidden}
.cd-art{display:flex;flex:none;align-items:center;justify-content:center;overflow:hidden;background:var(--pf-card);color:var(--pf-card-mute);font-family:Anybody,Inter,sans-serif;font-weight:800}
.cd-art img{width:100%;height:100%;object-fit:cover}
.cd-brand{position:absolute;display:flex;align-items:center;gap:10px;font-family:Anybody,Inter,sans-serif;font-weight:800;color:var(--pf-ground-fg)}
.cd-dot{display:flex;flex:none;border-radius:999px;background:var(--pf-accent)}

.cd-og{padding:64px;gap:56px}
.cd-og .cd-brand{left:64px;bottom:52px;font-size:30px}
.cd-og .cd-brand-end{left:auto;right:64px}
.cd-og .cd-brand .cd-dot{width:16px;height:16px}
.cd-og-main{display:flex;flex:1;min-width:0;flex-direction:column;gap:28px;padding-bottom:56px}
.cd-og .cd-kicker{font-size:22px}
.cd-who{display:flex;align-items:center;gap:28px;min-width:0}
.cd-avatar{width:132px;height:132px;border-radius:999px;font-size:64px;background:var(--pf-accent);color:var(--pf-accent-ink)}
.cd-who-text{display:flex;flex-direction:column;gap:8px;min-width:0}
.cd-name{font-size:76px}
.cd-handle{font-size:30px}
.cd-stats{display:flex;gap:48px}
.cd-stat{display:flex;flex-direction:column;gap:2px}
.cd-stat b{font-family:Anybody,Inter,sans-serif;font-size:56px;font-weight:800;color:var(--pf-accent-ground)}
.cd-stat span{font-size:22px;color:var(--pf-ground-mute)}
.cd-onair{display:flex;align-items:center;gap:14px;font-size:24px;min-width:0}
.cd-onair .cd-dot{width:12px;height:12px}
.cd-covers{display:grid;grid-template-columns:repeat(2,220px);grid-auto-rows:220px;gap:14px;align-self:center;flex:none}
.cd-covers .cd-art{width:220px;height:220px;border-radius:18px}
.cd-cover-lg{width:440px;height:440px;border-radius:28px;align-self:center;font-size:160px}
.cd-title-xl{font-size:84px}
.cd-title-lg{font-size:64px}
.cd-sub-lg{font-size:34px}
.cd-mood-name{font-size:96px;color:var(--pf-accent-ground)}
.cd-patterns{font-size:30px}
.cd-meters{display:flex;flex-direction:column;gap:14px;width:100%}
.cd-meter{display:flex;align-items:center;gap:18px}
.cd-meter span{width:150px;flex:none;color:var(--pf-ground-mute)}
.cd-bar{display:flex;flex:1;height:12px;border-radius:999px;background:var(--pf-ground-line);overflow:hidden}
.cd-bar i{display:flex;height:100%;border-radius:999px;background:var(--pf-accent)}
.cd-og .cd-meter{font-size:24px}
.cd-og .cd-meter span{width:190px}
.cd-og .cd-bar{height:16px}
.cd-chips{display:flex;gap:18px}
.cd-chips .cd-art{width:150px;height:150px;border-radius:16px;font-size:56px}
.cd-home{flex-direction:column;justify-content:center;gap:28px}
.cd-home-mark{display:flex;align-items:center;gap:26px;font-size:120px}
.cd-home-mark .cd-dot{width:56px;height:56px}
.cd-home-line{font-size:46px;max-width:900px}

.cd-embed{flex-direction:column;padding:16px;border-radius:16px;background:var(--pf-card);color:var(--pf-card-fg)}
.cd-embed .cd-mute,.cd-embed .cd-kicker{color:var(--pf-card-mute)}
.cd-embed .cd-accent{color:var(--pf-accent-card)}
.cd-embed .cd-art{background:var(--pf-ground);color:var(--pf-ground-mute)}
.cd-head{display:flex;align-items:center;justify-content:space-between;gap:12px;height:28px;margin-bottom:12px;font-size:13px}
.cd-head b{font-weight:700}
.cd-foot{display:flex;flex:none;align-items:center;gap:6px;white-space:nowrap;font-size:12px;font-family:Anybody,Inter,sans-serif;font-weight:800}
.cd-foot .cd-dot{width:7px;height:7px}
.cd-now{flex-direction:row;align-items:center;gap:16px}
.cd-now .cd-art{width:88px;height:88px;border-radius:12px;font-size:36px}
.cd-now-text{display:flex;flex:1;flex-direction:column;gap:3px;min-width:0}
.cd-now-track{font-size:20px;font-weight:700}
.cd-now-artist{font-size:15px}
.cd-now-meta{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;letter-spacing:0.05em;text-transform:uppercase}
.cd-now-meta .cd-dot{width:8px;height:8px}
.cd-rows{display:flex;flex-direction:column}
.cd-row{display:flex;align-items:center;gap:12px;height:52px;min-width:0}
.cd-rank{width:18px;flex:none;text-align:right;font-size:13px;font-weight:700}
.cd-row .cd-art{width:40px;height:40px;border-radius:8px;font-size:18px}
.cd-row-text{display:flex;flex:1;flex-direction:column;gap:1px;min-width:0}
.cd-row-name{font-size:15px;font-weight:600}
.cd-row-sub{font-size:13px}
.cd-row-end{flex:none;font-size:13px;text-align:right}
.cd-mood{gap:10px}
.cd-mood .cd-mood-name{font-size:40px}
.cd-mood .cd-patterns{font-size:15px}
.cd-mood .cd-meter{font-size:13px}
.cd-mood .cd-meter span{width:84px}
.cd-mood .cd-bar{height:8px}
.cd-mood-body{display:flex;gap:16px;align-items:flex-end}
.cd-mood-body .cd-meters{flex:1}
.cd-mood .cd-chips{gap:8px}
.cd-mood .cd-chips .cd-art{width:52px;height:52px;border-radius:10px;font-size:20px}
`

const n = (value: number) => value.toLocaleString('en-US')
const initial = (text: string) => (text.trim()[0] ?? '?').toUpperCase()

function Art({ src, label, className }: { src: string | null; label: string; className?: string }) {
  return <div className={className ? `cd-art ${className}` : 'cd-art'}>{src ? <img src={src} alt="" /> : initial(label)}</div>
}

function Box({ link, href, className, children }: { link: boolean; href: string; className: string; children: ReactNode }) {
  return link ? (
    <a href={href} target="_blank" rel="noopener" className={className}>
      {children}
    </a>
  ) : (
    <div className={className}>{children}</div>
  )
}

function Brand({ end }: { end?: boolean }) {
  return (
    <div className={end ? 'cd-brand cd-brand-end' : 'cd-brand'}>
      <i className="cd-dot" />
      platelet
    </div>
  )
}

function Meters({ energy, valence }: { energy: number | null; valence: number | null }) {
  if (energy === null && valence === null) return null
  return (
    <div className="cd-meters">
      {energy !== null && (
        <div className="cd-meter">
          <span>Energy</span>
          <div className="cd-bar">
            <i style={{ width: `${Math.round(energy * 100)}%` }} />
          </div>
        </div>
      )}
      {valence !== null && (
        <div className="cd-meter">
          <span>Brightness</span>
          <div className="cd-bar">
            <i style={{ width: `${Math.round(valence * 100)}%` }} />
          </div>
        </div>
      )}
    </div>
  )
}

const root = (theme: CSSProperties, className: string) => ({ className: `cd ${className}`, style: theme })

function HomeOg({ theme }: { theme: CSSProperties }) {
  return (
    <div {...root(theme, 'cd-og cd-home')}>
      <div className="cd-home-mark cd-display">
        <i className="cd-dot" />
        platelet
      </div>
      <div className="cd-home-line cd-mute">A week in music, one card at a time.</div>
    </div>
  )
}

function ProfileOg({ data }: { data: ProfileData }) {
  return (
    <div {...root(data.theme, 'cd-og')}>
      <div className="cd-og-main">
        <div className="cd-who">
          <Art src={data.avatar} label={data.name} className="cd-avatar" />
          <div className="cd-who-text">
            <div className="cd-name cd-display cd-one">{data.name}</div>
            <div className="cd-handle cd-mute cd-one">@{data.username}</div>
          </div>
        </div>
        <div className="cd-stats">
          <div className="cd-stat">
            <b>{n(data.plays)}</b>
            <span>plays</span>
          </div>
          <div className="cd-stat">
            <b>{n(data.artists)}</b>
            <span>artists</span>
          </div>
        </div>
        {data.onAir && (
          <div className="cd-onair">
            <i className="cd-dot" />
            <span className="cd-mute">{data.onAir.playing ? 'Now playing' : 'Last played'}</span>
            <span className="cd-one">
              {data.onAir.track} · {data.onAir.artist}
            </span>
          </div>
        )}
      </div>
      {data.covers.length >= 4 && (
        <div className="cd-covers">
          {data.covers.slice(0, 4).map((cover, i) => (
            <Art key={i} src={cover.art} label={cover.name} />
          ))}
        </div>
      )}
      <Brand />
    </div>
  )
}

const KIND_LABEL = { track: 'Track', album: 'Album', artist: 'Artist' } as const

function CatalogOg({ data }: { data: CatalogData }) {
  return (
    <div {...root(data.theme, 'cd-og')}>
      <Art src={data.cover} label={data.title} className="cd-cover-lg" />
      <div className="cd-og-main" style={{ justifyContent: 'center' }}>
        <div className="cd-kicker">{KIND_LABEL[data.kind]}</div>
        <div className={`${data.title.length > 28 ? 'cd-title-lg' : 'cd-title-xl'} cd-display cd-two`}>{data.title}</div>
        {data.artist && <div className="cd-sub-lg cd-mute cd-one">{data.artist}</div>}
        <div className="cd-stats">
          <div className="cd-stat">
            <b>{n(data.plays)}</b>
            <span>plays</span>
          </div>
          <div className="cd-stat">
            <b>{n(data.listeners)}</b>
            <span>listeners</span>
          </div>
        </div>
      </div>
      <Brand end />
    </div>
  )
}

function MoodOg({ data }: { data: MoodData }) {
  return (
    <div {...root(data.theme, 'cd-og')}>
      <div className="cd-og-main">
        <div className="cd-kicker">
          {data.label} · <span className="cd-at">@{data.username}</span>
        </div>
        <div className="cd-mood-name cd-display cd-two">{data.mood}</div>
        {data.patterns.length > 0 && <div className="cd-patterns cd-mute">{data.patterns.join(' · ')}</div>}
        <Meters energy={data.energy} valence={data.valence} />
        {data.artists.length > 0 && (
          <div className="cd-chips">
            {data.artists.slice(0, 4).map((a) => (
              <Art key={a.name} src={a.art} label={a.name} />
            ))}
          </div>
        )}
      </div>
      <Brand />
    </div>
  )
}

function Foot({ link, profile, username }: { link: boolean; profile: string; username: string }) {
  return (
    <Box link={link} href={profile} className="cd-foot">
      <i className="cd-dot" />
      <span>@{username} · platelet</span>
    </Box>
  )
}

function NowEmbed({ data, link }: { data: NowData; link: boolean }) {
  const play = data.play
  return (
    <div {...root(data.theme, 'cd-embed cd-now')}>
      <Art src={play?.art ?? null} label={play?.track ?? data.username} />
      <div className="cd-now-text">
        <div className="cd-now-meta cd-accent">
          <i className="cd-dot" />
          <span>{!play ? 'Nothing yet' : play.playing ? 'Now playing' : `Last played · ${play.ago}`}</span>
        </div>
        {play ? (
          <Box link={link} href={play.href} className="cd-now-track cd-one">
            {play.track}
          </Box>
        ) : (
          <div className="cd-now-track cd-one">No plays yet</div>
        )}
        <div className="cd-now-artist cd-mute cd-one">{play?.artist ?? ''}</div>
        <Foot link={link} profile={data.profile} username={data.username} />
      </div>
    </div>
  )
}

function ListEmbed({ data, link }: { data: ListData; link: boolean }) {
  return (
    <div {...root(data.theme, 'cd-embed')}>
      <div className="cd-head">
        <b className="cd-one">{data.title}</b>
        <Foot link={link} profile={data.profile} username={data.username} />
      </div>
      <div className="cd-rows">
        {data.rows.length === 0 && (
          <div className="cd-row cd-mute" style={{ fontSize: 14 }}>
            Nothing here yet.
          </div>
        )}
        {data.rows.map((row, i) => (
          <Box key={`${i}-${row.href}`} link={link} href={row.href} className="cd-row">
            {data.ranked && <span className="cd-rank cd-mute">{i + 1}</span>}
            <Art src={row.art} label={row.name} />
            <div className="cd-row-text">
              <span className="cd-row-name cd-one">{row.name}</span>
              {row.sub && <span className="cd-row-sub cd-mute cd-one">{row.sub}</span>}
            </div>
            <span className="cd-row-end cd-mute">{row.end}</span>
          </Box>
        ))}
      </div>
    </div>
  )
}

const theme: Theme = {
  '--pf-ground': '#17130f',
  '--pf-ground-fg': '#f6efe6',
  '--pf-ground-mute': '#a99c8c',
  '--pf-ground-line': '#3a322a',
  '--pf-card': '#241e18',
  '--pf-card-fg': '#f6efe6',
  '--pf-card-mute': '#a99c8c',
  '--pf-accent': '#ff6a3d',
  '--pf-accent-ink': '#17130f',
  '--pf-accent-ground': '#ff8a63',
  '--pf-accent-card': '#ff8a63',
}

const TRACKS = ['Midnight Harbour', 'Glass Animals and Other Long Song Names That Overflow', 'Weather Report', 'Älva', 'Ruins']

export interface Card {
  name: string
  node: ReactNode
  width: number
  height: number
  scale: number
  /** The covers it shows, as numbers for `src`. */
  covers: number[]
}

/** The cards, with `src(i)` as the URL of cover `i` (0 to 4). */
export function cards(src: (cover: number) => string): Card[] {
  const og = { width: 1200, height: 630, scale: 1 }
  const covers = [0, 1, 2, 3].map((i) => ({ name: `Cover ${i}`, art: src(i) }))
  const artist = 'The Paper Lanterns'
  const user = { theme, username: 'mira', profile: '' }
  const profile: ProfileData = {
    ...user,
    name: 'Mira Kowalczyk',
    avatar: src(4),
    plays: 128430,
    artists: 2310,
    onAir: { track: 'Midnight Harbour', artist, playing: true },
    covers,
  }
  const catalog: CatalogData = { theme, kind: 'album', title: 'Songs for an Empty Swimming Pool', artist, cover: src(0), plays: 48211, listeners: 932 }
  const mood: MoodData = {
    ...user,
    label: 'This week',
    mood: 'Bright and restless',
    patterns: ['Late nights', 'New artists'],
    energy: 0.72,
    valence: 0.61,
    artists: covers,
  }
  const rows = TRACKS.map((name, i) => ({ name, sub: artist, art: src(i), end: `${120 - i * 9} plays`, href: '#' }))
  const play = { track: 'Midnight Harbour', artist, art: src(1), playing: true, ago: '', href: '#' }
  return [
    { name: 'home', node: <HomeOg theme={theme} />, ...og, covers: [] },
    { name: 'profile', node: <ProfileOg data={profile} />, ...og, covers: [0, 1, 2, 3, 4] },
    { name: 'catalog', node: <CatalogOg data={catalog} />, ...og, covers: [0] },
    { name: 'mood', node: <MoodOg data={mood} />, ...og, covers: [0, 1, 2, 3] },
    { name: 'list-embed', node: <ListEmbed link={false} data={{ ...user, title: 'Top tracks', ranked: false, rows }} />, width: 400, height: 360, scale: 2, covers: [0, 1, 2, 3, 4] },
    { name: 'now-embed', node: <NowEmbed link={false} data={{ ...user, play }} />, width: 400, height: 120, scale: 2, covers: [1] },
  ]
}
