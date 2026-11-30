export type QuestionKey = 'halal' | 'risk' | 'hardship' | 'want' | 'excess' | 'affordTwice' | 'order';

export type QuestionSource = {
  i18nKey: string;
  citation: string;
  url?: string;
  isOwnRule?: boolean;
};

export const QUESTION_SOURCES: Record<QuestionKey, QuestionSource> = {
  halal: {
    i18nKey: 'classify.source.halal',
    citation: 'al-Ghazali, al-Mustasfa — the five essentials',
  },
  risk: {
    i18nKey: 'classify.source.risk',
    citation: 'al-Shatibi, al-Muwafaqat — the three tiers',
    url: 'https://islam.wiki/books/al-muwafaqat-shatibi/3',
  },
  hardship: {
    i18nKey: 'classify.source.hardship',
    citation: 'al-Shatibi, al-Muwafaqat — the three tiers',
    url: 'https://islam.wiki/books/al-muwafaqat-shatibi/3',
  },
  want: {
    i18nKey: 'classify.source.want',
    citation:
      'Musadik et al., "Maqasid Syariah in Islamic Consumption", IJBE 2(4), 2020',
    url: 'https://repo.uum.edu.my/id/eprint/31430/',
  },
  excess: {
    i18nKey: 'classify.source.excess',
    citation: "Qur'an 7:31, 25:67 — moderation, no excess",
  },
  affordTwice: {
    i18nKey: 'classify.source.affordTwice',
    citation: '',
    isOwnRule: true,
  },
  order: {
    i18nKey: 'classify.source.order',
    citation: 'Sahih Muslim 997 — spending order',
    url: 'https://sunnah.com/muslim:997a',
  },
};
