import type { Card, KPack, TaxonomyNodeKind } from '../content/schema';
import type { ResolvedNode } from '../content/tree';
import type { MasteryStatus, PresetKind } from './store';
import type { QualityPreference, QualityTier } from './quality';

export type Locale = 'zh' | 'en';

export interface TranslationDict {
  brand: string;
  windowTitle: string;
  stageAria: string;
  intro: {
    fonts: string;
    shaders: string;
    packs: string;
    entering: string;
    skipHint: string;
  };
  nav: {
    homeAria: string;
    breadcrumbAria: string;
    starSea: string;
    myAtlas: string;
    viewSwitchAria: string;
    searchPlaceholderShort: string;
    searchTriggerTitle: string;
    themeToLight: string;
    themeToDark: string;
    themeAria: string;
    soundOffTitle: string;
    soundOnTitle: string;
    soundAria: string;
    focusExitTitle: string;
    focusEnterTitle: string;
    focusAria: string;
    langToggleTitle: string;
    langToggleAria: string;
    minimize: string;
    maximize: string;
    restore: string;
    close: string;
  };
  cursor: {
    enter: string;
    dive: string;
    view: string;
    play: string;
    pause: string;
    drag: string;
    open: string;
  };
  nodeKind: Record<TaxonomyNodeKind, string>;
  starSea: {
    constellationAria: string;
    heroTitle: string;
    heroSubtitle: string;
    orbitHint: string;
    diveHint: string;
    masteredPrefix: string;
    resumeLearning: string;
    atlasIndexBtn: string;
    atlasIndexTitle: string;
    atlasIndexSubtitle: string;
    atlasIndexClose: string;
    backParentBtn: string;
    backRootBtn: string;
    openCardWallBtn: string;
    depthBadge: (depth: number) => string;
    networkSummary: (nodes: number, edges: number) => string;
    childrenCount: (n: number) => string;
    cardsCount: (n: number) => string;
    linksCount: (n: number) => string;
    conceptStarTag: string;
    searchSyncBanner: (query: string, rootCount: number, cardCount: number) => string;
    clickToDive: string;
    clickToReadCard: string;
    viewCardsInBranch: string;
    rootSummary: (disciplines: number, nodes: number, cards: number) => string;
  };
  search: {
    dialogAria: string;
    dockPlaceholder: string;
    modalPlaceholder: string;
    clear: string;
    closeEsc: string;
    scopeAll: string;
    scopeTaxonomy: string;
    scopeCards: string;
    allDifficulty: string;
    statsMatches: (count: number, ms: string) => string;
    sectionTaxonomy: string;
    sectionCards: string;
    matchTitle: string;
    matchPinyin: string;
    matchTaxonomy: string;
    matchTag: string;
    matchAnalogy: string;
    matchBody: string;
    matchFuzzy: string;
    emptyState: (query: string) => string;
    emptySubHint: string;
    recentTitle: string;
    clearRecent: string;
    hotTitle: string;
    disciplinesQuickTitle: string;
    previewOpenCard: string;
    previewGoLayer: string;
    previewFlyStarSea: string;
    previewOpenCardWall: string;
    previewCardsInLayer: (n: number) => string;
    previewSelectHint: string;
    footerKeys: string;
    footerCapabilities: string;
    hotQueries: string[];
  };
  domain: {
    backToStarNetwork: string;
    masteredRatio: string;
    collapseTree: string;
    expandTree: string;
    allInBranch: string;
    taxonomyTreeAria: string;
    taxonomyTreeTitle: string;
    childBranchesTitle: string;
    branchSummary: (children: number, cards: number) => string;
    allDifficulty: string;
    allStatus: string;
    statusMastered: string;
    statusUnmastered: string;
    emptyFilter: string;
    clearFilters: string;
    importPack: string;
    pendingTitle: string;
    pendingDesc: string;
    cardsUnit: string;
  };
  difficulty: Record<Card['difficulty'], string>;
  mastery: Record<MasteryStatus, string>;
  theater: {
    back: string;
    prevCard: string;
    nextCard: string;
    prevTitle: (title: string) => string;
    nextTitle: (title: string) => string;
    firstCard: string;
    lastCard: string;
    sectionIntuition: string;
    sectionDefinition: string;
    namingOrigin: string;
    sectionAnalogy: string;
    sectionMechanism: string;
    mechanismHint: string;
    sectionApplications: string;
    sectionPitfalls: string;
    masteryLabel: string;
    favoriteActive: string;
    favoriteInactive: string;
    sectionRelated: (n: number) => string;
    sectionReferences: string;
    manualCheck: string;
    sectionNotes: string;
    autoSave: string;
    notesPlaceholder: string;
  };
  player: {
    timelineAria: string;
    play: string;
    pause: string;
    playAria: string;
    pauseAria: string;
    exportGif: string;
    cancelExport: string;
    cancelExportAria: string;
    exportCancelled: string;
    exportDone: (kb: number) => string;
    exportFailed: string;
    gifFilterName: string;
    gifFilenamePrefix: string;
    flashcardBlindZh: string;
    flashcardBlindEn: string;
  };
  atlas: {
    kicker: string;
    title: string;
    statMastered: string;
    statFamiliar: string;
    statDue: string;
    radarTitle: string;
    radarSummary: (disciplines: number, cards: number) => string;
    radarAria: string;
    flashcardTitle: string;
    flashcardDesc: string;
    nextFlashcard: string;
    flashcardDomainLabel: (domainName: string) => string;
    flipCard: string;
    openDetail: string;
    rateForgot: string;
    rateFuzzy: string;
    rateRemembered: string;
    presetTitle: string;
    presetDesc: string;
    presetApplied: (label: string, count: number) => string;
    presetCleared: string;
    presets: Record<PresetKind, string>;
    packsTitle: string;
    packsSummary: (official: number, ext: number) => string;
    importPack: string;
    exportSample: string;
    exportSampleDone: (name: string) => string;
    packsDefaultNote: (packs: number, cards: number) => string;
    packCardsStatus: (count: number, enabled: boolean) => string;
    enablePack: string;
    disablePack: string;
    removePack: string;
    dataGraphicsTitle: string;
    backupData: string;
    restoreData: string;
    backupDone: string;
    restoreInvalid: string;
    restoreDone: string;
    restoreFailed: string;
    qualityLabel: string;
    qualityCurrent: (tier: string) => string;
    qualityOptions: Record<QualityPreference, string>;
    qualityTiers: Record<QualityTier, string>;
    reducedMotionLabel: string;
    reducedMotionFollow: string;
    reducedMotionOn: string;
    reducedMotionOff: string;
  };
  importDialog: {
    title: string;
    invalidJson: string;
    importedOk: (name: string, count: number) => string;
    validationFailed: (path: string, msg: string) => string;
    phaseError: (id: string, err: string) => string;
  };
}

export const TRANSLATIONS: Record<Locale, TranslationDict> = {
  zh: {
    brand: '知域',
    windowTitle: '知域',
    stageAria: '知域三维知识网络星海舞台',
    intro: {
      fonts: '正在加载字体',
      shaders: '正在编译图形着色器',
      packs: '正在索引多层递归知识网络',
      entering: '正在进入知域星海',
      skipHint: '点击或按任意键跳过',
    },
    nav: {
      homeAria: '返回星海根视角',
      breadcrumbAria: '层级路径导航',
      starSea: '星海',
      myAtlas: '我的',
      viewSwitchAria: '主视图切换',
      searchPlaceholderShort: '全域搜索',
      searchTriggerTitle: '打开全域实时搜索',
      themeToLight: '切换至浅色典藏主题',
      themeToDark: '切换至暗色星海主题',
      themeAria: '切换明暗主题',
      soundOffTitle: '关闭交互音效',
      soundOnTitle: '开启交互音效',
      soundAria: '音效开关',
      focusExitTitle: '退出专注模式',
      focusEnterTitle: '开启专注模式',
      focusAria: '专注模式开关',
      langToggleTitle: '切换为英文版',
      langToggleAria: '切换界面语言',
      minimize: '最小化',
      maximize: '最大化',
      restore: '还原窗口',
      close: '关闭',
    },
    cursor: {
      enter: '进入',
      dive: '潜入',
      view: '精读',
      play: '播放',
      pause: '暂停',
      drag: '拖动',
      open: '打开',
    },
    nodeKind: {
      domain: '一级学科',
      branch: '核心分支',
      ecosystem: '语言与生态',
      stack: '技术栈与框架',
      topic: '细粒度专题',
    },
    starSea: {
      constellationAria: '可逐层潜入的全领域知识星海网络',
      heroTitle: '全领域知域星海',
      heroSubtitle: '按学科、生态、技术栈逐层细分，沿知识星海网络潜入每一个细粒度核心原理',
      orbitHint: '挥动光标轻推或拖拽星体碰撞反弹 · 点击星体逐层潜入 · 拖动空白处环绕视角',
      diveHint: '拖拽星体撞击反弹 · 点击继续深入或精读 · 按 Esc 逐层返回上一级',
      masteredPrefix: '收录',
      resumeLearning: '最近查阅',
      atlasIndexBtn: '多层递归目录',
      atlasIndexTitle: '全领域多层递归知识目录',
      atlasIndexSubtitle: '一级学科 › 核心分支 › 语言与生态 › 技术栈与框架 › 细粒度知识点',
      atlasIndexClose: '关闭目录',
      backParentBtn: '返回上一层',
      backRootBtn: '回到顶层星海',
      openCardWallBtn: '展开卡片墙',
      depthBadge: (depth) => (depth === 0 ? '顶层星系 · 第 0 层' : `已潜入第 ${depth} 层星群`),
      networkSummary: (nodes, cards) => `${nodes} 个悬浮星体 · ${cards} 个知识点`,
      childrenCount: (n) => `${n} 个下级细分`,
      cardsCount: (n) => `${n} 个细粒度知识点`,
      linksCount: (n) => `${n} 条关联连线`,
      conceptStarTag: '细粒度知识点 · 点击打开动图精读',
      searchSyncBanner: (query, rootCount, cardCount) =>
        `星海实时定位「${query}」：匹配 ${rootCount} 个学科路径 · ${cardCount} 个知识点`,
      clickToDive: '点击潜入下级星群',
      clickToReadCard: '点击进入动图精读剧场',
      viewCardsInBranch: '按卡片墙浏览此分支',
      rootSummary: (disciplines, nodes, cards) =>
        `${disciplines} 大一级学科 · ${nodes} 个分层节点 · ${cards} 张双语动图卡片`,
    },
    search: {
      dialogAria: '全域多层实时检索引擎',
      dockPlaceholder: '即时搜索任意学科、语言、框架（如 Spring / Kafka / Flink / 运镜 / 拼音首字母）…',
      modalPlaceholder: '输入任意中文、英文、技术栈或拼音首字母，立即定位层级与动图预览…',
      clear: '清空',
      closeEsc: '按退出键关闭',
      scopeAll: '全部结果',
      scopeTaxonomy: '分层节点',
      scopeCards: '细粒度卡片',
      allDifficulty: '全部难度',
      statsMatches: (count, ms) => `实时命中 ${count} 项 · ${ms} 毫秒`,
      sectionTaxonomy: '知识分层星群直达',
      sectionCards: '细粒度知识点卡片',
      matchTitle: '标题匹配',
      matchPinyin: '拼音匹配',
      matchTaxonomy: '路径匹配',
      matchTag: '标签匹配',
      matchAnalogy: '类比匹配',
      matchBody: '正文匹配',
      matchFuzzy: '模糊联想',
      emptyState: (query) => `未找到与「${query}」直接匹配的知识条目`,
      emptySubHint: '可尝试框架简称、拼音首字母，或打开左侧多层递归目录逐级浏览',
      recentTitle: '最近检索',
      clearRecent: '清空记录',
      hotTitle: '细粒度跨界快速试搜',
      disciplinesQuickTitle: '按一级学科潜入星海',
      previewOpenCard: '进入动图剧场',
      previewGoLayer: '定位所属星群',
      previewFlyStarSea: '飞入该层星海',
      previewOpenCardWall: '以卡片墙浏览',
      previewCardsInLayer: (n) => `该分支下含 ${n} 个细粒度知识点`,
      previewSelectHint: '移动方向键或悬停左侧结果，实时预览动态原理图与多层归属路径',
      footerKeys: '上下键切换 · 回车直达 · 退出键清空',
      footerCapabilities: '全深度树路径检索 · 实时星海高亮 · 拼音首字母与模糊纠错',
      hotQueries: ['Spring Boot', 'Flink', 'Kafka', 'React Fiber', 'Rust', 'KV Cache', 'ACES', 'PID'],
    },
    domain: {
      backToStarNetwork: '返回星海网络',
      masteredRatio: '已掌握',
      collapseTree: '收起递归树',
      expandTree: '展开递归树',
      allInBranch: '本分支全部知识点',
      taxonomyTreeAria: '任意深度递归学科树',
      taxonomyTreeTitle: '逐层细分目录树',
      childBranchesTitle: '下级细分星群',
      branchSummary: (children, cards) =>
        children > 0 ? `${children} 个子级 · ${cards} 个知识点` : `${cards} 个细粒度知识点`,
      allDifficulty: '全部难度',
      allStatus: '全部状态',
      statusMastered: '已掌握',
      statusUnmastered: '未掌握',
      emptyFilter: '当前筛选条件下暂无匹配知识点卡片。',
      clearFilters: '重置筛选',
      importPack: '导入扩展知识包',
      pendingTitle: '此分支尚未导入卡片',
      pendingDesc: '分类骨架已就绪，导入兼容知识包文件即可扩充。',
      cardsUnit: '个知识点',
    },
    difficulty: {
      beginner: '入门',
      intermediate: '进阶',
      advanced: '高阶',
    },
    mastery: {
      none: '未学习',
      familiar: '已了解',
      mastered: '已掌握',
    },
    theater: {
      back: '返回',
      prevCard: '上一张',
      nextCard: '下一张',
      prevTitle: (title) => `上一张：${title}`,
      nextTitle: (title) => `下一张：${title}`,
      firstCard: '已是本组首张',
      lastCard: '已是本组末张',
      sectionIntuition: '一句话直觉',
      sectionDefinition: '本质定义',
      namingOrigin: '译名由来',
      sectionAnalogy: '跨界类比',
      sectionMechanism: '分步原理',
      mechanismHint: '点击步骤可同步跳转动图阶段',
      sectionApplications: '应用场景',
      sectionPitfalls: '常见误区',
      masteryLabel: '掌握状态',
      favoriteActive: '已加入收藏星标',
      favoriteInactive: '收藏此卡片',
      sectionRelated: (n) => `星网关联概念 (${n})`,
      sectionReferences: '权威参考资料',
      manualCheck: '需核验',
      sectionNotes: '个人笔记',
      autoSave: '自动保存',
      notesPlaceholder: '记录你的理解、项目联想或待查问题…',
    },
    player: {
      timelineAria: '动图时间轴',
      play: '播放',
      pause: '暂停',
      playAria: '播放动图',
      pauseAria: '暂停动图',
      exportGif: '导出动图',
      cancelExport: '取消导出',
      cancelExportAria: '取消导出动图',
      exportCancelled: '已取消导出',
      exportDone: (kb) => `已导出动图 (${kb} 千字节)`,
      exportFailed: '导出失败',
      gifFilterName: '动态图片',
      gifFilenamePrefix: '知域',
      flashcardBlindZh: '视觉盲测 · 观察动态原理',
      flashcardBlindEn: 'VISUAL RECALL · OBSERVE THE MECHANISM',
    },
    atlas: {
      kicker: '个人知识库',
      title: '收藏、笔记与知识包管理',
      statMastered: '已收藏',
      statFamiliar: '已了解',
      statDue: '今日待复习',
      radarTitle: '十大学科全景认知雷达',
      radarSummary: (disciplines, cards) => `${disciplines} 大一级学科 · ${cards} 个知识点`,
      radarAria: '十大学科全景认知掌握雷达图',
      flashcardTitle: '间隔重复视觉闪卡复习',
      flashcardDesc: '仅观察下方动态原理图，在脑海回忆对应术语名称后再翻面自评',
      nextFlashcard: '换一张',
      flashcardDomainLabel: (domainName) => `所属路径：${domainName} · 观察核心运动变化`,
      flipCard: '翻面核对答案',
      openDetail: '进入精读',
      rateForgot: '忘记（一天后）',
      rateFuzzy: '模糊（缩短间隔）',
      rateRemembered: '记得（延展间隔）',
      presetTitle: '职业背景起点预设',
      presetDesc: '选择你的现有职业背景，系统将自动把熟悉技术栈的概念预标为“已了解”，聚焦跨界盲区。',
      presetApplied: (label, count) => `已应用「${label}」预设，${count} 张卡片标记为已了解`,
      presetCleared: '已重置起点预设为无，之前的预设标记已清除',
      presets: {
        backend: '后端工程师',
        frontend: '前端工程师',
        designer: '设计师',
        none: '无预设',
      },
      packsTitle: '知识包管理',
      packsSummary: (official, ext) => `官方 ${official} · 扩展 ${ext}`,
      importPack: '导入知识包',
      exportSample: '导出范本包',
      exportSampleDone: (name) => `已导出知识包范本：${name}`,
      packsDefaultNote: (packs, cards) =>
        `当前已内置 ${packs} 套官方深度知识包（共 ${cards} 张中英双语动图卡片），支持随时导入自定义扩展包。`,
      packCardsStatus: (count, enabled) => `${count} 张卡片 · ${enabled ? '已启用' : '已停用'}`,
      enablePack: '启用',
      disablePack: '停用',
      removePack: '移除知识包',
      dataGraphicsTitle: '备份与画质设置',
      backupData: '备份数据',
      restoreData: '从文件恢复',
      backupDone: '个人学习数据已备份',
      restoreInvalid: '备份文件格式无效',
      restoreDone: '已从备份文件恢复全部进度与笔记',
      restoreFailed: '备份文件解析失败',
      qualityLabel: '流体与三维画质',
      qualityCurrent: (tier) => `当前档位：${tier}`,
      qualityOptions: {
        auto: '自动',
        high: '高画质',
        balanced: '平衡',
        low: '省电',
      },
      qualityTiers: {
        high: '高画质',
        balanced: '平衡',
        low: '省电',
      },
      reducedMotionLabel: '减少动态效果（取消镜头飞行、动图默认暂停）',
      reducedMotionFollow: '跟随系统',
      reducedMotionOn: '开启',
      reducedMotionOff: '关闭',
    },
    importDialog: {
      title: '导入知域知识包',
      invalidJson: '无法解析文件内容：请确认选择了有效的知识包文件',
      importedOk: (name, count) => `已导入知识包「${name}」（${count} 张卡片）`,
      validationFailed: (path, msg) => `知识包格式校验失败：${path} — ${msg}`,
      phaseError: (id, err) => `卡片 ${id} 动图阶段错误：${err}`,
    },
  },

  en: {
    brand: 'CogniAtlas',
    windowTitle: 'CogniAtlas',
    stageAria: 'CogniAtlas 3D Knowledge Constellation Network Stage',
    intro: {
      fonts: 'Loading typography',
      shaders: 'Compiling visual shaders',
      packs: 'Indexing recursive knowledge graph',
      entering: 'Entering Star Sea Network',
      skipHint: 'Click or press any key to skip',
    },
    nav: {
      homeAria: 'Return to Star Sea root galaxy',
      breadcrumbAria: 'Hierarchy breadcrumb navigation',
      starSea: 'Star Sea',
      myAtlas: 'My Atlas',
      viewSwitchAria: 'Primary views',
      searchPlaceholderShort: 'Omni Search',
      searchTriggerTitle: 'Open instant omni-search',
      themeToLight: 'Switch to Light Archival theme',
      themeToDark: 'Switch to Dark Star Sea theme',
      themeAria: 'Toggle color theme',
      soundOffTitle: 'Mute interaction audio',
      soundOnTitle: 'Enable interaction audio',
      soundAria: 'Toggle sound effects',
      focusExitTitle: 'Exit Focus Mode',
      focusEnterTitle: 'Enable Focus Mode',
      focusAria: 'Toggle Focus Mode',
      langToggleTitle: 'Switch to Chinese',
      langToggleAria: 'Switch language',
      minimize: 'Minimize',
      maximize: 'Maximize',
      restore: 'Restore',
      close: 'Close',
    },
    cursor: {
      enter: 'Enter',
      dive: 'Dive In',
      view: 'Read',
      play: 'Play',
      pause: 'Pause',
      drag: 'Drag',
      open: 'Open',
    },
    nodeKind: {
      domain: 'Discipline',
      branch: 'Core Branch',
      ecosystem: 'Ecosystem',
      stack: 'Framework & Stack',
      topic: 'Focused Topic',
    },
    starSea: {
      constellationAria: 'Recursive cross-industry 3D knowledge star-sea network',
      heroTitle: 'Star Sea Knowledge Network',
      heroSubtitle: 'Dive layer by layer from disciplines into languages, frameworks, and fine-grained principles',
      orbitHint: 'Sweep or drag floating stars to collide in zero-G · Click to dive deeper · Drag backdrop to orbit',
      diveHint: 'Drag stars to collide · Click to dive or read · Press Esc to step up one level',
      masteredPrefix: 'Indexed',
      resumeLearning: 'Recent',
      atlasIndexBtn: 'Recursive Directory',
      atlasIndexTitle: 'Multi-Level Recursive Knowledge Directory',
      atlasIndexSubtitle: 'Discipline › Branch › Ecosystem › Stack / Framework › Fine-Grained Concept',
      atlasIndexClose: 'Close',
      backParentBtn: 'Ascend Layer',
      backRootBtn: 'Root Galaxy',
      openCardWallBtn: 'Card Wall View',
      depthBadge: (depth) => (depth === 0 ? 'Root Galaxy · Depth 0' : `Constellation · Depth ${depth}`),
      networkSummary: (nodes, cards) => `${nodes} floating stars · ${cards} concepts`,
      childrenCount: (n) => `${n} child layers`,
      cardsCount: (n) => `${n} fine-grained concepts`,
      linksCount: (n) => `${n} network links`,
      conceptStarTag: 'Fine-Grained Concept · Click for Animated Theater',
      searchSyncBanner: (query, rootCount, cardCount) =>
        `Live network match for "${query}": ${rootCount} discipline paths · ${cardCount} concepts`,
      clickToDive: 'Click to dive into child constellation',
      clickToReadCard: 'Click to open Animated Reading Theater',
      viewCardsInBranch: 'Browse as Card Wall',
      rootSummary: (disciplines, nodes, cards) =>
        `${disciplines} Disciplines · ${nodes} Layered Nodes · ${cards} Animated Concepts`,
    },
    search: {
      dialogAria: 'Global Recursive Instant Omni-Search',
      dockPlaceholder: 'Search any discipline, language, framework (Spring, Kafka, Flink, Fiber, Rust, ACES)...',
      modalPlaceholder: 'Type any discipline, framework, concept, keyword, or analogy for instant feedback...',
      clear: 'Clear',
      closeEsc: 'ESC',
      scopeAll: 'All',
      scopeTaxonomy: 'Hierarchy',
      scopeCards: 'Concepts',
      allDifficulty: 'All Levels',
      statsMatches: (count, ms) => `${count} matches · ${ms} ms`,
      sectionTaxonomy: 'Knowledge Layers & Stacks',
      sectionCards: 'Fine-Grained Concept Cards',
      matchTitle: 'Title',
      matchPinyin: 'Phonetic',
      matchTaxonomy: 'Path',
      matchTag: 'Tag',
      matchAnalogy: 'Analogy',
      matchBody: 'Definition',
      matchFuzzy: 'Fuzzy',
      emptyState: (query) => `No direct matches found for "${query}"`,
      emptySubHint: 'Try framework names, shorter keywords, or explore the recursive directory',
      recentTitle: 'Recent Searches',
      clearRecent: 'Clear history',
      hotTitle: 'Fine-Grained Quick Examples',
      disciplinesQuickTitle: 'Dive by Top-Level Discipline',
      previewOpenCard: 'Open Reading Theater',
      previewGoLayer: 'Locate Constellation',
      previewFlyStarSea: 'Fly to Star Cluster',
      previewOpenCardWall: 'Open Card Wall',
      previewCardsInLayer: (n) => `${n} animated concept cards in subtree`,
      previewSelectHint: 'Use arrow keys or hover any result on the left for live motion preview and full path',
      footerKeys: 'Up/Down Navigate · Enter Open · Esc Clear',
      footerCapabilities: 'Full-depth recursive path search · Live 3D star highlight · Fuzzy typo tolerance',
      hotQueries: ['Spring Boot', 'Flink', 'Kafka', 'React Fiber', 'Rust', 'KV Cache', 'ACES', 'PID'],
    },
    domain: {
      backToStarNetwork: 'Star Sea Network',
      masteredRatio: 'Mastered',
      collapseTree: 'Hide Tree',
      expandTree: 'Show Tree',
      allInBranch: 'All Concepts in Branch',
      taxonomyTreeAria: 'Arbitrary-depth recursive discipline tree',
      taxonomyTreeTitle: 'Recursive Taxonomy Tree',
      childBranchesTitle: 'Child Sub-Clusters',
      branchSummary: (children, cards) =>
        children > 0 ? `${children} child layers · ${cards} concepts` : `${cards} concepts`,
      allDifficulty: 'All Levels',
      allStatus: 'All Status',
      statusMastered: 'Mastered',
      statusUnmastered: 'Unmastered',
      emptyFilter: 'No concept cards match the current filters.',
      clearFilters: 'Reset Filters',
      importPack: 'Import Knowledge Pack',
      pendingTitle: 'No cards installed in this branch yet',
      pendingDesc: 'The recursive taxonomy is ready. Import a compatible knowledge pack to populate it.',
      cardsUnit: 'concepts',
    },
    difficulty: {
      beginner: 'Beginner',
      intermediate: 'Intermediate',
      advanced: 'Advanced',
    },
    mastery: {
      none: 'Unstudied',
      familiar: 'Familiar',
      mastered: 'Mastered',
    },
    theater: {
      back: 'Back',
      prevCard: 'Previous',
      nextCard: 'Next',
      prevTitle: (title) => `Previous: ${title}`,
      nextTitle: (title) => `Next: ${title}`,
      firstCard: 'First card in group',
      lastCard: 'Last card in group',
      sectionIntuition: 'One-Line Intuition',
      sectionDefinition: 'Core Definition',
      namingOrigin: 'Etymology & Naming',
      sectionAnalogy: 'Cross-Domain Analogy',
      sectionMechanism: 'Step-by-Step Mechanism',
      mechanismHint: 'Click any step to jump to its animation phase',
      sectionApplications: 'Real-World Applications',
      sectionPitfalls: 'Common Pitfalls',
      masteryLabel: 'Mastery Status',
      favoriteActive: 'Bookmarked',
      favoriteInactive: 'Bookmark Concept',
      sectionRelated: (n) => `Connected Concepts (${n})`,
      sectionReferences: 'Authoritative References',
      manualCheck: 'Verify Manually',
      sectionNotes: 'Personal Notes',
      autoSave: 'Auto-saved',
      notesPlaceholder: 'Write your takeaways, analogies, or follow-up questions...',
    },
    player: {
      timelineAria: 'Animation timeline',
      play: 'Play',
      pause: 'Pause',
      playAria: 'Play animation',
      pauseAria: 'Pause animation',
      exportGif: 'Export GIF',
      cancelExport: 'Cancel Export',
      cancelExportAria: 'Cancel GIF export',
      exportCancelled: 'Export cancelled',
      exportDone: (kb) => `Exported GIF (${kb} KB)`,
      exportFailed: 'Export failed',
      gifFilterName: 'GIF Animation',
      gifFilenamePrefix: 'CogniAtlas',
      flashcardBlindZh: '视觉盲测 · 观察动态原理',
      flashcardBlindEn: 'VISUAL RECALL · OBSERVE THE MECHANISM',
    },
    atlas: {
      kicker: 'Personal Knowledge Library',
      title: 'Bookmarks, Notes & Library Settings',
      statMastered: 'Bookmarks',
      statFamiliar: 'Familiar',
      statDue: 'Due Today',
      radarTitle: '10-Discipline Cognitive Radar',
      radarSummary: (disciplines, cards) => `${disciplines} disciplines · ${cards} concepts`,
      radarAria: '10-discipline cognitive mastery radar chart',
      flashcardTitle: 'Spaced-Repetition Visual Flashcards',
      flashcardDesc: 'Watch the live motion diagram, recall the concept name mentally, then flip to self-rate',
      nextFlashcard: 'Skip',
      flashcardDomainLabel: (domainName) => `Path: ${domainName} · Watch the core mechanism`,
      flipCard: 'Reveal Answer',
      openDetail: 'Open Detail',
      rateForgot: 'Forgot (1 day)',
      rateFuzzy: 'Fuzzy (shorter)',
      rateRemembered: 'Remembered (extend)',
      presetTitle: 'Background Starting Preset',
      presetDesc: 'Pick your profession to pre-mark familiar stacks and focus on cross-domain blind spots.',
      presetApplied: (label, count) => `Applied "${label}" preset (${count} cards marked familiar)`,
      presetCleared: 'Cleared starting preset and reverted preset marks',
      presets: {
        backend: 'Backend Engineer',
        frontend: 'Frontend Engineer',
        designer: 'Designer',
        none: 'No Preset',
      },
      packsTitle: 'Knowledge Packs',
      packsSummary: (official, ext) => `${official} Official · ${ext} Imported`,
      importPack: 'Import Pack',
      exportSample: 'Export Sample',
      exportSampleDone: (name) => `Exported sample pack: ${name}`,
      packsDefaultNote: (packs, cards) =>
        `All ${packs} official knowledge packs (${cards} bilingual animated cards) are active. Import custom packs anytime.`,
      packCardsStatus: (count, enabled) => `${count} cards · ${enabled ? 'Enabled' : 'Disabled'}`,
      enablePack: 'Enable',
      disablePack: 'Disable',
      removePack: 'Remove pack',
      dataGraphicsTitle: 'Backup & Graphics Settings',
      backupData: 'Backup Data',
      restoreData: 'Restore Backup',
      backupDone: 'Personal learning data backed up',
      restoreInvalid: 'Invalid backup file format',
      restoreDone: 'Restored all progress and notes from backup',
      restoreFailed: 'Failed to parse backup file',
      qualityLabel: 'WebGL Fluid & 3D Quality',
      qualityCurrent: (tier) => `Active: ${tier}`,
      qualityOptions: {
        auto: 'Auto',
        high: 'High',
        balanced: 'Balanced',
        low: 'Eco',
      },
      qualityTiers: {
        high: 'High',
        balanced: 'Balanced',
        low: 'Eco',
      },
      reducedMotionLabel: 'Reduced Motion (disables camera flights, pauses animations by default)',
      reducedMotionFollow: 'System',
      reducedMotionOn: 'On',
      reducedMotionOff: 'Off',
    },
    importDialog: {
      title: 'Import CogniAtlas Knowledge Pack',
      invalidJson: 'Unable to parse JSON: please select a valid knowledge pack file',
      importedOk: (name, count) => `Imported knowledge pack "${name}" (${count} cards)`,
      validationFailed: (path, msg) => `Knowledge pack validation failed at ${path}: ${msg}`,
      phaseError: (id, err) => `Card ${id} motion phase error: ${err}`,
    },
  },
};

export function t(locale: Locale): TranslationDict {
  return TRANSLATIONS[locale];
}

/* ==========================================================================
   Localized Content Selectors (strictly return pure zh or pure en!)
   ========================================================================== */

export function getNodeName(node: ResolvedNode, locale: Locale): string {
  return locale === 'en' ? node.nameEn : node.nameZh;
}

export function getNodeTagline(node: ResolvedNode, locale: Locale): string {
  return locale === 'en' ? node.taglineEn : node.taglineZh;
}

export function getNodeShortLabel(node: ResolvedNode, locale: Locale): string {
  return locale === 'en' ? node.shortEn : node.shortZh;
}

export function getNodePathString(
  node: ResolvedNode,
  nodesById: Map<string, ResolvedNode>,
  locale: Locale
): string {
  return node.pathIds
    .map((id) => nodesById.get(id))
    .filter((n): n is ResolvedNode => Boolean(n))
    .map((n) => getNodeName(n, locale))
    .join(' › ');
}

export function getCardTitle(card: Card, locale: Locale): string {
  return locale === 'en' ? card.titleEn : card.titleZh;
}

export function getCardIntuition(card: Card, locale: Locale): string {
  return locale === 'en' ? (card.intuitionEn ?? card.intuition) : card.intuition;
}

export function getCardDefinition(card: Card, locale: Locale): string {
  return locale === 'en' ? (card.definitionEn ?? card.definition) : card.definition;
}

export function getCardNaming(card: Card, locale: Locale): string | undefined {
  return locale === 'en' ? (card.namingEn ?? card.naming) : card.naming;
}

export function getCardAnalogy(card: Card, locale: Locale): { audience: string; content: string } {
  return locale === 'en' && card.analogyEn ? card.analogyEn : card.analogy;
}

export function getCardSteps(card: Card, locale: Locale): Card['steps'] {
  return locale === 'en' && card.stepsEn ? card.stepsEn : card.steps;
}

export function getCardUseCases(card: Card, locale: Locale): string[] {
  return locale === 'en' && card.useCasesEn ? card.useCasesEn : card.useCases;
}

export function getCardPitfalls(card: Card, locale: Locale): string[] {
  return locale === 'en' && card.pitfallsEn ? card.pitfallsEn : card.pitfalls;
}

export function getCardTags(card: Card, locale: Locale): string[] {
  return locale === 'en' && card.tagsEn ? card.tagsEn : card.tags;
}

export function getPackName(pack: KPack, locale: Locale): string {
  return locale === 'en' ? (pack.nameEn ?? pack.name) : pack.name;
}
