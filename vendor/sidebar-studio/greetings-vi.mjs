// Obsidian Prism — Vietnamese (vi) greeting pools for Sidebar Studio (vendor/sidebar-studio/state-machine.mjs)
// Extracted standalone ESM module to keep legacy monolith state-machine.mjs within Constitution Law 2 size ratchet.
export const VI_GREETING_POOL = Object.freeze({
  withUser: Object.freeze([
    'Chào {user}!',
    'Chào mừng trở lại, {user}!',
    'Hôm nay chúng ta làm gì đây, {user}?',
    'Sẵn sàng khi bạn cần, {user}.',
  ]),
  anonymous: Object.freeze([
    'Chào mừng trở lại!',
    'Hôm nay chúng ta làm gì đây?',
    'Sẵn sàng bắt đầu bất cứ lúc nào.',
  ]),
});

export const VI_HERO_GREETING_POOL = Object.freeze({
  eyebrowWithUser: Object.freeze([
    'Chào {user}',
    'Chào mừng trở lại, {user}',
    'Sẵn sàng bắt đầu chưa, {user}',
  ]),
  eyebrowAnonymous: Object.freeze([
    'Xin chào',
    'Chào mừng trở lại',
    'Sẵn sàng bất cứ lúc nào',
  ]),
  headlines: Object.freeze([
    'Chúng ta bắt đầu từ đâu nhé?',
    'Hôm nay tôi có thể giúp gì cho bạn?',
    'Bạn muốn khám phá điều gì nào?',
  ]),
});
