import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { View } from 'react-native'

import ConfirmAlert, { type ConfirmAlertType } from '@/components/common/ConfirmAlert'
import Text from '@/components/common/Text'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { startLanServer, stopLanServer, onLanImport } from '@/utils/nativeModules/lanImport'
import { handleImportScript } from './action'

const qrcodeGenerator = require('qrcode-generator')

interface QrProps {
  text: string
}

const QrCode = ({ text }: QrProps) => {
  const qr = useMemo(() => {
    try {
      const q = qrcodeGenerator(0, 'M')
      q.addData(text)
      q.make()
      return q
    } catch {
      return null
    }
  }, [text])

  if (!qr) return null
  const n = qr.getModuleCount()
  const cell = 8
  const rows = []
  for (let r = 0; r < n; r++) {
    const cells = []
    for (let c = 0; c < n; c++) {
      cells.push(
        <View
          key={c}
          style={{ width: cell, height: cell, backgroundColor: qr.isDark(r, c) ? '#111' : '#fff' }}
        />,
      )
    }
    rows.push(<View key={r} style={{ flexDirection: 'row' }}>{cells}</View>)
  }
  return <View style={styles.qr}>{rows}</View>
}

export interface ScriptImportLanType {
  show: () => void
}

export default forwardRef<ScriptImportLanType, {}>((props, ref) => {
  const t = useI18n()
  const theme = useTheme()
  const alertRef = useRef<ConfirmAlertType>(null)
  const unsubscribeRef = useRef<(() => void) | null>(null)
  const cleanedRef = useRef(false)
  const [visible, setVisible] = useState(false)
  const [address, setAddress] = useState('')
  const [error, setError] = useState('')

  // 只做资源清理，不再回拨弹窗 setVisible，避免 onHide -> cleanup -> setVisible -> onHide 递归导致栈溢出
  const cleanup = useCallback(() => {
    if (cleanedRef.current) return
    cleanedRef.current = true
    stopLanServer()
    unsubscribeRef.current?.()
    unsubscribeRef.current = null
  }, [])

  const handleHide = useCallback(() => {
    cleanup()
    setVisible(false)
  }, [cleanup])

  useEffect(() => () => {
    cleanup()
  }, [cleanup])

  useImperativeHandle(ref, () => ({
    show() {
      cleanedRef.current = false
      setAddress('')
      setError('')
      setVisible(true)
      requestAnimationFrame(() => {
        alertRef.current?.setVisible(true)
        void (async () => {
          try {
            const addr = await startLanServer()
            setAddress(addr)
            setError('')
            unsubscribeRef.current?.()
            unsubscribeRef.current = onLanImport(({ script }) => {
              void handleImportScript(script)
            })
          } catch (err: any) {
            setError(err?.message ?? 'server error')
          }
        })()
      })
    },
  }))

  return (
    visible
      ? (
          <ConfirmAlert
            ref={alertRef}
            title={t('user_api_btn_import_lan')}
            showConfirm={false}
            bgHide={false}
            onHide={handleHide}
            onCancel={handleHide}
          >
            <View style={styles.content}>
              <Text size={13} color={theme['c-500']} style={styles.desc}>{t('user_api_lan_desc')}</Text>
              {address
                ? <QrCode text={address} />
                : <Text size={13} color={theme['c-500']}>{error || t('user_api_lan_starting')}</Text>}
              {address ? <Text size={13} style={styles.address}>{t('user_api_lan_address')}{address}</Text> : null}
            </View>
          </ConfirmAlert>
        )
      : null
  )
})

const styles = createStyle({
  content: {
    alignItems: 'center',
  },
  desc: {
    marginBottom: 14,
    textAlign: 'center',
  },
  qr: {
    padding: 10,
    backgroundColor: '#fff',
    borderRadius: 6,
    marginBottom: 14,
  },
  address: {
    marginBottom: 8,
  },
})
