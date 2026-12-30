import { ChevronDown } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { eraEnvironments } from '../engine/data/history';
import { HOLD } from '../engine/data/hold';
import { getPlayer, players } from '../engine/data/players';
import { getStadium, PARK_GROUPS } from '../engine/data/stadiums';
import { DEFENSE_WEIGHT, RELIEF_LIMITS } from '../engine/game';
import { ARM_TRUST, BAT_TRUST, ERA_IDS, ERA_LABELS, FATIGUE, matchupRates, MEN_ON_SHARE, showWork, type Stat, type Work, type Working } from '../engine/matchup';
import { seasonLine } from '../engine/projection';
import { formatRate } from '../engine/stats';
import type { Player, Stadium } from '../engine/types';
import { ParkOptions, Portrait } from './art';
import { Tabs } from './bits';
import { goCheck } from './route';

const percent = (x: number) => `${(x * 100).toFixed(x < 0.1 ? 2 : 1)}%`;
const count = (x: number) => Math.round(x).toLocaleString('en-US');
/** A real minus sign, and a plus where the direction matters. */
const signed = (x: number) => `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(2)}`;
const plain = (x: number) => (x < 0 ? `−${Math.abs(x).toFixed(2)}` : x.toFixed(2));
const last = (p: Player) => /(?:(?:Van|De|La|St\.) )*\S+$/.exec(p.name.replace(/ (?:Jr|Sr)\.?$/, ''))![0];

export function HowScreen() {
  return (
    <div className="mx-auto max-w-4xl space-y-10">
      <div>
        <h1 className="text-4xl sm:text-5xl">How the engine works</h1>
        <p className="mt-3 max-w-[62ch] text-lg text-dim">Every trip to the plate starts with two real careers. The engine works out how far each player stood above or below the average player of his own time, puts those two edges together, and draws a random number to see what happens.</p>
      </div>
      <Matchup />
      <Formulas />
    </div>
  );
}

// --- One matchup, worked out in full ----------------------------------------------------------

const byName = (a: Player, b: Player) => a.name.localeCompare(b.name);
const hitters = players.filter((p) => p.batting).toSorted(byName);
const arms = players.filter((p) => p.pitching).toSorted(byName);
const idOf = (name: string) => players.find((p) => p.name === name)!.id;
const STATS: { id: Stat; label: string; many: string; per: [bat: string, arm: string] }[] = [
  { id: 'hr', label: 'Home run', many: 'home runs', per: ['trips to the plate', 'batters faced'] },
  { id: 'so', label: 'Strikeout', many: 'strikeouts', per: ['trips to the plate', 'batters faced'] },
  { id: 'bb', label: 'Walk', many: 'walks', per: ['trips to the plate', 'batters faced'] },
  { id: 'hit', label: 'Hit in play', many: 'hits in play', per: ['balls in play', 'balls in play'] },
  { id: 'double', label: 'Double', many: 'doubles', per: ['hits in play', ''] },
  { id: 'triple', label: 'Triple', many: 'triples', per: ['hits in play', ''] },
  { id: 'hbp', label: 'Hit by pitch', many: 'times hit by a pitch', per: ['trips to the plate', 'batters faced'] },
];

function Matchup() {
  const [bat, setBat] = useState(() => idOf('Babe Ruth'));
  const [arm, setArm] = useState(() => idOf('Clayton Kershaw'));
  const [park, setPark] = useState('');
  const [stat, setStat] = useState<Stat>('hr');
  const [batter, pitcher] = [getPlayer(bat), getPlayer(arm)];
  const stadium = park ? getStadium(park) : undefined;
  const r = matchupRates(batter, pitcher, stadium ? { stadium } : {});
  const inPlay = 1 - r.bb - r.hbp - r.so - r.hr;
  const hits = inPlay * r.hit;
  const line = seasonLine(r, '', null);
  const chances: [string, number, boolean][] = [
    ['Home run', r.hr, true], ['Triple', hits * r.triple, true], ['Double', hits * r.double, true], ['Single', hits * (1 - r.double - r.triple), true],
    ['Walk', r.bb, true], ['Hit by pitch', r.hbp, true], ['Strikeout', r.so, false], ['Ball in play, no hit', inPlay - hits, false],
  ];
  const top = Math.max(...chances.map(([, x]) => x));
  const picked = STATS.find((s) => s.id === stat)!;
  return (
    <section aria-labelledby="matchup" className="glass space-y-6 rounded-2xl p-4 sm:p-6">
      <div>
        <h2 id="matchup" className="text-2xl sm:text-3xl">Work out a matchup</h2>
        <p className="mt-2 max-w-[62ch] text-dim">Pick any two players. These are the same numbers a game uses, with a rested pitcher and average fielders, before anyone is on base.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Pick label="Hitter" player={batter}><select id="how-Hitter" className="field font-semibold" value={bat} onChange={(e) => setBat(Number(e.target.value))}>{hitters.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Pick>
        <Pick label="Pitcher" player={pitcher}><select id="how-Pitcher" className="field font-semibold" value={arm} onChange={(e) => setArm(Number(e.target.value))}>{arms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Pick>
        <Pick label="Ballpark"><select id="how-Ballpark" className="field font-semibold" value={park} onChange={(e) => setPark(e.target.value)}><option value="">An average ballpark</option><ParkOptions /></select></Pick>
      </div>

      <div className="grid gap-x-10 gap-y-5 md:grid-cols-[1fr_auto]">
        <div>
          <h3 className="mb-2 text-lg">Chances each time up</h3>
          <dl>
            {chances.map(([label, x, good]) => (
              <div key={label} className="grid grid-cols-[8.5rem_1fr_3.6rem] items-center gap-3 py-1"><dt className="text-dim">{label}</dt><dd aria-hidden className="h-3 rounded-sm bg-plate"><div className={`h-full min-w-0.5 rounded-sm ${good ? 'bg-gold' : 'bg-[#6f83ad]'}`} style={{ width: `${(x / top) * 100}%` }} /></dd><dd className="num text-right">{(x * 100).toFixed(1)}%</dd></div>
            ))}
          </dl>
        </div>
        <div className="md:w-56">
          <h3 className="mb-2 text-lg">Over 650 times up</h3>
          <dl className="grid grid-cols-4 gap-x-4 gap-y-3 md:grid-cols-2">
            {([['AVG', formatRate(line.avg)], ['OBP', formatRate(line.obp)], ['SLG', formatRate(line.slg)], ['Homers', count(line.hr)]] as const).map(([label, value]) => <div key={label} className="flex flex-col-reverse"><dt className="text-sm text-dim">{label}</dt><dd className="num text-2xl leading-tight md:text-3xl">{value}</dd></div>)}
          </dl>
        </div>
      </div>

      <div className="border-t border-rail pt-5">
        <h3 className="mb-3 text-xl">Where a number comes from</h3>
        <Tabs label="Which chance to explain" value={stat} onChange={setStat} tabs={STATS.map(({ id, label }) => ({ id, label }))} />
        <Steps batter={batter} pitcher={pitcher} stadium={stadium} stat={picked} work={showWork(batter, pitcher, stat, stadium)} />
      </div>
    </section>
  );
}

const Pick = ({ label, player, children }: { label: string; player?: Player; children: ReactNode }) => (
  <div className="min-w-0"><label htmlFor={`how-${label}`} className="mb-1.5 block font-semibold">{label}</label><div className="flex items-center gap-2.5">{player && <Portrait player={player} size={44} />}<div className="min-w-0 flex-1">{children}</div></div></div>
);

const Sum = ({ children }: { children: ReactNode }) => <p className="num mt-2 rounded-lg bg-plate px-3.5 py-2.5 text-[0.95rem] leading-relaxed text-gold">{children}</p>;

function Steps({ batter, pitcher, stadium, stat, work }: { batter: Player; pitcher: Player; stadium: Stadium | undefined; stat: (typeof STATS)[number]; work: Work }) {
  const { bat, arm, level, total, neutral, final } = work;
  const [h, p] = [last(batter), last(pitcher)];
  const single = stadium?.factors[stat.id as 'hr' | 'double' | 'triple'];
  const steps: [string, ReactNode][] = [
    [`Measure ${h} against his own time`, <Measure key="b" name={h} who="hitters" side={bat} many={stat.many} per={stat.per[0]} />],
    ...(arm ? [[`Measure ${p} the same way`, <Measure key="p" name={p} who="pitchers" side={arm} many={stat.many} per={stat.per[1]} />] as [string, ReactNode]] : []),
    ['Find the middle ground', arm
      ? <>The two leagues meet halfway. Hitters in {h}’s leagues were at {percent(bat.league)}, and hitters in {p}’s were at {percent(arm.league)}.<Sum>(ln({odds(bat.league)}) + ln({odds(arm.league)})) ÷ 2 = {plain(level)}</Sum></>
      : <>Pitchers have little say in whether a hit goes for one base or two, so only the hitter’s edge counts here. The two leagues still meet halfway.<Sum>Halfway point = {plain(level)}</Sum></>],
    ['Adjust for how wide the talent gap was', <>
      When stars stood further above everyone else, the same edge was easier to get, so it counts for less against tighter competition. Going the other way, it counts for more.
      <Sum>{h}: {signed(bat.edge)} × {bat.scale.toFixed(2)} = {signed(bat.edge * bat.scale)}{arm && <><br />{p}: {signed(arm.edge)} × {arm.scale.toFixed(2)} = {signed(arm.edge * arm.scale)}</>}</Sum>
    </>],
    ['Add it up and turn it back into a chance', <><Sum>{plain(level)} {join(bat.edge * bat.scale)}{arm && <> {join(arm.edge * arm.scale)}</>} = {plain(total)}<br />1 ÷ (1 + e<sup>{plain(-total)}</sup>) = {percent(neutral)}</Sum></>],
  ];
  // Walks, strikeouts and hit batters have a floor and a ceiling. A few matchups reach them.
  if (['bb', 'so', 'hbp'].includes(stat.id) && Math.abs(final - neutral) > 1e-9) steps.push(['Keep it within reason', <>No matchup can go {final < neutral ? 'above' : 'below'} {percent(final)}, so it stops there.</>]);
  if (stadium) steps.push([`Play it at ${stadium.name}`, stat.id === 'hr'
    ? <><Sum>{percent(neutral)} × {single} = {percent(neutral * single!)}</Sum>{final < neutral * single! - 1e-9 && <p className="mt-2">No matchup can go above 15%, so it stops there.</p>}</>
    : stat.id === 'hit' ? <>The park’s effect on singles, doubles and triples is averaged by how many of each this matchup produces.<Sum>{percent(neutral)} × {(final / neutral).toFixed(3)} = {percent(final)}</Sum></>
    : stat.id === 'double' || stat.id === 'triple' ? <>The park multiplies its share by {single}, then the shares are evened out so they still add up to 100%.<Sum>{percent(neutral)} becomes {percent(final)}</Sum></>
    : <>Ballparks don’t change this one.<Sum>{percent(final)}</Sum></>]);
  const of = stat.id === 'hit' ? 'of balls in play become hits' : stat.id === 'double' || stat.id === 'triple' ? `of his hits in play are ${stat.many}` : 'each time up';
  return (
    <>
      <ol className="mt-5 space-y-6">
        {steps.map(([title, body], i) => (
          <li key={title} className="grid grid-cols-[1.75rem_1fr] gap-x-2"><span aria-hidden className="num text-xl leading-snug text-dim">{i + 1}</span><div className="min-w-0"><h4 className="text-lg leading-snug font-bold">{title}</h4><div className="mt-1 max-w-[62ch]">{body}</div></div></li>
        ))}
      </ol>
      <p className="mt-6 text-xl" role="status"><span className="num text-3xl text-gold">{percent(final)}</span> {of}</p>
    </>
  );
}

const odds = (x: number) => (x / (1 - x)).toPrecision(3);
const join = (x: number) => `${x < 0 ? '−' : '+'} ${Math.abs(x).toFixed(2)}`;

function Measure({ name, who, side, many, per }: { name: string; who: string; side: Working; many: string; per: string }) {
  const { record: { made, tries, league }, trust, rate, edge } = side;
  if (tries === 0) return <>Nobody kept hitters’ strikeouts in his leagues, so {name} is treated as average.<Sum>Edge = 0</Sum></>;
  return (
    <>
      {name} had {count(made)} {many} in {count(tries)} {per}. The average for {who} in his leagues and years was {percent(league)}. Adding {trust} average {per} keeps a short career from looking better or worse than it was.
      <Sum>({count(made)} + {trust} × {percent(league)}) ÷ ({count(tries)} + {trust}) = {percent(rate)}<br />ln({odds(rate)}) − ln({odds(league)}) = {signed(edge)}</Sum>
    </>
  );
}

// --- The rest of the rules --------------------------------------------------------------------

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group glass rounded-2xl">
      <summary className="flex min-h-14 list-none items-center justify-between gap-4 rounded-2xl px-4 py-3 text-xl font-bold sm:px-6 [&::-webkit-details-marker]:hidden">{title}<ChevronDown aria-hidden className="shrink-0 text-dim transition-transform group-open:rotate-180" /></summary>
      <div className="space-y-4 px-4 pb-5 sm:px-6 sm:pb-6 [&>p]:max-w-[62ch]">{children}</div>
    </details>
  );
}

function Facts({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl bg-plate/70" tabIndex={0} role="group" aria-label={caption}>
      <table className="w-full text-right">
        <caption className="sr-only">{caption}</caption>
        <thead className="text-dim"><tr>{head.map((h, i) => <th key={h || i} scope="col" className={`px-2 py-2 align-bottom font-semibold ${i === 0 ? 'pl-3.5 text-left' : ''}`}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((row) => <tr key={row[0]} className="border-t border-rail">{row.map((cell, i) => (i === 0 ? <th key={i} scope="row" className="py-2 pr-2 pl-3.5 text-left font-semibold">{cell}</th> : <td key={i} className="px-2 py-2">{cell}</td>))}</tr>)}</tbody>
      </table>
    </div>
  );
}

const GLOVES = Object.entries(DEFENSE_WEIGHT).filter(([, w]) => w > 0).toSorted((a, b) => b[1] - a[1]);
const ranked = Object.entries(HOLD).map(([id, x]): [string, number] => [getPlayer(Number(id)).name, x]).toSorted((a, b) => b[1] - a[1]);
const HOLDERS = [...ranked.slice(0, 5), ...ranked.slice(-3)].map(([name, x]) => [name, signed(x)]);
const TIRED = ['Rested', 'Past limit', '20% past'];

function Formulas() {
  return (
    <section aria-labelledby="formulas" className="space-y-3">
      <div className="mb-5"><h2 id="formulas" className="text-3xl">The formulas</h2><p className="mt-2 max-w-[62ch] text-dim">“ln” is the natural logarithm. The engine adds and subtracts in log-odds, which keeps every chance between 0% and 100%.</p></div>

      <Section title="Rating a player">
        <p>Raw statistics from different years can’t be compared directly, so every player is measured against the average player in the same leagues and years, weighted by playing time.</p>
        <Sum>Rate = (what he did + league rate × cushion) ÷ (chances + cushion)<br />Edge = ln(rate ÷ (1 − rate)) − ln(league ÷ (1 − league))</Sum>
        <p>The cushion is a number of average results added to his record. A full career barely notices it. A short one gets pulled toward average.</p>
        <Facts caption="Cushion by statistic" head={['Rate', 'Hitters', 'Pitchers']} rows={['Walks', 'Hit by pitch', 'Strikeouts', 'Home runs', 'Hits in play', 'Doubles', 'Triples'].map((label, i) => [label, BAT_TRUST[i]!, ARM_TRUST[i] ?? 'Not used'])} />
        <p>Walks, hit batters, strikeouts and homers are per trip to the plate. Hits in play leave out home runs. Doubles and triples are shares of those hits.</p>
      </Section>

      <Section title="When two players meet">
        <Sum>Middle = (ln-odds of the hitter’s leagues + ln-odds of the pitcher’s leagues) ÷ 2<br />Total = middle + hitter’s edge × spread + pitcher’s edge × spread<br />Chance = 1 ÷ (1 + e<sup>−total</sup>)</Sum>
        <p>Spread is how widely talent varied where they meet, divided by how widely it varied in the player’s own time. In the 1920s and 1930s, home run power varied about twice as much as it does now.</p>
        <Facts caption="What each era was like" head={['Era', 'Runs', 'HR', 'SO', 'Spread']} rows={ERA_IDS.map((e) => { const x = eraEnvironments[e]; return [ERA_LABELS[e], x.runs.toFixed(2), percent(x.lg[3]!), percent(x.lg[2]!), `${x.sd[3]!.toFixed(2)}×`]; })} />
        <p>Runs are per team per game. Home runs and strikeouts are per trip to the plate. Spread is for home run power, compared with 2010 to 2025.</p>
      </Section>

      <Section title="Ballparks">
        <Sum>Home run chance × the park’s home run factor<br />Hit chance × the average of its single, double and triple factors</Sum>
        <p>1 is average. Coors Field’s {getStadium('Coors Field').factors.hr} means {Math.round((getStadium('Coors Field').factors.hr - 1) * 100)}% more home runs than a typical park.</p>
        <p>These are measured from real games: Baseball Savant’s figures for 2024 to 2026 for today’s parks, and Seamheads’ figures for the classics as they stood in 1955. For Hiram Bithorn Stadium they come from Retrosheet’s logs of the 43 games the Montreal Expos played there, taken halfway back to average because that’s a small sample.</p>
        <p>The Polo Grounds has five versions. Homers were rare before 1920 and one season can mislead, so three of the older four use a typical year from the park’s whole life. The second lasted only two seasons and has Seamheads’ figure for 1890, and the last is as it stood in 1955. For the first two only the home run effect is known, so the other three stay at 1. The first had no outfield wall, so it isn’t in the home run derby.</p>
        {PARK_GROUPS.map(({ label, parks }) => <div key={label}><h3 className="mb-1.5 text-lg font-semibold">{label}</h3><Facts caption={`${label}: ballpark factors`} head={['Ballpark', 'HR', '3B', '2B', '1B']} rows={parks.map(({ name, factors: f }) => [name, f.hr, f.triple, f.double, f.single])} /></div>)}
      </Section>

      <Section title="Fielders and tired pitchers">
        <p>Each fielder is rated from 1 to 10. The team’s rating is an average that counts the middle of the field more, and 7 is ordinary.</p>
        <Sum>Hits in play: total − 0.035 for each point above 7<br />Errors: league rate × e<sup>−0.07 × points above 7</sup></Sum>
        <Facts caption="How much each position counts" head={['Position', 'Weight']} rows={GLOVES.map(([position, w]) => [position, w])} />
        <p>A pitcher who throws past his limit gets worse in two stages. Walks, strikeouts and hits change the total before it becomes a chance. Home runs are multiplied.</p>
        <Facts caption="Effect of fatigue" head={['', 'BB', 'SO', 'Hits', 'HR']} rows={FATIGUE.map((f, i) => [TIRED[i]!, ...[f.bb, f.so, f.hit].map((x) => (x ? signed(x) : '0')), `×${f.hr}`])} />
      </Section>

      <Section title="One trip to the plate">
        <p>The engine draws a number between 0 and 1 and sees where it lands. The first slice is a walk, then a strikeout, a hit batter and a home run. Each slice is as wide as its chance, and the rest is a ball in play.</p>
        <Sum>Ball in play = 1 − walk − strikeout − hit by pitch − home run<br />Second draw below the hit chance = a hit<br />Third draw = triple, double or single</Sum>
        <p>The pitch count is filled in afterward to fit the result, so a strikeout always has three strikes and a walk always has four balls.</p>
        <p>The draws come from the game’s seed, a starting number. The same two teams with the same seed always play the same game.</p>
      </Section>

      <Section title="Balls in play and baserunning">
        <p>Speed is rated from 1 to 10, and 5 is ordinary. Each point above or below 5 changes the chance.</p>
        <Facts caption="Baserunning chances" head={['Play', 'Chance', 'Per speed point']} rows={[
          ['Scores from second on a single', '58%', '5%'], ['First to third on a single', '28%', '4%'], ['Scores from first on a double', '42%', '5%'], ['Scores from third on a deep fly', '85%', '3%'], ['Double play on a grounder', '50%', '−5%'],
        ]} />
        <p>With two outs, runners go on contact, which adds 12 points to the first three. A man on first only tries for third if it’s open. The double play chance also depends on how often his league turned them compared with today, and stays between 10% and 68%.</p>
        <p>45% of balls in play that aren’t hits are grounders and 37% are deep enough flies to score a runner from third. A runner on second tags up and takes third on 40% of those flies. When a grounder with a man on first isn’t a double play, 55% of the time the defense takes the lead runner. About 60% of errors put the batter on, and the rest let runners move up.</p>
        <Sum>Steal success = (steals + 20 × league success) ÷ (steals + caught + 20)<br />Steal tries = (career steals ÷ success) ÷ times on first base ÷ 0.88</Sum>
        <p>A runner on first can go when second is open. He runs a quarter as often once the score is more than four runs apart.</p>
      </Section>

      <Section title="Bunts, wild pitches and outs on the bases">
        <p>These come from the leagues each player was in, because they changed a lot over time and decide how many runs a rally is worth.</p>
        <Facts caption="What happened between hits in each era" head={['Era', 'Bunt', 'Steal', 'Safe', 'Out', 'Wild']} rows={ERA_IDS.map((e) => { const x = eraEnvironments[e]; const one = (n: number) => (n * 100).toFixed(1); return [ERA_LABELS[e], one(x.bunt), one(x.steal[0]!), Math.round(x.steal[1]! * 100), one(x.runOut), one(x.wild)]; })} />
        <p>All of these are percentages. Bunt is sacrifices per trip to the plate. Steal is tries per time on first, and Safe is how many worked. Out is runners thrown out on the bases, other than stealing, per runner. Wild is wild pitches, balks and passed balls per batter.</p>
        <p>A hitter bunts as often as he really did, and a pitcher has his own wild pitches. Where more runners were thrown out, more were also taking the extra base, so their chances go up by five points for each extra point of outs.</p>
      </Section>

      <Section title="Pitching with men on base">
        <p>Some pitchers gave up fewer runs than their hits and walks suggest, usually because they were better with men on. Others were the opposite. The engine plays each pitcher without this, compares the result with his real ERA, and works out how much he must have changed.</p>
        <Sum>With men on: his edge + {(1 - MEN_ON_SHARE).toFixed(2)} × his number<br />Bases empty: his edge − {MEN_ON_SHARE} × his number</Sum>
        <p>The two balance out, so his overall walks, strikeouts, homers and hits stay the same. The number is never more than 0.35 either way, and a short career is pulled toward zero. For Negro League pitchers, some of it may come from games that were never recorded.</p>
        <Facts caption="Pitchers who changed the most with men on" head={['Pitcher', 'His number']} rows={HOLDERS} />
      </Section>

      <Section title="Pitch limits and the bullpen">
        <Sum>Starter’s limit = outs per start × 5.3, between 78 and 135 pitches</Sum>
        <p>Outs he got in relief are taken out first. Someone with fewer than 20 real starts gets 85. Tight spots shorten a starter’s leash. He can also come out before the fifth if he gives up five runs.</p>
        <Facts caption="Reliever pitch limits" head={['Bullpen spot', 'Pitches']} rows={Object.entries(RELIEF_LIMITS).map(([slot, n]) => [slot, n])} />
        <p>The closer comes in from the ninth inning on with a lead of three or less. Setup men take big spots in the seventh and eighth. A reliever stays for at least 10 pitches or the end of the inning. Extra innings start with a runner on second.</p>
      </Section>

      <Section title="Win chance and player of the game">
        <p>Win chance comes from 40,000 simulated games. They show how many runs usually score from each mix of bases and outs, and the engine works backward from the last inning. It assumes two average teams.</p>
        <p>The player of the game is whoever earns the most points. Each play’s points are multiplied by how much the moment mattered: the inning, the score and the runners on base.</p>
        <Facts caption="Points for each play" head={['Play', 'Points']} rows={[
          ['Home run', '1.5, plus 1 per run'], ['Triple', '1.2'], ['Double', '0.8'], ['Single', '0.5'], ['Run batted in', '0.5'], ['Walk', '0.3'], ['Run scored or steal', '0.2'], ['Out', '−0.3'], ['Strikeout', '−0.35'], ['Caught stealing', '−0.4'], ['Double play', '−0.8'],
        ]} />
        <p>The pitcher gets the opposite of the points for each hit, walk and out, and loses 1 for each run. A win adds 5, a loss takes away 5, and a save adds 3. Everyone on the winning team gets 2 more.</p>
      </Section>

      <Section title="Home run derby">
        <Sum>Power = his home run rate in today’s game × 1.12<br />Chance per swing = (18% + 4.2 × power) × (0.6 + 0.4 × park factor), up to 68%<br />Exit speed = 100.5 + 85 × power, give or take 3.6 mph</Sum>
        <p>Each homer is then flown through the air in steps of a hundredth of a second, following the physics in Alan Nathan’s trajectory calculator. It has to clear the real wall. Higher parks have thinner air, so the ball carries further.</p>
        <Sum>Drag = ½ × air density × 0.385 × ball area × speed² ÷ mass<br />Lift = the same, with S ÷ (0.4 + 2.32 × S) in place of 0.385<br />S = ball radius × spin ÷ speed<br />Air density = sea level × e<sup>−feet ÷ 27,700</sup></Sum>
      </Section>

      <Section title="The statistics">
        <Sum>AVG = hits ÷ at-bats<br />OBP = (hits + walks + hit by pitch) ÷ (at-bats + walks + hit by pitch + sacrifice flies)<br />SLG = total bases ÷ at-bats<br />OPS = OBP + SLG<br />ERA = earned runs × 9 ÷ innings<br />WHIP = (walks + hits) ÷ innings</Sum>
      </Section>

      <Section title="How close it gets to history">
        <p>The engine replayed 210 hitters’ careers, 74 pitchers’ careers and 33 real league seasons against the leagues they played in. These are the average misses.</p>
        <Facts caption="Average miss against history" head={['', 'Average miss']} rows={[['Batting average', '.005'], ['On-base percentage', '.005'], ['Slugging', '.011'], ['Home runs per 650 times up', '1.1'], ['Pitcher’s ERA', '0.06'], ['Runs per team, 16 seasons used to set it up', '0.06'], ['Runs per team, 17 seasons it never saw', '0.09']]} />
        <p>The 17 unseen seasons are the honest test, because nothing in the engine was set using them. The biggest gap is 1905, at a quarter of a run a game too low.</p>
        <p>ERAs match this closely because of each pitcher’s number with men on base. From his walks, strikeouts, homers and hits alone, the average miss is 0.14. A few short-career relievers still come out about 0.2 too high.</p>
        <p>Speed and fielding ratings are the game’s own, not from the record. Left- and right-handed matchups, weather and injuries aren’t included. Negro League statistics cover recorded games only.</p>
        <button className="btn btn-line" onClick={goCheck}>Run the history check yourself</button>
      </Section>
    </section>
  );
}
