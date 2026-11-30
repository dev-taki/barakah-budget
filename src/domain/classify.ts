export type Tier = 'necessity' | 'need' | 'want';

export type Answers = {
  halal: boolean;
  risk?: boolean;
  hardship?: boolean;
  excess?: boolean;
};

export type Classification =
  | { status: 'not_halal' }
  | { status: 'needs_answer'; next: 'risk' | 'hardship' | 'excess' }
  | { status: 'classified'; tier: Tier; excess: boolean };

export function classify(a: Answers): Classification {
  if (!a.halal) return { status: 'not_halal' };
  if (a.risk === undefined) return { status: 'needs_answer', next: 'risk' };

  let tier: Tier;
  if (a.risk) {
    tier = 'necessity';
  } else {
    if (a.hardship === undefined) return { status: 'needs_answer', next: 'hardship' };
    tier = a.hardship ? 'need' : 'want';
  }

  if (a.excess === undefined) return { status: 'needs_answer', next: 'excess' };
  return { status: 'classified', tier, excess: a.excess };
}
