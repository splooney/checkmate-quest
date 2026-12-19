/* Checkmate Quest: world data (maps, people, story). Classic script. */
(function () {
  // tile char -> [sprite name, solid]
  const LEGEND = {
    '.': ['grass', 0], ',': ['grass2', 0], '*': ['flowers', 0], '=': ['path', 0], 's': ['sand', 0],
    '~': ['water', 1], 'T': ['tree', 1], 'P': ['pine', 1], 'o': ['rock', 1], 'b': ['bush', 1],
    'f': ['fence', 1], '#': ['wall', 1], 'W': ['wall_top', 1], '_': ['floor', 0], 'c': ['carpet', 0],
    'x': ['checker', 0], 'R': ['roof', 1], 'B': ['roof_blue', 1], 'h': ['house_wall', 1], 'w': ['window', 1],
    'D': ['door', 0], 'G': ['castle_door', 0], 'H': ['bridge', 0], 'S': ['sign', 1], 'v': ['stairs', 0],
    't': ['torch', 1], 'I': ['pillar', 1], 'K': ['throne', 1], 'V': ['cave', 0], 'n': ['snow', 0],
    'i': ['ice_tree', 1], 'L': ['lava', 1], 'd': ['dark_floor', 0], 'Z': ['statue', 1], ' ': [null, 1]
  };

  // Board colours per region: [light, dark, frame]
  const THEMES = {
    village: ['#ecd9ad', '#a4733f', '#5a3a1c'],
    woods: ['#dfe6b4', '#5f8a3c', '#2c4a1e'],
    harbor: ['#e9e2c8', '#3f7fa6', '#1f3e5a'],
    snow: ['#eef6ff', '#7fa6cf', '#34507a'],
    castle: ['#c9b8d8', '#5a3f74', '#24152f'],
    riddle: ['#e6dcc4', '#8a8a7a', '#3b3b33']
  };

  const room = (rows) => rows;

  // ----- trainers ------------------------------------------------------
  // elo: playing strength as a chess rating (see eloStrength in newbie.js); time: optional ms per move; color: the PLAYER's colour
  const T = (o) => Object.assign({ sight: 0, color: 'w', portrait: 'pawn_grunt' }, o);

  const MAPS = {
    home: {
      name: "Corbin's house", music: 'home', theme: 'village',
      rows: room([
        '#t######t#',
        '#________#',
        '#_cc_____#',
        '#_cc_____#',
        '#________c',
        '#________#',
        '####c#####'
      ]),
      warps: [{ x: 4, y: 6, to: 'village', tx: 4, ty: 5, dir: 'down' }, { x: 9, y: 4, to: 'trophy', tx: 1, ty: 3, dir: 'right' }],
      npcs: [
        { id: 'mom', sprite: 'mom', x: 6, y: 2, dir: 'down', name: 'Mom', gift: { owl: 2, scroll: 2, coins: 50, fish: 1, yarn: 1, life: 1 },
          giftText: ['Corbin! You are up at last.', 'The Black King Vorlund has stolen the crown of Rankfall and frozen every clock in the land.',
            'Folk say only a true checkmate can break his spell. Three shard-keepers guard the way to his castle.',
            'Take these: two Owl Feathers to show you a good move, two Undo Scrolls to take one back, and 50 coins.',
            'And take Joey with you. That big fluffy furball would follow you anyway.',
            'He brought his own tricks: a Fish Treat, a Yarn Ball and a Ninth Life. Tap the Joey button in a battle to use them.',
            'Elder Rowan waits by the north road. Play him first, he will teach you.'],
          talk: ['Rest at the inn whenever you need. Your progress is kept there.', 'Your trophies go in the little room to the east. Joey keeps his costumes in there too.', 'Be brave, but think before every move!'] }
      ]
    },

    trophy: {
      name: 'Trophy room', music: 'trophy', theme: 'village',
      rows: room([
        '#t########t#',
        '#__________#',
        '#__________#',
        'c__________#',
        '#__________#',
        '#__________#',
        '############'
      ]),
      warps: [{ x: 0, y: 3, to: 'home', tx: 8, ty: 4, dir: 'left' }],
      npcs: [],
      objs: [
        { type: 'trophy', id: 'tr_elder', of: 'elder', tile: 'trophy_gold', x: 2, y: 1, what: 'a gold cup for Corbin\'s very first win' },
        { type: 'trophy', id: 'tr_thornwick', of: 'thornwick', tile: 'shard', x: 3, y: 1, what: 'the Crown Shard won from' },
        { type: 'trophy', id: 'tr_brine', of: 'brine', tile: 'shard', x: 4, y: 1, what: 'the Crown Shard won from' },
        { type: 'trophy', id: 'tr_glacia', of: 'glacia', tile: 'shard', x: 5, y: 1, what: 'the Crown Shard won from' },
        { type: 'trophy', id: 'tr_vorlund', of: 'vorlund', tile: 'crown_case', x: 6, y: 1, what: 'the true crown of Rankfall, taken back from' },
        { type: 'trophy', id: 'tr_ginger', of: 'ginger', tile: 'trophy_cat', x: 7, y: 1, what: 'Joey\'s paw cup for beating' },
        { type: 'trophy', id: 'tr_sardine', of: 'sardine', tile: 'trophy_cat', x: 8, y: 1, what: 'Joey\'s paw cup for beating' },
        { type: 'trophy', id: 'tr_snowpaw', of: 'snowpaw', tile: 'trophy_cat', x: 9, y: 1, what: 'Joey\'s paw cup for beating' },
        { type: 'trophy', id: 'tr_mittens', of: 'mittens', tile: 'trophy_cat', x: 10, y: 1, what: 'Joey\'s paw cup for beating' },
        { type: 'records', id: 'records', x: 1, y: 5 },
        { type: 'wardrobe', id: 'wardrobe', x: 10, y: 5 }
      ]
    },

    village: {
      name: 'Pawnbrook', music: 'village', theme: 'village',
      rows: [
        'TTTTTTTTTTTT=TTTTTTTTTTTTT',
        'T.,.........=b.........,.T',
        'T.RRRRR.....==.....BBBBB.T',
        'T.RRRRR..*..==..*..BBBBB.T',
        'T.hwDwh.....==.....hwDwh.T',
        'T...=.......==.......=...T',
        'T...==================...T',
        'T.*.........==.........*.T',
        'T...........==...........T',
        'T.RRRRR.....==.....~~~~..T',
        'T.RRRRR.....==....~~~~~~.T',
        'T.hwDwh.....==....~~~~~~.T',
        'T...=.......==.....~~~~..T',
        'T...==========.....*.....T',
        'T.,.....b...........,....T',
        'T*.......................T',
        'TTTTTTTTTTTTTTTTTTTTTTTTTT'
      ],
      warps: [
        { x: 4, y: 4, to: 'home', tx: 4, ty: 5, dir: 'up' },
        { x: 21, y: 4, to: 'shop', tx: 4, ty: 5, dir: 'up' },
        { x: 4, y: 11, to: 'inn', tx: 4, ty: 5, dir: 'up' },
        { x: 12, y: 0, to: 'field', tx: 15, ty: 19, dir: 'up' }
      ],
      objs: [
        { type: 'sign', x: 14, y: 14, text: ['Pawnbrook. North: the Opening Meadows.'] },
        { type: 'riddle', x: 10, y: 9, id: 'r1', puzzle: 0, reward: 40 }
      ],
      npcs: [
        { id: 'elder', sprite: 'elder', x: 12, y: 1, dir: 'down', name: 'Elder Rowan', after: { x: 11, y: 1 },
          trainer: T({ name: 'Elder Rowan', title: 'Village elder', portrait: 'elder', elo: 250, reward: 20,
            intro: ['Ah, Corbin. Before you leave Pawnbrook, show me you know how the pieces move.',
              'Drag a piece, or tap it and then tap where it should go. Owl Feathers show a good move; Undo Scrolls take one back.',
              'Every battle in this land is a game of chess. Your heart bar falls when your position does. Checkmate wins.'],
            win: ['Splendid! The road north is open to you.', 'Three shard-keepers: Thornwick in the woods east, Captain Brine at the harbor north, Glacia on Frostpeak west.',
              'And Corbin... travellers whisper of a masked knight in white armour on the roads. Strong, and in a hurry. I do not know whose side they are on.'],
            lose: ['Do not fret. Even grandmasters lose. Try again.'] }),
          talk: ['Thornwick lives in Bramblewood to the east. Start there.', 'Riddle stones hold chess puzzles. Solve them for coins.'],
          talk2: ['Pip took the Pawn Mask from my cellar. The old champions wore it. It lends you a champion\'s moves, but only while you are trying to prove something. The moment you play for fun, it goes quiet.',
            'I am not angry with him. He wanted what you have, Corbin: someone who believes in him.', 'Thank you for being kind to him out there.'] },
        { id: 'pip', sprite: 'kid', x: 16, y: 8, dir: 'left', wander: 1, name: 'Pip', hideIf: 'wk_reveal', backAfterEnd: 1,
          trainer: T({ name: 'Pip', title: 'Village kid', portrait: 'pip', elo: 400, reward: 25, sight: 3,
            intro: ['Hey! I just learned chess. Play me!'], win: ['Aww. You are really good.'], lose: ['I won! I WON!'] }),
          talk: ['One day I will beat the Black King myself.', 'Pip chews on the top of a little wooden pawn. "What? It helps me think."', 'Everybody keeps saying Corbin this, Corbin that. It is not fair.'],
          talk2: ['Elder Rowan says I can keep the Pawn Mask if I stop being so grumpy in it.', 'I am training so I can help you next time. Watch me!'] },
        { id: 'ginger', sprite: 'cat_ginger', x: 22, y: 14, dir: 'left', name: 'Ginger',
          trainer: T({ name: 'Ginger', title: 'Alley cat', portrait: 'cat_ginger', elo: 300, joey: 1, costume: 'bandana', reward: 30, prize: { fish: 1 },
            intro: ['Ginger the alley cat ignores Corbin completely and stares at Joey.', 'Mrrrow! This is MY street, fluffball. Chess for it!'],
            win: ['Hmph. Fine. The street is yours, big guy.', 'Ginger drops a Fish Treat and stalks off, tail high.'], lose: ['Ginger yawns. Come back when you are less fluffy.'], quips: { hurt: ['Mrrow!', 'Hsss!', 'My whiskers!'], good: ['Purrfect.', 'Nyah nyah!', 'Got your mouse!'] } }),
          talk: ['Ginger washes a paw and pretends not to see you.'] },
        { id: 'farmwife', sprite: 'villager', x: 7, y: 13, dir: 'down', wander: 1, name: 'Bram',
          talk: ['Since the clocks stopped, my bread never finishes baking.', 'If you are stuck, a knight on the rim is dim. Keep pieces central!'] }
      ]
    },

    shop: {
      name: 'Item shop', music: 'shop', theme: 'village',
      rows: room([
        '#t######t#',
        '#________#',
        '#________#',
        '#ffff_fff#',
        '#________#',
        '#________#',
        '####c#####'
      ]),
      warps: [{ x: 4, y: 6, to: 'village', tx: 21, ty: 5, dir: 'down' }],
      npcs: [{ id: 'shopkeep', sprite: 'merchant', x: 5, y: 2, dir: 'down', name: 'Marla', shop: true }]
    },

    inn: {
      name: 'Pawnbrook inn', music: 'inn', theme: 'village',
      rows: room([
        '#t######t#',
        '#________#',
        '#________#',
        '#_cccccc_#',
        '#________#',
        '#________#',
        '####c#####'
      ]),
      warps: [{ x: 4, y: 6, to: 'village', tx: 4, ty: 12, dir: 'down' }],
      npcs: [
        { id: 'innkeep', sprite: 'villager', x: 4, y: 1, dir: 'down', name: 'Innkeeper', heal: true },
        { id: 'monk1', sprite: 'monk', x: 7, y: 4, dir: 'left', name: 'Brother Sol',
          talk: ['Develop your knights and bishops early. Castle your king to safety.', 'A piece attacked twice and defended once will fall.'] }
      ]
    },

    field: {
      name: 'Opening Meadows', music: 'field', theme: 'village',
      rows: [
        'TTTTTTTTTTTTTTT=TTTTTTTTTTTTTTTT',
        'T.,....P.....P.=b.P...........,T',
        'T..ooo.........==.......***....T',
        'T..o.....,.....==.....,..*.....T',
        'T......bb......==..............T',
        'T.....P........==.......P....P.T',
        'T..............==..............T',
        '~~~~~~~~~~~~~~~HH~~~~~~~~~~~~~~~',
        '~~~~~~~~~~~~~~~HH~~~~~~~~~~~~~~~',
        'T.....P........==.......,.....PT',
        'T..*...........==..........*...T',
        'T...ff.ff......==..............T',
        'T..............=================',
        'T..............==.......P......T',
        '=================..............T',
        'T..............==.....,........T',
        'T...P..........==........ooo...T',
        'T.......*......==..............T',
        'T..bb..........==.......P......T',
        'T.....,........==..........*...T',
        'TTTTTTTTTTTTTTT==TTTTTTTTTTTTTTT'
      ],
      warps: [
        { x: 15, y: 20, to: 'village', tx: 12, ty: 1, dir: 'down' },
        { x: 16, y: 20, to: 'village', tx: 12, ty: 1, dir: 'down' },
        { x: 15, y: 0, to: 'harbor', tx: 14, ty: 15, dir: 'up' },
        { x: 31, y: 12, to: 'woods', tx: 1, ty: 10, dir: 'right' },
        { x: 0, y: 14, to: 'frost', tx: 24, ty: 14, dir: 'left' }
      ],
      objs: [
        { type: 'sign', x: 18, y: 14, text: ['East: Bramblewood.  North: Brinehaven harbor.  West: Frostpeak.'] },
        { type: 'chest', x: 2, y: 2, id: 'c1', give: { owl: 2 } },
        { type: 'riddle', x: 27, y: 3, id: 'r2', puzzle: 2, reward: 60 }
      ],
      npcs: [
        { id: 'gate_n', sprite: 'guard', x: 15, y: 1, dir: 'down', name: 'Gate guard', after: { x: 14, y: 1 },
          gate: { need: 1, block: ['Halt. The harbor road is for shard-bearers only.', 'Come back with a crown shard. Bramblewood lies east.'],
            pass: ['A crown shard! Go on through, the harbor is north.'] } },
        { id: 'gate_w', sprite: 'guard', x: 1, y: 14, dir: 'right', name: 'Gate guard', after: { x: 1, y: 13 },
          gate: { need: 2, block: ['Frostpeak is deadly cold. I let no one through without two crown shards.'],
            pass: ['Two shards! Wrap up warm. Glacia waits at the summit.'] } },
        { id: 'hal', sprite: 'farmer', x: 11, y: 4, dir: 'right', name: 'Farmer Hal',
          trainer: T({ name: 'Farmer Hal', title: 'Turnip grower', elo: 550, reward: 40, sight: 4,
            intro: ['Oi! Nobody crosses my field without a game.'], win: ['Well, plough me under.'], lose: ['Back to the furrows with you.'] }),
          talk: ['My pawns march like turnip rows. Straight and slow.'] },
        { id: 'edda', sprite: 'knight', x: 20, y: 13, dir: 'left', name: 'Squire Edda',
          trainer: T({ name: 'Squire Edda', title: 'Knight in training', portrait: 'knight', elo: 700, reward: 50, sight: 4,
            intro: ['En garde! I mean... your move.'], win: ['I must train harder.'], lose: ['Ha! A squire bests the hero!'] }),
          talk: ['Forks! A knight can attack two pieces at once.'] },
        { id: 'jory', sprite: 'villager', x: 24, y: 9, dir: 'down', name: 'Wanderer Jory',
          trainer: T({ name: 'Wanderer Jory', title: 'Travelling player', elo: 850, reward: 60, sight: 3, color: 'b',
            intro: ['I have played in every tavern from here to the sea. I will take white.'], win: ['A fine game. The woods are just east.'], lose: ['Another tavern tale for me.'] }),
          talk: ['Thornwick loves bishops. Watch his long diagonals.'] },
        { id: 'sela', sprite: 'monk', x: 6, y: 17, dir: 'right', name: 'Sister Sela',
          trainer: T({ name: 'Sister Sela', title: 'Quiet monk', portrait: 'monk', elo: 1000, reward: 70,
            intro: ['Would you like a calm game? Talk is not needed.'], win: ['Peace be with your pieces.'], lose: ['Patience, child.'] }),
          talk: ['Before each move, ask: what does my opponent want?'] }
      ]
    },

    woods: {
      name: 'Bramblewood', music: 'woods', theme: 'woods',
      rows: [
        'PPPPPPPPPPPPPPPPPPPPPPPPPPPPPP',
        'PPPPPPPPPPPPPPPPPPPPPP.....PPP',
        'PPPPPPPPPPPPPPPPPPPPP..*,*..PP',
        'PPP.......,......PPPP.......PP',
        'PPP.PPPPPPPPPPPP.PPPPP.....PPP',
        'PPP.P,.......PPP.PPPPPP...PPPP',
        'PPP.P.PPPPPP.PPP.PPPPPP.P.PPPP',
        'PP..P.P....P.PPP.......P..PPPP',
        'PP.PP.P.PP.P.PPPPPPPPP.PP.PPPP',
        'PP....P.P....PPPP...PP.PP.PPPP',
        '....PPP.PPPP.PPPP.P....P...PPP',
        'PP.....,.........P..PP.PPP.PPP',
        'PPPPPPPPPPPPPPPP.PP.PP.PPP.PPP',
        'PPPPPPPPPPPPPPPP....*....,..PP',
        'PPPPPPPPPPPPPPPPPPPPPPPPPPPPPP'
      ],
      warps: [{ x: 0, y: 10, to: 'field', tx: 30, ty: 12, dir: 'left' }],
      objs: [
        { type: 'sign', x: 2, y: 9, text: ['Bramblewood. Beware the Bramble Bishop.'] },
        { type: 'chest', x: 5, y: 5, id: 'c2', give: { scroll: 1, coins: 50, fish: 1 } },
        { type: 'riddle', x: 27, y: 13, id: 'r3', puzzle: 4, reward: 80 }
      ],
      npcs: [
        { id: 'ivy', sprite: 'ranger', x: 12, y: 11, dir: 'left', name: 'Ranger Ivy', after: { x: 12, y: 10 },
          trainer: T({ name: 'Ranger Ivy', title: 'Woods ranger', portrait: 'ranger', elo: 1100, reward: 70, sight: 5,
            intro: ['Shh. You will scare the owls. Settle it over the board.'], win: ['Quick eyes. Thornwick is further in.'], lose: ['The woods swallow the careless.'] }),
          talk: ['Owls see every square. That is why their feathers help.'] },
        { id: 'moss', sprite: 'ranger', x: 25, y: 8, dir: 'down', name: 'Ranger Moss', after: { x: 24, y: 7 },
          trainer: T({ name: 'Ranger Moss', title: 'Path warden', portrait: 'ranger', elo: 1200, reward: 80, sight: 2, color: 'b',
            intro: ['This path leads to the Bishop. I move first, as the old trees do.'], win: ['Go on, then. Mind his bishops.'], lose: ['Turn back, traveller.'] }),
          talk: ['Two bishops together slice the board like shears.'] },
        { id: 'nettle', sprite: 'witch', x: 16, y: 7, dir: 'right', name: 'Witch Nettle',
          trainer: T({ name: 'Witch Nettle', gimmick: 'fog', title: 'Herb witch', portrait: 'witch', elo: 1300, reward: 90, sight: 6,
            intro: ['Ooh, a visitor! Let us see if your pieces are as fresh as my herbs.'], win: ['Bah! My potion was off.'], lose: ['Into the cauldron with your king!'] }),
          talk: ['A pinned piece cannot truly move. Remember that.'] },
        { id: 'thornwick', sprite: 'boss_woods', x: 24, y: 2, dir: 'down', name: 'Thornwick', after: { x: 22, y: 2 },
          trainer: T({ name: 'Thornwick', gimmick: 'snare', title: 'The Bramble Bishop', portrait: 'boss_woods', elo: 1450, reward: 200, boss: 1,
            intro: ['Who tramples my brambles?', 'Vorlund gave me a shard of the crown, and roots never let go.', 'Let my bishops tangle you!'],
            win: ['My roots... they loosen.', 'Take the shard. The harbor guard will let you pass now.'],
            lose: ['Grow wiser, sapling, and return.'],
            quips: { hurt: ['My lovely branch!', 'Thorns! That stung.'], good: ['Tangled you!', 'The forest takes its due.'] } }),
          talk: ['The woods feel lighter without that shard. Go well.'] },
        { id: 'wk1', sprite: 'white_knight', x: 3, y: 10, dir: 'left', name: 'The White Knight', hideIf: 't:wk1', after: { x: 3, y: 9 },
          trainer: T({ name: 'The White Knight', title: 'Masked rival', portrait: 'white_knight', elo: 1100, reward: 80, sight: 3, wk: 1, cue: 'mystery',
            intro: ['A figure in gleaming white armour blocks the path, face hidden behind a smooth white mask.'], win: ['Hmph.'], lose: ['Not yet, hero.'],
            quips: { hurt: ['Impossible!', 'You are lucky.'], good: ['Too slow.', 'Keep up, hero.'] } }),
          talk: ['The White Knight waits, arms folded, mask unreadable.'] }
      ]
    },

    harbor: {
      name: 'Brinehaven', music: 'harbor', theme: 'harbor',
      rows: [
        '~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
        '~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
        '~~~~~~~~~HHHHHHH~~~~~~~~~~~~',
        '~~~~~~~~~~~~H~~~~~~~~~~H~~~~',
        '~~~~~~~~~~~~HH~~~~~~~~~H~~~~',
        '~~~~~~~~~~~~H~~~~~~~~~~H~~~~',
        'ssssssssssssssssssssssssssss',
        'ssssssssssssssssssssssssssss',
        's.BBBBB..sssss=ssss..BBBBB.s',
        's.BBBBB..sssss=ssss..BBBBB.s',
        's.hwDwh..sssss=ssss..hwDwh.s',
        's...=....sssss=ssss....=...s',
        's...====================...s',
        's.,.....,.....=........,...s',
        'TT.....bb.....=.....bb....TT',
        'TT..*.........=.........*.TT',
        'TTTTTTTTTTTTTT=TTTTTTTTTTTTT'
      ],
      warps: [
        { x: 14, y: 16, to: 'field', tx: 15, ty: 1, dir: 'down' },
        { x: 4, y: 10, to: 'hinn', tx: 4, ty: 5, dir: 'up' },
        { x: 23, y: 10, to: 'hhouse', tx: 4, ty: 5, dir: 'up' }
      ],
      objs: [
        { type: 'sign', x: 16, y: 13, text: ['Brinehaven. Inn and shop to the west.'] },
        { type: 'chest', x: 25, y: 13, id: 'c3', give: { coins: 120, yarn: 1 } },
        { type: 'riddle', x: 3, y: 15, id: 'r4', puzzle: 7, reward: 110 }
      ],
      npcs: [
        { id: 'finn', sprite: 'sailor', x: 12, y: 4, dir: 'down', name: 'Sailor Finn', after: { x: 13, y: 4 },
          trainer: T({ name: 'Sailor Finn', title: 'Deckhand', portrait: 'sailor', elo: 1500, reward: 100, sight: 2,
            intro: ['The Captain is busy. You will have to get past me first!'], win: ['Blow me down! Go on, then.'], lose: ['Overboard with ye!'] }),
          talk: ['Captain Brine loves his rooks. Open files are his ocean.'] },
        { id: 'gull', sprite: 'sailor', x: 23, y: 3, dir: 'down', name: 'Sailor Gull',
          trainer: T({ name: 'Sailor Gull', title: 'Lookout', portrait: 'sailor', elo: 1600, reward: 110, sight: 2, color: 'b',
            intro: ['Land ho! And a challenger! I will take white.'], win: ['Ye sail a fine game.'], lose: ['Spotted yer blunder from the crow\'s nest!'] }),
          talk: ['From up here I can see Frostpeak to the west.'] },
        { id: 'sardine', sprite: 'cat_sardine', x: 18, y: 7, dir: 'down', name: 'Sardine',
          trainer: T({ name: 'Sardine', gimmick: 'swipe', title: 'Harbor cat', portrait: 'cat_sardine', elo: 1000, joey: 1, costume: 'sailor', reward: 80, prize: { fish: 2 },
            intro: ['A salty grey cat in a sailor scarf hops off a barrel and squares up to Joey.', 'Ahoy, landcat. Best fish on the docks goes to the winner!'],
            win: ['Arr... ye play like a true sea-cat.', 'Sardine slides two Fish Treats over to Joey.'], lose: ['Back to yer cushion, landcat!'], quips: { hurt: ['Mrrow!', 'Hsss!', 'My whiskers!'], good: ['Purrfect.', 'Nyah nyah!', 'Got your mouse!'] } }),
          talk: ['Sardine is napping in a coil of rope.'] },
        { id: 'mara', sprite: 'witch', x: 6, y: 13, dir: 'right', name: 'Sea-witch Mara',
          trainer: T({ name: 'Sea-witch Mara', gimmick: 'fog', title: 'Tide reader', portrait: 'witch', elo: 1700, reward: 120, sight: 8,
            intro: ['The tides told me you would come. They did not say you would win.'], win: ['The tide turns...'], lose: ['As the sea foretold.'] }),
          talk: ['Rooks belong on open files and on the seventh rank.'] },
        { id: 'brine', sprite: 'boss_harbor', x: 12, y: 2, dir: 'down', name: 'Captain Brine', after: { x: 14, y: 2 },
          trainer: T({ name: 'Captain Brine', gimmick: 'cannon', title: 'The Rook of the Reef', portrait: 'boss_harbor', elo: 1800, reward: 300, boss: 1,
            intro: ['Har! A landlubber on MY pier?', 'This crown shard be my anchor, and my rooks be my cannons.', 'Prepare to be boarded!'],
            win: ['Sunk... by a lubber.', 'Take the shard. Frostpeak is west of the meadows. Bring a coat.'],
            lose: ['Walk the plank, and come back when ye can swim!'],
            quips: { hurt: ['Me cannon!', 'Arr, a hole in the hull!'], good: ['Broadside!', 'Har har! Fire!'] } }),
          talk: ['Fair winds, champion. Fair winds.'] },
        { id: 'wk2', sprite: 'white_knight', x: 14, y: 13, dir: 'down', name: 'The White Knight', hideIf: 't:wk2', after: { x: 13, y: 13 },
          trainer: T({ name: 'The White Knight', title: 'Masked rival', portrait: 'white_knight', elo: 1500, reward: 120, sight: 2, wk: 2, cue: 'mystery',
            intro: ['A figure in gleaming white armour blocks the path, face hidden behind a smooth white mask.'], win: ['Hmph.'], lose: ['Not yet, hero.'],
            quips: { hurt: ['Impossible!', 'You are lucky.'], good: ['Too slow.', 'Keep up, hero.'] } }),
          talk: ['The White Knight waits, arms folded, mask unreadable.'] }
      ]
    },

    hinn: {
      name: 'Brinehaven inn', music: 'inn', theme: 'harbor',
      rows: room([
        '#t######t#',
        '#________#',
        '#________#',
        '#_cccccc_#',
        '#________#',
        '#________#',
        '####c#####'
      ]),
      warps: [{ x: 4, y: 6, to: 'harbor', tx: 4, ty: 11, dir: 'down' }],
      npcs: [
        { id: 'innkeep2', sprite: 'mom', x: 3, y: 1, dir: 'down', name: 'Innkeeper', heal: true },
        { id: 'shop2', sprite: 'merchant', x: 6, y: 1, dir: 'down', name: 'Peddler', shop: true }
      ]
    },

    hhouse: {
      name: 'Net-maker\'s house', music: 'harbor', theme: 'harbor',
      rows: room([
        '#t######t#',
        '#________#',
        '#_cc_____#',
        '#_cc_____#',
        '#________#',
        '#________#',
        '####c#####'
      ]),
      warps: [{ x: 4, y: 6, to: 'harbor', tx: 23, ty: 11, dir: 'down' }],
      npcs: [
        { id: 'netter', sprite: 'villager', x: 6, y: 3, dir: 'left', name: 'Old Net-maker', gift: { scroll: 1 },
          giftText: ['You are going after the Captain? Take this Undo Scroll. He plays rough.'],
          talk: ['When you are ahead, trade pieces. When behind, keep them on.'] }
      ]
    },

    frost: {
      name: 'Frostpeak', music: 'snow', theme: 'snow',
      rows: [
        'iiiiiiiiiiiiniiiiiiiiiiiii',
        'iiiiiiiiiinnnnniiiiiiiiiii',
        'iiiiiiiiiinnnnniiiiiiiiiii',
        'iiiiiiiiiiiiniiiiiiiiiiiii',
        'iiinnnnnnnnnnnnnnnnnnnniii',
        'iiiniiiiiiiiniiiiiiiiniiii',
        'iiiniiinnnnnnnnniiiiinniii',
        'iiinnnnniiiiiiiniiiiiniiii',
        'iiiiiiiiiiiiiiinnnnnnniiii',
        'iiiiiiiiiiiiiiiniiiiiiiiii',
        'iiinnnnnnnnnnnnnniiiiiiiii',
        'iiiniiiiiniiiiiiiiiiiiiiii',
        'iiinnnnnnnnnnnnnnnnnnnniii',
        'iiiiiiiiiiiiiiiiiiiiiniiii',
        'iiiiiiiiiiiiiiiiinnnnnnnnn',
        'iiiiiiiiiiiiiiiiiiiiiiiiii'
      ],
      warps: [
        { x: 25, y: 14, to: 'field', tx: 1, ty: 14, dir: 'right' },
        { x: 12, y: 0, to: 'castle', tx: 10, ty: 13, dir: 'up' }
      ],
      objs: [
        { type: 'chest', x: 16, y: 10, id: 'c4', give: { scroll: 2, life: 1 } },
        { type: 'riddle', x: 22, y: 12, id: 'r5', puzzle: 10, reward: 150 }
      ],
      npcs: [
        { id: 'ysolde', sprite: 'frost', x: 9, y: 12, dir: 'right', name: 'Ysolde', after: { x: 9, y: 11 },
          trainer: T({ name: 'Ysolde', title: 'Frost mage', portrait: 'frost', elo: 1850, reward: 140, sight: 6,
            intro: ['Your fingers must be numb. Good. Numb fingers blunder.'], win: ['Melted...'], lose: ['Frozen solid.'] }),
          talk: ['Glacia has not lost a game in a hundred winters.'] },
        { id: 'kael', sprite: 'frost', x: 21, y: 6, dir: 'down', name: 'Kael', after: { x: 22, y: 6 },
          trainer: T({ name: 'Kael', title: 'Ice sentinel', portrait: 'frost', elo: 1950, reward: 150, sight: 1, color: 'b',
            intro: ['None pass the sentinel. I open with white, as ice opens the year.'], win: ['The ice cracks.'], lose: ['Shatter.'] }),
          talk: ['There is another path around, if you are clever.'] },
        { id: 'bertram', sprite: 'knight', x: 12, y: 4, dir: 'down', name: 'Sir Bertram', after: { x: 12, y: 5 },
          trainer: T({ name: 'Sir Bertram', title: 'Fallen knight', portrait: 'knight', elo: 2050, reward: 170, color: 'b',
            intro: ['I once marched against Vorlund. I lost, and now I guard his ice queen.', 'Show me you can do what I could not.'],
            win: ['Perhaps... you are the one. Go.'], lose: ['Not yet, young one.'] }),
          talk: ['Free us all, hero.'] },
        { id: 'snowpaw', sprite: 'cat_snowpaw', x: 14, y: 1, dir: 'left', name: 'Snowpaw',
          trainer: T({ name: 'Snowpaw', gimmick: 'snowpounce', title: 'Mountain cat', portrait: 'cat_snowpaw', elo: 1500, joey: 1, costume: 'scarf', reward: 120, prize: { fish: 1, life: 1 },
            intro: ['A white cat appears out of the snow. You did not see her until she blinked.', 'Snowpaw circles Joey slowly. Prrr. Your fur is very... dark. Let us play.'],
            win: ['You are warmer than you look, black cat.', 'Snowpaw leaves a Fish Treat and a Ninth Life in the snow.'], lose: ['Snowpaw vanishes back into the white.'], quips: { hurt: ['Mrrow!', 'Hsss!', 'My whiskers!'], good: ['Purrfect.', 'Nyah nyah!', 'Got your mouse!'] } }),
          talk: ['Snowpaw is almost invisible against the snow.'] },
        { id: 'glacia', sprite: 'boss_peak', x: 12, y: 1, dir: 'down', name: 'Glacia', after: { x: 10, y: 1 },
          trainer: T({ name: 'Glacia', gimmick: 'freeze', title: 'The Frozen Queen', portrait: 'boss_peak', elo: 2150, reward: 400, boss: 1,
            intro: ['How tiresome. Another warm-blooded climber.', 'My queen strikes from any distance, as the cold does.', 'Kneel, or freeze.'],
            win: ['Impossible... I feel... warm.', 'The last shard is yours. The castle lies beyond the summit, north.'],
            lose: ['Another statue for my garden.'],
            quips: { hurt: ['You chipped my ice!', 'Insolent!'], good: ['Freeze.', 'Winter always wins.'] } }),
          talk: ['Go. End his reign. Spring has waited long enough.'] },
        { id: 'wk3', sprite: 'white_knight', x: 18, y: 14, dir: 'right', name: 'The White Knight', hideIf: 't:wk3', after: { x: 17, y: 14 },
          trainer: T({ name: 'The White Knight', title: 'Masked rival', portrait: 'white_knight', elo: 1900, reward: 180, sight: 4, wk: 3, cue: 'mystery',
            intro: ['A figure in gleaming white armour blocks the path, face hidden behind a smooth white mask.'], win: ['Hmph.'], lose: ['Not yet, hero.'],
            quips: { hurt: ['Impossible!', 'You are lucky.'], good: ['Too slow.', 'Keep up, hero.'] } }),
          talk: ['The White Knight waits, arms folded, mask unreadable.'] }
      ]
    },

    castle: {
      name: 'Castle Vorlund', music: 'castle', theme: 'castle',
      rows: [
        'WWWWWWWWWWWWWWWWWWWWW',
        '#t####t###K###t####t#',
        '#dddddddcccccddddddd#',
        '#dIdddddcccccdddddId#',
        '#dddddddcccccddddddd#',
        '#dIddLLdcccccdLLddId#',
        '#ddddLLdcccccdLLdddd#',
        '#dIdddddcccccdddddId#',
        '##########c##########',
        '#dddddddddcddddddddd#',
        '#dLLLLdddddddddLLLLd#',
        '#dLLLLdxxxxxxxdLLLLd#',
        '#ddddddxxxxxxxdddddd#',
        '#dddddddddcddddddddd#',
        '##########c##########'
      ],
      warps: [{ x: 10, y: 14, to: 'frost', tx: 12, ty: 1, dir: 'down' }],
      objs: [
        { type: 'chest', x: 2, y: 9, id: 'c5', give: { owl: 3, fish: 1, life: 1 } },
        { type: 'riddle', x: 18, y: 9, id: 'r6', puzzle: 13, reward: 250 }
      ],
      npcs: [
        { id: 'pip2', sprite: 'kid', x: 12, y: 13, dir: 'left', name: 'Pip', showIf: 'wk_reveal', scene: 'pip_gate',
          talk: ['I will keep the gate. Go, Corbin!', 'Careful: if you capture one of his big pieces, the King can undo it once. Your capture and his last move vanish. Win the position, not just the piece!'] },
        { id: 'holt', sprite: 'guard', x: 10, y: 12, dir: 'down', name: 'Guard Holt',
          trainer: T({ name: 'Guard Holt', title: 'Castle guard', portrait: 'knight', elo: 2200, reward: 180, sight: 1,
            intro: ['Intruder! To the board!'], win: ['Alarm... alarm...'], lose: ['Out you go!'] }),
          talk: ['The King is not to be disturbed.'] },
        { id: 'vane', sprite: 'guard', x: 10, y: 8, dir: 'down', name: 'Guard Vane', after: { x: 9, y: 9 },
          trainer: T({ name: 'Guard Vane', title: 'Gatekeeper', portrait: 'knight', elo: 2300, reward: 200, sight: 4, color: 'b',
            intro: ['You beat Holt? He is a pawn. I am the gate.'], win: ['The gate... is open.'], lose: ['Shut.'] }),
          talk: ['...'] },
        { id: 'morwen', sprite: 'witch', x: 6, y: 3, dir: 'right', name: 'Morwen',
          trainer: T({ name: 'Morwen', title: 'Court sorceress', portrait: 'witch', elo: 2400, reward: 250, sight: 3,
            intro: ['The King foresaw you. I am his last warning.'], win: ['Then go, and see what he becomes.'], lose: ['As foreseen.'] }),
          talk: ['His Majesty never resigns.'] },
        { id: 'mittens', sprite: 'cat_mittens', x: 18, y: 12, dir: 'left', name: 'Lord Mittens',
          trainer: T({ name: 'Lord Mittens', gimmick: 'pounce', title: "The King's cat", portrait: 'cat_mittens', elo: 2000, joey: 1, costume: 'crown', reward: 200, prize: { fish: 2, yarn: 1, life: 1 },
            intro: ['A pampered cream cat on a velvet cushion opens one eye.', 'A common house cat, in MY castle? Hmph. I shall checkmate you before my nap.'],
            win: ['Impossible! Defeated by a... fluffy commoner.', 'Lord Mittens sulks and kicks his treasure off the cushion.'], lose: ['Begone, peasant cat.'], quips: { hurt: ['Mrrow!', 'Hsss!', 'My whiskers!'], good: ['Purrfect.', 'Nyah nyah!', 'Got your mouse!'] } }),
          talk: ['Lord Mittens pretends you are not here. Very royal.'] },
        { id: 'vorlund', sprite: 'boss_final', x: 10, y: 2, dir: 'down', name: 'King Vorlund',
          trainer: T({ name: 'King Vorlund', gimmick: 'decree', title: 'The Black King', portrait: 'boss_final', elo: 2600, reward: 1000, boss: 1, final: 1,
            intro: ['So. The pawn has crossed the board.', 'I stopped the clocks so that no one could ever run out of time to lose to me.',
              'Three shards, three fools. Now face the whole crown.'],
            win: ['No... the clocks... they are ticking again...'],
            lose: ['Kneel. Every piece in Rankfall kneels.'],
            quips: { hurt: ['A mere setback.', 'You dare?'], good: ['Your position crumbles.', 'Inevitable.'] } }),
          talk: [] }
      ]
    }
  };

  const SHOP = [
    { key: 'owl', name: 'Owl Feather', price: 30, desc: 'Shows a strong move in battle.' },
    { key: 'scroll', name: 'Undo Scroll', price: 40, desc: 'Takes back your last move.' },
    { key: 'fish', name: 'Fish Treat', price: 60, desc: 'Joey pounces: remove an enemy pawn, knight, bishop or rook. Free action.' },
    { key: 'yarn', name: 'Yarn Ball', price: 50, desc: 'Cat leap: one of your pieces jumps like a knight.' },
    { key: 'life', name: 'Ninth Life', price: 90, desc: 'Bring one of your captured pieces back to the board.' }
  ];

  // Difficulty scales every opponent's rating from the designed range (250..2600) into [low, high].
  const DIFFICULTY = [
    { key: 'beginner', name: 'Beginner', low: 150, high: 900, note: 'New to chess. Opponents rated about 150 to 900.' },
    { key: 'intermediate', name: 'Intermediate', low: 250, high: 1400, note: 'You know the basics. Opponents about 250 to 1400.' },
    { key: 'advanced', name: 'Advanced', low: 300, high: 1900, note: 'Club player. Opponents about 300 to 1900.' },
    { key: 'expert', name: 'Expert', low: 350, high: 2400, note: 'Strong player. Opponents about 350 to 2400.' },
    { key: 'grandmaster', name: 'Grandmaster', low: 500, high: 2900, note: 'Full engine strength. Opponents about 500 to 2900.' }
  ];
  const BASE_ELO = [250, 2600];
  const START = { map: 'home', x: 4, y: 4, dir: 'up' };
  const CROWNS_NEEDED = 3;
  // The masked rival: three duels on the road, then the mask comes off (lines indexed by how many duels came before)
  const WK = {
    intros: [
      ['A figure in gleaming white armour blocks the path, face hidden behind a smooth white mask.', 'I am the White Knight. The crown shards are mine to win.', 'So you are the one Elder Rowan sent? Prove you deserve to carry a shard.'],
      ['The White Knight again, leaning on a post as if they had been waiting all day.', 'You are quicker than I expected, Corbin. But I have been practising.', 'One more game. Win, and I will admit you are good. Lose, and the next shard is mine.'],
      ['The White Knight stands alone in the snow, mask rimed with frost. This time there is no cape-swish, no joke.', 'Everyone sings about the hero Corbin. Well, I am not going to be left behind!', 'No more warm-ups. Show me everything.']
    ],
    wins: [
      ['Hmph. Beginner\'s luck.', 'We will meet again, hero.', 'The White Knight strides away, cape swirling. Something drops from the knight\'s belt: a wooden pawn, chewed at the top. Where have you seen one like that?'],
      ['Tch! How do you DO that?', 'Next time I will not go easy.'],
      ['...', 'The visor cracks down the middle.']
    ],
    reveal: [
      [null, ['The mask splits in two and drops into the snow. Underneath is... Pip, the village kid, red-faced and out of breath.']],
      ['Corbin', ['PIP?!']],
      ['Pip', ['It is not fair! Everyone in Pawnbrook talks about the great hero Corbin. I wanted to be a hero too!', 'I found this Pawn Mask in Elder Rowan\'s cellar. It makes you play like a champion... as long as you are trying to prove everyone wrong.']],
      ['Corbin', ['Pip, I never wanted to leave you behind. Vorlund froze every clock in Rankfall, even the oven with Bram\'s bread in it. I cannot fix that alone.']],
      ['Pip', ['...Okay. Okay! Heroes need a team, huh?', 'I will meet you at the castle gate. I will keep it open for you. And Corbin? Win.', 'Here. My lucky Undo Scroll. Do not lose it!']],
      [null, ['Pip tucks the broken mask under his arm and jogs off up the mountain.']]
    ],
    vorlund: 'And the little knight in the borrowed mask? I felt his jealousy from my throne. I hoped he would stop you for me. How disappointing.',
    phase2: ['The Black King roars. The crown blazes with cold light.', '"THE CLOCKS WILL NEVER TURN AGAIN!"'],
    phase2pip: 'A faint shout from far behind you: "Corbin! Catch!" An Undo Scroll slides across the floor to your feet.',
    ending: ['In the castle courtyard, Pip hands the Pawn Mask back to Elder Rowan. "I do not need it anymore," he says. "Okay, I still want it a little."', 'Joey curls up on the throne. Nobody has the heart to move him.']
  };
  // Joey's costumes, won from the rival cats (sprites: SPRITES.costumes[id])
  const COSTUMES = {
    bandana: { name: 'Red Bandana', from: 'Ginger', line: 'A red bandana with white dots. Very street-cat.' },
    sailor: { name: 'Sailor Hat', from: 'Sardine', line: 'A little white sailor hat. Ahoy, Captain Joey!' },
    scarf: { name: 'Winter Scarf', from: 'Snowpaw', line: 'A cosy striped scarf. Floof plus scarf: maximum warmth.' },
    crown: { name: 'Cat Crown', from: 'Lord Mittens', line: 'A gold crown with a red gem. All hail King Joey.' }
  };

  globalThis.WORLD = { LEGEND, THEMES, MAPS, SHOP, START, CROWNS_NEEDED, WK, COSTUMES, DIFFICULTY, BASE_ELO };
  if (typeof module !== 'undefined') module.exports = globalThis.WORLD;
})();
