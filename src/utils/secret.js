// 构建期编码常量的运行时解码（与工程根目录 secret_codec.mjs 算法一致：
// UTF8 字节循环 XOR 密钥后 base64）。仅用于隐藏静态明文敏感常量。
const K1 = '7fQ2xZ9vLp4'
const K2 = 'mR8wK3nT6sH'
const KEY = K1 + K2

const xor = (bytes) => bytes.map((b, i) => b ^ KEY.charCodeAt(i % KEY.length))

/** 解码构建期编码的字符串常量 */
export const sd = (enc) => {
  const bytes = xor([...Buffer.from(enc, 'base64')])
  return Buffer.from(bytes).toString('utf8')
}
