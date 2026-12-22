// SGAC — Simplified Chinese edition of the REAL-site steps (forms/sgac-live-steps.js + the outro of forms/sgac.js).
// One entry per step of `stepsLive`, same order. Fields left out are taken from `en`.
const brand = '▶ 跟着做就搞定 · 入境卡与签证';

module.exports = {
  strings: { easyPill: '👀 照着屏幕做就行', mistakeTitle: '⚠ 最容易填错', pause: '⏸ 先填到这里', pauseSub: '填完再继续播放' },
  country: '新加坡',
  title: '新加坡入境卡 (SG Arrival Card)',
  shortTitle: '新加坡入境卡',
  videoTitle: '新加坡入境卡 SG Arrival Card 填写教程 {year} | 5分钟跟着填',
  stepsLive: [
    { id: 'intro', hook: '新加坡入境卡，照着这个画面填，五分钟就搞定。官方网站完全免费。',
      speech: '要去新加坡吗？抵达前三天内，要在网上提交入境卡，叫 SG Arrival Card。免费，五分钟就能填完。今天用的是新加坡移民局的真实网站。你照着输入就行，容易填错的地方我会停下来提醒。',
      title: '新加坡入境卡,\n**真实网站一步一步填**', subtitle: '新加坡移民与关卡局（ICA）官方网站，一直演示到提交按钮前。',
      meta: [{ k: '用时', v: '5分钟' }, { k: '费用', v: '免费' }, { k: '提交', v: '抵达前3天内' }, { k: '画面', v: '真实网站' }], stamp: '跟着\n做就\n搞定',
      rightText: '准备：护照 · 机票 · 酒店名称\n要收费的网站都是假的', brand },

    // ---------- page 1: traveller details ----------
    { label: '抵达日期', speech: { tip: '最上面是抵达日期。只会出现今天、明天、后天这三个日期。选你在新加坡落地的那一天。', mistake: '能选的日期只有三天。如果列表里没有你的抵达日期，说明还不到提交的时候。红眼航班要选抵达日期。' },
      tip: '在新加坡**落地的日期**', mistake: '只显示**未来3天**的日期。', bad: '出发日期', good: '当地抵达日期' },
    { label: '姓名', speech: { tip: '姓名。框里写着 given name followed by surname，也就是名在前，姓在后。', mistake: '这里很多人会填错，特别是刚填过马来西亚入境卡的人，那边是姓在前。新加坡正好相反：名，空格，姓。' },
      tip: '**名在前，姓在后** (Given name → Surname)', mistake: '和马来西亚 MDAC 的顺序**相反**。' },
    { label: '护照号码', speech: { tip: '护照号码，不要空格。数字零和字母 O 很像，一个一个确认。' }, tip: '**不要空格**，注意 0 和 O' },
    { label: '护照有效期', speech: { tip: '护照到期日，分成日、月、年三个框来填。', mistake: '很多人填成了签发日期。要填的是 date of expiry，到期日。从入境那天算起，至少要还有六个月。' },
      tip: '**日 / 月 / 年** 三个框', mistake: '填**到期日**，不是签发日。至少还要有6个月。' },
    { label: '性别', speech: { tip: '性别按护照上写的选。' }, tip: '按护照上写的选' },
    { label: '出生日期', speech: { tip: '出生日期，也是日、月、年的顺序。日在前。' }, tip: '**日 / 月 / 年** 顺序' },
    { label: '国籍', speech: { tip: '国籍。输入国家名，再从列表里选。', mistake: '一定要从列表里点选，只打字不算。示例里是韩国护照，列表第一行是朝鲜，要选第二行 KOREAN, SOUTH。' },
      tip: '输入后**从列表里选**', mistake: '示例（韩国护照）：列表第一行是朝鲜，要选第二行。' },
    { label: '出生国家', speech: { tip: '出生的国家。同样输入后从列表里选。' }, tip: '你的**出生国家**' },
    { label: '居住地', speech: { tip: '你在本国的居住地。输入城市名，会显示国家和城市。', mistake: '这里填的是你实际居住的地方，不一定和国籍一样。比如中国护照但住在马来西亚，就选马来西亚的城市。' },
      tip: '搜索你住的**城市**', mistake: '填**实际居住地**，不是国籍。', bad: '直接填国籍', good: '实际居住的城市' },
    { label: '电子邮箱', speech: { tip: '电子邮箱。确认邮件会发到这里，请用在机场能打开的邮箱。' }, tip: '用**在机场能打开的邮箱**' },
    { label: '国家代码', speech: { tip: '手机的国家代码。中国是八十六，示例里是韩国的八十二。' }, tip: '中国 **86**（示例是韩国 82）' },
    { label: '手机号码', speech: { tip: '号码前面如果有零，要去掉。', mistake: '国家代码已经单独选了，所以号码开头的零不要再输。' },
      tip: '去掉开头的 **0**', mistake: '国家代码已单独选择，去掉开头的 0。' },
    { label: '最后出发城市', speech: { tip: '登上飞往新加坡那班飞机的城市。', mistake: '如果转机，就是转机的城市。比如在吉隆坡转机，就选吉隆坡，不是你出发的城市。' },
      tip: '登上飞往新加坡航班的**城市**', mistake: '转机的话是**转机城市**。', bad: '出发城市（转机时）', good: '最后登机的城市' },
    { label: '旅行目的', speech: { tip: '旅行目的。旅游就选 HOLIDAY。' }, tip: '旅游选 **HOLIDAY**' },
    { label: '离开日期', speech: { tip: '离开新加坡的日期，也是日、月、年。' }, tip: '**离开**新加坡的日期' },
    { label: '下一个城市', speech: { tip: '离开新加坡以后去的城市。如果是回家，勾选 same as last city，就会自动填好。', mistake: '如果从新加坡继续去马来西亚或其他国家，就不要勾，直接选那个城市。' },
      tip: '回家就勾选 **Same as Last City**', mistake: '去别的国家就直接选那个城市。' },
    { label: '其他姓名的护照', speech: { tip: '有没有用不同姓名的护照入境过新加坡。大多数人选 NO。' }, tip: '大多数选 **NO**' },
    { label: '健康申报 ①', speech: { tip: '现在有没有发烧、咳嗽这类症状。请如实选择。' }, tip: '现在的症状，**如实填写**' },
    { label: '健康申报 ②', speech: { tip: '刚才回答完，又多出了一个问题，对吧？问的是过去六天有没有去过非洲或南美的黄热病风险国家。', mistake: '这个问题要回答了上一题才会出现，所以很多人会漏掉。不选的话就进不了下一页。去过非洲或南美就如实选是。' },
      tip: '回答后**新出现的问题**', mistake: '漏掉了就**进不了下一页**。' },
    { label: '下一步', speech: { tip: '第一页填完了。按 Next 进入行程信息。' }, tip: '**Next** → 行程信息' },

    // ---------- page 2: visit details ----------
    { label: '交通方式', speech: { tip: '坐飞机选 AIR。选了以后会出现更多问题。' }, tip: '坐飞机选 **AIR**' },
    { label: '运输方式', speech: { tip: '普通航空公司就选 commercial flight。' }, tip: '**COMMERCIAL FLIGHT**' },
    { label: '航空公司', speech: { tip: '选航空公司。输入航班号前面的两个字母，比如 SQ，就会出现新加坡航空。' }, tip: '用航班号前两个字母**选航空公司**' },
    { label: '航班数字', speech: { tip: '航班号只输数字，六零七。前面的 SQ，选了航空公司以后会自动加上。', mistake: '不知道 SQ 会自动加上，又把字母打进去，就会报错说只能输数字。只输数字就行。' },
      tip: '**只输数字**（SQ 会自动加上）', mistake: 'SQ 会自动加上，再打一次会**报错**。', bad: '输入 SQ607', good: '只输入 607' },
    { label: '住宿类型', speech: { tip: '住宿类型。住酒店就选 HOTEL。' }, tip: '酒店选 **HOTEL**' },
    { label: '酒店名称', speech: { tip: '搜索酒店名称，从列表里选。不用填地址和邮编。', mistake: '用预订单上的英文酒店名来搜。如果没出现，少打几个词再试试。' },
      tip: '搜索名称 → **从列表里选**', mistake: '搜不到就**少打几个词**再试。' },
    { label: '下一步', speech: { tip: '按 Next，就到最后的确认页面了。' }, tip: '**Next** → 确认' },

    // ---------- page 3: review ----------
    { label: '确认并提交', speech: { tip: '这是最后的确认页面。再看一遍姓名顺序、护照号码和日期，要改的话按 edit。然后勾选下面的声明，按 submit 就完成了。今天是示范，就停在这里。', mistake: '同行的每一个人都要有入境卡。同一行程的旅客，最多十个人可以一起提交。提交后会收到确认邮件，存在手机里。' },
      tip: '按 **Edit** 修改 → 勾选声明 → **Submit**', mistake: '同行的人**每人都要**。同一行程**最多10人**可一起提交。' },

    // ---------- outro (forms/sgac.js) ----------
    { id: 'outro', speech: '完成了。确认邮件请存在手机里。下一集是马来西亚入境卡 MDAC。觉得有用就订阅吧，有问题请在评论里问我。',
      title: '完成。**只剩这些**', subtitle: '把确认邮件存在手机里。',
      meta: [{ k: '说明第1行', v: '官方网站' }, { k: '说明第2行', v: 'eSIM' }, { k: '说明第3行', v: '机场交通' }], stamp: '提交\n完成',
      rightTitle: '下一集', next: ['🇲🇾 马来西亚入境卡 MDAC', '📱 新加坡 eSIM 5分钟开通', '🔔 表格更新时提醒你'], brand },
  ],
};
