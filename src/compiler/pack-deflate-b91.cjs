// 共享 L1 Deflate + Safe-Base91 无损编解码器与纯 JS 查表同步 Inflate 运行时生成工具
'use strict';

const vm = require('vm');
const zlib = require('zlib');
const { packTextJsExpr } = require('./js-serializer.cjs');
const { minifySingleSource } = require('./js-string-pool.cjs');

// 91 字符安全 ASCII（32..126 剔除 " < > \），用于将纯数据 deflateRaw 字节流无损嵌入 JS 字符串
const SAFE_B91_CHARS = (() => {
  const out = [];
  for (let c = 32; c <= 126; c++) {
    if (c !== 34 && c !== 60 && c !== 62 && c !== 92) out.push(String.fromCharCode(c));
  }
  return Object.freeze(out);
})();

function encodeSafeBase91(buf) {
  const bytes = typeof buf === 'string' ? Buffer.from(buf, 'utf8') : buf;
  if (!bytes || typeof bytes.length !== 'number') {
    throw new TypeError('encodeSafeBase91 requires a Buffer, Uint8Array, or string');
  }
  let b = 0;
  let n = 0;
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    b |= bytes[i] << n;
    n += 8;
    if (n > 13) {
      let v = b & 8191;
      if (v > 88) {
        b >>= 13;
        n -= 13;
      } else {
        v = b & 16383;
        b >>= 14;
        n -= 14;
      }
      out += SAFE_B91_CHARS[v % 91] + SAFE_B91_CHARS[(v / 91) | 0];
    }
  }
  if (n) {
    out += SAFE_B91_CHARS[b % 91];
    if (n > 7 || b > 90) out += SAFE_B91_CHARS[(b / 91) | 0];
  }
  return out;
}

// 零依赖纯 JS 查表同步 RFC 1951 Inflate + Safe-Base91 解码器
// 0 eval / 0 new Function / 0 atob / 0 fromCharCode；严格校验输入字符、q === u 精确输出长度、保留符号 286-287/30-31、越界回溯与严格 UTF-8
const PACK_DEFLATE_B91_DEC = minifySingleSource(
  `(s,u)=>{let U=Uint8Array,I=Int32Array,E=()=>{throw new Error('b91')},d=[],O,v=-1,b=0,n=0,i=0,p=0,P=0,L=0,f=0,t,e,q,h,k,j;if(typeof s!='string'||typeof u!='number'||(u|0)!==u||u<0)E();O=new U(u);for(;i<s.length;i++){let x=s.charCodeAt(i),c=x-32-(x>34)-(x>60)-(x>62)-(x>92);if(x<32||x>126||x==34||x==60||x==62||x==92)E();if(v<0)v=c;else{v+=c*91;b|=v<<n;n+=(v&8191)>88?13:14;do{d.push(b&255);b>>=8;n-=8}while(n>7);v=-1}}if(v>=0)d.push((b|v<<n)&255);let g=w=>{while(L<w){if(p>=d.length)E();P|=d[p++]<<L;L+=8}let y=P&((1<<w)-1);P>>>=w;L-=w;return y},H=a=>{let M=0,z=1,c=0,W=1,C=new I(16),S=new I(16);for(j=0;j<a.length;j++){let l=a[j];if(l>15)E();if(l>M)M=l;C[l]++}if(!M)return new I(1);C[0]=0;for(;z<=M;z++){W=(W<<1)-C[z];if(W<0)E();S[z]=c=(c+C[z-1])<<1}let N=1<<M,T=new I(N);for(j=0;j<a.length;j++){let l=a[j];if(l){let x=S[l]++,y=0,m=0;for(;m<l;m++){y=(y<<1)|(x&1);x>>>=1}let r=(j<<4)|l,o=1<<l;for(m=y;m<N;m+=o)T[m]=r}}return T},D=T=>{while(L<15&&p<d.length){P|=d[p++]<<L;L+=8}let y=T[P&(T.length-1)],l=y&15;if(!l||l>L)E();P>>>=l;L-=l;return y>>>4},Z=new U(288);for(i=0;i<288;i++)Z[i]=i<144?8:i<256?9:i<280?7:8;let A=H(Z),B=H(new U(32).fill(5)),K=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];for(q=0;!f;){f=g(1);t=g(2);if(t==3)E();if(!t){L&=~7;p-=L>>3;P=L=0;if(p+4>d.length)E();e=d[p]|(d[p+1]<<8);if((e^(d[p+2]|(d[p+3]<<8)))!=65535)E();p+=4;if(p+e>d.length||q+e>u)E();while(e--)O[q++]=d[p++]}else{if(t==1){h=A;k=B}else{let a=g(5)+257,z=g(5)+1,c=g(4)+4,o=new U(19),y=new U(a+z);if(a>286||z>30)E();for(i=0;i<c;i++)o[K[i]]=g(3);let C=H(o);for(i=0;i<a+z;){let x=D(C);if(x<16)y[i++]=x;else{if(x==16&&!i)E();let r=x==16?g(2)+3:x==17?g(3)+3:g(7)+11,w=x==16?y[i-1]:0;if(i+r>a+z)E();for(j=0;j<r;j++)y[i++]=w}}if(!y[256])E();h=H(y.subarray(0,a));k=H(y.subarray(a))}for(;;){let s=D(h);if(s<256){if(q>=u)E();O[q++]=s}else if(s==256)break;else{if(s>285)E();let a=s>264&&s<285?(s-261)>>2:0,l=s<265?s-254:s==285?258:((((s-261)&3)|4)<<a)+3+g(a),w=D(k);if(w>29)E();let r=w>3?(w>>1)-1:0,m=w<4?w+1:(((w&1)|2)<<r)+1+g(r);if(!m||m>q||q+l>u)E();while(l--)O[q]=O[q-m],q++}}}}if(q!==u)E();if(!u)return'';try{if(typeof TextDecoder=='function')return new TextDecoder('utf-8',{fatal:!0,ignoreBOM:!0}).decode(O);let R='';for(i=0;i<u;i++)R+='%'+(O[i]<16?'0':'')+O[i].toString(16);return decodeURIComponent(R)}catch{E()}}`,
  { allowMemberProps: false }
);

function packDeflateBase91Expr(text, opts = {}) {
  const options = typeof opts === 'number' ? { lzThreshold: opts } : (opts && typeof opts === 'object' ? opts : {});
  const lzThreshold = Number.isInteger(options.lzThreshold) ? options.lzThreshold : 760;
  const minSavingsBytes = Number.isInteger(options.minSavingsBytes) ? options.minSavingsBytes : 0;
  const timeoutMs = Number.isInteger(options.vmTimeoutMs) ? options.vmTimeoutMs : 5000;
  const raw = Buffer.from(text, 'utf8');
  const skipLzCompare = Boolean(options.forceB91) || raw.length > 32768;
  const lzExpr = skipLzCompare ? null : (typeof options.lzExpr === 'string' ? options.lzExpr : packTextJsExpr(text, lzThreshold));

  try {
    const def = zlib.deflateRawSync(raw, { level: 9 });
    const b91 = encodeSafeBase91(def);
    let callee = `(${PACK_DEFLATE_B91_DEC})`;
    if (options.assumeSharedGlobal === true) {
      callee = '__agB91';
    } else if (options.sharedGlobal === true) {
      callee = `(globalThis.__agB91||(${PACK_DEFLATE_B91_DEC}))`;
    } else if (typeof options.callee === 'string' && options.callee) {
      callee = options.callee;
    }
    const expr = `${callee}("${b91}",${raw.length})`;
    if (lzExpr === null || Buffer.byteLength(expr, 'utf8') + minSavingsBytes < Buffer.byteLength(lzExpr, 'utf8')) {
      if (options.verify !== false) {
        const verifyExpr = `(${PACK_DEFLATE_B91_DEC})("${b91}",${raw.length})`;
        const sandbox = { TextDecoder };
        const check = vm.runInNewContext(verifyExpr, sandbox, { timeout: timeoutMs });
        if (check !== text) {
          return lzExpr !== null ? lzExpr : packTextJsExpr(text, lzThreshold);
        }
      }
      return expr;
    }
  } catch {}

  return lzExpr !== null ? lzExpr : packTextJsExpr(text, lzThreshold);
}

module.exports = {
  SAFE_B91_CHARS,
  encodeSafeBase91,
  PACK_DEFLATE_B91_DEC,
  packDeflateBase91Expr,
};
