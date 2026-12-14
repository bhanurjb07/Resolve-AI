import {SENSITIVE_INTENTS} from '../src/intents.js';

export const TEMPLATE_REPLY =
  "Hey there, help's here! Can you DM us your account's email address or username? We'll take a look backstage [link]";

const KEYWORD_RULES = [
  [
    'account_access',
    /\b(hack(ed)?|password|pw|log ?in|logged out|sign ?in|can'?t get (in|on)|username|stolen|compromised|csrf|facebook account|my email)\b/i,
  ],
  [
    'billing_payment',
    /\b(charg(e|ed|ing)|refund|money back|bill(ed|ing)?|payment|pay(ed)? twice|reimburse|receipt|card)\b/i,
  ],
  ['subscription_plan', /\b(premium|student|family|trial|offer|promo|deal|upgrade|subscription|plan|hulu|unidays)\b/i],
  [
    'library_downloads',
    /\b(download(s|ed)?|saved songs|library|local files|playlists? (are |is )?(gone|deleted|missing)|disappear(ed)?|limit)\b/i,
  ],
  [
    'playback_technical',
    /\b(crash(es|ing)?|bug|not working|won'?t (play|load|work)|stops?|paus(e|es|ing)|skip(s|ping)?|error|freez(e|es|ing)|slow|offline|black screen|app)\b/i,
  ],
  ['how_to_question', /\b(how (do|can|to|does)|is there a way|where (can|do|is)|can i)\b/i],
  ['feature_feedback', /\b(should|would be|wish|feature|option|suggest(ion)?|idea|ads?|shuffle|please add)\b/i],
  ['content_catalog', /\b(album|song|track|artist|release|available|soundtrack|mixtape|licens\w*|country|launch)\b/i],
];

export function keywordIntent(text) {
  return KEYWORD_RULES.find(([, pattern]) => pattern.test(text))?.[0] || 'other';
}

const ANGER = /\b(fuck\w*|shit|wtf|suck(s)?|idiot\w*|horrible|awful|livid|scam)\b/i;
const FOLLOW_UP = /\b(dm'?d|dm|direct message|ticket|case|waiting for (a )?response|email(ed)? you)\b/i;

export function keywordDecision(text) {
  const intent = keywordIntent(text);
  const words = text.split(/\s+/).filter((w) => /[a-z]/i.test(w)).length;
  const escalate = SENSITIVE_INTENTS.includes(intent) || ANGER.test(text) || FOLLOW_UP.test(text) || words < 5;
  return escalate ? 'ESCALATE' : 'AUTO_HANDLE';
}

export const trivialIntent = (majorityIntent) => () => majorityIntent;
export const trivialDecision = () => 'ESCALATE';
