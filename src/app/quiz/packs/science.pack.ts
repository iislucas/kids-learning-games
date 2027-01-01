import { AppLanguage, bcp47For } from '../../core/language';
import { Rng } from '../../core/rng';
import {
  Challenge,
  PackOption,
  PackSelection,
  Question,
  QuestionPack,
  completeSet,
  makeChoice,
  selected,
} from '../question.types';

interface FactCopy {
  instruction: string;
  prompt: string;
  correct: string;
  distractors: string[];
  explanation: string;
}

interface FactQuestion {
  topic: string;
  emoji: string;
  en: FactCopy;
  fr: FactCopy;
}

const FACTS: FactQuestion[] = [
  // animals
  {
    topic: 'animals',
    emoji: '🐬',
    en: {
      instruction: 'Where does it live?',
      prompt: 'Dolphin',
      correct: 'In the sea',
      distractors: ['In a tree', 'Under the ground', 'In the desert'],
      explanation: 'Dolphins live in the sea and breathe air at the surface.',
    },
    fr: {
      instruction: 'Où vit-il\u00a0?',
      prompt: 'Dauphin',
      correct: 'Dans la mer',
      distractors: ['Dans un arbre', 'Sous la terre', 'Dans le désert'],
      explanation: "Les dauphins vivent dans la mer et respirent l'air à la surface.",
    },
  },
  {
    topic: 'animals',
    emoji: '🐰',
    en: {
      instruction: 'What does it eat?',
      prompt: 'Rabbit',
      correct: 'Plants',
      distractors: ['Meat', 'Rocks', 'Metal'],
      explanation: 'Rabbits are herbivores, so they eat plants.',
    },
    fr: {
      instruction: 'Que mange-t-il\u00a0?',
      prompt: 'Lapin',
      correct: 'Des plantes',
      distractors: ['De la viande', 'Des cailloux', 'Du métal'],
      explanation: 'Les lapins sont herbivores, ils mangent des plantes.',
    },
  },
  {
    topic: 'animals',
    emoji: '🕷️',
    en: {
      instruction: 'How many legs?',
      prompt: 'Spider',
      correct: '8',
      distractors: ['6', '4', '10'],
      explanation: 'All spiders have eight legs.',
    },
    fr: {
      instruction: 'Combien de pattes\u00a0?',
      prompt: 'Araignée',
      correct: '8',
      distractors: ['6', '4', '10'],
      explanation: 'Toutes les araignées ont huit pattes.',
    },
  },
  {
    topic: 'animals',
    emoji: '🦋',
    en: {
      instruction: 'How many legs?',
      prompt: 'Butterfly',
      correct: '6',
      distractors: ['8', '4', '2'],
      explanation: 'Butterflies are insects, and insects have six legs.',
    },
    fr: {
      instruction: 'Combien de pattes\u00a0?',
      prompt: 'Papillon',
      correct: '6',
      distractors: ['8', '4', '2'],
      explanation: 'Les papillons sont des insectes, et les insectes ont six pattes.',
    },
  },
  {
    topic: 'animals',
    emoji: '🥚',
    en: {
      instruction: 'Which animal lays eggs?',
      prompt: '🥚',
      correct: 'Chicken',
      distractors: ['Cow', 'Dog', 'Cat'],
      explanation: 'Birds like chickens lay eggs.',
    },
    fr: {
      instruction: 'Quel animal pond des œufs\u00a0?',
      prompt: '🥚',
      correct: 'La poule',
      distractors: ['La vache', 'Le chien', 'Le chat'],
      explanation: 'Les oiseaux comme les poules pondent des œufs.',
    },
  },
  {
    topic: 'animals',
    emoji: '🐸',
    en: {
      instruction: 'What is a baby frog called?',
      prompt: 'Frog',
      correct: 'Tadpole',
      distractors: ['Puppy', 'Chick', 'Kitten'],
      explanation: 'Frogs start life as tadpoles in the water.',
    },
    fr: {
      instruction: "Comment s'appelle le bébé de la grenouille\u00a0?",
      prompt: 'Grenouille',
      correct: 'Le têtard',
      distractors: ['Le chiot', 'Le poussin', 'Le chaton'],
      explanation: "Les grenouilles commencent leur vie comme têtards dans l'eau.",
    },
  },
  {
    topic: 'animals',
    emoji: '🦅',
    en: {
      instruction: 'Which one can fly?',
      prompt: '✈️',
      correct: 'Eagle',
      distractors: ['Shark', 'Horse', 'Snake'],
      explanation: 'Eagles are birds, and birds have wings for flying.',
    },
    fr: {
      instruction: 'Lequel peut voler\u00a0?',
      prompt: '✈️',
      correct: "L'aigle",
      distractors: ['Le requin', 'Le cheval', 'Le serpent'],
      explanation: 'Les aigles sont des oiseaux, et les oiseaux ont des ailes pour voler.',
    },
  },

  // the human body
  {
    topic: 'body',
    emoji: '❤️',
    en: {
      instruction: 'What does it do?',
      prompt: 'Your heart',
      correct: 'Pumps blood',
      distractors: ['Helps you think', 'Digests food', 'Helps you see'],
      explanation: 'The heart pumps blood all around your body.',
    },
    fr: {
      instruction: 'À quoi sert-il\u00a0?',
      prompt: 'Ton cœur',
      correct: 'Faire circuler le sang',
      distractors: ["T'aider à réfléchir", 'Digérer les aliments', "T'aider à voir"],
      explanation: 'Le cœur fait circuler le sang dans tout ton corps.',
    },
  },
  {
    topic: 'body',
    emoji: '👃',
    en: {
      instruction: 'What do you use to smell?',
      prompt: '👃',
      correct: 'Nose',
      distractors: ['Ears', 'Elbow', 'Knee'],
      explanation: 'You smell with your nose.',
    },
    fr: {
      instruction: 'Avec quoi sens-tu les odeurs\u00a0?',
      prompt: '👃',
      correct: 'Le nez',
      distractors: ['Les oreilles', 'Le coude', 'Le genou'],
      explanation: 'Tu sens les odeurs avec ton nez.',
    },
  },
  {
    topic: 'body',
    emoji: '🫁',
    en: {
      instruction: 'What does it do?',
      prompt: 'Your lungs',
      correct: 'Help you breathe',
      distractors: ['Pump blood', 'Store food', 'Make bones'],
      explanation: 'Lungs take in air so your body gets oxygen.',
    },
    fr: {
      instruction: 'À quoi servent-ils\u00a0?',
      prompt: 'Tes poumons',
      correct: "T'aider à respirer",
      distractors: ['Faire circuler le sang', 'Garder la nourriture', 'Fabriquer des os'],
      explanation: "Les poumons prennent l'air pour apporter de l'oxygène à ton corps.",
    },
  },
  {
    topic: 'body',
    emoji: '🦷',
    en: {
      instruction: 'How many teeth do most grown-ups have?',
      prompt: '🦷',
      correct: '32',
      distractors: ['12', '20', '50'],
      explanation: 'Adults usually have 32 teeth.',
    },
    fr: {
      instruction: 'Combien de dents ont la plupart des adultes\u00a0?',
      prompt: '🦷',
      correct: '32',
      distractors: ['12', '20', '50'],
      explanation: 'Les adultes ont généralement 32 dents.',
    },
  },
  {
    topic: 'body',
    emoji: '🧠',
    en: {
      instruction: 'What protects your brain?',
      prompt: '🧠',
      correct: 'Your skull',
      distractors: ['Your ribs', 'Your skin only', 'Your hair'],
      explanation: 'The skull is a hard bone that protects the brain.',
    },
    fr: {
      instruction: "Qu'est-ce qui protège ton cerveau\u00a0?",
      prompt: '🧠',
      correct: 'Ton crâne',
      distractors: ['Tes côtes', 'Juste ta peau', 'Tes cheveux'],
      explanation: 'Le crâne est un os dur qui protège le cerveau.',
    },
  },

  // space
  {
    topic: 'space',
    emoji: '🌍',
    en: {
      instruction: 'Which planet do we live on?',
      prompt: '🌍',
      correct: 'Earth',
      distractors: ['Mars', 'Jupiter', 'Venus'],
      explanation: 'We live on Earth, the third planet from the Sun.',
    },
    fr: {
      instruction: 'Sur quelle planète vivons-nous\u00a0?',
      prompt: '🌍',
      correct: 'La Terre',
      distractors: ['Mars', 'Jupiter', 'Vénus'],
      explanation: 'Nous vivons sur la Terre, la troisième planète à partir du Soleil.',
    },
  },
  {
    topic: 'space',
    emoji: '☀️',
    en: {
      instruction: 'What is the Sun?',
      prompt: '☀️',
      correct: 'A star',
      distractors: ['A planet', 'A moon', 'A cloud'],
      explanation: 'The Sun is a star — our closest one.',
    },
    fr: {
      instruction: "Qu'est-ce que le Soleil\u00a0?",
      prompt: '☀️',
      correct: 'Une étoile',
      distractors: ['Une planète', 'Une lune', 'Un nuage'],
      explanation: 'Le Soleil est une étoile — la plus proche de nous.',
    },
  },
  {
    topic: 'space',
    emoji: '🪐',
    en: {
      instruction: 'Which planet is called the red planet?',
      prompt: '🔴',
      correct: 'Mars',
      distractors: ['Saturn', 'Neptune', 'Mercury'],
      explanation: 'Mars looks red because of rusty iron dust.',
    },
    fr: {
      instruction: 'Quelle planète appelle-t-on la planète rouge\u00a0?',
      prompt: '🔴',
      correct: 'Mars',
      distractors: ['Saturne', 'Neptune', 'Mercure'],
      explanation: 'Mars paraît rouge à cause de sa poussière de fer rouillé.',
    },
  },
  {
    topic: 'space',
    emoji: '🌙',
    en: {
      instruction: 'What goes around the Earth?',
      prompt: '🌙',
      correct: 'The Moon',
      distractors: ['The Sun', 'Mars', 'A comet'],
      explanation: 'The Moon orbits the Earth about once a month.',
    },
    fr: {
      instruction: "Qu'est-ce qui tourne autour de la Terre\u00a0?",
      prompt: '🌙',
      correct: 'La Lune',
      distractors: ['Le Soleil', 'Mars', 'Une comète'],
      explanation: 'La Lune tourne autour de la Terre environ une fois par mois.',
    },
  },
  {
    topic: 'space',
    emoji: '🪐',
    en: {
      instruction: 'Which planet has big rings?',
      prompt: '🪐',
      correct: 'Saturn',
      distractors: ['Earth', 'Mercury', 'Venus'],
      explanation: 'Saturn has bright rings made of ice and rock.',
    },
    fr: {
      instruction: 'Quelle planète a de grands anneaux\u00a0?',
      prompt: '🪐',
      correct: 'Saturne',
      distractors: ['La Terre', 'Mercure', 'Vénus'],
      explanation: 'Saturne a de grands anneaux faits de glace et de roche.',
    },
  },

  // nature and weather
  {
    topic: 'nature',
    emoji: '🌱',
    en: {
      instruction: 'What do plants need to make food?',
      prompt: '🌱',
      correct: 'Sunlight',
      distractors: ['Darkness', 'Sand', 'Plastic'],
      explanation: 'Plants use sunlight, water and air to make their own food.',
    },
    fr: {
      instruction: 'De quoi les plantes ont-elles besoin pour pousser\u00a0?',
      prompt: '🌱',
      correct: 'De la lumière du soleil',
      distractors: ['Du noir', 'Du sable', 'Du plastique'],
      explanation: "Les plantes utilisent le soleil, l'eau et l'air pour fabriquer leur nourriture.",
    },
  },
  {
    topic: 'nature',
    emoji: '❄️',
    en: {
      instruction: 'What falls from clouds when it is very cold?',
      prompt: '☁️',
      correct: 'Snow',
      distractors: ['Sand', 'Leaves', 'Stones'],
      explanation: 'When it is cold enough, water in clouds freezes into snow.',
    },
    fr: {
      instruction: "Qu'est-ce qui tombe des nuages quand il fait très froid\u00a0?",
      prompt: '☁️',
      correct: 'La neige',
      distractors: ['Du sable', 'Des feuilles', 'Des cailloux'],
      explanation: "Quand il fait assez froid, l'eau dans les nuages gèle et devient de la neige.",
    },
  },
  {
    topic: 'nature',
    emoji: '🌈',
    en: {
      instruction: 'What makes a rainbow?',
      prompt: '🌈',
      correct: 'Sunlight and rain',
      distractors: ['Wind and sand', 'Snow and ice', 'Fire and smoke'],
      explanation: 'Sunlight bends through raindrops and splits into colours.',
    },
    fr: {
      instruction: "Qu'est-ce qui fait un arc-en-ciel\u00a0?",
      prompt: '🌈',
      correct: 'Le soleil et la pluie',
      distractors: ['Le vent et le sable', 'La neige et la glace', 'Le feu et la fumée'],
      explanation: 'La lumière du soleil traverse les gouttes de pluie et se sépare en couleurs.',
    },
  },
  {
    topic: 'nature',
    emoji: '🌸',
    en: {
      instruction: 'What do bees collect from flowers?',
      prompt: '🐝',
      correct: 'Nectar',
      distractors: ['Water', 'Sand', 'Leaves'],
      explanation: 'Bees collect nectar and turn it into honey.',
    },
    fr: {
      instruction: 'Que récoltent les abeilles sur les fleurs\u00a0?',
      prompt: '🐝',
      correct: 'Le nectar',
      distractors: ["De l'eau", 'Du sable', 'Des feuilles'],
      explanation: 'Les abeilles récoltent le nectar et le transforment en miel.',
    },
  },
  {
    topic: 'nature',
    emoji: '🧊',
    en: {
      instruction: 'What is ice made of?',
      prompt: '🧊',
      correct: 'Frozen water',
      distractors: ['Frozen milk', 'Frozen sand', 'Frozen air'],
      explanation: 'Ice is water that has frozen solid.',
    },
    fr: {
      instruction: 'De quoi la glace est-elle faite\u00a0?',
      prompt: '🧊',
      correct: "D'eau gelée",
      distractors: ['De lait gelé', 'De sable gelé', "D'air gelé"],
      explanation: "La glace, c'est de l'eau qui a gelé.",
    },
  },
  {
    topic: 'nature',
    emoji: '🌊',
    en: {
      instruction: 'Which is the largest ocean?',
      prompt: '🌊',
      correct: 'Pacific',
      distractors: ['Atlantic', 'Indian', 'Arctic'],
      explanation: 'The Pacific Ocean is the biggest ocean on Earth.',
    },
    fr: {
      instruction: 'Quel est le plus grand océan\u00a0?',
      prompt: '🌊',
      correct: 'Le Pacifique',
      distractors: ["L'Atlantique", "L'océan Indien", "L'Arctique"],
      explanation: "L'océan Pacifique est le plus grand océan de la Terre.",
    },
  },
];

const TOPICS_OPTION: PackOption = {
  id: 'topics',
  label: 'Quiz topics',
  hint: 'What should the questions be about?',
  defaults: ['animals', 'body', 'space', 'nature'],
  choices: [
    { value: 'animals', label: 'Animals', emoji: '🐬' },
    { value: 'body', label: 'Your body', emoji: '❤️' },
    { value: 'space', label: 'Space', emoji: '🪐' },
    { value: 'nature', label: 'Nature & weather', emoji: '🌈' },
  ],
};

/** One challenge per topic: every fact in it, asked once. */
const SCIENCE_CHALLENGES: Challenge[] = TOPICS_OPTION.choices.map((choice) =>
  completeSet({
    id: `science.topic.${choice.value}`,
    name: `Everything about ${choice.label.toLowerCase()}`,
    short: choice.emoji ?? choice.label,
    emoji: choice.emoji ?? '🔬',
    requires: { optionId: TOPICS_OPTION.id, value: choice.value },
    items: FACTS.filter((fact) => fact.topic === choice.value),
    ask: (rng, fact, lang) => factQuestion(rng, fact, lang),
  }),
);

/**
 * General knowledge. Topics are a pack option rather than levels: space is not
 * harder than animals, so making them a difficulty ladder was never honest, and
 * as options they can be mixed freely or narrowed to whatever is being covered
 * at school.
 */
export const sciencePack: QuestionPack = {
  id: 'science',
  title: 'Wonder Quiz',
  emoji: '🔬',
  colour: '#1fa97a',
  description: 'Animals, bodies, space and nature.',
  levels: [{ number: 1, name: 'Quiz' }],
  options: [TOPICS_OPTION],
  challenges: SCIENCE_CHALLENGES,

  generate(
    _level: number,
    rng: Rng,
    selection: PackSelection,
    lang: AppLanguage = 'en',
  ): Question {
    const topics = selected(selection, TOPICS_OPTION);
    const pool = FACTS.filter((fact) => topics.includes(fact.topic));
    return factQuestion(rng, rng.pick(pool.length > 0 ? pool : FACTS), lang);
  },
};

/** True when a prompt has readable words rather than just an emoji icon. */
function hasSpokenText(text: string): boolean {
  return /[a-zA-ZÀ-ÿ0-9]/.test(text);
}

/** Shuffles one authored fact into a bilingual, read-aloud question. */
function factQuestion(
  rng: Rng,
  fact: FactQuestion,
  lang: AppLanguage = 'en',
): Question {
  const copy = lang === 'fr' ? fact.fr : fact.en;
  const utterances = hasSpokenText(copy.prompt)
    ? [copy.prompt, copy.instruction]
    : [copy.instruction];

  return makeChoice(rng, {
    instruction: copy.instruction,
    prompt: copy.prompt,
    emoji: fact.emoji,
    speech: {
      utterances,
      lang: bcp47For(lang),
      label: lang === 'fr' ? 'Écouter' : 'Hear it',
      readChoices: true,
    },
    correct: copy.correct,
    distractors: copy.distractors,
    explanation: copy.explanation,
  });
}
