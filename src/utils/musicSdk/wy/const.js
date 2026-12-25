// 网易云接口域名常量：运行时解码，避免静态 bundle 中明文暴露数据源归属。
// 编码算法与 src/utils/secret.js 一致（UTF8 循环 XOR 密钥后 base64）。
import { sd } from '@/utils/secret'

// https://music.163.com
export const WY_BASE = sd('XxIlQgtgFlkhBUcEMRZGfQBAN1ke')
// http://interface.music.163.com
export const WY_EAPI_BATCH = sd('XxIlQkJ1Fh8iBFEfNFkULh0DIUUaKxlXZwFWOVYb')
// https://interface3.music.163.com
export const WY_INTERFACE3 = sd('XxIlQgtgFlklHkAIIF4WKFZdelsGO14FfwNOaRcVIx0=')
