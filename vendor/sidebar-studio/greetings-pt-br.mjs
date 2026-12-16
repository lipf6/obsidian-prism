// Obsidian Prism — Portuguese (pt-BR) greeting pools for Sidebar Studio (vendor/sidebar-studio/state-machine.mjs)
// Extracted standalone ESM module to keep legacy monolith state-machine.mjs within Constitution Law 2 size ratchet.
export const PT_BR_GREETING_POOL = Object.freeze({
  withUser: Object.freeze([
    'Olá, {user}!',
    'Bem-vindo, {user}!',
    'No que vamos trabalhar hoje, {user}?',
    'Quando estiver pronto, vamos começar, {user}.',
  ]),
  anonymous: Object.freeze([
    'Bem-vindo!',
    'No que vamos trabalhar hoje?',
    'Quando estiver pronto, vamos começar.',
  ]),
});

export const PT_BR_HERO_GREETING_POOL = Object.freeze({
  eyebrowWithUser: Object.freeze([
    'Olá, {user}',
    'Que bom ver você de volta, {user}',
    'Pronto para começar, {user}',
  ]),
  eyebrowAnonymous: Object.freeze([
    'Olá',
    'Bem-vindo de volta',
    'Quando estiver pronto, vamos começar',
  ]),
  headlines: Object.freeze([
    'Por onde começamos?',
    'Como posso ajudar você hoje?',
    'O que você gostaria de explorar?',
  ]),
});
