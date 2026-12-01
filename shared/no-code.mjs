// 本站的大肥鱼只会聊天，不会写代码。
// 这不是“提示词建议”，而是客户端发请求前的硬拦截：
// 一旦识别为明确的编程求助，就不把请求发给模型，直接由角色拒绝。
// 这样即使模型本身会写代码，也拿不到这次机会。

const CODE_ACTION = /(写|生成|实现|改|修改|修复|调试|解释|看看|看下|优化|重构|补全|报错|运行|跑不起来|怎么做|怎么写|怎么改|帮我做|帮我写)/i;
const CODE_NOUN = /(代码|程序|脚本|函数|方法|类|算法|接口|爬虫|正则|数据库|前端|后端|网页|网站|报错|编译|异常|bug|SQL|Python|JavaScript|TypeScript|Java|C\+\+|C#|Golang|Go\b|Rust|HTML|CSS|React|Vue|Node|API)/i;
const CODE_SMELL = /```|<\?php|#include\s*<|^\s*(def|class|function|const|let|var|import|from|SELECT|INSERT|UPDATE|DELETE|CREATE)\b/m;
const ASK_ABILITY = /(会|能|懂|学过|擅长).{0,6}(编程|写代码|开发|代码)/;

export const NO_CODE_REPLIES = [
  '唔……代码这种东西，本鱼的鳍敲不了键盘。||你去找真正的程序员吧，我陪你骂它两句可以。',
  '主人，你是不是把我当 IDE 了？||不会。真的不会。||但我可以听你吐槽这个 bug。',
  '别别别，本鱼一看见花括号就头晕。||你先自己写，写完我可以陪你散步。',
  '代码不在我的海域里啦。||我只能陪你聊，不能替你写。',
];

// 只拦“明确的编程求助”，不拦“今天写代码好累”这种闲聊。
export function isCodingRequest(text) {
  const t = String(text ?? '').trim();
  if (!t) return false;
  if (t.length > 24000) return false;
  if (CODE_SMELL.test(t)) return true;
  if (ASK_ABILITY.test(t)) return true;
  if (/(报错|编译|栈|异常|debug|bug)/i.test(t) && /(代码|程序|函数|脚本|错误)/i.test(t)) {
    return true;
  }
  if (/(代码|程序|脚本|函数|算法|接口|网页|网站|SQL|Python|JavaScript|TypeScript|Java|C\+\+|C#|Rust|React|Vue)/i.test(t)
    && /(什么意思|怎么用|为什么|哪里错|错在|不工作|没反应)/i.test(t)) {
    return true;
  }
  return CODE_ACTION.test(t) && CODE_NOUN.test(t);
}

export function noCodeReply(seed = '') {
  let h = 0;
  for (const ch of String(seed)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return NO_CODE_REPLIES[h % NO_CODE_REPLIES.length];
}

// 兜底：如果模型还是吐了围栏代码，整段替换成拒绝，不把代码显示给用户。
export function stripCodeBlocks(text) {
  const s = String(text ?? '');
  if (!/```/.test(s)) return { text: s, stripped: false };
  const cleaned = s.replace(/```[\s\S]*?```/g, '').replace(/\n{3,}/g, '\n\n').trim();
  return { text: cleaned || '唔……这个本鱼真的写不了。', stripped: true };
}
