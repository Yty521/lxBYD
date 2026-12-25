// https://github.com/Binaryify/NeteaseCloudMusicApi/blob/master/util/crypto.js
import { btoa } from '@/utils/btoa'
import { aesEncryptSync, aesDecryptSync, rsaEncryptSync, AES_MODE, RSA_PADDING } from '@/utils/nativeModules/crypto'
import { toMD5 } from '../../utils'
import { sd } from '@/utils/secret'

const iv = btoa(sd('B1dhAEhpCUJ8RQRbYg9Hcw=='))
const presetKey = btoa(sd('ByU+eC03Dyc1Bww6alICLw=='))
const publicKey = sd('Gkt8H1UYfDEFPhQ9B3o7AnBOH3MqZRpLfB9yF3AxKj11XRV7JDp0PR1UQAxmIxNzKQ94N3g3eiwWezUiYiUWUSIMUBIAXEoQY0V4KndfanYgEkMvAVJKcF48YgU6D0suYxF/Fz9+FT8EDThwIDsBFQlDMDtMBwcnRQkmdBwNASUxTjx8By5gaywCAQx+HGcKEHo4CksiJ0ASI1swaVlMOXswB0lHAwNgMnIcKhBXNTwBNCMFEQxjOyAUVxc6e0cBfQkATFgbfz4FBDsYcQMUQ1FUAVw1emYPYAIcJlQHBWUCbXY0CzxWLjtzQ35EJxB3Igl1bHwfVXcUMwI0FD0HejsCcE4fcyplGkt8Hw==')
const eapiKey = btoa(sd('Ul5jURM/Vx50FF0OOl0Zcw=='))

// eapi 签名模板片段与内部魔数（运行时解码，避免静态明文）
const EAPI_MAGIC = sd('BFAyVkxtABR6EgE=')
const DIGEST_NOBODY = sd('WQkzXRwj')
const DIGEST_USE = sd('QhU0')
const DIGEST_TAIL = sd('WgJkVBcoXBgvAk0dJg==')


const aesEncrypt = (b64, mode, key, iv) => {
  // console.log(b64, mode, key, iv)
  // const cipher = createCipheriv(mode, key, iv)
  // return Buffer.concat([cipher.update(buffer), cipher.final()])
  return aesEncryptSync(b64, key, iv, mode)
}

const aesDecrypt = (b64, mode, key, iv) => {
  // let decipher = createDecipheriv(mode, key, iv)
  // return Buffer.concat([decipher.update(b64), decipher.final()])
  return aesDecryptSync(b64, key, iv, mode)
}

const rsaEncrypt = (buffer, key) => {
  buffer = Buffer.concat([Buffer.alloc(128 - buffer.length), buffer])
  return Buffer.from(rsaEncryptSync(buffer.toString('base64'), key, RSA_PADDING.NoPadding), 'base64')
}

export const weapi = object => {
  const text = JSON.stringify(object)
  const secretKey = String(Math.random()).substring(2, 18)
  return {
    params: aesEncrypt(btoa(aesEncrypt(Buffer.from(text).toString('base64'), AES_MODE.CBC_128_PKCS7Padding, presetKey, iv)), AES_MODE.CBC_128_PKCS7Padding, btoa(secretKey), iv),
    encSecKey: rsaEncrypt(Buffer.from(secretKey).reverse(), publicKey).toString('hex'),
  }
}


export const eapi = (url, object) => {
  const text = typeof object === 'object' ? JSON.stringify(object) : object
  const message = `${DIGEST_NOBODY}${url}${DIGEST_USE}${text}${DIGEST_TAIL}`
  const digest = toMD5(message)
  const data = `${url}-${EAPI_MAGIC}-${text}-${EAPI_MAGIC}-${digest}`
  return {
    params: Buffer.from(aesEncrypt(Buffer.from(data).toString('base64'), AES_MODE.ECB_128_NoPadding, eapiKey, ''), 'base64').toString('hex').toUpperCase(),
  }
}
