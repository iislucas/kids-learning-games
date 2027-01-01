import { describe, expect, it } from 'vitest';
import { AppLanguage, bcp47For, isAppLanguage } from './language';
import { Rng } from './rng';
import { buildSpeechCues } from './speech.service';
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

  it('builds per-cue mixed-language utterances and choice-synced cues', () => {
    const frenchPack = findPack('french')!;
    const q = frenchPack.generate(
      1,
      new Rng(12),
      defaultSelection(frenchPack),
      'en',
    ) as ChoiceQuestion;

    const cues = buildSpeechCues(q);
    // Instruction in English, prompt word in French, then 4 English choices with choiceIndex 0..3.
    expect(cues[0]).toEqual({ text: 'What does this mean?', lang: 'en-GB', choiceIndex: undefined });
    expect(cues[1].lang).toBe('fr-FR');
    expect(cues[1].text).toBe(q.prompt);

    const choiceCues = cues.slice(2);
    expect(choiceCues.length).toBe(q.choices.length);
    choiceCues.forEach((cue, i) => {
      expect(cue.text).toBe(q.choices[i]);
      expect(cue.lang).toBe('en-GB');
      expect(cue.choiceIndex).toBe(i);
    });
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

  it('switches Telling Time to the requested language when available in pack options', () => {
    const clock = findPack('clock')!;
    const selection = defaultSelection(clock);
    for (let i = 0; i < 20; i++) {
      const qFr = clock.generate(2, new Rng(i + 1), selection, 'fr');
      const qEn = clock.generate(2, new Rng(i + 1), selection, 'en');
      expect(qFr.speech?.lang).toBe('fr-FR');
      expect(qEn.speech?.lang).toBe('en-GB');
    }
  });
});
