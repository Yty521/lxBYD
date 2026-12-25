import { importUserApi } from '@/core/userApi'
import { readFile } from '@/utils/fs'
import { log } from '@/utils/log'
import { toast } from '@/utils/tools'


export const handleImportScript = async(script: string) => {
  await importUserApi(script).then(() => {
    toast(global.i18n.t('user_api_import_success_tip'))
  }).catch((error: any) => {
    log.error(error.stack)
    toast(global.i18n.t('user_api_import_failed_tip', { message: error.message }), 'long')
  })
}

export const handleImportLocalFiles = async (paths: string | string[]) => {
  const list = Array.isArray(paths) ? paths : [paths]
  let ok = 0
  const failures: string[] = []
  for (const path of list) {
    try {
      const script = await readFile(path)
      if (script == null) throw new Error('Read file failed')
      await importUserApi(script)
      ok++
    } catch (error: any) {
      failures.push(error?.message ?? 'failed')
    }
  }
  if (ok > 0 && failures.length === 0) {
    toast(global.i18n.t('user_api_import_success_tip'))
  } else if (ok > 0) {
    toast(global.i18n.t('user_api_import_partial_tip', { ok, fail: failures.length }), 'long')
  } else {
    toast(global.i18n.t('user_api_import_failed_tip', { message: failures.join('; ') }), 'long')
  }
}

