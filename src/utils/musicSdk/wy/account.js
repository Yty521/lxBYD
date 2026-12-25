// 网易云账号：cookie 持久化、账号信息与用户歌单
// 登录走手动 Cookie 校验；歌单详情走 eapi，其余接口沿用 weapi
import { httpFetch } from '../../request'
import { weapi } from './utils/crypto'
import { getData, saveData, removeData } from '@/plugins/storage'
import { storageDataPrefix } from '@/config/constant'
import { btoa } from '@/utils/btoa'
import { aesEncryptSync } from '@/utils/nativeModules/crypto'
import { toMD5 } from '@/utils/tools'
import { sd } from '@/utils/secret'

const STORAGE_KEY = storageDataPrefix.wyAccount
const BASE = sd('XxIlQgtgFlkhBUcEMRZGfQBAN1ke')
const EAPI_DOMAIN = sd('XxIlQgtgFlklHkAIIF4WKFYeNxgePUQPMhxJbApYLx9Z')
// 官方 eapi 的 UA 走手机端标识；PC 桌面 UA 容易被风控
const UA_PC = sd('eQMlVxkpXDs5A10OcgFZex1XZBlGeARecRoRClEZIhUPTTt3JGsCWHoESGhNDg5xNnM=')

let cache = null // { cookie: string, profile: { userId, nickname, avatar } }

// 生成一次固定的设备 ID（官方为 52 位大写 hex），eapi 请求头复用
const deviceId = Array.from({ length: 52 }, () => '0123456789ABCDEF'.charAt(Math.floor(Math.random() * 16))).join('')
// RN 网络层通常读不到 Set-Cookie，NMTID 在本地生成一份并全程复用
const nmtid = '00O' + Array.from({ length: 19 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join('')

const extractCookieValue = (cookieStr, key) => {
  if (!cookieStr) return ''
  for (const seg of String(cookieStr).split(';')) {
    const i = seg.indexOf('=')
    if (i > 0 && seg.slice(0, i).trim() === key) return decodeURIComponent(seg.slice(i + 1).trim())
  }
  return ''
}

const readCache = async() => {
  if (cache) return cache
  const saved = await getData(STORAGE_KEY)
  if (saved) cache = saved
  return cache
}

const saveCache = async(value) => {
  cache = value
  if (value) await saveData(STORAGE_KEY, value)
  else await removeData(STORAGE_KEY)
}

const buildHeaders = (cookie) => ({
  'User-Agent': UA_PC,
  origin: BASE,
  Referer: BASE,
  'X-Requested-With': 'XMLHttpRequest',
  ...(cookie ? { Cookie: cookie } : {}),
})

const weapiPost = (url, data, cookie) => httpFetch(url, {
  method: 'post',
  headers: buildHeaders(cookie),
  // 写接口（加入/收藏歌单等）需要在 body 带上与 Cookie 一致的 __csrf，否则服务端判未授权
  form: weapi({ __csrf: extractCookieValue(cookie, '__csrf'), ...data }),
})

const parseCookieObject = (cookie) => {
  const obj = {}
  if (!cookie) return obj
  for (const part of cookie.split('; ')) {
    const i = part.indexOf('=')
    if (i > 0) obj[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim())
  }
  return obj
}

// 官方 eapi 加密：AES-128-ECB + Pkcs7。原生桥接只有 ECB NoPadding，
// 这里在 JS 侧手工补 Pkcs7 填充后走 NoPadding，密文 base64 再转 hex 大写
const EAPI_KEY = sd('Ul5jURM/Vx50FF0OOl0Zcw==')
const EAPI_MAGIC = sd('BFAyVkxtABR6EgE=')
const DIGEST_NOBODY = sd('WQkzXRwj')
const DIGEST_USE = sd('QhU0')
const DIGEST_TAIL = sd('WgJkVBcoXBgvAk0dJg==')
const eapiEncrypt = (uri, object) => {
  const text = typeof object === 'object' ? JSON.stringify(object) : object
  const digest = toMD5(`${DIGEST_NOBODY}${uri}${DIGEST_USE}${text}${DIGEST_TAIL}`)
  const data = `${uri}-${EAPI_MAGIC}-${text}-${EAPI_MAGIC}-${digest}`
  const padLen = 16 - (data.length % 16)
  const padded = data + String.fromCharCode(padLen).repeat(padLen)
  // 显式指定 ECB/NoPadding：桥接默认 'AES' 会落到 Java 的 PKCS5 填充，与手工 Pkcs7 冲突
  const cipherB64 = aesEncryptSync(btoa(padded), btoa(EAPI_KEY), '', 'AES/ECB/NoPadding')
  return { params: Buffer.from(cipherB64, 'base64').toString('hex').toUpperCase() }
}

/** eapi 请求：uri 形如 /api/xxx，加密与签名按官方 eapi 规则；Cookie 头由 header 字段拼装 */
const eapiPost = (uri, data, cookie) => {
  const buildver = String(Math.floor(Date.now() / 1000))
  const cookieObj = parseCookieObject(cookie)
  // 官方 eapi body.header 仅保留下列字段，其余访客 cookie 段不进入 header
  const header = {
    osver: 'Microsoft-Windows-10-Professional-build-19045-64bit',
    deviceId,
    os: 'pc',
    appver: '3.1.17.204416',
    versioncode: '140',
    mobilename: '',
    buildver,
    resolution: '1920x1080',
    __csrf: cookieObj.__csrf ?? '',
    channel: 'netease',
    requestId: `${buildver}_${Math.floor(Math.random() * 1000).toString().padStart(4, '0')}`,
  }
  if (cookieObj.MUSIC_U) header.MUSIC_U = cookieObj.MUSIC_U
  else if (cookieObj.MUSIC_A) header.MUSIC_A = cookieObj.MUSIC_A
  header.NMTID = cookieObj.NMTID || nmtid
  const cookieHeader = Object.entries(header)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('; ')
  const body = { ...data, header, e_r: false }
  return httpFetch(`${EAPI_DOMAIN}/eapi/${uri.substr(5)}`, {
    method: 'post',
    headers: {
      'User-Agent': UA_PC,
      origin: BASE,
      Referer: BASE,
      Cookie: cookieHeader,
    },
    form: eapiEncrypt(uri, body),
  })
}

const normalizeProfile = (profile) => profile
  ? {
      userId: profile.userId,
      nickname: profile.nickname,
      avatar: profile.avatarUrl ?? profile.avatarImgUrl ?? '',
    }
  : null

const describeResp = (resp, fallback) => {
  const body = resp?.body
  if (body && typeof body === 'object') {
    if (body.code != null) return `code=${body.code}${body.message ? ` ${body.message}` : ''}`
  } else if (typeof body === 'string' && body.trim()) {
    return `HTTP ${resp?.statusCode ?? '?'} 响应非 JSON：${body.trim().slice(0, 80)}`
  }
  return fallback
}

/** 依次走 weapi account/get、eapi user/info 校验 Cookie；失败时带出真实返回码/原因 */
async function fetchProfile(cookie) {
  let weapiReason = '无响应'
  let eapiReason = '无响应'
  try {
    const resp = await weapiPost(`${BASE}/weapi/w/nuser/account/get`, {}, cookie).promise
    const body = resp.body
    if (body?.code === 200 && body.profile) return normalizeProfile(body.profile)
    weapiReason = describeResp(resp, '账号信息为空')
  } catch (err) {
    weapiReason = `请求异常：${err?.message ?? String(err)}`
  }
  try {
    const resp = await eapiPost('/api/user/info', {}, cookie).promise
    const body = resp.body
    if (body?.code === 200 && body.profile) return normalizeProfile(body.profile)
    eapiReason = describeResp(resp, '账号信息为空')
  } catch (err) {
    eapiReason = `请求异常：${err?.message ?? String(err)}`
  }
  throw new Error(`Cookie 校验未通过（weapi：${weapiReason}；eapi：${eapiReason}）`)
}

/** 启动时读取本地 cookie 并校验有效性 */
export async function initAccount() {
  const cached = await readCache()
  if (!cached?.cookie) return null
  try {
    const profile = await fetchProfile(cached.cookie)
    cache = { cookie: cached.cookie, profile }
    await saveCache(cache)
    return cache
  } catch (err) {
    console.log('wy account check failed', err?.message ?? err)
  }
  await saveCache(null)
  return null
}

export async function getAccount() {
  return readCache()
}

/** 当前登录 cookie（未登录为空串） */
export async function getCookie() {
  const account = await readCache()
  return account?.cookie ?? ''
}

/** 规整用户粘贴的整段 Cookie，仅保留登录所需字段 */
const normalizeCookieString = (input) => {
  const raw = String(input ?? '').trim().replace(/^Cookie:\s*/i, '').replace(/\s+/g, ' ')
  const map = new Map()
  for (const seg of raw.split(';')) {
    const i = seg.indexOf('=')
    if (i > 0) map.set(seg.slice(0, i).trim(), seg.slice(i + 1).trim())
  }
  const keep = ['MUSIC_U', 'MUSIC_A', '__csrf', 'NMTID', 'os', 'appver', 'channel', 'MUSIC_R_T', 'MUSIC_A_T', 'MUSIC_SNS']
  return [...map.entries()]
    .filter(([k]) => keep.includes(k))
    .map(([k, v]) => `${k}=${v}`)
    .join('; ')
}

/** 手动 Cookie 登录：校验 MUSIC_U 有效后落盘登录态 */
export async function loginWithCookie(input) {
  const cookie = normalizeCookieString(input)
  if (!extractCookieValue(cookie, 'MUSIC_U') && !extractCookieValue(cookie, 'MUSIC_A')) {
    throw new Error('未检测到 MUSIC_U，请粘贴网页版网易云登录后的完整 Cookie')
  }
  let profile
  try {
    profile = await fetchProfile(cookie)
  } catch (err) {
    await saveCache(null)
    throw err
  }
  cache = { cookie, profile }
  await saveCache(cache)
  return profile
}

export async function logout() {
  if (cache?.cookie) {
    await weapiPost(`${BASE}/weapi/logout`, {}, cache.cookie).promise.catch(() => {})
  }
  await saveCache(null)
}

/** 带登录 cookie 的 weapi 请求，返回解析后的 body */
export async function weapiAuthed(url, data) {
  const { body } = await weapiPost(url, data, cache?.cookie).promise
  return body
}

/** 带登录 cookie 的 eapi 请求，返回解析后的 body */
export async function eapiAuthed(uri, data, cookieOverride) {
  const { body } = await eapiPost(uri, data, cookieOverride ?? cache?.cookie).promise
  return body
}

/**
 * 把歌曲加入网易云歌单。
 * @param pid 网易云歌单 id
 * @param trackIds 网易云歌曲 id 列表
 * @returns 接口响应 body
 */
export async function addTracksToPlaylist(pid, trackIds) {
  if (!cache?.cookie) throw new Error('未登录')
  if (!trackIds.length) throw new Error('没有可添加的歌曲')
  // 上游官方实现：trackIds 为 JSON 序列化的字符串数组，imme 为字符串 'true'
  const payload = {
    op: 'add',
    pid: Number(pid),
    trackIds: JSON.stringify(trackIds.map(String)),
    imme: 'true',
  }
  const checkBody = (body) => {
    // 200 成功；502 曲目已在歌单内；512 部分重复，均按可接受处理
    if (body?.code === 200 || body?.code === 502 || body?.code === 512) return body
    throw new Error(body?.message || `加入歌单失败(code ${body?.code ?? 'unknown'})`)
  }
  const describe = (resp, fallback) => {
    if (resp?.body && typeof resp.body === 'object') {
      const b = resp.body
      if (b.code != null) return `code=${b.code}${b.message ? ` ${b.message}` : ''}`
    } else if (typeof resp?.body === 'string' && resp.body.trim()) {
      return `HTTP ${resp?.statusCode ?? '?'} 响应非 JSON：${resp.body.trim().slice(0, 80)}`
    }
    return fallback
  }
  // 官方写接口端点为 /api/playlist/manipulate/tracks；先 eapi（手机端通道），失败回退 weapi
  let eapiReason = '无响应'
  try {
    const { body } = await eapiPost('/api/playlist/manipulate/tracks', payload, cache.cookie).promise
    return checkBody(body)
  } catch (eapiErr) {
    const resp = await weapiPost(`${BASE}/weapi/playlist/manipulate/tracks`, payload, cache.cookie).promise
    try {
      return checkBody(resp.body)
    } catch (weapiErr) {
      eapiReason = describe(resp, eapiErr instanceof Error ? eapiErr.message : '加入歌单失败')
      throw new Error(resp.body?.message || eapiReason)
    }
  }
}

/** 获取用户创建与收藏的歌单 */
export async function getUserPlaylists() {
  if (!cache?.cookie) throw new Error('未登录')
  const uid = cache.profile?.userId
  const { body } = await weapiPost(`${BASE}/weapi/user/playlist`, {
    uid,
    limit: 100,
    offset: 0,
    includeVideo: true,
  }, cache.cookie).promise
  if (body?.code !== 200 || !Array.isArray(body.playlist)) throw new Error('歌单获取失败')
  return body.playlist.map(p => ({
    id: String(p.id),
    name: p.name,
    author: p.creator?.nickname ?? '',
    img: p.coverImgUrl,
    total: p.trackCount,
    play_count: p.playCount,
    desc: p.description ?? '',
    source: 'wy',
    isLove: p.specialType === 5 || p.name === '我喜欢的音乐',
  }))
}
