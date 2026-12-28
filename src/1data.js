// ===================== DATA: factions, units, buildings, heroes, items =====================
const VERSION = '1.2 trial';                                         // shown on the title screen; see CHANGELOG.md
const MAP = 128, TICK = 1 / 20, NEUT = 4, PASS = 5;           // owners 0-3 players, 4 hostile wildlife, 5 passive
const DAYLEN = 240;                                            // seconds for a full day + night
const UPKEEP = [[50, 1, 'No upkeep'], [80, .7, 'Low upkeep'], [999, .4, 'High upkeep']];
const FOODMAX = 100;
const upkeepOf = f => f <= 50 ? 0 : f <= 80 ? 1 : 2;

// damage multiplier: attack type -> armour type
const DMG = {
  blade:  { light: 1,   medium: 1.4, heavy: 1,   fort: .6,  hero: 1 },
  pierce: { light: 1.7, medium: .8,  heavy: .9,  fort: .35, hero: .6 },
  siege:  { light: .9,  medium: .5,  heavy: .8,  fort: 1.7, hero: .5 },
  magic:  { light: 1.2, medium: .8,  heavy: 1.6, fort: .35, hero: .6 },
  hero:   { light: 1,   medium: 1,   heavy: 1,   fort: .6,  hero: 1 },
};

const U = {}, B = {}, H = {}, F = {};
const u = (id, n, o) => U[id] = Object.assign({ id, n, hp: 300, dmg: 10, cd: 1.5, rng: .6, spd: 2.9, ar: 0, at: 'blade', am: 'medium', g: 100, l: 0, food: 2, t: 20, vis: 11, r: .4, tier: 1, h: 1.2, xp: 25 }, o);

// roles: worker melee ranged caster siege elite
const ROLES = ['worker', 'melee', 'ranged', 'caster', 'siege', 'elite'];
function squad(f, names, tweak) {
  const base = {
    worker: { hp: 230, dmg: 6, cd: 1.6, spd: 2.9, g: 75, food: 1, t: 12, worker: 1, r: .32, vis: 8, xp: 12, h: 1 },
    melee:  { hp: 430, dmg: 13, cd: 1.35, ar: 2, am: 'heavy', g: 135, food: 2, t: 18, r: .42 },
    ranged: { hp: 300, dmg: 17, cd: 1.6, rng: 6, at: 'pierce', am: 'medium', g: 150, l: 20, food: 2, t: 20, proj: 'arrow', r: .36 },
    caster: { hp: 300, dmg: 9, cd: 1.7, rng: 6, at: 'magic', am: 'light', g: 145, l: 25, food: 2, t: 22, tier: 2, mana: 200, proj: 'orb', r: .36 },
    siege:  { hp: 380, dmg: 48, cd: 3.4, rng: 10, at: 'siege', am: 'heavy', spd: 2.2, g: 200, l: 70, food: 3, t: 32, tier: 2, splash: 1.5, proj: 'rock', minr: 2.5, r: .7, noAir: 1, xp: 45 },
    elite:  { hp: 900, dmg: 48, cd: 2.0, ar: 3, am: 'heavy', g: 300, l: 110, food: 5, t: 42, tier: 3, r: .75, h: 2, xp: 90 },
  };
  ROLES.forEach((r, i) => u(f + '_' + r, names[i], Object.assign({ f, role: r }, base[r], (tweak || {})[r])));
}
squad('human', ['Mason', 'Shieldward', 'Arbalist', 'Lampkeeper', 'Stonecaster', 'Lantern Barge'], {
  melee: { ar: 3 }, caster: { spell: 'mend' },
  elite: { fly: 1, rng: 5.5, at: 'pierce', dmg: 40, proj: 'rock', splash: 1, spd: 3.1, hp: 760, h: 3.2 } });
squad('orc', ['Hauler', 'Mauler', 'Emberthrower', 'Drumcaller', 'War Beetle', 'Mammoth'], {
  worker: { hp: 260 }, melee: { hp: 610, dmg: 19, g: 185, food: 3, t: 23, r: .5 }, ranged: { hp: 350, dmg: 20, rng: 5.2, proj: 'fire', g: 160 },
  caster: { spell: 'stoke' }, siege: { proj: 'fire', hp: 460 }, elite: { hp: 1250, dmg: 58, spd: 3.1 } });
squad('undead', ['Dredger', 'Husk', 'Harpooner', 'Mourner', 'Bone Mortar', 'Rime Drake'], {
  melee: { hp: 340, dmg: 11, cd: 1.05, g: 110, t: 14, spd: 3.1 }, ranged: { hp: 380, dmg: 20, g: 170, proj: 'harpoon' },
  caster: { spell: 'curse' }, siege: { proj: 'ice' }, elite: { fly: 1, rng: 4.5, at: 'magic', dmg: 60, cd: 2.6, proj: 'ice', slow: .4, splash: 1.2, hp: 950, h: 3.2, g: 340, food: 6 } });
squad('elf', ['Forager', 'Birchguard', 'Longbow', 'Songkeeper', 'Thornthrower', 'Snow Owl'], {
  worker: { hp: 190, g: 70 }, melee: { hp: 460, dmg: 15, g: 155, spd: 3.2 }, ranged: { hp: 260, dmg: 19, rng: 6.8, g: 145, proj: 'seed' },
  caster: { spell: 'spores' }, siege: { hp: 480 }, elite: { fly: 1, rng: 5, at: 'magic', dmg: 34, cd: 1.5, proj: 'orb', hp: 700, spd: 3.8, h: 3.2, g: 270, food: 4 } });

// summons + wildlife
u('colossus', 'Storm Colossus', { hp: 1100, dmg: 46, at: 'magic', am: 'heavy', r: .8, food: 0, h: 2.4 });
u('ward', 'Slag Ward', { hp: 160, dmg: 16, rng: 6.5, at: 'magic', spd: 0, r: .3, proj: 'fire', food: 0, am: 'light' });
u('crew', 'Drowned Crew', { hp: 330, dmg: 17, spd: 3.2, food: 0, cd: 1.2 });
u('treeling', 'Treeling', { hp: 300, dmg: 14, food: 0, am: 'heavy' });
u('snowbear', 'Snow Bear', { hp: 620, dmg: 26, food: 0, r: .6, am: 'heavy' });
const crp = { am: 'light', food: 0 };
u('boar', 'Snow Boar', { ...crp, hp: 220, dmg: 9, lvl: 1, xp: 28 });
u('wolf', 'Ridge Wolf', { ...crp, hp: 290, dmg: 13, cd: 1.2, spd: 3.4, lvl: 2, xp: 45 });
u('shard', 'Shardling', { ...crp, hp: 330, dmg: 16, rng: 5.5, at: 'magic', proj: 'ice', lvl: 3, xp: 65, am: 'medium' });
u('yeti', 'Cave Yeti', { ...crp, hp: 640, dmg: 25, cd: 1.7, lvl: 4, xp: 90, r: .6, am: 'heavy', h: 1.8 });
u('brute', 'Glacier Brute', { ...crp, hp: 980, dmg: 34, cd: 1.9, ar: 3, lvl: 6, xp: 150, r: .75, am: 'heavy', h: 2.1 });
u('elder', 'Elder Drake', { ...crp, hp: 1700, dmg: 52, cd: 2.1, rng: 5, at: 'magic', proj: 'ice', splash: 1.2, slow: .35, ar: 4, lvl: 9, xp: 330, r: 1, am: 'heavy', h: 3, fly: 1 });

// buildings: roles hall farm barracks altar smithy workshop roost tower
const BROLES = ['hall', 'farm', 'barracks', 'altar', 'smithy', 'workshop', 'roost', 'tower'];
const BBASE = {
  hall:     { hp: 1600, g: 385, l: 185, s: 4, t: 75, food: 12, vis: 14, ar: 5 },
  farm:     { hp: 550, g: 80, l: 20, s: 2, t: 20, food: 7, vis: 8, ar: 3 },
  barracks: { hp: 1300, g: 160, l: 60, s: 3, t: 38, vis: 9, ar: 5 },
  altar:    { hp: 900, g: 180, l: 50, s: 3, t: 38, vis: 9, ar: 5 },
  smithy:   { hp: 1000, g: 140, l: 60, s: 3, t: 40, vis: 9, ar: 5 },
  workshop: { hp: 1100, g: 175, l: 100, s: 3, t: 42, vis: 9, ar: 5, tier: 2 },
  roost:    { hp: 1200, g: 200, l: 130, s: 3, t: 48, vis: 9, ar: 5, tier: 3 },
  tower:    { hp: 550, g: 110, l: 80, s: 2, t: 32, vis: 13, ar: 4, dmg: 24, cd: 1.1, rng: 8.5, at: 'pierce', proj: 'arrow' },
};
const BPROJ = { human: 'arrow', orc: 'fire', undead: 'ice', elf: 'seed' };
function town(f, names) {
  BROLES.forEach((r, i) => B[f + '_' + r] = Object.assign({ id: f + '_' + r, f, role: r, n: names[i], names: Array.isArray(names[i]) ? names[i] : null, tier: 1, am: 'fort', b: 1, h: 3 }, BBASE[r]));
  B[f + '_tower'].proj = BPROJ[f];
}
town('human', [['Longhall', 'High Longhall', 'Beacon Citadel'], 'Granary', 'Drill Yard', 'Lamp Shrine', 'Brassworks', 'Siegewright', 'Barge Dock', 'Watchlight']);
town('orc', [['Great Kiln', 'Twin Kiln', 'Caldera Throne'], 'Ember Pit', 'Brawl Ring', 'Flame Idol', 'Slagworks', 'Beetle Pen', 'Mammoth Yard', 'Spit Tower']);
town('undead', [['Sunken Keel', 'Barnacled Keel', 'Leviathan Throne'], 'Brine Pool', 'Wreck Yard', 'Siren Altar', 'Anchor Forge', 'Tide Crypt', 'Drake Perch', 'Harpoon Spire']);
town('elf', [['Birch Hall', 'Silver Hall', 'Winterbough Court'], 'Dew Well', 'Archers Lodge', 'Star Altar', 'Leafsmith', 'Song House', 'Owl Roost', 'Thorn Spire']);
for (const k in B) if (Array.isArray(B[k].names)) B[k].n = B[k].names[0];
B.mine = { id: 'mine', n: 'Gold Mine', s: 3, hp: 1, neutral: 1, h: 2, role: 'mine' };
B.shop = { id: 'shop', n: "Peddler's Sled", s: 3, hp: 1, neutral: 1, h: 2, role: 'shop' };
B.inn = { id: 'inn', n: 'The Last Ember Inn', s: 3, hp: 1, neutral: 1, h: 2, role: 'inn' };
const TRAINS = { hall: ['worker'], barracks: ['melee', 'ranged'], workshop: ['caster', 'siege'], roost: ['elite'] };
const TIERCOST = [null, { g: 320, l: 180, t: 70 }, { g: 380, l: 260, t: 80 }];
const UPG = {
  weapon: { n: 'Sharper arms', d: '+12% unit damage', g: 110, l: 60, t: 40, ico: 'sword' },
  armor:  { n: 'Thicker armour', d: '+1.5 unit armour', g: 120, l: 70, t: 40, ico: 'shield' },
  packs:  { n: 'Deep satchels', d: '+4 lumber a trip', g: 90, l: 40, t: 35, ico: 'axe' },
};

// abilities. arrays are per level.
const A = {};
const ab = (id, n, k, ico, d, o) => A[id] = Object.assign({ id, n, k, ico, d, mana: 80, cd: 10, rng: 6 }, o);
ab('slam', 'Shield Slam', 'bolt', 'shield', 'Strikes one enemy and stuns it.', { dmg: [90, 160, 240], stun: [2, 2.5, 3], rng: 2.2, mana: 75, cd: 9, c: 'gold' });
ab('rally', 'Rallying Light', 'heal', 'sun', 'Heals friends around the hero.', { amt: [110, 190, 280], r: 6, mana: 90, cd: 11, c: 'gold' });
ab('steadfast', 'Steadfast', 'aura', 'aura', 'Friends nearby gain armour.', { stat: 'ar', amt: [1.5, 3, 4.5], c: 'gold' });
ab('dawn', 'Daybreak', 'nova', 'sun', 'A sunrise that burns foes and mends friends.', { dmg: [260], heal: [350], r: 7, mana: 150, cd: 70, ult: 1, c: 'gold' });
ab('hail', 'Hailstorm', 'zone', 'snow', 'Ice hammers an area for six seconds.', { dps: [32, 52, 75], r: 3.5, dur: 6, slow: .25, mana: 90, cd: 9, rng: 9, c: 'ice' });
ab('arc', 'Arc Lash', 'chain', 'bolt', 'Lightning that leaps between foes.', { dmg: [90, 140, 200], jumps: [3, 4, 6], mana: 95, cd: 8, rng: 7, c: 'ice' });
ab('clear', 'Clear Mind', 'aura', 'aura', 'Friends nearby regain mana faster.', { stat: 'mreg', amt: [.8, 1.5, 2.3], c: 'ice' });
ab('colossus', 'Storm Colossus', 'summon', 'fist', 'Calls a living thunderhead for 45 seconds.', { unit: 'colossus', count: [1], dur: 45, mana: 150, cd: 100, ult: 1, c: 'ice' });
ab('rush', 'Ember Rush', 'dash', 'flame', 'Leaps to a spot and scorches the landing.', { dmg: [60, 100, 150], r: 2.5, rng: 8, mana: 60, cd: 9, c: 'fire' });
ab('rake', 'Rake', 'crit', 'claw', '20% chance to strike for extra damage.', { ch: .2, mul: [1.8, 2.5, 3.3], c: 'fire' });
ab('fury', 'Pit Fury', 'aura', 'aura', 'Friends nearby hit harder.', { stat: 'dmg', amt: [.1, .2, .3], c: 'fire' });
ab('whirl', 'Whirling Pyre', 'zone', 'flame', 'Spins in a ring of fire that follows the hero.', { dps: [110], r: 3, dur: 7, follow: 1, mana: 180, cd: 80, ult: 1, c: 'fire' });
ab('lance', 'Fire Lance', 'bolt', 'flame', 'A burning spear that stuns.', { dmg: [100, 175, 260], stun: [1.2, 1.6, 2], mana: 80, cd: 9, rng: 7.5, c: 'fire' });
ab('ward', 'Slag Ward', 'summon', 'tower', 'Plants a ward that spits embers.', { unit: 'ward', count: [1, 2, 3], dur: 35, mana: 60, cd: 10, c: 'fire' });
ab('quick', 'Quickstep', 'aura', 'aura', 'Friends nearby move and strike faster.', { stat: 'spd', amt: [.08, .15, .22], c: 'fire' });
ab('erupt', 'Eruption', 'zone', 'quake', 'The ground boils. Ruins buildings and slows foes.', { dps: [75], r: 6, dur: 12, slow: .5, bld: 1.6, mana: 175, cd: 110, rng: 10, ult: 1, c: 'fire' });
ab('drown', 'Drowning Bolt', 'bolt', 'drop', 'Fills one foe with seawater.', { dmg: [110, 185, 270], slow: .5, mana: 75, cd: 8, rng: 7, c: 'murk' });
ab('undertow', 'Undertow', 'nova', 'wave', 'Drags and slows every foe around the hero.', { dmg: [60, 100, 145], r: 4.5, slow: .5, pull: 1.6, mana: 80, cd: 10, c: 'murk' });
ab('salt', 'Salt in the Bones', 'aura', 'aura', 'Friends nearby heal over time.', { stat: 'regen', amt: [2, 4, 6], c: 'murk' });
ab('crew', 'Raise the Crew', 'summon', 'skull', 'Six drowned sailors answer for 40 seconds.', { unit: 'crew', count: [6], dur: 40, mana: 170, cd: 110, ult: 1, c: 'murk' });
ab('snap', 'Cold Snap', 'burst', 'snow', 'Freezing blast that slows an area.', { dmg: [75, 125, 185], r: 2.8, slow: .5, mana: 90, cd: 8, rng: 8, c: 'ice' });
ab('mantle', 'Ice Mantle', 'buff', 'shield', 'Shields a friend with ice armour.', { stat: 'ar', amt: [4, 7, 10], dur: 25, mana: 40, cd: 4, rng: 8, c: 'ice' });
ab('dirge', 'Dirge', 'zone', 'note', 'A lament that saps those who stand in it.', { dps: [22, 36, 52], r: 4, dur: 8, slow: .35, mana: 80, cd: 12, rng: 8, c: 'murk' });
ab('tide', 'Black Tide', 'zone', 'wave', 'Dark water circles the hero and drowns foes.', { dps: [80], r: 5, dur: 14, follow: 1, slow: .3, mana: 180, cd: 110, ult: 1, c: 'murk' });
ab('volley', 'Thorn Volley', 'burst', 'arrows', 'Rains thorns on a small area.', { dmg: [80, 135, 200], r: 2.5, mana: 80, cd: 7, rng: 9, c: 'leaf' });
ab('splinter', 'Splinterwood', 'crit', 'arrows', '25% chance for a shot to splinter for more.', { ch: .25, mul: [1.6, 2.1, 2.7], c: 'leaf' });
ab('stride', 'Deerstride', 'aura', 'aura', 'Friends nearby move and strike faster.', { stat: 'spd', amt: [.08, .15, .22], c: 'leaf' });
ab('stars', 'Falling Stars', 'zone', 'star', 'The sky falls on everything near the hero.', { dps: [120], r: 7, dur: 6, follow: 1, mana: 175, cd: 110, ult: 1, c: 'ice' });
ab('root', 'Rootgrasp', 'bolt', 'root', 'Roots hold and crush one foe.', { dmg: [90, 160, 240], stun: [2.5, 3.2, 4], mana: 75, cd: 10, rng: 7, c: 'leaf' });
ab('treelings', 'Wake the Grove', 'summon', 'tree', 'Living saplings fight for you for 40 seconds.', { unit: 'treeling', count: [2, 3, 4], dur: 40, mana: 100, cd: 18, c: 'leaf' });
ab('briar', 'Briarskin', 'aura', 'aura', 'Attackers of nearby friends are pricked.', { stat: 'thorns', amt: [.12, .22, .32], c: 'leaf' });
ab('spring', 'False Spring', 'heal', 'leaf', 'One warm breath restores a whole army.', { amt: [600], r: 11, mana: 200, cd: 100, ult: 1, c: 'leaf' });
ab('bear', 'Call Bear', 'summon', 'claw', 'A snow bear joins you for 45 seconds.', { unit: 'snowbear', count: [1, 2, 3], dur: 45, mana: 100, cd: 22, c: 'ice' });
ab('roar', 'Mountain Roar', 'nova', 'horn', 'Stuns foes close by.', { dmg: [40, 80, 120], r: 3.5, stun: [1, 1.5, 2], mana: 85, cd: 12, c: 'gold' });
ab('hide', 'Thick Hide', 'aura', 'aura', 'Friends nearby gain armour.', { stat: 'ar', amt: [1.5, 3, 4.5], c: 'gold' });
ab('avalanche', 'Avalanche', 'burst', 'quake', 'Half a mountain, delivered.', { dmg: [380], r: 5, stun: [2.5], mana: 180, cd: 95, rng: 10, ult: 1, c: 'ice' });
ab('bomb', 'Fizz Bomb', 'burst', 'bomb', 'A thrown charge. Hurts buildings too.', { dmg: [80, 135, 195], r: 2.4, bld: 1.5, mana: 75, cd: 7, rng: 8, c: 'fire' });
ab('tonicthrow', 'Field Tonic', 'heal', 'potion', 'Heals friends around the hero.', { amt: [90, 160, 240], r: 5, mana: 80, cd: 10, c: 'leaf' });
ab('overclock', 'Overwind', 'buff', 'gear', 'A friend strikes much faster.', { stat: 'as', amt: [.3, .5, .7], dur: 18, mana: 45, cd: 6, rng: 8, c: 'gold' });
ab('barrage', 'Clockwork Barrage', 'zone', 'bomb', 'Rockets level an area.', { dps: [95], r: 5, dur: 7, bld: 1.8, mana: 175, cd: 95, rng: 11, ult: 1, c: 'fire' });

const hero = (id, f, n, title, attr, abl, o) => {
  H[id] = u(id, n, Object.assign({ f, hero: 1, title, attr, abl, food: 5, g: 425, l: 100, t: 40, at: 'hero', am: 'hero', vis: 13, r: .5, h: 1.6, xp: 100, role: 'hero' },
    attr == 'str' ? { hp: 700, dmg: 26, cd: 1.8, mana: 240, ar: 4 } : attr == 'agi' ? { hp: 560, dmg: 24, cd: 1.5, mana: 250, ar: 4, spd: 3.3 } : { hp: 500, dmg: 21, cd: 1.8, mana: 340, ar: 2, rng: 6, proj: 'orb' }, o));
};
hero('ysolde', 'human', 'Ysolde Brandt', 'Warden Marshal', 'str', ['slam', 'rally', 'steadfast', 'dawn']);
hero('fenn', 'human', 'Oskar Fenn', 'Stormwright', 'int', ['hail', 'arc', 'clear', 'colossus']);
hero('varka', 'orc', 'Varka Soot-Tongue', 'Pit Champion', 'agi', ['rush', 'rake', 'fury', 'whirl']);
hero('umber', 'orc', 'Old Umber', 'Ashspeaker', 'int', ['lance', 'ward', 'quick', 'erupt'], { proj: 'fire' });
hero('morrow', 'undead', 'Captain Morrow', 'Last to Leave', 'str', ['drown', 'undertow', 'salt', 'crew']);
hero('nerith', 'undead', 'Nerith', 'Voice Below the Ice', 'int', ['snap', 'mantle', 'dirge', 'tide'], { proj: 'ice' });
hero('ilva', 'elf', 'Ilva Reedmantle', 'Snow Hunter', 'agi', ['volley', 'splinter', 'stride', 'stars'], { rng: 6.5, proj: 'seed', at: 'hero' });
hero('burr', 'elf', 'Maelis Thornbough', 'Grove Warden', 'str', ['root', 'treelings', 'briar', 'spring']);
hero('brunna', 'inn', 'Brunna', 'Bear-Friend', 'str', ['roar', 'bear', 'hide', 'avalanche']);
hero('quill', 'inn', 'Quill', 'Runaway Tinker', 'int', ['bomb', 'tonicthrow', 'overclock', 'barrage'], { proj: 'fire' });

// autocast spells of the caster units
const SPELL = {
  mend:   { n: 'Mend', d: 'Heals a hurt friend.', mana: 12, cd: 1.6, rng: 6.5, heal: 45, c: 'gold' },
  stoke:  { n: 'War Beat', d: 'A friend strikes 35% faster.', mana: 40, cd: 2, rng: 7, buff: ['as', .35, 25], c: 'fire' },
  curse:  { n: 'Sea-Curse', d: 'Slows an enemy and weakens it.', mana: 35, cd: 2, rng: 7, slow: .4, dur: 12, c: 'murk' },
  spores: { n: 'Mending Song', d: 'A friend heals over ten seconds.', mana: 25, cd: 1.8, rng: 7, buff: ['regen', 12, 10], c: 'leaf' },
};

const IT = {
  redtonic:  { n: 'Red Tonic', d: 'Drink: restore 280 health.', g: 130, use: 'hp', amt: 280, ico: 'potion', c: 'fire', one: 1 },
  bluetonic: { n: 'Blue Tonic', d: 'Drink: restore 170 mana.', g: 160, use: 'mp', amt: 170, ico: 'potion', c: 'ice', one: 1 },
  homestone: { n: 'Homeward Stone', d: 'Returns the hero and nearby army to the hall.', g: 300, use: 'tp', ico: 'rune', c: 'gold', one: 1 },
  flare:     { n: 'Signal Flare', d: 'Reveals the map around the target for 20s.', g: 80, use: 'flare', ico: 'star', c: 'gold', one: 1, tgt: 1 },
  boots:     { n: 'Sealskin Boots', d: '+0.6 move speed.', g: 200, st: { spd: .6 }, ico: 'boot', c: 'gold' },
  whetstone: { n: 'Whetstone', d: '+7 damage.', g: 180, st: { dmg: 7 }, ico: 'sword', c: 'ice' },
  cloak:     { n: 'Wolf Cloak', d: '+3 armour.', g: 190, st: { ar: 3 }, ico: 'shield', c: 'leaf' },
  charm:     { n: 'Bear Charm', d: '+180 health.', lv: 2, st: { hp: 180 }, ico: 'claw', c: 'fire' },
  owleye:    { n: 'Owl Eye', d: '+150 mana, faster mana.', lv: 2, st: { mana: 150, mreg: 1 }, ico: 'eye', c: 'ice' },
  shardwand: { n: 'Shard Wand', d: 'Use: ice blast, 130 damage. Four charges.', lv: 2, use: 'cast', ch: 4, ico: 'wand', c: 'ice', tgt: 1 },
  drum:      { n: 'Hide Drum', d: 'Use: nearby friends strike faster for 15s.', lv: 2, use: 'drum', ch: 3, ico: 'horn', c: 'gold' },
  bonetome:  { n: 'Carved Whalebone', d: 'Read: gain 250 experience.', lv: 3, use: 'xp', amt: 250, ico: 'rune', c: 'leaf', one: 1 },
  embercore: { n: 'Ember Core', d: '+16 damage.', lv: 4, st: { dmg: 16 }, ico: 'flame', c: 'fire' },
  crown:     { n: 'Crown of the Pale Coast', d: '+12 damage, +4 armour, +200 health.', lv: 5, st: { dmg: 12, ar: 4, hp: 200 }, ico: 'crown', c: 'gold' },
};
const SHOPSTOCK = ['redtonic', 'bluetonic', 'homestone', 'flare', 'boots', 'whetstone', 'cloak'];
const DROPS = [null, ['redtonic', 'bluetonic', 'flare'], ['charm', 'owleye', 'shardwand', 'boots', 'drum'], ['bonetome', 'homestone', 'charm', 'shardwand'], ['embercore', 'crown']];
const xpFor = l => 100 * l * (l + 1) / 2 + 100 * (l - 1);          // total XP needed to leave level l
Object.assign(F, {
  human:  { n: 'Humans', d: 'Lamp-lit stone towns. Sturdy shields, healers and airships.', heroes: ['ysolde', 'fenn'], c: 'gold' },
  orc:  { n: 'Orcs', d: 'Kiln-builders of the ash hills. Fewer, tougher, louder.', heroes: ['varka', 'umber'], c: 'fire' },
  undead: { n: 'Undead', d: 'Sailors from under the ice. They build only on blighted ground.', heroes: ['morrow', 'nerith'], c: 'murk' },
  elf:   { n: 'Elves', d: 'Birch-and-copper halls, sung into shape. Long bows, unseen at night.', heroes: ['ilva', 'burr'], c: 'leaf' },
});
const FKEYS = ['human', 'orc', 'undead', 'elf'];
const SUPPLY = { hall: 12, farm: 7 };
