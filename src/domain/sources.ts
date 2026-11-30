export type QuestionKey = 'halal' | 'risk' | 'hardship' | 'want' | 'excess' | 'affordTwice' | 'order';

export type QuestionSource = {
  i18nKey: string;
  citation?: string;
  url?: string;
  isOwnRule?: boolean;
};

export const QUESTION_SOURCES: Record<QuestionKey, QuestionSource> = {
  halal: {
    i18nKey: 'classify.source.halal',
    citation: "Qur'an 2:168 — eat of what is lawful and good on earth",
  },
  risk: {
    i18nKey: 'classify.source.risk',
    citation: 'al-Ghazali, al-Mustasfa — the five essentials; al-Shatibi, al-Muwafaqat — the three tiers',
    url: 'https://islam.wiki/books/al-muwafaqat-shatibi/3',
  },
  hardship: {
    i18nKey: 'classify.source.hardship',
    citation: 'al-Shatibi, al-Muwafaqat — the three tiers',
    url: 'https://islam.wiki/books/al-muwafaqat-shatibi/3',
  },
  want: {
    i18nKey: 'classify.source.want',
    citation: 'al-Shatibi, al-Muwafaqat — the three tiers',
    url: 'https://islam.wiki/books/al-muwafaqat-shatibi/3',
  },
  excess: {
    i18nKey: 'classify.source.excess',
    citation: "Qur'an 7:31, 25:67 — moderation, no excess",
  },
  affordTwice: {
    i18nKey: 'classify.source.affordTwice',
    isOwnRule: true,
  },
  order: {
    i18nKey: 'classify.source.order',
    citation: 'Sahih Muslim 997 — spending order',
    url: 'https://sunnah.com/muslim:997a',
  },
};

/** Sources behind the savings page, kept apart from the Need/Want questions. */
export const SAVINGS_SOURCES = {
  sunnahThird: {
    i18nKey: 'savings.source.sunnahThird',
    citation: 'Sahih Muslim 2984 — the one-third model',
    url: 'https://sunnah.com/muslim:2984a',
  },
  emergencyFund: {
    i18nKey: 'savings.source.emergencyFund',
    citation: 'UiTM study on Malaysian Muslim household planning — emergency fund 3–6 months',
    url: 'https://ir.uitm.edu.my/id/eprint/133028',
  },
} satisfies Record<string, QuestionSource>;
