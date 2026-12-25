'use strict';
// Сезон игры целиком описан здесь. Правила от него не зависят: следы остаются и на снегу, и на песке, и в листве.
const THEMES = {
  winter: { ground: [0xeef2fb, 0xbccbe6], dip: [.10, .17, .40], spark: 1, fogA: 0x142a5e, fogB: 0x3d5fae, fogD: .012, sky: [0x0a1338, 0x274a94], sun: 0xc9d8ff, sunK: 1.5, hemi: [0x8ea6d8, 0x3a3f5c, .95], cover: 1, tree: { green: 0x2a5a52, dark: 0x142e33, tip: 0x6fa595, top: 0xeef3ff }, sway: .5, fall: { c: [.75, .85, 1], v: .8, n: 1 }, pond: { c: 0x8fd0ef, deep: 0x0b2c4c, em: .10 }, mound: 0xe8f0ff, puff: [.62, .74, 1], stars: 1, aurora: 1, lamp: 0xffa04a },
  // Заготовка следующей версии: откройте index.html?theme=summer
  summer: { ground: [0xe6c98c, 0xc79a58], dip: [.42, .27, .13], spark: .25, fogA: 0x7cc6e8, fogB: 0xffe2b0, fogD: .008, sky: [0x3a9be0, 0xbfe8ff], sun: 0xfff0cc, sunK: 2.9, hemi: [0xbfe4ff, 0xa88a58, 1.5], cover: 0, tree: { green: 0x4f9a3c, dark: 0x2a6230, tip: 0x9fd05a, top: 0x9fd05a }, sway: 1, fall: { c: [1, .62, .78], v: .35, n: .35 }, pond: { c: 0x4fae8a, deep: 0x123f30, em: .04 }, mound: 0xd8b878, puff: [.85, .70, .45], stars: 0, aurora: 0, lamp: 0xffc070 },
};
const THEME = THEMES[(location.search.match(/theme=(\w+)/) || [])[1]] || THEMES.winter;
