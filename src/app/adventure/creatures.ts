/**
 * The six trail creatures that kids encounter in Adventure mode.
 *
 * Each creature embodies one subject (Counting, Maths, Telling Time, English,
 * French, or Science) and carries its own little set of collectible treasures
 * to hand over when a puzzle is solved — or makes a cute frowny face and walks
 * away down the trail when it isn't.
 *
 * Pure and Angular-free so every asset and creature rule is unit-tested.
 */

export interface CreatureTreasure {
  id: string;
  emoji: string;
  name: string;
}

export interface CreatureDef {
  id: string;
  name: string;
  title: string;
  /** Which question pack this creature draws puzzles from. */
  packId: string;
  /** Transparent WebP sprite path relative to `public/`. */
  file: string;
  /** Accent colour for the creature's speech card. */
  colour: string;
  /** Short friendly greeting when encountered on the trail. */
  greeting: string;
  /** Reaction when the player solves the puzzle. */
  happyLine: string;
  /** Gentle reaction as the creature frowns and wanders away on a miss. */
  frownLine: string;
  /** Collectible trinkets this creature can gift on a right answer. */
  treasures: readonly CreatureTreasure[];
}

export const CREATURES: readonly CreatureDef[] = [
  {
    id: 'pip',
    name: 'Pip',
    title: 'Berry Bunny',
    packId: 'counting',
    file: 'media/creatures/pip.webp',
    colour: '#1fa97a',
    greeting: 'Hi friend! Can you help me count these?',
    happyLine: 'Hooray! Take a treat from my basket!',
    frownLine: "Oh dear... I'll hop along for now.",
    treasures: [
      { id: 'pip.strawberry', emoji: '🍓', name: 'Wild Strawberry' },
      { id: 'pip.blueberry', emoji: '🫐', name: 'Meadow Berry' },
      { id: 'pip.acorn', emoji: '🌰', name: 'Golden Acorn' },
      { id: 'pip.mushroom', emoji: '🍄', name: 'Lucky Toadstool' },
      { id: 'pip.daisy', emoji: '🌼', name: 'Buttercup Charm' },
    ],
  },
  {
    id: 'hoot',
    name: 'Professor Hoot',
    title: 'Number Owl',
    packId: 'maths',
    file: 'media/creatures/hoot.webp',
    colour: '#7a5cf0',
    greeting: 'Hoo-hoo! Care for a number riddle?',
    happyLine: 'Splendid thinking! A prize for your satchel!',
    frownLine: 'Hoo... maybe next time, explorer.',
    treasures: [
      { id: 'hoot.feather', emoji: '🪶', name: 'Silver Feather' },
      { id: 'hoot.crystal', emoji: '🔮', name: 'Number Crystal' },
      { id: 'hoot.compass', emoji: '🧭', name: 'Brass Compass' },
      { id: 'hoot.moon', emoji: '🌙', name: 'Moon Charm' },
      { id: 'hoot.scroll', emoji: '📜', name: 'Wise Scroll' },
    ],
  },
  {
    id: 'ticktock',
    name: 'Tick-Tock',
    title: 'Pocket Tortoise',
    packId: 'clock',
    file: 'media/creatures/ticktock.webp',
    colour: '#2f8fe8',
    greeting: 'Tick-tock! Can you tell this time for me?',
    happyLine: 'Right on time! Here is a shiny keepsake!',
    frownLine: 'Oops, time slips away... see you later!',
    treasures: [
      { id: 'ticktock.gear', emoji: '⚙️', name: 'Golden Gear' },
      { id: 'ticktock.hourglass', emoji: '⏳', name: 'Tiny Hourglass' },
      { id: 'ticktock.bell', emoji: '🔔', name: 'Silver Bell' },
      { id: 'ticktock.watch', emoji: '🕰️', name: 'Pocket Charm' },
      { id: 'ticktock.sun', emoji: '☀️', name: 'Sundial Coin' },
    ],
  },
  {
    id: 'bramble',
    name: 'Bramble',
    title: 'Bookworm Hedgehog',
    packId: 'english',
    file: 'media/creatures/bramble.webp',
    colour: '#e87a2f',
    greeting: 'Ooh! A word puzzle from my storybook!',
    happyLine: 'Brilliant reading! Keep this little gift!',
    frownLine: 'Aww, tricky words... off I shuffle.',
    treasures: [
      { id: 'bramble.book', emoji: '📖', name: 'Mini Storybook' },
      { id: 'bramble.ribbon', emoji: '🔖', name: 'Silk Bookmark' },
      { id: 'bramble.lantern', emoji: '🏮', name: 'Story Lantern' },
      { id: 'bramble.letter', emoji: '✉️', name: 'Wax-Seal Letter' },
      { id: 'bramble.key', emoji: '🗝️', name: 'Library Key' },
    ],
  },
  {
    id: 'grenouille',
    name: 'Monsieur Grenouille',
    title: 'French Frog',
    packId: 'french',
    file: 'media/creatures/grenouille.webp',
    colour: '#e24d6e',
    greeting: 'Bonjour ! Un petit défi en français ?',
    happyLine: 'Magnifique ! Voici un petit cadeau !',
    frownLine: 'Oh là là... à bientôt, mon ami.',
    treasures: [
      { id: 'grenouille.croissant', emoji: '🥐', name: 'Tiny Croissant' },
      { id: 'grenouille.baguette', emoji: '🥖', name: 'Golden Baguette' },
      { id: 'grenouille.palette', emoji: '🎨', name: 'Artist Palette' },
      { id: 'grenouille.tower', emoji: '🗼', name: 'Mini Tower' },
      { id: 'grenouille.rose', emoji: '🌹', name: 'Velvet Rose' },
    ],
  },
  {
    id: 'nova',
    name: 'Nova',
    title: 'Star Axolotl',
    packId: 'science',
    file: 'media/creatures/nova.webp',
    colour: '#8a5be8',
    greeting: 'Whoa! Help me solve this nature mystery!',
    happyLine: 'Amazing discovery! Take a star gem!',
    frownLine: 'Hmm, back to my pond to ponder...',
    treasures: [
      { id: 'nova.star', emoji: '🌟', name: 'Star Gem' },
      { id: 'nova.shell', emoji: '🐚', name: 'Glowing Shell' },
      { id: 'nova.butterfly', emoji: '🦋', name: 'Amber Butterfly' },
      { id: 'nova.telescope', emoji: '🔭', name: 'Mini Spyglass' },
      { id: 'nova.gem', emoji: '💎', name: 'Frost Crystal' },
    ],
  },
];

export function creatureById(id: string): CreatureDef | undefined {
  return CREATURES.find((c) => c.id === id);
}

/** Picks a treasure the child does not have yet if possible, else a fun repeat. */
export function pickTreasure(
  creature: CreatureDef,
  ownedCounts: Record<string, number>,
  random: () => number = Math.random,
): CreatureTreasure {
  const unseen = creature.treasures.filter((t) => !(ownedCounts[t.id] > 0));
  const pool = unseen.length > 0 ? unseen : creature.treasures;
  return pool[Math.floor(random() * pool.length) % pool.length];
}
