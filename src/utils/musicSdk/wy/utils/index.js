import { httpFetch } from '../../../request'
import { eapi } from './crypto'
import { WY_BASE, WY_EAPI_BATCH } from '../const'

export const eapiRequest = (url, data) => {
  return httpFetch(`${WY_EAPI_BATCH}/eapi/batch`, {
    method: 'post',
    headers: {
      'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/60.0.3112.90 Safari/537.36',
      origin: WY_BASE,
    },
    form: eapi(url, data),
  })
}
