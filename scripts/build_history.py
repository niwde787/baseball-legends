"""Builds the game's player data from the Lahman database (1871-2025).

For every player: real career totals, plus what an average player did in the same leagues in the same
years. The engine only ever uses the difference between the two.
"""
import json, re, sys, collections
import numpy as np, pandas as pd, pyreadr

DATA, GAME = sys.argv[1], sys.argv[2]
table = lambda n: pyreadr.read_r(f'{DATA}/{n}.RData')[n]
bat, pit, ppl, teams, hof = [table(x) for x in ('Batting', 'Pitching', 'People', 'Teams', 'HallOfFame')]
for d in (bat, pit, teams): d['lgID'] = d.lgID.astype(str); d['yearID'] = d.yearID.astype(int); d['teamID'] = d.teamID.astype(str)
NEGRO = {'NNL', 'NN2', 'NAL', 'ANL', 'ECL', 'EWL', 'NSL', 'IND', 'EAS', 'WES'}
bat['neg'] = bat.lgID.isin(NEGRO); pit['neg'] = pit.lgID.isin(NEGRO)
# Negro League batting strikeouts are mostly missing or logged as zero, so they count as unknown.
bat.loc[bat.neg, ['SO', 'CS']] = np.nan
for c in ('HBP', 'SF', 'SH'): bat[c] = bat[c].fillna(0)
bat['PA'] = bat.AB + bat.BB + bat.HBP + bat.SF + bat.SH
pit = pit.fillna({'HBP': 0, 'HR': 0, 'BB': 0, 'SO': 0})
pit['BF'] = pit.BFP.where(pit.BFP > 0, pit.IPouts + pit.H + pit.BB + pit.HBP).fillna(0)
pit.loc[pit.BF < pit.H + pit.BB + pit.HBP + pit.SO, 'BF'] = pit.IPouts + pit.H + pit.BB + pit.HBP

games = bat.groupby(['playerID', 'yearID']).G.sum().to_frame('gb').join(pit.groupby(['playerID', 'yearID']).G.sum().to_frame('gp')).fillna(0)
hurlers = set(games[games.gp > games.gb * 0.5].index)
bat['hurler'] = [k in hurlers for k in zip(bat.playerID, bat.yearID)]
bats = bat[~bat.hurler]
KEYS = ['bb', 'hbp', 'so', 'hr', 'hit', 'd', 't']
R = lambda v, n=5: [round(float(x), n) for x in v]

def league_bat(q, p):
    """Average non-pitcher in one league and year."""
    s = q[['PA', 'AB', 'H', 'X2B', 'X3B', 'HR', 'BB', 'HBP', 'SF']].sum()
    known = q[q.SO.notna()]
    so = known.SO.sum() / known.PA.sum() if known.PA.sum() > s.PA * 0.5 and known.SO.sum() > 0 else p.SO.sum() / max(p.BF.sum(), 1)
    inplay = s.AB - so * s.PA - s.HR + s.SF
    other = s.H - s.HR
    return [s.BB / s.PA, s.HBP / s.PA, so, s.HR / s.PA, other / inplay, s.X2B / other, s.X3B / other]
def league_pit(p):
    s = p[['BF', 'H', 'HR', 'BB', 'SO', 'HBP']].sum()
    return [s.BB / s.BF, s.HBP / s.BF, s.SO / s.BF, s.HR / s.BF, (s.H - s.HR) / (s.BF - s.BB - s.HBP - s.SO - s.HR), 0, 0]
pg = {k: g for k, g in pit.groupby(['yearID', 'lgID'])}
LB = {k: league_bat(g, pg[k]) for k, g in bats.groupby(['yearID', 'lgID']) if k in pg and g.PA.sum() > 500}
ALL = {k: league_bat(g, pg[k]) for k, g in bat.groupby(['yearID', 'lgID']) if k in pg and g.PA.sum() > 500}
LP = {k: league_pit(g) for k, g in pg.items() if g.BF.sum() > 500}
EXTRA = {}
for k, g in teams.groupby(['yearID', 'lgID']):
    if k not in LP: continue
    p = pg[k]; inplay = (p.BF - p.BB - p.HBP - p.SO - p.HR).sum(); on = (p.H - p.HR).sum() + p.BB.sum() + p.HBP.sum()
    EXTRA[k] = [g.E.sum() / inplay, g.DP.sum() / on if g.DP.notna().all() and g.DP.sum() > 0 else np.nan, g.R.sum() / g.G.sum()]
# --- What happens between hits: bunts, steals, outs on the bases, and pitches that get away ------------------------
field = table('Fielding'); field['lgID'] = field.lgID.astype(str); field['yearID'] = field.yearID.astype(int)
passed = field[field.POS.astype(str) == 'C'].groupby(['yearID', 'lgID']).PB.sum()
clubs = {k: g for k, g in teams.groupby(['yearID', 'lgID'])}
sides = {k: g for k, g in bat.groupby(['yearID', 'lgID'])}
MAJOR = ('AL', 'NL')
def caught(k):
    """Share of steals that worked, where most of the times caught were written down."""
    g = sides[k]; known = g[g.CS.notna()]
    return known.SB.sum() / (known.SB.sum() + known.CS.sum()) if known.SB.sum() > 0.9 * g.SB.sum() and known.CS.sum() > 0.15 * known.SB.sum() else np.nan
SAFE = {k: caught(k) for k in sides if k[1] in MAJOR}
def near(k, known):
    far = min(abs(y - k[0]) for y, l in known); return float(np.mean([v for (y, l), v in known.items() if abs(y - k[0]) <= far + 1]))
SAFE = {k: near(k, {j: v for j, v in SAFE.items() if not np.isnan(v)}) if k not in SAFE or np.isnan(SAFE[k]) else SAFE[k] for k in sides}
MOVES = {}
for k in EXTRA:
    if k[1] not in MAJOR: continue
    s = sides[k][['AB', 'H', 'X2B', 'X3B', 'HR', 'BB', 'HBP', 'SF', 'SH', 'SB', 'PA', 'GIDP']].sum(); q = clubs[k]; p = pg[k]
    reach = s.H - s.HR + s.BB + s.HBP; first = s.H - s.X2B - s.X3B - s.HR + s.BB + s.HBP
    out = s.SB * (1 / SAFE[k] - 1)
    twins = s.GIDP if s.GIDP > 100 else 0.77 * q.DP.sum()
    # Every out is on the books. Take away the ones we know about and what's left happened on the bases.
    left = p.IPouts.sum() - (s.AB - s.H + s.SH + s.SF) - twins + 0.6 * q.E.sum() - out
    MOVES[k] = [s.SH / s.PA, s.SB / SAFE[k] / first, SAFE[k], max(left / reach, 0.012), (p.WP.fillna(0).sum() + p.BK.fillna(0).sum()) / p.BF.sum(), passed.get(k, 0) / p.BF.sum()]
# One league's leftovers are noisy, so outs on the bases are averaged over the years around it.
smooth = {k: float(np.mean([MOVES[j][3] for j in MOVES if abs(j[0] - k[0]) <= 2])) for k in MOVES}
for k in MOVES: MOVES[k][3] = smooth[k]
def moves(k): return MOVES[k] if k in MOVES else list(np.mean([MOVES[j] for j in MOVES if abs(j[0] - k[0]) <= max(1, min(abs(i[0] - k[0]) for i in MOVES))], axis=0))
MOVES = {k: moves(k) for k in EXTRA}
def between(ks, w):
    """The same numbers averaged over some league seasons: bunts, steal tries, steals that worked, outs on the bases, pitches that got away."""
    m = np.average([MOVES[k] for k in ks], axis=0, weights=w)
    return dict(bunt=round(float(m[0]), 4), steal=R(m[1:3], 4), runOut=round(float(m[3]), 4), wild=round(float(m[4] + m[5]), 4)), m

for k in EXTRA:
    if np.isnan(EXTRA[k][1]):
        near = [EXTRA[j][1] for j in EXTRA if j[1] in ('AL', 'NL') and abs(j[0] - k[0]) <= 3 and not np.isnan(EXTRA[j][1])]
        EXTRA[k][1] = float(np.mean(near)) if near else 0.105

# --- How spread out talent was, year by year, after taking out luck -------------------------------------------
logit = lambda p: np.log(p / (1 - p))
def spread(rows, need):
    """rows: per player-season (successes, trials). Returns the real standard deviation of talent in log-odds."""
    x, n = rows[:, 0], rows[:, 1]
    ok = n >= need; x, n = x[ok], n[ok]
    if len(n) < 25: return np.nan
    m = x.sum() / n.sum(); k = 30
    p = (x + m * k) / (n + k)
    signal = np.average((p - m) ** 2, weights=n) - np.average(m * (1 - m) * n / (n + k) ** 2, weights=n)
    shrink = np.average((n / (n + k)) ** 2, weights=n)
    return np.sqrt(max(signal, 1e-7) / shrink) / (m * (1 - m))
def yearly(d, cols, need):
    out = {}
    for y in range(1890, 2026):
        q = d[(d.yearID >= y - 4) & (d.yearID <= y + 4) & ~d.neg]
        out[y] = [spread(np.c_[a(q), b(q)].astype(float), need) if a else 1.0 for a, b in cols]
    return pd.DataFrame(out).T
bs = bats[(bats.PA >= 150)].copy(); bs['K'] = bs.SO.fillna(0); bs['pk'] = bs.PA.where(bs.SO.notna(), 0)
sb = yearly(bs, [(lambda q: q.BB, lambda q: q.PA), (lambda q: q.HBP, lambda q: q.PA), (lambda q: q.K, lambda q: q.pk), (lambda q: q.HR, lambda q: q.PA), (lambda q: q.H - q.HR, lambda q: q.AB - q.K - q.HR + q.SF),
                 (lambda q: q.X2B, lambda q: (q.H - q.HR).clip(lower=1)), (lambda q: q.X3B, lambda q: (q.H - q.HR).clip(lower=1))], 25)
ps = pit[pit.BF >= 150]
sp = yearly(ps, [(lambda q: q.BB, lambda q: q.BF), (lambda q: q.HBP, lambda q: q.BF), (lambda q: q.SO, lambda q: q.BF), (lambda q: q.HR, lambda q: q.BF), (lambda q: q.H - q.HR, lambda q: q.BF - q.BB - q.HBP - q.SO - q.HR)], 100)
def relative(t):
    ref = t.loc[2010:2025].mean(); return (t / ref).clip(0.7, 2.2).bfill().ffill()
sb, sp = relative(sb), relative(sp)
print('Talent spread compared with today\n', sb.loc[[1905, 1915, 1927, 1938, 1950, 1968, 1978, 1988, 1998, 2008, 2020]].set_axis(KEYS, axis=1).round(2), '\n', sp.loc[[1905, 1927, 1950, 1968, 1985, 1998, 2020]].set_axis(KEYS[:5], axis=1).round(2))

# --- Players --------------------------------------------------------------------------------------------------------
matched = json.load(open(sys.argv[3] + '/matched.json'))
matched += [dict(id=i, pid=p, name=n) for i, p, n in json.load(open(sys.argv[3] + '/extra.json'))]
info = {}
src = open(sys.argv[3] + '/roster.txt').read()
for m in re.finditer(r"\{ id: (\d+), name: (?:'([^']+)'|\"([^\"]+)\"), positions: \[([^\]]*)\](.*)\},?\n", src):
    s = re.search(r"speed: (\d+), defense: (\d+)", m[5])
    info[int(m[1])] = dict(name=m[2] or m[3], positions=[x.strip(" '") for x in m[4].split(',')], speed=int(s[1]) if s else None, defense=int(s[2]) if s else None, twoWay='batting:' in m[5] and 'pitching:' in m[5], hits='batting:' in m[5], throws='pitching:' in m[5])
inducted = set(hof[(hof.inducted.astype(str) == 'Y')].playerID)
tname = {(r.yearID, r.teamID): r.name for r in teams.itertuples()}
def era(y): return 'dead' if y < 1920 else '30s' if y < 1946 else '50s' if y < 1970 else '70s' if y < 1980 else '80s' if y < 1990 else '90s' if y < 2006 else 'modern'
LATE = {'beltrca01': 'Hall of Famer', 'jonesan01': 'Hall of Famer', 'colege01': 'Active'}
players, context = [], {}
for m in sorted(matched, key=lambda m: list(info).index(m['id'])):
    i = info[m['id']]; q = bat[bat.playerID == m['pid']]; p = pit[pit.playerID == m['pid']]
    seasons = q if i['hits'] else p
    w = seasons.PA if i['hits'] else seasons.BF
    years = [int(seasons.yearID.min()), int(seasons.yearID.max())]
    main = seasons.groupby('teamID').G.sum().idxmax(); my = seasons[seasons.teamID == main]
    club = collections.Counter(tname.get((y, main), main) for y in my.yearID).most_common(1)[0][0]
    # Checked by hand: inducted in July 2026, after this edition of the database, and one pitcher who missed 2025 injured.
    status = LATE.get(m['pid']) or ('Active' if years[1] == 2025 else 'Hall of Famer' if m['pid'] in inducted else 'Legend')
    o = dict(id=m['id'], name=i['name'], positions=i['positions'], status=status, era=era(np.average(seasons.yearID, weights=w)), years=years, team=club)
    c = {}
    def gather(rows, weight, tab, sds):
        ks = [(k, x, y) for k, x, y in zip(zip(rows.yearID, rows.lgID), weight, rows.yearID) if k in tab and x > 0]
        W = np.array([x for _, x, _ in ks], float)
        return np.average([tab[k] for k, _, _ in ks], axis=0, weights=W), np.average([sds.loc[max(1890, y)].values for _, _, y in ks], axis=0, weights=W), np.average([EXTRA.get(k, EXTRA[min(EXTRA, key=lambda j: abs(j[0] - k[0]))]) for k, _, _ in ks], axis=0, weights=W)
    def around(rows, weight):
        ks = [((y, l) if (y, l) in MOVES else min(MOVES, key=lambda j: abs(j[0] - y)), x) for y, l, x in zip(rows.yearID, rows.lgID, weight) if x > 0]
        return between([k for k, _ in ks], [x for _, x in ks])
    if i['hits']:
        s = q[['G', 'AB', 'R', 'H', 'X2B', 'X3B', 'HR', 'RBI', 'BB', 'HBP', 'SF', 'SB', 'PA']].sum()
        known = q[q.SO.notna()]; cs = q[q.CS.notna()]
        lg, sd, ex = gather(q, q.PA, LB, sb)
        # The strikeout average has to come from the same seasons his strikeouts do.
        kl = [(LB[k][2], x) for k, x in zip(zip(known.yearID, known.lgID), known.PA) if k in LB and x > 0]
        b = dict(g=s.G, ab=s.AB, r=s.R, h=s.H, d=s.X2B, t=s.X3B, hr=s.HR, rbi=s.RBI, bb=s.BB, so=known.SO.sum() if known.PA.sum() > 0.7 * s.PA else None, hbp=s.HBP, sf=s.SF, sb=s.SB, pa=s.PA)
        o.update(speed=i['speed'], defense=i['defense'], batting={k: None if v is None else int(v) for k, v in b.items()})
        c['bat'] = dict(lg=R(lg), sd=R(sd, 3), err=round(float(ex[0]), 4), dp=round(float(ex[1]), 4), so=[int(known.SO.sum()), int(known.PA.sum()), round(float(np.average([a for a, _ in kl], weights=[x for _, x in kl])), 5) if kl else 0], cs=[int(cs.SB.sum()), int(cs.CS.sum())])
        here, _ = around(q, q.PA)
        # He bunts as often as he really did.
        c['bat'].update(here, bunt=round(float((q.SH.sum() + here['bunt'] * 150) / (s.PA + 150)), 4))
    if i['throws']:
        s = p[['G', 'GS', 'W', 'L', 'SV', 'IPouts', 'H', 'ER', 'HR', 'BB', 'SO', 'HBP', 'BF']].sum()
        lg, sd, ex = gather(p, p.BF, LP, sp); env, _, _ = gather(p, p.BF, LB, sb)
        o['pitching'] = {k: int(v) for k, v in dict(g=s.G, gs=s.GS, w=s.W, l=s.L, sv=s.SV, outs=s.IPouts, h=s.H, er=s.ER, hr=s.HR, bb=s.BB, so=s.SO, hbp=s.HBP, bf=s.BF).items()}
        c['arm'] = dict(cmp=R(lg[:5]), lg=R(env), sd=R(sd, 3), err=round(float(ex[0]), 4), dp=round(float(ex[1]), 4))
        here, rates = around(p, p.BF)
        # His own wild pitches and balks, with his leagues' passed balls.
        c['arm'].update(here, wild=round(float((p.WP.fillna(0).sum() + p.BK.fillna(0).sum() + rates[4] * 400) / (s.BF + 400) + rates[5]), 4))
    players.append(o); context[m['id']] = c

# --- Eras and sample seasons -------------------------------------------------------------------------------------------
spans = {'dead': (1901, 1919), '30s': (1920, 1945), '50s': (1946, 1969), '70s': (1970, 1979), '80s': (1980, 1989), '90s': (1990, 2005), 'modern': (2006, 2025)}
def env(y0, y1, lgs=('AL', 'NL')):
    ks = [k for k in LB if y0 <= k[0] <= y1 and k[1] in lgs]; w = [bats[(bats.yearID == k[0]) & (bats.lgID == k[1])].PA.sum() for k in ks]
    e = np.average([EXTRA[k] for k in ks], axis=0, weights=w)
    return dict(lg=R(np.average([LB[k] for k in ks], axis=0, weights=w)), sd=R(sb.loc[y0:y1].mean(), 3), sdArm=R(sp.loc[y0:y1].mean(), 3), err=round(float(e[0]), 4), dp=round(float(e[1]), 4), runs=round(float(e[2]), 2), **between(ks, w)[0])
eras = {k: env(*v) for k, v in spans.items()}
# Pitchers batted in these leagues before the DH, so they belong in the comparison.
def replay(which): return {f'{y} {l}': {**env(y, y, (l,)), 'lg': R(ALL[(y, l)])} for y, l in which}
seasons = replay([(1908, 'NL'), (1913, 'AL'), (1921, 'AL'), (1930, 'NL'), (1941, 'AL'), (1954, 'NL'), (1968, 'AL'), (1976, 'AL'), (1987, 'AL'), (1993, 'AL'), (2000, 'AL'), (2008, 'AL'), (2014, 'AL'), (2019, 'AL'), (2024, 'AL'), (2025, 'NL')])
# Never used to set anything in the engine, so they show how well it does on seasons it hasn't seen.
unseen = replay([(1905, 'AL'), (1911, 'NL'), (1917, 'AL'), (1925, 'NL'), (1936, 'AL'), (1945, 'NL'), (1950, 'AL'), (1959, 'NL'), (1965, 'AL'), (1972, 'NL'), (1980, 'NL'), (1984, 'AL'), (1996, 'NL'), (2004, 'NL'), (2011, 'NL'), (2017, 'NL'), (2022, 'AL')])

def js(o):
    if isinstance(o, dict): return '{ ' + ', '.join(f'{k}: {js(v)}' for k, v in o.items()) + ' }'
    if isinstance(o, list): return '[' + ', '.join(js(v) for v in o) + ']'
    if o is None: return 'null'
    if isinstance(o, str): return json.dumps(o, ensure_ascii=False) if "'" in o else f"'{o}'"
    return re.sub(r'^(-?)0\.', r'\1.', str(o)) if isinstance(o, float) else str(o)
HEAD = '// Generated by scripts/build_history.py from the Lahman Baseball Database, 1871-2025 (CC BY-SA 3.0). Don\'t edit by hand.\n'
open(f'{GAME}/players.ts', 'w').write(HEAD + "import type { Player } from '../types';\n\nexport const players: readonly Player[] = [\n" + ''.join(f'  {js(p)},\n' for p in players) + '];\n\nconst byId = new Map(players.map((p) => [p.id, p]));\n\nexport function getPlayer(id: number): Player {\n  const player = byId.get(id);\n  if (!player) throw new Error(`Unknown player id ${id}`);\n  return player;\n}\n')
open(f'{GAME}/history.ts', 'w').write(HEAD + "import type { EraId } from '../types';\nimport type { Environment, PlayerContext } from '../matchup';\n\n// Rates in order: walks, hit by pitch, strikeouts and homers per plate appearance, hits per ball in play, then doubles and triples per non-homer hit.\n" +
  'export const eraEnvironments: Record<EraId, Environment> = {\n' + ''.join(f"  {k if k in ('dead', 'modern') else repr(k)}: {js(v)},\n" for k, v in eras.items()) + '};\n\n/** Real league seasons, used to check that the engine scores runs the way each one did. */\nexport const checkSeasons: Record<string, Environment> = {\n' + ''.join(f"  '{k}': {js(v)},\n" for k, v in seasons.items()) + '};\n\n/** Seasons that were never used to set anything in the engine, for an honest test. */\nexport const unseenSeasons: Record<string, Environment> = {\n' + ''.join(f"  '{k}': {js(v)},\n" for k, v in unseen.items()) + '};\n\nexport const contexts: Record<number, PlayerContext> = {\n' + ''.join(f'  {k}: {js(v)},\n' for k, v in context.items()) + '};\n')
print(collections.Counter(p['status'] for p in players), collections.Counter(p['era'] for p in players))
for n in ('Babe Ruth', 'Josh Gibson', 'Aaron Judge', 'Ty Cobb', 'Sandy Koufax'): print(js(next(p for p in players if p['name'] == n)), context[next(p for p in players if p['name'] == n)['id']])
print({k: (v['lg'], v['err'], v['dp'], v['runs']) for k, v in eras.items()})
