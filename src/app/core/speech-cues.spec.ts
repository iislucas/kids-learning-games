import { describe, expect, it } from 'vitest';
import { AppLanguage, bcp47For, isAppLanguage } from './language';
import { Rng } from './rng';
import { buildSpeechCues } from './speech.service';
import { ALL_CHALLENGES } from '../quiz/challenges';
import { questionProblems } from '../quiz/game-kinds';
import { QUESTION_PACKS, findPack } from '../quiz/pack-registry';
import { ChoiceQuestion, defaultSelection } from '../quiz/question.types';

describe('bilingual language and speech cues', () => {
  it('validates supported languages and BCP-47 tags', () => {
    expect(isAppLanguage('en')).toBe(true);
    expect(isAppLanguage('fr')).toBe(true);
    expect(isAppLanguage('de')).toBe(false);
    expect(bcp47For('en')).toBe('en-GB');
    expect(bcp47For('fr')).toBe('fr-FR');
  });

  it('uses the active app language as the source language in the French-English pack', () => {
    const frenchPack = findPack('french')!;
    const selection = defaultSelection(frenchPack);

    // In English mode: Level 1 translates EN (source) -> FR (target).
    const qEnL1 = frenchPack.generate(1, new Rng(12), selection, 'en') as ChoiceQuestion;
    const cuesEnL1 = buildSpeechCues(qEnL1);
    expect(cuesEnL1[0]).toEqual({
      text: 'How do you say this in French?',
      lang: 'en-GB',
      choiceIndex: undefined,
    });
    expect(cuesEnL1[1]).toEqual({
      text: qEnL1.prompt,
      lang: 'en-GB',
      choiceIndex: undefined,
    });
    const choicesEnL1 = cuesEnL1.slice(2);
    expect(choicesEnL1.length).toBe(qEnL1.choices.length);
    choicesEnL1.forEach((cue, i) => {
      expect(cue.text).toBe(qEnL1.choices[i]);
      expect(cue.lang).toBe('fr-FR');
      expect(cue.choiceIndex).toBe(i);
    });

    // In French mode: Level 1 translates FR (source) -> EN (target).
    const qFrL1 = frenchPack.generate(1, new Rng(12), selection, 'fr') as ChoiceQuestion;
    const cuesFrL1 = buildSpeechCues(qFrL1);
    expect(cuesFrL1[0]).toEqual({
      text: 'Comment dit-on en anglais\u00a0?',
      lang: 'fr-FR',
      choiceIndex: undefined,
    });
    expect(cuesFrL1[1]).toEqual({
      text: qFrL1.prompt,
      lang: 'fr-FR',
      choiceIndex: undefined,
    });
    const choicesFrL1 = cuesFrL1.slice(2);
    expect(choicesFrL1.length).toBe(qFrL1.choices.length);
    choicesFrL1.forEach((cue, i) => {
      expect(cue.text).toBe(qFrL1.choices[i]);
      expect(cue.lang).toBe('en-GB');
      expect(cue.choiceIndex).toBe(i);
    });

    // Level 2 practises the reverse direction (target -> source).
    const qEnL2 = frenchPack.generate(2, new Rng(12), selection, 'en') as ChoiceQuestion;
    const cuesEnL2 = buildSpeechCues(qEnL2);
    expect(cuesEnL2[0].text).toBe('What does this mean?');
    expect(cuesEnL2[0].lang).toBe('en-GB');
    expect(cuesEnL2[1].lang).toBe('fr-FR');
    expect(cuesEnL2[2].lang).toBe('en-GB');

    const qFrL2 = frenchPack.generate(2, new Rng(12), selection, 'fr') as ChoiceQuestion;
    const cuesFrL2 = buildSpeechCues(qFrL2);
    expect(cuesFrL2[0].text).toBe('Que veut dire ce mot\u00a0?');
    expect(cuesFrL2[0].lang).toBe('fr-FR');
    expect(cuesFrL2[1].lang).toBe('en-GB');
    expect(cuesFrL2[2].lang).toBe('fr-FR');

    // Level 3 asks numbers in the other language (French when EN, English when FR).
    const qEnNum = frenchPack.generate(3, new Rng(7), selection, 'en') as ChoiceQuestion;
    const cuesEnNum = buildSpeechCues(qEnNum);
    expect(cuesEnNum[0].lang).toBe('en-GB');
    expect(cuesEnNum[1].lang).toBe('fr-FR');

    const qFrNum = frenchPack.generate(3, new Rng(7), selection, 'fr') as ChoiceQuestion;
    const cuesFrNum = buildSpeechCues(qFrNum);
    expect(cuesFrNum[0].lang).toBe('fr-FR');
    expect(cuesFrNum[1].lang).toBe('en-GB');
    expect(qFrNum.instruction).toBe('Quel est ce nombre en anglais\u00a0?');

    // Topic challenges also follow the source -> target direction.
    const animalsChallenge = frenchPack.challenges!.find(
      (c) => c.id === 'french.topic.animals',
    )!;
    const enDeck = animalsChallenge.deck(new Rng(4), 'en');
    const frDeck = animalsChallenge.deck(new Rng(4), 'fr');
    expect(enDeck[0].instruction).toBe('How do you say this in French?');
    expect(enDeck[0].speech?.choicesLang).toBe('fr-FR');
    expect(frDeck[0].instruction).toBe('Comment dit-on en anglais\u00a0?');
    expect(frDeck[0].speech?.choicesLang).toBe('en-GB');
  });

  it('generates valid, voiced questions in both English and French across every pack and level', () => {
    const languages: AppLanguage[] = ['en', 'fr'];
    for (const lang of languages) {
      for (const pack of QUESTION_PACKS) {
        const selection = defaultSelection(pack);
        for (const level of pack.levels) {
          const rng = new Rng(level.number * 409 + (lang === 'fr' ? 17 : 0));
          for (let i = 0; i < 30; i++) {
            const q = pack.generate(level.number, rng, selection, lang);
            expect(
              questionProblems(q),
              `${pack.id} L${level.number} (${lang})`,
            ).toEqual([]);
            const cues = buildSpeechCues(q, bcp47For(lang));
            expect(
              cues.length,
              `${pack.id} L${level.number} (${lang}) should have spoken cues`,
            ).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it('generates valid, voiced decks in both English and French for every challenge', () => {
    const languages: AppLanguage[] = ['en', 'fr'];
    for (const lang of languages) {
      for (const ref of ALL_CHALLENGES) {
        const deck = ref.challenge.deck(new Rng(19), lang);
        for (const q of deck) {
          expect(
            questionProblems(q),
            `${ref.challenge.id} (${lang})`,
          ).toEqual([]);
          expect(
            buildSpeechCues(q, bcp47For(lang)).length,
            `${ref.challenge.id} (${lang}) should have spoken cues`,
          ).toBeGreaterThan(0);
        }
      }
    }
  });

  it('localises Wonder Quiz, Counting, and Maths cleanly between English and French', () => {
    const science = findPack('science')!;
    const sciEn = science.generate(1, new Rng(5), defaultSelection(science), 'en') as ChoiceQuestion;
    const sciFr = science.generate(1, new Rng(5), defaultSelection(science), 'fr') as ChoiceQuestion;
    expect(sciEn.speech?.lang).toBe('en-GB');
    expect(sciFr.speech?.lang).toBe('fr-FR');
    expect(sciEn.speech?.readChoices).toBe(true);
    expect(sciFr.speech?.readChoices).toBe(true);
    expect(sciFr.instruction).not.toBe(sciEn.instruction);

    const counting = findPack('counting')!;
    const countEn = counting.generate(1, new Rng(3), defaultSelection(counting), 'en');
    const countFr = counting.generate(1, new Rng(3), defaultSelection(counting), 'fr');
    expect(countEn.instruction).toMatch(/^How many /);
    expect(countFr.instruction).toMatch(/^Combien /);
    expect(countFr.speech?.lang).toBe('fr-FR');

    const maths = findPack('maths')!;
    const subEn = maths.generate(3, new Rng(9), defaultSelection(maths), 'en');
    const subFr = maths.generate(3, new Rng(9), defaultSelection(maths), 'fr');
    expect(buildSpeechCues(subEn)[0].text).toContain('minus');
    expect(buildSpeechCues(subFr)[0].text).toContain('moins');
    expect(buildSpeechCues(subFr)[0].lang).toBe('fr-FR');
  });

  it('asks Telling Time levels and challenges in French whenever app language is French', () => {
    const clock = findPack('clock')!;
    // Even if pack options had only English stored, explicit French app language wins.
    const enOnlySelection = { ...defaultSelection(clock), languages: ['en'] };
    for (const level of clock.levels) {
      for (let i = 0; i < 15; i++) {
        const qFr = clock.generate(level.number, new Rng(i + level.number * 31), enOnlySelection, 'fr');
        expect(qFr.speech?.lang, `clock L${level.number} fr speech`).toBe('fr-FR');
        expect(qFr.instruction, `clock L${level.number} fr instruction`).not.toMatch(
          /^(What time|Set the clock|Which digital|How do you say)/,
        );

        const qEn = clock.generate(level.number, new Rng(i + level.number * 31), defaultSelection(clock), 'en');
        expect(qEn.speech?.lang, `clock L${level.number} en speech`).toBe('en-GB');
      }
    }

    // Every Clockwork Garden challenge must ask in French when lang is 'fr'.
    for (const challenge of clock.challenges ?? []) {
      const frDeck = challenge.deck(new Rng(11), 'fr');
      for (const q of frDeck) {
        expect(q.speech?.lang, `${challenge.id} fr speech`).toBe('fr-FR');
        expect(q.instruction, `${challenge.id} fr instruction`).toMatch(
          /^(Quelle heure est-il|Règle l'horloge sur)/,
        );
        expect(q.explanation, `${challenge.id} fr explanation`).toMatch(/^Il est /);
      }
    }
  });
});
