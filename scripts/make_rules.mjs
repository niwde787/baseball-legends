// Writes database.rules.json, the rules that keep rooms private and records honest. Run: node scripts/make_rules.mjs
// Paste the result into the Rules tab of the Realtime Database after any change.
import { writeFileSync } from 'node:fs';

/** Games between the same two people that count in one day: two full series. */
const CAP = 14;
const text = (max) => ({ '.validate': `newData.isString() && newData.val().length > 0 && newData.val().length <= ${max}` });
const nothingElse = { '.validate': false };

const room = "root.child('rooms').child($code)";
const seatIs = (seat, where = room) => `${where}.child('seats/${seat}/uid').val() === auth.uid`;
const myChair = `auth != null && ${room}.child('seats').child($seat).child('uid').val() === auth.uid`;

const rooms = {
  $code: {
    // Anyone with the code can look in until the second seat is taken. Nobody can list the rooms.
    '.read': "auth != null && (!data.exists() || !data.child('seats/guest').exists() || data.child('seats/host/uid').val() === auth.uid || data.child('seats/guest/uid').val() === auth.uid)",
    '.write': "auth != null && ((!data.exists() && newData.child('seats/host/uid').val() === auth.uid && !newData.child('seats/guest').exists() && !newData.child('log').exists()) || (!newData.exists() && data.child('seats/host/uid').val() === auth.uid))",
    '.validate': "$code.matches(/^[BCDFGHJKMNPQRTVWXZ2346789]{5}$/) && newData.hasChildren(['made', 'build', 'kind', 'clock', 'seats'])",
    made: { '.validate': 'newData.val() === now' },
    build: text(12),
    kind: { '.validate': "newData.val() === 'single' || newData.val() === 'series'" },
    clock: { '.validate': 'newData.val() === 30 || newData.val() === 60' },
    seats: {
      $seat: {
        '.write': `auth != null && $seat === 'guest' && ${room}.child('seats/host').exists() && ((!data.exists() && !${room}.child('log').exists() && newData.child('uid').val() === auth.uid && ${room}.child('seats/host/uid').val() !== auth.uid) || (data.child('uid').val() === auth.uid && !newData.exists()))`,
        '.validate': "($seat === 'host' || $seat === 'guest') && newData.hasChildren(['uid', 'name', 'team', 'park'])",
        uid: { '.validate': 'newData.val() === auth.uid' },
        name: text(18), team: text(18), park: text(40), $other: nothingElse,
      },
    },
    // A move can be added after the last one, in your own name, and never changed.
    log: {
      $n: {
        '.write': `auth != null && !data.exists() && newData.exists() && ${room}.child('seats').child(newData.child('by').val()).child('uid').val() === auth.uid && ($n === 'n0000' || data.parent().child(newData.child('after').val()).exists())`,
        '.validate': "$n.matches(/^n[0-9]{4}$/) && newData.hasChildren(['by', 'at', 'do', 'after'])",
        by: { '.validate': "newData.val() === 'host' || newData.val() === 'guest'" },
        at: { '.validate': 'newData.val() === now' },
        do: { '.validate': 'newData.isString() && newData.val().length <= 24' },
        after: { '.validate': 'newData.isString() && newData.val().length <= 5' },
        $other: nothingElse,
      },
    },
    here: { $seat: { '.write': myChair, '.validate': 'newData.isNumber() || newData.isBoolean()' } },
    say: {
      $seat: {
        '.write': myChair, '.validate': "newData.hasChildren(['what', 'at'])",
        what: { '.validate': 'newData.isNumber() && newData.val() >= 0 && newData.val() < 10' },
        at: { '.validate': 'newData.val() === now' },
        $other: nothingElse,
      },
    },
    $other: nothingElse,
  },
};

// --- Results: both phones say how a game comes out, and it counts only if they say the same thing. ---------------------

const from = "root.child('rooms').child(newData.child('room').val())";
const same = (seat) => ['uid', 'name', 'team'].map((k) => `newData.child('${seat}/${k}').val() === ${from}.child('seats/${seat}/${k}').val()`).join(' && ');
const old = (id) => `root.child('results').child(${id})`;
const after = (steps) => `newData${'.parent()'.repeat(steps)}`;
const player = (id) => `(${old(id)}.child('host/uid').val() === auth.uid || ${old(id)}.child('guest/uid').val() === auth.uid)`;
const agreed = (id) => `${old(id)}.child('say/host').exists() && ${old(id)}.child('say/host').val() === ${old(id)}.child('say/guest').val()`;
const today = (value) => `${value} * 86400000 <= now && ${value} * 86400000 + 86400000 > now`;
const num = (path) => `(${path}.exists() ? ${path}.val() : 0)`;

const results = {
  $id: {
    '.read': "auth != null && (!data.exists() || data.child('host/uid').val() === auth.uid || data.child('guest/uid').val() === auth.uid)",
    '.write': `auth != null && !data.exists() && newData.exists() && ${same('host')} && ${same('guest')} && !newData.child('done').exists() && ((${seatIs('host', from)} && !newData.child('say/guest').exists()) || (${seatIs('guest', from)} && !newData.child('say/host').exists()))`,
    '.validate': "$id.matches(/^[A-Za-z0-9]{8,40}$/) && $id.beginsWith(newData.child('room').val()) && newData.hasChildren(['room', 'pair', 'at', 'host', 'guest', 'say'])",
    room: text(5),
    pair: { '.validate': "newData.val() === (newData.parent().child('host/uid').val() < newData.parent().child('guest/uid').val() ? newData.parent().child('host/uid').val() + '_' + newData.parent().child('guest/uid').val() : newData.parent().child('guest/uid').val() + '_' + newData.parent().child('host/uid').val())" },
    at: { '.validate': 'newData.val() === now' },
    host: { uid: text(128), name: text(18), team: text(18), $other: nothingElse },
    guest: { uid: text(128), name: text(18), team: text(18), $other: nothingElse },
    // For example host:5-3, with :S when it wins a series.
    say: {
      $seat: {
        '.write': `auth != null && !data.exists() && newData.exists() && ${old('$id')}.child($seat).child('uid').val() === auth.uid`,
        '.validate': "($seat === 'host' || $seat === 'guest') && newData.isString() && newData.val().matches(/^(host|guest):[0-9]{1,2}-[0-9]{1,2}(:S)?$/)",
      },
    },
    // Counting a game has to update both players and the pair at once, so nobody can count only their wins.
    done: {
      '.write': `auth != null && !data.exists() && ${player('$id')} && ${agreed('$id')} && ((newData.val() === true && ${after(3)}.child('pairs').child(${old('$id')}.child('pair').val()).child('last').val() === $id && ${after(3)}.child('players').child(${old('$id')}.child('host/uid').val()).child('last').val() === $id && ${after(3)}.child('players').child(${old('$id')}.child('guest/uid').val()).child('last').val() === $id) || (newData.val() === 'skip' && root.child('pairs').child(${old('$id')}.child('pair').val()).child('today').val() >= ${CAP} && ${today(`root.child('pairs').child(${old('$id')}.child('pair').val()).child('day').val()`)}))`,
      '.validate': "newData.val() === true || newData.val() === 'skip'",
    },
    $other: nothingElse,
  },
};

const R = "newData.child('last').val()";
const counting = `auth != null && newData.exists() && newData.child('last').isString() && ${old(R)}.exists() && !${old(R)}.child('done').exists() && ${after(2)}.child('results').child(${R}).child('done').val() === true && ${player(R)} && ${agreed(R)}`;
const sayWon = (seat) => `${old(R)}.child('say/host').val().beginsWith('${seat}:')`;
const plusOne = (field, test) => `newData.child('${field}').val() === ${num(`data.child('${field}')`)} + (${test} ? 1 : 0)`;
const asSeat = (seat, other) => `($uid === ${old(R)}.child('${seat}/uid').val() && ${plusOne('w', sayWon(seat))} && ${plusOne('l', sayWon(other))} && ${plusOne('s', `${sayWon(seat)} && ${old(R)}.child('say/host').val().endsWith(':S')`)} && newData.child('name').val() === ${old(R)}.child('${seat}/name').val() && newData.child('team').val() === ${old(R)}.child('${seat}/team').val())`;

const players = {
  '.read': 'auth != null',
  '.indexOn': ['w'],
  $uid: {
    // Anyone may take themselves off the board, which also starts them over at zero.
    '.write': `(auth != null && $uid === auth.uid && !newData.exists()) || (${counting} && (${asSeat('host', 'guest')} || ${asSeat('guest', 'host')}))`,
    '.validate': "newData.hasChildren(['name', 'team', 'w', 'l', 's', 'last', 'at'])",
    name: text(18), team: text(18),
    w: { '.validate': 'newData.isNumber()' }, l: { '.validate': 'newData.isNumber()' }, s: { '.validate': 'newData.isNumber()' },
    last: text(40), at: { '.validate': 'newData.val() === now' }, $other: nothingElse,
  },
};

const wins = (seat) => `newData.child('w').child(${old(R)}.child('${seat}/uid').val()).val() === ${num(`data.child('w').child(${old(R)}.child('${seat}/uid').val())`)} + (${sayWon(seat)} ? 1 : 0)`;
const pairs = {
  $pair: {
    '.read': "auth != null && ($pair.beginsWith(auth.uid + '_') || $pair.endsWith('_' + auth.uid))",
    '.write': `${counting} && $pair === ${old(R)}.child('pair').val() && ${wins('host')} && ${wins('guest')} && ${today("newData.child('day').val()")} && newData.child('today').val() === (data.child('day').val() === newData.child('day').val() ? data.child('today').val() + 1 : 1) && newData.child('today').val() <= ${CAP}`,
    '.validate': "newData.hasChildren(['w', 'last', 'day', 'today'])",
    w: { $uid: { '.validate': "newData.isNumber() && ($pair.beginsWith($uid + '_') || $pair.endsWith('_' + $uid))" } },
    last: text(40), day: { '.validate': 'newData.isNumber()' }, today: { '.validate': 'newData.isNumber()' }, $other: nothingElse,
  },
};

/** Each player's own list of games, newest last, which only they can see. */
const mine = {
  $uid: {
    '.read': 'auth != null && $uid === auth.uid', '.indexOn': '.value',
    $id: { '.write': 'auth != null && $uid === auth.uid && !data.exists()', '.validate': `newData.val() === now && ${after(3)}.child('results').child($id).child('say').exists()` },
  },
};

/** The email each player gives. Only they can read it here, and whoever runs the game sees it in the console. */
const emails = {
  $uid: {
    '.read': 'auth != null && $uid === auth.uid', '.write': 'auth != null && $uid === auth.uid',
    '.validate': "newData.hasChildren(['email', 'at'])",
    email: { '.validate': "newData.isString() && newData.val().length <= 120 && newData.val().matches(/^[^ @]+@[^ @]+[.][^ @.]+$/)" },
    at: { '.validate': 'newData.val() === now' }, $other: nothingElse,
  },
};

writeFileSync(new URL('../database.rules.json', import.meta.url), `${JSON.stringify({ rules: { rooms, results, players, pairs, mine, emails } }, null, 2)}\n`);
