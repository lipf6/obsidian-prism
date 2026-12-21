// 全量按需通道构造器统一装配工厂（供 cdp.js 门面一次加载全部 26 通道 builder 并保持实例隔离）
'use strict';

const { createCoreChannelBuilders } = require('./builders-core.cjs');
const { createI18nChannelBuilders } = require('./builders-i18n.cjs');
const { createStudioChannelBuilders } = require('./builders-studio.cjs');
const { createAddonChannelBuilders } = require('./builders-addons.cjs');
const { createRuntimeChannelBuilders } = require('./builders-runtime.cjs');
const { createPrismDockChannelBuilders } = require('./builders-prism-dock.cjs');
const { createCh18Ch19ChannelBuilders } = require('./builders-ch18-ch19.cjs');
const { createCh23Ch24Builders } = require('./builders-ch23-ch24.cjs');
const { createComposerDraftsBuilders } = require('./builders-ch25.cjs');
const { createCh26Builders } = require('./builders-ch26.cjs');
const { createCh27Builders } = require('./builders-ch27.cjs');
const { createCh28Ch29Builders } = require('./builders-ch28-ch29.cjs');
const { createMascotBondBuilder } = require('./builders-mascot-bond.cjs');
const { createCh30Builders } = require('./builders-ch30.cjs');

function createAllChannelBuilders({
  rootDir,
  pluginVersion,
  readConfig,
  readProjectPartitionsData,
  detectSystemUiLocale,
  bundleCache,
}) {
  const baseDeps = { rootDir, readConfig, bundleCache };
  const localeDeps = { ...baseDeps, detectSystemUiLocale };
  const groups = [
    createCoreChannelBuilders({ ...localeDeps, pluginVersion }),
    createI18nChannelBuilders(localeDeps),
    createStudioChannelBuilders(localeDeps),
    createAddonChannelBuilders({ ...baseDeps, readProjectPartitionsData }),
    createRuntimeChannelBuilders(baseDeps),
    createPrismDockChannelBuilders(localeDeps),
    createCh18Ch19ChannelBuilders(baseDeps),
    createCh23Ch24Builders(baseDeps),
    createComposerDraftsBuilders(baseDeps),
    createCh26Builders(baseDeps),
    createCh27Builders(baseDeps),
    createCh28Ch29Builders(baseDeps),
    createMascotBondBuilder(baseDeps),
    createCh30Builders(baseDeps),
  ];
  return Object.assign({}, ...groups);
}

module.exports = {
  createAllChannelBuilders,
};
