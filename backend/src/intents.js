export const INTENTS = [
  {
    key: 'billing_payment',
    label: 'Billing & payment',
    description: 'Charges, double billing, refunds, failed payments, payment methods.',
    examples: ['I got charged twice and I wanna cancel and get my money back', 'I canceled, but was still charged.'],
    sensitive: true,
  },
  {
    key: 'subscription_plan',
    label: 'Subscription & plans',
    description:
      'Premium not active after paying, Student / Family plans, trials, offers and promo codes, upgrading or changing plan.',
    examples: ['I paid for premium on the 19th... when on my desktop it says free', 'How can I get the 60-day trial?'],
    sensitive: false,
  },
  {
    key: 'account_access',
    label: 'Account access & security',
    description:
      'Cannot log in, password reset, hacked or compromised account, email/username problems, creating or linking accounts.',
    examples: ['Someone has changed my email and hacked my Spotify', 'got PW reset message... same thing. Help?'],
    sensitive: true,
  },
  {
    key: 'playback_technical',
    label: 'App & playback problems',
    description:
      'App bugs, crashes, music pausing/skipping/not playing, offline-mode errors, slowness, device or OS compatibility, outages.',
    examples: ['My music keeps pausing whenever I open Twitter', 'Share button in android app just crashes Spotify'],
    sensitive: false,
  },
  {
    key: 'library_downloads',
    label: 'Library & downloads',
    description: 'Downloads, saved songs or playlists disappearing, library limits, local files syncing.',
    examples: ['all my downloads disappear', 'why is there a limit on this?'],
    sensitive: false,
  },
  {
    key: 'content_catalog',
    label: 'Music & content availability',
    description:
      'A song/album/artist is missing, greyed out or removed, wrong artist or metadata, release timing, availability in a country.',
    examples: ["why isn't reputation on spotify yet", 'this album is bringing up the wrong artist'],
    sensitive: false,
  },
  {
    key: 'how_to_question',
    label: 'How-to question',
    description: 'How to use or find a feature, setting or piece of product information.',
    examples: [
      'is there a way I can see which device is playing from my account?',
      'Is there a way to reset my listening history?',
    ],
    sensitive: false,
  },
  {
    key: 'feature_feedback',
    label: 'Feature request & feedback',
    description: 'Suggestions, feature requests, and opinions or complaints about how the product is designed.',
    examples: ['There should be a way to search songs on your playlist', 'could you add a music video section'],
    sensitive: false,
  },
  {
    key: 'other',
    label: 'Other',
    description: 'Praise, press/business/artist enquiries, "check my DM" follow-ups, or messages too vague to act on.',
    examples: ['u guys are the best', 'hello check dm please !!'],
    sensitive: false,
  },
];

export const INTENT_KEYS = INTENTS.map((i) => i.key);

export const SENSITIVE_INTENTS = INTENTS.filter((i) => i.sensitive).map((i) => i.key);

export const RISK_FLAGS = {
  account_security: 'Possible hacked or compromised account',
  payment_dispute: 'Refund, double charge or unauthorised charge',
  legal_threat: 'Mentions legal action or regulators',
  abusive_language: 'Insults or hostility aimed at the brand or its staff',
  personal_data: 'Customer shared personal data publicly (email, phone, card)',
  existing_case_follow_up: 'Customer is chasing an existing DM / email / ticket',
};

export function intentLabel(key) {
  return INTENTS.find((i) => i.key === key)?.label || key;
}

export function intentsForPrompt() {
  return INTENTS.map((i) => `- ${i.key}: ${i.description}`).join('\n');
}
