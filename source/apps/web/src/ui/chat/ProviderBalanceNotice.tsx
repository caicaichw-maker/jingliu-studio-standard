import React from 'react'
import { Alert } from '@mantine/core'
import { IconAlertCircle } from '@tabler/icons-react'
import { PROVIDER_BALANCE_NOTICE } from './providerBalanceError'

export function ProviderBalanceNotice({ detail }: { detail: string }): JSX.Element {
  return <Alert color="orange" variant="light" title="模型接口余额不足" icon={<IconAlertCircle size={18}/>} role="alert">
    <p>{PROVIDER_BALANCE_NOTICE}</p>
    <details><summary>查看接口错误详情</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontSize:11}}>{detail}</pre></details>
  </Alert>
}
